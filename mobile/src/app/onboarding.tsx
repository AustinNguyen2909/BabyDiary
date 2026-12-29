import * as Crypto from "expo-crypto";
import * as Notifications from "expo-notifications";
import {useSQLiteContext} from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import {useState} from "react";
import {ScrollView, Text, View} from "react-native";
import {useSafeAreaInsets} from "react-native-safe-area-context";

import {DateField} from "@/components/DateField";
import {RestoreBackup} from "@/components/RestoreBackup";
import {
  Button,
  Hint,
  Icon,
  Input,
  Label,
  Row,
  Select,
  Switch,
} from "@/components/ui";
import {LANG_NAMES, type Lang, type TKey} from "@/i18n";
import {defaultCountry, lang, setLang, t as tr} from "@/i18n/device";
import {todayISO} from "@/lib/age";
import {useBaby} from "@/lib/baby-context";
import {saveBaby, type Baby} from "@/lib/db";
import {ensureChannel, syncVaccineReminders} from "@/lib/reminders";
import {COUNTRIES, scheduleFor} from "@/lib/vaccines";
import {makeStyles, radius, type, useTheme} from "@/theme";

// Picking a language remounts the screen: this carries the step-1 form across it. country stays null until picked, so it follows the language.
const LANGS = Object.keys(LANG_NAMES) as Lang[];
let draft: {
  name: string;
  birth: Date;
  hasDue: boolean;
  due: Date;
  country: string | null;
  leaps: boolean;
  restored: Baby[] | null;
} | null = null;

export default function Onboarding() {
  const db = useSQLiteContext();
  const { setBaby, setBabies } = useBaby();
  const { top } = useSafeAreaInsets();
  const [name, setName] = useState(draft?.name ?? "");
  const [touched, setTouched] = useState(false);
  const [birth, setBirth] = useState(() => draft?.birth ?? new Date());
  const [hasDue, setHasDue] = useState(draft?.hasDue ?? false);
  const [due, setDue] = useState(() => draft?.due ?? new Date());
  const [picked, setCountry] = useState<string | null>(draft?.country ?? null);
  const [fallback] = useState(defaultCountry); // per mount: a language switch remounts this screen
  const country = picked ?? fallback;
  const [leaps, setLeaps] = useState(draft?.leaps ?? true);
  const [saving, setSaving] = useState(false);
  const [reminding, setReminding] = useState(false); // which of the two reminder buttons is working
  const [error, setError] = useState(false);
  const [step, setStep] = useState(1);
  const [babyId] = useState(() => Crypto.randomUUID()); // stable across double taps and retries
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restored, setRestored] = useState<Baby[] | null>(
    draft?.restored ?? null,
  ); // set after a restore: the babies are already in the database, so finishing never saves the form
  const styles = useStyles();
  const { tokens: t } = useTheme();

  const trimmed = name.trim();
  const valid =
    !saving &&
    !restoreBusy &&
    (!!restored || (trimmed.length > 0 && todayISO(birth) <= todayISO()));

  const formBaby = {
    id: babyId,
    name: trimmed,
    birth_date: todayISO(birth),
    due_date: hasDue ? todayISO(due) : null,
    country,
    show_leaps: leaps,
  };

  async function save(remind: boolean, done: Baby[] | null = restored) {
    if (saving) return; // double tap before the disabled state renders
    setSaving(true);
    setReminding(remind);
    setError(false);
    try {
      let enabled = false;
      if (remind) {
        try {
          await ensureChannel(); // Android 13 shows the prompt only after a channel exists
          enabled = (await Notifications.requestPermissionsAsync()).granted;
        } catch {
          enabled = false;
        }
      }
      Storage.setItemSync("reminders:enabled", enabled ? "1" : "0");
      if (!done) await saveBaby(db, formBaby);
      draft = null;
      // flips the Stack.Protected guard to the tabs
      if (done) setBabies(done);
      else setBaby(formBaby);
      syncVaccineReminders(db); // not awaited: never blocks or throws
    } catch {
      setError(true);
      setSaving(false);
    }
  }

  function onContinue() {
    if (!valid) return;
    setError(false);
    if (
      restored
        ? restored.some((b) => scheduleFor(b.country))
        : scheduleFor(formBaby.country)
    )
      setStep(2);
    else save(false);
  }

  function onRestored(babies: Baby[]) {
    setError(false);
    draft = null; // a language switch must not bring the old form values back
    setRestored(babies);
    if (babies.some((b) => scheduleFor(b.country))) setStep(2);
    else save(false, babies);
  }

  if (step === 2)
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.center, { paddingTop: top + 24 }]}
      >
        <View style={styles.modal}>
          <View style={styles.tile}>
            <Icon name="bell" size={44} color={t.onSecondarySoft} />
          </View>
          <Text style={styles.modalTitle}>{tr("onb.remindTitle")}</Text>
          <Text style={styles.muted}>{tr("onb.remindBody")}</Text>
          {error && <Hint>{tr("common.saveFailed")}</Hint>}
          <Button
            testID="reminders-yes"
            loading={saving && reminding}
            label={tr("onb.remindYes")}
            accessibilityLabel={tr("onb.remindYes")}
            disabled={saving}
            onPress={() => save(true)}
            style={styles.cta}
          />
          <Button
            testID="reminders-skip"
            variant="quiet"
            label={tr("onb.notNow")}
            accessibilityLabel={tr("onb.notNow")}
            disabled={saving}
            onPress={() => save(false)}
          />
        </View>
      </ScrollView>
    );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: top + 24 }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.title}>{tr("onb.welcome")}</Text>

      <Label>{tr("common.language")}</Label>
      <Select
        testID="language-select"
        label={tr("common.language")}
        value={lang}
        options={LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] }))}
        onChange={(l) => {
          if (l === lang) return; // no remount would consume the draft
          draft = {
            name,
            birth,
            hasDue,
            due,
            country: picked,
            leaps,
            restored,
          };
          setLang(l); // remounts the screen; the draft restores the form
        }}
      />

      <Label>{tr("common.babyName")}</Label>
      <Input
        testID="name-input"
        accessibilityLabel={tr("common.babyName")}
        value={name}
        onChangeText={setName}
        onBlur={() => setTouched(true)}
        placeholder={tr("common.namePlaceholder")}
        returnKeyType="done"
        error={touched && !trimmed}
      />
      {touched && !trimmed && <Hint>{tr("common.nameRequired")}</Hint>}

      <Label>{tr("common.birthDate")}</Label>
      <DateField
        label={tr("common.birthDate")}
        testID="birth-date-button"
        value={birth}
        maximumDate={new Date()}
        onChange={setBirth}
      />

      <Row label={tr("common.addDueDate")}>
        <Switch
          accessibilityLabel={tr("common.addDueDate")}
          value={hasDue}
          onValueChange={setHasDue}
        />
      </Row>
      {hasDue && (
        <DateField
          label={tr("common.dueDate")}
          testID="due-date-button"
          value={due}
          onChange={setDue}
        />
      )}

      <Label note={tr("common.countryWhy")}>{tr("common.country")}</Label>
      <Select
        testID="country-select"
        label={tr("common.country")}
        value={country}
        options={COUNTRIES.map((c) => ({
          value: c,
          label: c === "WHO" ? tr("common.other") : tr(`country.${c}` as TKey),
        }))}
        onChange={setCountry}
      />

      <Row label={tr("common.leaps")}>
        <Switch
          accessibilityLabel={tr("common.leaps")}
          value={leaps}
          onValueChange={setLeaps}
        />
      </Row>

      {error && <Hint>{tr("common.saveFailed")}</Hint>}
      <Button
        testID="continue-button"
        label={tr("onb.continue")}
        accessibilityLabel={tr("onb.continue")}
        accessibilityState={{ disabled: !valid }}
        disabled={!valid}
        onPress={onContinue}
        style={styles.cta}
      />
      <RestoreBackup
        testID="onboarding-restore"
        quiet
        disabled={saving}
        onBusyChange={setRestoreBusy}
        onRestored={onRestored}
      />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  center: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  content: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  title: { ...type.display, color: t.text, marginBottom: 8 },
  muted: { ...type.body, color: t.textMuted, textAlign: "center" },
  cta: { marginTop: 12 },
  modal: {
    backgroundColor: t.surfaceHigh,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: t.border,
    padding: 20,
    gap: 10,
  },
  tile: {
    width: 132,
    height: 132,
    borderRadius: radius.xl,
    backgroundColor: t.secondarySoft,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  modalTitle: { ...type.title, color: t.text, textAlign: "center" },
}));
