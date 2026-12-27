import { router, useNavigation } from "expo-router";
import type { ReactNode } from "react";
import { Keyboard, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BabyMenu } from "@/components/BabyMenu";
import { Icon, IconButton } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, type, useTheme } from "@/theme";

/** Fixed bar above a screen's scroll view; covers the top inset. Tapping it closes the keyboard. */
export function HeaderBar({ children, testID, style }: { children: ReactNode; testID?: string; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const { top } = useSafeAreaInsets();
  return <View testID={testID} onTouchEnd={Keyboard.dismiss} style={[s.bar, { paddingTop: top + 8 }, style]}>{children}</View>;
}

/** The four tabs: the baby menu takes the free width; `children` sits under the name, `right` holds the screen's icons. */
export function TabHeader({ children, right, testID }: { children?: ReactNode; right?: ReactNode; testID?: string }) {
  const s = useStyles();
  return (
    <HeaderBar testID={testID}>
      <View style={s.name}>
        <BabyMenu />
        {children}
      </View>
      {right && <View style={s.actions}>{right}</View>}
    </HeaderBar>
  );
}

/** Pushed screens: back, centred one-line title, optional right slot. */
export function Header({ title, backTestID, titleTestID, right }: { title: string; backTestID: string; titleTestID?: string; right?: ReactNode }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const navigation = useNavigation();
  return (
    <HeaderBar style={s.edge}>
      <View style={s.side}>
        <IconButton testID={backTestID} accessibilityLabel={tr("common.back")} onPress={() => navigation.isFocused() && router.back()} style={s.back}>
          <Icon name="chevronLeft" size={20} color={t.text} />
        </IconButton>
      </View>
      <Text testID={titleTestID} accessibilityRole="header" numberOfLines={1} style={s.title}>{title}</Text>
      <View style={s.side}>{right}</View>
    </HeaderBar>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingBottom: 8, backgroundColor: t.bg },
  name: { flex: 1, alignItems: "flex-start" },
  // hitSlop is clipped to the parent, so the slots hold the whole 48 pt touch area around the 32 pt circle
  actions: { flexDirection: "row", alignItems: "center", gap: 16, height: 48, paddingHorizontal: 8, marginRight: -8 }, // gap: touch areas don't overlap
  edge: { paddingHorizontal: 12 }, // 12 + the 8 inside the slot lines the circle up with the content at 20
  side: { width: 48, height: 48, alignItems: "center", justifyContent: "center" }, // same on both sides keeps the title centred
  back: { backgroundColor: t.surface },
  title: { ...type.section, flex: 1, textAlign: "center", color: t.text },
}));
