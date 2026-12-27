import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useNavigation } from "expo-router";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { Icon } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { bound, clamp, fit, pageAfter } from "@/lib/zoom";
import { makeStyles, radius, type, useTheme } from "@/theme";

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

/** Full-screen photos: swipe between them, pinch or double tap to zoom. `index` null = closed. */
export function PhotoViewer({ uris, index, onClose }: { uris: string[]; index: number | null; onClose: () => void }) {
  const reduce = useReducedMotion();
  const { isDark } = useTheme();
  const navigation = useNavigation();
  const open = index !== null;
  // iOS: the screen behind owns the status bar and ignores <StatusBar>. Here, not in Stage: it must keep following the theme once closed.
  useEffect(() => {
    navigation.setOptions({ statusBarStyle: open || isDark ? "light" : "dark" });
  }, [navigation, open, isDark]);
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType={reduce ? "none" : "fade"} visible={index !== null} onRequestClose={onClose}>
      {index !== null && <Stage uris={uris} start={index} onClose={onClose} />}
    </Modal>
  );
}

// Own component: its state starts fresh every time the viewer opens.
function Stage({ uris, start, onClose }: { uris: string[]; start: number; onClose: () => void }) {
  const styles = useStyles();
  const { tokens: t } = useTheme();
  const { top } = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [{ width, height }, setBox] = useState({ width: window.width, height: window.height });
  const [page, setPage] = useState(start);
  const [sizes, setSizes] = useState<Record<string, { width: number; height: number }>>({});
  const count = uris.length;
  const size = sizes[uris[page]];
  const content = size ? fit(size.width, size.height, width, height) : { width, height };

  const pos = useSharedValue(-start * window.width); // x of the strip of photos
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const fx = useSharedValue(0); // last pinch focal point, from the centre
  const fy = useSharedValue(0);
  const pinching = useSharedValue(false);
  const fingers = useSharedValue(0);
  const reduce = useReducedMotion();
  const glide = (v: number) => {
    "worklet";
    return reduce ? v : withTiming(v);
  };

  const pan = usePanGesture({
    maxPointers: 1, // two fingers belong to the pinch; this only holds until the pan is active, hence `pinching`
    onUpdate: (e) => {
      if (pinching.get()) return;
      if (scale.get() > 1) {
        tx.set(bound(tx.get() + e.changeX, scale.get(), content.width, width));
        ty.set(bound(ty.get() + e.changeY, scale.get(), content.height, height));
      } else {
        const atEnd = (page === 0 && e.translationX > 0) || (page === count - 1 && e.translationX < 0);
        pos.set(-page * width + e.translationX / (atEnd ? 3 : 1));
      }
    },
    onDeactivate: (e) => {
      if (scale.get() > 1) return;
      const next = e.canceled || pinching.get() ? page : pageAfter(page, e.translationX, e.velocityX, width, count);
      pos.set(glide(-next * width));
      if (next !== page) scheduleOnRN(setPage, next);
    },
  });

  const pinch = usePinchGesture({
    onActivate: (e) => {
      pinching.set(true);
      fingers.set(e.numberOfPointers);
      fx.set(e.focalX - width / 2);
      fy.set(e.focalY - height / 2);
      pos.set(-page * width);
    },
    // the point under the fingers stays under them
    onUpdate: (e) => {
      if (e.numberOfPointers !== fingers.get()) {
        // a finger lifted or landed: the focal point jumps, the photo must not
        fingers.set(e.numberOfPointers);
        fx.set(e.focalX - width / 2);
        fy.set(e.focalY - height / 2);
        return;
      }
      const next = clamp(scale.get() * e.scaleChange, 1, MAX_SCALE);
      const ratio = next / scale.get();
      const x = e.focalX - width / 2;
      const y = e.focalY - height / 2;
      tx.set(bound(x - (fx.get() - tx.get()) * ratio, next, content.width, width));
      ty.set(bound(y - (fy.get() - ty.get()) * ratio, next, content.height, height));
      fx.set(x);
      fy.set(y);
      scale.set(next);
    },
    onFinalize: () => pinching.set(false),
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    maxDelay: 300, // the default 200 ms misses unhurried double taps
    maxDistance: 40, // two quick swipes are not a double tap
    onActivate: (e) => {
      const next = scale.get() > 1 ? 1 : DOUBLE_TAP_SCALE;
      tx.set(glide(bound((e.x - width / 2) * (1 - next), next, content.width, width)));
      ty.set(glide(bound((e.y - height / 2) * (1 - next), next, content.height, height)));
      scale.set(glide(next));
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, doubleTap);
  const strip = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value }] }));
  // bound again: a drag during the zoom-out animation would leave the photo off-centre
  const zoom = useAnimatedStyle(() => ({
    transform: [
      { translateX: bound(tx.value, scale.value, content.width, width) },
      { translateY: bound(ty.value, scale.value, content.height, height) },
      { scale: scale.value },
    ],
  }));

  /** Screen reader: there is no swiping, so the photo is adjustable. */
  const go = (next: number) => {
    if (next < 0 || next >= count) return;
    scale.set(1);
    tx.set(0);
    ty.set(0);
    pos.set(glide(-next * width));
    setPage(next);
  };

  return (
    // A Modal is its own window on Android: gestures need their own root.
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" />
      <View testID="photo-viewer" collapsable={false} accessibilityViewIsModal style={styles.root}>
        <GestureDetector gesture={gesture}>
          <View
            collapsable={false}
            style={styles.stage}
            onLayout={({ nativeEvent: { layout } }) => {
              setBox({ width: layout.width, height: layout.height });
              pos.set(-page * layout.width);
            }}
          >
            <Animated.View style={[StyleSheet.absoluteFill, strip]}>
              {uris.map((uri, i) => (
                <View
                  key={`${i}-${uri}`}
                  style={[styles.page, { left: i * width, width }]}
                  accessible
                  accessibilityRole={count > 1 ? "adjustable" : "image"}
                  accessibilityLabel={tr("compose.photo", { n: i + 1 })}
                  accessibilityActions={count > 1 ? [{ name: "increment" }, { name: "decrement" }] : undefined}
                  onAccessibilityAction={(e) => go(e.nativeEvent.actionName === "increment" ? i + 1 : i - 1)}
                  accessibilityElementsHidden={i !== page}
                  importantForAccessibility={i === page ? "yes" : "no-hide-descendants"}
                >
                  <Animated.View style={[styles.photo, i === page && zoom]}>
                    <Image source={{ uri }} style={styles.photo} contentFit="contain" onLoad={({ source }) => setSizes((cur) => ({ ...cur, [uri]: { width: source.width, height: source.height } }))} />
                  </Animated.View>
                </View>
              ))}
            </Animated.View>
          </View>
        </GestureDetector>
        {count > 1 && (
          <View pointerEvents="none" style={[styles.counter, { top: top + 8 }]}>
            <Text testID="photo-viewer-count" accessibilityLiveRegion="polite" style={styles.count}>{tr("viewer.count", { n: page + 1, total: count })}</Text>
          </View>
        )}
        <Pressable testID="photo-viewer-close" accessibilityRole="button" accessibilityLabel={tr("common.close")} onPress={onClose} style={[styles.close, { top: top + 8 }]}>
          <Icon name="close" size={22} color={t.onScrim} />
        </Pressable>
      </View>
    </GestureHandlerRootView>
  );
}

const useStyles = makeStyles((t) => ({
  // The scrim token twice over (here and on the stage) so the screen behind all but disappears.
  root: { flex: 1, backgroundColor: t.scrimStrong },
  stage: { flex: 1, overflow: "hidden", backgroundColor: t.scrimStrong },
  page: { position: "absolute", top: 0, bottom: 0 },
  photo: { width: "100%", height: "100%" },
  counter: { position: "absolute", left: 0, right: 0, height: 48, alignItems: "center", justifyContent: "center" },
  count: { ...type.num, ...type.bodyMedium, color: t.onScrim },
  close: { position: "absolute", right: 12, width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.scrimStrong, alignItems: "center", justifyContent: "center" },
}));
