import { I18nManager } from "react-native";

/**
 * The app's language on Android, e.g. ["de_DE"]: the first locale of the app's configuration at
 * start, the per-app language from Android 13 on and the system's first one before. The whole
 * list, or a change while the app runs, would need a native module: Android keeps the process
 * and gives only the activity the new locale, so a change shows after the next start.
 */
export function preferredLanguages(): string[] {
  const locale = I18nManager.getConstants().localeIdentifier;

  return locale ? [locale] : [];
}
