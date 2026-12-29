import { SymbolView } from "expo-symbols";
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch as RNSwitch, Text, TextInput, View,
  type ColorValue, type PressableProps, type StyleProp, type SwitchProps, type TextInputInstance, type TextInputProps, type ViewProps, type ViewStyle,
} from "react-native";

import Animated, {
  Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming,
} from "react-native-reanimated";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { t as tr } from "@/i18n/device";
import { cardShadow, makeStyles, radius, type, useTheme, FONT } from "@/theme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export const SPRING = { damping: 20, stiffness: 180, mass: 0.9 };

/** Spring press-in (DESIGN.md §6): scale 0.98 + opacity 0.9; opacity only with Reduce Motion. Disabled rests at 0.45 opacity. */
export function usePressFeedback(disabled?: boolean | null) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ opacity: disabled ? 0.45 : 1 - 0.1 * p.value, transform: [{ scale: disabled || reduce ? 1 : 1 - 0.02 * p.value }] }));
  return {
    style,
    onPressIn: () => { p.value = reduce ? withTiming(1, { duration: 100 }) : withSpring(1, SPRING); },
    onPressOut: () => { p.value = reduce ? withTiming(0, { duration: 100 }) : withSpring(0, SPRING); },
  };
}

/** Chevron that turns 180° when open (220 ms); snaps without animation under Reduce Motion. */
export function Chevron({ open, color, size = 18 }: { open: boolean; color: ColorValue; size?: number }) {
  const reduce = useReducedMotion();
  const a = useAnimatedStyle(() => ({ transform: [{ rotate: reduce ? (open ? "180deg" : "0deg") : withTiming(open ? "180deg" : "0deg", { duration: 220 }) }] }));
  return (
    <Animated.View style={a}>
      <Icon name="chevronDown" size={size} color={color} />
    </Animated.View>
  );
}

/** Calm breathing dot for the recording indicator: opacity 0.45→1, scale 0.86→1, 1800 ms. Static under Reduce Motion. */
export function BreathingDot({ style }: { style: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = reduce ? 1 : withRepeat(withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [reduce, p]);
  const a = useAnimatedStyle(() => ({ opacity: 0.45 + 0.55 * p.value, transform: [{ scale: 0.86 + 0.14 * p.value }] }));
  return <Animated.View style={[style, a]} />;
}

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
  search: { ios: "magnifyingglass", android: "search" },
  share: { ios: "square.and.arrow.up", android: "share" },
  star: { ios: "star", android: "star" },
  plus: { ios: "plus", android: "add" },
  home: { ios: "house", android: "home" },
  calendar: { ios: "calendar", android: "calendar_month" },
  clock: { ios: "clock", android: "schedule" },
  health: { ios: "cross.case", android: "medical_services" },
  thermometer: { ios: "thermometer.medium", android: "thermostat" },
  note: { ios: "note.text", android: "notes" },
  pill: { ios: "pills", android: "medication" },
  close: { ios: "xmark", android: "close" },
  camera: { ios: "camera", android: "photo_camera" },
  play: { ios: "play.fill", android: "play_arrow" },
  pause: { ios: "pause.fill", android: "pause" },
  trash: { ios: "trash", android: "delete" },
  moon: { ios: "moon", android: "bedtime" },
  bell: { ios: "bell", android: "notifications" },
  archive: { ios: "archivebox", android: "archive" },
  alertCircle: { ios: "exclamationmark.circle", android: "error" },
  pencil: { ios: "square.and.pencil", android: "edit_square" },
  cake: { ios: "birthday.cake", android: "cake" },
  food: { ios: "fork.knife", android: "restaurant" },
  growth: { ios: "ruler", android: "straighten" },
  log: { ios: "list.bullet.clipboard", android: "assignment" },
  filter: { ios: "line.3.horizontal.decrease.circle", android: "filter_list" },
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color, style }: { name: IconName; size?: number; color: ColorValue; style?: StyleProp<ViewStyle> }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} style={style} />;
}

/** Round header button: 32 pt circle, 48 pt touch area (the parent must leave that much room, or hitSlop is clipped). */
export function IconButton({ style, disabled, ...rest }: PressableProps & { style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const press = usePressFeedback(disabled);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      hitSlop={8}
      {...rest}
      disabled={disabled}
      onPressIn={(e) => (press.onPressIn(), rest.onPressIn?.(e))}
      onPressOut={(e) => (press.onPressOut(), rest.onPressOut?.(e))}
      style={[s.iconButton, style, press.style]}
    />
  );
}

type Variant = "primary" | "soft" | "secondary" | "ghost" | "quiet" | "danger" | "alert";

/** Pill button (DESIGN.md §5.1). a11y/testID props pass straight through to the Pressable. */
export function Button({
  label, icon, variant = "primary", compact, loading, style, disabled, accessibilityState, ...rest
}: PressableProps & { label: string; icon?: IconName; variant?: Variant; compact?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const press = usePressFeedback(disabled && !loading); // working is not unavailable: no dimming while the spinner shows
  const fg = { primary: t.onPrimary, soft: t.onPrimarySoft, secondary: t.onSecondarySoft, ghost: t.text, quiet: t.textMuted, danger: t.danger, alert: t.onAlert }[variant];
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...rest}
      disabled={disabled || loading}
      accessibilityState={loading ? { ...accessibilityState, disabled: true, busy: true } : accessibilityState}
      onPressIn={(e) => (press.onPressIn(), rest.onPressIn?.(e))}
      onPressOut={(e) => (press.onPressOut(), rest.onPressOut?.(e))}
      style={[s.button, s[variant], compact && s.compact, style, press.style]}
    >
      {icon && <Icon name={icon} size={18} color={fg} style={loading ? s.hidden : undefined} />}
      {/* stays laid out while loading so the width doesn't jump */}
      <Text style={[s.label, compact && s.labelCompact, { color: fg }, loading && s.hidden]}>{label}</Text>
      {loading && <ActivityIndicator color={fg} style={s.spinner} />}
    </AnimatedPressable>
  );
}

/** Progress of a long job, above its button (which shows the spinner). Renders nothing when there is none. */
export function Progress({ children }: { children: ReactNode }) {
  const s = useStyles();
  if (!children) return null;
  return <Text accessibilityLiveRegion="polite" style={s.progress}>{children}</Text>;
}

/** Fixed under a screen's scroll view, for its main action. A screen with inputs wraps both in KeyboardAvoidingView. */
export function FooterBar({ children }: { children: ReactNode }) {
  const s = useStyles();
  const { bottom } = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // the keyboard covers the home indicator / navigation bar, so no inset while it is open
  return <View style={[s.footer, { paddingBottom: (keyboard ? 0 : bottom) + 12 }]}>{children}</View>;
}

/** Card block with even padding (Settings, Feedback). */
export function Section({ style, ...rest }: ViewProps) {
  const s = useStyles();
  return <View {...rest} style={[s.section, style]} />;
}

/** Selectable chip (filters, categories, countries). Optional category dot. */
export function Chip({ label, selected, dot, style, ...rest }: PressableProps & { label: string; selected: boolean; dot?: ColorValue; style?: StyleProp<ViewStyle> }) {
  const s = useStyles();
  const press = usePressFeedback();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      {...rest}
      onPressIn={(e) => (press.onPressIn(), rest.onPressIn?.(e))}
      onPressOut={(e) => (press.onPressOut(), rest.onPressOut?.(e))}
      style={[s.chip, selected && s.chipOn, style, press.style]}
    >
      {dot && <View style={[s.dot, { backgroundColor: dot }]} />}
      <Text style={[s.chipText, selected && s.chipTextOn]}>{label}</Text>
    </AnimatedPressable>
  );
}

/**
 * Dropdown: recessed pill that opens a modal sheet with one radio row per option.
 * With `icon` the trigger is a round icon button, dotted while the value isn't the first option.
 */
export function Select<V extends string>({
  label, value, options, onChange, testID, style, icon,
}: {
  label: string; value: V; options: { value: V; label: string; dot?: ColorValue }[]; onChange: (v: V) => void; testID: string; style?: StyleProp<ViewStyle>; icon?: IconName;
}) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const press = usePressFeedback();
  const picked = options.find((o) => o.value === value);
  const current = picked?.label ?? "";
  return (
    <>
      {icon ? (
        <IconButton testID={testID} accessibilityLabel={`${label}, ${current}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={style}>
          <Icon name={icon} size={20} color={t.text} />
          {value !== options[0]?.value && <View style={s.iconDot} />}
        </IconButton>
      ) : (
        <AnimatedPressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={`${label}, ${current}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(true)}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          style={[s.select, style, press.style]}
        >
          {picked?.dot && <View style={[s.dot, { backgroundColor: picked.dot }]} />}
          <Text style={s.selectText} numberOfLines={1}>{current}</Text>
          <Chevron open={open} color={t.textMuted} />
        </AnimatedPressable>
      )}
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel={tr("common.close")} style={s.backdrop} onPress={() => setOpen(false)} />
        <View style={s.sheetWrap} pointerEvents="box-none">
          <View style={[s.sheet, { paddingBottom: Math.max(bottom, 12) + 8 }]}>
            <Text style={s.sheetTitle}>{label}</Text>
            <ScrollView>
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    testID={`${testID}-${o.value}`}
                    accessibilityRole="radio"
                    accessibilityLabel={o.label}
                    accessibilityState={{ selected }}
                    onPress={() => (setOpen(false), onChange(o.value))}
                    style={[s.option, selected && s.optionOn]}
                  >
                    {o.dot && <View style={[s.dot, { backgroundColor: o.dot }]} />}
                    <Text style={[s.optionText, selected && s.optionTextOn]}>{o.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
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

/** iOS `decimal-pad` has no Return key, so Enter couldn't move to the next field. */
export const DECIMAL_KEYBOARD = Platform.OS === "ios" ? "numbers-and-punctuation" : "decimal-pad";

/** Recessed text input with focus ring and error state. Single-line inputs get a clear button while they hold text. */
export function Input({ error, style, multiline, onFocus, onBlur, ref, ...rest }: TextInputProps & { error?: boolean; ref?: Ref<TextInputInstance> }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const [focused, setFocused] = useState(false);
  const own = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => own.current!, []);
  const clearable = !multiline && !!rest.value && rest.editable !== false;
  const input = (
    <TextInput
      ref={own}
      placeholderTextColor={t.textSubtle}
      multiline={multiline}
      {...rest}
      onFocus={(e) => (setFocused(true), onFocus?.(e))}
      onBlur={(e) => (setFocused(false), onBlur?.(e))}
      style={[s.input, multiline && s.inputMulti, focused && s.inputFocus, error && s.inputError, multiline && style, clearable && s.inputClearable]}
    />
  );
  if (multiline) return input;
  // always wrapped: a wrapper that came and went with the text would remount the input and drop the keyboard
  return (
    <View style={style as StyleProp<ViewStyle>}>
      {input}
      {clearable && (
        <Pressable
          testID={rest.testID && `${rest.testID}-clear`}
          accessibilityRole="button"
          accessibilityLabel={tr("common.clear")}
          onPress={() => (rest.onChangeText?.(""), own.current?.focus())}
          style={s.clear}
        >
          <Icon name="close" size={16} color={t.textMuted} />
        </Pressable>
      )}
    </View>
  );
}

/** Field title; `note` adds a muted line under it saying why the field is asked for. */
export function Label({ children, note }: { children: ReactNode; note?: string }) {
  const s = useStyles();
  if (!note) return <Text style={s.fieldLabel}>{children}</Text>;
  return (
    <View style={s.fieldLabelWrap}>
      <Text style={s.fieldLabelNoted}>{children}</Text>
      <Text style={s.fieldNote}>{note}</Text>
    </View>
  );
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
  label: { ...type.bodyMedium, flexShrink: 1, textAlign: "center" },
  labelCompact: { fontFamily: FONT, fontSize: 14 },
  hidden: { opacity: 0 },
  spinner: { position: "absolute" },
  progress: { ...type.caption, color: t.textMuted, textAlign: "center" },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 8, backgroundColor: t.bg, borderTopWidth: 1, borderTopColor: t.border },
  section: { marginTop: 12, padding: 16, gap: 8, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, ...cardShadow(t) },
  select: { minHeight: 48, alignSelf: "flex-start", maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border },
  selectText: { ...type.body, color: t.text, flexShrink: 1, flexGrow: 1 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: t.scrim },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { backgroundColor: t.surfaceHigh, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, borderColor: t.border, padding: 16, maxHeight: "80%" },
  sheetTitle: { ...type.cardTitle, color: t.text, paddingHorizontal: 8, paddingBottom: 8 },
  option: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: radius.pill },
  iconButton: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  iconDot: { position: "absolute", top: 3, right: 3, width: 8, height: 8, borderRadius: 4, backgroundColor: t.onPrimarySoft },
  optionOn: { backgroundColor: t.primarySoft },
  optionText: { ...type.body, color: t.text },
  optionTextOn: { ...type.bodyMedium, color: t.text }, // primary on primarySoft is too faint in the light themes
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: t.surfaceAlt, borderWidth: 1, borderColor: t.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  chipOn: { backgroundColor: t.primary, borderColor: t.primary },
  chipText: { ...type.caption, color: t.text, flexShrink: 1, textAlign: "center" },
  chipTextOn: { color: t.onPrimary, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, gap: 12 },
  rowText: { flexShrink: 1, gap: 2 },
  rowLabel: { fontFamily: FONT, fontSize: 15, fontWeight: "600", lineHeight: 21, color: t.text },
  rowHelper: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  input: { ...type.body, minHeight: 48, color: t.text, backgroundColor: t.surfaceAlt, borderRadius: radius.md, borderWidth: 1, borderColor: t.border, paddingHorizontal: 16, paddingVertical: 12 },
  inputClearable: { paddingRight: 48 },
  clear: { position: "absolute", top: 0, bottom: 0, right: 0, width: 48, alignItems: "center", justifyContent: "center" },
  inputMulti: { minHeight: 120, maxHeight: 200, textAlignVertical: "top" }, // a long text scrolls inside itself, so the cursor stays in sight above the keyboard
  inputFocus: { borderWidth: 1.5, borderColor: t.primary },
  inputError: { borderWidth: 1.5, borderColor: t.danger, backgroundColor: t.dangerSoft },
  fieldLabel: { fontFamily: FONT, fontSize: 14, fontWeight: "600", lineHeight: 19, color: t.text, marginBottom: -6 }, // label sits 6px above its input inside 12px-gap stacks
  fieldLabelWrap: { marginBottom: -6, gap: 2 },
  fieldLabelNoted: { fontFamily: FONT, fontSize: 14, fontWeight: "600", lineHeight: 19, color: t.text },
  fieldNote: { ...type.caption, color: t.textMuted },
  hint: { flexDirection: "row", alignItems: "center", gap: 6 },
  hintText: { flexShrink: 1, fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.danger },
}));
