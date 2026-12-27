import type { Tabs } from "expo-router";
import { useRef, type ComponentProps, type ComponentRef, type RefObject } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, radius, useTheme, FONT } from "@/theme";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const TABS = {
  index: { label: "tab.home", icon: "home", testID: "tab-home" },
  calendar: { label: "tab.calendar", icon: "calendar", testID: "tab-calendar" },
  health: { label: "home.health", icon: "health", testID: "tab-health" },
  settings: { label: "home.settings", icon: "settings", testID: "tab-settings" },
} as const;

const HEIGHT = 64;
const GAP = 8; // under the capsule, above the bottom inset

/** Bottom padding for a tab's scroll view: the capsule, the raised + (8 above it) and a little air. */
export function useTabBarSpace() {
  const { bottom } = useSafeAreaInsets();
  return bottom + GAP + HEIGHT + 16;
}

// Floating capsule over the content: Home · Calendar · Quick Add · Health · Settings (DESIGN.md §5.2).
// The + itself is drawn by AddMenu, above its scrim; here is its empty place, reported relative to `root`.
export function TabBar({ state, emitter, navigateToTab, root, onPlus }: TabBarProps & { root: RefObject<ComponentRef<typeof View> | null>; onPlus: (centre: { x: number; y: number }) => void }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const plus = useRef<ComponentRef<typeof View>>(null);
  const measure = () => {
    if (root.current) plus.current?.measureLayout(root.current, (x, y, w, h) => onPlus({ x: x + w / 2, y: y + h / 2 }));
  };
  const tab = (name: keyof typeof TABS) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return null;
    const meta = TABS[name];
    const active = state.routes[state.index].name === name;
    const color = active ? t.primary : t.textMuted;
    return (
      <Pressable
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
        <Text style={[s.label, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{tr(meta.label)}</Text>
      </Pressable>
    );
  };
  return (
    <View pointerEvents="box-none" onLayout={measure} style={[s.wrap, { paddingBottom: bottom + GAP }]}>
      <View style={s.bar}>
        {tab("index")}
        {tab("calendar")}
        <View style={s.slot}>
          <View ref={plus} collapsable={false} style={s.plus} />
        </View>
        {tab("health")}
        {tab("settings")}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: 8 },
  bar: {
    flexDirection: "row", alignItems: "center", minHeight: HEIGHT, paddingHorizontal: 8,
    borderRadius: radius.pill, backgroundColor: t.surfaceHigh, borderWidth: 1, borderColor: t.border,
    shadowColor: t.shadow, shadowOpacity: t.shadowOpacity * 2, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: t.shadowOpacity ? 4 : 0,
  },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  slot: { flex: 1, alignItems: "center" },
  label: { fontFamily: FONT, fontSize: 12, fontWeight: "600" },
  plus: { width: 56, height: 56, marginTop: -24 },
}));
