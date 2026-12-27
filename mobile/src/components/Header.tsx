import { router } from "expo-router";
import type { ReactNode } from "react";
import { Keyboard, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BabyMenu } from "@/components/BabyMenu";
import { Icon } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, radius, type, useTheme } from "@/theme";

/** Fixed bar above a screen's scroll view; covers the top inset. Tapping it closes the keyboard. */
export function HeaderBar({ children, testID }: { children: ReactNode; testID?: string }) {
  const s = useStyles();
  const { top } = useSafeAreaInsets();
  return <View testID={testID} onTouchEnd={Keyboard.dismiss} style={[s.bar, { paddingTop: top + 8 }]}>{children}</View>;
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
      {right}
    </HeaderBar>
  );
}

/** Pushed screens: back, centred one-line title, optional right slot. */
export function Header({ title, backTestID, titleTestID, right }: { title: string; backTestID: string; titleTestID?: string; right?: ReactNode }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  return (
    <HeaderBar>
      <View style={s.side}>
        <Pressable testID={backTestID} accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={s.back}>
          <Icon name="chevronLeft" size={20} color={t.text} />
        </Pressable>
      </View>
      <Text testID={titleTestID} accessibilityRole="header" numberOfLines={1} style={s.title}>{title}</Text>
      <View style={s.side}>{right}</View>
    </HeaderBar>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, paddingBottom: 8, backgroundColor: t.bg },
  name: { flex: 1, alignItems: "flex-start" },
  side: { width: 48 }, // same width on both sides keeps the title centred
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.section, flex: 1, textAlign: "center", color: t.text },
}));
