from .common import *
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, BufferedInputFile, WebAppInfo
from system import billing, payos
import io
import urllib.parse
import re
from aiohttp import ClientSession, ClientTimeout
from PIL import Image, UnidentifiedImageError

router=Router(); billing.init_db(); _PAYOS_CREATE_LOCK=__import__('asyncio').Lock()


def _extract_vietqr_bank_details(qr_code):
    value=str(qr_code or '').strip()
    if not value:
        return '', ''
    match=re.search(r'A00000072701\d{2}0006(\d{6})01\d{2}(\d{6,19})02',value)
    if not match:
        return '', ''
    return match.group(1), match.group(2)


def _normalize_qr_png(raw_bytes):
    if not raw_bytes:
        raise ValueError('QR_IMAGE_EMPTY')
    raw_bytes=bytes(raw_bytes)
    svg_probe=raw_bytes[:4096].lstrip(b'\xef\xbb\xbf \t\r\n').lower()
    if b'<svg' in svg_probe:
        try:
            try:
                import resvg_py
                raw_bytes=resvg_py.svg_to_bytes(svg_string=raw_bytes.decode('utf-8-sig'),width=1080)
            except ImportError:
                import cairosvg
                raw_bytes=cairosvg.svg2png(bytestring=raw_bytes,output_width=1080)
        except Exception as exc:
            raise ValueError(f'VIETQR_SVG_TO_PNG_FAILED:{exc}') from exc
    try:
        with Image.open(io.BytesIO(raw_bytes)) as image:
            image.load()
            image=image.convert('RGB')
            output=io.BytesIO()
            image.save(output,format='PNG',optimize=True)
            result=output.getvalue()
    except (UnidentifiedImageError,OSError,ValueError) as exc:
        raise ValueError(f'QR_IMAGE_INVALID:{exc}') from exc
    if not result.startswith(b'\x89PNG\r\n\x1a\n'):
        raise ValueError('QR_PNG_ENCODING_FAILED')
    return result

def plans_menu():
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='⭐ 1 tháng',callback_data='vip:plan:1m'),InlineKeyboardButton(text='🔵 3 tháng',callback_data='vip:plan:3m')],
        [InlineKeyboardButton(text='🟣 6 tháng',callback_data='vip:plan:6m'),InlineKeyboardButton(text='🟠 1 năm',callback_data='vip:plan:1y')],
        [InlineKeyboardButton(text='◀️ Quay lại',callback_data='menu:vip')],
    ])

def payment_menu(order,checkout_url):
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='💳 Mở trang thanh toán PayOS',url=checkout_url)],
        [InlineKeyboardButton(text='🔄 Kiểm tra trạng thái',callback_data=f"vip:check:{order['order_code']}")],
        [InlineKeyboardButton(text='👑 Chọn gói khác',callback_data='menu:vip'),InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')],
    ])

def _text():
    return ('👑 **CÁC GÓI VIP**\n\n'
            'VIP mở khóa hệ thống học tiếng Anh chuyên sâu và các tính năng AI nâng cao:\n\n'
            '• 🎤 **Speaking Coach nâng cao** — luyện nói, phản hồi và sửa lỗi chuyên sâu\n'
            '• 💬 **Hội thoại AI tự do** — trò chuyện tiếng Anh theo chủ đề tùy chọn\n'
            '• 🎭 **Roleplay tình huống** — thực hành các tình huống giao tiếp thực tế\n'
            '• 🤖 **AI Tutor** — giáo viên AI hỗ trợ học và giải đáp theo nhu cầu\n'
            '• 🔊 **Phân tích phát âm** — kiểm tra và cải thiện phát âm\n'
            '• 🧠 **Học cá nhân hóa** — nội dung và cách học phù hợp với từng người\n'
            '• 🎙️ **AI Live · VIP** — hội thoại giọng nói realtime với AI\n'
            '• 🎓 **Luyện thi IELTS & SAT** — học và luyện thi chuyên sâu\n'
            '• 📚 **Học hôm nay · VIP** — truy cập hệ thống học nâng cao và kho bài học VIP\n'
            '• 📝 **Tạo bài học bằng AI** — tạo bài học và nội dung học theo nhu cầu\n\n'
            '✨ **Chọn gói VIP phù hợp để bắt đầu học chuyên sâu.**\n\n'
            'Chọn gói VIP bạn muốn đăng ký:')

@router.callback_query(F.data=='menu:vip')
async def cb_menu(c:CallbackQuery):
    await c.answer()
    await _edit(c, '👑 **NÂNG CẤP VIP**\n\nChọn mục bạn muốn xem:', InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='👑 Các gói VIP', callback_data='vip:plans')],
        [InlineKeyboardButton(text='📦 Gói hiện tại', callback_data='vip:status')],
        [InlineKeyboardButton(text='🧾 Đơn gần nhất', callback_data='vip:last')],
        [InlineKeyboardButton(text='🏠 Menu chính', callback_data='menu:home')],
    ]))

@router.callback_query(F.data=='vip:plans')
async def cb_plans(c:CallbackQuery):
    await c.answer()
    await _edit(c, _text(), plans_menu())

@router.callback_query(F.data=='vip:taobai')
async def cb_taobai(c:CallbackQuery):
    if not billing.is_vip(c.message.chat.id):
        await c.answer('Tính năng này chỉ dành cho VIP.',show_alert=True); return
    if not config.WEBAPP_BASE_URL:
        await c.answer('WebApp chưa được cấu hình.',show_alert=True); return
    await c.answer('Hãy mở WebApp VIP để sử dụng các tính năng AI. API Key được quản lý riêng trong mục VIP.')


def _vip_admin(user_id):
    return bool(user_id is not None and int(user_id) in config.ADMIN_CHAT_IDS)

def _vip_admin_help():
    return (
        '🛠 **QUẢN TRỊ VIP**\n\n'
        '`/vip <ID>` — cấp VIP 1 tháng\n'
        '`/vip <ID> 1m` — 1 tháng\n'
        '`/vip <ID> 3m` — 3 tháng\n'
        '`/vip <ID> 6m` — 6 tháng\n'
        '`/vip <ID> 1y` — 1 năm\n'
        '`/vip <ID> 30` — cấp 30 ngày\n'
        '`/vip status <ID>` — xem VIP\n'
        '`/vip off <ID>` — tắt VIP'
    )

@router.message(Command('vip'))
async def cmd_vip(m:Message):
    args=(m.text or '').split()
    if len(args) == 1:
        await m.answer(_text(),reply_markup=plans_menu(),parse_mode='Markdown')
        return
    if not _vip_admin(m.from_user.id if m.from_user else None):
        await m.answer('⛔ Bạn không có quyền sử dụng lệnh quản trị VIP.')
        return
    action=args[1].strip().lower()
    if action in {'help','h','?'}:
        await m.answer(_vip_admin_help(),parse_mode='Markdown')
        return
    if action in {'status','check'}:
        if len(args) < 3 or not args[2].lstrip('-').isdigit():
            await m.answer('Dùng: `/vip status <telegram_id>`',parse_mode='Markdown')
            return
        target=int(args[2])
        sub=billing.get_subscription(target)
        if not sub or sub.get('status')!='active':
            await m.answer(f'🆓 ID `{target}` hiện không có VIP.',parse_mode='Markdown')
            return
        from datetime import datetime
        expiry=datetime.fromtimestamp(float(sub['expires_at'])).strftime('%d/%m/%Y %H:%M')
        await m.answer(f'👑 ID `{target}`\nGói: **{sub["name"]}**\nHết hạn: **{expiry}**',parse_mode='Markdown')
        return
    if action in {'off','revoke','remove'}:
        if len(args) < 3 or not args[2].lstrip('-').isdigit():
            await m.answer('Dùng: `/vip off <telegram_id>`',parse_mode='Markdown')
            return
        target=int(args[2])
        changed=billing.revoke_vip(target)
        await m.answer(f'🛑 Đã tắt VIP cho ID `{target}`.' if changed else f'ℹ️ ID `{target}` không có gói VIP đang hoạt động.',parse_mode='Markdown')
        return
    if not action.lstrip('-').isdigit():
        await m.answer(_vip_admin_help(),parse_mode='Markdown')
        return
    target=int(action)
    if target <= 0:
        await m.answer('❌ Telegram ID không hợp lệ.')
        return
    plan_or_days=args[2].strip().lower() if len(args) > 2 else '1m'
    days=None
    plan=plan_or_days
    if plan_or_days.isdigit():
        days=int(plan_or_days)
        plan='1m'
    if plan not in billing.PLANS:
        await m.answer('❌ Gói không hợp lệ. Chọn `1m`, `3m`, `6m`, `1y` hoặc nhập số ngày.',parse_mode='Markdown')
        return
    try:
        result=billing.grant_vip(target,plan,days=days,granted_by=m.from_user.id if m.from_user else None,bot_id=getattr(m.bot,'id',0))
    except Exception as exc:
        config.logger.exception('[VIP] manual grant failed target=%s: %s',target,exc)
        await m.answer('❌ Không thể mở VIP cho ID này. Kiểm tra log để biết chi tiết.')
        return
    import html as _html
    expiry=payos._fmt_time(result['expires_at'])
    if result.get('renewed'):
        head='✅ <b>Đã gia hạn VIP thành công</b>'
        span=f'📅 Cộng thêm: <b>{result["days"]} ngày</b> (hạn cũ {payos._fmt_time(result["previous_expires_at"])})\n'
    else:
        head='✅ <b>Đã mở VIP thành công</b>'
        span=f'📅 Thời hạn cấp: <b>{result["days"]} ngày</b>\n'
    try:
        delivery=await payos.send_vip_notification({getattr(m.bot,'id',0):m.bot},result['order_code'],getattr(m.bot,'id',0))
    except Exception as notify_exc:
        config.logger.exception('[VIP] notify target=%s failed: %s',target,notify_exc)
        delivery={'sent':False,'error':str(notify_exc)[:160]}
    if delivery.get('sent'):
        notice='📨 Đã gửi thông báo cho học viên.'
    else:
        notice=('⚠️ <b>Chưa gửi được thông báo cho học viên</b>: '+_html.escape(delivery.get('error') or 'không rõ lý do')+
                '.\nVIP vẫn đã được kích hoạt. Bot sẽ tự gửi lại mỗi 2 phút (tối đa khoảng 2 giờ) – hãy nhắc học viên mở bot và bấm Start.')
    await m.answer(
        f'{head}\n\n'
        f'🆔 ID: <code>{target}</code>\n'
        f'👑 Gói: <b>{_html.escape(str(result["plan_name"]))}</b>\n'
        f'{span}'
        f'⏰ Hết hạn: <b>{expiry}</b>\n'
        f'📊 Hạn mức AI: <b>{result["quota"]}/tháng</b>\n\n'
        f'{notice}',
        parse_mode='HTML')

@router.callback_query(F.data.startswith('vip:plan:'))
async def cb_plan(c:CallbackQuery):
    config.logger.info('[VietQR] payment handler version=9 order_flow=payos_response_description_only')
    code=c.data.rsplit(':',1)[1]
    if code not in billing.PLANS:
        await c.answer('Gói VIP không hợp lệ. Vui lòng mở lại danh sách gói.', show_alert=True)
        return
    await c.answer(f'⏳ Đang chuẩn bị gói {billing.plan_info(code)["name"]}...')
    try:
        async with _PAYOS_CREATE_LOCK:
            payment=billing.pending_order(c.message.chat.id, code)
            created_new=False
            if not payment:
                payment=billing.create_order(c.message.chat.id,code,c.bot.id)
                created_new=True

            data=(payment.get('payment_data') or {}).get('payos') or {}
            if not data.get('checkoutUrl'):
                try:
                    existing=await payos.get_payment_link(payment['order_code'])
                    status=str(existing.get('status') or '').upper()
                    if status in ('PENDING','PROCESSING','PAID'):
                        data={**data,**existing}
                        billing.save_payment_data(payment['order_code'],data)
                        config.logger.info('[PayOS] recovered existing payment order=%s status=%s chat=%s',payment['order_code'],status,payment['chat_id'])
                    elif status == 'CANCELLED':
                        raise RuntimeError('PAYOS_EXISTING_ORDER_CANCELLED')
                except RuntimeError as recover_exc:
                    err=str(recover_exc)
                    if err == 'PAYOS_EXISTING_ORDER_CANCELLED':
                        if not created_new:
                            billing.mark_order_stale(payment['order_code'], 'PAYOS_EXISTING_ORDER_CANCELLED')
                            payment=billing.create_order(c.message.chat.id, code, c.bot.id)
                            data={}
                        else:
                            raise
                    elif err.startswith('PAYOS_GET_FAILED:404:') or err.startswith('PAYOS_GET_FAILED:200:101:'):
                        billing.mark_order_stale(payment['order_code'], err)
                        payment=billing.create_order(c.message.chat.id, code, c.bot.id)
                        data={}
                        created_new=True
                        config.logger.warning('[PayOS] stale local order replaced order=%s plan=%s chat=%s reason=%s', payment['order_code'], code, payment['chat_id'], err)
                    else:
                        raise

            if not data.get('checkoutUrl'):
                data=await payos.create_payment_link(payment)
                billing.save_payment_data(payment['order_code'],data)
                config.logger.info('[PayOS] created new payment order=%s chat=%s plan=%s',payment['order_code'],payment['chat_id'],code)
            else:
                config.logger.info('[PayOS] reused existing payment order=%s chat=%s',payment['order_code'],payment['chat_id'])

        bank_bin=str(data.get('bin') or '').strip()
        account_number=str(data.get('accountNumber') or '').strip()
        if not bank_bin or not account_number:
            parsed_bin,parsed_account=_extract_vietqr_bank_details(data.get('qrCode'))
            bank_bin=bank_bin or parsed_bin
            account_number=account_number or parsed_account
            if bank_bin and account_number:
                config.logger.info('[VietQR] recovered bank details from PayOS EMV data order=%s',payment['order_code'])
        account_name=str(data.get('accountName') or '').strip()
        amount=int(data.get('amount') or payment['price'])
        checkout_url=str(data.get('checkoutUrl') or '').strip()
        if not checkout_url:
            raise RuntimeError('PAYOS_PAYMENT_DATA_MISSING')

        qr_bytes=None
        qr_url=None
        qr_source=None
        qr_add_info=billing.get_payos_transfer_description(payment['order_code'],data)
        if qr_add_info:
            config.logger.info('[PayOS] transfer description received order=%s description=%r',payment['order_code'],qr_add_info)
            config.logger.info('[VietQR] using exact PayOS transfer description order=%s length=%s',payment['order_code'],len(qr_add_info))
        else:
            config.logger.warning('[VietQR] PayOS response contains no transfer description; skipping QR to avoid incorrect memo order=%s',payment['order_code'])
        vietqr_client_id=config.os.getenv('VIETQR_CLIENT_ID','').strip()
        vietqr_api_key=config.os.getenv('VIETQR_API_KEY','').strip()

        def _accept_vietqr_image(candidate, source):
            if not candidate:
                return None
            try:
                normalized=_normalize_qr_png(candidate)
                config.logger.info('[VietQR] %s QR image validated order=%s',source,payment['order_code'])
                return normalized
            except Exception as image_exc:
                config.logger.warning('[VietQR] %s image invalid order=%s: %s',source,payment['order_code'],image_exc)
                return None

        if bank_bin and account_number and vietqr_client_id and vietqr_api_key:
            payload={
                'accountNo':account_number,
                'accountName':account_name,
                'acqId':int(bank_bin) if bank_bin.isdigit() else bank_bin,
                'amount':amount,
                'addInfo':qr_add_info,
                'format':'text',
                'template':'compact2',
            }
            try:
                async with ClientSession(timeout=ClientTimeout(total=10)) as session:
                    async with session.post(
                        'https://api.vietqr.io/v2/generate',
                        json=payload,
                        headers={
                            'x-client-id':vietqr_client_id,
                            'x-api-key':vietqr_api_key,
                            'Content-Type':'application/json',
                        },
                    ) as response:
                        result=await response.json(content_type=None)
                        if response.status==200 and str(result.get('code'))=='00':
                            qr_data_url=str((result.get('data') or {}).get('qrDataURL') or '').strip()
                            if qr_data_url.startswith('data:image/') and ',' in qr_data_url:
                                import base64
                                try:
                                    raw=base64.b64decode(qr_data_url.split(',',1)[1],validate=True)
                                    qr_bytes=_accept_vietqr_image(raw,'Official API')
                                    if qr_bytes:
                                        qr_source='Official API'
                                except Exception as decode_exc:
                                    config.logger.warning('[VietQR] API qrDataURL decode failed order=%s: %s',payment['order_code'],decode_exc)
                            else:
                                config.logger.warning('[VietQR] API returned no image qrDataURL order=%s',payment['order_code'])
                        else:
                            config.logger.warning('[VietQR] API failed order=%s status=%s result=%s',payment['order_code'],response.status,result)
            except Exception as qr_exc:
                config.logger.warning('[VietQR] official API error order=%s: %s',payment['order_code'],qr_exc)
        elif not (vietqr_client_id and vietqr_api_key):
            config.logger.warning('[VietQR] official API credentials missing order=%s',payment['order_code'])

        if not qr_add_info:
            pass
        elif not qr_bytes and bank_bin and account_number:
            qr_url=(f"https://img.vietqr.io/image/{urllib.parse.quote(bank_bin,safe='')}-"
                    f"{urllib.parse.quote(account_number,safe='')}-compact2.svg"
                    f"?amount={amount}&addInfo={urllib.parse.quote(qr_add_info,safe='')}"
                    f"&accountName={urllib.parse.quote(account_name,safe='')}")
            try:
                async with ClientSession(timeout=ClientTimeout(total=10)) as session:
                    async with session.get(qr_url) as response:
                        if response.status==200:
                            content_type=str(response.headers.get('Content-Type','')).lower()
                            raw=await response.read()
                            if raw and (b'<svg' in raw[:4096].lower() or raw.startswith(b'\x89PNG\r\n\x1a\n') or content_type.startswith('image/')):
                                qr_bytes=_accept_vietqr_image(raw,'Quick Link')
                                if qr_bytes:
                                    qr_source='Quick Link SVG/PNG'
                            else:
                                config.logger.warning('[VietQR] Quick Link returned unexpected payload order=%s status=%s content_type=%s bytes=%s prefix=%r',payment['order_code'],response.status,content_type,len(raw),raw[:80])
                        else:
                            config.logger.warning('[VietQR] Quick Link failed order=%s status=%s',payment['order_code'],response.status)
            except Exception as qr_exc:
                config.logger.warning('[VietQR] Quick Link error order=%s: %s',payment['order_code'],qr_exc)

        elif not (bank_bin and account_number):
            config.logger.error('[VietQR] cannot build Quick Link: PayOS bank details missing order=%s bin_present=%s account_present=%s',payment['order_code'],bool(bank_bin),bool(account_number))

        text=(f"🧾 **ĐƠN HÀNG VIP**\n\nGói: **{payment['name']}**\n"
              f"Thời hạn: **{payment['days']} ngày**\nSố tiền: **{billing.format_money(payment['price'])}**\n\n"
              f"🏦 Ngân hàng: **{bank_bin or 'Theo trang PayOS'}**\n"
              f"👤 Tài khoản: **{account_number or 'Theo trang PayOS'}**\n"
              f"💳 Chủ tài khoản: **{account_name or 'Theo thông tin PayOS'}**\n"
              f"📌 Nội dung chuyển khoản: `{qr_add_info or 'Xem nội dung trên trang PayOS'}`\n\n")
        if qr_bytes:
            text += '🇻🇳 **VietQR** — Quét mã để thanh toán đúng số tiền và nội dung trên đơn.\n\n'
        else:
            text += '⚠️ Hiện VietQR chưa cung cấp được ảnh QR hợp lệ. Đơn PayOS vẫn được giữ nguyên; nhấn nút bên dưới để thanh toán.\n\n'
        text += ('⚠️ Đây là **đơn đang chờ thanh toán**. Bạn có thể quay lại chọn gói khác; '
                 'mỗi gói có hóa đơn riêng và các hóa đơn chưa thanh toán vẫn được bảo lưu.')
        if qr_bytes:
            try:
                await c.message.answer_photo(
                    BufferedInputFile(qr_bytes,filename=f'vietqr_{payment["order_code"]}.png'),
                    caption=text,
                    reply_markup=payment_menu(payment,checkout_url),
                    parse_mode='Markdown',
                )
                config.logger.info('[VietQR] Telegram sent uploaded image source=%s order=%s',qr_source,payment['order_code'])
                return
            except Exception as photo_exc:
                config.logger.exception('[VietQR] Telegram uploaded photo failed order=%s source=%s: %s',payment['order_code'],qr_source,photo_exc)
                try:
                    await c.message.answer_document(
                        BufferedInputFile(qr_bytes,filename=f'vietqr_{payment["order_code"]}.png'),
                        caption='Ảnh QR VietQR của đơn thanh toán này.',
                        reply_markup=payment_menu(payment,checkout_url),
                    )
                    config.logger.info('[VietQR] Telegram sent QR as document order=%s',payment['order_code'])
                    return
                except Exception as document_exc:
                    config.logger.exception('[VietQR] Telegram document fallback failed order=%s: %s',payment['order_code'],document_exc)
                text += '\n\n⚠️ Telegram không hiển thị được ảnh VietQR. Đơn thanh toán vẫn được giữ nguyên; hãy mở trang PayOS bằng nút bên dưới.'
        await c.message.answer(
            text,
            reply_markup=payment_menu(payment,checkout_url),
            parse_mode='Markdown',
            disable_web_page_preview=True,
        )
    except Exception as exc:
        order_code=(locals().get('payment') or {}).get('order_code') or (locals().get('code') or '?')
        config.logger.exception('[PayOS] payment preparation failed order=%s: %s',order_code,exc)
        payment=locals().get('payment')
        checkout_url=locals().get('checkout_url') or ''
        if payment and checkout_url:
            try:
                await c.message.answer(
                    f"Không gửi được ảnh QR cho đơn VIP{payment['order_code']}. Đơn vẫn đang chờ thanh toán.\n\nMở PayOS tại nút bên dưới để tiếp tục.",
                    reply_markup=payment_menu(payment,checkout_url),
                    disable_web_page_preview=True,
                )
                return
            except Exception:
                config.logger.exception('[PayOS] checkout fallback message failed order=%s',order_code)
        await c.message.answer('Không thể hiển thị thông tin thanh toán lúc này. Đơn chưa được xác nhận thanh toán; vui lòng thử lại hoặc liên hệ quản trị viên.')

@router.callback_query(F.data=='vip:status')
async def cb_status(c:CallbackQuery):
    s=billing.get_subscription(c.message.chat.id)
    text='📦 **GÓI HIỆN TẠI**\n\nBạn hiện chưa có gói VIP.' if not s or s['status']!='active' else f"📦 **GÓI HIỆN TẠI**\n\n👑 {s['name']}\n📅 Hết hạn: **{__import__('datetime').datetime.fromtimestamp(s['expires_at']).strftime('%d/%m/%Y %H:%M')}**"
    await _edit(c,text,InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='👑 Các gói VIP',callback_data='vip:plans')],[InlineKeyboardButton(text='◀️ Nâng cấp VIP',callback_data='menu:vip')],[InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')]]))

@router.callback_query(F.data=='vip:quota')
async def cb_quota(c:CallbackQuery):
    q=billing.quota_status(c.message.chat.id); await _edit(c,f"📊 **HẠN MỨC AI**\n\nGói: **{q['subscription']['name'] if q['subscription'] and q['vip'] else 'Chưa có gói VIP'}**\nĐã dùng: **{q['used']} / {q['limit']}** lượt\nCòn lại: **{q['remaining']}** lượt\nKỳ: **{q['period']}**",InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='◀️ Quay lại',callback_data='menu:vip')],[InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')]]))

@router.callback_query(F.data=='vip:last')
async def cb_last(c:CallbackQuery):
    orders=billing.pending_orders(c.message.chat.id)
    if not orders:
        await _edit(c,'🧾 **ĐƠN GẦN NHẤT**\n\nBạn hiện không có đơn VIP đang chờ thanh toán.', InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='◀️ Nâng cấp VIP',callback_data='menu:vip')],[InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')]]))
        return
    lines=['🧾 **CÁC ĐƠN ĐANG CHỜ THANH TOÁN**','']
    for o in orders:
        lines.append(f"• `VIP{o['order_code']}` — **{o['name']}** — **{billing.format_money(o['amount'])}**")
    lines += ['', 'Mỗi gói có một hóa đơn riêng. Bạn có thể thanh toán bất kỳ hóa đơn nào; các hóa đơn chưa thanh toán khác vẫn được bảo lưu.']
    await _edit(c,'\n'.join(lines),InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='👑 Các gói VIP',callback_data='vip:plans')],[InlineKeyboardButton(text='◀️ Nâng cấp VIP',callback_data='menu:vip')],[InlineKeyboardButton(text='🏠 Menu chính',callback_data='menu:home')]]))

@router.callback_query(F.data.startswith('vip:check:'))
async def cb_check(c:CallbackQuery):
    order_code=c.data.rsplit(':',1)[1]
    o=billing.pending_order_by_code(c.message.chat.id,order_code)
    if not o:
        sub=billing.get_subscription(c.message.chat.id)
        if sub and sub.get('status')=='active':
            await c.answer('Tài khoản đang có VIP hoạt động. Nếu đơn vừa thanh toán, hãy kiểm tra ngày hết hạn trong mục Gói hiện tại.',show_alert=True)
        else:
            await c.answer('Không tìm thấy đơn đang chờ thanh toán. Nếu bạn đã chuyển tiền, vui lòng gửi mã đơn cho quản trị viên để kiểm tra.',show_alert=True)
        return
    await c.answer('⏳ Đang đối chiếu trạng thái trực tiếp với PayOS...')
    try:
        result=await payos.reconcile_payment_order(order_code,o['amount'],c.bot)
        status=result.get('status')
        if status in ('paid','already_paid'):
            await c.message.answer('🎉 PayOS xác nhận đã thanh toán. VIP đã được kích hoạt/gia hạn; nếu tin nhắn xác nhận chưa xuất hiện, bot sẽ tự thử gửi lại.')
        elif status in ('PENDING','PROCESSING'):
            await c.message.answer(f"⏳ PayOS vẫn ghi nhận đơn VIP{o['order_code']} đang chờ thanh toán. Chưa thay đổi thời hạn VIP.")
        elif status=='CANCELLED':
            await c.message.answer('Đơn PayOS đã bị hủy. Hãy quay lại danh sách gói VIP để tạo đơn mới.')
        elif status=='AMOUNT_NOT_FULLY_PAID':
            await c.message.answer('PayOS chưa ghi nhận đủ số tiền của đơn này. VIP chưa được kích hoạt.')
        else:
            await c.message.answer(f"PayOS trả về trạng thái: {status or 'không xác định'}. Chưa thay đổi VIP.")
    except Exception as exc:
        config.logger.exception('[PayOS] manual status check failed order=%s: %s',order_code,exc)
        await c.message.answer('⚠️ Chưa kiểm tra được trạng thái PayOS. Đơn vẫn được giữ nguyên; vui lòng thử lại sau.')
