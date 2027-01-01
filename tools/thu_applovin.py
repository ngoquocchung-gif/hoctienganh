import json, os, subprocess, time, urllib.request
import websocket
sh = lambda *a: subprocess.run(['adb', *a], capture_output=True, text=True).stdout
PKG = 'vn.englishcoach.aitutor'
os.makedirs('shots', exist_ok=True)
subprocess.run(['adb', 'install', '-r', 'android/app/build/outputs/apk/debug/app-debug.apk'], check=True)
sh('logcat', '-c'); sh('shell', 'am', 'start', '-n', PKG + '/.MainActivity'); time.sleep(60)
pid = sh('shell', 'pidof', PKG).strip(); print('pid', pid)
def shot(n):
    subprocess.run(f'adb exec-out screencap -p > /tmp/s.png && convert /tmp/s.png -resize 360x -quality 55 shots/{n}.jpg', shell=True)
shot('1-khoi-dong')
subprocess.run(['adb', 'forward', 'tcp:9222', f'localabstract:webview_devtools_remote_{pid}'])
page = [p for p in json.load(urllib.request.urlopen('http://127.0.0.1:9222/json')) if 'index' in p['url'] or 'localhost' in p['url']][0]
ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=90, suppress_origin=True); n = 0
def js(code):
    global n; n += 1
    ws.send(json.dumps({'id': n, 'method': 'Runtime.evaluate', 'params': {'expression': code, 'awaitPromise': True, 'returnByValue': True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get('id') == n: return m['result'].get('result', {}).get('value', m['result'])
print('cong tac', js("(async()=>JSON.stringify(await Capacitor.Plugins.AdsSwitch.getState()))()"))
print('chua khoi tao', js("Capacitor.Plugins.MaxAds.showBanner({adId:'x'}).then(()=>'SAI',e=>e.message)"))
print('thieu key', js("Capacitor.Plugins.MaxAds.initialize({}).then(()=>'SAI',e=>e.message)"))
print(js("window.__ev=[];for(const n of ['bannerAdSizeChanged','bannerAdFailedToLoad','bannerAdLoaded','interstitialAdLoaded','interstitialAdFailedToLoad','interstitialAdShowed','interstitialAdDismissed','onRewardedVideoAdLoaded','onRewardedVideoAdFailedToLoad','onRewardedVideoAdShowed','onRewardedVideoAdReward','onRewardedVideoAdDismissed','appOpenAdLoaded','appOpenAdFailedToLoad','nativeAdLoaded','nativeAdFailedToLoad'])Capacitor.Plugins.MaxAds.addListener(n,d=>__ev.push(n+JSON.stringify(d)));'nghe'"))
KEY = '05TMDQ5tZabpXQ45_UTbmEGNUtVAzSTzT6KmWQc5_CuWdzccS4DCITZoL3yIWUG3bbq60QC_d4WF28tUC4gVTF'
print('khoi tao', js(f"Promise.race([Capacitor.Plugins.MaxAds.initialize({{sdkKey:'{KEY}',testing:true}}).then(()=>'xong',e=>'loi '+e.message),new Promise(r=>setTimeout(()=>r('qua 60 giay'),60000))])"))
ids = {'showBanner': 'a1b2c3d4e5f60718', 'prepareInterstitial': 'b1b2c3d4e5f60718', 'prepareRewardVideoAd': 'c1b2c3d4e5f60718', 'loadAppOpen': 'd1b2c3d4e5f60718', 'loadNative': 'e1b2c3d4e5f60718'}
for m, i in ids.items():
    print(m, js(f"Promise.race([Capacitor.Plugins.MaxAds.{m}({{adId:'{i}'}}).then(()=>'duoc',e=>'loi '+e.message),new Promise(r=>setTimeout(()=>r('cho 25 giay'),25000))])"))
for m, a in (('placeNative', '{x:16,y:300,width:320,height:128,clipTop:60,clipBottom:600}'), ('showNative', '{visible:true}'), ('hideBanner', '{}'), ('resumeBanner', '{}'), ('removeBanner', '{}'), ('destroyNative', '{}'), ('showInterstitial', '{}'), ('showRewardVideoAd', '{}'), ('showAppOpen', '{}'), ('isAppOpenLoaded', '{}')):
    print(m, js(f"Capacitor.Plugins.MaxAds.{m}({a}).then((r)=>'duoc '+JSON.stringify(r||{{}}),e=>'loi '+e.message)"))
time.sleep(5)
print('su kien', js('JSON.stringify(__ev)'))
shot('2-sau-khi-thu')
print('con song', sh('shell', 'pidof', PKG).strip() == pid)
log = sh('logcat', '-d')
print('\n'.join([l for l in log.splitlines() if 'FATAL' in l or 'AndroidRuntime' in l][:30]))
print('\n'.join([l for l in log.splitlines() if 'AppLovinSdk' in l][:60]))
