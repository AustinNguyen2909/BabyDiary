import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { TabHeader } from "@/components/Header";
import { RestoreBackup } from "@/components/RestoreBackup";
import { useTabBarSpace } from "@/components/TabBar";
import { Button, Chip, Hint, Label, Progress, Row, Section, Select, Switch } from "@/components/ui";
import { LANG_NAMES, type Lang, type TKey } from "@/i18n";
import { lang, setLang, t as tr } from "@/i18n/device";
import { getConsent, setConsent, track } from "@/lib/monitoring";
import { authenticate, isLockEnabled, setLockEnabled } from "@/lib/app-lock-auth";
import { useBaby } from "@/lib/baby-context";
import { getBabies, setAllCountry, setAllShowLeaps } from "@/lib/db";
import { useExport } from "@/lib/use-export";
import { applyThemeOverride, getThemeOverride, type ThemeOverride } from "@/lib/theme-override";
import { ensureChannel, syncVaccineReminders } from "@/lib/reminders";
import { COUNTRIES, scheduleFor } from "@/lib/vaccines";
import { makeStyles, type, FONT } from "@/theme";

const LANGS = Object.keys(LANG_NAMES) as Lang[];

// App settings only, each applied at once. The tab stays mounted: country and leaps are read from the context,
// and the other switches can only be changed here (or before the tabs exist).
export default function Settings() {
  const db = useSQLiteContext();
  const { baby, babies, setBabies } = useBaby();
  const space = useTabBarSpace();
  const [toggling, setToggling] = useState(false); // the reminders switch awaits permission
  const busyRef = useRef(false); // sync guard: a same-frame double tap on the reminders or lock switch must not run twice
  const [failed, setFailed] = useState<"region" | "all" | null>(null);
  const [remind, setRemind] = useState(() => Storage.getItemSync("reminders:enabled") === "1");
  const [denied, setDenied] = useState(false);
  const [lock, setLock] = useState(isLockEnabled);
  const [diagnostics, setDiagnostics] = useState(() => getConsent() === "on");
  const [noPasscode, setNoPasscode] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const { exporting, exportError, exportStatus, doExport } = useExport();
  const [mode, setMode] = useState<ThemeOverride>(getThemeOverride);
  const styles = useStyles();
  if (!baby) return null;

  // Re-read after the write, never a list built from this render: two quick changes must not undo each other.
  async function saveForAll(block: "region" | "all", write: () => Promise<unknown>, then?: () => void) {
    setFailed(null);
    try {
      await write();
      then?.();
      setBabies(await getBabies(db));
    } catch {
      setFailed(block);
    }
  }

  async function toggleReminders(on: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setToggling(true);
    setDenied(false);
    let enabled = false;
    if (on) {
      try {
        await ensureChannel();
        enabled = (await Notifications.requestPermissionsAsync()).granted;
      } catch {
        enabled = false;
      }
      setDenied(!enabled);
    }
    Storage.setItemSync("reminders:enabled", enabled ? "1" : "0");
    setRemind(enabled);
    syncVaccineReminders(db); // off: cancels everything scheduled
    busyRef.current = false;
    setToggling(false);
  }

  async function toggleLock(on: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setNoPasscode(false);
    try {
      const r = await authenticate(tr("lock.prompt"), tr("common.cancel"), !on);
      if (r === "ok") {
        setLockEnabled(on);
        setLock(on);
        if (on) track("app_lock_on");
      } else if (r === "unavailable") setNoPasscode(true);
    } finally {
      busyRef.current = false;
    }
  }

  return (
    <View style={styles.screen}>
      <TabHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingBottom: space }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.columns}>
          <View style={styles.column}>
            <Label>{tr("common.country")}</Label>
            <Select
              testID="settings-country"
              label={tr("common.country")}
              value={baby.country}
              options={COUNTRIES.map((c) => ({ value: c, label: c === "WHO" ? tr("common.other") : tr(`country.${c}` as TKey) }))}
              onChange={(c) => saveForAll("region", () => setAllCountry(db, c), () => syncVaccineReminders(db))} // not awaited; swallows its own errors
              style={styles.select}
            />
          </View>
          <View style={styles.column}>
            <Label>{tr("common.language")}</Label>
            <Select
              testID="settings-language"
              label={tr("common.language")}
              value={lang}
              options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))}
              onChange={(l) => {
                if (l === lang) return;
                setLang(l); // remounts the screen
                track("settings_language", { lang: l });
                syncVaccineReminders(db); // reschedule with copy in the new language; swallows its own errors
              }}
              style={styles.select}
            />
          </View>
        </View>
        <Text style={styles.body}>{tr("common.countryWhy")}</Text>
        {failed === "region" && <Hint>{tr("common.saveFailed")}</Hint>}

        <Label>{tr("settings.appearance")}</Label>
        <View style={styles.chips}>
          {(["system", "dark", "light"] as const).map((m) => (
            <Chip
              key={m}
              testID={`settings-theme-${m}`}
              accessibilityLabel={tr(`settings.theme.${m}`)}
              label={tr(`settings.theme.${m}`)}
              selected={mode === m}
              onPress={() => (setMode(m), applyThemeOverride(m, true))}
            />
          ))}
        </View>

        <Section>
          <Text style={styles.sectionTitle}>{tr("settings.allBabies")}</Text>
          {babies.some((b) => scheduleFor(b.country)) && (
            <>
              <Row label={tr("settings.reminders")} helper={tr("settings.remindersHelper")}>
                <Switch testID="settings-reminders" accessibilityLabel={tr("settings.reminders")} value={remind} disabled={toggling} onValueChange={toggleReminders} />
              </Row>
              {denied && <Text style={styles.body}>{tr("settings.notifOff")}</Text>}
            </>
          )}
          <Row label={tr("common.leaps")}>
            <Switch testID="settings-leaps" accessibilityLabel={tr("common.leaps")} value={baby.show_leaps} onValueChange={(on) => saveForAll("all", () => setAllShowLeaps(db, on))} />
          </Row>
          {failed === "all" && <Hint>{tr("common.saveFailed")}</Hint>}
        </Section>

        <Section>
          <Row label={tr("lock.setting")} helper={tr("lock.limit")}>
            <Switch testID="lock-switch" accessibilityLabel={tr("lock.setting")} value={lock} onValueChange={toggleLock} />
          </Row>
          {noPasscode && <Hint>{tr("lock.noPasscode")}</Hint>}
          <Row label={tr("settings.diagnostics")} helper={tr("settings.diagnosticsHelper")}>
            <Switch testID="settings-share-diagnostics" accessibilityLabel={tr("settings.diagnostics")} value={diagnostics} onValueChange={(on) => setDiagnostics(setConsent(on) === "on")} />
          </Row>
        </Section>

        <Section>
          <Text style={styles.sectionTitle}>{tr("help.title")}</Text>
          <Text style={styles.body}>{tr("help.helper")}</Text>
          <Button testID="settings-report-problem" variant="soft" label={tr("help.problem")} accessibilityLabel={tr("help.problem")} onPress={() => router.push({ pathname: "/feedback", params: { kind: "problem" } })} />
          <Button testID="settings-suggest-feature" variant="soft" label={tr("help.feature")} accessibilityLabel={tr("help.feature")} onPress={() => router.push({ pathname: "/feedback", params: { kind: "feature" } })} />
        </Section>

        <Section>
          <Text style={styles.sectionTitle}>{tr("settings.yourData")}</Text>
          <Text style={styles.body}>{tr("settings.exportHelper")}</Text>
          <Text style={styles.body}>{tr("settings.restoreHelper")}</Text>
          {!!exportError && <Hint>{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
          <Progress>{exportStatus}</Progress>
          <RestoreBackup
            testID="settings-restore"
            label={tr("settings.importShort")}
            disabled={exporting}
            onBusyChange={setRestoring}
            onRestored={(restored) => {
              setBabies(restored); // a restore replaces every baby
              router.dismissTo("/");
              syncVaccineReminders(db); // not awaited; swallows its own errors
            }}
            beside={
              <Button
                testID="settings-export"
                variant="soft"
                label={tr("settings.exportShort")}
                accessibilityLabel={tr("settings.exportButton")}
                loading={exporting}
                accessibilityState={{ disabled: exporting || restoring }}
                disabled={exporting || restoring}
                onPress={doExport}
                style={styles.column}
              />
            }
          />
        </Section>

        <Text style={styles.muted}>{tr("settings.stays")}</Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 12, paddingTop: 8 },
  columns: { flexDirection: "row", gap: 8 },
  column: { flex: 1, gap: 12 },
  select: { alignSelf: "stretch", justifyContent: "space-between" },
  body: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  muted: { ...type.caption, color: t.textMuted, marginTop: 12, textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sectionTitle: { ...type.bodyMedium, color: t.text },
}));
