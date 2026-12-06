from system import config
from appchat.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo


import asyncio
import json

_MAIN_MENU_STATE = config.DATA_DIR / 'main_menu_state.json'
_MAIN_MENU_LOCK = asyncio.Lock()

def _load_main_menu_state():
    try:
        if _MAIN_MENU_STATE.exists():
            data = json.loads(_MAIN_MENU_STATE.read_text(encoding='utf-8'))
            return {str(k): int(v) for k, v in data.items()}
    except Exception:
        pass
    return {}

_MAIN_MENU_MESSAGES = _load_main_menu_state()

def _save_main_menu_state():
    try:
        _MAIN_MENU_STATE.parent.mkdir(parents=True, exist_ok=True)
        _MAIN_MENU_STATE.write_text(json.dumps(_MAIN_MENU_MESSAGES, ensure_ascii=False), encoding='utf-8')
    except Exception:
        pass

async def register_main_menu(message):
    if not message or not message.chat:
        return message
    chat_id = str(message.chat.id)
    async with _MAIN_MENU_LOCK:
        old_id = _MAIN_MENU_MESSAGES.get(chat_id)
        if old_id and old_id != message.message_id:
            try:
                await message.bot.delete_message(chat_id=message.chat.id, message_id=old_id)
            except Exception:
                pass
        _MAIN_MENU_MESSAGES[chat_id] = message.message_id
        _save_main_menu_state()
    return message

async def clear_main_menu_for(message):
    if not message or not message.chat:
        return
    chat_id = str(message.chat.id)
    async with _MAIN_MENU_LOCK:
        old_id = _MAIN_MENU_MESSAGES.get(chat_id)
        if old_id and old_id != message.message_id:
            try:
                await message.bot.delete_message(chat_id=message.chat.id, message_id=old_id)
            except Exception:
                pass
        _MAIN_MENU_MESSAGES.pop(chat_id, None)
        _save_main_menu_state()

async def send_main_menu(message, text, vip=False, parse_mode='Markdown'):
    if not message or not message.chat:
        return None
    chat_id = str(message.chat.id)
    async with _MAIN_MENU_LOCK:
        old_id = _MAIN_MENU_MESSAGES.get(chat_id)
        if old_id:
            try:
                await message.bot.delete_message(chat_id=message.chat.id, message_id=old_id)
            except Exception:
                pass
            _MAIN_MENU_MESSAGES.pop(chat_id, None)
            _save_main_menu_state()
        sent = await message.answer(text, reply_markup=main_menu(vip=vip), parse_mode=parse_mode)
        _MAIN_MENU_MESSAGES[chat_id] = sent.message_id
        _save_main_menu_state()
        return sent

async def edit_to_main_menu(message, vip=False, text='🏠 **MENU CHÍNH**'):
    if not message or not message.chat:
        return None
    chat_id = str(message.chat.id)
    async with _MAIN_MENU_LOCK:
        old_id = _MAIN_MENU_MESSAGES.get(chat_id)
        if old_id and old_id != message.message_id:
            try:
                await message.bot.delete_message(chat_id=message.chat.id, message_id=old_id)
            except Exception:
                pass
        has_text = bool(getattr(message, 'text', None))
        if has_text:
            try:
                await message.edit_text(text, reply_markup=main_menu(vip=vip), parse_mode='Markdown')
                _MAIN_MENU_MESSAGES[chat_id] = message.message_id
                _save_main_menu_state()
                return message
            except Exception as e:
                if 'message is not modified' in str(e).lower():
                    _MAIN_MENU_MESSAGES[chat_id] = message.message_id
                    _save_main_menu_state()
                    return message
        try:
            await message.bot.delete_message(chat_id=message.chat.id, message_id=message.message_id)
        except Exception:
            pass
        sent = await message.bot.send_message(chat_id=message.chat.id, text=text, reply_markup=main_menu(vip=vip), parse_mode='Markdown')
        _MAIN_MENU_MESSAGES[chat_id] = sent.message_id
        _save_main_menu_state()
        return sent


def _btn(text: str, data: str):
    return InlineKeyboardButton(text=text, callback_data=data)


def main_menu(vip=False):
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('📚 Học hôm nay', 'menu:lesson'), _btn('🎤 Luyện nói', 'menu:speaking')],
        [_btn('🧠 Từ vựng', 'menu:vocab'), _btn('📖 Ngữ pháp', 'menu:grammar')],
        [InlineKeyboardButton(text='🗺️ 6000 từ Mindmap', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/tu6000/'))] if config.WEBAPP_BASE_URL else [_btn('🗺️ 6000 từ Mindmap', 'v6:home')],
        [_btn('🎧 Luyện nghe', 'menu:listening'), _btn('💬 Hội thoại AI', 'menu:chat')],
        [InlineKeyboardButton(text='🎙️ AI Live · VIP', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/voice'))] if config.WEBAPP_BASE_URL else [_btn('🎙️ AI Live · VIP', 'menu:chat')],
        [InlineKeyboardButton(text='🌐 Phiên dịch giọng nói Live', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/translator'))] if config.WEBAPP_BASE_URL and vip else [_btn('👑 Phiên dịch Live · VIP', 'vip:plans')],
        [InlineKeyboardButton(text='👩‍🏫 Gặp giáo viên', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip?teacher=1')), InlineKeyboardButton(text='🎓 IELTS & SAT', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip'))] if config.WEBAPP_BASE_URL and vip else [_btn('👑 Gặp giáo viên · VIP', 'vip:plans'), _btn('👑 IELTS & SAT · VIP', 'vip:exam')],
        [InlineKeyboardButton(text='📝 Tạo bài & hình ảnh', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/taobai'))] if config.WEBAPP_BASE_URL else [],
        [_btn('📝 Quiz', 'menu:quiz'), _btn('✍️ Luyện viết', 'menu:writing')],
        [_btn('📊 Tiến độ', 'menu:progress'), _btn('⚙️ Hồ sơ & cài đặt', 'menu:settings')],
        [_btn('👑 Nâng cấp VIP', 'menu:vip')],
    ])


def listening_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('▶️ Bài nghe mới', 'listening:new'), _btn('🎯 Chọn level', 'listening:level')],
        [_btn('📊 Thống kê nghe', 'listening:stats')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def writing_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('📝 Đoạn văn', 'writing:new:paragraph'), _btn('📧 Email', 'writing:new:email')],
        [_btn('💭 Nêu quan điểm', 'writing:new:opinion'), _btn('📖 Kể chuyện', 'writing:new:story')],
        [_btn('🧾 Viết thực tế', 'writing:new:practical')],
        [_btn('📊 Thống kê', 'writing:stats'), _btn('🎯 Level', 'writing:level')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def speaking_menu(vip=False):
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🎯 Bài nói mới', 'speak:new:free'), _btn('💬 Tự do', 'speak:free')],
        [InlineKeyboardButton(text='👩‍🏫 Gặp giáo viên', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip?teacher=1')), InlineKeyboardButton(text='🎓 IELTS & SAT', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip'))] if config.WEBAPP_BASE_URL and vip else [_btn('👑 Gặp giáo viên · VIP', 'vip:plans'), _btn('👑 IELTS & SAT · VIP', 'vip:exam')],
        [_btn('🔊 Phát âm', 'speak:pronunciation'), _btn('🖼️ Mô tả hình ảnh', 'speak:picture')],
        [_btn('🎭 Đóng vai', 'menu:roleplay'), _btn('📊 Thống kê nói', 'speak:stats')],
        [_btn('🇻🇳 Hướng dẫn bằng tiếng Việt', 'speak:vnhelp')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def chat_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('▶️ Bắt đầu / tiếp tục', 'chat:start'), _btn('🆕 Chủ đề mới', 'chat:new')],
        [_btn('💡 Gợi ý nói', 'chat:prompt'), _btn('🔊 Nghe câu cuối', 'chat:tts')],
        [_btn('🧹 Xóa phiên hiện tại', 'chat:clear')],
        [InlineKeyboardButton(text='🎓 Luyện thi IELTS và SAT', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip'))] if config.WEBAPP_BASE_URL else [_btn('🎭 Hội thoại tình huống', 'menu:roleplay')],
        [_btn('🏠 Menu chính', 'menu:home')],
    ])

def vocab_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🗺️ Lộ trình 6000 từ', 'v6:home'), _btn('📅 Học 6000 từ hôm nay', 'v6:start')],
        [_btn('📚 Học từ mới', 'vocab:new'), _btn('🔄 Ôn từ đã học', 'vocab:review')],
        [_btn('🎯 Từ hay quên', 'vocab:weak'), _btn('📊 Kho từ vựng', 'vocab:stats')],
        [_btn('🏠 Đời sống', 'vocab:topic:daily'), _btn('💼 Business', 'vocab:topic:business')],
        [_btn('✈️ Travel', 'vocab:topic:travel'), _btn('🍔 Restaurant', 'vocab:topic:restaurant')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def grammar_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🟢 Cơ bản', 'grammar:basic'), _btn('⏰ Các thì', 'grammar:tenses')],
        [_btn('❓ Câu hỏi', 'grammar:questions'), _btn('🔗 Câu điều kiện', 'grammar:conditionals')],
        [_btn('🧩 Giới từ', 'grammar:prepositions'), _btn('🗣️ Câu giao tiếp', 'grammar:conversation')],
        [_btn('🎯 Lỗi tôi hay mắc', 'grammar:weak')],
        [_btn('✨ Chủ điểm mới', 'grammar:new'), _btn('🔄 Ôn ngữ pháp', 'grammar:review')],
        [_btn('📊 Thống kê', 'grammar:stats')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def roleplay_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🌍 Chọn địa điểm', 'roleplay:places:0'), _btn('🎲 Địa điểm ngẫu nhiên', 'roleplay:random')],
        [_btn('🧭 Lọc theo khu vực', 'roleplay:groups')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def quiz_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🧠 Từ vựng', 'quiz:vocab'), _btn('📖 Ngữ pháp', 'quiz:grammar')],
        [_btn('🎧 Nghe hiểu', 'quiz:listening'), _btn('🖼️ Nhìn hình đoán từ', 'quiz:picture')],
        [_btn('🎤 Speaking Quiz', 'quiz:speaking'), _btn('🏆 Tổng hợp', 'quiz:mixed')],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def settings_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🇬🇧 Trình độ', 'settings:level'), _btn('🏁 Trình độ mục tiêu', 'settings:target')],
        [_btn('🎯 Mục tiêu học', 'settings:goal')],
        [_btn('🗣️ Chế độ sửa lỗi', 'settings:correction'), _btn('🔊 Giọng đọc', 'settings:voice')],
        [_btn('🇻🇳 Ngôn ngữ giải thích', 'settings:language'), _btn('🎭 Phong cách giáo viên', 'settings:teacher')],
        [_btn('📅 Mục tiêu mỗi ngày', 'settings:daily'), _btn('🔔 Thông báo', 'settings:notifications')],
        [_btn('🔊 Audio & bản dịch', 'settings:audio'), _btn('👤 Hồ sơ học viên', 'settings:profile')],
        [InlineKeyboardButton(text='🔑 Quản lý API Key', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/api-key'))] if config.WEBAPP_BASE_URL else [],
        [_btn('◀️ Quay lại', 'menu:home')],
    ])


def profile_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('⚙️ Cài đặt', 'settings:overview')],
        [_btn('📊 Tiến độ', 'menu:progress'), _btn('🏠 Menu chính', 'menu:home')],
    ])


def daily_goal_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('1 bài', 'setdaily:1'), _btn('2 bài', 'setdaily:2'), _btn('3 bài', 'setdaily:3')],
        [_btn('5 bài', 'setdaily:5'), _btn('10 bài', 'setdaily:10')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def notification_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🔔 Bật', 'setnotify:on'), _btn('🔕 Tắt', 'setnotify:off')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def audio_settings_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🔊 Audio ON', 'setaudio:on'), _btn('🔇 Audio OFF', 'setaudio:off')],
        [_btn('🇻🇳 Hiện bản dịch', 'settranslation:on'), _btn('🇬🇧 Ẩn bản dịch', 'settranslation:off')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def voice_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🔄 Tự động luân phiên', 'setvoice:auto')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])

def level_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('A1 – Beginner', 'setlevel:A1'), _btn('A2 – Elementary', 'setlevel:A2')],
        [_btn('B1 – Intermediate', 'setlevel:B1'), _btn('B2 – Upper Intermediate', 'setlevel:B2')],
        [_btn('C1 – Advanced', 'setlevel:C1'), _btn('C2 – Proficient', 'setlevel:C2')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def target_level_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('A2', 'settarget:A2'), _btn('B1', 'settarget:B1'), _btn('B2', 'settarget:B2')],
        [_btn('C1', 'settarget:C1'), _btn('C2', 'settarget:C2')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def goal_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🗣️ Giao tiếp', 'setgoal:conversation'), _btn('💼 Công việc', 'setgoal:business')],
        [_btn('✈️ Du lịch', 'setgoal:travel'), _btn('🎓 Thi cử', 'setgoal:exam')],
        [_btn('💬 Tự tin nói chuyện', 'setgoal:fluency'), _btn('📚 Học toàn diện', 'setgoal:general')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def correction_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🟢 Nhẹ nhàng', 'setcorrection:gentle'), _btn('🟡 Giáo viên', 'setcorrection:teacher')],
        [_btn('🔴 Sửa kỹ', 'setcorrection:strict'), _btn('💬 Không sửa khi nói', 'setcorrection:conversation')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def language_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🇻🇳 Hỗ trợ nhiều', 'setsupport:support')],
        [_btn('⚖️ Cân bằng', 'setsupport:balanced')],
        [_btn('🇬🇧 Immersion', 'setsupport:immersion')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def teacher_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('👩 Friendly Teacher', 'setteacher:friendly')],
        [_btn('👨 Strict Teacher', 'setteacher:strict')],
        [_btn('🎙️ Conversation Partner', 'setteacher:partner')],
        [_btn('🎯 IELTS / Exam Coach', 'setteacher:exam')],
        [_btn('💼 Business English Coach', 'setteacher:business')],
        [_btn('◀️ Cài đặt', 'menu:settings')],
    ])


def back_home():
    return InlineKeyboardMarkup(inline_keyboard=[[_btn('🏠 Menu chính', 'menu:home')]])


def lesson_actions():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('🔄 Học một bài khác', 'lesson:new')],
        [_btn('🏠 Menu chính', 'lesson:home')],
    ])


def vip_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [_btn('👑 Các gói VIP', 'vip:plans')],
        [_btn('📦 Gói hiện tại', 'vip:status')],
        [_btn('🧾 Đơn gần nhất', 'vip:last')],
        [_btn('🏠 Menu chính', 'menu:home')],
    ])

