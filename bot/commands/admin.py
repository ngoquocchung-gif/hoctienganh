from __future__ import annotations

import re
import html
import asyncio
import urllib.parse
from aiogram import Router, F
from aiogram.filters import Command
from aiogram.types import Message, CallbackQuery, InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo

from system import config, learner, lesson_factory, tts, billing, backup
from system.situations import PLACE_COUNT, SITUATION_COUNT, SITUATIONS

router = Router()


def _is_admin(user_id: int | None) -> bool:
    return bool(user_id is not None and user_id in config.ADMIN_CHAT_IDS)


def _parse_interval(value: str) -> int | None:
    value = value.strip().lower().replace(' ', '')
    presets = {'15m': 15, '30m': 30, '45m': 45, '1h': 60, '2h': 120, '3h': 180, '6h': 360, '12h': 720, '24h': 1440}
    if value in presets:
        return presets[value]
    m = re.fullmatch(r'(\d+)(m|min|mins|phut|phút)', value)
    if m:
        return int(m.group(1))
    m = re.fullmatch(r'(\d+)(h|hr|hrs|hour|hours|gio|giờ)', value)
    if m:
        return int(m.group(1)) * 60
    if value.isdigit():
        return int(value)
    return None


def _help_text() -> str:
    current = learner.get_factory_interval_minutes()
    return (
        '⚙️ <b>Lesson Factory Admin</b>\n\n'
        f'⏱ Chu kỳ hiện tại: <b>{current} phút</b>\n\n'
        'Thay đổi chu kỳ tạo bài:\n'
        '• <code>/taobai 15</code> → mỗi 15 phút\n'
        '• <code>/taobai 30</code> → mỗi 30 phút\n'
        '• <code>/taobai 1h</code> → mỗi 1 giờ\n'
        '• <code>/taobai 2h</code> → mỗi 2 giờ\n\n'
        'Xem trạng thái: <code>/taobai status</code>\n'
        '🚀 Tạo ngay cả 6 level: <code>/taobai now</code>\n'
        '🎯 Tạo ngay 1 level: <code>/taobai A1</code> ... <code>/taobai C2</code>\n'
        '🆔 Xem ID để cấu hình admin: <code>/taobai id</code>\n'
        '🧹 Dọn bài thiếu text/voice/ảnh: <code>/clean</code>\n'
        '💾 Sao lưu cơ sở dữ liệu ngay: <code>/backup</code>\n\n'
        'Khuyến nghị: 30–60 phút để cân bằng độ mới và tải Gemini.'
    )


async def _deny(m: Message):
    await m.answer('⛔ Lệnh này chỉ dành cho admin.')


@router.message(Command('backup'))
async def backup_admin(m: Message):
    if not _is_admin(m.from_user.id if m.from_user else None):
        await _deny(m)
        return
    res = await asyncio.to_thread(backup.backup_now, 'manual')
    if res.get('ok'):
        await m.answer(
            f"💾 <b>Đã sao lưu cơ sở dữ liệu</b>\n\n📄 <code>{html.escape(res['name'])}</code>\n"
            f"📦 {res['size'] / 1e6:.1f} MB · đang giữ {res['kept']} bản (tối đa {backup.KEEP})\n"
            f"📁 <code>{html.escape(str(backup.BACKUP_DIR))}</code>",
            parse_mode='HTML')
    else:
        await m.answer(f"⚠️ Sao lưu thất bại: <code>{html.escape(str(res.get('error')))}</code>", parse_mode='HTML')


@router.message(Command('clean'))
async def clean_lessons_admin(m: Message):
    if not _is_admin(m.from_user.id if m.from_user else None):
        config.logger.warning('[CLEAN] Access denied user_id=%s chat_id=%s',
                              m.from_user.id if m.from_user else None,
                              m.chat.id if m.chat else None)
        await _deny(m)
        return

    await m.answer(
        '🧹 <b>/clean</b> đang kiểm tra kho bài học...\n\n'
        'Các bài thiếu <b>text / voice tiếng Anh / voice tiếng Việt / hình ảnh</b> '
        'sẽ bị xóa toàn bộ khỏi database và các thư mục liên quan.'
    , parse_mode='HTML')
    try:
        result = await asyncio.to_thread(lesson_factory.clean_incomplete_lessons)
        removed = int(result.get('removed', 0))
        files = int(result.get('filesystem_entries', 0))
        ids = result.get('removed_ids') or []
        if ids:
            preview = ', '.join(str(x) for x in ids[:30])
            if len(ids) > 30:
                preview += f' ... (+{len(ids)-30})'
            id_line = f'\n🗑 ID đã xóa: <code>{preview}</code>'
        else:
            id_line = ''
        await m.answer(
            '✅ <b>Clean hoàn tất.</b>\n\n'
            f'🗑 Bài không đầy đủ đã xóa: <b>{removed}</b>\n'
            f'📁 File/thư mục đã dọn: <b>{files}</b>\n'
            '🗄 DB: đã xóa shared_lessons + lesson_history + generation_registry liên quan.'
            + id_line,
            parse_mode='HTML',
        )
    except Exception as exc:
        config.logger.exception('[CLEAN] cleanup failed: %s', exc)
        return


@router.message(Command('stop'))
async def stop_lesson_factory(m: Message):
    if not _is_admin(m.from_user.id if m.from_user else None):
        await _deny(m)
        return
    try:
        stopped = await lesson_factory.stop_scheduler()
        if stopped:
            await m.answer('🛑 <b>Lesson Factory đã dừng.</b> Bot sẽ không tự tạo bài cho đến khi bạn chạy <code>/taobai &lt;chu kỳ&gt;</code>.', parse_mode='HTML')
        else:
            await m.answer('ℹ️ <b>Lesson Factory hiện không chạy.</b>', parse_mode='HTML')
    except Exception as exc:
        config.logger.exception('[STOP] scheduler stop failed: %s', exc)
        return


@router.message(Command('taobai'))
async def taobai_admin(m: Message):
    args = (m.text or '').split(maxsplit=1)
    raw_arg = args[1].strip().lower() if len(args) > 1 else ''


    if raw_arg in {'id', 'myid', 'chatid'}:
        uid = m.from_user.id if m.from_user else 'unknown'
        cid = m.chat.id if m.chat else 'unknown'
        await m.answer(
            f'🆔 <b>User ID:</b> <code>{uid}</code>\n'
            f'💬 <b>Chat ID:</b> <code>{cid}</code>\n\n'
            'Thêm User ID hoặc Chat ID vào <code>ADMIN_CHAT_IDS</code> trong .env rồi restart bot.',
            parse_mode='HTML',
        )
        return


    is_admin = _is_admin(m.from_user.id if m.from_user else None)
    if len(args) > 1:
        topic = args[1].strip()
        control_words = {'status','trangthai','trạngthái','now','all','a1','a2','b1','b2','c1','c2'}
        looks_like_interval = bool(re.fullmatch(r'\d+(m|min|mins|phut|phút|h|hr|hrs|hour|hours|gio|giờ)?', topic.lower().replace(' ', '')))
        if topic.lower() not in control_words and not looks_like_interval:
            if not is_admin and billing.is_vip(m.chat.id):
                if not config.WEBAPP_BASE_URL:
                    await m.answer('⚠️ WebApp tạo bài VIP chưa được cấu hình.', parse_mode='HTML')
                    return
                url = f"{config.WEBAPP_BASE_URL}/webapp/hoc-homnay?topic={urllib.parse.quote(topic, safe='')}"
                markup = InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='📝 Mở WebApp tạo bài VIP', web_app=WebAppInfo(url=url))]])
                await m.answer(
                    f'👑 <b>Bài “{html.escape(topic)}” là bài riêng của bạn.</b>\n\n'
                    'Gemini và Cloudflare sẽ chạy trực tiếp trên thiết bị của bạn bằng key của bạn.\n'
                    'Nhấn nút bên dưới để bắt đầu.',
                    parse_mode='HTML', reply_markup=markup)
                return
            student = learner.get_student(m.chat.id)
            level = str(student.get('level') or 'A2').upper()
            await m.answer(
                f'🧠 <b>Tôi đang tạo bài “{html.escape(topic)}” cho bạn...</b>',
                parse_mode='HTML')
            try:
                from commands.lesson import send_lesson
                shared = learner.find_topic_shared_lesson(level, topic)
                if shared:
                    learner.record_requested_lesson_use(m.chat.id, shared)
                    await send_lesson(m, notify=False, shared=shared)
                    return
                shared = await asyncio.to_thread(lesson_factory.generate_custom, topic, level)
                if not shared:
                    return
                learner.record_requested_lesson_use(m.chat.id, shared)
                await send_lesson(m, notify=False, shared=shared)
            except Exception as exc:
                config.logger.exception('[TAOBAI] custom request failed: %s', exc)
                if isinstance(exc, tts.TTSExhaustedError):
                    return
                return
            return

    if not is_admin:
        config.logger.warning('[TAOBAI] Access denied user_id=%s chat_id=%s text=%r',
                              m.from_user.id if m.from_user else None,
                              m.chat.id if m.chat else None, m.text)
        await _deny(m)
        return

    if len(args) == 1:
        await m.answer(_help_text(), parse_mode='HTML')
        return

    raw = args[1].strip()
    if raw.lower() in {'status', 'trangthai', 'trạngthái'}:


        try:
            interval = learner.get_factory_interval_minutes()
        except Exception as e:
            config.logger.exception('[TAOBAI] Không đọc được interval: %s', e)
            interval = 'Lỗi'

        try:


            fs_sync = learner.reconcile_factory_inventory_from_filesystem()
            catalog_keys = tuple((x['place_id'], x['situation_id']) for x in SITUATIONS)
            inventory = learner.get_factory_inventory(levels=lesson_factory.LEVELS, catalog_keys=catalog_keys)
            stats = learner.shared_lesson_stats()
        except Exception as e:
            config.logger.exception('[TAOBAI] Không đọc được lesson inventory: %s', e)
            fs_sync = {'filesystem_total': 0, 'filesystem_complete': 0, 'db_repaired': 0, 'db_imported': 0, 'db_published': 0, 'orphan_asset_only': [], 'missing_assets': []}
            inventory = {'total': 0, 'published': 0, 'db_path': 'Không đọc được', 'by_level': {}, 'coverage': {}}
            stats = {'total': 0, 'published': 0, 'latest': 'Không đọc được database', 'by_level': {}}

        try:
            dedup = learner.generation_registry_stats()
        except Exception as e:
            config.logger.exception('[TAOBAI] Không đọc được generation registry: %s', e)
            dedup = {'attempts': 0, 'exact_duplicates': 0, 'semantic_duplicates': 0, 'validation_rejects': 0, 'failures': 0}


        scheduler_state = 'Đang chạy'
        try:
            scheduler_state = 'Đang chạy' if lesson_factory.scheduler_running() else 'Chưa chạy'
        except Exception:

            pass

        total_slots = SITUATION_COUNT
        level_lines = []
        for level in lesson_factory.LEVELS:
            level_stats = inventory.get('by_level', {}).get(level, {})
            covered = sum(1 for (lvl, _p, _s), v in inventory.get('coverage', {}).items()
                          if lvl == level and int(v.get('published', 0)) > 0)
            level_lines.append(
                f'   • <b>{level}</b>: {int(level_stats.get("published", 0))} bài | phủ {covered}/{total_slots} slot'
            )
        latest = stats.get('latest', 'Chưa có')
        await m.answer(
            '📊 <b>Lesson Factory — INVENTORY THẬT</b>\n\n'
            f'⚙️ Scheduler: <b>{scheduler_state}</b>\n'
            f'⏱ Chu kỳ: <b>{interval} phút</b>\n\n'
            f'📂 Quét thực tế trên VPS: <b>{fs_sync.get("filesystem_total", 0)}</b> thư mục bài | đủ asset: <b>{fs_sync.get("filesystem_complete", 0)}</b>\n'
            f'🔄 DB đã đồng bộ: sửa <b>{fs_sync.get("db_repaired", 0)}</b> | import <b>{fs_sync.get("db_imported", 0)}</b> | publish <b>{fs_sync.get("db_published", 0)}</b>\n'
            f'📚 Tổng bản ghi kho sau đồng bộ: <b>{inventory.get("total", 0)}</b>\n'
            f'🟢 Published: <b>{inventory.get("published", 0)}</b>\n'
            f'🕒 Bài mới nhất: <b>{latest}</b>\n\n'
            '📈 <b>Theo level:</b>\n' + '\n'.join(level_lines) + '\n\n' +
            f'🌍 Kho địa điểm: <b>{PLACE_COUNT}</b>\n'
            f'🎭 Tổ hợp tình huống: <b>{SITUATION_COUNT}</b> slot / level\n'
            f'🗄 DB đang đọc: <code>{inventory.get("db_path", "?")}</code>\n\n'
            f'🧠 Registry chống trùng: <b>{dedup.get("attempts", 0)}</b> lần sinh\n'
            f'   • Trùng tuyệt đối: <b>{dedup.get("exact_duplicates", 0)}</b>\n'
            f'   • Trùng ngữ nghĩa: <b>{dedup.get("semantic_duplicates", 0)}</b>\n'
            f'   • Bị loại validation: <b>{dedup.get("validation_rejects", 0)}</b>\n'
            f'   • Lỗi sinh: <b>{dedup.get("failures", 0)}</b>\n\n'
            '💡 Dùng <code>/taobai 30</code> để đặt chu kỳ 30 phút.',
            parse_mode='HTML',
        )
        return


    if raw.lower() in {'now', 'run', 'generate', 'tao', 'tạo', 'chay', 'chạy', 'cycle', 'all'}:
        await m.answer('⏳ Đang tạo bài cho 6 level A1 → C2. Bot sẽ chỉ báo hoàn tất sau khi text + audio + hình ảnh + DB đều xong.')
        try:
            created = await asyncio.to_thread(lesson_factory.generate_cycle)
            await m.answer(
                f'✅ <b>Đã chạy Lesson Factory thủ công.</b>\n'
                f'📚 Hoàn thành: <b>{created}/6</b> level.\n'
                + ('Mỗi bài chỉ được publish sau khi đủ text + audio + hình ảnh + DB.' if created == 6 else
                   '⚠️ Factory dừng tại level gặp lỗi; xem log để biết asset/model nào thất bại.'),
                parse_mode='HTML',
            )
        except Exception as e:
            config.logger.exception('[TAOBAI] manual cycle failed: %s', e)
            return
        return

    level = raw.upper()
    if level in lesson_factory.LEVELS:
        await m.answer(f'⏳ Đang tạo bài riêng cho level <b>{level}</b>...', parse_mode='HTML')
        try:
            lesson = await asyncio.to_thread(lesson_factory.generate_one, level)
            if lesson:
                await m.answer(
                    f'✅ <b>{level} đã tạo xong.</b>\n'
                    f'📚 {lesson.get("title", "Bài học mới")}\n'
                    '🟢 Đã publish sau khi kiểm tra text + audio + hình ảnh + DB.',
                    parse_mode='HTML',
                )
            else:
                return
        except Exception as e:
            config.logger.exception('[TAOBAI] manual level failed level=%s: %s', level, e)
            return
        return

    minutes = _parse_interval(raw)
    if minutes is None or minutes < 5 or minutes > 1440:
        await m.answer('❌ Thời gian không hợp lệ. Hãy dùng 5–1440 phút, ví dụ <code>30</code>, <code>1h</code>, <code>2h</code>.', parse_mode='HTML')
        return

    learner.set_factory_interval_minutes(minutes)
    started = lesson_factory.start_scheduler()
    if not started:
        lesson_factory.notify_interval_changed()
    await m.answer(
        f'✅ <b>Lesson Factory đã được kích hoạt.</b>\n'
        f'⏱ Chu kỳ: <b>{minutes} phút</b>.\n\n'
        '🚀 Bài đầu tiên sẽ được tạo ngay, sau đó tự tạo tiếp theo đúng chu kỳ.\n'
        '🛑 Dùng <code>/stop</code> để dừng.\n'
        'ℹ️ Khi restart bot, Factory <b>không tự chạy lại</b>; bạn phải dùng <code>/taobai &lt;chu kỳ&gt;</code> để bật lại.',
        parse_mode='HTML',
    )
