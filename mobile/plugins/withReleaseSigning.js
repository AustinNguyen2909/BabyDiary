// Signs Android release builds with the upload key in credentials/ (git-ignored).
// Without credentials/keystore.properties the release build falls back to the debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const SIGNING = `
        release {
            def props = new Properties()
            def propsFile = rootProject.file('../credentials/keystore.properties')
            if (propsFile.exists()) {
                propsFile.withInputStream { props.load(it) }
                storeFile rootProject.file('../credentials/' + props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }`;

module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    let g = config.modResults.contents;
    if (g.includes("credentials/keystore.properties")) return config;
    const debugBlock = /(signingConfigs \{\s*debug \{[^}]*\})/;
    const releaseUse = /(release \{\s*(?:\/\/[^\n]*\n\s*)*)signingConfig signingConfigs\.debug/;
    if (!debugBlock.test(g) || !releaseUse.test(g)) {
      throw new Error('withReleaseSigning: build.gradle layout changed, update the plugin');
    }
    g = g.replace(debugBlock, `$1${SIGNING}`);
    g = g.replace(
      releaseUse,
      "$1signingConfig rootProject.file('../credentials/keystore.properties').exists() ? signingConfigs.release : signingConfigs.debug",
    );
    config.modResults.contents = g;
    return config;
  });
