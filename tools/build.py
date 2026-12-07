#!/usr/bin/env python3
"""Assemble www/ for Capacitor from the bot sources.

    python3 tools/build.py [BOT_SRC]

BOT_SRC defaults to ./bot (the English AI Tutor V15 project). Nothing in BOT_SRC is
modified: WebApp pages are copied and patched, Python code is zipped as-is.
"""
import hashlib
import io
import os
import re
import shutil
import sys
import time
import zipfile
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get('BOT_SRC', APP / 'bot')).resolve()
WWW = APP / 'www'
PYO = APP / 'vendor' / 'pyodide'
PYODIDE_FILES = [
    'pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json', 'package.json',
    # GĐ10: bỏ ssl-1.0.0-…whl + libopenssl-1.1.1w.zip (~1,5 MB) — worker không nạp 'ssl' nữa (vẫn còn trong vendor/pyodide nếu cần lại).
    'sqlite3-1.0.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl',
    'requests-2.32.4-py3-none-any.whl', 'urllib3-2.5.0-py3-none-any.whl',
    'certifi-2026.1.4-py3-none-any.whl', 'idna-3.10-py3-none-any.whl', 'charset_normalizer-3.4.4-py3-none-any.whl',
    'pillow-11.3.0-cp313-cp313-pyemscripten_2025_0_wasm32.whl', 'pyodide_http-0.2.2-py3-none-any.whl',
]
PY_SKIP_DIRS = {'__pycache__', 'tests', 'tools', 'logs', 'temp', '.git', 'data'}

# Đường dẫn WebApp trong mã học (/webapp/…) -> file tĩnh đóng trong app.
ROUTE_MAP = {
    'api-key': 'api-key.html', 'voice': 'voice.html', 'translator': 'translator.html', 'taobai': 'taobai.html',
    'hoc-homnay': 'hoc_homnay.html', 'vip-content': 'vip.html', 'vip': 'vip.html', 'tu6000/': 'vocab6000/index.html',
    'tu6000': 'vocab6000/index.html', 'live-translator.js': 'live_translator.js', 'live-interpreter.js': 'live_interpreter.js',
    'live-teacher.js': 'live_teacher.js', 'vip-lesson-core.js': 'vip_lesson_core.js',
    'lesson-view.js': 'lesson_view.js', 'lesson-view.css': 'lesson_view.css',
    'exam': 'exam.html', 'grammar': 'grammar.html',  # 07/12/2026: trang Luyện thi + Ngữ pháp mới
    'speaking': 'speaking.html', 'listening': 'listening.html', 'writing': 'writing.html', 'quiz': 'quiz.html',  # đợt 24: trang riêng 4 kỹ năng
}
ROUTE_RX = re.compile(r"(['\"`])/webapp/(" + '|'.join(sorted((re.escape(k) for k in ROUTE_MAP), key=len, reverse=True)) + r")(?=['\"`?#])")


def log(*a):
    print('[build]', *a)


def patch_page(text, depth):
    text = ROUTE_RX.sub(lambda m: m.group(1) + '/webapp/' + ROUTE_MAP[m.group(2)], text)
    shim = '<script src="' + ('../' * depth) + 'inpage.js"></script>'
    m = re.search(r'<head[^>]*>', text, re.I)
    if m:
        text = text[:m.end()] + shim + text[m.end():]
    else:
        text = shim + text
    return text


def patch_js(text):
    return ROUTE_RX.sub(lambda m: m.group(1) + '/webapp/' + ROUTE_MAP[m.group(2)], text)


# Vá nhỏ lên file gốc của bot (bỏ qua nếu bản bot mới đã đổi đoạn mã)
JS_PATCHES = {
    'vocab6000/modules/mindmap.js': [(
        "const k = Math.min(1.1, Math.max(0.15, Math.min((rect.width - 40) / bb.width, (rect.height - 40) / bb.height)));\n    st.k = k;",
        "let k = Math.min(1.1, Math.max(0.15, Math.min((rect.width - 40) / bb.width, (rect.height - 40) / bb.height)));\n"
        "    if (rect.width < 700 && k < 0.8) { k = 0.8; const r0 = st.nodes && st.nodes.get('root'); st.k = k; st.tx = 12 - bb.x * k; st.ty = rect.height / 2 - (r0 ? r0.y : bb.y + bb.height / 2) * k; apply(); return; }\n"
        "    st.k = k;",
    )],
    # Lời báo của bot viết cho máy chủ ("báo quản trị viên") → trong app người học tự xử lý
    'vip_lesson_core.js': [(
        "no_model: 'Không còn model AI nào dùng được. Hãy báo quản trị viên kiểm tra GEMINI_TEXT_MODELS.',",
        "no_model: 'Chưa gọi được model AI nào. Kiểm tra API key (Cá nhân → Quản lý API key) hoặc đợi vài phút rồi thử lại.',",
    )],
}


# Trang WebApp của bot được phủ thêm màu của app (bot/webapp/app-theme-{live,light}.css). 07/12/2026 (đợt 17): ba trang Live
# (vip, voice, translator) không còn ép nền tối – app-theme-live.css theo chế độ Sáng/Tối của app (thay app-theme-dark.css).
THEMED = {'vip.html': 'live', 'voice.html': 'live', 'translator.html': 'live', 'taobai.html': 'light', 'hoc_homnay.html': 'light', 'api-key.html': 'light'}


# Trang quản lý key: thêm lối tắt tới hướng dẫn lấy key trong app, ẩn nút "Quay lại VIP" (app đã có nút ✕)
# (06/12/2026) Trang api-key.html tự có hướng dẫn 3 bước nên không còn chèn khối KEY_PAGE_HELP.


# Giọng đọc trong vip.html: trang dùng bộ chọn model của app (AppWebView.models.pick('tts')), đã lọc model cũ theo ngày.
# Danh sách dự phòng (khi chưa có registry) vẫn qua cổng ngày: model cũ chỉ dự phòng tới ngày tắt rồi bỏ hẳn.
# Ngày tắt sinh từ bot/models.json → legacy_until (một nguồn với Python).
def _models_json():
    import json
    for p in (SRC / 'models.json', APP / 'bot' / 'models.json'):
        try:
            if p.exists():
                return json.loads(p.read_text(encoding='utf-8'))
        except Exception:
            pass
    return {}


def app_tts_order_js():
    import json
    leg = (_models_json().get('legacy_until') or {}) or {'gemini-3.1-flash-tts-preview': '2026-12-18', 'gemini-2.5-flash-preview-tts': '2026-12-18'}
    return ("function appTtsOrder(list){const LEG=" + json.dumps(leg, separators=(',', ':')) + ";"
            "const today=new Date().toISOString().slice(0,10);const modern=shuffle(list.filter(m=>!LEG[m]));"
            "const legacy=list.filter(m=>LEG[m]&&today<LEG[m]);return modern.length?modern.concat(legacy):legacy}\n")


APP_TTS_ORDER_JS = app_tts_order_js()

HTML_PATCHES = {
    'vip.html': [
        ("async function tts(text,lang='en-US',", APP_TTS_ORDER_JS + "async function tts(text,lang='en-US',"),
        ("return l||shuffle(TTS_MODELS)}", "return l||appTtsOrder(TTS_MODELS)}"),
    ],
}


def strict_patches():
    """CI=true hoặc STRICT_PATCHES=1: bản vá không áp được → dừng build (chạy tay chỉ cảnh báo)."""
    env = os.environ.get
    return env('STRICT_PATCHES', '').strip().lower() in ('1', 'true', 'yes', 'on') or env('CI', '').strip().lower() == 'true'


class PatchError(RuntimeError):
    pass


PATCH_MISSES = []


def apply_patches(text, patches, rel_name):
    """Áp các cặp (cũ, mới) lên text. Đoạn cũ không còn trong file gốc → WARN, hoặc lỗi khi strict_patches()."""
    for old, new in patches:
        if old in text:
            text = text.replace(old, new, 1)
        else:
            PATCH_MISSES.append(rel_name)
            if strict_patches():
                raise PatchError(f'không vá được {rel_name} (STRICT_PATCHES/CI): đoạn mã gốc đã thay đổi: {old[:80]!r}')
            log('WARN: không vá được', rel_name)
    return text


def add_theme(text, rel):
    text = apply_patches(text, HTML_PATCHES.get(rel.as_posix(), []), rel.as_posix())
    kind = THEMED.get(rel.as_posix())
    up = '../' * (len(rel.parts) - 1)
    link = ''
    if kind:
        # tokens.css (biến màu/chữ dùng chung của app, ở gốc www/) rồi lớp phủ giao diện của từng nhóm trang
        link = (f'<link rel="stylesheet" href="{"../" * len(rel.parts)}tokens.css">'
                f'<link rel="stylesheet" href="{up}app-theme-{kind}.css">')
    # 07/12/2026 (đợt 17): lớp giao diện chung cho MỌI trang (phông chữ, bỏ tiêu đề trùng, hộp thoại = bảng trượt của app)
    link += f'<link rel="stylesheet" href="{up}app-ui.css">'
    i = text.lower().rfind('</head>')
    return text[:i] + link + text[i:] if i >= 0 else text + link


def build_webapp():
    src = SRC / 'webapp'
    dst = WWW / 'webapp'
    n = 0
    for p in src.rglob('*'):
        rel = p.relative_to(src)
        if p.is_dir() or '__pycache__' in rel.parts:
            continue
        out = dst / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        if p.name == 'vip_gate.html':
            continue
        if p.suffix == '.html':
            out.write_text(add_theme(patch_page(p.read_text(encoding='utf-8'), len(rel.parts)), rel), encoding='utf-8')
            n += 1
        elif p.suffix == '.js':
            text = apply_patches(patch_js(p.read_text(encoding='utf-8')), JS_PATCHES.get(rel.as_posix(), []), rel.as_posix())
            out.write_text(text, encoding='utf-8')
        else:
            shutil.copy2(p, out)
    log('webapp pages patched:', n)


# Biến chứa bí mật của bot trên VPS: không bao giờ được đóng vào APK (ai cũng giải nén được APK từ CH Play).
# Người dùng app tự nhập Gemini key / Cloudflare token trong app.
SECRET_ENV = re.compile(r'^(GEMINI_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|GROQ_API_KEY|CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|WEBHOOK_SECRET|SECRET|.*_(TOKEN|SECRET|PASSWORD|API_KEY|CHECKSUM_KEY)(_\d+)?$)', re.I)


def scrub_env(text):
    out, gone = [], []
    for line in text.splitlines():
        m = re.match(r'^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$', line)
        if m and SECRET_ENV.match(m.group(1)) and m.group(2).strip().strip('"\''):
            gone.append(m.group(1))
            line = f'{m.group(1)}='
        out.append(line)
    return '\n'.join(out) + '\n', gone


def build_bot_zip():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        for top in ('system', 'commands'):
            for p in sorted((SRC / top).rglob('*')):
                rel = p.relative_to(SRC)
                if p.is_dir() or set(rel.parts) & PY_SKIP_DIRS or p.suffix in ('.pyc',):
                    continue
                z.write(p, 'bot/' + rel.as_posix())
        # Dữ liệu 6000 từ (~7 MB) KHÔNG đóng vào bot.zip nữa (GĐ4): đã có sẵn ở www/webapp/vocab6000/data/,
        # app_runtime đọc lười qua HTTP (XHR đồng bộ trong worker) khi cần → boot nhẹ hơn, APK không chứa 2 bản.
        # Cấu hình model Gemini (một nguồn cho Python + JS): bot/models.json
        if (SRC / 'models.json').exists():
            z.write(SRC / 'models.json', 'bot/models.json')
        # bot/env.example (no leading dot) is accepted too: GitHub's web uploader refuses hidden files.
        env_src = next((SRC / n for n in ('.env.example', 'env.example', 'env.example.txt') if (SRC / n).exists()), None)
        env = env_src.read_text(encoding='utf-8') if env_src else ''
        if not env:
            log('CẢNH BÁO: thiếu bot/env.example → dùng cấu hình mặc định trong code')
        env, scrubbed = scrub_env(env)
        if scrubbed:
            log('ĐÃ XÓA giá trị bí mật khỏi bot/.env trong APK (app phát hành công khai):', ', '.join(scrubbed))
        z.writestr('bot/.env', env)
        # Phiên bản app cho app_runtime.APP_VERSION (cùng nguồn APP_VERSION_NAME với Gradle; mã build gửi kèm lúc boot)
        import json
        z.writestr('shims/app_build.json', json.dumps({'version': os.environ.get('APP_VERSION_NAME', '').strip() or '1.0.0',
                                                       'version_code': os.environ.get('APP_VERSION_CODE', '').strip() or '1'}))
        for p in sorted((APP / 'pyshims').rglob('*')):
            rel = p.relative_to(APP / 'pyshims')
            if p.is_file() and '__pycache__' not in rel.parts:
                z.write(p, 'shims/' + rel.as_posix())
    data = buf.getvalue()
    (WWW / 'bot.zip').write_bytes(data)
    log(f'bot.zip {len(data) / 1e6:.1f} MB')
    return hashlib.sha1(data).hexdigest()[:10]


def write_ads_config():
    """AdMob ad units come from the environment (GitHub secrets/vars). Without real units the app uses
    Google's official test units, which never generate invalid traffic."""
    import json
    env = os.environ.get
    units = {'banner': env('ADMOB_BANNER_ID', '').strip(), 'interstitial': env('ADMOB_INTERSTITIAL_ID', '').strip(),
             'rewarded': env('ADMOB_REWARDED_ID', '').strip(), 'appOpen': env('ADMOB_APP_OPEN_ID', '').strip(),
             'native': env('ADMOB_NATIVE_ID', '').strip()}
    # ADMOB_COLLAPSIBLE_ID: plugin chưa hỗ trợ banner thu gọn → dùng banner thích ứng thường với mã banner.
    if not units['banner'] and env('ADMOB_COLLAPSIBLE_ID', '').strip():
        units['banner'] = env('ADMOB_COLLAPSIBLE_ID', '').strip()
    real = bool(env('ADMOB_APP_ID', '').strip()) and any(units.values())
    cfg = {'enabled': env('ADS_ENABLED', 'true').strip().lower() not in ('0', 'false', 'off', 'no'), 'testing': not real}
    if real:
        cfg.update(units)
        bad = [k for k, v in units.items() if v and not re.match(r'^ca-app-pub-\d{16}/\d{10}$', v)]
        if bad:
            log('CẢNH BÁO: mã quảng cáo sai định dạng (cần ca-app-pub-<16 số>/<10 số>):', ', '.join(bad))
    for flag, key in (('ADS_APP_OPEN', 'appOpen'), ('ADS_NATIVE', 'nativeHome')):
        if env(flag, '').strip().lower() in ('0', 'false', 'off', 'no'):
            cfg[key] = '' if key == 'appOpen' else False
    for key, name, cast in (('interstitialMinGapSec', 'ADS_INTERSTITIAL_GAP_SEC', int), ('maxInterstitialsPerDay', 'ADS_MAX_PER_DAY', int),
                            ('rewardAdFreeHours', 'ADS_REWARD_HOURS', float), ('maxAdContentRating', 'ADS_MAX_RATING', str)):
        if env(name):
            cfg[key] = cast(env(name))
    devices = [d.strip() for d in env('ADMOB_TEST_DEVICES', '').split(',') if d.strip()]
    if devices:
        cfg['testDevices'] = devices
    (WWW / 'ads.config.json').write_text(json.dumps(cfg, ensure_ascii=False, indent=1), encoding='utf-8')
    log('ads:', 'REAL ad units' if real else 'Google TEST ad units', '| enabled' if cfg['enabled'] else '| disabled',
        '| formats:', ', '.join(k for k in ('banner', 'interstitial', 'rewarded', 'appOpen', 'native') if (cfg.get(k) if real else True)))


def write_app_config(build):
    """Cấu hình phát hành CH Play: nơi nhận báo cáo nội dung AI (Google Form, không có khóa bí mật) + email liên hệ."""
    import json
    env = lambda k: os.environ.get(k, '').strip()
    cfg = {'reportEmail': env('CONTACT_EMAIL')}
    form_id, entry = env('REPORT_FORM_ID'), env('REPORT_FORM_ENTRY')
    if form_id and entry:
        cfg['reportForm'] = {'id': form_id, 'entry': entry if entry.startswith('entry.') else 'entry.' + entry}
    # Gói PRO (src/premium.js): khóa SDK công khai của RevenueCat cho Android (goog_…, không phải khóa bí mật),
    # entitlement, số lượt miễn phí và độ dài chu kỳ. Thiếu REVENUECAT_ANDROID_KEY → trang PRO báo "sắp mở thanh toán".
    def _int(k, d):
        try:
            return max(0, int(env(k) or d))
        except ValueError:
            return d
    # Chống lách lượt miễn phí (06/12/2026): PRO_QUOTA_URL = địa chỉ Worker đếm lượt (tools/pro-quota-worker),
    # PRO_QUOTA_KEY = khóa app gửi kèm (giống APP_KEY của Worker; nằm trong APK nên chỉ lọc yêu cầu rác, không phải bí mật),
    # PRO_FREE_TEACHER_MIN = số phút tối đa của MỘT buổi miễn phí với giáo viên (cô Lily/thầy Leo: trò chuyện theo chủ đề, ngữ pháp, 1–1), mặc định 4;
    # PRO_FREE_SESSION_MIN = số phút tối đa của MỘT buổi Hội thoại Live miễn phí, mặc định 4 như giáo viên (cả hai: 0 = không giới hạn). Gói PRO: không giới hạn thời gian.
    # Đợt 22 (07/12/2026): hạn mức tính theo THÁNG – PRO_CYCLE_DAYS mặc định 30; PRO_FREE_LIMIT = lượt/tháng của giáo viên và của Hội thoại Live (10);
    # PRO_FREE_INTERP = lượt/tháng của Phiên dịch Live (2); PRO_FREE_INTERP_MIN = phút tối đa mỗi buổi phiên dịch miễn phí (mặc định 0 = không giới hạn thời gian);
    # PRO_LOCK_EXAM = Luyện thi IELTS & SAT chỉ dành cho PRO, không dùng thử (mặc định 1; đặt 0 để mở lại cho mọi người, ví dụ khi chưa nối Google Play).
    cfg['pro'] = {'rcKey': env('REVENUECAT_ANDROID_KEY'), 'entitlement': env('PRO_ENTITLEMENT') or 'pro',
                  'freeLimit': _int('PRO_FREE_LIMIT', 10), 'freeInterp': _int('PRO_FREE_INTERP', 2), 'cycleDays': _int('PRO_CYCLE_DAYS', 30) or 30,
                  'freeSessionMin': _int('PRO_FREE_SESSION_MIN', 4), 'freeTeacherMin': _int('PRO_FREE_TEACHER_MIN', 4), 'freeInterpMin': _int('PRO_FREE_INTERP_MIN', 0),
                  'lockExam': env('PRO_LOCK_EXAM').strip().lower() not in ('0', 'false', 'no', 'off'),
                  'quotaUrl': env('PRO_QUOTA_URL').rstrip('/'), 'quotaKey': env('PRO_QUOTA_KEY')}
    (WWW / 'app.config.json').write_text(json.dumps(cfg, ensure_ascii=False), encoding='utf-8')
    (WWW / 'privacy.html').write_text(render_privacy(env('DEVELOPER_NAME'), env('CONTACT_EMAIL'), cfg['pro']), encoding='utf-8')
    log('gói PRO:', 'thanh toán Google Play qua RevenueCat' if cfg['pro']['rcKey'] else 'CHƯA có REVENUECAT_ANDROID_KEY → chỉ chạy lượt miễn phí',
        f"| mỗi {cfg['pro']['cycleDays']} ngày: {cfg['pro']['freeLimit']} lượt giáo viên + {cfg['pro']['freeLimit']} lượt Hội thoại Live + {cfg['pro']['freeInterp']} lượt Phiên dịch Live, buổi miễn phí tối đa {cfg['pro']['freeTeacherMin'] or '∞'} phút với giáo viên / {cfg['pro']['freeSessionMin'] or '∞'} phút Hội thoại Live",
        '| Luyện thi IELTS/SAT: ' + ('CHỈ PRO (không dùng thử)' if cfg['pro']['lockExam'] else 'mở cho mọi người (PRO_LOCK_EXAM=0)'))
    log('đếm lượt PRO:', ('máy chủ ' + cfg['pro']['quotaUrl']) if cfg['pro']['quotaUrl'] else 'CHỈ trên máy (gỡ/cài lại app sẽ có lượt mới – nên đặt PRO_QUOTA_URL)')
    return cfg
    log('báo cáo AI:', 'gửi vào Google Form' if 'reportForm' in cfg else ('lưu trên máy + email' if cfg['reportEmail'] else 'CHỈ lưu trên máy (nên đặt REPORT_FORM_ID/REPORT_FORM_ENTRY)'))
    if not env('CONTACT_EMAIL'):
        log('CẢNH BÁO: chưa đặt CONTACT_EMAIL → chính sách quyền riêng tư trong app thiếu email liên hệ (CH Play yêu cầu).')


def csp_allow_quota(html, url):
    """Máy chủ đếm lượt ở tên miền riêng (không phải *.workers.dev) → thêm vào connect-src của index.html."""
    m = re.match(r'(https://[^/]+)', url or '')
    if not m or m.group(1).endswith('.workers.dev') or m.group(1) in html:
        return html
    return html.replace('connect-src \'self\'', f"connect-src 'self' {m.group(1)}", 1)


def render_privacy(developer='', email='', pro=None):
    t = (APP / 'src' / 'privacy.html').read_text(encoding='utf-8')
    pro = pro or {}
    # Gói PRO (06/12/2026): chỉ ghi các dòng tương ứng khi build thật sự bật thanh toán / máy chủ đếm lượt.
    rows, en = [], []
    if pro.get('rcKey'):
        rows.append('<tr><td>Google Play Billing &amp; RevenueCat (khi mua gói PRO)<br><a href="https://www.revenuecat.com/privacy">Quyền riêng tư RevenueCat</a></td>'
                    '<td>Mã giao dịch Google Play, gói đã mua, thời hạn, một mã người dùng ẩn danh do RevenueCat tạo. Không gửi tên, email hay dữ liệu học tập.</td>'
                    '<td>Xác nhận, gia hạn và khôi phục gói PRO. Thanh toán do Google Play xử lý.</td></tr>')
        en.append('Purchases are processed by Google Play; RevenueCat receives the purchase token, product, expiry and an anonymous user ID to verify and restore PRO.')
    if pro.get('quotaUrl'):
        rows.append('<tr><td>Máy chủ đếm lượt miễn phí của nhà phát triển (Cloudflare)</td>'
                    '<td>Mã máy đã mã hóa một chiều (SHA-256 của Android ID, không gửi mã gốc), tính năng dùng (giáo viên/Hội thoại Live/Phiên dịch Live), mã buổi Live và thời điểm. Không gửi tên, email, API key hay nội dung hội thoại.</td>'
                    '<td>Đếm lượt miễn phí và chống gian lận. Bộ đếm giữ tới hết chu kỳ; mã buổi xóa sau 30 ngày.</td></tr>')
        en.append('To count free sessions and prevent abuse, a one-way hashed device ID (SHA-256 of the Android ID), the feature used, the Live session ID and a timestamp are sent to the developer\'s Cloudflare server; session IDs are deleted after 30 days.')
    servers = ' The only developer-operated server is used to count free sessions.' if pro.get('quotaUrl') else ' There are no developer-operated servers.'
    t = t.replace('__PRO_ROWS__', ''.join(rows)).replace('__EN_SERVERS__', servers + (' ' + ' '.join(en) if en else ''))
    return (t.replace('__DEVELOPER__', developer or '[TÊN NHÀ PHÁT TRIỂN]').replace('__CONTACT_EMAIL__', email or '[EMAIL LIÊN HỆ]')
             .replace('__UPDATED__', time.strftime('%d/%m/%Y')))


def main():
    if not (SRC / 'system' / 'learner.py').exists():
        sys.exit(f'BOT_SRC không đúng: {SRC} (thiếu system/learner.py)')
    if WWW.exists():
        shutil.rmtree(WWW)
    WWW.mkdir(parents=True)
    (WWW / 'vendor' / 'pyodide').mkdir(parents=True)
    for f in PYODIDE_FILES:
        shutil.copy2(PYO / f, WWW / 'vendor' / 'pyodide' / f)
    build_webapp()
    h = build_bot_zip()
    build = time.strftime('%Y%m%d.%H%M') + '-' + h
    write_ads_config()
    app_cfg = write_app_config(build)
    for f in ('index.html', 'tokens.css', 'app.css', 'app.js', 'pretty.js', 'guide.js', 'ads.js', 'worker.js', 'inpage.js', 'backup_pack.js', 'premium.js', 'theme.js'):
        t = (APP / 'src' / f).read_text(encoding='utf-8').replace('__BUILD__', build)
        if f == 'index.html':
            t = csp_allow_quota(t, (app_cfg.get('pro') or {}).get('quotaUrl', ''))
        (WWW / f).write_text(t, encoding='utf-8')
    admob_js = APP / 'node_modules' / '@capacitor-community' / 'admob' / 'dist' / 'plugin.js'
    if admob_js.exists():  # NativeAdFeed (quảng cáo gốc) chỉ có trong gói JS của plugin
        shutil.copy2(admob_js, WWW / 'vendor' / 'admob-plugin.js')
    else:
        log('CẢNH BÁO: thiếu node_modules/@capacitor-community/admob → không có quảng cáo gốc (chạy npm ci trước)')
    if (SRC / 'models.json').exists():
        shutil.copy2(SRC / 'models.json', WWW / 'models.json')
    for extra in (APP / 'src' / 'assets').glob('*') if (APP / 'src' / 'assets').exists() else []:
        shutil.copy2(extra, WWW / extra.name)
    size = sum(p.stat().st_size for p in WWW.rglob('*') if p.is_file())
    log(f'www ready: build {build}, {size / 1e6:.1f} MB')


if __name__ == '__main__':
    try:
        main()
    except PatchError as e:
        sys.exit('[build] LỖI: ' + str(e))
