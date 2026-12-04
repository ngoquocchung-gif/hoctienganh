import asyncio, time, html
from pathlib import Path
from appchat import Router, F
from appchat.filters import Command, CommandStart
from appchat.types import Message, CallbackQuery, BufferedInputFile, FSInputFile, InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
from appchat.exceptions import ChatBadRequest
from system import ai, config, learner, image, tts, menu, billing


def vip_webapp_markup():
    if not config.WEBAPP_BASE_URL:
        return menu.vip_menu()
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🎓 Luyện thi IELTS và SAT', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/vip'))]])

def vip_webapp_text():
    return '🎓 Luyện thi IELTS và SAT chạy trực tiếp trên WebApp bằng Gemini API key của bạn. Key không gửi về bot. Nhấn nút bên dưới để tiếp tục.'


def home_text(s):
    return (
        "🇬🇧 **ENGLISH COACH AI**\n"
        "━━━━━━━━━━━━━━━━━━━━\n\n"
        "🎓 **TRỢ LÝ HỌC TIẾNG ANH CÁ NHÂN**\n\n"
        "Một không gian học tiếng Anh hiện đại, nơi bạn có thể **học – luyện – thực hành – kiểm tra – theo dõi tiến bộ** ngay trên điện thoại.\n\n"
        "👨‍💻 **Tác giả:** Ngô Quốc Chung\n\n"
        "✨ **Bạn có thể làm gì với English Coach AI?**\n"
        "• 📚 Học bài theo trình độ và mục tiêu cá nhân\n"
        "• 🎤 Luyện nói với AI và được sửa lỗi\n"
        "• 🧠 Xây dựng và ôn tập vốn từ vựng\n"
        "• 📖 Học ngữ pháp theo từng chủ điểm\n"
        "• 🎧 Luyện nghe và kiểm tra khả năng hiểu\n"
        "• 🎭 Thực hành hội thoại trong hàng trăm tình huống thực tế\n"
        "• 📝 Làm Quiz để củng cố kiến thức\n"
        "• ✍️ Luyện viết và nhận phản hồi\n"
        "• 📊 Theo dõi tiến độ học tập của chính bạn\n\n"
        "🌟 **Học đúng trình độ – luyện đúng nhu cầu – tiến bộ từng ngày.**\n\n"
        f"📍 Trình độ hiện tại: **{s['level']}**\n"
        f"🎯 Mục tiêu: **{s['target_level']}**\n\n"
        "👉 Hãy chọn một chức năng bên dưới để bắt đầu.\n"
        "💡 Gõ **/help** bất cứ lúc nào nếu bạn muốn xem hướng dẫn đầy đủ."
    )


def help_text():
    return (
        "🇬🇧 **ENGLISH COACH AI – HƯỚNG DẪN SỬ DỤNG**\n"
        "━━━━━━━━━━━━━━━━━━━━\n\n"
        "🎓 **HỌC TIẾNG ANH THEO CÁCH CỦA BẠN**\n\n"
        "English Coach AI được thiết kế như một **gia sư tiếng Anh cá nhân**, giúp bạn học từ nền tảng đến nâng cao thông qua bài học, luyện tập và hội thoại thực tế.\n\n"
        "📚 **1. HỌC HÔM NAY**\n"
        "Nhận bài học được tạo theo trình độ và mục tiêu của bạn. Mỗi bài kết hợp từ vựng, mẫu câu, ngữ pháp và thực hành.\n\n"
        "🎤 **2. LUYỆN NÓI**\n"
        "Luyện hội thoại tự do, đóng vai, phỏng vấn, phát âm và mô tả hình ảnh. AI có thể đóng vai giáo viên để nhận xét và sửa lỗi.\n\n"
        "🧠 **3. TỪ VỰNG**\n"
        "Học từ mới, ôn lại từ đã học, tập trung vào những từ hay quên và xây dựng vốn từ theo chủ đề.\n"
        "🗺️ **6000 từ Mindmap** (`/tu6000`): 30 chủ đề giao tiếp × 200 từ, CEFR A1–C1, phiên âm Anh-Anh/Anh-Mỹ, flashcard SM-2, nghe, nói, quiz và lộ trình 300 ngày.\n\n"
        "📖 **4. NGỮ PHÁP**\n"
        "Luyện các thì, câu hỏi, câu điều kiện, giới từ, câu giao tiếp và những lỗi ngữ pháp bạn thường mắc.\n\n"
        "🎧 **5. LUYỆN NGHE**\n"
        "Rèn khả năng nghe hiểu thông qua nội dung thực tế và bài tập phù hợp với trình độ.\n\n"
        "🎭 **6. HỘI THOẠI TÌNH HUỐNG**\n"
        "Thực hành tiếng Anh trong các bối cảnh đời sống, công việc, du lịch và nhiều tình huống thực tế khác.\n\n"
        "📝 **7. QUIZ**\n"
        "Kiểm tra từ vựng, ngữ pháp, nghe hiểu, speaking hoặc làm bài tổng hợp.\n\n"
        "✍️ **8. LUYỆN VIẾT**\n"
        "Thực hành viết và từng bước cải thiện cách diễn đạt bằng tiếng Anh.\n\n"
        "📊 **9. TIẾN ĐỘ**\n"
        "Theo dõi trình độ, mục tiêu, điểm Speaking, Listening, Grammar, Vocabulary, Writing, streak và lịch sử học tập.\n\n"
        "⚙️ **10. HỒ SƠ & CÀI ĐẶT**\n"
        "Điều chỉnh trình độ, mục tiêu học, chế độ sửa lỗi, giọng đọc, ngôn ngữ hỗ trợ và phong cách giáo viên AI.\n\n"
        "⌨️ **LỆNH NHANH**\n"
        "• `/start` – Mở trang chính\n"
        "• `/help` – Xem hướng dẫn sử dụng\n"
        "• `/profile` – Xem hồ sơ học viên\n"
        "• `/progress` – Xem tiến độ học tập\n"
        "• `/ontap` – Ôn các lỗi và từ đang đến hạn (nhớ lâu theo lịch 1 → 3 → 7 → 14 → 30 ngày)\n"
        "• `/tu6000` – Mở hệ thống 6000 từ Mindmap\n"
        "• `/tumoi` – Gửi toàn bộ danh sách từ mới hôm nay (lộ trình 6000 từ), kèm nút lật thẻ ôn\n"
        "• `/ngay 12` – Gửi lại toàn bộ bài học của ngày 12 (tìm bài cũ trong chat bằng `#tu6000`)\n"
        "• `/tuan` – Báo cáo học tập tuần này (tự gửi vào Chủ nhật nếu bật lịch gửi từ)\n"
        "• `/lichtu 20:30` – Hẹn giờ gia sư tự gửi các từ mới mỗi ngày (`/lichtu tat` để tắt)\n\n"
        "💬 **Bạn cũng có thể nhắn tin trực tiếp cho gia sư** để luyện tiếng Anh.\n\n"
        "🌟 **Mục tiêu của English Coach AI:** biến mỗi lần mở app thành một buổi học tiếng Anh ngắn, rõ ràng và hữu ích.\n\n"
        "👨‍💻 **Tác giả: Ngô Quốc Chung**"
    )


def menu_text(kind):
    return {
        'speaking': '🎤 **LUYỆN NÓI**\n\nChọn cách bạn muốn luyện speaking:',
        'vocab': '🧠 **TỪ VỰNG**\n\nHọc từ mới, ôn lại hoặc tập trung vào những từ bạn hay quên:',
        'grammar': '📖 **NGỮ PHÁP**\n\nChọn nhóm ngữ pháp bạn muốn luyện:',
        'listening': '🎧 **LUYỆN NGHE**\n\nNghe tiếng Anh → hiểu ý → trả lời → xem giải thích → theo dõi điểm tiến bộ.\n\nChọn một chế độ:',
        'roleplay': '🎭 **HỘI THOẠI TÌNH HUỐNG**\n\nChọn một tình huống thực tế để bắt đầu nói tiếng Anh:',
        'quiz': '📝 **QUIZ**\n\nChọn loại bài kiểm tra:',
        'settings': '⚙️ **HỒ SƠ & CÀI ĐẶT**\n\nChọn mục bạn muốn thay đổi:',
    }.get(kind, '🇬🇧 **ENGLISH COACH AI**')


async def safe_edit_message(message, text, markup=None):
    if not message:
        return False
    try:
        await message.edit_text(text, reply_markup=markup, parse_mode='Markdown')
        return True
    except ChatBadRequest as e:
        if 'message is not modified' in str(e).lower():
            config.logger.debug('menu edit skipped: message is not modified')
            return False
        raise


async def edit_callback(c: CallbackQuery, text, markup=None):
    await c.answer()
    if not c.message:
        return
    try:
        await safe_edit_message(c.message, text, markup)
    except Exception as e:
        config.logger.debug('menu edit fallback: %s', e)
        await c.message.answer(text, reply_markup=markup, parse_mode='Markdown')

async def require_vip(c, feature='vip'):
    chat_id = c.message.chat.id if getattr(c, 'message', None) else None
    if chat_id and billing.feature_allowed(chat_id, feature):
        return True
    label = billing.feature_label(feature)
    text = (
        f'👑 <b>{html.escape(label)}</b>\n\n'
        'Tính năng này dành cho thành viên VIP.\n\n'
        'VIP mở khóa Speaking Coach, hội thoại AI, roleplay, phân tích phát âm và các tính năng học cá nhân hóa.\n\n'
        '💎 Chọn <b>Nâng cấp VIP</b> để tiếp tục.'
    )
    try:
        await c.answer('👑 Tính năng VIP', show_alert=True)
    except Exception:
        pass
    if getattr(c, 'message', None):
        await c.message.answer(text, reply_markup=menu.vip_menu(), parse_mode='HTML')
    return False

def vip_status_text(chat_id):
    q=billing.quota_status(chat_id)
    if q['vip']:
        s=q['subscription']
        return f"👑 VIP · {s['name']} · còn {max(0,int(s['expires_at']-time.time())//86400)} ngày"
    return f"🆓 FREE · AI {q['remaining']}/{q['limit']} lượt còn lại"


_home_text = home_text
_menu_text = menu_text
_safe_edit_message = safe_edit_message
_edit = edit_callback

__all__ = ['asyncio','time','html','Path','Router','F','Command','CommandStart','Message','CallbackQuery','BufferedInputFile','FSInputFile','ChatBadRequest','ai','config','learner','image','tts','menu','billing','home_text','help_text','menu_text','safe_edit_message','edit_callback','_home_text','_menu_text','_safe_edit_message','_edit','require_vip','vip_status_text','vip_webapp_markup','vip_webapp_text']
