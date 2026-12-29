// Android 12+ cuts its own splash icon to a 192 dp circle, so it can never be as large as on iOS.
// The system splash is therefore blank (app.json: android.image) and ends at the app's first frame; from there the window
// background shows the full-size picture until React covers it. src/app/_layout.tsx then sets the plain background colour.
// shortcut: on Android 7 to 11 the androidx splash view still fades out over 0.4 s, remove it from the decor view if that ever matters.
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withMainActivity } = require('expo/config-plugins');

const WIDTH = 360; // dp, same as imageWidth in app.json (iOS)
const DRAWABLE = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
  <item android:width="${WIDTH}dp" android:height="${WIDTH}dp" android:gravity="center" android:drawable="@drawable/splash_full_image"/>
</layer-list>
`;
const CODE = `
    // withAndroidFullSplash: the full-size splash picture, instead of the system's small one
    window.setBackgroundDrawableResource(R.drawable.splash_full)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) splashScreen.setOnExitAnimationListener { it.remove() }
    SplashScreenManager.hide()`;

module.exports = (config) => {
  config = withDangerousMod(config, [
    'android',
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const res = path.join(platformProjectRoot, 'app/src/main/res');
      for (const dir of ['drawable', 'drawable-nodpi']) fs.mkdirSync(path.join(res, dir), { recursive: true });
      fs.writeFileSync(path.join(res, 'drawable/splash_full.xml'), DRAWABLE);
      fs.copyFileSync(path.join(projectRoot, 'assets/images/splash-icon.png'), path.join(res, 'drawable-nodpi/splash_full_image.png'));
      return config;
    },
  ]);
  return withMainActivity(config, (config) => {
    const s = config.modResults.contents;
    if (s.includes('withAndroidFullSplash')) return config;
    const anchor = 'super.onCreate(null)';
    if (!s.includes(anchor)) throw new Error('withAndroidFullSplash: MainActivity layout changed, update the plugin');
    config.modResults.contents = s.replace(anchor, anchor + CODE);
    return config;
  });
};
