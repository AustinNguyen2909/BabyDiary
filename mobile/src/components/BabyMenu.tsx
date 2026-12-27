import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chevron, Icon } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { makeStyles, radius, type, useTheme } from "@/theme";

/** The baby's name in the tabs' header: opens a panel to pick, edit or add a baby. */
export function BabyMenu() {
  const { baby, babies, setBaby } = useBaby();
  const [open, setOpen] = useState(false);
  const s = useStyles();
  const { tokens: t } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  if (!baby) return null;
  const close = () => setOpen(false);

  return (
    <>
      <Pressable
        testID="baby-switch"
        style={s.trigger}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={baby.name}
        accessibilityHint={tr("home.switchHint")}
        accessibilityState={{ expanded: open }}
      >
        <Text style={s.name} numberOfLines={1}>{baby.name}</Text>
        <Chevron open={open} size={27} color={t.textMuted} />
      </Pressable>
      <Modal transparent animationType="fade" visible={open} onRequestClose={close}>
        <Pressable testID="popup-backdrop" accessibilityRole="button" accessibilityLabel={tr("common.close")} style={s.backdrop} onPress={close} />
        <View pointerEvents="box-none" style={[s.area, { paddingTop: top + 8, paddingBottom: bottom + 8 }]}>
          <View style={s.panel}>
            <ScrollView contentContainerStyle={s.body} bounces={false}>
              {babies.map((b, i) => {
                const selected = b.id === baby.id;
                const edit = tr("babyMenu.edit", { name: b.name });
                return (
                  <View key={b.id} style={[s.row, selected && s.rowOn]}>
                    <Pressable
                      testID={`baby-option-${i}`}
                      accessibilityRole="radio"
                      accessibilityLabel={b.name}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        close();
                        if (!selected) setBaby(b);
                      }}
                      style={s.pick}
                    >
                      <Text style={[s.text, selected && s.textOn]} numberOfLines={1}>{b.name}</Text>
                    </Pressable>
                    <Pressable
                      testID={`baby-edit-${i}`}
                      accessibilityRole="button"
                      accessibilityLabel={edit}
                      onPress={() => {
                        close();
                        router.push({ pathname: "/edit-baby", params: { id: b.id } });
                      }}
                      style={s.edit}
                    >
                      <Icon name="pencil" size={18} color={t.textMuted} />
                    </Pressable>
                  </View>
                );
              })}
              <Pressable
                testID="baby-add"
                accessibilityRole="button"
                accessibilityLabel={tr("addBaby.title")}
                onPress={() => {
                  close();
                  router.push("/add-baby");
                }}
                style={s.add}
              >
                <Icon name="plus" size={18} color={t.text} />
                <Text style={s.text}>{tr("addBaby.title")}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  trigger: { flexShrink: 1, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48 },
  name: { ...type.display, color: t.text, flexShrink: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.scrim },
  area: { flex: 1, paddingHorizontal: 20, alignItems: "flex-start" },
  panel: { width: "100%", maxWidth: 320, maxHeight: "100%", backgroundColor: t.surfaceHigh, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border },
  body: { padding: 8, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", borderRadius: radius.pill },
  rowOn: { backgroundColor: t.primarySoft },
  pick: { flex: 1, minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  edit: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  add: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  text: { ...type.body, color: t.text, flexShrink: 1 },
  textOn: { ...type.bodyMedium, color: t.text },
}));
