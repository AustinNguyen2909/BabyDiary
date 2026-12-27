import { Pressable, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { usePressFeedback } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import type { ThemeName } from "@/lib/theme-choice";
import { applyThemeOverride } from "@/lib/theme-override";
import { makeStyles, radius, themes, type, useTheme } from "@/theme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Three preview blocks, each drawn with its own theme's tokens. The shown theme is the selected one, picked or not. */
export function ThemePicker() {
  const { name } = useTheme();
  const s = useStyles();
  return (
    <View style={s.blocks} accessibilityRole="radiogroup">
      {(["dark", "light", "pink"] as const).map((m) => (
        <ThemeBlock key={m} theme={m} selected={name === m} />
      ))}
    </View>
  );
}

function ThemeBlock({ theme, selected }: { theme: ThemeName; selected: boolean }) {
  const s = useStyles();
  const p = themes[theme];
  const press = usePressFeedback();
  const label = tr(`settings.theme.${theme}`);
  return (
    <AnimatedPressable
      testID={`settings-theme-${theme}`}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected, checked: selected }}
      onPress={() => applyThemeOverride(theme, true)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[s.block, selected && s.blockOn, press.style]}
    >
      <View style={[s.canvas, { backgroundColor: p.bg, borderColor: p.borderStrong }]}>
        <View style={[s.card, { backgroundColor: p.surface, borderColor: p.border }]}>
          <View style={[s.line, { backgroundColor: p.text }]} />
          <View style={[s.line, s.lineShort, { backgroundColor: p.textMuted }]} />
          <View style={[s.button, { backgroundColor: p.primary }]} />
        </View>
      </View>
      <View style={s.caption}>
        {/* ring and dot: the selection doesn't rely on colour */}
        <View style={s.ring}>{selected && <View style={s.dot} />}</View>
        <Text style={[s.name, selected && s.nameOn]}>{label}</Text>
      </View>
    </AnimatedPressable>
  );
}

const useStyles = makeStyles((t) => ({
  blocks: { flexDirection: "row", gap: 8 },
  block: { flex: 1, padding: 4, gap: 6, borderRadius: radius.md, borderWidth: 2, borderColor: "transparent" },
  blockOn: { borderColor: t.text },
  canvas: { padding: 8, borderRadius: radius.sm, borderWidth: 1 },
  card: { padding: 8, gap: 6, borderRadius: 8, borderWidth: 1 },
  line: { height: 4, borderRadius: 2 },
  lineShort: { width: "60%" },
  button: { height: 12, marginTop: 2, borderRadius: radius.pill },
  caption: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: t.text, alignItems: "center", justifyContent: "center" },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.text },
  name: { ...type.caption, color: t.text, flexShrink: 1 },
  nameOn: { fontWeight: "700" },
}));
