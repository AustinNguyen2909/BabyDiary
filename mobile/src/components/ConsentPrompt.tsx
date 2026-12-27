import { StyleSheet, Text, View } from "react-native";

import { PopupCard } from "@/components/PopupCard";
import { Button } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { makeStyles, type } from "@/theme";

/** In-tree overlay (not a Modal), so the app lock cover, mounted after it, always sits above. Yes is the primary button (owner's choice); nothing is shared until it is pressed. */
export function ConsentPrompt({ onAnswer }: { onAnswer: (share: boolean) => void }) {
  const styles = useStyles();
  return (
    <View testID="consent-prompt" accessibilityViewIsModal style={styles.cover}>
      {/* tapping outside and Android Back are "Not now": sharing stays off */}
      <PopupCard closeOnOutsideTap onClose={() => onAnswer(false)}>
        <Text accessibilityRole="header" style={styles.title}>{tr("consent.title")}</Text>
        <Text style={styles.body}>{tr("consent.body")}</Text>
        <View style={styles.buttons}>
          <Button testID="consent-yes" label={tr("consent.yes")} accessibilityLabel={tr("consent.yes")} onPress={() => onAnswer(true)} style={styles.btn} />
          <Button testID="consent-no" variant="ghost" label={tr("consent.no")} accessibilityLabel={tr("consent.no")} onPress={() => onAnswer(false)} style={styles.btn} />
        </View>
      </PopupCard>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { ...StyleSheet.absoluteFill, zIndex: 100, elevation: 100 },
  title: { ...type.title, color: t.text, textAlign: "center" },
  body: { ...type.body, color: t.textMuted, textAlign: "center" },
  buttons: { gap: 12, marginTop: 8 },
  btn: { alignSelf: "stretch" },
}));
