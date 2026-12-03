// What both platforms' Settings share: the candy header with the mascot, and the actions
// behind the rows (Slack, copying links, export, restore, erase, opening the website's pages).

import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Linking, StyleSheet, Text, View } from "react-native";

import {
  actions,
  connectSlack,
  disconnectSlack,
  eraseAllData,
  formatDayMonth,
  LAST_EXPORT,
  requestNudgePermission,
  setEveningCheck,
  shareExport,
  useEveningCheck,
  useHopwatch,
  useSlackAvailable,
  useSlackLink,
} from "#/core";
import { settingsText } from "#/i18n/settings";

import { Character } from "#/jelly/Character";
import { buzz } from "#/jelly/feedback";
import { useFace, useLively } from "#/jelly/Gummy";
import type { PreviewJelly } from "#/jelly/preview";
import { text, useTheme } from "#/jelly/theme";
import { chooseBackup } from "./restore";

const { data, slack } = settingsText;

/** Where the evening check starts out when it's turned on: 20:30. */
const DEFAULT_EVENING = 20 * 60 + 30;

/**
 * The evening check's switch and time. `at` is today at the chosen time, for the pickers;
 * turning it on asks for notification permission if that's still undecided.
 */
export function useEveningSetting() {
  const minutes = useEveningCheck();
  const [today] = useState(() => new Date());
  const at = new Date(today);
  at.setHours(0, minutes ?? DEFAULT_EVENING, 0, 0);

  return {
    on: minutes !== null,
    at,
    toggle: (on: boolean) => {
      buzz.tap();
      setEveningCheck(on ? (minutes ?? DEFAULT_EVENING) : null);

      if (on) void requestNudgePermission();
    },
    setAt: (date: Date) => setEveningCheck(date.getHours() * 60 + date.getMinutes()),
  };
}

/** Slack's rows: the connected workspace, connecting (with a note when it fails), disconnecting. */
export function useSlackSetting() {
  const available = useSlackAvailable();
  const link = useSlackLink();
  const [busy, setBusy] = useState(false);

  const connect = () => {
    buzz.tap();
    setBusy(true);
    void connectSlack()
      .then((result) => {
        if (result === "connected") buzz.success();

        if (result === "failed") Alert.alert(slack.failed, slack.failedMessage);
      })
      .finally(() => setBusy(false));
  };

  const disconnect = () => {
    buzz.thud();
    void disconnectSlack();
  };

  return { available, link, busy, connect, disconnect };
}

export function useSettingsActions() {
  const contexts = useHopwatch((s) => s.contexts.length);
  const entries = useHopwatch((s) => s.entries.length);
  const exportedAt = useHopwatch((s) => s.prefs[LAST_EXPORT]);
  const lastExport = typeof exportedAt === "number" ? formatDayMonth(exportedAt) : null;
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (link: string) => {
    void Clipboard.setStringAsync(link);
    buzz.success();
    setCopied(link);
  };

  /** Runs a change that replaces all data, then lands on Now. */
  const replace = (run: () => void) => {
    run();
    buzz.thud();

    if (router.canGoBack()) router.back();
    router.navigate("/");
  };

  const erase = () =>
    Alert.alert(
      data.eraseTitle,
      data.eraseMessage,
      [
        { text: settingsText.cancel, style: "cancel" },
        { text: data.eraseConfirm, style: "destructive", onPress: () => replace(eraseAllData) },
      ],
      // Android: Back and tapping outside close it, like any dialog there.
      { cancelable: true },
    );

  const restore = async () => {
    const backup = await chooseBackup(contexts > 0);

    if (backup) replace(() => actions.restore(backup));
  };

  const exportData = () =>
    shareExport().catch((e: unknown) => Alert.alert(data.exportFailed, String(e)));

  return { contexts, entries, lastExport, copied, copy, erase, restore, exportData };
}

/** Opens a page of the website, e.g. the privacy policy, in the browser. */
export const openPage = (url: string) => Linking.openURL(url).catch(() => {});

const mascot: PreviewJelly = { id: "settings-mascot", hue: "pink", glyph: "🍬", name: "Jelly" };

/** The candy header: a mascot and the idea in two lines. */
export function Idea({ width }: { width: number }) {
  const t = useTheme();
  const face = useFace("awake");
  useLively(face, true);

  return (
    <View style={[styles.idea, { width }]}>
      <Character context={mascot} size={84} face={face} />
      <View style={styles.ideaText}>
        <Text style={[text.title3, { color: t.c.ink }]}>Hopwatch</Text>
        <Text style={[text.subhead, { color: t.c.ink, opacity: 0.75 }]}>{settingsText.idea}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  idea: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingLeft: 8,
    paddingRight: 16,
  },
  ideaText: { flex: 1, gap: 2 },
});
