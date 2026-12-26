// RNFB 27.2's setCrashlyticsCollectionEnabled only saves a preference; Firebase learns of it at the next launch, after it has already uploaded
// waiting reports. So a crash right after the user turns sharing off was sent without asking. This makes the setter tell Firebase at once.
// It passes RNFB's own final value, so debug builds stay off (crashlytics_debug_enabled in firebase.json).
// Runs on postinstall and fails the install if RNFB's source changed: check whether it is fixed upstream, then update or drop this.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../node_modules/@react-native-firebase/crashlytics/", import.meta.url));
const IOS = "ios/RNFBCrashlytics/";
const edits = [
  [IOS + "RNFBCrashlyticsHelper.h", "+ (void)sendUnsentReports;\n", "+ (void)sendUnsentReports;\n\n+ (void)setCollectionEnabled:(BOOL)enabled;\n"],
  [
    IOS + "RNFBCrashlyticsHelper.m",
    "+ (void)sendUnsentReports {\n",
    "+ (void)setCollectionEnabled:(BOOL)enabled {\n  [[FIRCrashlytics crashlytics] setCrashlyticsCollectionEnabled:enabled];\n}\n\n+ (void)sendUnsentReports {\n",
  ],
  [
    IOS + "RNFBCrashlyticsModule.mm",
    '  [[RNFBPreferences shared] setBooleanValue:@"crashlytics_auto_collection_enabled"\n                                  boolValue:enabled];\n  resolve([NSNull null]);\n',
    '  [[RNFBPreferences shared] setBooleanValue:@"crashlytics_auto_collection_enabled"\n                                  boolValue:enabled];\n  [RNFBCrashlyticsHelper setCollectionEnabled:[RNFBCrashlyticsInitProvider isCrashlyticsCollectionEnabled]];\n  resolve([NSNull null]);\n',
  ],
  [
    "android/src/main/java/io/invertase/firebase/crashlytics/NativeRNFBTurboCrashlytics.java",
    "        .setBooleanValue(Constants.KEY_CRASHLYTICS_AUTO_COLLECTION_ENABLED, enabled);\n    promise.resolve(null);\n",
    "        .setBooleanValue(Constants.KEY_CRASHLYTICS_AUTO_COLLECTION_ENABLED, enabled);\n    FirebaseCrashlytics.getInstance().setCrashlyticsCollectionEnabled(ReactNativeFirebaseCrashlyticsInitProvider.isCrashlyticsCollectionEnabled());\n    promise.resolve(null);\n",
  ],
];

for (const [file, from, to] of edits) {
  const src = readFileSync(root + file, "utf8");
  if (src.includes(to)) continue; // already patched
  if (src.split(from).length !== 2) throw new Error(`patch-rnfb-crashlytics: ${file} changed, review this patch`);
  writeFileSync(root + file, src.replace(from, to));
}
