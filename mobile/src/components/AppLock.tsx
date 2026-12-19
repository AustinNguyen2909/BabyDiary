import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Modal, Platform, StyleSheet, Text, View } from "react-native";
import { FullWindowOverlay } from "react-native-screens";

import { Button } from "@/components/ui";
import { translate } from "@/i18n";
import { useLang } from "@/i18n/device";
import { shouldLock } from "@/lib/app-lock";
import { authenticate, isLockEnabled } from "@/lib/app-lock-auth";
import { makeStyles, type } from "@/theme";

type Mode = "open" | "privacy" | "locked"; // privacy: plain cover for the app switcher, no prompt

/** Mounted beside the navigator (never replaces it), so open modals and the composer draft survive a lock. */
export function AppLock() {
  const lang = useLang(); // AppLock is outside <Stack key={lang}>: translate with the hook value so the compiler cache follows the language
  const tr = useCallback((k: "lock.prompt" | "lock.title" | "lock.line" | "lock.unlock") => translate(lang, k), [lang]);
  const [mode, setMode] = useState<Mode>(() => (isLockEnabled() ? "locked" : "open")); // cold start
  const backgroundAt = useRef<number | null>(null);
  const asking = useRef(false);
  const styles = useStyles();

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "background") {
        if (!isLockEnabled()) return;
        backgroundAt.current = Date.now();
        setMode((m) => (m === "open" ? "privacy" : m));
      } else if (s === "active" && backgroundAt.current !== null) {
        const lock = shouldLock(backgroundAt.current, Date.now(), isLockEnabled());
        backgroundAt.current = null;
        setMode((m) => (lock ? "locked" : m === "privacy" ? "open" : m));
      } // inactive (the Face ID prompt itself) is ignored
    });
    return () => sub.remove();
  }, []);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    const ok = (await authenticate(tr("lock.prompt"), translate(lang, "common.cancel"), true)) === "ok";
    asking.current = false;
    if (ok) setMode("open");
  }, [lang, tr]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setMode runs only after the async prompt resolves
    if (mode === "locked") unlock(); // once per lock
  }, [mode, unlock]);

  if (mode === "open") return null;
  const cover = (
    <View testID="lock-cover" style={styles.cover}>
      <Text style={styles.title}>{tr("lock.title")}</Text>
      {mode === "locked" && (
        <>
          <Text style={styles.line}>{tr("lock.line")}</Text>
          <Button testID="lock-unlock" label={tr("lock.unlock")} accessibilityLabel={tr("lock.unlock")} onPress={unlock} />
        </>
      )}
    </View>
  );
  // Android: a Modal window sits above RN <Modal>s and swallows hardware Back.
  return Platform.OS === "ios" ? (
    <FullWindowOverlay>{cover}</FullWindowOverlay>
  ) : (
    <Modal visible transparent={false} animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      {cover}
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 1000, backgroundColor: t.bg, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 },
  title: { ...type.display, color: t.text, textAlign: "center" },
  line: { ...type.body, color: t.textMuted, textAlign: "center" },
}));
