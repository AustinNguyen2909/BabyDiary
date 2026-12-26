import { Image } from "expo-image";
import { router, useIsFocused } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";

import { AnnouncementCard } from "@/components/AnnouncementCard";
import { BackupCard } from "@/components/BackupCard";
import { MemoryCards } from "@/components/MemoryCards";
import { Button, Chevron, Chip, Icon } from "@/components/ui";
import { fmtDate, lang, t as tr } from "@/i18n/device";
import { currentWeek, daysBetween, formatAge, pillAge, todayISO } from "@/lib/age";
import { backupDue, SNOOZED_KEY, type BackupDue } from "@/lib/backup-reminder";
import { babyKey, readBabyKey } from "@/lib/babies";
import { useBaby } from "@/lib/baby-context";
import { formatDuration } from "@/lib/compose";
import { CATEGORY_LABELS, getDoneVaccineIds, latestEntry, type Entry } from "@/lib/db";
import { photoUri } from "@/lib/photos";
import { announcement, dismissAnnouncement } from "@/lib/remote-config";
import { storedConfig } from "@/lib/remote-config-device";
import { bannerGroup, scheduleFor } from "@/lib/vaccines";
import { weekContent, type FocusCard } from "@/lib/weeks";
import { cardShadow, catColor, makeStyles, radius, tint, type, useTheme, FONT } from "@/theme";

const KEY = "agePill:adjusted";

export default function HomeRoute() {
  const { baby } = useBaby();
  return baby ? <Home key={baby.id} /> : null; // remount per baby: never one frame of the previous baby's data
}

function Home() {
  const { baby, babies, setBaby } = useBaby();
  const [switching, setSwitching] = useState(false);
  const db = useSQLiteContext();
  const { top } = useSafeAreaInsets();
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const reduce = useReducedMotion();
  const [doneIds, setDoneIds] = useState<Set<string> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [showAdjusted, setShowAdjusted] = useState(() => !!baby && readBabyKey(Storage, KEY, baby.id) === "1");
  const [recent, setRecent] = useState<Entry | null>(null);
  const [backup, setBackup] = useState<BackupDue | null>(null);
  const [news, setNews] = useState<ReturnType<typeof announcement>>(null);
  const focused = useIsFocused();
  const [resumed, setResumed] = useState(0); // bumps when the app returns to the foreground, so "today" isn't yesterday's
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && setResumed((n) => n + 1));
    return () => sub.remove();
  }, []);
  // Runs on mount too: after onboarding's guard flip the tabs never get a focus event, so useFocusEffect alone misses the first load.
  const babyId = baby?.id;
  useEffect(() => {
    if (!babyId) return;
    let cancelled = false;
    getDoneVaccineIds(db, babyId)
      .then((ids) => !cancelled && setDoneIds(ids))
      .catch(() => {}); // no banner if the read fails: better than showing logged doses
    latestEntry(db, babyId)
      .then((e) => !cancelled && setRecent(e))
      .catch(() => {});
    backupDue(db, Storage)
      .then((b) => !cancelled && setBackup(b))
      .catch(() => !cancelled && setBackup(null)); // a failed read = no card
    // shortcut: reads the stored config only, so a new announcement shows one Home refresh after its fetch; subscribe to the fetch if that's too late.
    Promise.resolve().then(() => !cancelled && setNews(announcement(storedConfig(), Storage, lang))); // async: the lint rule bans setState in the effect body
    return () => {
      cancelled = true;
    };
  }, [db, babyId, focused, resumed]);
  if (!baby) return null;
  const today = todayISO();
  const { age, adjusted, eligible } = pillAge(baby.birth_date, baby.due_date, showAdjusted, today);
  const text = adjusted ? tr("age.adjusted", { age: formatAge(age, lang) }) : formatAge(age, lang);
  const date = (iso: string) => fmtDate(iso, { year: "numeric", month: "long", day: "numeric" });
  const toggle = () => {
    Storage.setItemSync(babyKey(KEY, baby.id), showAdjusted ? "0" : "1");
    setShowAdjusted(!showAdjusted);
  };
  const hideBackup = () => {
    setBackup(null);
    setResumed((n) => n + 1); // closing the share sheet may have started a read before the export date was saved: re-reading cancels it
  };
  const week = currentWeek(adjusted ? baby.due_date! : baby.birth_date, today);
  const content = weekContent(week, lang);
  const key = (c: FocusCard) => `dismissed:${week}:${c.id}`; // old key; per-baby via babyKey/readBabyKey
  const cards = content?.focusCards.filter((c) => !dismissed.includes(key(c)) && readBabyKey(Storage, key(c), baby.id) !== "1") ?? [];
  const dismiss = (c: FocusCard) => {
    Storage.setItemSync(babyKey(key(c), baby.id), "1");
    setDismissed((d) => [...d, key(c)]); // state, not just kv-store, so React Compiler sees the change
    setOpen(null);
  };
  const schedule = scheduleFor(baby.country, lang);
  const vaccine = schedule && doneIds && bannerGroup(baby.birth_date, schedule.items, doneIds, today);
  const days = vaccine ? daysBetween(today, vaccine.dueDate) : 0;
  const recentPhoto = recent?.photos[0];
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: top + 16, paddingBottom: 32, paddingHorizontal: 20 }}>
      <View style={styles.header} testID="home-header">
        <View style={styles.headerText}>
          {babies.length > 1 ? (
            <Pressable
              testID="baby-switch"
              style={styles.switch}
              onPress={() => setSwitching(!switching)}
              accessibilityRole="button"
              accessibilityLabel={baby.name}
              accessibilityHint={tr("home.switchHint")}
              accessibilityState={{ expanded: switching }}
            >
              <Text style={styles.name}>{baby.name}</Text>
              <Chevron open={switching} color={t.textMuted} />
            </Pressable>
          ) : (
            <Text style={styles.name}>{baby.name}</Text>
          )}
          {eligible ? (
            <Pressable
              style={styles.pill}
              testID="age-pill"
              hitSlop={8}
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={text}
              accessibilityHint={tr(adjusted ? "home.ageHintChronological" : "home.ageHintAdjusted")}
            >
              <Text style={styles.pillText}>{text}</Text>
              <Icon name="swap" size={14} color={t.onSecondarySoft} />
            </Pressable>
          ) : (
            <View style={styles.pill} testID="age-pill">
              <Text style={styles.pillText}>{text}</Text>
            </View>
          )}
        </View>
        <Pressable
          testID="open-health"
          accessibilityRole="button"
          accessibilityLabel={tr("home.health")}
          hitSlop={8}
          onPress={() => router.push("/health")}
          style={styles.iconButton}
        >
          <Icon name="health" color={t.text} />
        </Pressable>
        <Pressable
          testID="open-settings"
          accessibilityRole="button"
          accessibilityLabel={tr("home.settings")}
          hitSlop={8}
          onPress={() => router.push("/settings")}
          style={styles.iconButton}
        >
          <Icon name="settings" color={t.text} />
        </Pressable>
      </View>
      {switching && (
        <View style={styles.options}>
          {babies.map((b, i) => (
            <Chip
              key={b.id}
              testID={`baby-option-${i}`}
              label={b.name}
              accessibilityLabel={b.name}
              selected={b.id === baby.id}
              onPress={() => {
                if (b.id !== baby.id) setBaby(b);
                setSwitching(false);
              }}
            />
          ))}
        </View>
      )}
      {vaccine && (
        <View style={styles.banner} testID="vaccine-banner">
          <View style={styles.bannerWell}>
            <Icon name="syringe" size={20} color={t.alert} />
          </View>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>{tr(vaccine.overdue ? "home.vaccinesCatchUp" : "home.vaccinesSoon")}</Text>
            <Text style={styles.bannerSub}>{vaccine.items.map((i) => i.name).join(", ")}</Text>
            <Text style={styles.bannerDue}>
              {vaccine.overdue ? tr("home.recommendedFrom", { date: date(vaccine.dueDate) }) : days === 0 ? tr("home.dueToday") : tr("home.dueIn", { count: days })}
            </Text>
          </View>
          <Button
            testID="log-done-button"
            variant="alert"
            compact
            label={tr("home.logDone")}
            accessibilityLabel={tr("home.logDone")}
            onPress={() => router.push({ pathname: "/log-vaccine", params: { ids: vaccine.items.map((i) => i.id).join(",") } })}
          />
        </View>
      )}
      {news && (
        <AnnouncementCard
          text={news.text}
          onDismiss={() => {
            dismissAnnouncement(Storage, news.id);
            setNews(null);
          }}
        />
      )}
      <MemoryCards key={baby.id} babyId={baby.id} name={baby.name} birth={baby.birth_date} today={today} refresh={`${focused}:${resumed}`} />
      {baby.show_leaps && content && (
        <View style={[styles.card, styles.phase]} testID="phase-card">
          <Text style={[styles.eyebrow, { color: t.secondary }]}>{tr("home.phaseEyebrow", { week })}</Text>
          <Text style={styles.phaseTitle}>{content.phase.title}</Text>
          <Text style={styles.muted}>{content.phase.summary}</Text>
          {phaseOpen && (
            <Animated.View entering={FadeIn.duration(reduce ? 150 : 220)} style={styles.phaseBody}>
              <Text style={styles.eyebrow}>{tr("home.noticeHeading")}</Text>
              {content.phase.notice.map((n) => (
                <Bullet key={n} text={n} color={t.secondary} />
              ))}
              <Text style={[styles.eyebrow, { marginTop: 8 }]}>{tr("home.supportHeading")}</Text>
              {content.phase.support.map((n) => (
                <Bullet key={n} text={n} color={t.primary} />
              ))}
            </Animated.View>
          )}
          <Pressable
            testID="phase-toggle"
            style={styles.toggle}
            onPress={() => setPhaseOpen(!phaseOpen)}
            accessibilityRole="button"
            accessibilityState={{ expanded: phaseOpen }}
          >
            <Text style={styles.toggleText}>{tr(phaseOpen ? "home.hideDetails" : "home.showDetails")}</Text>
            <Chevron open={phaseOpen} color={t.textMuted} />
          </Pressable>
        </View>
      )}
      {cards.length > 0 && (
        <View>
          <Text style={styles.section}>{tr("home.focusSection")}</Text>
          {cards.map((c) => {
            const expanded = open === c.id;
            const f = FOCUS[c.category];
            const color = t[f.color];
            return (
              <View key={c.id} style={[styles.card, styles.focus]}>
                <Pressable
                  testID={`focus-card-${c.id}`}
                  onPress={() => setOpen(expanded ? null : c.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  style={styles.focusHead}
                >
                  <View style={[styles.well, { backgroundColor: tint(color) }]}>
                    <Icon name={f.icon} size={20} color={color} />
                  </View>
                  <View style={styles.focusText}>
                    <Text style={[styles.kicker, { color }]}>{tr(f.label)}</Text>
                    <Text style={styles.focusTitle}>{c.title}</Text>
                    <Text style={styles.muted} numberOfLines={expanded ? undefined : 2}>{c.preview}</Text>
                  </View>
                  <Chevron open={expanded} color={t.textMuted} />
                </Pressable>
                {expanded && (
                  <Animated.View entering={FadeIn.duration(reduce ? 150 : 220)} style={styles.focusBody}>
                    <Text style={styles.detail}>{c.detail}</Text>
                    <Pressable testID={`dismiss-${c.id}`} style={styles.hide} onPress={() => dismiss(c)} accessibilityRole="button">
                      <Text style={styles.hideText}>{tr("home.hideWeek")}</Text>
                    </Pressable>
                  </Animated.View>
                )}
              </View>
            );
          })}
        </View>
      )}
      {backup && (
        <BackupCard
          due={backup}
          onDone={hideBackup}
          onLater={() => {
            Storage.setItemSync(SNOOZED_KEY, todayISO());
            hideBackup();
          }}
        />
      )}
      <View testID="recent-memory-section">
        <View style={styles.sectionRow}>
          <Text style={styles.section}>{tr("home.recentMemory")}</Text>
          {recent && <Text style={styles.sectionMeta}>{date(recent.date)}</Text>}
        </View>
        <View style={[styles.card, styles.memory]}>
          {recent && (
            <Pressable
              testID="recent-memory"
              onPress={() => router.push({ pathname: "/compose", params: { id: recent.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${tr("home.recentMemory")}, ${date(recent.date)}${recent.note ? `, ${recent.note}` : ""}${recent.audio ? `, ${tr("common.voiceNote")}` : ""}`} // the label replaces the card text for VoiceOver, so it must carry the note
            >
              {recentPhoto && (
                <View>
                  <Image source={{ uri: photoUri(recentPhoto) }} style={styles.memoryPhoto} accessibilityLabel={tr("home.memoryPhoto")} />
                  <View style={[StyleSheet.absoluteFill, styles.dim]} />
                  <View style={styles.photoPill}>
                    <View style={[styles.dot, { backgroundColor: catColor(t, recent.category) }]} />
                    <Text style={styles.photoPillText}>{tr(CATEGORY_LABELS[recent.category])}</Text>
                  </View>
                </View>
              )}
              {(!!recent.note || recent.audio) && (
                <View style={styles.memoryBody}>
                  {!!recent.note && <Text style={styles.body} numberOfLines={2}>{recent.note}</Text>}
                  {recent.audio && (
                    <View testID="recent-voice" style={styles.voice}>
                      <Icon name="mic" size={18} color={t.primary} />
                      <Text style={styles.voiceText}>{tr("home.voiceNote", { duration: formatDuration(recent.audio.duration_ms) })}</Text>
                    </View>
                  )}
                </View>
              )}
            </Pressable>
          )}
          <View style={styles.memoryAdd}>
            <Button
              testID="add-entry"
              variant="soft"
              icon="plus"
              label={tr("home.addToday")}
              accessibilityLabel={tr("home.addToday")}
              onPress={() => router.push("/compose")}
            />
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const FOCUS = {
  safety_care: { label: "home.focusSafety", icon: "shield", color: "catMilestone" },
  play_connection: { label: "home.focusPlay", icon: "smile", color: "catDiary" },
  health_routine: { label: "home.focusHealth", icon: "heart", color: "catHealth" },
} as const;

function Bullet({ text, color }: { text: string; color: string }) {
  const styles = useStyles();
  return (
    <View style={styles.bullet}>
      <View style={[styles.bulletDot, { backgroundColor: color }]} />
      <Text style={styles.body}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerText: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  switch: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 },
  name: { ...type.display, color: t.text, flexShrink: 1 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: t.secondarySoft },
  pillText: { ...type.num, fontSize: 13, fontWeight: "600", color: t.onSecondarySoft },
  iconButton: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  card: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: radius.lg, marginTop: 16, ...cardShadow(t) },
  banner: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24, padding: 16, borderRadius: radius.lg, borderWidth: 1, borderColor: t.alertBorder, backgroundColor: t.alertSurface },
  bannerWell: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: t.alertWell, alignItems: "center", justifyContent: "center" },
  bannerText: { flex: 1, gap: 2 },
  bannerTitle: { fontFamily: FONT, fontSize: 15, fontWeight: "700", lineHeight: 20, color: t.text },
  bannerSub: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  bannerDue: { ...type.num, fontSize: 13, fontWeight: "600", lineHeight: 18, color: t.alert },
  phase: { padding: 20, paddingBottom: 0, gap: 6, marginTop: 24, overflow: "hidden" },
  eyebrow: { ...type.eyebrow, color: t.textMuted },
  phaseTitle: { fontFamily: FONT, fontSize: 20, fontWeight: "700", lineHeight: 26, letterSpacing: -0.2, color: t.text },
  phaseBody: { gap: 8, marginTop: 10 },
  bullet: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingRight: 8 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  toggle: { minHeight: 48, marginTop: 14, marginHorizontal: -20, paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: t.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  toggleText: { ...type.caption, fontWeight: "600", color: t.text, flexShrink: 1 },
  section: { ...type.section, color: t.text, marginTop: 28 },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  sectionMeta: { ...type.num, fontSize: 13, color: t.textMuted },
  focus: { padding: 16, marginTop: 12 },
  focusHead: { flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 48 },
  well: { width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  focusText: { flex: 1, gap: 2 },
  kicker: { ...type.eyebrow, fontSize: 11 },
  focusTitle: { fontFamily: FONT, fontSize: 16, fontWeight: "700", lineHeight: 22, color: t.text },
  focusBody: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: t.border, gap: 12 },
  detail: { fontFamily: FONT, fontSize: 15, lineHeight: 22, color: t.textMuted },
  hide: { alignSelf: "flex-end", minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, justifyContent: "center" },
  hideText: { fontFamily: FONT, fontSize: 13, fontWeight: "600", color: t.textMuted },
  muted: { ...type.body, color: t.textMuted },
  body: { ...type.body, color: t.text, flexShrink: 1 },
  memory: { marginTop: 12, overflow: "hidden" },
  memoryPhoto: { width: "100%", height: 176 },
  dim: { backgroundColor: t.photoDim },
  photoPill: { position: "absolute", left: 12, bottom: 12, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: t.scrim },
  photoPillText: { fontFamily: FONT, fontSize: 12, fontWeight: "600", color: t.onScrim },
  dot: { width: 8, height: 8, borderRadius: 4 },
  memoryBody: { padding: 16, paddingBottom: 0, gap: 14 },
  voice: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, alignSelf: "flex-start" },
  voiceText: { ...type.num, ...type.caption, color: t.text },
  memoryAdd: { padding: 16 },
}));
