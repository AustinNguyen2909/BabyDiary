import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, type } from "@/theme";

/** In-tree overlay (not a Modal), so the app lock cover, mounted after it, always sits above. Two equal buttons; nothing pre-selected. */
export function ConsentPrompt({ onAnswer }: { onAnswer: (share: boolean) => void }) {
  const styles = useStyles();
  return (
    <View testID="consent-prompt" accessibilityViewIsModal style={styles.cover}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>{tr("consent.title")}</Text>
        <Text style={styles.body}>{tr("consent.body")}</Text>
        <View style={styles.buttons}>
          <Button testID="consent-yes" variant="ghost" label={tr("consent.yes")} accessibilityLabel={tr("consent.yes")} onPress={() => onAnswer(true)} style={styles.btn} />
          <Button testID="consent-no" variant="ghost" label={tr("consent.no")} accessibilityLabel={tr("consent.no")} onPress={() => onAnswer(false)} style={styles.btn} />
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { ...StyleSheet.absoluteFill, zIndex: 100, elevation: 100, backgroundColor: t.bg },
  content: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 32, paddingVertical: 64, gap: 16 }, // vertical padding clears the system bars
  title: { ...type.display, color: t.text, textAlign: "center" },
  body: { ...type.body, color: t.textMuted, textAlign: "center" },
  buttons: { gap: 12, marginTop: 8 },
  btn: { alignSelf: "stretch" },
}));
