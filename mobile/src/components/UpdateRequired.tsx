import * as Application from "expo-application";
import { useEffect, useState } from "react";
import { BackHandler, Linking, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button, Hint, Progress } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { useExport } from "@/lib/use-export";
import { makeStyles, type } from "@/theme";

const STORE_LINKS =
  Platform.OS === "android"
    ? [`market://details?id=${Application.applicationId}`, `https://play.google.com/store/apps/details?id=${Application.applicationId}`]
    : ["https://ttl-apps.com/apps/colly"]; // shortcut: no App Store id yet, use the App Store link when the app record exists

/** Covers the app when this version is no longer supported. The export stays reachable: a phone that cannot update must not lose its diary. */
export function UpdateRequired({ message, canExport }: { message: string | null; canExport: boolean }) {
  const styles = useStyles();
  const [linkError, setLinkError] = useState(false);
  const { exporting, exportError, exportStatus, doExport } = useExport();

  // Android Back does nothing, like the app lock: it would close the covered screens and drop unsaved text. exitApp can too: it may end the activity.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  async function openStore() {
    setLinkError(false);
    for (const url of STORE_LINKS) {
      try {
        await Linking.openURL(url);
        return;
      } catch {} // no store app: try the next link
    }
    setLinkError(true);
  }

  return (
    <View testID="update-required" accessibilityViewIsModal style={styles.cover}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>{tr("update.title")}</Text>
        <Text style={styles.body}>{message ?? tr("update.body")}</Text>
        <Text style={styles.body}>{tr("update.safe")}</Text>
        <View style={styles.buttons}>
          <Button testID="update-open" label={tr("update.button")} accessibilityLabel={tr("update.button")} onPress={openStore} style={styles.btn} />
          {linkError && <Hint testID="update-error">{tr("update.storeError")}</Hint>}
          {canExport && (
            <>
              <Progress>{exportStatus}</Progress>
              <Button testID="update-export" variant="ghost" label={tr("settings.exportButton")} loading={exporting} onPress={doExport} style={styles.btn} />
            </>
          )}
          {!!exportError && <Hint testID="update-export-error">{tr(exportError === "noSpace" ? "settings.exportNoSpace" : "settings.exportError")}</Hint>}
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
