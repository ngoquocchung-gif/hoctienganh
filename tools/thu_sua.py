import json
p = 'android/app/src/main/java/vn/englishcoach/aitutor/AdsSwitchPlugin.java'
s = open(p, encoding='utf-8').read()
i = s.index('        ret.put("enabled"'); j = s.index('        return ret;', i)
cfg = json.dumps({'sdkKey': '05TMDQ5tZabpXQ45_UTbmEGNUtVAzSTzT6KmWQc5_CuWdzccS4DCITZoL3yIWUG3bbq60QC_d4WF28tUC4gVTF', 'banner': 'a1b2c3d4e5f60718', 'interstitial': 'b1b2c3d4e5f60718', 'rewarded': 'c1b2c3d4e5f60718', 'appOpen': 'd1b2c3d4e5f60718', 'native': 'e1b2c3d4e5f60718'})
s = s[:i] + f'        ret.put("enabled", true);\n        ret.put("debug", true);\n        ret.put("admob", false);\n        ret.put("applovin", true);\n        ret.put("applovinConfig", {json.dumps(cfg)});\n' + s[j:]
open(p, 'w', encoding='utf-8').write(s)

p = 'android/app/src/main/java/vn/englishcoach/aitutor/MaxNativeSlot.java'
s = open(p, encoding='utf-8').read()
s = s.replace('            if (!destroyed && current == null) events.send("nativeAdFailedToLoad");', """            Log.w("MaxAds", "waterfall " + error.getWaterfall());
            ((TextView) view.findViewById(R.id.max_title)).setText("Quang cao mau cua Engmio dai hon mot dong");
            ((TextView) view.findViewById(R.id.max_body)).setText("Day la noi dung quang cao mau, dai hai dong de xem chu co bi cat hay khong.");
            ((TextView) view.findViewById(R.id.max_advertiser)).setText("Nha quang cao");
            ((Button) view.findViewById(R.id.max_cta)).setText("Cai dat");
            view.findViewById(R.id.max_media).setBackgroundColor(Color.GRAY);
            view.findViewById(R.id.max_icon).setBackgroundColor(Color.RED);
            view.findViewById(R.id.max_options).setBackgroundColor(Color.BLUE);
            fake = true;
            card.removeAllViews();
            card.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            refresh();
            events.send("nativeAdLoaded");""")
s = s.replace('current != null ? View.VISIBLE', '(fake || current != null) ? View.VISIBLE').replace('    private boolean destroyed;', '    private boolean destroyed;\n    private boolean fake;')
open(p, 'w', encoding='utf-8').write(s)
