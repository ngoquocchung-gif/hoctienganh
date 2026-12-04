from .common import *
from appchat.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
from system import language

router = Router()
learner.init_db()

@router.message(CommandStart())
async def start(m: Message):
    s = learner.get_student(m.chat.id)
    await menu.send_main_menu(m, _home_text(s), vip=billing.is_vip(m.chat.id))


@router.message(Command('hoithoai'))
async def live_conversation(m: Message):
    if not config.WEBAPP_BASE_URL:
        await m.answer('⚠️ WebApp hội thoại Live chưa được cấu hình WEBAPP_BASE_URL.')
        return
    if not billing.is_vip(m.chat.id):
        await m.answer('👑 **Hội thoại AI Live**\n\nTính năng nói chuyện realtime bằng Gemini 3.8 Live dành cho thành viên VIP.\n\nHãy mở **/vip** để nâng cấp.', parse_mode='Markdown')
        return
    url=f'{config.WEBAPP_BASE_URL}/webapp/voice'
    markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🎙️ MỞ PHÒNG HỘI THOẠI LIVE', web_app=WebAppInfo(url=url))]])
    await m.answer('🎙️ **HỘI THOẠI AI LIVE**\n\nBạn sẽ nói chuyện trực tiếp với Gemini 3.8 Live bằng microphone.\n\n• Không cần gửi voice message\n• AI nghe và trả lời realtime\n• Có phụ đề hội thoại\n• Phù hợp luyện speaking tự nhiên\n\nNhấn nút bên dưới để mở phòng.', reply_markup=markup, parse_mode='Markdown')

@router.message(Command('phiendich'))
async def live_translator(m: Message):
    if not config.WEBAPP_BASE_URL:
        await m.answer('⚠️ WebApp phiên dịch Live chưa được cấu hình WEBAPP_BASE_URL.')
        return
    if not billing.is_vip(m.chat.id):
        await m.answer('👑 **Phiên dịch giọng nói Live**\n\nTính năng phiên dịch giọng nói trực tiếp hai chiều dành cho thành viên VIP. Hãy mở **/vip** để nâng cấp.', parse_mode='Markdown')
        return
    url = f'{config.WEBAPP_BASE_URL}/webapp/translator'
    markup = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🌐 MỞ PHIÊN DỊCH LIVE', web_app=WebAppInfo(url=url))]])
    await m.answer('🌐 **PHIÊN DỊCH GIỌNG NÓI LIVE**\n\n• Dịch trực tiếp giọng nói sang giọng nói bằng Gemini 3.5 Live Translate\n• Tự động hai chiều: mỗi người nói ngôn ngữ của mình, không cần bấm đổi chiều\n• Chọn cặp ngôn ngữ bất kỳ trong hơn 70 ngôn ngữ (mặc định Việt ⇄ Anh)\n• Phụ đề song ngữ, thống kê và lịch sử văn bản (không lưu âm thanh)\n• 🎧 Nên dùng tai nghe\n\nNhấn nút bên dưới để bắt đầu.', reply_markup=markup, parse_mode='Markdown')


@router.message(Command('help'))
async def help_command(m: Message):
    await menu.send_main_menu(m, help_text(), vip=billing.is_vip(m.chat.id))


@router.message(Command('profile'))
async def profile(m: Message):
    s = learner.get_student(m.chat.id)
    a = learner.get_user_account(m.chat.id)
    p = learner.progress(m.chat.id)
    vip = __import__('system.billing', fromlist=['get_subscription','quota_status'])
    sub = vip.get_subscription(m.chat.id)
    q = vip.quota_status(m.chat.id)
    name = a.get('full_name') or a.get('display_name') or 'Chưa đặt'
    username = ('@' + a['username']) if a.get('username') else 'Chưa có'
    await m.answer(
        f"👤 **HỒ SƠ HỌC VIÊN**\n\n"
        f"👋 Tên: **{name}**\n"
        f"🔗 Username: **{username}**\n"
        f"🇬🇧 Level: **{p['level']}** → **{p['target_level']}**\n"
        f"🎯 Mục tiêu: **{a.get('learning_goal') or s['goal']}**\n"
        f"🔥 Streak: **{p['streak']}** ngày\n"
        f"📚 Sessions: **{a.get('sessions') or 0}**\n"
        f"🧠 Từ đã lưu: **{p['vocab_count']}**\n"
        f"⚠️ Lỗi đã ghi nhớ: **{p['mistakes']}**\n"
        f"👑 VIP: **{sub['name'] if sub and sub['status']=='active' else 'FREE'}**\n"
        f"🤖 AI tháng này: **{q['used']}/{q['limit']}** lượt\n\n"
        "Dùng `/start` để mở bảng lựa chọn.", reply_markup=menu.profile_menu(), parse_mode='Markdown')


@router.message(Command('progress'))
async def progress(m: Message):
    s = learner.progress(m.chat.id)
    await m.answer(
        f"📊 **TIẾN ĐỘ**\n\n"
        f"Level: {s['level']} → {s['target_level']}\n"
        f"🗣️ Speaking: {s['speaking']:.1f}/10\n"
        f"🎧 Listening: {s['listening']:.1f}/10\n"
        f"📖 Grammar: {s['grammar']:.1f}/10\n"
        f"🧠 Vocabulary: {s['vocabulary']:.1f}/10\n"
        f"✍️ Writing: {s['writing']:.1f}/10\n\n"
        f"📚 Từ đã lưu: {s['vocab_count']}\n"
        f"⚠️ Lỗi đã ghi nhớ: {s['mistakes']}\n"
        f"🔥 Streak: {s['streak']}", parse_mode='Markdown')


@router.callback_query(F.data == 'menu:home')
async def cb_home(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    await menu.edit_to_main_menu(c.message, vip=billing.is_vip(c.message.chat.id))


@router.message(F.text == '🏠 Menu chính')
async def kb_home(m: Message):
    await menu.send_main_menu(m, '🏠 **MENU CHÍNH**', vip=billing.is_vip(m.chat.id))


@router.message(F.text == '📚 Học hôm nay')
async def kb_lesson(m: Message):
    await m.answer('📚 **HỌC HÔM NAY**', reply_markup=menu.back_home(), parse_mode='Markdown')


@router.message(F.text == '🎤 Luyện nói')
async def kb_speaking(m: Message):
    await m.answer('🎤 **LUYỆN NÓI**', reply_markup=menu.speaking_menu(vip=billing.is_vip(m.chat.id)), parse_mode='Markdown')


@router.message(F.text == '🧠 Từ vựng')
async def kb_vocab(m: Message):
    await m.answer('🧠 **TỪ VỰNG**', reply_markup=menu.vocab_menu(), parse_mode='Markdown')


@router.message(F.text == '📖 Ngữ pháp')
async def kb_grammar(m: Message):
    await m.answer('📖 **NGỮ PHÁP**', reply_markup=menu.grammar_menu(), parse_mode='Markdown')


@router.message(F.text == '🎧 Luyện nghe')
async def kb_listening(m: Message):
    await m.answer('🎧 **LUYỆN NGHE**', reply_markup=menu.listening_menu(), parse_mode='Markdown')


@router.message(F.text == '💬 Hội thoại AI')
async def kb_chat(m: Message):
    s = learner.get_student(m.chat.id)
    active = learner.get_active_chat_session(m.chat.id)
    state = 'đang có một phiên hội thoại' if active else 'chưa có phiên hội thoại'
    await m.answer(f'💬 **HỘI THOẠI TỰ DO**\n\nTrình độ: **{s["level"]}** · Mục tiêu: **{s["goal"]}**\nTrạng thái: **{state}**', reply_markup=menu.chat_menu(), parse_mode='Markdown')


@router.message(F.text == '📝 Quiz')
async def kb_quiz(m: Message):
    await m.answer('📝 **QUIZ**', reply_markup=menu.quiz_menu(), parse_mode='Markdown')


@router.message(F.text == '✍️ Luyện viết')
async def kb_writing(m: Message):
    await m.answer('✍️ **LUYỆN VIẾT**', reply_markup=menu.writing_menu(), parse_mode='Markdown')


@router.message(F.text == '🎭 Hội thoại tình huống')
async def kb_roleplay(m: Message):
    await m.answer('🎭 **HỘI THOẠI TÌNH HUỐNG**', reply_markup=menu.roleplay_menu(), parse_mode='Markdown')


@router.message(F.text == '📊 Tiến độ')
async def kb_progress(m: Message):
    s = learner.progress(m.chat.id)
    await m.answer(f'📊 **TIẾN ĐỘ CỦA BẠN**\n\n🇬🇧 Level: **{s["level"]}** → **{s["target_level"]}**\n\n🗣️ Speaking: {s["speaking"]:.1f}/10\n🎧 Listening: {s["listening"]:.1f}/10\n📖 Grammar: {s["grammar"]:.1f}/10\n🧠 Vocabulary: {s["vocabulary"]:.1f}/10\n✍️ Writing: {s["writing"]:.1f}/10\n\n📚 Từ đã lưu: {s["vocab_count"]}\n⚠️ Lỗi đã ghi nhớ: {s["mistakes"]}\n🔥 Streak: {s["streak"]}', reply_markup=menu.back_home(), parse_mode='Markdown')


@router.message(F.text == '⚙️ Hồ sơ & cài đặt')
async def kb_settings(m: Message):
    await m.answer('⚙️ **HỒ SƠ & CÀI ĐẶT**', reply_markup=menu.settings_menu(), parse_mode='Markdown')


@router.message(F.text == '👑 VIP')
async def kb_vip(m: Message):
    await m.answer('👑 **VIP**', reply_markup=menu.vip_menu(), parse_mode='Markdown')


@router.message(F.text == '🎓 IELTS & SAT')
async def kb_exam(m: Message):
    if not billing.is_vip(m.chat.id):
        await m.answer('👑 **IELTS & SAT là tính năng VIP.**\n\nVui lòng nâng cấp VIP để sử dụng.', reply_markup=menu.vip_menu(), parse_mode='Markdown')
        return
    if not config.WEBAPP_BASE_URL:
        await menu.send_main_menu(m, '⚠️ WebApp chưa được cấu hình.', vip=True)
        return
    await m.answer(vip_webapp_text(), reply_markup=vip_webapp_markup(), parse_mode='HTML')


@router.callback_query(F.data == 'menu:listening')
async def cb_listening(c: CallbackQuery):
    await _edit(c, _menu_text('listening'), menu.listening_menu())

@router.callback_query(F.data == 'menu:speaking')
async def cb_speaking(c: CallbackQuery):
    await _edit(c, _menu_text('speaking'), menu.speaking_menu(vip=billing.is_vip(c.message.chat.id)))

@router.callback_query(F.data == 'vip:exam')
async def cb_vip_exam(c: CallbackQuery):
    if not billing.is_vip(c.message.chat.id):
        await require_vip(c, 'exam')
        return
    if not config.WEBAPP_BASE_URL:
        await c.answer('WebApp chưa được cấu hình.', show_alert=True)
        return
    await c.answer()
    await c.message.answer(vip_webapp_text(), reply_markup=vip_webapp_markup(), parse_mode='HTML')


@router.callback_query(F.data == 'menu:vocab')
async def cb_vocab(c: CallbackQuery):
    await _edit(c, _menu_text('vocab'), menu.vocab_menu())


@router.callback_query(F.data == 'menu:writing')
async def cb_writing(c: CallbackQuery):
    await _edit(c, '✍️ **LUYỆN VIẾT**\n\nChọn dạng bài bạn muốn luyện:', menu.writing_menu())


@router.callback_query(F.data == 'menu:grammar')
async def cb_grammar(c: CallbackQuery):
    await _edit(c, _menu_text('grammar'), menu.grammar_menu())


@router.callback_query(F.data == 'menu:chat')
async def cb_chat(c: CallbackQuery):
    s = learner.get_student(c.message.chat.id)
    active = learner.get_active_chat_session(c.message.chat.id)
    state = 'đang có một phiên hội thoại' if active else 'chưa có phiên hội thoại'
    await _edit(c, f'💬 **HỘI THOẠI TỰ DO**\n\nTrình độ: **{s["level"]}** · Mục tiêu: **{s["goal"]}**\nTrạng thái: **{state}**\n\nBạn có thể nói chuyện tự nhiên với AI bằng tiếng Anh. Bot sẽ nhớ các lượt gần nhất trong phiên, sửa lỗi vừa đủ và luôn cố gắng giữ cuộc trò chuyện tiếp tục.', menu.chat_menu())

@router.callback_query(F.data == 'menu:roleplay')
async def cb_roleplay(c: CallbackQuery):
    await _edit(c, _menu_text('roleplay'), menu.roleplay_menu())


@router.callback_query(F.data == 'menu:quiz')
async def cb_quiz(c: CallbackQuery):
    await _edit(c, _menu_text('quiz'), menu.quiz_menu())


@router.callback_query(F.data == 'menu:vip')
async def cb_vip(c: CallbackQuery):
    await _edit(c, '👑 **CÁC GÓI VIP**\n\nChọn gói VIP bạn muốn đăng ký:', menu.vip_menu())


@router.callback_query(F.data == 'menu:settings')
async def cb_settings(c: CallbackQuery):
    await _edit(c, _menu_text('settings'), menu.settings_menu())


@router.callback_query(F.data == 'menu:progress')
async def cb_progress(c: CallbackQuery):
    s = learner.progress(c.message.chat.id)
    await _edit(c,
        f"📊 **TIẾN ĐỘ CỦA BẠN**\n\n"
        f"🇬🇧 Level: **{s['level']}** → **{s['target_level']}**\n\n"
        f"🗣️ Speaking: {s['speaking']:.1f}/10\n"
        f"🎧 Listening: {s['listening']:.1f}/10\n"
        f"📖 Grammar: {s['grammar']:.1f}/10\n"
        f"🧠 Vocabulary: {s['vocabulary']:.1f}/10\n"
        f"✍️ Writing: {s['writing']:.1f}/10\n\n"
        f"📚 Từ đã lưu: {s['vocab_count']}\n"
        f"⚠️ Lỗi đã ghi nhớ: {s['mistakes']}\n"
        f"🔥 Streak: {s['streak']}", menu.back_home())


