import asyncio
import base64
import binascii

from aiohttp import web

from system import config, vocab6000 as v6, vocab6000_audio as la
from system.live_webapp import _json_body
from system.vocab6000_web import _NO_CACHE, _err, _user

MAX_IMPORT_BODY = 9 * 1024 * 1024


def _today_ids(uid):
    sess = v6.daily_words(uid)
    return [w['id'] for w in sess['words']] or v6.last_pushed_ids(uid)


async def api_need(request):
    uid = _user(request)
    accent = await asyncio.to_thread(la.accent_of, uid)
    ids = await asyncio.to_thread(_today_ids, uid)
    keys = await asyncio.to_thread(la.missing_keys, ids, accent)
    return web.json_response({'ok': True, 'accent': accent, 'keys': keys}, headers=_NO_CACHE)


async def api_clips(request):
    uid = _user(request)
    ids = [x for x in str(request.query.get('ids') or '').split(',') if x][:200]
    out = {'ok': True, 'clips': await asyncio.to_thread(la.clips, ids or None)}
    if ids:
        accent = await asyncio.to_thread(la.accent_of, uid)
        out['want'] = await asyncio.to_thread(la.missing_keys, ids, accent)
    return web.json_response(out, headers=_NO_CACHE)


async def api_file(request):
    _user(request)
    key = str(request.match_info.get('key') or '')
    if not la.KEY_RE.match(key):
        return _err(404, 'not_found')
    path = await asyncio.to_thread(la.file_path, key)
    if not path:
        return _err(404, 'not_found')
    return web.FileResponse(path, headers={'Content-Type': 'audio/wav', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff'})


async def api_import(request):
    _user(request)
    data = await _json_body(request, limit=MAX_IMPORT_BODY)
    try:
        raw = base64.b64decode(str(data.get('wav_b64') or ''), validate=True)
        rec = await asyncio.to_thread(la.import_shared, data.get('meta'), raw)
    except (ValueError, binascii.Error) as exc:
        return _err(400, str(exc) or 'invalid')
    return web.json_response({'ok': True, 'key': rec['key'], 'words': len(rec['segs'])})


async def api_outbox(request):
    _user(request)
    try:
        limit = int(request.query.get('limit') or 1)
    except ValueError:
        limit = 1
    items = await asyncio.to_thread(la.outbox, limit)
    return web.json_response({'ok': True, 'items': items}, headers=_NO_CACHE)


async def api_outbox_result(request):
    _user(request)
    data = await _json_body(request)
    row = await asyncio.to_thread(la.record_result, data.get('key'), data.get('result'))
    if not row:
        return _err(404, 'not_found')
    return web.json_response({'ok': True, 'item': row})


def _guard(fn):
    async def run(request):
        try:
            return await fn(request)
        except web.HTTPException:
            raise
        except Exception:
            config.logger.exception('[Vocab6000] list audio api error')
            return _err(500, 'list_audio_error')
    return run


def add_routes(app):
    r = app.router
    r.add_get('/api/v6/word_audio', _guard(api_clips))
    r.add_get('/api/v6/list_audio/need', _guard(api_need))
    r.add_get('/api/v6/list_audio/outbox', _guard(api_outbox))
    r.add_post('/api/v6/list_audio/outbox/result', _guard(api_outbox_result))
    r.add_post('/api/v6/list_audio/import', _guard(api_import))
    r.add_get('/api/v6/list_audio/{key}', _guard(api_file))
