import json, os, subprocess, time, urllib.request
import websocket
sh = lambda *a: subprocess.run(['adb', *a], capture_output=True, text=True).stdout
PKG = 'vn.englishcoach.aitutor'
os.makedirs('shots', exist_ok=True)
subprocess.run(['adb', 'install', '-r', 'android/app/build/outputs/apk/release/thu.apk'], check=True)
sh('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS')
def shot(n):
    subprocess.run(f'adb exec-out screencap -p > /tmp/s.png && convert /tmp/s.png -resize 400x -quality 60 shots/{n}.jpg', shell=True); print('anh', n, flush=True)
n = 0
def connect():
    global ws
    for _ in range(40):
        try:
            pid = sh('shell', 'pidof', PKG).strip()
            subprocess.run(['adb', 'forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}'], capture_output=True)
            page = [p for p in json.load(urllib.request.urlopen('http://127.0.0.1:9222/json', timeout=5)) if p['type'] == 'page' and 'localhost' in p['url'] and 'webapp' not in p['url']][0]
            ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=90, suppress_origin=True); return pid
        except Exception: time.sleep(2)
    raise SystemExit('khong ket noi duoc')
def js(code):
    global n; n += 1
    ws.send(json.dumps({'id': n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == n: return m.get('result', {}).get('result', {}).get('value', m.get('result'))
def start(): sh('shell', 'am', 'start', '-n', PKG + '/.MainActivity')
sh('logcat', '-c'); start(); time.sleep(15); connect()
js("localStorage.setItem('app_onboarded','true');localStorage.setItem('app_first_talk_v1','true');localStorage.setItem('app_lang',JSON.stringify({lang:'vi',v:2,seen:true}));localStorage.setItem('app_theme','\"light\"');1")
time.sleep(2); sh('shell', 'am', 'force-stop', PKG); start()
for i in range(6): time.sleep(4); shot(f'1-mo-app-{i}')
pid = connect()
ST = "JSON.stringify({p:Ads.provider,r:Ads.ready,can:Ads.canRequest,nat:Ads.nativeOwnsHome(),ban:Ads.bannerShown,i:Ads.interReady,full:Ads.fullscreen})"
for i in range(20):
    v = js(ST)
    if '"r":true' in v: break
    time.sleep(5)
print('san sang sau', i * 5, v); time.sleep(30); print(js(ST))
print('\n'.join([l[:900] for l in sh('logcat','-d').splitlines() if 'MaxAds' in l][-10:]))
print('native', js("JSON.stringify({nat:Ads.nativeOwnsHome(),slot:(e=>e&&!e.hidden&&JSON.stringify(e.getBoundingClientRect()))(document.querySelector('#nativeSlot'))})"))
js("document.querySelector('#nativeSlot').scrollIntoView({block:'center'});1"); time.sleep(3); shot('3-trang-chu-native')
js("document.querySelector('#nativeSlot').scrollIntoView({block:'end'});1"); time.sleep(2); shot('4-cuon')
js("document.querySelector('#vHome').scrollTop+=95;document.querySelector('#vHome').scrollTop-=60;1"); time.sleep(2); shot('5-cuon-nua')
js("AppNav.show('learn');1"); time.sleep(6); shot('6-hoc-tap-banner')
js("AppNav.show('home');1"); time.sleep(4); shot('7-ve-trang-chu')
js("AppTheme.set('dark');1"); time.sleep(4); shot('8-toi')
sh('shell', 'am', 'force-stop', PKG); start()
for i in range(8): time.sleep(3); shot(f'8b-mo-lai-{i}')
print(sh('shell', 'dumpsys', 'activity', 'activities').split('topResumedActivity')[1][:150])
sh('shell', 'am', 'force-stop', PKG); sh('shell', 'svc', 'wifi', 'enable'); start(); time.sleep(40)
if 'MainActivity' not in sh('shell', 'dumpsys', 'activity', 'activities').split('topResumedActivity')[1][:150]: sh('shell', 'input', 'keyevent', '4'); time.sleep(3)
pid = connect(); time.sleep(20); print(js(ST))
js("window.__r=null;Ads.showRewarded('teacher').then(r=>__r=r);1"); time.sleep(8); shot('9-video-thuong'); time.sleep(35); shot('10-video-het')
sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); import re
ui = sh('shell', 'cat', '/sdcard/u.xml'); print('man hinh', re.findall(r'class="([^"]+)"[^>]*?clickable="true"[^>]*?bounds="([^"]+)"', ui)[:15])
for i in range(3):
    if 'MainActivity' in sh('shell', 'dumpsys', 'activity', 'activities').split('topResumedActivity')[1][:90]: break
    b = [tuple(map(int, re.findall(r'\d+', x))) for x in re.findall(r'clickable="true"[^>]*?bounds="([^"]+)"', sh('shell', 'cat', '/sdcard/u.xml'))]
    b = [x for x in b if x[3] < 400 and x[2] - x[0] < 300]
    if b: sh('shell', 'input', 'tap', str((b[0][0] + b[0][2]) // 2), str((b[0][1] + b[0][3]) // 2))
    else: sh('shell', 'input', 'keyevent', '4')
    time.sleep(6); shot(f'10b-{i}'); sh('shell', 'uiautomator', 'dump', '/sdcard/u.xml')
print(sh('shell', 'dumpsys', 'activity', 'activities').split('topResumedActivity')[1][:150]); time.sleep(4); print('thuong', js('JSON.stringify(window.__r)')); shot('11-dong-video')
print(js(ST))
print('con song', sh('shell', 'pidof', PKG).strip() == pid)
log = sh('logcat', '-d')
print('\n'.join([l for l in log.splitlines() if 'FATAL' in l or 'AndroidRuntime' in l or '[ads]' in l][:40]))
print('\n'.join([l for l in log.splitlines() if 'AppLovinSdk' in l and (' E ' in l or ' W ' in l or 'loaded' in l.lower())][:50]))
