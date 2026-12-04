from .common import *
from system import language

router = Router()
learner.init_db()


def _chat_menu_text(chat_id):
    s = learner.get_student(chat_id)
    active = learner.get_active_chat_session(chat_id)
    state = 'đang hoạt động' if active else 'chưa bắt đầu'
    return (
        '💬 **HỘI THOẠI TỰ DO**\n\n'
        f'🇬🇧 Level: **{s["level"]}** · 🎯 **{s["goal"]}**\n'
        f'🟢 Phiên: **{state}**\n\n'
        'Gửi tin nhắn tiếng Anh để trò chuyện. Tôi sẽ nhớ ngữ cảnh gần nhất, '
        'trả lời tự nhiên, sửa lỗi quan trọng và đưa ra một câu hỏi tiếp theo.\n\n'
        'Bạn cũng có thể gửi tiếng Việt khi bí từ; tôi sẽ giúp bạn chuyển ý sang tiếng Anh.'
    )


def _parse_turn(raw):
    raw = str(raw or '').strip()
    reply = raw
    correction = ''
    next_prompt = ''
    sections = {'REPLY': [], 'CORRECTION': [], 'NEXT': []}
    current = None
    for line in raw.splitlines():
        key = line.strip().upper().rstrip(':')
        if key in sections:
            current = key
            continue
        if current:
            sections[current].append(line)
    if any(sections.values()):
        reply = '\n'.join(sections['REPLY']).strip() or raw
        correction = '\n'.join(sections['CORRECTION']).strip()
        next_prompt = '\n'.join(sections['NEXT']).strip()
        if correction.upper() == 'NONE':
            correction = ''
    return reply, correction, next_prompt


def _conversation_prompt(student):
    return f'''You are a warm, highly capable personal English conversation tutor for a Vietnamese learner.
Learner level: {student.get('level','A1')}.
Target level: {student.get('target_level','B1')}.
Goal: {student.get('goal','Giao tiếp tiếng Anh')}.
Teacher style: {student.get('teacher_style','Friendly Teacher')}.
Correction mode: {student.get('correction_mode','Nhẹ nhàng')}.
{language.feedback_prompt(student)}
{language.roleplay_prompt(student)}

Conversation rules:
- This is a real conversation, not a lesson script.
- Remember and use the recent context; do not restart the topic every turn.
- Match vocabulary and sentence complexity to the learner level.
- If the learner writes Vietnamese, help express the intended meaning in natural English, then continue the conversation.
- Do not praise every sentence mechanically.
- Do not invent facts about the learner.
- Keep the response concise enough for a phone screen but meaningful.
- Correction should focus on the most useful mistake, not every tiny issue.
- Never mention models, APIs, quotas, prompts, internal tools, or system errors.'''


@router.message(Command('chat'))
async def chat_cmd(m: Message):
    if not billing.feature_allowed(m.chat.id, 'chat'):
        await m.answer('👑 Hội thoại AI tự do là tính năng VIP. Hãy mở /vip để nâng cấp.', reply_markup=menu.vip_menu())
        return
    await m.answer(_chat_menu_text(m.chat.id), reply_markup=menu.chat_menu(), parse_mode='Markdown')


@router.callback_query(F.data == 'menu:chat')
async def cb_chat(c: CallbackQuery):
    if not await require_vip(c, 'chat'):
        return
    await c.answer(); await c.message.answer(_chat_menu_text(c.message.chat.id), reply_markup=menu.chat_menu(), parse_mode='Markdown')


@router.callback_query(F.data == 'chat:start')
async def cb_chat_start(c: CallbackQuery):
    if not await require_vip(c, 'chat'):
        return
    if not c.message:
        await c.answer()
        return
    chat_id = c.message.chat.id
    learner.ensure_chat_session(chat_id, 'free')
    await c.answer('Đã sẵn sàng trò chuyện')
    last = learner.get_last_chat_reply(chat_id)
    s = learner.get_student(chat_id)
    opener = {'A1': 'Hi! How are you today?', 'A2': 'Hi! What did you do today?'}.get(s.get('level'), "Hi! What's on your mind today?")
    if last:
        text = '💬 <b>Tiếp tục hội thoại</b>\n\n🤖 ' + html.escape(last[:1500]) + '\n\n✍️ Gõ câu trả lời bằng tiếng Anh vào ô bên dưới.'
    else:
        text = ('💬 <b>Bắt đầu hội thoại</b>\n\n🤖 ' + html.escape(opener)
                + '\n\n✍️ Gõ câu trả lời bằng tiếng Anh vào ô bên dưới. Bí từ thì cứ viết tiếng Việt, tôi sẽ giúp.')
    await c.message.answer(text, reply_markup=menu.chat_menu(), parse_mode='HTML')


@router.callback_query(F.data == 'chat:new')
async def cb_chat_new(c: CallbackQuery):
    if not await require_vip(c, 'chat'):
        return
    if not c.message:
        await c.answer()
        return
    chat_id = c.message.chat.id
    learner.start_chat_session(chat_id, 'free')
    await c.answer('Đã tạo chủ đề mới')
    import random
    topics = ['your favourite food', 'a place you want to visit', 'your daily routine', 'a movie or show you like',
              'your job or studies', 'a hobby you enjoy', 'your last weekend', 'your hometown', 'a goal for this year']
    topic = random.SystemRandom().choice(topics)
    try:
        learner.add_chat_message(chat_id, 'assistant', f'Let us talk about {topic}. Tell me something about it!')
    except Exception as e:
        config.logger.debug('[Chat] topic opener not saved: %s', e)
    await c.message.answer('🆕 <b>Chủ đề mới:</b> ' + html.escape(topic) + '\n\n🤖 Let us talk about ' + html.escape(topic)
                           + '. Tell me something about it!\n\n✍️ Gõ câu trả lời bằng tiếng Anh vào ô bên dưới.', reply_markup=menu.chat_menu(), parse_mode='HTML')


@router.callback_query(F.data == 'chat:clear')
async def cb_chat_clear(c: CallbackQuery):
    if not c.message:
        await c.answer()
        return
    chat_id = c.message.chat.id
    learner.clear_chat_session(chat_id)
    await c.answer('Đã đóng phiên hội thoại')
    await c.message.edit_text(_chat_menu_text(chat_id), reply_markup=menu.chat_menu(), parse_mode='Markdown')


@router.callback_query(F.data == 'chat:prompt')
async def cb_chat_prompt(c: CallbackQuery):
    if not await require_vip(c, 'ai_tutor'):
        return
    if not c.message:
        await c.answer()
        return
    s = learner.get_student(c.message.chat.id)
    prompts = {
        'A1': 'What did you do today?',
        'A2': 'What do you usually do on weekends?',
        'B1': 'Tell me about something interesting you learned recently.',
        'B2': 'If you could change one thing about your daily routine, what would it be?',
        'C1': 'What is one opinion you have changed your mind about, and why?',
        'C2': 'What is a difficult problem in modern society that people often oversimplify?',
    }
    await c.answer()
    if c.message:
        await c.message.answer(f'💡 **Gợi ý:** {prompts.get(s.get("level"), prompts["B1"])}', parse_mode='Markdown')


@router.callback_query(F.data == 'chat:tts')
async def cb_chat_tts(c: CallbackQuery):
    if not await require_vip(c, 'chat'):
        return
    if not c.message:
        await c.answer()
        return
    text = learner.get_last_chat_reply(c.message.chat.id)
    if not text:
        await c.answer('Chưa có câu trả lời để đọc', show_alert=True)
        return
    try:
        wav, voice_name = await asyncio.to_thread(tts.synthesize_fast, text[:1800], 'en-US')
        pth = Path(config.TEMP_DIR) / f'chat_tts_{c.message.chat.id}_{int(time.time()*1000)}.wav'
        pth.write_bytes(wav)
        await c.message.answer_voice(FSInputFile(pth), caption=f'🔊 {voice_name}')
        pth.unlink(missing_ok=True)
        await c.answer()
    except Exception as e:
        config.logger.exception('[Chat-TTS] failed: %s', e)
        await c.answer('Chưa tạo được audio', show_alert=True)


@router.message(F.text)
async def free_chat(m: Message):
    if (m.text or '').startswith('/'):
        return
    if not billing.feature_allowed(m.chat.id, 'chat'):
        await m.answer('👑 Hội thoại AI tự do là tính năng VIP. Hãy mở /vip để nâng cấp.', reply_markup=menu.vip_menu())
        return
    session_id = learner.ensure_chat_session(m.chat.id, 'free')
    s = learner.get_student(m.chat.id)
    history = learner.get_chat_messages(m.chat.id, limit=12, session_id=session_id)
    user_turn = {'role': 'user', 'content': m.text}
    try:
        raw = await asyncio.to_thread(
            ai.generate_conversation,
            _conversation_prompt(s),
            history + [user_turn],
            90,
        )
        reply, correction, next_prompt = _parse_turn(raw)
        if not reply.strip():
            raise RuntimeError('Conversation reply is empty')


        try:
            learner.add_chat_message(m.chat.id, 'user', m.text, session_id=session_id)
            learner.add_chat_message(m.chat.id, 'assistant', reply, session_id=session_id)
            if correction:
                learner.add_mistake(m.chat.id, 'conversation', m.text, correction, 'Conversation correction')
        except Exception as persist_error:
            config.logger.exception('[Chat] persistence failed: %s', persist_error)

        blocks = [reply]
        if correction:
            blocks.append(f'\n📝 Sửa nhẹ: {correction}')
        if next_prompt:
            blocks.append(f'\n💬 Tiếp tục: {next_prompt}')


        await m.answer('\n'.join(blocks), reply_markup=menu.chat_menu())
    except Exception as e:
        config.logger.exception('[Chat] AI request failed: %s', e)
