// Surfaces outside the app: the snapshot for widgets, controls and Siri, and the queue of taps
// the app replays (src/core/remote.ts, src/widgets/surfaces.ts). On iOS also the Slack client;
// on Android the running entry's notification and the launcher's shortcuts. Swift in ios/,
// Kotlin in android/.

import type { NativeModule } from "expo";
import { requireOptionalNativeModule } from "expo";

/** A jelly drawn as an icon. Colors are hex strings like "#FF6FB5". */
export interface Icon {
  /** The emoji or initial. Null draws a stop square. */
  mark: string | null;
  /** The candy gradient from top to bottom. `fill` is also the notification's accent. */
  light: string;
  fill: string;
  deep: string;
  /** The mark's color on the candy. */
  on: string;
}

/** A button that queues a tap for the app to replay (a RemoteCommand without seq and at, as JSON). */
export interface TapAction {
  label: string;
  command: string;
}

export interface RunningNotification {
  /** The jelly with its parents, "Clients › Acme". */
  title: string;
  /** "Since 09:12". */
  text: string;
  /** The entry's start in epoch ms. The system chronometer counts up from it. */
  since: number;
  icon: Icon;
  actions: TapAction[];
  /** The notification channel's name and description in the app's language. */
  channelName: string;
  channelDescription: string;
}

export interface Shortcut {
  /** Stable across updates, so a shortcut pinned to the home screen keeps up. */
  id: string;
  shortLabel: string;
  longLabel: string;
  url: string;
  icon: Icon;
}

// oxlint-disable-next-line typescript/consistent-type-definitions -- EventsMap is a Record, which only a type alias satisfies
type Events = {
  /** A tap queued a command while the app runs: replay it now. */
  onCommands: () => void;
};

declare class Native extends NativeModule<Events> {
  /** Writes the snapshot (JSON) where surfaces read it, and lets them catch up. */
  writeSnapshot(json: string): void;
  /** Queued taps (JSON each), oldest first. */
  readCommands(): string[];
  /** Removes replayed taps by their `seq`. */
  removeCommands(seqs: number[]): void;

  // iOS only: the Slack client runs natively there (src/core/slack-link.ts).

  /** Hands a Slack sign-in to the native client: SlackGrant plus `clientId`, as JSON. */
  slackConnect(json: string): Promise<void>;
  /** Clears the status Hopwatch set, signs out and forgets the tokens. */
  slackDisconnect(): Promise<void>;
  /** The connected workspace, `broken` when Slack refused the tokens since. */
  slackLink(): { team: string; broken: boolean } | null;

  // Android only from here.

  /**
   * Runs the headless task at `at` (epoch ms) to bring Slack up to date without a tap, or
   * cancels that when null. Missing in the first 1.2.0 test builds.
   */
  scheduleWake?(at: number | null): void;

  /** Posts or updates the notification; false when the app may not post notifications. */
  showRunning(notification: RunningNotification): Promise<boolean>;
  hideRunning(): Promise<void>;
  /** Replaces the dynamic shortcuts; launchers list them in this order. */
  setShortcuts(shortcuts: Shortcut[]): Promise<void>;
  /**
   * Clears the link the app was opened with, once it has run. Buttons and shortcuts start the
   * app fresh with their link, and a later reload (an OTA update applies one) would otherwise
   * get it from Linking.getInitialURL and run it again.
   */
  forgetLaunchLink(): void;
}

/** Null in builds from before this module (iOS before 1.2.0, Android before 1.1.0). */
export const systemSurfaces = requireOptionalNativeModule<Native>("SystemSurfaces");
