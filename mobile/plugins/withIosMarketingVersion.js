// The Expo template leaves MARKETING_VERSION at 1.0 in Xcode; keep it equal to `version` in app.json.
const { withXcodeProject } = require('expo/config-plugins');

module.exports = (config) =>
  withXcodeProject(config, (config) => {
    config.modResults.updateBuildProperty('MARKETING_VERSION', config.version);
    return config;
  });
