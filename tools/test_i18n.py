import json
import re
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
I18N = APP / 'bot' / 'i18n'
sys.path.insert(0, str(APP / 'bot'))

from system import i18n

passed = failed = 0


def check(ok, msg, extra=''):
    global passed, failed
    if ok:
        passed += 1
    else:
        failed += 1
    print(('  ✓ ' if ok else '  ✗ ') + msg + (f'  → {extra}' if not ok and extra != '' else ''))


def load(code, ns):
    p = I18N / code / f'{ns}.json'
    return json.loads(p.read_text(encoding='utf-8')) if p.exists() else None


PH = re.compile(r'\{[a-zA-Z_]\w*\}')
TAG = re.compile(r'</?([a-zA-Z]+)[^>]*>')


def shape(v):
    s = json.dumps(v, ensure_ascii=False) if isinstance(v, dict) else str(v)
    return sorted(set(PH.findall(s))), sorted(TAG.findall(s)), s.count('[['), s.count('**')


reg = json.loads((I18N / 'registry.json').read_text(encoding='utf-8'))
locs = reg['locales']
codes = [l['code'] for l in locs]
full = [l['code'] for l in locs if l['status'] == 'full']
partial = [l['code'] for l in locs if l['status'] != 'full']

print('Registry')
check(len(codes) == len(set(codes)) == 40, f'40 ngôn ngữ, không trùng mã ({len(codes)})')
check(reg.get('default') == 'en' and reg.get('target') == 'en', 'mặc định English, ngôn ngữ đích English')
check({c for c in codes if i18n.info(c)['dir'] == 'rtl'} == {'ar', 'he', 'fa', 'ur'}, 'RTL đúng 4 ngôn ngữ: ar, he, fa, ur')
check(set(full) == {'vi', 'en', 'es', 'pt-BR', 'fr', 'de', 'it', 'ja', 'ko', 'zh-Hans', 'zh-Hant', 'id', 'th', 'tr', 'ru', 'ar', 'hi'}, f'17 ngôn ngữ nhóm 1 đánh dấu full ({len(full)})')
check(all(l['status'] == 'partial' for l in locs if l['code'] in partial) and len(partial) == 23, f'23 ngôn ngữ còn lại đánh dấu partial ({len(partial)})')
check(all(all(f in codes for f in l.get('fallback') or []) for l in locs), 'mọi mã fallback đều có trong registry')
dirs = {p.name for p in I18N.iterdir() if p.is_dir() and p.name != 'l1'}
check(dirs <= set(codes), 'mọi thư mục catalog đều có trong registry (trừ l1/ – hồ sơ tiếng mẹ đẻ)', sorted(dirs - set(codes)))

print('Catalog nhóm 1 (đủ khóa, giữ placeholder / thẻ HTML / nút [[...]] / **)')
for ns in ('app', 'bot'):
    vi = load('vi', ns)
    en = load('en', ns)
    for code in full:
        cat = load(code, ns)
        if cat is None:
            check(False, f'{code}/{ns}.json tồn tại')
            continue
        missing = sorted(set(vi) - set(cat))
        extra = sorted(set(cat) - set(vi))
        bad = [k for k in vi if k in cat and shape(cat[k]) != shape(vi[k])]
        empty = [k for k, v in cat.items() if not str(v).strip()]
        leak = [k for k, v in cat.items() if code != 'vi' and v == vi.get(k) and vi.get(k) != en.get(k) and re.search(r'[^\W\d_]{3}', str(v))]
        check(not missing and not extra and not bad and not empty and not leak,
              f'{code}/{ns}: {len(cat)} khóa', f'thiếu {missing[:3]} thừa {extra[:3]} lệch {bad[:3]} rỗng {empty[:3]} giống tiếng Việt {leak[:3]}')

print('Catalog nhóm 2 (bộ lõi, còn lại fallback)')
vi_app = load('vi', 'app')
for code in partial:
    cat = load(code, 'app') or {}
    bad = [k for k, v in cat.items() if k not in vi_app or shape(v) != shape(vi_app[k])]
    check(len(cat) >= 50 and not bad, f'{code}: {len(cat)} chuỗi lõi, đều có trong catalog gốc và giữ placeholder', bad[:3])
    check(i18n.chain(code)[-1] == 'en', f'{code}: fallback kết thúc ở English', i18n.chain(code))

print('Python: nhận diện mã ngôn ngữ')
for tag, want in [('vi-VN', 'vi'), ('fr-FR', 'fr'), ('ja-JP', 'ja'), ('ko-KR', 'ko'), ('de-DE', 'de'), ('es-ES', 'es'), ('pt-BR', 'pt-BR'), ('pt', 'pt-BR'),
                  ('pt-PT', 'pt-PT'), ('zh-TW', 'zh-Hant'), ('zh_HK', 'zh-Hant'), ('zh-CN', 'zh-Hans'), ('zh', 'zh-Hans'), ('iw', 'he'), ('nb', 'no'), ('en-AU', 'en'), ('xx-YY', None), ('', None)]:
    check(i18n.match(tag) == want, f'{tag!r} → {want}', i18n.match(tag))
check(i18n.chain('pt-PT') == ['pt-PT', 'pt-BR', 'en'], 'chuỗi fallback pt-PT → pt-BR → en', i18n.chain('pt-PT'))

print('Python: tr(), giao diện tách khỏi ngôn ngữ giải thích')
state = dict(i18n.STATE)
key = 'bot.menu.speaking_menu.bai_noi_moi'
i18n.set_locale('fr')
check(i18n.ui() == 'fr' and i18n.support() == 'fr', 'set_locale(fr) → giao diện và giải thích đều French')
check(i18n.tr(key) == load('fr', 'bot')[key], 'tr() trả chuỗi tiếng Pháp')
i18n.set_locale('ja', 'en')
check(i18n.ui() == 'ja' and i18n.support() == 'en', 'giao diện Japanese + giải thích English lưu riêng')
check(i18n.tr(key) == load('ja', 'bot')[key], 'tr() theo ngôn ngữ giao diện (Japanese)')
check(i18n.tr(key, 'de') == load('de', 'bot')[key], 'tr(key, "de") ép ngôn ngữ cụ thể')
i18n.set_locale('nl')
check(i18n.tr(key) == load('en', 'bot')[key], 'ngôn ngữ dịch một phần → câu bot về English, không về tiếng Việt')
check(i18n.tr('bot.khong_co.khoa_nay') == 'bot.khong_co.khoa_nay', 'khóa không có → trả lại khóa (không None, không lỗi)')
i18n.set_locale('xx')
check(i18n.ui() == 'nl', 'mã lạ bị bỏ qua, giữ ngôn ngữ hiện tại')

print('Python: giá trị cũ trong CSDL (tiếng Việt) hiển thị theo ngôn ngữ mới')
i18n.set_locale('fr')
fr_goal = load('fr', 'bot')['bot.enum.goal.conversation']
check(i18n.enum_label('goal', 'Giao tiếp') == fr_goal, 'goal "Giao tiếp" (lưu cũ) → nhãn tiếng Pháp', i18n.enum_label('goal', 'Giao tiếp'))
check(i18n.stored_enum('goal', 'conversation') == 'Giao tiếp', 'lưu lại vẫn ghi giá trị cũ (không đổi dữ liệu)')
check(i18n.enum_label('goal', 'Mục tiêu tự đặt') == 'Mục tiêu tự đặt', 'giá trị người dùng tự gõ giữ nguyên')
i18n.set_locale('es')
check(i18n.enum_label('goal', 'Giao tiếp tiếng Anh') == load('es', 'bot')['bot.enum.goal.conversation'], 'goal mặc định của CSDL "Giao tiếp tiếng Anh" → nhãn tiếng Tây Ban Nha', i18n.enum_label('goal', 'Giao tiếp tiếng Anh'))
check(all(i18n.enum_key(k, v) for k in ('goal', 'correction') for v in i18n.LEGACY_ENUMS[k]), 'mọi giá trị cũ của goal/correction đều có mã trung lập')
miss = [(c, f'bot.enum.{k}.{v}') for c in full for k in ('goal', 'correction') for v in set(i18n.LEGACY_ENUMS[k].values()) if f'bot.enum.{k}.{v}' not in load(c, 'bot')]
check(not miss, 'nhãn goal/correction có đủ ở 17 ngôn ngữ', miss[:3])

print('Python: LazyText và pack/unpack (kế hoạch đã lưu đổi theo ngôn ngữ)')
lz = i18n.ltr(key)
i18n.set_locale('es')
es = str(lz)
i18n.set_locale('ko')
check(es == load('es', 'bot')[key] and str(lz) == load('ko', 'bot')[key], 'cùng một LazyText đổi theo set_locale')
p = i18n.packed(title=i18n.ltr('bot.learning_hub.plan_summary.tong_khoang_phut_cho_muc_tieu', used=15, budget=20))
i18n.set_locale('de')
de = i18n.unpack(p['title'])
check('15' in de and '20' in de and de == i18n.tr('bot.learning_hub.plan_summary.tong_khoang_phut_cho_muc_tieu', used=15, budget=20), 'pack → unpack dựng lại câu theo ngôn ngữ mới, giữ biến', de)
check(i18n.unpack('rác', 'mặc định') == 'mặc định', 'dữ liệu pack hỏng → giá trị mặc định')

print('Số nhiều (CLDR)')
check([i18n.plural_category(n, 'ru') for n in (1, 3, 5, 11, 21)] == ['one', 'few', 'many', 'many', 'one'], 'ru: 1 one, 3 few, 5 many, 11 many, 21 one')
check([i18n.plural_category(n, 'ar') for n in (0, 1, 2, 5, 11, 100)] == ['zero', 'one', 'two', 'few', 'many', 'other'], 'ar: zero/one/two/few/many/other')
check(i18n.plural_category(5, 'ja') == 'other' and i18n.plural_category(1, 'en') == 'one' and i18n.plural_category(0, 'fr') == 'one', 'ja other, en 1 one, fr 0 one')

i18n.STATE.clear()
i18n.STATE.update(state)

prefixes = tuple(re.findall(r"'([^']+)'", re.search(r'^PY_APP_PREFIXES = \((.*)\)$', (APP / 'tools' / 'build.py').read_text(encoding='utf-8'), re.M).group(1)))
used = set()
for f in (APP / 'bot').rglob('*.py'):
    src = f.read_text(encoding='utf-8')
    used |= set(re.findall(r"tr\('([^']+)', _ns='app'", src))
    if "_ns='app', **v" in src:
        used |= set(re.findall(r"\b_t\('([^']+)'", src))
outside = sorted(k for k in used if not k.startswith(prefixes))
missing = sorted(k for k in used if not k.endswith(('_', '.')) and k not in load('vi', 'app'))
check(used and not outside and not missing, 'khóa app mà Python dùng đều được build.py đóng vào bot.zip', outside + missing)
print('data-i18n / data-i18n-attr gán chữ thuần: bản dịch không chứa &amp; hay thẻ HTML')
plain = set()
for f in [*(APP / 'src').glob('*.html'), *(APP / 'bot' / 'webapp').rglob('*.html'), *(APP / 'src').glob('*.js'), *(APP / 'bot' / 'webapp').rglob('*.js')]:
    src = f.read_text(encoding='utf-8')
    plain |= set(re.findall(r'data-i18n="([\w.\-]+)"', src))
    plain |= {pair.split(':', 1)[1].strip() for attr in re.findall(r'data-i18n-attr="([^"$]+)"', src) for pair in attr.split(';') if ':' in pair}
markup = re.compile(r'&(?:\w+|#\d+);|</?[a-z]+[^>]*>')
broken = sorted(f'{code}:{k}' for code in full for k, v in load(code, 'app').items() if k in plain and isinstance(v, str) and markup.search(v))
check(plain and not broken, f'{len(plain)} khóa hiển thị chữ thuần ở {len(full)} ngôn ngữ', broken[:5])
double = [f.name for f in [*(APP / 'src').glob('*.html'), *(APP / 'bot' / 'webapp').rglob('*.html')] if re.search(r'&amp;(?:amp|lt|gt|quot);', f.read_text(encoding='utf-8'))]
check(not double, 'không có thực thể HTML bị mã hóa hai lần trong trang', double)

print(f'\n{passed} passed, {failed} failed')
sys.exit(1 if failed else 0)
