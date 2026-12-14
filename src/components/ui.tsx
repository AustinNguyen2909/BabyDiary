import { SymbolView } from "expo-symbols";
import { useState, type ReactNode } from "react";
import {
  Pressable, Switch as RNSwitch, Text, TextInput, View,
  type ColorValue, type PressableProps, type StyleProp, type SwitchProps, type TextInputProps, type ViewStyle,
} from "react-native";

import { makeStyles, radius, type, useTheme } from "@/theme";

// SF Symbols on iOS, Material Symbols on Android (both rendered by expo-symbols).
const ICONS = {
  settings: { ios: "gearshape", android: "settings" },
  swap: { ios: "arrow.left.arrow.right", android: "swap_horiz" },
  syringe: { ios: "syringe", android: "vaccines" },
  shield: { ios: "shield", android: "shield" },
  smile: { ios: "face.smiling", android: "mood" },
  heart: { ios: "heart", android: "favorite" },
  chevronDown: { ios: "chevron.down", android: "expand_more" },
  chevronLeft: { ios: "chevron.left", android: "chevron_left" },
  chevronRight: { ios: "chevron.right", android: "chevron_right" },
  mic: { ios: "mic", android: "mic" },
  micOff: { ios: "mic.slash", android: "mic_off" },
  plus: { ios: "plus", android: "add" },
  home: { ios: "house", android: "home" },
  calendar: { ios: "calendar", android: "calendar_month" },
  close: { ios: "xmark", android: "close" },
  camera: { ios: "camera", android: "photo_camera" },
  play: { ios: "play.fill", android: "play_arrow" },
  pause: { ios: "pause.fill", android: "pause" },
  trash: { ios: "trash", android: "delete" },
  moon: { ios: "moon", android: "bedtime" },
  bell: { ios: "bell", android: "notifications" },
  alertCircle: { ios: "exclamationmark.circle", android: "error" },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color, style }: { name: IconName; size?: number; color: ColorValue; style?: StyleProp<ViewStyle> }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} style={style} />;
}

type Variant = "primary" | "soft" | "secondary" | "ghost" | "quiet" | "danger" | "alert";

/** Pill button (DESIGN.md §5.1). a11y/testID props pass straight through to the Pressable. */
export function Button({
  label, icon, variant = "primary", compact, style, disabled, ...rest
}: PressableProps & { label: string; icon?: IconName; variant?: Variant; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const fg = { primary: t.onPrimary, soft: t.primary, secondary: t.onSecondarySoft, ghost: t.text, quiet: t.textMuted, danger: t.danger, alert: t.onAlert }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [s.button, s[variant], compact && s.compact, disabled && s.disabled, pressed && s.pressed, style]}
    >
      {icon && <Icon name={icon} size={18} color={fg} />}
      <Text style={[s.label, compact && s.labelCompact, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** Selectable chip (filters, categories, countries). Optional category dot. */
export function Chip({ label, selected, dot, ...rest }: PressableProps & { label: string; selected: boolean; dot?: ColorValue }) {
  const s = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} {...rest} style={[s.chip, selected && s.chipOn]}>
      {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
      <Text style={[s.chipText, selected && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** Settings-style row: label (+ helper) left, control right. */
export function Row({ label, helper, children }: { label: string; helper?: string; children: ReactNode }) {
  const s = useStyles();
  return (
    <View style={s.row}>
      <View style={s.rowText}>
        <Text style={s.rowLabel}>{label}</Text>
        {helper && <Text style={s.rowHelper}>{helper}</Text>}
      </View>
      {children}
    </View>
  );
}

/** Sage when on, recessed when off (DESIGN.md §5.5). */
export function Switch(props: SwitchProps) {
  const { tokens: t } = useTheme();
  return (
    <RNSwitch
      trackColor={{ false: t.surfaceAlt, true: t.secondary }}
      thumbColor={props.value ? t.switchThumb : t.textMuted}
      ios_backgroundColor={t.surfaceAlt}
      {...props}
    />
  );
}

/** Recessed text input with focus ring and error state. */
export function Input({ error, style, multiline, onFocus, onBlur, ...rest }: TextInputProps & { error?: boolean }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      placeholderTextColor={t.textSubtle}
      multiline={multiline}
      {...rest}
      onFocus={(e) => (setFocused(true), onFocus?.(e))}
      onBlur={(e) => (setFocused(false), onBlur?.(e))}
      style={[s.input, multiline && s.inputMulti, focused && s.inputFocus, error && s.inputError, style]}
    />
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={useStyles().fieldLabel}>{children}</Text>;
}

/** Inline validation / error message. */
export function Hint({ children, testID }: { children: ReactNode; testID?: string }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  return (
    <View style={s.hint} testID={testID}>
      <Icon name="alertCircle" size={16} color={t.danger} />
      <Text style={s.hintText}>{children}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  button: { minHeight: 50, borderRadius: radius.pill, paddingHorizontal: 24, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  compact: { minHeight: 44, paddingHorizontal: 16 },
  primary: { backgroundColor: t.primary },
  soft: { backgroundColor: t.primarySoft, minHeight: 48 },
  secondary: { backgroundColor: t.secondarySoft, minHeight: 48 },
  ghost: { borderWidth: 1, borderColor: t.border, minHeight: 48 },
  quiet: { minHeight: 48 },
  danger: { backgroundColor: t.dangerSoft, minHeight: 48 },
  alert: { backgroundColor: t.alert },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  label: { ...type.bodyMedium },
  labelCompact: { fontSize: 14 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  chipOn: { backgroundColor: t.primary, borderColor: t.primary },
  chipText: { ...type.caption, color: t.text },
  chipTextOn: { color: t.onPrimary, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, gap: 12 },
  rowText: { flexShrink: 1, gap: 2 },
  rowLabel: { fontSize: 15, fontWeight: "600", lineHeight: 21, color: t.text },
  rowHelper: { fontSize: 13, lineHeight: 18, color: t.textMuted },
  input: { ...type.body, minHeight: 48, color: t.text, backgroundColor: t.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, paddingHorizontal: 16, paddingVertical: 12 },
  inputMulti: { minHeight: 120, textAlignVertical: "top" },
  inputFocus: { borderWidth: 1.5, borderColor: t.primary },
  inputError: { borderWidth: 1.5, borderColor: t.danger, backgroundColor: t.dangerSoft },
  fieldLabel: { fontSize: 14, fontWeight: "600", lineHeight: 19, color: t.text, marginBottom: -6 }, // label sits 6px above its input inside 12px-gap stacks
  hint: { flexDirection: "row", alignItems: "center", gap: 6 },
  hintText: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: t.danger },
}));
