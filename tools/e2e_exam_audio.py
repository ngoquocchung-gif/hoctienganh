#!/usr/bin/env python3
import base64
import json
import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
WEB = APP / 'bot' / 'webapp'
ORIGIN = 'https://app.test'
VI = json.loads((APP / 'bot' / 'i18n' / 'vi' / 'app.json').read_text(encoding='utf-8'))
I18N_STUB = ('<script>window.AppI18n={t:(k,v)=>String(' + json.dumps(VI, ensure_ascii=False).replace('</', '<\\/') +
             '[k]||k).replace(/\\{(\\w+)\\}/g,(m,n)=>v&&n in v?v[n]:m),apply(){},support:()=>"vi",ui:()=>"vi",'
             'info:(c)=>({english:"Vietnamese",native:"Tiếng Việt",voice:"vi-VN"}),onChange(){}};</script>')
PCM = base64.b64encode(b'\x00\x00' * 2400).decode()
BANNED = re.compile(r'giáo viên|teacher|Đọc rõ|Speak |Read this|TEXT TO SPEAK|Do not|moderate|pace|intonation|Speaker 1 is|0\.85x|0\.9x|\\frac|\$', re.I)
PASS, FAIL = [], []


def check(name, ok, info=''):
    (PASS if ok else FAIL).append(name)
    print(('✓ ' if ok else '✗ ') + name + ('' if ok else ' :: ' + str(info)[:400]))


def spoken(body):
    return [p.get('text', '') for c in body.get('contents', []) for p in c.get('parts', [])]


def run(model, reject_meta=False):
    seen = []

    def gemini(route):
        req = route.request
        m = re.search(r'/models/([^:]+):generateContent', req.url)
        body = json.loads(req.post_data or '{}')
        seen.append({'model': m.group(1) if m else '', 'body': body})
        has_meta = any('speech_metadata' in p for c in body.get('contents', []) for p in c.get('parts', []))
        if reject_meta and has_meta:
            return route.fulfill(status=400, content_type='application/json', body=json.dumps({'error': {'message': 'Unknown name "speech_metadata"'}}))
        route.fulfill(status=200, content_type='application/json', body=json.dumps(
            {'candidates': [{'content': {'parts': [{'inlineData': {'mimeType': 'audio/L16;codec=pcm;rate=24000', 'data': PCM}}]}}]}))

    def files(route):
        path = route.request.url.split(ORIGIN, 1)[1].split('?', 1)[0]
        if path == '/webapp/blank.html':
            return route.fulfill(status=200, content_type='text/html; charset=utf-8', body='<!doctype html><html><head><meta charset="utf-8">' + I18N_STUB + '</head><body><main id="exView"></main><div id="host"></div></body></html>')
        f = (APP / 'src' / path[1:]) if path == '/tokens.css' else (WEB / path[len('/webapp/'):])
        if not f.is_file():
            return route.fulfill(status=404, body='')
        ct = ('application/javascript' if f.suffix == '.js' else 'text/css' if f.suffix == '.css' else 'text/html') + '; charset=utf-8'
        route.fulfill(status=200, content_type=ct, body=f.read_bytes())

    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context()
        ctx.add_init_script("localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaTESTKEY000000000000000000000000']));window.AppWebView={models:{pick:()=>['" + model + "'],report(){}},usage:{count(){}}};")
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://generativelanguage.googleapis.com/**', gemini)
        page.route(ORIGIN + '/**', files)
        page.goto(ORIGIN + '/webapp/blank.html')
        for s in ('learning_events.js', 'exam_core.js', 'exam_ielts.js', 'exam_sat.js'):
            page.add_script_tag(url=ORIGIN + '/webapp/' + s)
        page.evaluate("""() => {
          const q = (n, ans, ex) => ({ n, type: 'mcq', question: 'Q' + n + '?', choices: ['north side', 'south gate', 'east wing', 'west hall'], answer: ans, explanation_vi: ex, evidence: 'south gate' });
          const sec = { parts: [{ part: 1, title: 'Passage', paragraphs: [{ key: 'A', text: 'Visitors enter by the south gate.' }], groups: [{ questions: [q(1, 'B', '**Đoạn A** nói rõ: cổng *phía nam*.'), q(2, 'C', 'Đáp án C vì cánh đông.')] }] }], flags: {} };
          const res = { kind: 'reading', band: 6, correct: 0, total: 2, items: [{ n: 1, right: false, given: 'A' }, { n: 2, right: false, given: 'D' }], byType: { mcq: { ok: 0, n: 2 } } };
          const v = EX.ielts.reviewSection({}, sec, res);
          const box = document.getElementById('host'); box.innerHTML = v.html; v.after(box);
        }""")
        page.click('#host [data-viaudio]')
        page.wait_for_selector('#host #rvAudio audio', timeout=10000)
        ielts = [x for x in seen]
        seen.clear()
        page.evaluate("""() => {
          const A = { title: 'Drill', modules: [{ no: 1, section: 'math', drill: true, answers: ['A'], flags: [], questions: [{ type: 'mcq', section: 'math', domain: 'algebra', skill: 'linear', difficulty: 'easy', question: 'Solve $x$', choices: ['1', '2', '3', '4'], answer: 'C', explanation_vi: 'Ta có $\\\\frac{3}{4}x = \\\\frac{9}{4}$ nên $x = 3$ và $x^{2} \\\\le 9$.' }] }] };
          const res = { total: 0, sections: {}, byDomain: {}, bySkill: {}, drill: { correct: 0, total: 1 } };
          const v = EX.sat.review(A, res);
          const box = document.getElementById('host'); box.innerHTML = v.html; v.after(box, { start() {} });
        }""")
        page.click('#host [data-viaudio]')
        page.wait_for_selector('#host #rvAudio audio', timeout=10000)
        sat = [x for x in seen]
        seen.clear()
        page.evaluate("() => EX.ttsDialogue('[S1]: Good morning, how can I help?\\n[S2]: I would like a library card.\\n[S1]: Sure, fill in this form.', [{ tag: 'S1', gender: 'male' }, { tag: 'S2', gender: 'female' }]).then(() => 1)")
        dia = [x for x in seen]
        seen.clear()
        vip = (WEB / 'vip.html').read_text(encoding='utf-8')
        fn = re.search(r"function ttsRich\(m\)\{.*?\n.*?\nasync function tts\(text.*?\n", vip, re.S).group(0)
        page.evaluate("(src) => { window.ttsOrder = () => ['" + model + "']; window.keyOrder = () => ['AIzaTESTKEY000000000000000000000000']; window.VOICES = ['Kore']; window.appUsage = () => {}; window.tg = null; window.keys = ['k']; window.uiError = (t) => new Error(t); window.Lx = (k) => k; window.pcmToWav = (b) => new Blob([b]); (0, eval)(src); }", fn)
        page.evaluate("() => tts('**Câu 1.** Đáp án B.', 'vi-VN', null, 'warm, friendly teacher; calm, clear, unhurried')")
        vipc = [x for x in seen]
        b.close()
    return ielts, sat, dia, vipc, errors


def verify(tag, model, reqs, rich, want_text=None):
    texts = [t for r in reqs for t in spoken(r['body'])]
    check(f'{tag} [{model}]: có gọi TTS', bool(reqs), reqs)
    check(f'{tag} [{model}]: lời đọc không chứa chỉ dẫn/ký hiệu', bool(texts) and not any(BANNED.search(t) for t in texts), texts)
    metas = [p.get('speech_metadata') for r in reqs for c in r['body']['contents'] for p in c['parts']]
    final = reqs[-1]['body'] if reqs else {}
    fmetas = [p.get('speech_metadata') for c in final.get('contents', []) for p in c.get('parts', [])]
    if rich:
        check(f'{tag} [{model}]: phong cách nằm trong speech_metadata', all(m and m.get('style') for m in fmetas), fmetas)
    else:
        check(f'{tag} [{model}]: model cũ không gửi phong cách', not any(fmetas), metas)
    if want_text:
        check(f'{tag} [{model}]: nội dung đúng', any(want_text in t for t in texts), texts)
    return texts


def main():
    for model, rich, reject in (('gemini-3.8-flash-lite-tts', True, False), ('gemini-2.5-flash-preview-tts', False, False), ('gemini-3.8-flash-tts', False, True)):
        tag = ' (model từ chối speech_metadata)' if reject else ''
        ielts, sat, dia, vipc, errors = run(model, reject)
        check(f'Không lỗi JS [{model}]{tag}', not errors, errors)
        t = verify('IELTS chữa bài' + tag, model, ielts, rich, 'Đáp án đúng là B')
        check(f'IELTS chữa bài [{model}]{tag}: bỏ ký hiệu markdown', not any('*' in x for x in t), t)
        t = verify('SAT chữa bài' + tag, model, sat, rich, '3/4x = 9/4')
        check(f'SAT chữa bài [{model}]{tag}: công thức đọc được (x², ≤)', any('x² ≤ 9' in x for x in t), t)
        verify('IELTS Listening' + tag, model, dia, rich, 'library card')
        verify('Giáo viên (vip.html)' + tag, model, vipc, rich, 'Câu 1. Đáp án B.')
        if reject:
            check(f'Model từ chối speech_metadata → thử lại không có phong cách [{model}]', any('speech_metadata' in json.dumps(r['body']) for r in ielts) and 'speech_metadata' not in json.dumps(ielts[-1]['body']), [r['body'] for r in ielts])
        if rich and not reject:
            parts = dia[0]['body']['contents'][0]['parts'] if dia else []
            check(f'IELTS Listening [{model}]: 2 giọng, mỗi lượt có speaker', bool(dia) and 'multiSpeakerVoiceConfig' in dia[0]['body']['generationConfig']['speechConfig'] and [p['speech_metadata']['speaker'] for p in parts] == ['S1', 'S2', 'S1'], parts)
        if not rich and not reject:
            check(f'IELTS Listening [{model}]: định dạng hội thoại chuẩn S1:/S2:', bool(dia) and spoken(dia[0]['body'])[0].startswith('TTS the following conversation between S1 and S2:\nS1: Good morning'), dia and spoken(dia[0]['body']))
    print(f'\n{len(PASS)} đạt, {len(FAIL)} lỗi')
    sys.exit(1 if FAIL else 0)


if __name__ == '__main__':
    main()
