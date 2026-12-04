from appchat.types import InlineKeyboardButton, InlineKeyboardMarkup
from .common import *
from system import language, voice_coach, tts, config
from system.situations import GROUPS, PLACE_CATALOG, SITUATIONS, all_places, places_by_group, place

router = Router()
learner.init_db()

PAGE_SIZE = 10


def _group_keyboard():
    rows = []
    items = list(GROUPS.items())
    for offset in range(0, len(items), 2):
        row = []
        for key, (icon, label) in items[offset:offset + 2]:
            row.append(InlineKeyboardButton(text=f'{icon} {label}'[:32], callback_data=f'roleplay:g:{key}:0'))
        rows.append(row)
    rows.append([InlineKeyboardButton(text='🌍 Tất cả địa điểm', callback_data='roleplay:places:0')])
    rows.append([InlineKeyboardButton(text='◀️ Quay lại', callback_data='menu:roleplay')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _place_keyboard(page: int = 0, group_key: str | None = None):
    places = places_by_group(group_key) if group_key else all_places()
    pages = max(1, (len(places) + PAGE_SIZE - 1) // PAGE_SIZE)
    page = max(0, min(page, pages - 1))
    start = page * PAGE_SIZE
    rows = []
    for offset in range(start, min(start + PAGE_SIZE, len(places)), 2):
        row = []
        for p in places[offset:offset + 2]:
            row.append(InlineKeyboardButton(text=f"{p['icon']} {p['name'].title()}"[:32], callback_data=f"roleplay:p:{p['place_id']}:0"))
        rows.append(row)
    nav = []
    prefix = f'roleplay:g:{group_key}:' if group_key else 'roleplay:places:'
    if page > 0:
        nav.append(InlineKeyboardButton(text='⬅️ Trước', callback_data=prefix + str(page - 1)))
    if page < pages - 1:
        nav.append(InlineKeyboardButton(text='Sau ➡️', callback_data=prefix + str(page + 1)))
    if nav:
        rows.append(nav)
    rows.append([InlineKeyboardButton(text='🧭 Lọc theo khu vực', callback_data='roleplay:groups')])
    rows.append([InlineKeyboardButton(text='◀️ Hội thoại', callback_data='menu:roleplay')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


def _situation_keyboard(place_id: str, page: int = 0):
    p = place(place_id) or next(iter(PLACE_CATALOG.values()))
    items = p['situations']
    pages = max(1, (len(items) + 6 - 1) // 6)
    page = max(0, min(page, pages - 1))
    start = page * 6
    rows = []
    for idx in range(start, min(start + 6, len(items)), 2):
        row = []
        for j in range(idx, min(idx + 2, len(items))):
            row.append(InlineKeyboardButton(text=items[j]['title'][:32], callback_data=f"roleplay:s:{place_id}:{j}"))
        rows.append(row)
    nav = []
    if page > 0:
        nav.append(InlineKeyboardButton(text='⬅️ Trước', callback_data=f'roleplay:p:{place_id}:{page-1}'))
    if page < pages - 1:
        nav.append(InlineKeyboardButton(text='Sau ➡️', callback_data=f'roleplay:p:{place_id}:{page+1}'))
    if nav:
        rows.append(nav)
    rows.append([InlineKeyboardButton(text='🌍 Đổi địa điểm', callback_data='roleplay:places:0')])
    return InlineKeyboardMarkup(inline_keyboard=rows)


async def _show_places(c, page=0, group_key=None):
    title = '🌍 <b>CHỌN ĐỊA ĐIỂM</b>'
    if group_key:
        icon, label = GROUPS[group_key]
        title += f'\n{icon} <b>{html.escape(label)}</b>'
    title += '\n\nĐây là <b>địa điểm diễn ra hội thoại</b>. Mỗi địa điểm có 20 tình huống khác nhau.'
    await c.message.edit_text(title, reply_markup=_place_keyboard(page, group_key), parse_mode='HTML')


@router.callback_query(F.data == 'roleplay:groups')
async def cb_roleplay_groups(c: CallbackQuery):
    await c.answer()
    if c.message:
        await c.message.edit_text('🧭 <b>LỌC ĐỊA ĐIỂM THEO KHU VỰC</b>\n\nBộ lọc chỉ giúp tìm địa điểm nhanh hơn; mỗi bài vẫn được xây quanh một địa điểm thực tế.', reply_markup=_group_keyboard(), parse_mode='HTML')


@router.callback_query(F.data.startswith('roleplay:places:'))
async def cb_roleplay_places(c: CallbackQuery):
    await c.answer()
    if c.message:
        page_num = int(c.data.split(':')[-1]) if c.data.split(':')[-1].isdigit() else 0
        await _show_places(c, page_num)


@router.callback_query(F.data.startswith('roleplay:g:'))
async def cb_roleplay_group(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    parts = c.data.split(':')
    group_key = parts[2] if len(parts) > 2 else 'daily'
    page_num = int(parts[3]) if len(parts) > 3 and parts[3].isdigit() else 0
    if group_key not in GROUPS:
        group_key = 'daily'
    await _show_places(c, page_num, group_key)


@router.callback_query(F.data.startswith('roleplay:p:'))
async def cb_roleplay_place_page(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    parts = c.data.split(':')
    place_id = parts[2] if len(parts) > 2 else ''
    page_num = int(parts[3]) if len(parts) > 3 and parts[3].isdigit() else 0
    p = place(place_id)
    if not p:
        await _show_places(c, 0)
        return
    await c.message.edit_text(
        f"{p['icon']} <b>{html.escape(p['name'].title())}</b>\n\nChọn một trong 20 tình huống có thể xảy ra tại địa điểm này:",
        reply_markup=_situation_keyboard(place_id, page_num), parse_mode='HTML')


@router.callback_query(F.data.startswith('roleplay:random'))
async def cb_roleplay_random(c: CallbackQuery):
    await c.answer()
    if not c.message:
        return
    import random
    p = random.SystemRandom().choice(all_places())
    item = random.SystemRandom().choice(p['situations'])
    await _start_roleplay(c, p, item)


async def _start_roleplay(c: CallbackQuery, p: dict, item: dict):
    if not await require_vip(c, 'roleplay'):
        return
    await c.message.answer(vip_webapp_text(), reply_markup=vip_webapp_markup(), parse_mode='HTML')
    return
    student = learner.get_student(c.message.chat.id)
    scenario = item['title']
    prompt_en = f"You are in a {p['name']} situation: {scenario}. Respond naturally to the other person and keep the conversation moving."
    content_hash = learner._speaking_hash(student['level'], 'roleplay', f"{p['name']} — {scenario}", prompt_en)
    challenge = learner.get_speaking_challenge_by_hash(content_hash)
    if not challenge:
        challenge = learner.create_speaking_challenge(
            student['level'], 'roleplay', f"{p['name']} — {scenario}", prompt_en,
            f"Bạn đang đóng vai trong tình huống {scenario} tại {p['name']}. Hãy trả lời bằng tiếng Anh.",
            [], [], '',
        )
    if challenge:
        learner.start_speaking_session(c.message.chat.id, challenge, mode='roleplay')
    else:
        learner.start_speaking_session(c.message.chat.id, None, mode='roleplay', title=scenario)
    await c.message.edit_text(
        f"🎭 <b>ROLEPLAY</b>\n\n📍 Địa điểm: <b>{html.escape(p['icon'] + ' ' + p['name'].title())}</b>\n🎯 Tình huống: <b>{html.escape(scenario)}</b>\n\nTôi sẽ đóng vai người đối diện. Bạn trả lời bằng tiếng Anh. {html.escape(language.roleplay_prompt(student))}\n\n<b>Start:</b> Let's practice this situation at the {html.escape(p['name'])}. How would you like to begin?",
        reply_markup=_situation_keyboard(p['place_id'], 0), parse_mode='HTML')
    try:
        guide = voice_coach.roleplay_guidance(scenario, student)
        wav, _ = await asyncio.to_thread(tts.synthesize_vietnamese, guide)
        pth = Path(config.TEMP_DIR) / f'roleplay_vi_{c.message.chat.id}_{int(time.time())}.wav'
        pth.write_bytes(wav)
        await c.message.answer_voice(FSInputFile(pth), caption='🇻🇳 Hướng dẫn trước khi bắt đầu roleplay')
        pth.unlink(missing_ok=True)
    except Exception as e:
        config.logger.warning('[VoiceCoach] roleplay Vietnamese audio failed: %s', e)


@router.callback_query(F.data.startswith('roleplay:s:'))
async def cb_roleplay_situation(c: CallbackQuery):
    parts = c.data.split(':')
    place_id = parts[2] if len(parts) > 2 else ''
    try:
        idx = int(parts[3])
    except Exception:
        idx = 0
    p = place(place_id)
    if not p:
        await c.answer('Không tìm thấy địa điểm')
        return
    idx = max(0, min(idx, len(p['situations']) - 1))
    await c.answer()
    await _start_roleplay(c, p, p['situations'][idx])


@router.message(Command('roleplay'))
async def roleplay_cmd(m: Message):
    if not billing.feature_allowed(m.chat.id, 'roleplay'):
        await m.answer('👑 Hội thoại tình huống là tính năng VIP. Hãy mở /vip để nâng cấp.', reply_markup=menu.vip_menu())
        return
    await m.answer(vip_webapp_text(), reply_markup=vip_webapp_markup(), parse_mode='HTML')
    return
    await m.answer(
        '🎭 <b>HỘI THOẠI TÌNH HUỐNG</b>\n\nChọn <b>địa điểm</b> nơi cuộc hội thoại diễn ra. Bạn có thể duyệt hàng trăm địa điểm và nhiều tình huống tại từng nơi.',
        reply_markup=menu.roleplay_menu(), parse_mode='HTML')
