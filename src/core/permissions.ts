// Notification permission for the forgotten-timer nudge. Onboarding asks once, after the first
// jelly, sample data or restored backup (see Welcome), and the nudge scheduler asks if it's still
// undecided when a nudge is due. "Undecided" is `canAskAgain`: Android 13 and later report `denied`
// before the first request, and one "Don't allow" there still leaves one more ask.

import * as Notifications from "expo-notifications";

let asking: Promise<boolean> | null = null;

/**
 * Asks for notification permission if it hasn't been decided yet. `explain` runs first and
 * resolves once the user has read why. Resolves to granted. A call while one is in flight
 * joins it, so the scheduler never shows the system prompt ahead of the explanation.
 */
export function requestNudgePermission(explain?: () => Promise<void>): Promise<boolean> {
  asking ??= (async () => {
    let { status, canAskAgain } = await Notifications.getPermissionsAsync();

    if (status !== Notifications.PermissionStatus.GRANTED && canAskAgain) {
      await explain?.();
      ({ status } = await Notifications.requestPermissionsAsync());
    }

    return status === Notifications.PermissionStatus.GRANTED;
  })().finally(() => {
    asking = null;
  });

  return asking;
}
