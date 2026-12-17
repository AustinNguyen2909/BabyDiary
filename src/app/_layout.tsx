import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import * as SplashScreen from "expo-splash-screen";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { AppState, LogBox, Text, View } from "react-native";

import { t as tr, useLang } from "@/i18n/device";
import { applyThemeOverride, getThemeOverride } from "@/lib/theme-override";
import { BabyContext } from "@/lib/baby-context";
import { useTheme, FONT } from "@/theme";
import { syncVaccineReminders } from "@/lib/reminders";
import { Baby, DB_NAME, getBabies, initDb } from "@/lib/db";
import { ACTIVE_KEY, pickActive, upsertBaby } from "@/lib/babies";

SplashScreen.preventAutoHideAsync();
applyThemeOverride(getThemeOverride()); // before the first render, so Dusk/Dawn is right from frame one

// Maestro runs (Metro started with EXPO_PUBLIC_E2E=1): dev-only LogBox toasts cover the bottom of the screen and swallow taps.
if (process.env.EXPO_PUBLIC_E2E) LogBox.ignoreAllLogs();

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** A tapped vaccine reminder opens Home, where the banner's Log Done is. */
function ReminderTapOpensHome() {
  const r = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!r || r.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || !r.notification.request.identifier.startsWith("vaccine-")) return;
    router.dismissTo("/"); // pops pushed screens/modals back to the existing tabs; navigate would stack a second (tabs)
    try {
      Notifications.clearLastNotificationResponse(); // so a cold start doesn't replay an old tap
    } catch {}
  }, [r]);
  return null;
}

// DB open/migration failed before Gate mounted: drop the splash, then rethrow to the router error screen.
function onDbError(e: Error): never {
  SplashScreen.hideAsync();
  throw e;
}

function Gate() {
  const db = useSQLiteContext();
  const [babies, setBabyList] = useState<Baby[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const baby = pickActive(babies, activeId);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const { tokens: t, isDark } = useTheme();
  const lang = useLang();

  // Root view behind screens/modals: avoids a white flash during transitions in Dusk.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.bg).catch(() => {});
  }, [t.bg]);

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
    setBabyList(list);
    if (list[0]) activate(list[0].id);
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
        if (b) syncVaccineReminders(db, b); // not awaited: keeps the splash fast
      })
      .catch(() => setFailed(true))
      .finally(() => setLoaded(true));
  }, [db]);

  // Reminders are a rolling window (next 10 due dates): refresh it whenever the app comes back.
  useEffect(() => {
    if (!baby) return;
    const sub = AppState.addEventListener("change", (s) => s === "active" && syncVaccineReminders(db, baby));
    return () => sub.remove();
  }, [db, baby]);

  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);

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
      {statusBar}
      {/* key: remount on language change, since React Compiler caches translated text */}
      <Stack key={lang} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Protected guard={!baby}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!!baby}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="day/[date]" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="book" />
          <Stack.Screen name="add-baby" />
          <Stack.Screen name="log-vaccine" options={{ presentation: "modal" }} />
          <Stack.Screen name="compose" options={{ presentation: "modal" }} />
        </Stack.Protected>
      </Stack>
      {baby && <ReminderTapOpensHome />}
    </BabyContext.Provider>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={initDb} onError={onDbError}>
      <Gate />
    </SQLiteProvider>
  );
}
