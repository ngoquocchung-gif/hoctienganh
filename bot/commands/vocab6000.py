import asyncio
import datetime
import html
import re
import unicodedata

from aiogram import F, Router
from aiogram.exceptions import TelegramBadRequest, TelegramForbiddenError
from aiogram.filters import Command
from aiogram.types import BufferedInputFile, CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message, WebAppInfo

from system import config, tts, vocab6000 as v6

router = Router()
CEFR_DOT = {'A1': '🟢', 'A2': '🔵', 'B1': '🟡', 'B2': '🟠', 'C1': '🟣'}
GRADE_LABEL = {'again': '🔁 Again', 'hard': '😓 Hard', 'good': '🙂 Good', 'easy': '😎 Easy'}


def _e(v):
    return html.escape(str(v or ''))


def _webapp_row():
    if config.WEBAPP_BASE_URL:
        return [InlineKeyboardButton(text='🗺️ Mở Mindmap 6000 từ', web_app=WebAppInfo(url=f'{config.WEBAPP_BASE_URL}/webapp/tu6000/'))]
    return []


def _home_markup():
    rows = [r for r in [_webapp_row()] if r]
    rows += [
        [InlineKeyboardButton(text='📅 Học hôm nay', callback_data='v6:start'), InlineKeyboardButton(text='📊 Tiến độ', callback_data='v6:stats')],
        [InlineKeyboardButton(text='⏰ Lịch gửi từ hằng ngày', callback_data='v6:push'), InlineKeyboardButton(text='📨 Từ của hôm nay', callback_data='v6:list')],
        [InlineKeyboardButton(text='🎯 Mục tiêu mỗi ngày', callback_data='v6:goal'), InlineKeyboardButton(text='🔊 Giọng UK/US', callback_data='v6:accent')],
        [InlineKeyboardButton(text='◀️ Menu từ vựng', callback_data='menu:vocab')],
    ]
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _home_text(uid):
    s = v6.get_settings(uid)
    sess = v6.today_session(uid)
    d = v6.dashboard(uid)
    t = v6.topics()
    lines = [
        '🗺️ <b>6000 TỪ VỰNG GIAO TIẾP – MINDMAP</b>', '',
        f"30 chủ đề × 200 từ · CEFR A1–C1 · {t['total']} mục từ",
        '', f"📍 Ngày lộ trình: <b>{sess['plan_day']}/300</b> · Giai đoạn {sess['phase']}/4",
        f"✅ Đã học: <b>{d['learned']}</b> · 🏆 Nhớ tốt: <b>{d['mastered']}</b> · ⏰ Cần ôn: <b>{d['due']}</b>",
        f"🔥 Chuỗi ngày học: <b>{d['streak']}</b> · 🎯 Mục tiêu: <b>{s['daily_goal']} từ/ngày</b>",
        f"🆕 Hôm nay: <b>{sess['learned_today']}/{sess['new_quota']}</b> từ mới · 🔁 {len(sess['due'])} từ đến hạn",
    ]
    if sess['reason']:
        lines += ['', f"⚠️ {_e(sess['reason'])}"]
    lines += ['', 'Học trong chat bằng <b>📅 Học hôm nay</b>, hoặc mở <b>Mindmap</b> để có đầy đủ flashcard, nghe, nói, hội thoại và quiz.']
    return '\n'.join(lines)


def _ipa(w, accent):
    a = w.get('ipa_uk') if accent == 'uk' else w.get('ipa_us')
    b = w.get('ipa_us') if accent == 'uk' else w.get('ipa_uk')
    label = 'UK' if accent == 'uk' else 'US'
    if a:
        return f'{label} {a}'
    if b:
        return f"{'US' if accent == 'uk' else 'UK'} {b}"
    return 'chưa có IPA đã kiểm chứng'


def _slug(text):
    t = unicodedata.normalize('NFD', str(text or '')).replace('đ', 'd').replace('Đ', 'D')
    t = ''.join(ch for ch in t if unicodedata.category(ch) != 'Mn')
    return re.sub(r'[^A-Za-z0-9]+', '_', t).strip('_').lower()


def _date_vn(now=None):
    return datetime.datetime.strptime(v6.today(now), '%Y-%m-%d').strftime('%d/%m/%Y')


def _tags(day=None, words=(), extra=()):
    tags = ['#tu6000']
    if day:
        tags.append(f'#ngay{int(day):03d}')
    seen = []
    for w in words:
        t = v6.topic_name(w['topic_id']) or {}
        tag = '#' + _slug(t.get('name_vi', w['topic_id']))
        if tag not in seen:
            seen.append(tag)
    tags += seen[:4] + list(extra)
    return ' '.join(tags)


def _topic_line(w):
    t = v6.topic_name(w['topic_id']) or {}
    br = next((b for b in t.get('branches', []) if b['id'] == w['branch_id']), {})
    return f"{t.get('icon', '')} {_e(t.get('name_vi', ''))} › {_e(br.get('name_vi', ''))}"


def _front(w, kind, sess, accent):
    head = '🆕 <b>TỪ MỚI</b>' if kind == 'new' else '🔁 <b>ÔN TẬP</b>'
    pos = ', '.join(w.get('part_of_speech') or [])
    return (f"{head} · {CEFR_DOT.get(w['cefr'], '')} {w['cefr']}\n{_topic_line(w)}\n\n"
            f"📌 <b>{_e(w['word'])}</b>\n🔤 {_e(_ipa(w, accent))}\n🏷️ {_e(pos) or '—'}\n\n"
            f"🆕 {sess['learned_today']}/{sess['new_quota']} từ mới · 🔁 còn {len(sess['due'])} từ cần ôn\n"
            '<i>Hãy tự nhớ nghĩa trước khi bấm “Xem nghĩa”.</i>')


def _back(w, accent, extra=None, result=None):
    extra = extra or {}
    lines = [f"📌 <b>{_e(w['word'])}</b> · {_e(_ipa(w, accent))} · {CEFR_DOT.get(w['cefr'], '')} {w['cefr']}",
             f"🇻🇳 <b>{_e(w['meaning_vi'])}</b>"]
    if w.get('additional_meanings'):
        lines.append('➕ ' + _e('; '.join(w['additional_meanings'])))
    ex_en = w.get('example_en') or extra.get('example_en')
    ex_vi = w.get('example_vi') or extra.get('example_vi')
    if ex_en:
        src = '' if w.get('example_en') else ' <i>(AI)</i>'
        lines += ['', f"💬 {_e(ex_en)}{src}", f"↳ {_e(ex_vi)}"]
    col = extra.get('collocations') or []
    if col:
        lines.append('🔗 ' + _e(' · '.join(col[:4])))
    if w.get('related_phrases'):
        lines.append('🧩 ' + _e(' · '.join(w['related_phrases'][:3])))
    if w.get('word_family'):
        lines.append('👪 ' + _e(', '.join(w['word_family'][:5])))
    note = w.get('usage_note') or extra.get('usage_note')
    if note:
        lines.append('📝 ' + _e(note))
    lines.insert(1, _topic_line(w))
    if result:
        lines += ['', result]
    else:
        lines += ['', 'Bạn nhớ từ này ở mức nào?']
    day = v6.word_day(w['id'])
    lines += ['', _tags(day, [w], [f"#{w['cefr']}"])]
    return '\n'.join(lines)


def _front_kb(wid):
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text='👁 Xem nghĩa', callback_data=f'v6:show:{wid}'), InlineKeyboardButton(text='🔊 Nghe', callback_data=f'v6:audio:{wid}')],
        [InlineKeyboardButton(text='🏠 6000 từ', callback_data='v6:open:home')],
    ])


def _done_kb(wid):
    return InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🔊 Nghe', callback_data=f'v6:audio:{wid}')]])


def _back_kb(wid):
    return InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text=GRADE_LABEL['again'], callback_data=f'v6:g:{wid}:again'), InlineKeyboardButton(text=GRADE_LABEL['hard'], callback_data=f'v6:g:{wid}:hard')],
        [InlineKeyboardButton(text=GRADE_LABEL['good'], callback_data=f'v6:g:{wid}:good'), InlineKeyboardButton(text=GRADE_LABEL['easy'], callback_data=f'v6:g:{wid}:easy')],
        [InlineKeyboardButton(text='🔊 Nghe', callback_data=f'v6:audio:{wid}'), InlineKeyboardButton(text='🏠 6000 từ', callback_data='v6:open:home')],
    ])


async def _edit(message, text, kb):
    try:
        return await message.edit_text(text, parse_mode='HTML', reply_markup=kb)
    except TelegramBadRequest as exc:
        if 'message is not modified' in str(exc).lower():
            return message
        return await message.answer(text, parse_mode='HTML', reply_markup=kb)


async def _show_next(message, uid, edit=False):
    wid, kind, sess = await asyncio.to_thread(v6.next_card, uid)
    if not wid:
        text = ('🎉 <b>Hoàn thành mục tiêu hôm nay!</b>\n\n'
                f"🆕 Từ mới: {sess['learned_today']}/{sess['new_quota']} · Không còn từ đến hạn ôn.\n"
                + (f"\n⚠️ {_e(sess['reason'])}\n" if sess['reason'] else '')
                + '\nQuay lại vào ngày mai, hoặc mở Mindmap để luyện nghe, nói và làm quiz.')
        kb = InlineKeyboardMarkup(inline_keyboard=[r for r in [_webapp_row(), [InlineKeyboardButton(text='📊 Tiến độ', callback_data='v6:open:stats')]] if r])
        return await (_edit(message, text, kb) if edit else message.answer(text, parse_mode='HTML', reply_markup=kb))
    w = v6.word(wid)
    accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
    text = _front(w, kind, sess, accent)
    return await (_edit(message, text, _front_kb(wid)) if edit else message.answer(text, parse_mode='HTML', reply_markup=_front_kb(wid)))


PUSH_TIMES = ('06:30', '07:00', '12:00', '18:00', '20:00', '21:00')
MAX_CHUNK = 3800


def _word_line(i, w, accent):
    a = w.get('ipa_uk') if accent == 'uk' else w.get('ipa_us')
    a = a or w.get('ipa_us') or w.get('ipa_uk') or ''
    pos = ', '.join(w.get('part_of_speech') or [])
    head = f"<b>{i}. {_e(w['word'])}</b>" + (f' {_e(a)}' if a else '') + f" · {CEFR_DOT.get(w['cefr'], '')}{w['cefr']}" + (f' · <i>{_e(pos)}</i>' if pos else '')
    out = f"{head}\n    → {_e(w['meaning_vi'])}"
    ex_en, ex_vi = w.get('example_en'), w.get('example_vi')
    if not ex_en:
        extra = v6.get_enrichment(w['id']) or {}
        ex_en, ex_vi = extra.get('example_en'), extra.get('example_vi')
    if ex_en:
        out += f"\n    💬 <i>{_e(ex_en)}</i>" + (f"\n    ↳ {_e(ex_vi)}" if ex_vi else '')
    return out


def word_list_messages(head, words, accent, footer=''):
    days = sorted({d for d in (v6.word_day(w['id']) for w in words) if d})
    tags = _tags(days[0] if len(days) == 1 else None, words, [f'#ngay{d:03d}' for d in days] if len(days) > 1 else [])
    blocks, last = [], None
    for i, w in enumerate(words, 1):
        key = (w['topic_id'], w['branch_id'])
        if key != last:
            blocks.append('\n🏷️ <b>' + _topic_line(w) + '</b>')
            last = key
        blocks.append(_word_line(i, w, accent))
    chunks, cur = [], '\n'.join(head)
    for blk in blocks:
        if len(cur) + len(blk) + len(tags) + 40 > MAX_CHUNK:
            chunks.append(cur)
            cur = ''
        cur += '\n' + blk
    chunks.append(cur + (f'\n\n{footer}' if footer else ''))
    if len(chunks) > 1:
        chunks = [f'{c}\n\n<i>Phần {k}/{len(chunks)}</i>' for k, c in enumerate(chunks, 1)]
    return [f'{c}\n\n{tags}' for c in chunks]


def daily_list_messages(uid, sess, accent, scheduled=False):
    words = sess['words']
    if not words:
        head = ('🎉 <b>Bạn đã học đủ từ mới hôm nay!</b>' if sess['learned_today'] else '📭 <b>Hôm nay không có từ mới</b>')
        body = [head]
        if sess['reason']:
            body.append(f"⚠️ {_e(sess['reason'])}")
        if sess['due']:
            body.append(f"🔁 Bạn còn <b>{len(sess['due'])}</b> từ cần ôn. Bấm <b>Lật thẻ học từng từ</b> để ôn.")
        body.append('Xem lại bài các ngày trước: gõ <code>/ngay 1</code>, <code>/ngay 2</code>… hoặc tìm <code>#tu6000</code> trong chat.')
        return ['\n\n'.join(body)]
    title = '⏰ <b>TỪ VỰNG HÔM NAY</b>' if scheduled else '📨 <b>TỪ VỰNG HÔM NAY</b>'
    head = [f"{title} · {_date_vn()}", f"📍 Ngày {sess['plan_day']}/300 · 🆕 <b>{len(words)}</b> từ mới" + (f" · 🔁 {len(sess['due'])} từ cần ôn" if sess['due'] else '')]
    if sess['learned_today']:
        head.append(f"✅ Đã học {sess['learned_today']} từ hôm nay, đây là các từ còn lại.")
    if sess['reason']:
        head.append(f"⚠️ {_e(sess['reason'])} (mục tiêu {sess['goal']} → {sess['new_quota']} từ)")
    footer = '<i>Đọc to từng từ, sau đó bấm “Lật thẻ học từng từ” để tự kiểm tra và lưu mức nhớ. Tin này được giữ lại để bạn tìm và học lại sau.</i>'
    return word_list_messages(head, words, accent, footer)


def archive_day_messages(day, accent):
    words = v6.day_words(day)
    head = [f'📚 <b>BÀI HỌC NGÀY {day}/300</b>', f'🆕 {len(words)} từ · gửi lại lúc {_date_vn()}']
    return word_list_messages(head, words, accent, '<i>Đây là bản xem lại, không thay đổi tiến độ học.</i>')


def daily_list_kb():
    rows = [[InlineKeyboardButton(text='📚 Lật thẻ học từng từ', callback_data='v6:cards'), InlineKeyboardButton(text='🔊 Nghe cả danh sách', callback_data='v6:listaudio')]]
    rows += [r for r in [_webapp_row()] if r]
    rows.append([InlineKeyboardButton(text='⏰ Đổi giờ gửi', callback_data='v6:open:push')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _push_text(uid, note=''):
    p = v6.get_push(uid)
    s = v6.get_settings(uid)
    status = f"✅ Đang bật · gửi lúc <b>{p['time']}</b> mỗi ngày" if p['enabled'] else '⏸️ Đang tắt'
    lines = ['⏰ <b>LỊCH GỬI TỪ HẰNG NGÀY</b>', '', status, f"🎯 Số từ mới mỗi ngày: <b>{s['daily_goal']}</b>",
             f"🕒 Giờ hiện tại: {v6.local_hhmm()} (UTC{v6.TZ_OFFSET_HOURS:+g})"]
    if p['last_sent_day']:
        lines.append(f"📬 Lần gửi gần nhất: {p['last_sent_day']}")
    lines += ['', 'Đến giờ, bot gửi danh sách các từ mới của ngày hôm đó (từ, phiên âm, nghĩa) kèm nút học và nghe.',
              'Chọn giờ bên dưới, hoặc gõ giờ khác: <code>/lichtu 20:45</code>. Tắt: <code>/lichtu tat</code>.']
    if not v6.PUSH_ENABLED:
        lines += ['', '⚠️ Quản trị viên đang tắt tính năng gửi tự động (VOCAB6000_DAILY_PUSH=off).']
    if note:
        lines += ['', note]
    return '\n'.join(lines)


def _push_kb(uid):
    p = v6.get_push(uid)
    g = v6.get_settings(uid)['daily_goal']
    times = [InlineKeyboardButton(text=('✅ ' if p['enabled'] and p['time'] == t else '') + t, callback_data=f'v6:pt:{t.replace(":", "")}') for t in PUSH_TIMES]
    counts = [InlineKeyboardButton(text=('✅ ' if g == n else '') + f'{n} từ', callback_data=f'v6:pc:{n}') for n in v6.GOALS]
    return InlineKeyboardMarkup(inline_keyboard=[
        times[:3], times[3:], counts,
        [InlineKeyboardButton(text='⏸️ Tắt lịch gửi' if p['enabled'] else '▶️ Bật lịch gửi', callback_data='v6:poff' if p['enabled'] else 'v6:pon'),
         InlineKeyboardButton(text='📨 Gửi ngay', callback_data='v6:list')],
        [InlineKeyboardButton(text='◀️ Quay lại', callback_data='v6:home')],
    ])


def _first_note(p):
    if not p['enabled']:
        return '⏸️ Đã tắt lịch gửi từ.'
    when = 'hôm nay' if p.get('first_send') == 'today' else 'ngày mai'
    return f"✅ Đã đặt lịch: bot sẽ gửi lúc <b>{p['time']}</b>, lần đầu vào {when}."


async def send_daily_list(target, uid, scheduled=False):
    sess = await asyncio.to_thread(v6.daily_words, uid)
    accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
    chunks = daily_list_messages(uid, sess, accent, scheduled)
    for i, chunk in enumerate(chunks):
        await target(uid, chunk, parse_mode='HTML', reply_markup=daily_list_kb() if i == len(chunks) - 1 else None)
    return [w['id'] for w in sess['words']]


async def send_scheduled(bots, now=None):
    if not bots:
        return 0
    sent = 0
    for uid in await asyncio.to_thread(v6.push_candidates, now):
        status, ids = 'failed', []
        for bot in bots:
            try:
                ids = await send_daily_list(bot.send_message, uid, scheduled=True)
                status = 'sent'
                break
            except TelegramForbiddenError:
                status = 'blocked'
            except Exception as exc:
                config.logger.info('[Vocab6000] daily push to %s failed: %s', uid, str(exc)[:200])
        await asyncio.to_thread(v6.mark_pushed, uid, status, ids, now)
        if status == 'sent':
            sent += 1
            await asyncio.sleep(0.1)
    if sent:
        config.logger.info('[Vocab6000] sent %s daily word list(s)', sent)
    return sent


def _pct(x):
    return f"{round(100 * x['ok'] / x['n'])}% ({x['ok']}/{x['n']})" if x['n'] else 'chưa có'


def weekly_text(rep):
    prev = rep.get('previous') or {}

    def d(k):
        if k not in prev:
            return ''
        diff = rep[k] - prev[k]
        return f' ({"▲" if diff > 0 else "▼"}{abs(diff)})' if diff else ' (=)'

    names = {t['id']: t for t in v6.topics()['topics']}
    sk = rep['skills']
    lines = [f"🗓️ <b>BÁO CÁO TUẦN</b> · từ {rep['week']}", '',
             f"📚 Tổng từ đã học: <b>{rep['total_learned']}</b>{d('total_learned')}",
             f"🆕 Từ mới trong tuần: <b>{rep['new_words']}</b>{d('new_words')}",
             f"🏆 Từ nhớ tốt (tự nhớ lại trở lên): <b>{rep['strong']}</b>{d('strong')}",
             f"⚠️ Từ đang yếu: <b>{rep['weak']}</b>{d('weak')} · ⏰ Cần ôn: <b>{rep['due']}</b>",
             f"📅 Số ngày học: {rep['active_days']}/7 · Lượt làm bài: {rep['attempts']}",
             f"🧠 Tỷ lệ nhớ khi ôn: {'—' if rep['retention'] is None else str(round(rep['retention'] * 100)) + '%'}", '',
             f"🎧 Listening: {_pct(sk['listening'])}", f"🗣️ Speaking (câu/nói): {_pct(sk['production'])}", f"🔬 Phát âm: {_pct(sk['pronunciation'])}"]
    if rep.get('top_errors'):
        lines += ['', '🧯 <b>Lỗi phổ biến</b>'] + [f"• {_e(e['category_vi'])}: <s>{_e(e['wrong'] or '…')}</s> → <b>{_e(e['correct'])}</b> ({e['count']} lần)" for e in rep['top_errors']]
    if rep.get('topics'):
        lines += ['', '📈 Chủ đề tiến bộ: ' + ', '.join(f"{names[t]['icon']} {_e(names[t]['name_vi'])} +{n}" for t, n in rep['topics'].items() if t in names)]
    g = rep.get('next_goal') or {}
    if g:
        lines += ['', f"🎯 <b>Tuần tới</b>: {g['new_per_day']} từ mới/ngày · {_e(g['focus_vi'])}"]
    lines += ['', f"#tu6000 #baocaotuan #tuan{rep['week'].replace('-', '')}"]
    return '\n'.join(lines)


def weekly_kb():
    rows = [r for r in [_webapp_row()] if r]
    rows.append([InlineKeyboardButton(text='📚 Ôn từ đến hạn', callback_data='v6:cards'), InlineKeyboardButton(text='📊 Tiến độ', callback_data='v6:open:stats')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


async def send_weekly(bots, now=None):
    from system import vocab6000_smart as smart
    sent = 0
    for uid in await asyncio.to_thread(smart.weekly_candidates, now):
        rep = await asyncio.to_thread(smart.weekly_report, uid, None, now, False)
        for bot in bots:
            try:
                await bot.send_message(uid, weekly_text(rep), parse_mode='HTML', reply_markup=weekly_kb())
                sent += 1
                break
            except TelegramForbiddenError:
                break
            except Exception as exc:
                config.logger.info('[Vocab6000] weekly report to %s failed: %s', uid, str(exc)[:200])
        await asyncio.to_thread(smart.mark_weekly_sent, uid, rep, now)
    return sent


async def push_loop(bots, interval=30):
    if not v6.PUSH_ENABLED:
        config.logger.info('[Vocab6000] daily word push is off (VOCAB6000_DAILY_PUSH=off)')
        return
    config.logger.info('[Vocab6000] daily word push on | UTC%+g', v6.TZ_OFFSET_HOURS)
    while True:
        try:
            await send_scheduled(bots)
            await send_weekly(bots)
        except Exception as exc:
            config.logger.warning('[Vocab6000] push loop error: %s', exc)
        await asyncio.sleep(interval)


def _stats_text(uid):
    d = v6.dashboard(uid)
    lv = ' · '.join(f"{CEFR_DOT[k]} {k}: {v['learned']}/{v['total']}" for k, v in d['by_level'].items())
    top = sorted(((tid, x) for tid, x in d['by_topic'].items()), key=lambda kv: -kv[1]['learned'])[:5]
    names = {t['id']: t for t in v6.topics()['topics']}
    tl = '\n'.join(f"{names[tid]['icon']} {_e(names[tid]['name_vi'])}: {x['learned']}/200" for tid, x in top if x['learned'])
    sk = d['skills']
    skl = ' · '.join(f"{n}: {('%d%%' % sk[k]['score']) if sk[k]['score'] is not None else '—'}" for k, n in (('vocabulary', 'Từ vựng'), ('listening', 'Nghe'), ('speaking', 'Nói')))
    text = (f"📊 <b>TIẾN ĐỘ 6000 TỪ</b>\n\n✅ Đã học {d['learned']} · 🟡 Đang học {d['learning']} · 🔵 Đang ôn {d['review']} · 🏆 Nhớ tốt {d['mastered']}\n"
            f"⏰ Đến hạn {d['due']} · ⬜ Chưa học {d['not_started']} · 🔥 {d['streak']} ngày liên tục\n\n{lv}\n\n{tl or 'Chưa học chủ đề nào.'}\n\n🎯 Năng lực: {skl}")
    return text


def _uid(obj):
    return obj.from_user.id if getattr(obj, 'from_user', None) else obj.chat.id


@router.message(Command('tu6000', 'mindmap', '6000'))
async def cmd_home(m: Message):
    uid = m.chat.id
    if not v6.allowed(uid):
        await m.answer('👑 Lộ trình 6000 từ hiện chỉ dành cho thành viên VIP. Mở /vip để nâng cấp.')
        return
    text = await asyncio.to_thread(_home_text, uid)
    await m.answer(text, parse_mode='HTML', reply_markup=_home_markup())


async def _reply(m):
    async def send(chat_id, text, **kw):
        return await m.answer(text, **kw)
    return send


@router.message(Command('tumoi', 'tuhomnay'))
async def cmd_today(m: Message):
    if not v6.allowed(m.chat.id):
        await m.answer('👑 Lộ trình 6000 từ hiện chỉ dành cho thành viên VIP. Mở /vip để nâng cấp.')
        return
    await send_daily_list(await _reply(m), m.chat.id)


@router.message(Command('ngay', 'baihoc'))
async def cmd_day(m: Message):
    uid = m.chat.id
    if not v6.allowed(uid):
        await m.answer('👑 Lộ trình 6000 từ hiện chỉ dành cho thành viên VIP. Mở /vip để nâng cấp.')
        return
    arg = (m.text or '').split(maxsplit=1)
    arg = arg[1].strip() if len(arg) > 1 else ''
    total = len(v6.plan()['days'])
    if not arg.isdigit() or not 1 <= int(arg) <= total:
        cur = (await asyncio.to_thread(v6.today_session, uid))['plan_day']
        days = list(range(max(1, cur - 5), cur + 1))
        kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text=f'Ngày {d}', callback_data=f'v6:day:{d}') for d in days[i:i + 3]] for i in range(0, len(days), 3)])
        await m.answer(f'📚 <b>XEM LẠI BÀI HỌC</b>\n\nBạn đang ở ngày <b>{cur}/{total}</b> của lộ trình.\n'
                       f'Gõ <code>/ngay 12</code> để bot gửi lại toàn bộ từ của ngày 12, hoặc chọn nhanh bên dưới.\n\n'
                       'Mẹo: mọi bài học đều có hashtag. Gõ <code>#tu6000</code>, <code>#ngay012</code> hoặc tên chủ đề vào ô tìm kiếm của chat để tìm tin cũ.',
                       parse_mode='HTML', reply_markup=kb)
        return
    accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
    for chunk in await asyncio.to_thread(archive_day_messages, int(arg), accent):
        await m.answer(chunk, parse_mode='HTML')


@router.message(Command('tuan', 'baocaotuan'))
async def cmd_week(m: Message):
    uid = m.chat.id
    if not v6.allowed(uid):
        await m.answer('👑 Lộ trình 6000 từ hiện chỉ dành cho thành viên VIP. Mở /vip để nâng cấp.')
        return
    from system import vocab6000_smart as smart
    rep = await asyncio.to_thread(smart.weekly_report, uid)
    await m.answer(weekly_text(rep), parse_mode='HTML', reply_markup=weekly_kb())


@router.message(Command('lichtu', 'guitu'))
async def cmd_schedule(m: Message):
    uid = m.chat.id
    if not v6.allowed(uid):
        await m.answer('👑 Lộ trình 6000 từ hiện chỉ dành cho thành viên VIP. Mở /vip để nâng cấp.')
        return
    arg = (m.text or '').split(maxsplit=1)
    arg = arg[1].strip().lower() if len(arg) > 1 else ''
    note = ''
    if arg in ('tat', 'tắt', 'off', 'stop', 'dung', 'dừng'):
        note = _first_note(await asyncio.to_thread(v6.set_push, uid, False))
    elif arg in ('bat', 'bật', 'on'):
        note = _first_note(await asyncio.to_thread(v6.set_push, uid, True))
    elif arg:
        try:
            note = _first_note(await asyncio.to_thread(v6.set_push, uid, True, arg))
        except ValueError as exc:
            note = f'⚠️ {_e(exc)}'
    await m.answer(await asyncio.to_thread(_push_text, uid, note), parse_mode='HTML', reply_markup=await asyncio.to_thread(_push_kb, uid))


@router.callback_query(F.data.startswith('v6:'))
async def cb(c: CallbackQuery):
    if not c.message:
        await c.answer()
        return
    uid = c.message.chat.id
    if not v6.allowed(uid):
        await c.answer('Tính năng dành cho VIP.', show_alert=True)
        return
    parts = c.data.split(':')
    action = parts[1] if len(parts) > 1 else 'home'
    try:
        if action == 'home':
            await c.answer()
            await _edit(c.message, await asyncio.to_thread(_home_text, uid), _home_markup())
        elif action in ('today', 'cards'):
            await c.answer()
            await _show_next(c.message, uid)
        elif action == 'open' and len(parts) == 3 and parts[2] in ('home', 'push', 'stats'):
            await c.answer()
            if parts[2] == 'home':
                await c.message.answer(await asyncio.to_thread(_home_text, uid), parse_mode='HTML', reply_markup=_home_markup())
            elif parts[2] == 'push':
                await c.message.answer(await asyncio.to_thread(_push_text, uid), parse_mode='HTML', reply_markup=await asyncio.to_thread(_push_kb, uid))
            else:
                await c.message.answer(await asyncio.to_thread(_stats_text, uid), parse_mode='HTML', reply_markup=_home_markup())
        elif action == 'day' and len(parts) == 3 and parts[2].isdigit():
            await c.answer()
            accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
            try:
                chunks = await asyncio.to_thread(archive_day_messages, int(parts[2]), accent)
            except ValueError as exc:
                await c.message.answer(f'⚠️ {_e(exc)}')
                return
            for chunk in chunks:
                await c.message.answer(chunk, parse_mode='HTML')
        elif action == 'start':
            await c.answer('📨 Đang gửi danh sách từ hôm nay...')
            await send_daily_list(c.bot.send_message, uid)
        elif action == 'show' and len(parts) == 3:
            w = v6.word(parts[2])
            if not w:
                await c.answer('Không tìm thấy từ.', show_alert=True)
                return
            await c.answer()
            extra = await asyncio.to_thread(v6.get_enrichment, w['id'])
            if not extra and not w.get('example_en'):
                try:
                    extra, _ = await asyncio.to_thread(v6.enrich, w['id'], uid)
                except Exception:
                    extra = None
            accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
            await _edit(c.message, _back(w, accent, extra), _back_kb(w['id']))
        elif action == 'g' and len(parts) == 4:
            wid, grade = parts[2], parts[3]
            if grade not in v6.GRADES or not v6.word(wid):
                await c.answer('Dữ liệu không hợp lệ.', show_alert=True)
                return
            from system import vocab6000_smart as smart
            rec = (await asyncio.to_thread(smart.record, uid, [{'word_id': wid, 'activity': 'flashcard', 'grade': grade, 'correct': grade != 'again'}]))[0]['record']
            days = rec['interval_days']
            when = '10 phút nữa' if days < 1 else f'{days:g} ngày nữa'
            await c.answer(f'Đã lưu. Ôn lại sau {when}.')
            w = v6.word(wid)
            accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
            extra = await asyncio.to_thread(v6.get_enrichment, wid)
            result = f"{GRADE_LABEL[grade]} · {_date_vn()} · ôn lại sau {when}"
            await _edit(c.message, _back(w, accent, extra, result), _done_kb(wid))
            await _show_next(c.message, uid)
        elif action == 'audio' and len(parts) == 3:
            w = v6.word(parts[2])
            if not w:
                await c.answer()
                return
            accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
            lang = 'en-GB' if accent == 'uk' else 'en-US'
            await c.answer('🔊 Đang tạo phát âm...')
            text = w['word'] + (f". {w['example_en']}" if w.get('example_en') else '')
            try:
                wav, voice = await asyncio.to_thread(tts.synthesize, text, lang)
            except Exception as exc:
                config.logger.warning('[Vocab6000] TTS failed: %s', exc)
                await c.message.answer('⚠️ Chưa tạo được âm thanh lúc này. Bạn có thể nghe giọng đọc của trình duyệt trong Mindmap.')
                return
            await c.message.answer_audio(BufferedInputFile(wav, filename=f"{w['id']}.wav"),
                                         caption=f"🔊 {w['word']} · {w['meaning_vi']} · Gemini TTS {lang} · giọng {voice}\n#tu6000 #ngay{v6.word_day(w['id']) or 0:03d}")
        elif action == 'push':
            await c.answer()
            await _edit(c.message, await asyncio.to_thread(_push_text, uid), await asyncio.to_thread(_push_kb, uid))
        elif action in ('pt', 'pon', 'poff', 'pc'):
            note = ''
            if action == 'pt' and len(parts) == 3 and len(parts[2]) == 4:
                p = await asyncio.to_thread(v6.set_push, uid, True, f'{parts[2][:2]}:{parts[2][2:]}')
                note = _first_note(p)
            elif action in ('pon', 'poff'):
                note = _first_note(await asyncio.to_thread(v6.set_push, uid, action == 'pon'))
            elif action == 'pc' and len(parts) == 3 and parts[2].isdigit() and int(parts[2]) in v6.GOALS:
                await asyncio.to_thread(v6.update_settings, uid, int(parts[2]))
                note = f'🎯 Mỗi ngày sẽ có {parts[2]} từ mới.'
            await c.answer()
            await _edit(c.message, await asyncio.to_thread(_push_text, uid, note), await asyncio.to_thread(_push_kb, uid))
        elif action == 'list':
            await c.answer('📨 Đang gửi danh sách từ hôm nay...')
            await send_daily_list(c.bot.send_message, uid)
        elif action == 'listaudio':
            sess = await asyncio.to_thread(v6.daily_words, uid)
            ids = [w['id'] for w in sess['words']] or await asyncio.to_thread(v6.last_pushed_ids, uid)
            words = [v6.word(x) for x in ids][:30]
            if not words:
                await c.answer('Không có từ nào để đọc.', show_alert=True)
                return
            accent = (await asyncio.to_thread(v6.get_settings, uid))['accent']
            lang = 'en-GB' if accent == 'uk' else 'en-US'
            await c.answer('🔊 Đang tạo file nghe...')
            text = '. '.join(w['word'] for w in words) + '.'
            try:
                wav, voice = await asyncio.to_thread(tts.synthesize, text, lang)
            except Exception as exc:
                config.logger.warning('[Vocab6000] list TTS failed: %s', exc)
                await c.message.answer('⚠️ Chưa tạo được âm thanh lúc này, hãy thử lại sau hoặc nghe trong Mindmap.')
                return
            await c.message.answer_audio(BufferedInputFile(wav, filename=f'tu-hom-nay-{v6.today()}.wav'),
                                         caption=f'🔊 {len(words)} từ · {_date_vn()} · Gemini TTS {lang} · giọng {voice}\n' + ', '.join(w['word'] for w in words)[:700] + '\n' + _tags(v6.word_day(words[0]['id']), words, ['#nghe']))
        elif action == 'stats':
            await c.answer()
            await _edit(c.message, await asyncio.to_thread(_stats_text, uid), _home_markup())
        elif action == 'goal':
            if len(parts) == 3:
                await asyncio.to_thread(v6.update_settings, uid, int(parts[2]))
                await c.answer(f'Mục tiêu mới: {parts[2]} từ/ngày')
                await _edit(c.message, await asyncio.to_thread(_home_text, uid), _home_markup())
            else:
                await c.answer()
                kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text=f'{g} từ', callback_data=f'v6:goal:{g}') for g in v6.GOALS],
                                                           [InlineKeyboardButton(text='◀️ Quay lại', callback_data='v6:home')]])
                await _edit(c.message, '🎯 <b>Chọn số từ mới mỗi ngày</b>\n\nHệ thống tự giảm từ mới khi bạn có quá nhiều từ chưa nhớ.', kb)
        elif action == 'accent':
            if len(parts) == 3 and parts[2] in ('uk', 'us'):
                await asyncio.to_thread(v6.update_settings, uid, None, parts[2])
                await c.answer('Đã đổi giọng: ' + ('Anh-Anh' if parts[2] == 'uk' else 'Anh-Mỹ'))
                await _edit(c.message, await asyncio.to_thread(_home_text, uid), _home_markup())
            else:
                await c.answer()
                kb = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🇬🇧 British (UK)', callback_data='v6:accent:uk'),
                                                            InlineKeyboardButton(text='🇺🇸 American (US)', callback_data='v6:accent:us')],
                                                           [InlineKeyboardButton(text='◀️ Quay lại', callback_data='v6:home')]])
                await _edit(c.message, '🔊 <b>Chọn giọng phát âm & phiên âm</b>', kb)
        else:
            await c.answer()
    except Exception as exc:
        config.logger.exception('[Vocab6000] callback failed: %s', exc)
        try:
            await c.answer('Có lỗi, vui lòng thử lại.', show_alert=True)
        except Exception:
            pass
