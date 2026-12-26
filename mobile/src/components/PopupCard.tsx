import { router } from "expo-router";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t as tr } from "@/i18n/device";
import { makeStyles, radius } from "@/theme";

/**
 * Centred card over a scrim, above the keyboard. Tapping outside and Android Back close it, unless `canClose` is false (work is running).
 * `onClose` defaults to leaving the route. Not a Modal itself: the caller is a transparent route, a Modal or an in-tree overlay.
 */
export function PopupCard({ onClose, canClose = true, testID, children }: { onClose?: () => void; canClose?: boolean; testID?: string; children: ReactNode }) {
  const s = useStyles();
  const { top, bottom } = useSafeAreaInsets();

  const left = useRef(false); // a second tap during the fade must not also close the screen behind
  const close = useCallback(() => {
    if (onClose) onClose();
    else if (!left.current) {
      left.current = true;
      router.back();
    }
  }, [onClose]);

  // Routes and overlays; inside a Modal, Back goes to its onRequestClose instead.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (canClose) close();
      return true;
    });
    return () => sub.remove();
  }, [canClose, close]);

  return (
    <KeyboardAvoidingView behavior="padding" accessibilityViewIsModal style={s.scrim}>
      <Pressable
        testID="popup-backdrop"
        accessibilityRole="button"
        accessibilityLabel={tr("common.close")}
        accessibilityState={{ disabled: !canClose }}
        disabled={!canClose}
        onPress={close}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="box-none" style={[s.area, { marginTop: top, marginBottom: bottom }]}>
        <View testID={testID} style={s.card}>
          <ScrollView contentContainerStyle={s.body} bounces={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  scrim: { flex: 1, backgroundColor: t.scrim },
  area: { flex: 1, justifyContent: "center", paddingHorizontal: 20 },
  card: { maxHeight: "90%", backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border },
  body: { padding: 20, gap: 12 },
}));
