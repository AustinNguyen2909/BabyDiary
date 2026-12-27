import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";

import { BabyForm, type BabyFields } from "@/components/BabyForm";
import { t as tr } from "@/i18n/device";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { track } from "@/lib/monitoring";
import { syncVaccineReminders } from "@/lib/reminders";

const IDS = { back: "add-baby-back", name: "add-baby-name", birth: "add-baby-birth", dueToggle: "add-baby-due-toggle", due: "add-baby-due", save: "add-baby-save" };

export default function AddBaby() {
  const db = useSQLiteContext();
  const { baby: active, babies, setBaby } = useBaby();
  const [id] = useState(() => Crypto.randomUUID()); // stable across double taps and retries

  async function save(fields: BabyFields) {
    const next = {
      id,
      ...fields,
      country: active?.country ?? "WHO", // changeable in Settings later
      show_leaps: active?.show_leaps ?? true,
    };
    await saveBaby(db, next);
    setBaby(next);
    track("baby_added", { count: babies.length + 1 });
    syncVaccineReminders(db); // not awaited; swallows its own errors
    router.dismissTo("/");
  }

  return <BabyForm title={tr("addBaby.title")} ids={IDS} onSave={save} />;
}
