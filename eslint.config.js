const { defineConfig, globalIgnores } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expo,
  globalIgnores([".agents/", ".expo/", "android/", "ios/", "dist/"]),
]);
