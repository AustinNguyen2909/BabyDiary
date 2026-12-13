import { Tabs } from "expo-router";

import { theme } from "@/theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.bg },
        tabBarLabelStyle: { fontSize: 16 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home", tabBarButtonTestID: "tab-home" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar", tabBarButtonTestID: "tab-calendar" }} />
    </Tabs>
  );
}
