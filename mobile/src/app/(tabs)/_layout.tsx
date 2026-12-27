import { Tabs, useSegments } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { View } from "react-native";

import { AddMenu } from "@/components/AddMenu";
import { TabBar } from "@/components/TabBar";
import { t as tr } from "@/i18n/device";
import type { State } from "@/lib/add-menu";
import { useBaby } from "@/lib/baby-context";
import { useTheme } from "@/theme";

export default function TabsLayout() {
  const { tokens: t } = useTheme();
  const root = useRef<ComponentRef<typeof View>>(null);
  const [plus, setPlus] = useState<{ x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<State>("closed");
  // Anything else that moves the user (another tab, a screen on top, a reminder for another baby) closes the menu.
  const where = `${useSegments().join("/")} ${useBaby().baby?.id}`;
  const [seen, setSeen] = useState(where);
  if (seen !== where) {
    setSeen(where);
    setMenu("closed");
  }
  return (
    <View ref={root} collapsable={false} style={{ flex: 1 }}>
      <View collapsable={false} style={{ flex: 1 }} importantForAccessibility={menu === "closed" ? "auto" : "no-hide-descendants"}>
        <Tabs tabBar={(p) => <TabBar {...p} root={root} onPlus={setPlus} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
          <Tabs.Screen name="index" options={{ title: tr("tab.home") }} />
          <Tabs.Screen name="calendar" options={{ title: tr("tab.calendar") }} />
          <Tabs.Screen name="health" options={{ title: tr("home.health") }} />
          <Tabs.Screen name="settings" options={{ title: tr("home.settings") }} />
        </Tabs>
      </View>
      {plus && <AddMenu plus={plus} state={menu} onChange={setMenu} />}
    </View>
  );
}
