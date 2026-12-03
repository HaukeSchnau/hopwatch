import { AppState } from "react-native";

import { markReloadForUpdate } from "#/core/launch";

/**
 * Keeps release builds current with EAS Update: expo-updates alone applies an update at the next
 * cold start, and iOS keeps a time tracker alive for days. So every return to the foreground
 * downloads, and the app reloads into a waiting update in the background, marking the reload so
 * the next start skips its cold-start link (src/core/launch.ts). Returns a cleanup function.
 */
export function startUpdates(): () => void {
  if (__DEV__) return () => {};

  let ready = false;
  let checking = false;

  const check = async () => {
    // Imported lazily: development clients don't have the native module.
    const Updates = await import("expo-updates");

    if (!Updates.isEnabled || ready || checking) return;
    checking = true;

    try {
      if ((await Updates.checkForUpdateAsync()).isAvailable)
        ready = (await Updates.fetchUpdateAsync()).isNew;
    } catch {
      // Offline or the server had trouble: the next foreground tries again.
    } finally {
      checking = false;
    }
  };

  const apply = async () => {
    const Updates = await import("expo-updates");
    markReloadForUpdate(true);
    await Updates.reloadAsync().catch(() => markReloadForUpdate(false));
  };

  void check();

  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") void check();
    else if (state === "background" && ready) void apply();
  });

  return () => subscription.remove();
}
