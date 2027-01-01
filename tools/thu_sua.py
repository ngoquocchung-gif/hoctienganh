import json
p = 'android/app/src/main/java/vn/englishcoach/aitutor/AdsSwitchPlugin.java'
s = open(p, encoding='utf-8').read()
i = s.index('        ret.put("enabled"'); j = s.index('        return ret;', i)
cfg = json.dumps({'sdkKey': '05TMDQ5tZabpXQ45_UTbmEGNUtVAzSTzT6KmWQc5_CuWdzccS4DCITZoL3yIWUG3bbq60QC_d4WF28tUC4gVTF', 'banner': 'a1b2c3d4e5f60718', 'interstitial': 'b1b2c3d4e5f60718', 'rewarded': 'c1b2c3d4e5f60718', 'appOpen': 'd1b2c3d4e5f60718', 'native': 'e1b2c3d4e5f60718'})
s = s[:i] + f'        ret.put("enabled", true);\n        ret.put("debug", true);\n        ret.put("admob", false);\n        ret.put("applovin", true);\n        ret.put("applovinConfig", {json.dumps(cfg)});\n' + s[j:]
open(p, 'w', encoding='utf-8').write(s)
