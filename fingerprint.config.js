// Expo's fingerprint of the native app: the runtime version an over-the-air update must match, and
// what tells CI a commit needs new store builds. Build numbers stay out, since every store build
// stamps its own (app.config.ts), but the version stays in. Native code that config plugins copy
// in (the app's Swift, the widget extension, notification icons) isn't autolinked, so it's added.
const { version } = require("./app.json").expo;

const maskedViewManifest =
  "node_modules/@react-native-masked-view/masked-view/android/src/main/AndroidManifest.xml";

// Expo can read the manifest twice at once, so each read, keyed by its source, buffers on its own.
const maskedViewChunks = new WeakMap();

/** @type {import('expo/fingerprint').Config} */
module.exports = {
  sourceSkips: ["ExpoConfigVersions", "PackageJsonAndroidAndIosScriptsIfNotContainRun"],
  // Prebuild writes it from expo-target.config.js, which is hashed. It exists when a build hashes
  // the app but not in CI's checkout, so hashing it would give the binary another runtime version.
  ignorePaths: ["targets/*/Info.plist"],
  // masked-view's android/build.gradle deletes package= from its manifest when Gradle configures it.
  // The edit exists when a build hashes the app but not in CI's checkout, so the manifest is hashed
  // as published. Any other change to masked-view, its manifest included, still changes the hash.
  fileHookTransform: (source, chunk, isEndOfFile) => {
    if (source.type !== "file" || source.filePath !== maskedViewManifest) return chunk;

    if (!isEndOfFile) {
      maskedViewChunks.set(source, [...(maskedViewChunks.get(source) ?? []), Buffer.from(chunk)]);

      return null;
    }

    const manifest = Buffer.concat(maskedViewChunks.get(source) ?? []).toString("utf8");

    maskedViewChunks.delete(source);

    return manifest.replace(
      '<manifest  xmlns:android="',
      '<manifest package="org.reactnative.maskedview" xmlns:android="',
    );
  },
  extraSources: [
    { type: "contents", id: "version", contents: version, reasons: ["version"] },
    { type: "dir", filePath: "native", reasons: ["configPluginFiles"] },
    { type: "dir", filePath: "targets", reasons: ["appleTargets"] },
    { type: "dir", filePath: "assets/images", reasons: ["nativeAssets"] },
  ],
};
