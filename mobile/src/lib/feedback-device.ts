// Expo glue for feedback: install id, device info (counts only), screenshot pick + compress, real outbox deps.
import * as Application from "expo-application";
import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import * as Device from "expo-device";
import { Directory, File, Paths } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import type { SQLiteDatabase } from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";

import { lang } from "@/i18n/device";
import { countEntries } from "./db";
import { flushOutbox, MAX_IMAGE_BYTES, type DeviceInfo } from "./feedback";
import { splitTheme, type Colour, type Mode, type ThemeName } from "./theme-choice";

const ID_KEY = "feedback:installId";
const outboxDir = () => new Directory(Paths.document, "feedback");

/** Random id made on the first send; lets the server rate-limit and match a screenshot to its report. Not tied to anything else. */
export function installId(): string {
  let id = Storage.getItemSync(ID_KEY);
  if (!id) Storage.setItemSync(ID_KEY, (id = randomUUID()));
  return id;
}

/** Exactly the fields sent: app/OS/model, language, theme and two counts. Never the device name, diary text, names or dates. */
export async function deviceInfo(db: SQLiteDatabase, theme: ThemeName): Promise<DeviceInfo> {
  const [mode, colour] = splitTheme<Mode>(theme);
  const babies = (await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM baby"))?.n ?? 0;
  return {
    app: Constants.expoConfig?.version ?? "",
    ...(Application.nativeBuildVersion ? { build: Application.nativeBuildVersion } : {}),
    os: Platform.OS,
    osVersion: String(Platform.Version),
    ...(Device.modelName ? { model: Device.modelName } : {}),
    lang,
    theme: `${mode === "dark" ? "dusk" : "dawn"}-${colour}` satisfies `${"dusk" | "dawn"}-${Colour}`,
    babies,
    entries: await countEntries(db),
  };
}

/** Picks one image and steps width and quality down until the JPEG is at most 1 MiB. Returns a cache file uri; null if cancelled; throws if nothing fits. */
export async function pickScreenshot(): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false });
  if (r.canceled) return null;
  for (const width of [1600, 1200, 800, 500]) {
    const ctx = ImageManipulator.ImageManipulator.manipulate(r.assets[0].uri, { maxWidth: width, maxHeight: width });
    let ref: ImageManipulator.ImageRef | undefined;
    try {
      ref = await ctx.renderAsync();
      for (const compress of [0.8, 0.6, 0.4]) {
        const out = await ref.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress });
        const f = new File(out.uri);
        if (f.size <= MAX_IMAGE_BYTES) return out.uri;
        f.delete(); // too big: do not leave temp JPEGs behind
      }
    } finally {
      ref?.release();
      ctx.release();
    }
  }
  throw new Error("image does not fit");
}

/** Moves the compressed picture into the outbox folder; returns the file name stored in the outbox row (not a full path: the iOS app folder moves on update). */
export async function keepScreenshot(uri: string): Promise<string> {
  const dir = outboxDir();
  dir.create({ idempotent: true, intermediates: true });
  const name = `${randomUUID()}.jpg`;
  await new File(uri).move(new File(dir, name));
  return name;
}

export function fetchTimeout(url: string, init: { method: string; headers?: Record<string, string>; body?: any }, ms = 20_000) {
  const c = new AbortController();
  const timer = setTimeout(() => c.abort(), ms);
  return fetch(url, { ...init, signal: c.signal }).finally(() => clearTimeout(timer));
}

export const flush = (db: SQLiteDatabase) =>
  flushOutbox({
    db,
    fetch: fetchTimeout,
    readFile: (name) => new File(outboxDir(), name),
    deleteFile: (name) => {
      try {
        const f = new File(outboxDir(), name);
        if (f.exists) f.delete();
      } catch {} // best effort
    },
  });
