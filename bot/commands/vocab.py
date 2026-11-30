import asyncio
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from .common import *
from system import language

router = Router()
learner.init_db()


def _norm(value):
    return ' '.join(str(value or '').strip().lower().split())


def _escape(value):
    return html.escape(str(value or '').strip())


def _vocab_card(v, title='🧠 TỪ VỰNG'):
    status = {'learning': '🟡 Đang học', 'familiar': '🟢 Đã nhớ', 'weak': '🔴 Hay quên'}.get(v.get('status'), '🟡 Đang học')
    return (
        f"<b>{title}</b>\n\n"
        f"📌 <b>{_escape(v.get('word'))}</b>\n"
        f"🇻🇳 {_escape(v.get('meaning'))}\n"
        f"🔊 {_escape(v.get('pronunciation')) or '—'}\n"
        f"💬 {_escape(v.get('example')) or '—'}\n"
        f"📈 {status} · ✅ {int(v.get('correct') or 0)} · ❌ {int(v.get('wrong') or 0)}"
    )


async def _safe_edit(message, text, reply_markup=None):
    try:
        return await message.edit_text(text, parse_mode='HTML', reply_markup=reply_markup)
    except TelegramBadRequest as e:
        if 'message is not modified' in str(e).lower():
            return message
        raise


def _card_keyboard(token, include_answer=False):
    rows = [[InlineKeyboardButton(text='🔊 Nghe phát âm', callback_data=f'vocab:audio:{token}')]]
    if include_answer:
        rows.append([
            InlineKeyboardButton(text='✅ Nhớ', callback_data=f'vocab:answer:{token}:1'),
            InlineKeyboardButton(text='❌ Quên', callback_data=f'vocab:answer:{token}:0'),
        ])
    rows.append([
        InlineKeyboardButton(text='➡️ Từ tiếp theo', callback_data='vocab:review'),
        InlineKeyboardButton(text='📚 Từ mới', callback_data='vocab:new'),
    ])
    rows.append([InlineKeyboardButton(text='◀️ Kho từ vựng', callback_data='menu:vocab')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _generate_new(chat_id, topic):
    s = learner.get_student(chat_id)
    known = learner.vocab_words(chat_id, limit=700)
    known_text = ', '.join(known) if known else '(chưa có từ nào)'
    prompt = f'''Create a vocabulary learning set for a Vietnamese learner at CEFR {s['level']} about {topic}.
{language.vocab_prompt(s)}
The learner already knows these vocabulary items. DO NOT return any of them, including obvious capitalization or singular/plural duplicates:
{known_text}

Return ONE JSON OBJECT with key "candidates". "candidates" must contain 6 distinct NEW candidates, ranked from best to worst.
Each candidate must contain exactly: word, meaning_vi, pronunciation_hint, example, mini_quiz.
Rules: common natural English, appropriate to the level, useful in real communication, no proper names, no obscure words, no duplicates, and do not return anything from the excluded list.
Do not return Markdown.'''
    data = ai.generate_json(prompt)
    candidates = data.get('candidates') if isinstance(data, dict) else data
    if isinstance(candidates, dict):
        candidates = [candidates]
    if not isinstance(candidates, list):
        raise ValueError('Gemini không trả danh sách ứng viên từ vựng')
    known_set = {_norm(x) for x in known}
    for item in candidates:
        if not isinstance(item, dict):
            continue
        word = _norm(item.get('word'))
        if not word or word in known_set:
            continue
        meaning = str(item.get('meaning_vi') or '').strip()
        if not meaning:
            continue
        item['word'] = word
        item['meaning_vi'] = meaning
        return item
    raise ValueError('Gemini không tìm được từ mới chưa có trong kho')


async def _show_new(message, topic):
    d = await asyncio.to_thread(_generate_new, message.chat.id, topic)
    word = _norm(d.get('word'))
    if not word or learner.get_vocab(message.chat.id, word):
        raise ValueError('Từ vừa chọn đã tồn tại trong kho; không lưu trùng')
    learner.add_vocab(
        message.chat.id, word, d.get('meaning_vi', ''),
        pronunciation=d.get('pronunciation_hint', ''),
        example=d.get('example', ''), quiz=d.get('mini_quiz', ''), topic=topic,
    )
    v = learner.get_vocab(message.chat.id, word)
    await _safe_edit(message, _vocab_card(v, '✨ TỪ MỚI'), _card_keyboard(v['audio_token']))


@router.callback_query(F.data.startswith('vocab:'))
async def cb_vocab_action(c: CallbackQuery):
    action = c.data.split(':', 1)[1]
    if not c.message:
        await c.answer()
        return
    try:
        if action == 'stats':
            s = learner.vocab_stats(c.message.chat.id)
            await c.answer()
            await _safe_edit(
                c.message,
                f"📊 <b>KHO TỪ VỰNG CÁ NHÂN</b>\n\n📚 Tổng số: <b>{s['total']}</b>\n🟡 Đang học: <b>{s['learning']}</b>\n🟢 Đã nhớ: <b>{s['familiar']}</b>\n🔴 Hay quên: <b>{s['weak']}</b>\n⏰ Đến hạn ôn: <b>{s['due']}</b>\n\nTừ mới chỉ được lưu sau khi kiểm tra trùng với kho cá nhân.",
                menu.vocab_menu())
            return

        if action == 'review':
            rows = learner.vocab_due(c.message.chat.id, 1)
            if not rows:
                rows = learner.vocab_weak(c.message.chat.id, 1)
            await c.answer()
            if not rows:
                await _safe_edit(c.message, '🎉 <b>Chưa có từ nào cần ôn.</b>\n\nHãy học thêm từ mới để xây dựng kho từ vựng.', menu.vocab_menu())
                return
            v = rows[0]
            quiz = v.get('quiz') or 'Hãy nói nghĩa của từ này và đặt một câu tiếng Anh.'
            await _safe_edit(c.message, _vocab_card(v, '🔄 ÔN TỪ'), _card_keyboard(v['audio_token'], include_answer=True))
            await c.message.answer(f"❓ <b>Kiểm tra:</b> {_escape(quiz)}", parse_mode='HTML')
            return

        if action == 'weak':
            rows = learner.vocab_weak(c.message.chat.id, 5)
            await c.answer()
            if not rows:
                await _safe_edit(c.message, '🟢 <b>Bạn chưa có nhóm từ hay quên.</b>\n\nTiếp tục học và hệ thống sẽ tự phát hiện các từ cần củng cố.', menu.vocab_menu())
                return
            lines = ['🎯 <b>TỪ HAY QUÊN</b>', '', 'Những từ có nhiều lỗi nhất sẽ được ưu tiên ôn:']
            for i, v in enumerate(rows, 1):
                lines.append(f"{i}. <b>{_escape(v['word'])}</b> — {_escape(v['meaning'])} · ❌ {v['wrong']}")
            v = rows[0]
            await _safe_edit(c.message, '\n'.join(lines), _card_keyboard(v['audio_token'], include_answer=True))
            return

        if action.startswith('audio:'):
            token = action.split(':', 1)[1]
            v = learner.get_vocab_by_token(c.message.chat.id, token)
            if not v:
                await c.answer('Không tìm thấy từ này.', show_alert=True); return
            await c.answer('🔊 Đang tạo phát âm...')
            text = f"{v['word']}. {v.get('example') or ''}".strip()
            wav, voice = await asyncio.to_thread(tts.synthesize, text, 'en-US')
            await c.message.answer_audio(BufferedInputFile(wav, filename=f"vocab_{v['word'].replace(' ','_')}.wav"), caption=f"🔊 {v['word']} · voice {voice}")
            return

        if action.startswith('answer:'):
            _, token, result = action.split(':', 2)
            v = learner.get_vocab_by_token(c.message.chat.id, token)
            if not v:
                await c.answer('Từ này không còn trong kho.', show_alert=True); return
            updated = learner.record_vocab_result(c.message.chat.id, v['word'], result == '1')
            await c.answer('✅ Tốt! Lịch ôn đã được cập nhật.' if result == '1' else '🔁 Không sao, từ này sẽ được ôn lại sớm.')
            if updated:
                await _safe_edit(c.message, _vocab_card(updated, '🔄 KẾT QUẢ ÔN TẬP'), _card_keyboard(updated['audio_token'], include_answer=True))
            return

        topic = {'new': 'everyday English', 'topic:daily': 'daily life', 'topic:business': 'business English', 'topic:travel': 'travel English', 'topic:restaurant': 'restaurant English'}.get(action, 'everyday English')
        await c.answer('Đang chọn một từ mới chưa có trong kho...')
        await _show_new(c.message, topic)
    except Exception as e:
        config.logger.exception('[Vocabulary] callback failed: %s', e)
        try:
            await c.answer()
        except Exception:
            pass


@router.message(Command('vocab'))
async def vocab_cmd(m: Message):
    try:
        status = await m.answer('⏳ Đang chọn một từ mới chưa có trong kho...')
        await _show_new(status, 'everyday English')
    except Exception as e:
        config.logger.exception('[Vocabulary] command failed: %s', e)
        return
