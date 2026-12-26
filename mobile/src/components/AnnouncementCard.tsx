import { Text, View } from "react-native";

import { Button, Icon } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

/** The server's announcement, as plain text. */
export function AnnouncementCard({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const styles = useStyles();
  const { tokens: t } = useTheme();
  return (
    <View style={styles.card} testID="announcement-card">
      <View style={styles.head}>
        <View style={styles.well}>
          <Icon name="bell" size={20} color={t.secondary} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} accessibilityRole="header">{tr("announcement.title")}</Text>
          <Text style={styles.body}>{text}</Text>
        </View>
      </View>
      <Button testID="announcement-dismiss" variant="quiet" label={tr("announcement.dismiss")} accessibilityLabel={tr("announcement.dismiss")} onPress={onDismiss} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, borderRadius: radius.lg, marginTop: 16, padding: 16, gap: 8, ...cardShadow(t) },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 4 },
  well: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: t.secondarySoft, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 2 },
  title: { ...type.body, fontWeight: "700", color: t.text },
  body: { ...type.body, color: t.textMuted },
}));
