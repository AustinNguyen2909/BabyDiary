import Storage from "expo-sqlite/kv-store";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatAge, pillAge, todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { theme } from "@/theme";

const KEY = "agePill:adjusted";

export default function Home() {
  const { baby } = useBaby();
  const { top } = useSafeAreaInsets();
  const [showAdjusted, setShowAdjusted] = useState(() => Storage.getItemSync(KEY) === "1");
  if (!baby) return null;
  const { age, adjusted, eligible } = pillAge(baby.birth_date, baby.due_date, showAdjusted, todayISO());
  const text = (adjusted ? "Adjusted: " : "") + formatAge(age);
  const toggle = () => {
    Storage.setItemSync(KEY, showAdjusted ? "0" : "1");
    setShowAdjusted(!showAdjusted);
  };
  return (
    <View style={[styles.screen, { paddingTop: top + 16 }]}>
      <View style={styles.header} testID="home-header">
        <Text style={styles.name}>{baby.name}</Text>
        {eligible ? (
          <Pressable
            style={styles.pill}
            testID="age-pill"
            hitSlop={8}
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={text}
            accessibilityHint={`Double tap to show ${adjusted ? "chronological" : "adjusted"} age`}
          >
            <Text style={styles.pillText}>{text}</Text>
          </Pressable>
        ) : (
          <View style={styles.pill} testID="age-pill">
            <Text style={styles.pillText}>{text}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg, paddingHorizontal: 20 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { flexShrink: 1, fontSize: 28, fontWeight: "700", color: theme.text },
  pill: { backgroundColor: theme.secondary, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 16, color: theme.text },
});
