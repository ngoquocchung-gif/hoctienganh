import hashlib
import hmac
import json
import time
import asyncio
import html
from datetime import datetime
from zoneinfo import ZoneInfo
from aiohttp import web, ClientSession, ClientTimeout
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
from system import billing, config
from system.live_webapp import add_routes as add_live_webapp_routes

BASE_URL='https://api-merchant.payos.vn'

def _cfg(name, default=''):
    return config.os.getenv(name, default).strip()

def _signature(data, checksum_key):
    parts=[]
    for key in sorted(data):
        value=data[key]
        if value is None:
            value=''
        elif isinstance(value, bool):
            value='true' if value else 'false'
        elif isinstance(value, (dict,list)):
            value=json.dumps(value,ensure_ascii=False,separators=(',',':'))
        else:
            value=str(value)
        parts.append(f'{key}={value}')
    raw='&'.join(parts)
    return hmac.new(checksum_key.encode(),raw.encode(),hashlib.sha256).hexdigest()

def payment_request_signature(order_code, amount, description, return_url, cancel_url):
    return _signature({'amount':amount,'cancelUrl':cancel_url,'description':description,'orderCode':order_code,'returnUrl':return_url},_cfg('PAYOS_CHECKSUM_KEY'))

def webhook_signature(data):
    return _signature(data,_cfg('PAYOS_CHECKSUM_KEY'))

def _credentials():
    client_id=_cfg('PAYOS_CLIENT_ID')
    api_key=_cfg('PAYOS_API_KEY')
    checksum_key=_cfg('PAYOS_CHECKSUM_KEY')
    if not client_id or not api_key or not checksum_key:
        raise RuntimeError('PAYOS_CREDENTIALS_MISSING')
    return client_id,api_key,checksum_key

async def get_payment_link(order_code):
    client_id,api_key,_=_credentials()
    headers={'x-client-id':client_id,'x-api-key':api_key,'Content-Type':'application/json'}
    async with ClientSession(timeout=ClientTimeout(total=20)) as session:
        async with session.get(f'{BASE_URL}/v2/payment-requests/{int(order_code)}',headers=headers) as response:
            payload=await response.json(content_type=None)
            if response.status>=400 or payload.get('code')!='00':
                raise RuntimeError(f'PAYOS_GET_FAILED:{response.status}:{payload.get("code")}:{payload.get("desc")}')
    data=payload.get('data') or {}
    if data.get('id') and not data.get('checkoutUrl'):
        data['checkoutUrl']=f'https://pay.payos.vn/web/{data["id"]}'
    return data

async def create_payment_link(order):
    client_id,api_key,_=_credentials()
    webhook_url=_cfg('PAYOS_WEBHOOK_URL','http://169.58.67.174:8000/payos/webhook')
    base_url=webhook_url.rsplit('/',1)[0]
    return_url=_cfg('PAYOS_RETURN_URL',f'{base_url}/success')
    cancel_url=_cfg('PAYOS_CANCEL_URL',f'{base_url}/cancel')
    order_code=int(order['order_code'])
    price=order.get('price', order.get('amount'))
    if price is None:
        raise RuntimeError('PAYOS_ORDER_AMOUNT_MISSING')
    price=int(price)
    name=str(order.get('name') or order.get('plan_id') or 'VIP')
    description=f'VIP{order_code}'
    body={
        'orderCode':order_code,
        'amount':price,
        'description':description,
        'items':[{'name':name,'quantity':1,'price':price}],
        'cancelUrl':cancel_url,
        'returnUrl':return_url,
        'signature':payment_request_signature(order_code,price,description,return_url,cancel_url),
    }
    headers={'x-client-id':client_id,'x-api-key':api_key,'Content-Type':'application/json'}
    async with ClientSession(timeout=ClientTimeout(total=20)) as session:
        async with session.post(f'{BASE_URL}/v2/payment-requests',json=body,headers=headers) as response:
            payload=await response.json(content_type=None)
            if response.status>=400 or payload.get('code')!='00':
                raise RuntimeError(f'PAYOS_CREATE_FAILED:{payload.get("code")}:{payload.get("desc")}')
    data=payload.get('data') or {}
    if not data.get('checkoutUrl'):
        raise RuntimeError('PAYOS_CHECKOUT_URL_MISSING')
    return data

async def confirm_webhook():
    url=_cfg('PAYOS_WEBHOOK_URL','http://169.58.67.174:8000/payos/webhook')
    if not _cfg('PAYOS_CLIENT_ID') or not _cfg('PAYOS_API_KEY') or not _cfg('PAYOS_CHECKSUM_KEY'):
        return False
    headers={'x-client-id':_cfg('PAYOS_CLIENT_ID'),'x-api-key':_cfg('PAYOS_API_KEY'),'Content-Type':'application/json'}
    async with ClientSession(timeout=ClientTimeout(total=20)) as session:
        async with session.post(f'{BASE_URL}/confirm-webhook',json={'webhookUrl':url},headers=headers) as response:
            payload=await response.json(content_type=None)
            if response.status>=400 or payload.get('code')!='00':
                config.logger.error('[PayOS] confirm webhook failed status=%s payload=%s',response.status,payload)
                return False
    config.logger.info('[PayOS] webhook confirmed: %s',url)
    return True

def _valid_webhook(payload):
    if not isinstance(payload,dict): return False
    data=payload.get('data')
    signature=str(payload.get('signature') or '')
    if not isinstance(data,dict) or not signature: return False
    expected=webhook_signature(data)
    return hmac.compare_digest(expected,signature)

async def health(request):
    return web.json_response({'ok':True,'service':'english-coach-payos'})

async def payment_success(request):
    return web.Response(text='Thanh toán thành công. Bạn có thể quay lại Telegram để tiếp tục học.',content_type='text/plain',charset='utf-8')

async def payment_cancel(request):
    return web.Response(text='Đơn thanh toán đã được hủy hoặc chưa hoàn tất. Bạn có thể quay lại Telegram để thử lại.',content_type='text/plain',charset='utf-8')

_VN_TZ=ZoneInfo('Asia/Ho_Chi_Minh')
_REGISTERED_BOTS=[]


def register_bots(bots):
    _REGISTERED_BOTS[:]=[b for b in (bots or []) if b is not None]


def _fmt_time(ts):
    return datetime.fromtimestamp(float(ts),_VN_TZ).strftime('%d/%m/%Y %H:%M')


def explain_send_error(exc):
    raw=str(exc)
    low=raw.lower()
    if 'blocked by the user' in low:
        return 'học viên đã chặn bot'
    if 'chat not found' in low or "can't initiate conversation" in low or 'have no access to the chat' in low:
        return 'học viên chưa bấm Start với bot (hoặc sai Telegram ID)'
    if 'user is deactivated' in low:
        return 'tài khoản Telegram của học viên đã bị xóa/vô hiệu hóa'
    if "can't parse entities" in low:
        return 'lỗi định dạng tin nhắn'
    return raw[:160] or exc.__class__.__name__


def _vip_notice(info):
    plan_name=html.escape(str(info['plan_name']))
    expires=_fmt_time(info['expires_at'])
    days=int(info.get('added_days') or 0)
    if info.get('source')=='manual_admin':
        if info.get('renewed'):
            prev=info.get('previous_expires_at')
            text=('👑 <b>VIP CỦA BẠN ĐÃ ĐƯỢC GIA HẠN!</b>\n\n'
                  f'📦 Gói: <b>{plan_name}</b>\n'
                  f'➕ Cộng thêm: <b>{days} ngày</b>\n'
                  + (f'⏳ Hạn cũ: {_fmt_time(prev)}\n' if prev else '') +
                  f'📅 Hạn mới: <b>{expires}</b>\n\n'
                  'Cảm ơn bạn đã tiếp tục học cùng English AI Tutor!')
        else:
            text=('👑 <b>BẠN ĐÃ ĐƯỢC MỞ VIP!</b>\n\n'
                  f'📦 Gói: <b>{plan_name}</b>\n'
                  f'📅 Thời hạn: <b>{days} ngày</b> – đến <b>{expires}</b>\n\n'
                  'Bạn có thể sử dụng các tính năng VIP ngay bây giờ.')
    else:
        text=(
            '🎉 <b>THANH TOÁN THÀNH CÔNG – VIP ĐÃ ĐƯỢC KÍCH HOẠT!</b>\n\n'
            f'👑 Gói vừa thanh toán: <b>{plan_name}</b>\n'
            f'➕ Thời hạn được cộng thêm: <b>{days} ngày</b>\n'
            f'💰 Số tiền: <b>{billing.format_money(info["amount"])}</b>\n'
            f'🧾 Mã đơn: <code>{html.escape(str(info["order_code"]))}</code>\n'
            f'📅 VIP có hiệu lực đến: <b>{expires}</b>\n\n'
            'Bạn có thể quay lại bot để sử dụng các tính năng VIP.'
        )
    markup=None
    webapp_base=_cfg('WEBAPP_BASE_URL').rstrip('/')
    if webapp_base:
        markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🎓 Mở khu vực VIP',web_app=WebAppInfo(url=f'{webapp_base}/webapp/vip'))]])
    return text, markup


async def send_vip_notification(bots, order_code, preferred_bot_id=None):
    info=billing.claim_payment_notification(order_code)
    if not info:
        return {'sent':False,'bot_id':None,'error':'already_sent_or_claimed'}
    pool={}
    for b in list(bots.values()) if isinstance(bots,dict) else list(bots or []):
        if b is not None:
            pool.setdefault(int(getattr(b,'id',0) or 0),b)
    for b in _REGISTERED_BOTS:
        pool.setdefault(int(getattr(b,'id',0) or 0),b)
    first=int(preferred_bot_id or info.get('bot_id') or 0)
    ordered=([pool[first]] if first in pool else [])+[b for k,b in pool.items() if k!=first]
    if not ordered:
        billing.release_payment_notification(order_code)
        config.logger.error('[VIP] no Telegram bot available for notification order=%s',order_code)
        return {'sent':False,'bot_id':None,'error':'không có bot Telegram nào đang chạy'}
    text,markup=_vip_notice(info)
    errors=[]
    for bot in ordered:
        try:
            await bot.send_message(info['chat_id'],text,parse_mode='HTML',reply_markup=markup)
            billing.mark_payment_notification_sent(order_code)
            config.logger.info('[VIP] notification sent order=%s chat=%s bot_id=%s source=%s',order_code,info['chat_id'],getattr(bot,'id',0),info.get('source'))
            return {'sent':True,'bot_id':getattr(bot,'id',0),'error':''}
        except Exception as exc:
            errors.append(explain_send_error(exc))
            config.logger.warning('[VIP] notification failed order=%s chat=%s bot_id=%s: %s',order_code,info['chat_id'],getattr(bot,'id',0),exc)
    billing.release_payment_notification(order_code)
    return {'sent':False,'bot_id':None,'error':'; '.join(dict.fromkeys(errors))}


async def _deliver_paid_notification(app, order_code):
    bots=dict(getattr(app,'notify_bots',{}) or {})
    fallback=getattr(app,'notify_bot',None)
    if fallback is not None:
        bots.setdefault(int(getattr(fallback,'id',0) or 0),fallback)
    result=await send_vip_notification(bots,order_code)
    return bool(result['sent'])


async def reconcile_payment_order(order_code, expected_amount, bot):
    data=await get_payment_link(order_code)
    status=str(data.get('status') or '').upper()
    if status!='PAID':
        return {'status':status or 'UNKNOWN'}
    amount_paid=int(data.get('amountPaid') or 0)
    if amount_paid < int(expected_amount):
        return {'status':'AMOUNT_NOT_FULLY_PAID','amount_paid':amount_paid}
    txid=str(data.get('reference') or '')
    transactions=data.get('transactions')
    if not txid and isinstance(transactions,dict):
        values=list(transactions.values())
        if values and isinstance(values[0],dict):
            txid=str(values[0].get('reference') or values[0].get('id') or '')
    if not txid:
        txid=f'PAYOS-STATUS-{order_code}'
    result=billing.activate_order(
        str(order_code),amount_paid,txid,
        str(data.get('description') or ''),
        str(data.get('counterAccountBankId') or ''),
        str(data.get('transactionDateTime') or ''),data,provider='payos_status_check',
    )
    if result.get('status') in ('paid','already_paid'):
        class _NotifyApp:
            notify_bots={getattr(bot,'id',0):bot}
            notify_bot=bot
        await _deliver_paid_notification(_NotifyApp(),str(order_code))
    return result


async def _notification_retry_worker(app):
    while True:
        try:
            for order_code in billing.pending_payment_notifications(limit=50):
                await _deliver_paid_notification(app,order_code)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            config.logger.exception('[PayOS] notification retry worker error: %s',exc)
        await asyncio.sleep(30)


async def notification_loop(bots):
    class _App:
        notify_bots={getattr(b,'id',0):b for b in bots}
        notify_bot=bots[0] if bots else None
    await _notification_retry_worker(_App())


async def _start_notification_worker(app):
    app['vip_notification_task']=asyncio.create_task(_notification_retry_worker(app),name='payos-vip-notifications')


async def _stop_notification_worker(app):
    task=app.get('vip_notification_task')
    if task:
        task.cancel()
        await asyncio.gather(task,return_exceptions=True)


async def webhook(request):
    try:
        payload=await request.json()
    except Exception:
        return web.json_response({'code':'400','desc':'Invalid JSON','success':False},status=400)
    if not _valid_webhook(payload):
        config.logger.warning('[PayOS] invalid webhook signature')
        return web.json_response({'code':'400','desc':'Invalid signature','success':False},status=400)
    data=payload.get('data') or {}
    if payload.get('success') is False or str(payload.get('code')) not in ('00','0'):
        config.logger.info('[PayOS] non-success webhook acknowledged code=%s desc=%s',payload.get('code'),payload.get('desc'))
        return web.json_response({'code':'00','desc':'Received','success':True})
    if str(data.get('code') or '00') not in ('00','0'):
        config.logger.warning('[PayOS] payment data is not successful order=%s code=%s desc=%s',data.get('orderCode'),data.get('code'),data.get('desc'))
        return web.json_response({'code':'00','desc':'Received','success':True})
    order_code=str(data.get('orderCode') or '').strip()
    amount=int(data.get('amount') or 0)
    description=str(data.get('description') or '')
    txid=str(data.get('reference') or data.get('paymentLinkId') or order_code)
    if not order_code:
        config.logger.error('[PayOS] signed webhook missing orderCode')
        return web.json_response({'code':'400','desc':'Missing orderCode','success':False},status=400)
    result=billing.activate_order(order_code,amount,txid,description,str(data.get('counterAccountBankId') or ''),str(data.get('transactionDateTime') or ''),payload,provider='payos')
    status=result.get('status')
    config.logger.info('[PayOS] webhook processed order=%s amount=%s tx=%s status=%s',order_code,amount,txid,status)
    if status in ('paid','already_paid'):
        await _deliver_paid_notification(request.app,order_code)
    elif status in ('amount_mismatch','unknown_order','order_not_pending','duplicate'):
        config.logger.error('[PayOS] payment not activated order=%s status=%s details=%s',order_code,status,result)
    return web.json_response({'code':'00','desc':'Received','success':True})

async def start_server(bots):
    host=_cfg('PAYOS_WEBHOOK_HOST','0.0.0.0')
    port=int(_cfg('PAYOS_WEBHOOK_PORT','8000'))
    app=web.Application(client_max_size=20*1024*1024)
    app['notify_bots']={getattr(b,'id',0):b for b in bots}
    app['notify_bot']=bots[0] if bots else None
    app.router.add_get('/health',health)
    app.router.add_get('/payos/success',payment_success)
    app.router.add_get('/payos/cancel',payment_cancel)
    app.router.add_post('/payos/webhook',webhook)
    app.on_startup.append(_start_notification_worker)
    app.on_cleanup.append(_stop_notification_worker)
    if _cfg('WEBAPP_BASE_URL','').strip():
        add_live_webapp_routes(app)
    runner=web.AppRunner(app, access_log=None)
    await runner.setup()
    site=web.TCPSite(runner,host,port)
    await site.start()
    config.logger.info('[PayOS] webhook listening http://%s:%s/payos/webhook',host,port)
    try:
        await confirm_webhook()
    except Exception as exc:
        config.logger.exception('[PayOS] webhook confirmation error: %s',exc)
    return runner
