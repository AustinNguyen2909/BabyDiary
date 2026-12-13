import { todayISO } from "./age.ts";
import { upcomingReminderDates, scheduleFor, type VaccineItem } from "./vaccines.ts";

export type Reminder = { id: string; date: Date; title: string; body: string };

// Pure: 7 days and 1 day before each upcoming due date, 09:00 local, future triggers only.
export function reminderPlan(babyName: string, birth: string, items: VaccineItem[], doneIds: Set<string>, now: Date): Reminder[] {
  const out: Reminder[] = [];
  for (const { dueDate, names } of upcomingReminderDates(birth, items, doneIds, todayISO(now))) {
    const [y, m, d] = dueDate.split("-").map(Number);
    for (const before of [7, 1]) {
      const date = new Date(y, m - 1, d - before, 9, 0, 0, 0);
      if (date <= now) continue;
      out.push({
        id: `vaccine-${dueDate}-${before}`,
        date,
        title: "Vaccines coming up",
        body: `${babyName}'s vaccines are ${before === 7 ? "coming up next week" : "tomorrow"}: ${names.join(", ")}`,
      });
    }
  }
  return out;
}

// Expo imports are dynamic so the pure part above stays runnable under `node --test`.
export async function ensureChannel() {
  const N = await import("expo-notifications");
  const { Platform } = await import("react-native");
  if (Platform.OS !== "android") return;
  await N.setNotificationChannelAsync("vaccines", { name: "Vaccine reminders", importance: N.AndroidImportance.DEFAULT });
}

// shortcut: Settings on/off toggle for reminders:enabled comes with the Settings screen (Week 6)
type SyncDb = Parameters<typeof import("./db.ts").getDoneVaccineIds>[0];
type SyncBaby = { name: string; birth_date: string; country: string };

// Calls are chained so an app-open sync can't interleave with a Log Done sync (cancel-all + schedule is not atomic).
let queue: Promise<void> = Promise.resolve();
export function syncVaccineReminders(db: SyncDb, baby: SyncBaby): Promise<void> {
  queue = queue.then(() => runSync(db, baby));
  return queue;
}

async function runSync(db: SyncDb, baby: SyncBaby) {
  try {
    const N = await import("expo-notifications");
    const { default: Storage } = await import("expo-sqlite/kv-store");
    const { getDoneVaccineIds } = await import("./db.ts");
    await N.cancelAllScheduledNotificationsAsync();
    if (Storage.getItemSync("reminders:enabled") !== "1" || !(await N.getPermissionsAsync()).granted) return;
    const schedule = scheduleFor(baby.country);
    if (!schedule) return;
    const plan = reminderPlan(baby.name, baby.birth_date, schedule.items, await getDoneVaccineIds(db), new Date());
    for (const r of plan) {
      await N.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.date, channelId: "vaccines" },
      });
    }
  } catch (e) {
    console.warn("syncVaccineReminders failed", e);
  }
}
