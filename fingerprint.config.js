// Expo's fingerprint of the native app: the runtime version an over-the-air update must match, and
// what tells CI a commit needs new store builds. Build numbers stay out, since every store build
// stamps its own (app.config.ts), but the version stays in. Native code that config plugins copy
// in (the app's Swift, the widget extension, notification icons) isn't autolinked, so it's added.
const { version } = require("./app.json").expo;

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ["ExpoConfigVersions", "PackageJsonAndroidAndIosScriptsIfNotContainRun"],
  // Prebuild writes it from expo-target.config.js, which is hashed. It exists when a build hashes
  // the app but not in CI's checkout, so hashing it would give the binary another runtime version.
  ignorePaths: ["targets/*/Info.plist"],
  extraSources: [
    { type: "contents", id: "version", contents: version, reasons: ["version"] },
    { type: "dir", filePath: "native", reasons: ["configPluginFiles"] },
    { type: "dir", filePath: "targets", reasons: ["appleTargets"] },
    { type: "dir", filePath: "assets/images", reasons: ["nativeAssets"] },
  ],
};
