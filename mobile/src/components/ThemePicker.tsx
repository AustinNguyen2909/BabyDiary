import { Text, View } from "react-native";

import { Label, Select, Switch } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { COLOURS, splitTheme } from "@/lib/theme-choice";
import { applyThemeOverride, getThemeOverride } from "@/lib/theme-override";
import { makeStyles, radius, themes, type, useTheme } from "@/theme";

/** Dark-mode toggle and primary colour on the left, a preview of the result on the right. */
export function ThemePicker() {
  const { isDark, colour } = useTheme();
  const s = useStyles();
  const mode = isDark ? "dark" : "light";
  return (
    <View style={s.columns}>
      <View style={s.column}>
        <View style={s.toggle}>
          <Text style={s.toggleLabel}>{tr("settings.darkMode")}</Text>
          <Switch testID="settings-dark-mode" accessibilityLabel={tr("settings.darkMode")} value={isDark} onValueChange={(on) => applyThemeOverride(`${on ? "dark" : "light"}-${colour}`, true)} />
        </View>
        <Label>{tr("settings.primaryColour")}</Label>
        <Select
          testID="settings-color"
          label={tr("settings.primaryColour")}
          value={colour}
          options={COLOURS.map((c) => ({ value: c, label: tr(`settings.colour.${c}`), dot: themes[`${mode}-${c}`].primary }))}
          // the stored mode, not the shown one: picking a colour keeps "auto"
          onChange={(c) => applyThemeOverride(`${splitTheme(getThemeOverride())[0]}-${c}`, true)}
          style={s.select}
        />
      </View>
      <Preview />
    </View>
  );
}

/** A miniature screen in the current tokens; decoration only. */
function Preview() {
  const s = useStyles();
  return (
    <View style={[s.column, s.canvas]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <View style={s.header}>
        <View style={[s.line, s.title]} />
        <View style={s.avatar} />
      </View>
      <View style={s.card}>
        <View style={s.line} />
        <View style={[s.line, s.muted]} />
        <View style={s.button} />
      </View>
      <View style={s.banner}>
        <View style={s.well}>
          <View style={s.mark} />
        </View>
        <View style={s.bannerText}>
          <View style={s.line} />
          <View style={[s.line, s.due]} />
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  columns: { flexDirection: "row", gap: 12 },
  column: { flex: 1, gap: 12 },
  toggle: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8 },
  toggleLabel: { ...type.bodyMedium, color: t.text, flex: 1 },
  select: { alignSelf: "stretch", justifyContent: "space-between" },
  canvas: { padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: t.borderStrong, backgroundColor: t.bg, justifyContent: "center" },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { width: "50%", height: 8, backgroundColor: t.text },
  avatar: { width: 16, height: 16, borderRadius: 8, backgroundColor: t.primarySoft, borderWidth: 1, borderColor: t.primary },
  card: { padding: 10, gap: 6, borderRadius: radius.sm, borderWidth: 1, borderColor: t.border, backgroundColor: t.surface },
  line: { height: 5, borderRadius: 3, backgroundColor: t.text },
  muted: { width: "70%", backgroundColor: t.textMuted },
  button: { height: 20, marginTop: 4, borderRadius: radius.pill, backgroundColor: t.primary },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: radius.sm, borderWidth: 1, borderColor: t.alertBorder, backgroundColor: t.alertSurface },
  well: { width: 22, height: 22, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: t.alertWell },
  mark: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.alert },
  bannerText: { flex: 1, gap: 5 },
  due: { width: "60%", backgroundColor: t.alert },
}));
