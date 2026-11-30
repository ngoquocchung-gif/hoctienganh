import time

from aiogram import BaseMiddleware
from system import config, quota


class ChatContextMiddleware(BaseMiddleware):
    async def __call__(self, handler, event, data):
        chat_id = getattr(getattr(event, 'chat', None), 'id', None)
        if chat_id is None:
            message=getattr(event,'message',None); chat_id=getattr(getattr(message,'chat',None),'id',None)
        token=quota.set_chat_id(chat_id) if chat_id is not None else None
        try:
            return await handler(event,data)
        finally:
            if token is not None: quota.reset(token)


_UPDATE_FIELDS = ('message', 'edited_message', 'callback_query', 'inline_query', 'chosen_inline_result',
                  'pre_checkout_query', 'shipping_query', 'my_chat_member', 'chat_member', 'chat_join_request',
                  'poll_answer', 'message_reaction', 'business_message')
_REFUSAL = ('🔒 Bot này là gia sư tiếng Anh riêng của một học viên nên đang ở chế độ riêng tư.\n'
            'This bot is a private English teacher and is not available for other users.')


def _event_user(event, data):
    user = data.get('event_from_user') if isinstance(data, dict) else None
    if user is not None:
        return user
    for field in _UPDATE_FIELDS:
        inner = getattr(event, field, None)
        if inner is not None:
            return getattr(inner, 'from_user', None) or getattr(inner, 'user', None)
    return getattr(event, 'from_user', None)


class OwnerOnlyMiddleware(BaseMiddleware):

    def __init__(self):
        self._notified = {}

    async def __call__(self, handler, event, data):
        if not config.OWNER_ONLY_MODE:
            return await handler(event, data)
        user = _event_user(event, data)
        uid = getattr(user, 'id', None)
        if uid is not None and config.user_allowed(uid):
            return await handler(event, data)
        await self._refuse(event, uid)
        return None

    async def _refuse(self, event, uid):
        if uid is None:
            return
        now = time.time()
        if now - self._notified.get(uid, 0) < 600:
            return
        self._notified[uid] = now
        if len(self._notified) > 5000:
            self._notified = {k: v for k, v in self._notified.items() if now - v < 600}
        try:
            callback = getattr(event, 'callback_query', None)
            message = getattr(event, 'message', None)
            if callback is not None:
                await callback.answer(_REFUSAL[:190], show_alert=True)
            elif message is not None and str(getattr(getattr(message, 'chat', None), 'type', '') or '') == 'private':
                await message.answer(_REFUSAL, parse_mode=None)
        except Exception as exc:
            config.logger.info('[OwnerOnly] refusal notice failed for %s: %s', uid, str(exc)[:200])
