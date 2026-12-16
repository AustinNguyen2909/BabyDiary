import { router, Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Animated from "react-native-reanimated";

import { Icon, usePressFeedback } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, radius, useTheme, FONT } from "@/theme";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const TABS = {
  index: { label: "tab.home", icon: "home", testID: "tab-home" },
  calendar: { label: "tab.calendar", icon: "calendar", testID: "tab-calendar" },
} as const;

// Floating capsule: Home · centered Quick Add · Calendar (DESIGN.md §5.2).
function TabBar({ state, emitter, navigateToTab }: TabBarProps) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const press = usePressFeedback();
  const tab = (i: number) => {
    const route = state.routes[i];
    const meta = TABS[route.name as keyof typeof TABS];
    const active = state.index === i;
    const color = active ? t.primary : t.textMuted;
    return (
      <Pressable
        key={route.key}
        testID={meta.testID}
        accessibilityRole="tab"
        accessibilityLabel={tr(meta.label)}
        accessibilityState={{ selected: active }}
        onPress={() => {
          const e = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!active && !e.defaultPrevented) navigateToTab(route.key);
        }}
        style={s.tab}
      >
        <Icon name={meta.icon} size={22} color={color} />
        <Text style={[s.label, { color }]}>{tr(meta.label)}</Text>
      </Pressable>
    );
  };
  return (
    <View style={[s.wrap, { paddingBottom: bottom + 8 }]}>
      <View style={s.bar}>
        {tab(0)}
        <AnimatedPressable testID="tab-add" accessibilityRole="button" accessibilityLabel={tr("tab.add")} onPress={() => router.push("/compose")} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[s.add, press.style]}>
          <Icon name="plus" size={26} color={t.onPrimary} />
        </AnimatedPressable>
        {tab(1)}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { tokens: t } = useTheme();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
        <Tabs.Screen name="index" options={{ title: tr("tab.home") }} />
        <Tabs.Screen name="calendar" options={{ title: tr("tab.calendar") }} />
      </Tabs>
      {/* Scrolled content must not show through the transparent status bar */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: top, backgroundColor: t.bg }} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { backgroundColor: t.bg, paddingHorizontal: 20, paddingTop: 16 },
  bar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-around", minHeight: 64, paddingHorizontal: 8,
    borderRadius: radius.pill, backgroundColor: t.surfaceHigh, borderWidth: 1, borderColor: t.border,
    shadowColor: t.shadow, shadowOpacity: t.shadowOpacity * 2, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: t.shadowOpacity ? 4 : 0,
  },
  tab: { minHeight: 48, minWidth: 92, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontFamily: FONT, fontSize: 12, fontWeight: "600" },
  add: {
    width: 56, height: 56, borderRadius: radius.pill, backgroundColor: t.primary, alignItems: "center", justifyContent: "center", marginTop: -24,
    shadowColor: t.shadow, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
}));
