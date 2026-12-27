import { useEffect, useRef, type RefObject } from "react";
import { Keyboard, Platform, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";

/**
 * For a ScrollView inside a KeyboardAvoidingView: the keyboard shrinks it, and iOS does not bring the focused input back by itself.
 * Spread the result on the ScrollView that has `scroll` as its ref.
 */
export function useKeepInputVisible(scroll: RefObject<ScrollViewInstance | null>) {
  const offset = useRef(0);
  function keep() {
    // Android keeps the focus after the keyboard is closed; iOS reports the keyboard only after this layout
    if (Platform.OS === "android" && !Keyboard.isVisible()) return;
    const input = TextInput.State.currentlyFocusedInput();
    const view = scroll.current?.getNativeScrollRef();
    input?.measureInWindow((_x, y, _w, h) =>
      view?.measureInWindow((_sx, top, _sw, height) => {
        const hidden = Math.min(y + h + 12 - (top + height), y - top);
        if (hidden <= 0) return;
        // no animation: focus and keyboard changes come close together, and measuring halfway through a scroll would undo it
        scroll.current?.scrollTo({ y: offset.current + hidden, animated: false });
      }),
    );
  }
  // iOS animates the shrinking, and a scroll during it stops at the old, shorter range: once more when the keyboard is up
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => requestAnimationFrame(keep));
    return () => sub.remove();
  });
  return {
    onLayout: keep,
    onContentSizeChange: keep,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  };
}
