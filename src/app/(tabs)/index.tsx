import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ageOn, formatAge, todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { theme } from "@/theme";

export default function Home() {
  const { baby } = useBaby();
  const { top } = useSafeAreaInsets();
  if (!baby) return null;
  const age = formatAge(ageOn(baby.birth_date, todayISO()));
  return (
    <View style={[styles.screen, { paddingTop: top + 16 }]}>
      <View style={styles.header} testID="home-header">
        <Text style={styles.name}>{baby.name}</Text>
        <View style={styles.pill} testID="age-pill">
          <Text style={styles.pillText}>{age}</Text>
        </View>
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
