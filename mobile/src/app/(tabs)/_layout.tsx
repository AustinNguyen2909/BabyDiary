import { Tabs } from "expo-router";

import { TabBar } from "@/components/TabBar";
import { t as tr } from "@/i18n/device";
import { useTheme } from "@/theme";

export default function TabsLayout() {
  const { tokens: t } = useTheme();
  return (
    <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" options={{ title: tr("tab.home") }} />
      <Tabs.Screen name="calendar" options={{ title: tr("tab.calendar") }} />
      <Tabs.Screen name="health" options={{ title: tr("home.health") }} />
      <Tabs.Screen name="settings" options={{ title: tr("home.settings") }} />
    </Tabs>
  );
}
