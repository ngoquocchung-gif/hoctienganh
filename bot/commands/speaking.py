import json
from appchat.types import InlineKeyboardButton, InlineKeyboardMarkup
from .common import *
from system import language, voice_coach, live_audio, live_teacher, teacher_memory

router = Router()
learner.init_db()

MODE_LABELS = {
    'free': 'Hội thoại tự do',
    'teacher': 'Giáo viên sửa lỗi',
    'interview': 'Phỏng vấn xin việc',
    'pronunciation': 'Phát âm',
    'roleplay': 'Đóng vai',
}


def _challenge_prompt(student, mode, recent):
    recent_text = '\n'.join(f"- {x['title']}: {x['prompt_en']}" for x in recent) or '(none)'
    focus = {
        'free': 'daily life, opinions, personal experiences and natural conversation',
        'teacher': 'common learner mistakes, sentence building and natural spoken English',
        'interview': 'realistic job interview questions and professional spoken English',
        'pronunciation': 'short practical speaking prompts with clear, pronounceable sentences',
    }.get(mode, 'natural spoken English')
    return f'''Create one new English speaking challenge for a Vietnamese learner.
Level: {student['level']}
Goal: {student['goal']}
Mode: {mode}
Focus: {focus}

The learner has already seen these challenges. Do not repeat or lightly paraphrase them:
{recent_text}

Return exactly one JSON object with:
title: short title
a_prompt_en: the main English speaking prompt, 1-3 sentences
prompt_vi: concise Vietnamese instruction
followups: array of 2-3 short English follow-up questions
vocabulary: array of 3-6 useful English words or phrases
grammar_focus: one useful grammar focus

Make the scenario genuinely different from the existing list. Keep it appropriate for the level. Do not use dictionary notation inside string fields.'''


async def _new_challenge(chat_id, mode):
    student = learner.get_student(chat_id)
    existing = learner.claim_speaking_challenge(chat_id, student['level'], mode)
    if existing:
        return existing
    recent = learner.recent_speaking_challenges(chat_id, student['level'], mode, 15)
    prompt = _challenge_prompt(student, mode, recent)
    for _ in range(3):
        data = await asyncio.to_thread(ai.generate_json, prompt, 75, None, 4096)  # đề bài ngắn: trần 4096 token (GĐ6)
        title = str(data.get('title') or '').strip()
        prompt_en = str(data.get('a_prompt_en') or data.get('prompt_en') or '').strip()
        if not title or not prompt_en:
            continue
        challenge = learner.create_speaking_challenge(
            student['level'], mode, title, prompt_en,
            data.get('prompt_vi', ''), data.get('followups', []),
            data.get('vocabulary', []), data.get('grammar_focus', ''),
        )
        if challenge:
            return challenge
        prompt += '\nThe previous candidate was too similar to an existing challenge. Generate a clearly different scenario.'
    raise RuntimeError('No unique speaking challenge generated')


async def _start_challenge(message, mode):
    challenge = await _new_challenge(message.chat.id, mode)
    learner.start_speaking_session(message.chat.id, challenge, mode=mode)
    followups = []
    try:
        followups = json.loads(challenge.get('followups_json') or '[]')
    except Exception:
        pass
    vocab = []
    try:
        vocab = json.loads(challenge.get('vocabulary_json') or '[]')
    except Exception:
        pass
    text = (
        f"🎤 <b>{html.escape(MODE_LABELS.get(mode, mode.title()))}</b>\n\n"
        f"🎯 <b>{html.escape(challenge['title'])}</b>\n\n"
        f"🇬🇧 <b>Speaking task</b>\n{html.escape(challenge['prompt_en'])}\n\n"
        f"🇻🇳 {html.escape(challenge.get('prompt_vi') or 'Hãy trả lời bằng tiếng Anh.') }"
    )
    if followups:
        text += '\n\n💬 <b>Gợi ý tiếp theo</b>\n' + '\n'.join(f'• {html.escape(str(x))}' for x in followups)
    if vocab:
        text += '\n\n🧠 <b>Từ/cụm từ hữu ích:</b> ' + ', '.join(html.escape(str(x)) for x in vocab[:6])
    text += '\n\n🎙️ Gửi voice bằng tiếng Anh để bắt đầu.'
    markup = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='🎙️ Gửi voice', callback_data='speak:voicehelp'), InlineKeyboardButton(text='🔄 Đề khác', callback_data=f'speak:new:{mode}')],
        [InlineKeyboardButton(text='📊 Thống kê', callback_data='speak:stats'), InlineKeyboardButton(text='🏠 Luyện nói', callback_data='menu:speaking')],
    ])
    await message.answer(text, reply_markup=markup, parse_mode='HTML')


def _memory_note(memory):
    if not isinstance(memory, dict) or not memory.get('saved'):
        return ''
    bits = []
    for x in memory.get('mistakes') or []:
        bits.append(f"• {html.escape(str(x.get('label') or ''))}" + (f" — lặp lại {int(x.get('occurrences') or 0)} lần" if x.get('recurring') else ''))
    for x in memory.get('pronunciation') or []:
        bits.append(f"• 🔊 {html.escape(str(x.get('label') or ''))} ({html.escape(str(x.get('word') or ''))})")
    if not bits:
        return ''
    text = '\n\n🧠 <b>Đã ghi vào bộ nhớ học tập</b>\n' + '\n'.join(bits)
    if any(x.get('recurring') for x in memory.get('mistakes') or []):
        text += '\n🔁 Giáo viên sẽ ôn lại lỗi lặp lại này với bạn ở buổi Live tiếp theo.'
    return text


@router.callback_query(F.data.startswith('speak:new:'))
async def cb_speak_new(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    mode = c.data.split(':', 2)[2] or 'free'
    if mode == 'picture':
        if await require_vip(c, 'speaking_advanced'):
            await _start_picture(c.message)
        return
    if mode not in MODE_LABELS:
        mode = 'free'
    if mode != 'free' and not await require_vip(c, 'speaking_advanced'):
        return
    try:
        await _start_challenge(c.message, mode)
    except Exception as e:
        config.logger.exception('[Speaking] new challenge failed: %s', e)


@router.callback_query(F.data == 'speak:stats')
async def cb_speak_stats(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    s = learner.speaking_stats(c.message.chat.id)
    text = (
        '📊 <b>THỐNG KÊ LUYỆN NÓI</b>\n\n'
        f"🎙️ Lượt nói đã chấm: <b>{s['turns']}</b>\n"
        f"📚 Phiên luyện: <b>{s['sessions']}</b>\n"
        f"⭐ Điểm trung bình: <b>{s['avg_score']:.1f}/10</b>\n"
        f"🏆 Điểm cao nhất: <b>{s['best_score']:.1f}/10</b>"
    )
    if s['recent']:
        text += '\n\n🕘 <b>Gần đây</b>\n'
        for r in s['recent']:
            text += f"• {html.escape(r['title'] or r['mode'])} — {float(r['score'] or 0):.1f}/10\n"
    await c.message.edit_text(text, reply_markup=menu.speaking_menu(vip=billing.is_vip(c.message.chat.id)), parse_mode='HTML')


@router.callback_query(F.data == 'speak:retry')
async def cb_speak_retry(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    row = learner.last_speaking_turn(c.message.chat.id)
    if not row:
        return
    sentence = str(row.get('retry_sentence') or row.get('natural_version') or row.get('corrected') or '').strip()
    if not sentence:
        return
    try:
        wav, voice_name = await asyncio.to_thread(tts.synthesize_fast, sentence, 'en-US')
        await c.message.answer_voice(BufferedInputFile(wav, filename='speaking_retry.wav'), caption=f'🔊 Hãy nói lại câu này · {voice_name}')
        await c.message.answer(f'🎙️ <b>Hãy nói lại:</b> {html.escape(sentence)}', reply_markup=menu.speaking_menu(vip=billing.is_vip(c.message.chat.id)), parse_mode='HTML')
    except Exception as e:
        config.logger.exception('[Speaking] retry TTS failed: %s', e)


PICTURE_SCENES = [
    ('A busy street market in the morning with fruit stalls, a seller weighing oranges and customers carrying bags',
     'Một khu chợ đông người buổi sáng: sạp trái cây, người bán đang cân cam, khách xách túi đi mua sắm.'),
    ('A modern office where a woman presents a chart to three colleagues sitting around a table with laptops',
     'Một văn phòng hiện đại: một chị đang trình bày biểu đồ cho ba đồng nghiệp ngồi quanh bàn có máy tính xách tay.'),
    ('A family having a picnic in a green park, a dog running after a ball and children flying a kite',
     'Một gia đình đi dã ngoại ở công viên xanh: chú chó chạy theo quả bóng, bọn trẻ đang thả diều.'),
    ('A small cafe on a rainy day, a barista making coffee and a student studying by the window',
     'Một quán cà phê nhỏ ngày mưa: nhân viên đang pha cà phê, một bạn sinh viên ngồi học bên cửa sổ.'),
    ('A train station platform with travellers holding suitcases, a departure board and a train arriving',
     'Sân ga tàu: hành khách kéo vali, bảng giờ tàu chạy và một đoàn tàu đang vào ga.'),
    ('A kitchen where a father and his daughter are cooking noodles together, vegetables on the counter',
     'Trong bếp, bố và con gái đang cùng nấu mì, rau củ bày trên kệ bếp.'),
    ('A beach at sunset with people swimming, a couple walking along the sand and a fishing boat far away',
     'Bãi biển lúc hoàng hôn: người đang bơi, một cặp đôi đi dạo trên cát, xa xa có chiếc thuyền đánh cá.'),
    ('A school classroom where a teacher points at the whiteboard and students raise their hands',
     'Một lớp học: cô giáo chỉ lên bảng trắng, học sinh giơ tay phát biểu.'),
]


def _picture_markup():
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='🎙️ Gửi voice', callback_data='speak:voicehelp'), InlineKeyboardButton(text='🔄 Ảnh khác', callback_data='speak:picture')],
        [InlineKeyboardButton(text='🏠 Luyện nói', callback_data='menu:speaking')],
    ])


async def _start_picture(message):
    """Mô tả hình ảnh: tạo ảnh (Cloudflare FLUX) rồi mở phiên nói để chấm bài mô tả."""
    import random
    student = learner.get_student(message.chat.id)
    scene_en, scene_vi = random.SystemRandom().choice(PICTURE_SCENES)
    title = 'Mô tả hình ảnh'
    prompt_en = f'Describe the picture in English: what you can see, who the people are and what they are doing. Scene: {scene_en}.'
    challenge = None
    try:
        h = learner._speaking_hash(student['level'], 'picture', f'{title} — {scene_en[:60]}', prompt_en)
        challenge = learner.get_speaking_challenge_by_hash(h) or learner.create_speaking_challenge(
            student['level'], 'picture', f'{title} — {scene_en[:60]}', prompt_en,
            'Hãy mô tả bức tranh bằng tiếng Anh: có những gì, ai đang làm gì, ở đâu.',
            [], ['There is / There are', 'in the background', 'on the left / right', 'is + V-ing'], 'Present continuous')
    except Exception as e:
        config.logger.warning('[Speaking] picture challenge failed: %s', e)
    if challenge:
        learner.start_speaking_session(message.chat.id, challenge, mode='picture')
    else:
        learner.start_speaking_session(message.chat.id, None, mode='picture', title=title)
    tips = ('💡 Gợi ý: <i>There is / There are…</i>, <i>In the background…</i>, '
            '<i>On the left / right…</i>, <i>He is + V-ing…</i>')
    if config.CLOUDFLARE_CREDENTIALS:
        await message.answer('🖼️ Đang vẽ bức tranh cho bạn mô tả...')
        try:
            img = await asyncio.to_thread(image.lesson_image, scene_en, student['level'])
            await message.answer_photo(
                BufferedInputFile(img, filename='speaking_picture.jpg'),
                caption='🖼️ Hãy mô tả bức ảnh này bằng tiếng Anh.\n\n🎤 Gửi voice khi bạn sẵn sàng.',
                reply_markup=_picture_markup())
            await message.answer(tips, parse_mode='HTML')
            return
        except Exception as e:
            config.logger.warning('[Speaking] picture generation failed: %s', str(e)[:300])
    # Chưa có Cloudflare (hoặc vẽ ảnh lỗi): vẫn luyện được bằng cảnh mô tả bằng chữ.
    note = ('Chưa vẽ được ảnh lúc này' if config.CLOUDFLARE_CREDENTIALS else
            'Chưa có Cloudflare token để vẽ ảnh (thêm ở Cá nhân → Dịch vụ AI)')
    await message.answer(
        f'🖼️ <b>MÔ TẢ HÌNH ẢNH</b>\n\n<i>{html.escape(note)}, nên bạn hãy hình dung cảnh sau:</i>\n\n'
        f'🇻🇳 {html.escape(scene_vi)}\n\n'
        '🎤 Hãy mô tả cảnh này bằng tiếng Anh (4–6 câu) rồi gửi voice.\n\n' + tips,
        reply_markup=_picture_markup(), parse_mode='HTML')


@router.callback_query(F.data == 'speak:voicehelp')
async def cb_speak_voicehelp(c: CallbackQuery):
    await c.answer('Gửi voice tiếng Anh cho tôi nhé.')


@router.callback_query(F.data.startswith('speak:'))
async def cb_speak_action(c: CallbackQuery):
    action = c.data.split(':', 1)[1]
    await c.answer()
    if not c.message:
        return
    if action in MODE_LABELS:
        if action != 'free' and not await require_vip(c, 'speaking_advanced'):
            return
        try:
            await _start_challenge(c.message, action)
        except Exception as e:
            config.logger.exception('[Speaking] challenge start failed mode=%s: %s', action, e)
        return
    if action == 'picture':
        if not await require_vip(c, 'speaking_advanced'):
            return
        await _start_picture(c.message)
        return
    if action == 'vnhelp':
        student = learner.get_student(c.message.chat.id)
        guide = (
            'Hãy gửi một câu hoặc một đoạn voice bằng tiếng Anh. Tôi sẽ nghe, sửa những lỗi quan trọng, giải thích bằng tiếng Việt và sau đó đọc câu đúng để bạn nói lại.'
            if language.mode(student) == 'support' else
            'Hãy nói bằng tiếng Anh. Tôi sẽ chỉ ra lỗi quan trọng, giải thích ngắn gọn bằng tiếng Việt khi cần, rồi cho bạn thử lại.'
        )
        await c.message.answer(guide, reply_markup=menu.back_home())
        return
    await _safe_edit_message(c.message, _menu_text('speaking'), menu.speaking_menu(vip=billing.is_vip(c.message.chat.id)))


@router.message(Command('speak'))
async def speak_cmd(m: Message):
    await m.answer(_menu_text('speaking'), reply_markup=menu.speaking_menu(vip=billing.is_vip(m.chat.id)), parse_mode='Markdown')


@router.message(F.voice)
async def voice(m: Message):
    active = learner.get_active_speaking_session(m.chat.id)
    active_mode = (active or {}).get('mode', 'free') if isinstance(active, dict) else 'free'
    if active_mode != 'free' and not billing.feature_allowed(m.chat.id, 'speaking_advanced'):
        await m.answer('👑 Speaking Coach nâng cao là tính năng VIP. Hãy mở /vip để nâng cấp.', reply_markup=menu.vip_menu())
        return
    await m.answer('🎧 Tôi đang nghe và phân tích bài nói của bạn...')
    try:
        f = await m.bot.get_file(m.voice.file_id)
        data = await m.bot.download_file(f.file_path)
        audio = data.read()
        current = learner.get_student(m.chat.id)
        active = learner.get_active_speaking_session(m.chat.id)
        challenge_context = ''
        if active and active.get('prompt_en'):
            challenge_context = (
                f"The learner is currently practicing this speaking challenge:\n"
                f"Title: {active.get('title','')}\n"
                f"Task: {active.get('prompt_en','')}\n"
                f"Grammar focus: {active.get('grammar_focus','')}\n"
                f"Evaluate whether the answer addresses the task, but do not punish creative valid answers."
            )
        feedback_instruction = language.feedback_prompt(current)
        if challenge_context:
            feedback_instruction += '\n\n' + challenge_context
        private_chat = str(getattr(getattr(m, 'chat', None), 'type', '') or '') == 'private'
        learner_context = await asyncio.to_thread(live_teacher.feedback_context, m.chat.id) if private_chat else ''

        first_name = getattr(getattr(m, 'from_user', None), 'first_name', '') or ''
        live_instruction = await asyncio.to_thread(live_teacher.oneshot_instruction, m.chat.id, first_name)
        live_task = asyncio.create_task(live_audio.respond_to_voice(audio, system_instruction=live_instruction))
        feedback_task = asyncio.create_task(asyncio.to_thread(ai.transcribe_and_feedback, audio, feedback_instruction, learner_context))
        live_result = None
        feedback_result = None
        live_error = None
        feedback_error = None
        pending = {live_task, feedback_task}

        while pending:
            done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                try:
                    value = task.result()
                except Exception as exc:
                    value = exc
                if task is live_task:
                    if isinstance(value, Exception):
                        live_error = value
                    else:
                        live_result = value
                        if value:
                            ogg, text_reply, model = value
                            if ogg:
                                await m.answer_voice(BufferedInputFile(ogg, filename='gemini_live_response.ogg'), caption='🎙️ Gemini Live')
                            elif text_reply:
                                await m.answer(text_reply, reply_markup=menu.speaking_menu(vip=billing.is_vip(m.chat.id)))
                else:
                    if isinstance(value, Exception):
                        feedback_error = value
                    else:
                        feedback_result = value
                        if isinstance(value, dict):
                            result = value
                            try:
                                score = float(result.get('score_10', 0) or 0)
                            except Exception:
                                score = 0.0
                            session_id = active.get('id') if active else learner.start_speaking_session(m.chat.id, None, mode='free', title='Voice tự do')
                            challenge_id = active.get('challenge_id') if active else None
                            mode = active.get('mode') if active else 'free'
                            try:
                                learner.create_speaking_turn(session_id, m.chat.id, result, mode=mode, challenge_id=challenge_id)
                                stats = learner.speaking_stats(m.chat.id)
                                learner.update_student(m.chat.id, speaking=stats['avg_score'], sessions=current['sessions'] + 1)
                            except Exception as exc:
                                config.logger.warning('[Speaking] persistence/progress failed: %s', str(exc)[:400])
                            memory = None
                            try:
                                memory = await asyncio.to_thread(teacher_memory.record_voice_feedback, m.chat.id, result, private=private_chat)
                            except Exception as exc:
                                config.logger.warning('[Speaking] learner memory update failed: %s', str(exc)[:300])

                            feedback_html = (
                                f"🎤 <b>SPEAKING FEEDBACK</b>\n\n"
                                + (f"🎯 <b>{html.escape(str(active.get('title')))}</b>\n\n" if active and active.get('title') else '')
                                + f"📝 <b>Bạn nói:</b>\n{html.escape(str(result.get('transcript', '')))}\n\n"
                                f"✏️ <b>Câu sửa:</b>\n{html.escape(str(result.get('corrected', '')))}\n\n"
                                f"✅ <b>Tự nhiên hơn:</b>\n{html.escape(str(result.get('natural_version', '') or result.get('corrected', '')))}\n\n"
                                f"📖 <b>Grammar:</b> {html.escape(str(result.get('grammar_feedback', '')))}\n"
                                f"🧠 <b>Vocabulary:</b> {html.escape(str(result.get('vocabulary_feedback', '')))}\n"
                                f"🔊 <b>Pronunciation:</b> {html.escape(str(result.get('pronunciation_feedback', '')))}\n"
                                f"🌊 <b>Fluency:</b> {html.escape(str(result.get('fluency_feedback', '')))}\n\n"
                                f"⭐ <b>{html.escape(str(result.get('score_10', '-')))}/10</b>\n\n"
                                f"💬 {html.escape(str(result.get('encouragement', '')))}"
                                + _memory_note(memory)
                            )
                            markup = InlineKeyboardMarkup(inline_keyboard=[
                                [InlineKeyboardButton(text='🔁 Nói lại câu đúng', callback_data='speak:retry')],
                                [InlineKeyboardButton(text='🎯 Bài nói mới', callback_data=f"speak:new:{mode}"), InlineKeyboardButton(text='📊 Thống kê', callback_data='speak:stats')],
                                [InlineKeyboardButton(text='🏠 Luyện nói', callback_data='menu:speaking')],
                            ])
                            await m.answer(feedback_html, parse_mode='HTML', reply_markup=markup)

        if feedback_error:
            config.logger.warning('[VoiceCoach] text feedback unavailable: %s', str(feedback_error)[:500])
        if live_error:
            config.logger.warning('[Gemini-Live] native audio unavailable: %s', str(live_error)[:500])

        if live_error and not live_result and isinstance(feedback_result, dict):
            fallback_text = str(feedback_result.get('natural_version') or feedback_result.get('corrected') or '').strip()
            if fallback_text:
                try:
                    wav, voice_name = await asyncio.wait_for(asyncio.to_thread(tts.synthesize_fast, fallback_text, 'en-US'), timeout=20)
                    await m.answer_voice(BufferedInputFile(wav, filename='speaking_tts_fallback.wav'), caption=f'🔊 Gemini TTS · {voice_name}')
                except Exception as exc:
                    config.logger.warning('[Speaking-TTS-Fallback] unavailable type=%s detail=%r', type(exc).__name__, str(exc)[:300])

        if not isinstance(feedback_result, dict) and not live_result:
            raise RuntimeError('speaking response unavailable')

    except Exception as e:
        config.logger.exception('[VoiceCoach] voice processing failed: %s', str(e)[:500])
        await m.answer('⚠️ Tôi chưa thể xử lý voice lúc này. Bạn thử gửi lại sau một chút nhé.', reply_markup=menu.speaking_menu(vip=billing.is_vip(m.chat.id)))
