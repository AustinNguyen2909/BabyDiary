import { describe, expect, it } from "vitest";
import { appJson, changedKeys, DEFAULT_CONFIG, ConfigError, parseFlagLines, validateConfig } from "../src/configLogic";

const base = { minVersion: { ios: "1.2.0", android: "1.0.0" }, updateMessage: { en: " Update ", vi: "" }, flags: { newHome: true } };

describe("config logic", () => {
  it("validates, trims and drops empty messages", () => {
    const c = validateConfig(base);
    expect(c.updateMessage).toEqual({ en: "Update" });
    expect(appJson(c, "ios")).toEqual({ minVersion: "1.2.0", updateMessage: { en: "Update" }, flags: { newHome: true } });
  });
  it("rejects bad input", () => {
    expect(() => validateConfig({ ...base, minVersion: { ios: "1.2", android: "1.0.0" } })).toThrow(ConfigError);
    expect(() => validateConfig({ ...base, updateMessage: { en: "x".repeat(301) } })).toThrow(/300/);
    expect(() => validateConfig({ ...base, flags: { "Bad-Name": true } })).toThrow(/Flag name/);
    expect(() => validateConfig({ ...base, flags: { ok: "yes" } })).toThrow(/true or false/);
    expect(() => validateConfig({ ...base, announcement: { fr: "x" } })).toThrow(/unknown language/);
    expect(() => validateConfig({ ...base, flags: parseFlagLines("__proto__=true") })).toThrow(/Flag name/);
    expect(() => parseFlagLines("a=maybe")).toThrow(ConfigError);
  });
  it("diffs changed keys", () => {
    const next = validateConfig(base);
    expect(changedKeys(DEFAULT_CONFIG, next, "android").map((d) => d.key)).toEqual(["flags", "updateMessage"]);
  });
});
