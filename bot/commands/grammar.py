import asyncio
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from pathlib import Path
import subprocess, tempfile
from .common import *
from system import language

router = Router()
learner.init_db()

_TOPICS = {
    'basic': 'one high-value basic grammar pattern for daily communication',
    'tenses': 'one practical English tense used in real conversation',
    'questions': 'natural English question formation',
    'conditionals': 'one useful conditional pattern',
    'prepositions': 'one high-frequency preposition pattern',
    'conversation': 'one grammar pattern that makes spoken English more natural',
    'mistakes': 'a grammar pattern connected to mistakes this learner has made',
}


def _norm(value):
    return ' '.join(str(value or '').strip().lower().split())


def _esc(value):
    return html.escape(str(value or '').strip())


def _card(v, title='📖 NGỮ PHÁP'):
    status = {'learning': '🟡 Đang học', 'familiar': '🟢 Đã nắm', 'weak': '🔴 Cần củng cố'}.get(v.get('status'), '🟡 Đang học')
    return (
        f'<b>{title}</b>\n\n'
        f'🎯 <b>{_esc(v.get("title"))}</b>\n'
        f'💡 {_esc(v.get("explanation"))}\n\n'
        f'🧩 <b>Cấu trúc</b>\n{_esc(v.get("structure")) or "—"}\n\n'
        f'💬 <b>Ví dụ</b>\n{_esc(v.get("examples")) or "—"}\n\n'
        f'⚠️ <b>Lỗi thường gặp</b>\n{_esc(v.get("common_mistake")) or "—"}\n\n'
        f'📈 {status} · ✅ {int(v.get("correct") or 0)} · ❌ {int(v.get("wrong") or 0)}'
    )


def _wav_to_mp3(wav):
    with tempfile.TemporaryDirectory(prefix='grammar_tts_') as td:
        wav_path = Path(td) / 'input.wav'
        mp3_path = Path(td) / 'output.mp3'
        wav_path.write_bytes(wav)
        try:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            ffmpeg = 'ffmpeg'
        subprocess.run([ffmpeg, '-y', '-loglevel', 'error', '-i', str(wav_path), '-codec:a', 'libmp3lame', '-b:a', '128k', str(mp3_path)], check=True, timeout=120)
        return mp3_path.read_bytes()


def _safe_edit(target, text, reply_markup=None):
    try:
        return target.edit_text(text, parse_mode='HTML', reply_markup=reply_markup)
    except TelegramBadRequest as e:
        if 'message is not modified' in str(e).lower():
            return None
        raise


def _keyboard(token, answer=False):
    rows = [[InlineKeyboardButton(text='🔊 Nghe ví dụ', callback_data=f'grammar:audio:{token}')]]
    if answer:
        rows.append([
            InlineKeyboardButton(text='✅ Nắm rồi', callback_data=f'grammar:answer:{token}:1'),
            InlineKeyboardButton(text='❌ Chưa nhớ', callback_data=f'grammar:answer:{token}:0'),
        ])
    rows += [
        [InlineKeyboardButton(text='✨ Chủ điểm mới', callback_data='grammar:new'), InlineKeyboardButton(text='🔄 Ôn ngữ pháp', callback_data='grammar:review')],
        [InlineKeyboardButton(text='🎯 Cần củng cố', callback_data='grammar:weak'), InlineKeyboardButton(text='📊 Thống kê', callback_data='grammar:stats')],
        [InlineKeyboardButton(text='◀️ Ngữ pháp', callback_data='menu:grammar')],
    ]
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _generate_new(chat_id, category):
    s = learner.get_student(chat_id)
    known = learner.grammar_keys(chat_id, 300)
    known_text = ', '.join(known) if known else '(chưa có chủ điểm nào)'
    prompt = f'''You are an expert English tutor for a Vietnamese learner at CEFR {s['level']}.
Create new grammar learning material for category: {category}.
{language.lesson_prompt(s)}
The learner has already studied these grammar topics. DO NOT repeat them or merely rename them:
{known_text}
Return ONE JSON object with key "candidates" containing 5 distinct candidates ranked best to worst.
Each candidate must contain exactly: topic_key, title, explanation, structure, examples, common_mistake, quiz.
The topic_key must be a short stable English identifier for the grammar concept.
Rules: practical, level-appropriate, high-frequency, conversation-oriented, genuinely different from excluded topics.
examples MUST be a single plain-text string containing 2-3 natural English examples, each separated by a newline, with Vietnamese meaning when useful. Do not return examples as an array.
explanation, structure, common_mistake, and quiz MUST also be plain-text strings, never arrays or objects.
quiz must be one short self-check question with a clear expected answer.
Do not return Markdown.'''
    data = ai.generate_json(prompt)
    candidates = data.get('candidates') if isinstance(data, dict) else data
    if isinstance(candidates, dict):
        candidates = [candidates]
    if not isinstance(candidates, list):
        raise ValueError('Gemini không trả danh sách chủ điểm ngữ pháp')
    known_set = {_norm(x) for x in known}
    for item in candidates:
        if not isinstance(item, dict):
            continue
        key = _norm(item.get('topic_key'))
        title = str(item.get('title') or '').strip()
        if not key or not title or key in known_set:
            continue
        if learner.get_grammar(chat_id, key):
            continue
        item['topic_key'] = key
        return item
    raise ValueError('Gemini không tìm được chủ điểm ngữ pháp mới')


async def _show_new(target, chat_id, category):
    d = await asyncio.to_thread(_generate_new, chat_id, category)
    key = _norm(d.get('topic_key'))
    if not key or learner.get_grammar(chat_id, key):
        raise ValueError('Chủ điểm vừa chọn đã tồn tại; không lưu trùng')
    learner.add_grammar(chat_id, key, d.get('title', ''), category, d.get('explanation', ''), d.get('structure', ''), d.get('examples', ''), d.get('common_mistake', ''), d.get('quiz', ''))
    v = learner.get_grammar(chat_id, key)
    await _safe_edit(target, _card(v, '✨ CHỦ ĐIỂM MỚI'), _keyboard(v['audio_token']))


@router.callback_query(F.data.startswith('grammar:'))
async def cb_grammar_action(c: CallbackQuery):
    action = c.data.split(':', 1)[1]
    if not c.message:
        await c.answer(); return
    try:
        if action == 'stats':
            s = learner.grammar_stats(c.message.chat.id)
            await c.answer()
            await _safe_edit(c.message, f'📊 <b>KHO NGỮ PHÁP CÁ NHÂN</b>\n\n📚 Chủ điểm: <b>{s["total"]}</b>\n🟡 Đang học: <b>{s["learning"]}</b>\n🟢 Đã nắm: <b>{s["familiar"]}</b>\n🔴 Cần củng cố: <b>{s["weak"]}</b>\n⏰ Đến hạn ôn: <b>{s["due"]}</b>\n\nMỗi chủ điểm chỉ được lưu sau khi kiểm tra trùng với kho cá nhân.', reply_markup=menu.grammar_menu())
            return
        if action == 'review':
            rows = learner.grammar_due(c.message.chat.id, 1) or learner.grammar_weak(c.message.chat.id, 1)
            await c.answer()
            if not rows:
                await _safe_edit(c.message, '🎉 <b>Chưa có ngữ pháp nào cần ôn.</b>\n\nHọc thêm một chủ điểm mới để xây dựng lộ trình.', menu.grammar_menu()); return
            v = rows[0]
            await _safe_edit(c.message, _card(v, '🔄 ÔN NGỮ PHÁP'), _keyboard(v['audio_token'], True))
            await c.message.answer(f'📝 <b>Tự kiểm tra:</b> {_esc(v.get("quiz"))}', parse_mode='HTML')
            return
        if action == 'weak':
            rows = learner.grammar_weak(c.message.chat.id, 5)
            await c.answer()
            if not rows:
                await _safe_edit(c.message, '🟢 <b>Chưa phát hiện chủ điểm yếu.</b>\n\nHệ thống sẽ tự theo dõi qua các lần ôn.', menu.grammar_menu()); return
            lines = ['🎯 <b>NGỮ PHÁP CẦN CỦNG CỐ</b>', '', 'Các chủ điểm có nhiều câu trả lời sai sẽ được ưu tiên:']
            for i, v in enumerate(rows, 1):
                lines.append(f'{i}. <b>{_esc(v["title"])}</b> · ❌ {v["wrong"]}')
            await _safe_edit(c.message, '\n'.join(lines), _keyboard(rows[0]['audio_token'], True)); return
        if action.startswith('audio:'):
            token = action.split(':', 1)[1]
            v = learner.get_grammar_by_token(c.message.chat.id, token)
            if not v: await c.answer('Không tìm thấy chủ điểm này.', show_alert=True); return
            await c.answer('🔊 Đang tạo ví dụ phát âm...')
            text = str(v.get('examples') or v.get('title') or '')
            wav, voice = await asyncio.to_thread(tts.synthesize, text, 'en-US')
            mp3 = await asyncio.to_thread(_wav_to_mp3, wav)
            await c.message.answer_audio(BufferedInputFile(mp3, filename=f'grammar_{v["audio_token"]}.mp3'), caption=f'🔊 {v["title"]} · voice {voice}')
            return
        if action.startswith('answer:'):
            _, token, result = action.split(':', 2)
            v = learner.get_grammar_by_token(c.message.chat.id, token)
            if not v: await c.answer('Chủ điểm này không còn trong kho.', show_alert=True); return
            updated = learner.record_grammar_result(c.message.chat.id, v['topic_key'], result == '1')
            await c.answer('✅ Tốt! Lịch ôn đã được cập nhật.' if result == '1' else '🔁 Không sao, chủ điểm này sẽ được ôn lại sớm.')
            if updated:
                await _safe_edit(c.message, _card(updated, '🔄 KẾT QUẢ ÔN TẬP'), _keyboard(updated['audio_token'], True))
            return
        category = _TOPICS.get(action, 'daily English grammar')
        await c.answer('Đang chọn một chủ điểm mới chưa có trong kho...')
        await _show_new(c.message, c.message.chat.id, category)
    except TelegramBadRequest as e:
        if 'message is not modified' in str(e).lower():
            await c.answer('Bạn đang ở đúng chủ điểm này rồi.'); return
        config.logger.exception('[Grammar] callback failed: %s', e)
        await c.answer()
    except Exception as e:
        config.logger.exception('[Grammar] callback failed: %s', e)
        await c.answer()


@router.message(Command('grammar'))
async def grammar_cmd(m: Message):
    status = await m.answer('⏳ Đang chọn một chủ điểm ngữ pháp mới chưa có trong kho...')
    try:
        await _show_new(status, m.chat.id, 'daily English grammar')
    except Exception as e:
        config.logger.exception('[Grammar] command failed: %s', e)
        try:
            await status.delete()
        except Exception:
            pass
