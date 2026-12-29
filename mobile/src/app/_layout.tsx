import * as Notifications from "expo-notifications";
import { router, Stack, useIsFocused, useRootNavigationState, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import * as SplashScreen from "expo-splash-screen";
import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, AppState, LogBox, Platform, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { AppLock } from "@/components/AppLock";
import { ConsentPrompt } from "@/components/ConsentPrompt";
import { UpdateRequired } from "@/components/UpdateRequired";
import { t as tr, useLang } from "@/i18n/device";
import { applyThemeOverride, getThemeOverride } from "@/lib/theme-override";
import { BabyContext } from "@/lib/baby-context";
import { useTheme, FONT } from "@/theme";
import { flush as flushFeedback } from "@/lib/feedback-device";
import { syncVaccineReminders, tappedBabyId } from "@/lib/reminders";
import { Baby, DB_NAME, getBabies, initDb } from "@/lib/db";
import { answerUnsentReports, applyStoredConsent, breadcrumb, crashPromptNow, getConsent, reportError, setConsent, traced, track } from "@/lib/monitoring";
import { ACTIVE_KEY, pickActive, upsertBaby } from "@/lib/babies";
import { updateMessage } from "@/lib/remote-config";
import { fetchConfig, isBlocked, storedConfig } from "@/lib/remote-config-device";

SplashScreen.preventAutoHideAsync();
applyThemeOverride(getThemeOverride()); // before the first render, so Dusk/Dawn is right from frame one

// Maestro runs (Metro started with EXPO_PUBLIC_E2E=1): dev-only LogBox toasts cover the bottom of the screen and swallow taps.
if (process.env.EXPO_PUBLIC_E2E) LogBox.ignoreAllLogs();

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/**
 * A tapped vaccine reminder opens that baby's Home. The hook covers a warm tap and a cold start (the response is kept until cleared).
 * Mounted only once the babies are loaded and the navigator exists; every decision clears the response, so it is handled once.
 */
function ReminderTapOpensBaby({ babies, onOpen }: { babies: Baby[]; onOpen: (id: string) => void }) {
  const r = Notifications.useLastNotificationResponse();
  const navReady = !!useRootNavigationState()?.key;
  const handled = useRef<unknown>(null); // guards a re-run before the cleared value reaches the hook
  useEffect(() => {
    if (!navReady || !r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || handled.current === r) return;
    handled.current = r;
    const id = tappedBabyId(r.notification.request.content.data, babies);
    try {
      Notifications.clearLastNotificationResponse(); // also resets the hook value, so nothing replays on re-render or next start
    } catch {}
    if (!id) return;
    onOpen(id);
    track("reminder_opened");
    router.dismissTo("/"); // pops pushed screens/modals back to the existing tabs; navigate would stack a second (tabs)
  }, [r, navReady, babies, onOpen]);
  return null;
}

// TalkBack must not reach a screen that stays visible behind a pop-up route (iOS modals already isolate theirs).
function HideWhenCovered({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return (
    <View collapsable={false} style={{ flex: 1 }} importantForAccessibility={focused ? "auto" : "no-hide-descendants"}>
      {children}
    </View>
  );
}

// DB open/migration failed before Gate mounted: drop the splash, then rethrow to the router error screen.
function onDbError(e: Error): never {
  reportError("db_open", e);
  SplashScreen.hideAsync();
  throw e;
}

// Module level: SQLiteProvider reopens the database when onInit changes identity.
const openDb = (db: SQLiteDatabase) => traced("db_open_migrate", () => initDb(db));

function Gate() {
  const db = useSQLiteContext();
  const [babies, setBabyList] = useState<Baby[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const baby = pickActive(babies, activeId);
  const hasBabies = babies.length > 0;
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(Platform.OS !== "android");
  const reveal = useSharedValue(revealed ? 1 : 0);
  const revealStyle = useAnimatedStyle(() => ({ opacity: reveal.value }));
  const [consent, setConsentState] = useState(getConsent);
  const [config, setConfig] = useState(storedConfig); // stored, so a known block also holds offline
  const [configChecked, setConfigChecked] = useState(false);
  const blocked = isBlocked(config);
  const { tokens: t, isDark } = useTheme();
  const lang = useLang();
  const popup = { presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } } as const;
  // The route pattern only ("day/[date]"): a pathname or params would carry dates and ids.
  const route = useSegments().join("/");
  useEffect(() => {
    breadcrumb(route || "index");
  }, [route]);

  // Root view behind screens/modals: avoids a white flash during transitions in Dusk.
  // Not before the app shows: on Android this view holds the splash picture until then (plugins/withAndroidFullSplash).
  useEffect(() => {
    if (revealed) SystemUI.setBackgroundColorAsync(t.bg).catch(() => {});
  }, [t.bg, revealed]);

  const activate = (id: string) => {
    setActiveId(id);
    try {
      Storage.setItemSync(ACTIVE_KEY, id); // best effort: a kv failure never breaks the UI
    } catch {}
  };
  const setBaby = (b: Baby) => {
    setBabyList((l) => upsertBaby(l, b));
    activate(b.id);
  };
  const setBabies = (list: Baby[]) => {
    setBabyList(list); // pickActive falls back to the first baby when the active one is gone
  };

  useEffect(() => {
    getBabies(db)
      .then((list) => {
        let stored: string | null = null;
        try {
          stored = Storage.getItemSync(ACTIVE_KEY);
        } catch {}
        const b = pickActive(list, stored);
        setBabyList(list);
        setActiveId(b?.id ?? null);
        if (b) syncVaccineReminders(db); // not awaited: keeps the splash fast
      })
      .catch((e) => {
        reportError("db_read", e);
        setFailed(true);
      })
      .finally(() => setLoaded(true));
  }, [db]);

  // Stored choice applied at start; undecided and off collect nothing.
  useEffect(() => {
    if (loaded) applyStoredConsent();
  }, [loaded]);

  // Minimum version: checked at start and whenever the app comes back. A failure keeps the last answer.
  useEffect(() => {
    const check = () =>
      fetchConfig().then((c) => {
        if (c) setConfig(c);
        setConfigChecked(true);
      });
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => sub.remove();
  }, []);

  // After a crash: ask once per start, once the consent prompt is answered. Nothing is sent without a yes.
  // Waits for the version check: an alert would sit above the update screen. The report stays unsent until answered.
  const crashAsked = useRef(false);
  useEffect(() => {
    if (!loaded || !hasBabies || consent === "undecided" || !configChecked || blocked || crashAsked.current) return;
    crashAsked.current = true;
    const tell = () => router.push({ pathname: "/feedback", params: { kind: "problem" } });
    crashPromptNow().then((p) => {
      if (p === "ask-send")
        Alert.alert(
          tr("crash.title"),
          tr("crash.sendBody"),
          [
            { text: tr("crash.send"), onPress: () => answerUnsentReports(true) },
            { text: tr("crash.dontSend"), style: "cancel", onPress: () => answerUnsentReports(false) },
            { text: tr("crash.tell"), onPress: () => { answerUnsentReports(false); tell(); } },
          ],
          { cancelable: true, onDismiss: () => answerUnsentReports(false) },
        );
      else if (p === "tell-us")
        Alert.alert(tr("crash.title"), tr("crash.sentBody"), [
          { text: tr("crash.notNow"), style: "cancel" },
          { text: tr("crash.tell"), onPress: tell },
        ]);
    });
  }, [loaded, hasBabies, consent, configChecked, blocked]);

  // Reminders are a rolling window (next 10 due dates): refresh it whenever the app comes back.
  useEffect(() => {
    if (!hasBabies) return; // not during onboarding
    const sub = AppState.addEventListener("change", (s) => s === "active" && syncVaccineReminders(db));
    return () => sub.remove();
  }, [db, hasBabies]);

  // Feedback outbox: send what is waiting at start and whenever the app comes back (flush guards against overlap and never throws).
  useEffect(() => {
    if (!loaded) return;
    flushFeedback(db);
    const sub = AppState.addEventListener("change", (s) => s === "active" && flushFeedback(db));
    return () => sub.remove();
  }, [db, loaded]);

  useEffect(() => {
    if (!loaded) return;
    SplashScreen.hideAsync();
    // Android: the picture behind stays a little longer, while Home's cards and icons load unseen
    if (Platform.OS === "android") reveal.set(withDelay(500, withTiming(1, { duration: 200 }, () => scheduleOnRN(setRevealed, true))));
  }, [loaded, reveal]);

  if (!loaded) return null;
  const statusBar = <StatusBar style={isDark ? "light" : "dark"} />;
  // Never fall through to onboarding on a read error: saving there would overwrite the existing row.
  if (failed)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: t.bg }}>
        {statusBar}
        <Text style={{ fontFamily: FONT, fontSize: 16, color: t.text, textAlign: "center" }}>
          {tr("root.openError")}
        </Text>
      </View>
    );
  return (
    <BabyContext.Provider value={{ baby, babies, setBaby, setBabies }}>
      {/* Android still sends taps to views at opacity 0: a tap on the splash picture would answer the consent prompt. */}
      <Animated.View style={[{ flex: 1 }, revealStyle]} pointerEvents={revealed ? "auto" : "none"}>
      {statusBar}
      {/* key: remount on language change, since React Compiler caches translated text */}
      {/* TalkBack must not reach the screen behind the consent prompt or update screen (accessibilityViewIsModal is iOS-only). */}
      <View style={{ flex: 1 }} importantForAccessibility={blocked || (baby && consent === "undecided") ? "no-hide-descendants" : "auto"}>
      {/* statusBarStyle: on iOS the screens own the status bar and ignore <StatusBar>; unset, it can follow the phone's theme, not the app's. */}
      <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg }, statusBarStyle: isDark ? "light" : "dark" }} screenLayout={({ children }) => <HideWhenCovered>{children}</HideWhenCovered>}>
        <Stack.Protected guard={!baby}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!!baby}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="day/[date]" />
          <Stack.Screen name="search" />
          <Stack.Screen name="firsts" />
          <Stack.Screen name="doctor-summary" />
          <Stack.Screen name="health-entry" options={popup} />
          <Stack.Screen name="food-entry" options={popup} />
          <Stack.Screen name="growth-entry" options={popup} />
          <Stack.Screen name="share-card" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="book" />
          <Stack.Screen name="add-baby" />
          <Stack.Screen name="edit-baby" />
          <Stack.Screen name="log-vaccine" options={popup} />
          <Stack.Screen name="compose" />
        </Stack.Protected>
      </Stack>
      </View>
      {/* After onboarding (baby exists), so new and updating users alike; AppLock mounts later and covers it. */}
      {baby && consent === "undecided" && !blocked && (
        <ConsentPrompt
          onAnswer={(share) => {
            setConsentState(setConsent(share));
            if (share) track("onboarding_done"); // sent here: onboarding finishes before consent exists
          }}
        />
      )}
      {/* Over the Stack, not instead of it: an open entry keeps its draft. */}
      {blocked && config && <UpdateRequired message={updateMessage(config, lang)} canExport={hasBabies} />}
      {baby && <ReminderTapOpensBaby babies={babies} onOpen={activate} />}
      </Animated.View>
    </BabyContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={openDb} onError={onDbError}>
      <Gate />
      <AppLock />
    </SQLiteProvider>
  );
}
