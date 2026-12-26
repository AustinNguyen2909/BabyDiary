import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DeleteBaby } from "@/components/DeleteBaby";
import { DateField } from "@/components/DateField";
import { RestoreBackup } from "@/components/RestoreBackup";
import { Button, Chip, Hint, Icon, Input, Label, Row, Select, Switch } from "@/components/ui";
import { LANG_NAMES, type Lang, type TKey } from "@/i18n";
import { lang, setLang, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { getConsent, setConsent, track } from "@/lib/monitoring";
import { authenticate, isLockEnabled, setLockEnabled } from "@/lib/app-lock-auth";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { useExport } from "@/lib/use-export";
import { applyThemeOverride, getThemeOverride, type ThemeOverride } from "@/lib/theme-override";
import { ensureChannel, syncVaccineReminders } from "@/lib/reminders";
import { COUNTRIES, scheduleFor } from "@/lib/vaccines";
import { parseISO } from "@/lib/compose";
import { cardShadow, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const LANGS = Object.keys(LANG_NAMES) as Lang[];
// Picking a language remounts the screen: this carries unsaved edits across it.
let draft: { name: string; birth: Date; hasDue: boolean; due: Date; country: string; leaps: boolean } | null = null;

export default function Settings() {
  const db = useSQLiteContext();
  const { baby, babies, setBaby, setBabies } = useBaby();
  const { top, bottom } = useSafeAreaInsets();
  const [initial] = useState(() => {
    const d = draft; // consumed once, so a later visit starts from the saved baby
    draft = null;
    return d;
  });
  const [name, setName] = useState(initial?.name ?? baby?.name ?? "");
  const [birth, setBirth] = useState(() => initial?.birth ?? parseISO(baby?.birth_date) ?? new Date());
  const [hasDue, setHasDue] = useState(initial?.hasDue ?? !!baby?.due_date);
  const [due, setDue] = useState(() => initial?.due ?? parseISO(baby?.due_date ?? undefined) ?? new Date());
  const [country, setCountry] = useState(initial?.country ?? baby?.country ?? "WHO");
  const [leaps, setLeaps] = useState(initial?.leaps ?? baby?.show_leaps ?? true);
  const [saving, setSaving] = useState(false); // also true while the reminders toggle awaits permission
  const busyRef = useRef(false); // sync guard: a same-frame double tap, or Save during the toggle, must not run twice
  const [error, setError] = useState(false);
  const [remind, setRemind] = useState(() => Storage.getItemSync("reminders:enabled") === "1");
  const [denied, setDenied] = useState(false);
  const [lock, setLock] = useState(isLockEnabled);
  const [diagnostics, setDiagnostics] = useState(() => getConsent() === "on");
  const [noPasscode, setNoPasscode] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [deleting, setDeleting] = useState(false); // the delete dialog is open
  const { exporting, exportError, exportLabel, doExport } = useExport();
  const [mode, setMode] = useState<ThemeOverride>(getThemeOverride);
  const styles = useStyles();
  const { tokens: t } = useTheme();
  if (!baby) return null;

  const trimmed = name.trim();
  const valid = !saving && !deleting && trimmed.length > 0 && todayISO(birth) <= todayISO();

  async function save() {
    if (!valid || !baby || busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError(false);
    const next = {
      id: baby.id,
      name: trimmed,
      birth_date: todayISO(birth),
      due_date: hasDue ? todayISO(due) : null,
      country,
      show_leaps: leaps,
    };
    try {
      await saveBaby(db, next);
      setBaby(next);
      await syncVaccineReminders(db); // swallows its own errors
      router.back();
    } catch {
      setError(true);
      busyRef.current = false;
      setSaving(false);
    }
  }

  async function toggleReminders(on: boolean) {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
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
    setSaving(false);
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
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 40 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable testID="settings-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{tr("settings.title")}</Text>

      <Label>{tr("common.babyName")}</Label>
      <Input testID="settings-name" accessibilityLabel={tr("common.babyName")} value={name} onChangeText={setName} placeholder={tr("common.name")} error={!trimmed} />
      {!trimmed && <Hint>{tr("common.nameRequired")}</Hint>}

      <Label>{tr("common.birthDate")}</Label>
      <DateField label={tr("common.birthDate")} testID="settings-birth-date" value={birth} maximumDate={new Date()} onChange={setBirth} />

      <Row label={tr("common.addDueDate")}>
        <Switch testID="settings-due-toggle" accessibilityLabel={tr("common.addDueDate")} value={hasDue} onValueChange={setHasDue} />
      </Row>
      {hasDue && <DateField label={tr("common.dueDate")} testID="settings-due-date" value={due} onChange={setDue} />}

      <Label note={tr("common.countryWhy")}>{tr("common.country")}</Label>
      <Select
        testID="settings-country"
        label={tr("common.country")}
        value={country}
        options={COUNTRIES.map((c) => ({ value: c, label: c === "WHO" ? tr("common.other") : tr(`country.${c}` as TKey) }))}
        onChange={setCountry}
      />

      <Label>{tr("common.language")}</Label>
      <Select
        testID="settings-language"
        label={tr("common.language")}
        value={lang}
        options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))}
        onChange={(l) => {
          if (l === lang) return; // no remount would consume the draft
          draft = { name, birth, hasDue, due, country, leaps };
          setLang(l); // remounts the screen; the draft restores the form
          track("settings_language", { lang: l });
          syncVaccineReminders(db); // reschedule with copy in the new language; swallows its own errors
        }}
      />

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

      <Row label={tr("common.leaps")}>
        <Switch testID="settings-leaps" accessibilityLabel={tr("common.leaps")} value={leaps} onValueChange={setLeaps} />
      </Row>

      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <Button
        testID="settings-save"
        label={tr("common.save")}
        accessibilityLabel={tr("common.save")}
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={save}
        style={styles.cta}
      />

      <Button testID="settings-add-baby" variant="soft" label={tr("settings.addBaby")} accessibilityLabel={tr("settings.addBaby")} onPress={() => router.push("/add-baby")} />

      {(scheduleFor(country) || babies.some((b) => b.id !== baby.id && scheduleFor(b.country))) && (
        <View style={styles.section}>
          <Row label={tr("settings.reminders")} helper={tr("settings.remindersHelper")}>
            <Switch testID="settings-reminders" accessibilityLabel={tr("settings.reminders")} value={remind} disabled={saving} onValueChange={toggleReminders} />
          </Row>
          {denied && <Text style={styles.body}>{tr("settings.notifOff")}</Text>}
        </View>
      )}

      <View style={styles.section}>
        <Row label={tr("lock.setting")} helper={tr("lock.limit")}>
          <Switch testID="lock-switch" accessibilityLabel={tr("lock.setting")} value={lock} onValueChange={toggleLock} />
        </Row>
        {noPasscode && <Hint>{tr("lock.noPasscode")}</Hint>}
      </View>

      <View style={styles.section}>
        <Row label={tr("settings.diagnostics")} helper={tr("settings.diagnosticsHelper")}>
          <Switch testID="settings-share-diagnostics" accessibilityLabel={tr("settings.diagnostics")} value={diagnostics} onValueChange={(on) => setDiagnostics(setConsent(on) === "on")} />
        </Row>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{tr("help.title")}</Text>
        <Text style={styles.body}>{tr("help.helper")}</Text>
        <Button testID="settings-report-problem" variant="soft" label={tr("help.problem")} accessibilityLabel={tr("help.problem")} onPress={() => router.push({ pathname: "/feedback", params: { kind: "problem" } })} />
        <Button testID="settings-suggest-feature" variant="soft" label={tr("help.feature")} accessibilityLabel={tr("help.feature")} onPress={() => router.push({ pathname: "/feedback", params: { kind: "feature" } })} style={styles.exportBtn} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{tr("settings.bookTitle")}</Text>
        <Text style={styles.body}>{tr("settings.bookHelper")}</Text>
        <Button testID="settings-book" variant="soft" label={tr("settings.bookButton")} accessibilityLabel={tr("settings.bookButton")} onPress={() => router.push("/book")} style={styles.exportBtn} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{tr("settings.exportTitle")}</Text>
        <Text style={styles.body}>{tr("settings.exportHelper")}</Text>
        {!!exportError && <Hint>{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
        <Button
          testID="settings-export"
          variant="soft"
          label={exportLabel}
          accessibilityLabel={exportLabel}
          accessibilityState={{ disabled: exporting || restoring }}
          disabled={exporting || restoring}
          onPress={doExport}
          style={styles.exportBtn}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{tr("settings.restoreTitle")}</Text>
        <Text style={styles.body}>{tr("settings.restoreHelper")}</Text>
        <RestoreBackup
          testID="settings-restore"
          disabled={exporting}
          onBusyChange={setRestoring}
          style={styles.exportBtn}
          onRestored={(restored) => {
            setBabies(restored); // a restore replaces every baby
            router.dismissTo("/"); // at once: the form above still holds the old baby; saving it would overwrite the restored one
            syncVaccineReminders(db); // not awaited; swallows its own errors
          }}
        />
      </View>

      <DeleteBaby disabled={exporting || restoring} onBusyChange={setDeleting} />

      <Text style={styles.muted}>{tr("settings.stays")}</Text>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.display, color: t.text, marginBottom: 8 },
  body: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  muted: { ...type.caption, color: t.textMuted, marginTop: 12, textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cta: { marginTop: 12 },
  sectionTitle: { ...type.bodyMedium, color: t.text, marginTop: 12 },
  exportBtn: { marginBottom: 12 },
  section: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 4, gap: 8, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, ...cardShadow(t) },
}));
