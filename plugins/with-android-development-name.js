const { mkdir, writeFile } = require("node:fs/promises");
const { join } = require("node:path");

const { withDangerousMod } = require("expo/config-plugins");

module.exports = function withAndroidDevelopmentName(config) {
  return withDangerousMod(config, [
    "android",
    async (config) => {
      const valuesDirectory = join(
        config.modRequest.platformProjectRoot,
        "app",
        "src",
        "debug",
        "res",
        "values",
      );
      await mkdir(valuesDirectory, { recursive: true });
      await writeFile(
        join(valuesDirectory, "lastro-dev-name.xml"),
        '<resources>\n  <string name="app_name">Lastro (Dev)</string>\n</resources>\n',
      );
      return config;
    },
  ]);
};
