import { Text, View } from "react-native";

import { Button, Hint, Icon } from "@/components/ui";
import { fmtDate, t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import type { BackupDue } from "@/lib/backup-reminder";
import { useExport } from "@/lib/use-export";
import { cardShadow, makeStyles, radius, type, useTheme } from "@/theme";

/** One quiet nudge to export. Says "export", never "backed up": the share sheet can't tell us the file was saved. */
export function BackupCard({ due, onDone, onLater }: { due: BackupDue; onDone: () => void; onLater: () => void }) {
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const { exporting, exportError, exportLabel, doExport } = useExport(onDone);
  const body = due.lastExport
    ? tr("backup.bodyExported", { n: due.count, date: fmtDate(todayISO(new Date(due.lastExport)), { year: "numeric", month: "long", day: "numeric" }) })
    : tr("backup.bodyNever", { n: due.count });
  return (
    <View style={styles.card} testID="backup-card">
      <View style={styles.head}>
        <View style={styles.well}>
          <Icon name="archive" size={20} color={t.secondary} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} accessibilityRole="header">{tr("backup.title")}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      </View>
      {!!exportError && <Hint testID="backup-error">{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
      <Button testID="backup-export" variant="soft" label={exportLabel} accessibilityLabel={exportLabel} accessibilityState={{ disabled: exporting }} disabled={exporting} onPress={doExport} />
      <Button testID="backup-later" variant="quiet" label={tr("onb.notNow")} accessibilityLabel={tr("onb.notNow")} accessibilityState={{ disabled: exporting }} disabled={exporting} onPress={onLater} />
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
