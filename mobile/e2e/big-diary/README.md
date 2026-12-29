# Big-diary performance test (R8, Android)

3 babies over 5 years, 3,320 entries, 3,000 photos, 278 voice notes. Targets: start under 2 s, search under 300 ms.
**It wipes Colly's data on the phone.** Needs about 5 GB free there (the ZIP, the unpacked photos, an export).

```bash
node e2e/big-diary/make.mjs /tmp/colly-big-diary.zip photo1.jpg photo2.jpg voice.m4a   # photos about 2000 px, as the app stores them
adb push /tmp/colly-big-diary.zip /sdcard/Download/
adb shell content call --uri content://media --method scan_volume --arg external_primary
maestro test e2e/big-diary/restore.yaml
maestro test e2e/big-diary/tour.yaml
adb shell rm /sdcard/Download/colly-big-diary.zip
```

The app does not print its times. To measure, log the durations in a throwaway build (`traced` in `src/lib/monitoring.ts`, the calendar query, the search box) and read them with `adb logcat -s ReactNativeJS`.
