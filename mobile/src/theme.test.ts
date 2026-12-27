import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// theme.ts needs react-native and the kv store only at runtime in the app: empty stand-ins let node load the real tokens.
const stubs: Record<string, string> = {
  "react-native": "export const StyleSheet = {}, useColorScheme = () => null, Appearance = {};",
  "expo-sqlite/kv-store": "export default { getItemSync: () => null };",
};
registerHooks({
  resolve: (spec, context, next) => (spec in stubs ? { url: `data:text/javascript,${encodeURIComponent(stubs[spec])}`, shortCircuit: true } : next(spec, context)),
});
const { themes } = await import("./theme.ts");

type RGB = number[];
const parse = (c: string): [RGB, number] => {
  if (c.startsWith("#")) return [[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), 1];
  const [r, g, b, a] = c.match(/[\d.]+/g)!.map(Number);
  return [[r, g, b], a];
};
const over = (top: string, under: RGB): RGB => {
  const [rgb, a] = parse(top);
  return rgb.map((v, i) => v * a + under[i] * (1 - a));
};
const luminance = (rgb: RGB) =>
  rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

for (const [name, t] of Object.entries(themes)) {
  test(`${name}: text pairs are at least 4.5:1`, () => {
    const solid = (c: string) => parse(c)[0];
    const pairs: [string, RGB, RGB][] = [
      ["text/bg", solid(t.text), solid(t.bg)],
      ["textMuted/surfaceAlt", solid(t.textMuted), solid(t.surfaceAlt)],
      ["onPrimary/primary", solid(t.onPrimary), solid(t.primary)],
      ["onAlert/alert", solid(t.onAlert), solid(t.alert)],
      ...(["bg", "surface", "surfaceAlt", "surfaceHigh"] as const).map(
        (s): [string, RGB, RGB] => [`onPrimarySoft/primarySoft on ${s}`, solid(t.onPrimarySoft), over(t.primarySoft, solid(t[s]))],
      ),
    ];
    for (const [label, fg, bg] of pairs) {
      const r = ratio(fg, bg);
      if (process.env.CONTRAST) console.log(name, label, r.toFixed(2));
      assert.ok(r >= 4.5, `${label}: ${r.toFixed(2)}`);
    }
    // the banner's countdown, icon and border accent: large or non-text contrast
    const alert = ratio(solid(t.alert), solid(t.alertSurface));
    if (process.env.CONTRAST) console.log(name, "alert/alertSurface", alert.toFixed(2));
    assert.ok(alert >= 3, `alert/alertSurface: ${alert.toFixed(2)}`);
  });
}
