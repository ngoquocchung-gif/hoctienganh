from .common import *
from system import language, review_coach

router = Router()
learner.init_db()


def _settings_summary(student, account):
    daily = int(account.get('daily_goal') or 1)
    notify = 'Bật' if int(account.get('notifications_enabled') or 0) else 'Tắt'
    autoplay = 'Bật' if int(account.get('auto_play_audio') or 0) else 'Tắt'
    translation = 'Hiện' if int(account.get('show_translation') or 0) else 'Ẩn'
    voice = account.get('voice') or 'Tự động luân phiên'
    speed = float(account.get('voice_speed') or 1.0)
    return (
        '⚙️ **HỒ SƠ & CÀI ĐẶT**\n\n'
        f'🇬🇧 Trình độ: **{student["level"]}** → **{student["target_level"]}**\n'
        f'🎯 Mục tiêu: **{student["goal"]}**\n'
        f'🗣️ Sửa lỗi: **{student["correction_mode"]}**\n'
        f'🌐 Hỗ trợ ngôn ngữ: **{language.label(student)}**\n'
        f'👩‍🏫 Giáo viên: **{student["teacher_style"]}**\n'
        f'🔊 Giọng đọc: **{voice}** · tốc độ **{speed:.1f}x**\n'
        f'📅 Mục tiêu mỗi ngày: **{daily} bài**\n'
        f'🔔 Thông báo: **{notify}**\n'
        f'🔊 Tự phát audio: **{autoplay}**\n'
        f'🇻🇳 Bản dịch: **{translation}**'
    )


@router.callback_query(F.data.startswith('settings:'))
async def cb_settings_action(c: CallbackQuery):
    action = c.data.split(':', 1)[1]
    await c.answer()
    if action == 'overview':
        s = learner.get_student(c.message.chat.id)
        a = learner.get_user_account(c.message.chat.id)
        await _safe_edit_message(c.message, _settings_summary(s, a), menu.settings_menu())
    elif action == 'profile':
        a = learner.get_user_account(c.message.chat.id)
        p = learner.progress(c.message.chat.id)
        name = a.get('full_name') or a.get('display_name') or 'Chưa đặt'
        username = ('@' + a['username']) if a.get('username') else 'Chưa có'
        await _safe_edit_message(c.message,
            f'👤 **HỒ SƠ HỌC VIÊN**\n\n'
            f'👋 Tên: **{name}**\n'
            f'🔗 Username: **{username}**\n'
            f'🇬🇧 Level: **{p["level"]}** → **{p["target_level"]}**\n'
            f'🎯 Mục tiêu: **{a.get("learning_goal") or a.get("goal") or "Chưa đặt"}**\n'
            f'🔥 Streak: **{p["streak"]} ngày**\n'
            f'📚 Sessions: **{a.get("sessions") or 0}**\n'
            f'🧠 Từ đã lưu: **{p["vocab_count"]}**\n'
            f'⚠️ Lỗi đã ghi nhớ: **{p["mistakes"]}**', menu.profile_menu())
    elif action == 'level':
        await _safe_edit_message(c.message, '🇬🇧 **CHỌN TRÌNH ĐỘ**\n\nChọn mức gần với bạn nhất. Bạn có thể thay đổi sau.', menu.level_menu())
    elif action == 'target':
        s = learner.get_student(c.message.chat.id)
        await _safe_edit_message(c.message, f'🏁 **TRÌNH ĐỘ MỤC TIÊU**\n\nTrình độ hiện tại: **{s["level"]}**. Bạn muốn đạt tới trình độ nào?', menu.target_level_menu())
    elif action == 'goal':
        await _safe_edit_message(c.message, '🎯 **MỤC TIÊU HỌC**\n\nBạn muốn dùng tiếng Anh chủ yếu cho việc gì?', menu.goal_menu())
    elif action == 'correction':
        await _safe_edit_message(c.message, '🗣️ **CHẾ ĐỘ SỬA LỖI**\n\nChọn mức độ can thiệp khi bạn đang nói chuyện:', menu.correction_menu())
    elif action == 'language':
        s = learner.get_student(c.message.chat.id)
        await _safe_edit_message(c.message, language.settings_text(s), menu.language_menu())
    elif action == 'teacher':
        await _safe_edit_message(c.message, '🎭 **PHONG CÁCH GIÁO VIÊN**\n\nChọn cách giáo viên giao tiếp với bạn. Đây chỉ là phong cách; muốn học theo lộ trình 1–1 hãy bấm **👩‍🏫 Gặp giáo viên**:', menu.teacher_menu())
    elif action == 'voice':
        await _safe_edit_message(c.message, '🔊 **GIỌNG ĐỌC**\n\nHiện hệ thống tự luân phiên các giọng Gemini TTS khả dụng để tránh lặp giọng. Tốc độ mặc định là 1.0x.', menu.voice_menu())
    elif action == 'daily':
        await _safe_edit_message(c.message, '📅 **MỤC TIÊU MỖI NGÀY**\n\nChọn số bài luyện bạn muốn hoàn thành mỗi ngày.', menu.daily_goal_menu())
    elif action == 'audio':
        a = learner.get_user_account(c.message.chat.id)
        await _safe_edit_message(c.message, f'🔊 **AUDIO & HIỂN THỊ**\n\nTự phát audio: **{"Bật" if a.get("auto_play_audio") else "Tắt"}**\nBản dịch: **{"Hiện" if a.get("show_translation") else "Ẩn"}**', menu.audio_settings_menu())
    elif action == 'notifications':
        a = learner.get_user_account(c.message.chat.id)
        await _safe_edit_message(c.message, f'🔔 **THÔNG BÁO**\n\nTrạng thái: **{"Bật" if a.get("notifications_enabled") else "Tắt"}**\n\n{review_coach.settings_note()}', menu.notification_menu())


@router.callback_query(F.data.startswith('setlevel:'))
async def cb_setlevel(c: CallbackQuery):
    level = c.data.split(':', 1)[1]
    learner.update_student(c.message.chat.id, level=level)
    learner.update_user_settings(c.message.chat.id, current_level=level)
    await c.answer(f'Đã chọn {level}')
    await _safe_edit_message(c.message, f'✅ Đã đặt trình độ hiện tại: **{level}**', menu.settings_menu())


@router.callback_query(F.data.startswith('settarget:'))
async def cb_settarget(c: CallbackQuery):
    level = c.data.split(':', 1)[1]
    if level not in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2'):
        await c.answer()
        return
    learner.update_student(c.message.chat.id, target_level=level)
    learner.update_user_profile(c.message.chat.id, target_level=level)
    await c.answer(f'Mục tiêu {level}')
    await _safe_edit_message(c.message, f'✅ Trình độ mục tiêu: **{level}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setgoal:'))
async def cb_setgoal(c: CallbackQuery):
    mode = c.data.split(':', 1)[1]
    labels = {'conversation': 'Giao tiếp', 'business': 'Công việc', 'travel': 'Du lịch', 'exam': 'Thi cử', 'fluency': 'Tự tin nói chuyện', 'general': 'Học toàn diện'}
    value = labels.get(mode, mode)
    learner.update_student(c.message.chat.id, goal=value)
    learner.update_user_profile(c.message.chat.id, learning_goal=value)
    await c.answer('Đã cập nhật mục tiêu')
    await _safe_edit_message(c.message, f'✅ Mục tiêu học: **{value}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setcorrection:'))
async def cb_setcorrection(c: CallbackQuery):
    mode = c.data.split(':', 1)[1]
    labels = {'gentle': 'Nhẹ nhàng', 'teacher': 'Giáo viên', 'strict': 'Sửa kỹ', 'conversation': 'Không sửa khi nói'}
    value = labels.get(mode, mode)
    learner.update_student(c.message.chat.id, correction_mode=value)
    await c.answer('Đã chọn chế độ')
    await _safe_edit_message(c.message, f'✅ Chế độ sửa lỗi: **{value}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setsupport:'))
async def cb_set_support(c: CallbackQuery):
    value = c.data.split(':', 1)[1]
    labels = {k: v['label'] for k, v in language.MODES.items()}
    if value not in language.MODES:
        value = 'support'
    learner.update_student(c.message.chat.id, language_support=value, explanation_language='vi' if value != 'immersion' else 'en')
    learner.update_user_settings(c.message.chat.id, language='vi' if value != 'immersion' else 'en')
    await c.answer('Đã cập nhật cách hỗ trợ ngôn ngữ')
    await _safe_edit_message(c.message, f'✅ Cách hỗ trợ ngôn ngữ: **{labels[value]}**\n\n{language.MODES[value]["description"]}', menu.settings_menu())


@router.callback_query(F.data.startswith('setlang:'))
async def cb_setlang(c: CallbackQuery):
    lang = c.data.split(':', 1)[1]
    learner.update_student(c.message.chat.id, explanation_language='vi' if lang == 'vi' else 'en', language_support='support' if lang == 'vi' else 'immersion')
    learner.update_user_settings(c.message.chat.id, language='vi' if lang == 'vi' else 'en')
    await c.answer('Đã cập nhật')
    await _safe_edit_message(c.message, '✅ Ngôn ngữ giải thích: **Tiếng Việt**' if lang == 'vi' else '✅ Explanation language: **English**', menu.settings_menu())


@router.callback_query(F.data.startswith('setteacher:'))
async def cb_setteacher(c: CallbackQuery):
    key = c.data.split(':', 1)[1]
    labels = {'friendly': 'Friendly Teacher', 'strict': 'Strict Teacher', 'partner': 'Conversation Partner', 'exam': 'IELTS / Exam Coach', 'business': 'Business English Coach'}
    value = labels.get(key, key)
    learner.update_student(c.message.chat.id, teacher_style=value)
    await c.answer('Đã chọn giáo viên')
    await _safe_edit_message(c.message, f'👩‍🏫 Giáo viên AI hiện tại: **{value}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setdaily:'))
async def cb_setdaily(c: CallbackQuery):
    value = max(1, min(10, int(c.data.split(':', 1)[1])))
    learner.update_user_settings(c.message.chat.id, daily_goal=value)
    await c.answer(f'{value} bài/ngày')
    await _safe_edit_message(c.message, f'✅ Mục tiêu mỗi ngày: **{value} bài**', menu.settings_menu())


@router.callback_query(F.data.startswith('setnotify:'))
async def cb_setnotify(c: CallbackQuery):
    value = 1 if c.data.split(':', 1)[1] == 'on' else 0
    learner.update_user_settings(c.message.chat.id, notifications_enabled=value)
    await c.answer('Đã cập nhật thông báo')
    await _safe_edit_message(c.message, f'🔔 Thông báo: **{"Bật" if value else "Tắt"}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setaudio:'))
async def cb_setaudio(c: CallbackQuery):
    value = 1 if c.data.split(':', 1)[1] == 'on' else 0
    learner.update_user_settings(c.message.chat.id, auto_play_audio=value)
    await c.answer('Đã cập nhật audio')
    await _safe_edit_message(c.message, f'🔊 Tự phát audio: **{"Bật" if value else "Tắt"}**', menu.settings_menu())


@router.callback_query(F.data.startswith('settranslation:'))
async def cb_settranslation(c: CallbackQuery):
    value = 1 if c.data.split(':', 1)[1] == 'on' else 0
    learner.update_user_settings(c.message.chat.id, show_translation=value)
    await c.answer('Đã cập nhật hiển thị')
    await _safe_edit_message(c.message, f'🇻🇳 Bản dịch: **{"Hiện" if value else "Ẩn"}**', menu.settings_menu())


@router.callback_query(F.data.startswith('setvoice:'))
async def cb_setvoice(c: CallbackQuery):
    value = c.data.split(':', 1)[1]
    learner.update_user_settings(c.message.chat.id, voice='' if value == 'auto' else value)
    await c.answer('Đã cập nhật giọng đọc')
    await _safe_edit_message(c.message, '🔊 Đã đặt chế độ giọng đọc.', menu.settings_menu())
