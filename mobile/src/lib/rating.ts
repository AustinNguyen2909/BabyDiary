// When to ask for a store rating (docs/prerelease_plan.md §4). Pure: the store and the system API are passed in.
type Store = { getItemSync(key: string): string | null; setItemSync(key: string, value: string): void };
type Review = { isAvailableAsync(): Promise<boolean>; requestReview(): Promise<void> };
export type Moment = { kind: "book" } | { kind: "entries"; edit: boolean; count: () => Promise<number> };

export const ratingKey = (kind: Moment["kind"]) => `rating.asked.${kind}`;
export const newRun = () => ({ asked: false, errored: false });
export const appRun = newRun();

/** Asks at most once per moment ever and once per app run, never after an error. Never throws. */
export async function askForRating(moment: Moment, deps: { store: Store; review: Review; active: () => boolean }, run = appRun): Promise<void> {
  try {
    const { store, review, active } = deps;
    const key = ratingKey(moment.kind);
    if (moment.kind === "entries" && (moment.edit || (await moment.count()) < 10)) return;
    if (!(await review.isAvailableAsync())) return;
    // checked after the last await, so two moments can't both pass
    if (run.asked || run.errored || !active() || store.getItemSync(key)) return;
    store.setItemSync(key, "1");
    run.asked = true;
    await review.requestReview();
  } catch {
    // not reported: a rating prompt is never worth an error
  }
}
