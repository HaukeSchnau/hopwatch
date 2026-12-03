import { systemSurfaces } from "@modules/system-surfaces";

import { initialLinkIsStale } from "#/core/launch";
import { parseLink } from "#/core/links";
import { actions } from "#/core/store";

/**
 * Runs hopwatch://start, stop and resume as actions, then lands on Now; other paths route
 * normally. After an over-the-air reload the initial link was handled already, so it only lands
 * on Now (src/core/launch.ts). Slack's sign-in redirect belongs to the browser sheet waiting for
 * it (src/core/slack-link.ts), so it goes nowhere, though Android hands it to the app too.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    if (path.includes("slack-auth")) return initial ? "/" : null;
    const link = parseLink(path);

    if (!link) return path;

    if (initial && initialLinkIsStale()) return "/";
    actions.handleLink(link);
    // Android: a link from the notification or a shortcut stays the activity's intent; run it once.
    systemSurfaces?.forgetLaunchLink();

    return "/";
  } catch {
    return "/";
  }
}
