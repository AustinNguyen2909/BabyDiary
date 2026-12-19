import { getLocales } from "expo-localization";
import Storage from "expo-sqlite/kv-store";
import { defaultUnits, type Units } from "./growth.ts";

const KEY = "growth.units";

/** The parent's choice, else imperial for a US phone and metric elsewhere. */
export function getUnits(): Units {
  const v = Storage.getItemSync(KEY);
  return v === "metric" || v === "imperial" ? v : defaultUnits(getLocales()[0]?.regionCode);
}

export const setUnits = (u: Units) => Storage.setItemSync(KEY, u);
