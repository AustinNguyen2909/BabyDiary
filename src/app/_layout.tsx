import * as Notifications from "expo-notifications";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import * as SplashScreen from "expo-splash-screen";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";
import { LogBox, Text, View } from "react-native";

import { t as tr } from "@/i18n/device";
import { applyThemeOverride, getThemeOverride } from "@/lib/theme-override";
import { BabyContext } from "@/lib/baby-context";
import { useTheme, FONT } from "@/theme";
import { syncVaccineReminders } from "@/lib/reminders";
import { Baby, DB_NAME, getBaby, initDb } from "@/lib/db";

SplashScreen.preventAutoHideAsync();
applyThemeOverride(getThemeOverride()); // before the first render, so Dusk/Dawn is right from frame one

// shortcut: tap opens the app at its last screen; deep-link to Home when other screens exist
// Maestro runs (Metro started with EXPO_PUBLIC_E2E=1): dev-only LogBox toasts cover the bottom of the screen and swallow taps.
if (process.env.EXPO_PUBLIC_E2E) LogBox.ignoreAllLogs();

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

// DB open/migration failed before Gate mounted: drop the splash, then rethrow to the router error screen.
function onDbError(e: Error): never {
  SplashScreen.hideAsync();
  throw e;
}

function Gate() {
  const db = useSQLiteContext();
  const [baby, setBaby] = useState<Baby | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const { tokens: t, isDark } = useTheme();

  // Root view behind screens/modals: avoids a white flash during transitions in Dusk.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(t.bg).catch(() => {});
  }, [t.bg]);

  useEffect(() => {
    getBaby(db)
      .then((b) => {
        setBaby(b);
        if (b) syncVaccineReminders(db, b); // not awaited: keeps the splash fast
      })
      .catch(() => setFailed(true))
      .finally(() => setLoaded(true));
  }, [db]);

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
    <BabyContext.Provider value={{ baby, setBaby }}>
      {statusBar}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
        <Stack.Protected guard={!baby}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!!baby}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="day/[date]" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="log-vaccine" options={{ presentation: "modal" }} />
          <Stack.Screen name="compose" options={{ presentation: "modal" }} />
        </Stack.Protected>
      </Stack>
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
