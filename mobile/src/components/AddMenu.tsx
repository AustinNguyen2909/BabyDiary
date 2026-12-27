import { router } from "expo-router";
import { useEffect, useRef } from "react";
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";

import { Icon, SPRING, usePressFeedback } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { back, MENU, place, PLUS, SIZE, WIDTH, type MenuItem, type State } from "@/lib/add-menu";
import { FONT, makeStyles, radius, useTheme } from "@/theme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const FADE = { duration: 150, reduceMotion: ReduceMotion.Never }; // the fade stays under Reduce Motion

/** Scrim, the menu's buttons and the + / × itself, over the tabs. In the tree, not a Modal, so consent, update and lock screens cover it. */
export function AddMenu({ plus, state, onChange }: { plus: { x: number; y: number }; state: State; onChange: (s: State) => void }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const { width } = useWindowDimensions();
  const reduce = useReducedMotion();
  const press = usePressFeedback();
  const open = state !== "closed";
  const leaving = useRef(false); // a fast second tap must not open a second form
  const up = () => state !== "closed" && onChange(back(state));

  useEffect(() => {
    if (state === "closed") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onChange(back(state));
      return true;
    });
    return () => sub.remove();
  }, [state, onChange]);

  const select = (item: MenuItem) => {
    if (leaving.current) return;
    if ("next" in item) return onChange(item.next);
    leaving.current = true;
    onChange("closed"); // before the form opens, so it isn't open on return
    router.push(item.to);
  };

  const scrim = useSharedValue(0);
  useEffect(() => {
    scrim.value = withTiming(open ? 1 : 0, FADE);
  }, [open, scrim]);
  const scrimStyle = useAnimatedStyle(() => ({ opacity: scrim.value }));
  const turn = useAnimatedStyle(() => ({ transform: [{ rotate: reduce ? (open ? "45deg" : "0deg") : withSpring(open ? "45deg" : "0deg", SPRING) }] }));
  const half = Math.min(plus.x, width - plus.x);

  return (
    <View pointerEvents="box-none" accessibilityViewIsModal={open} onAccessibilityEscape={up} style={s.cover}>
      <Animated.View pointerEvents={open ? "auto" : "none"} style={[s.scrim, scrimStyle]}>
        {open && <Pressable testID="popup-backdrop" accessibilityRole="button" accessibilityLabel={tr("common.close")} onPress={() => onChange("closed")} style={StyleSheet.absoluteFill} />}
      </Animated.View>
      {Object.entries(MENU).flatMap(([level, items]) =>
        items.map((item) => <Item key={item.id} item={item} shown={state === level} plus={plus} to={place(item, half)} onPress={() => select(item)} />),
      )}
      <AnimatedPressable
        testID="tab-add"
        accessibilityRole="button"
        accessibilityLabel={tr(open ? "common.close" : "tab.add")}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          leaving.current = false;
          onChange(open ? "closed" : "root");
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={[s.add, { left: plus.x - PLUS / 2, top: plus.y - PLUS / 2 }, press.style]}
      >
        <Animated.View style={turn}>
          <Icon name="plus" size={26} color={t.onPrimary} />
        </Animated.View>
      </AnimatedPressable>
    </View>
  );
}

/** One button. It comes out from behind + and fades where it is; while hidden it can't be tapped or read. */
function Item({ item, shown, plus, to, onPress }: { item: MenuItem; shown: boolean; plus: { x: number; y: number }; to: { x: number; y: number }; onPress: () => void }) {
  const s = useStyles();
  const { tokens: t } = useTheme();
  const reduce = useReducedMotion();
  const press = usePressFeedback();
  const out = useSharedValue(0);
  const seen = useSharedValue(0);
  useEffect(() => {
    if (shown) {
      out.value = reduce ? 1 : 0;
      if (!reduce) out.value = withSpring(1, SPRING);
    }
    seen.value = withTiming(shown ? 1 : 0, FADE);
  }, [shown, reduce, out, seen]);
  const { x, y } = to;
  const motion = useAnimatedStyle(() => ({ opacity: seen.value, transform: [{ translateX: (out.value - 1) * x }, { translateY: (out.value - 1) * y }] }));
  const label = tr(item.label);
  return (
    <Animated.View
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[s.item, { left: plus.x + x - WIDTH / 2, top: plus.y + y - SIZE / 2 }, motion]}
    >
      <AnimatedPressable testID={item.id} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[s.button, press.style]}>
        <View style={s.circle}>
          <Icon name={item.icon} size={24} color={t.text} />
        </View>
        {/* a single word shrinks to fit instead of breaking in the middle */}
        <Text style={s.label} numberOfLines={label.includes(" ") ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.75}>{label}</Text>
      </AnimatedPressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { ...StyleSheet.absoluteFill, zIndex: 10, elevation: 10 }, // above the bar's own elevation
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: t.scrimStrong }, // strong: the labels sit straight on it
  item: { position: "absolute", width: WIDTH },
  button: { alignItems: "center", gap: 4 },
  circle: { width: SIZE, height: SIZE, borderRadius: radius.pill, backgroundColor: t.surfaceHigh, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  label: { alignSelf: "stretch", textAlign: "center", fontFamily: FONT, fontSize: 12, fontWeight: "600", lineHeight: 16, color: t.onScrim },
  add: {
    position: "absolute", width: PLUS, height: PLUS, borderRadius: radius.pill, backgroundColor: t.primary, alignItems: "center", justifyContent: "center",
    shadowColor: t.shadow, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
}));
