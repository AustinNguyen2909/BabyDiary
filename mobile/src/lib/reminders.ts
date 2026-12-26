import { todayISO } from "./age.ts";
import { monitoring } from "./events.ts";
import type { Lang, Params, TKey } from "../i18n/index.ts";
import { upcomingReminderDates, scheduleFor, type VaccineItem } from "./vaccines.ts";

export type Translate = (key: TKey, params?: Params) => string;
export type Reminder = { id: string; babyId: string; date: Date; title: string; body: string };

// Pure: 7 days and 1 day before each upcoming due date, 09:00 local, future triggers only.
export function reminderPlan(babyId: string, babyName: string, birth: string, items: VaccineItem[], doneIds: Set<string>, now: Date, tr: Translate): Reminder[] {
  const out: Reminder[] = [];
  for (const { dueDate, names } of upcomingReminderDates(birth, items, doneIds, todayISO(now))) {
    const [y, m, d] = dueDate.split("-").map(Number);
    for (const before of [7, 1]) {
      const date = new Date(y, m - 1, d - before, 9, 0, 0, 0);
      if (date <= now) continue;
      out.push({
        id: `vaccine-${babyId}-${dueDate}-${before}`,
        babyId,
        date,
        title: tr("reminder.title"),
        body: tr(before === 7 ? "reminder.bodyWeek" : "reminder.bodyDay", { name: babyName, names: names.join(", ") }),
      });
    }
  }
  return out;
}

// iOS keeps at most 64 pending local notifications; stay under it.
export const MAX_PENDING = 60;
type PlanBaby = { id: string; name: string; birth_date: string; country: string };

// Pure: every baby's plan on its own country's schedule, nearest first, at most MAX_PENDING in total.
export function allBabiesPlan(babies: PlanBaby[], doneByBaby: Map<string, Set<string>>, now: Date, tr: Translate, lang: Lang): Reminder[] {
  const all: Reminder[] = [];
  for (const b of babies) {
    const schedule = scheduleFor(b.country, lang);
    if (!schedule) continue; // no schedule for this baby; the others still get theirs
    all.push(...reminderPlan(b.id, b.name, b.birth_date, schedule.items, doneByBaby.get(b.id) ?? new Set(), now, tr));
  }
  return all.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, MAX_PENDING);
}

// Pure: which baby a tapped reminder is for, from untrusted notification data; null when unknown or malformed.
export function tappedBabyId(data: unknown, babies: { id: string }[]): string | null {
  const id = typeof data === "object" && data !== null ? (data as { babyId?: unknown }).babyId : undefined;
  return typeof id === "string" && babies.some((b) => b.id === id) ? id : null;
}

// Expo imports are dynamic so the pure part above stays runnable under `node --test`.
export async function ensureChannel() {
  const N = await import("expo-notifications");
  // Never `await import("react-native")`: it runs every getter of the package, and on iOS PushNotificationIOS throws.
  if (process.env.EXPO_OS !== "android") return;
  const { t } = await import("../i18n/device.ts");
  await N.setNotificationChannelAsync("vaccines", { name: t("reminder.channel"), importance: N.AndroidImportance.DEFAULT });
}

type SyncDb = Parameters<typeof import("./db.ts").getDoneVaccineIds>[0];

// Calls are chained so an app-open sync can't interleave with a Log Done sync (cancel-all + schedule is not atomic).
let queue: Promise<void> = Promise.resolve();
export function syncVaccineReminders(db: SyncDb): Promise<void> {
  queue = queue.then(() => runSync(db));
  return queue;
}

async function runSync(db: SyncDb) {
  try {
    const N = await import("expo-notifications");
    const { default: Storage } = await import("expo-sqlite/kv-store");
    const { getBabies, getDoneVaccineIds } = await import("./db.ts");
    const { t, lang } = await import("../i18n/device.ts");
    let plan: Reminder[] = [];
    const on = Storage.getItemSync("reminders:enabled") === "1" && (await N.getPermissionsAsync()).granted;
    if (on) {
      // Read everything before the cancel: a failed read keeps the old reminders. Current rows, so deleted/renamed babies are right.
      const babies = await getBabies(db);
      const done = new Map<string, Set<string>>();
      for (const b of babies) done.set(b.id, await getDoneVaccineIds(db, b.id));
      plan = allBabiesPlan(babies, done, new Date(), t, lang);
    }
    await N.cancelAllScheduledNotificationsAsync();
    if (!on) return;
    await ensureChannel(); // re-created each sync so its name follows the current language
    for (const r of plan) {
      await N.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, data: { babyId: r.babyId } },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: "vaccines" },
      });
    }
  } catch (e) {
    console.warn("syncVaccineReminders failed", e);
    (await monitoring()).reportError("reminders", e);
  }
}
