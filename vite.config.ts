import { fileURLToPath } from "node:url";

import { Preset } from "@schnau/oxlint";
import { defineConfig } from "vite-plus";

// The code Metro bundles for the phone: the entry, the app and its native modules' JavaScript.
const device = ["index.ts", "src/**", "modules/**"];

export default defineConfig({
  fmt: {
    ignorePatterns: [
      // Written by scripts/site-jellies/data.gen.ts.
      "site/jelly-data.js",
      // Hand-written pages that go out as they are. oxfmt's HTML printer adds whitespace between
      // elements, which renders as a gap between inline-block ones.
      "site/**/*.html",
      "store/**/*.html",
      // Written by Apple's Icon Composer.
      "assets/hopwatch.icon/**",
    ],
    sortPackageJson: {},
  },
  lint: {
    extends: [
      Preset.base({
        // Reads the model command and a phrase filter from the environment.
        configModules: ["scripts/sentence-eval.ts"],
      }),
      Preset.react({ files: device }),
      Preset.expo({ files: device }),
    ],
    ignorePatterns: [
      ...Preset.ignorePatterns,
      // Written by scripts/site-jellies/data.gen.ts.
      "site/jelly-data.js",
    ],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",

      // Expo Router's entry registers the app as a side effect.
      "import/no-unassigned-import": ["error", { allow: ["expo-router/entry"] }],

      // src/core reads the backup, saved JSON, SQLite rows, Slack's answers and widget commands with
      // `typeof` checks and `Record<string, unknown>`, and brands IDs by cast. Decoding them with
      // schemas that mint the brands rewrites those boundaries. 81, 55, 15 and 10 findings.
      // https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-unsafe-type-assertion.html
      "typescript/no-unsafe-type-assertion": "off",
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-runtime-typeof.ts
      "anti-slop/no-runtime-typeof": "off",
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-unknown-parameters.ts
      "anti-slop/no-unknown-parameters": "off",
      // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-unsafe-dictionary-type.ts
      "anti-slop/no-unsafe-dictionary-type": "off",

      // Some effects run on purpose only when one value changes, not on every value they read:
      // resetting a drag when `seg.start` moves (Timeline.tsx), starting a flight on `flight.key`
      // and `go` (Flyer.tsx), saving a jelly's name when its editor closes (editor.tsx). 5 findings.
      // https://oxc.rs/docs/guide/usage/linter/rules/react/exhaustive-effect-dependencies.html
      "react/exhaustive-effect-dependencies": "off",

      // Each finding is a fixed list whose position is its identity: a face's two eyes, a coat's
      // seeded spots, confetti, grid slots and swatch rows. 14 findings.
      // https://oxc.rs/docs/guide/usage/linter/rules/react/no-array-index-key.html
      "react/no-array-index-key": "off",

      // @expo/ui's SwiftUI and Material `Button` takes `role` as the button's kind (`destructive`,
      // `close`), which it reads as an ARIA role. 5 findings.
      // https://oxc.rs/docs/guide/usage/linter/rules/jsx_a11y/aria-role.html
      "jsx-a11y/aria-role": "off",
    },
    overrides: [
      {
        // The UI and the website draw: a shape there is the dial's beans, a jelly's mouth or a
        // SwiftUI and Material shape (`buttonBorderShape`, `shapes.circle()`). 43 findings.
        // https://github.com/dmmulroy/anti-slop/blob/13909c9/src/rules/no-shape-in-symbol-names.ts
        files: ["src/jelly/**", "site/**"],
        rules: { "anti-slop/no-shape-in-symbol-names": "off" },
      },
      {
        // Expo's fingerprint hashes the config plugins, so trimming their comments would ship new
        // store builds. 3 findings.
        files: ["plugins/**"],
        rules: { "schnau/no-low-value-comments": "off" },
      },
      {
        // Without Effect there is no typed error channel to move these to. The App Store script and
        // the config plugins stop with a message, Slack's Web API failures travel as `SlackError`
        // through promises, and the rest guard invariants the types can't see. 15 findings.
        files: [
          "plugins/**",
          "scripts/app-store.mjs",
          "src/core/sample.ts",
          "src/core/slack-link.ts",
          "src/jelly/character/bodies.ts",
          "src/jelly/geometry.ts",
        ],
        rules: { "schnau/no-throwing-errors": "off" },
      },
    ],
  },
  resolve: {
    tsconfigPaths: true,
    alias: {
      "react-native": fileURLToPath(new URL("./src/test/react-native.ts", import.meta.url)),
    },
  },
  // Pure TypeScript only, no React Native runtime: the domain under src/core, the language
  // picking in src/i18n and the jelly characters' model logic (src/jelly/character/ask.ts,
  // topics.ts). The few React Native imports they reach (src/i18n/device.ts) get a stub.
  test: {
    include: ["src/core/**/*.test.ts", "src/i18n/**/*.test.ts", "src/jelly/character/**/*.test.ts"],
  },
});
