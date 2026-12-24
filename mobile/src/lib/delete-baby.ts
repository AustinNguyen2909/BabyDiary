// Deleting a baby: order of the steps. Native parts (kv, file deletion) are injected, so this runs under node --test.
import { deleteBaby, getEntry, type Baby } from "./db.ts";
import { clearDraft, draftOwner, DRAFT_KEY, parseDraft, type Draft, type Files } from "./draft.ts";
import { exportSettled } from "./export.ts";

type Store = { getItemSync(k: string): string | null; setItemSync(k: string, v: string): void; removeItemSync(k: string): void };
type Db = Parameters<typeof deleteBaby>[0];
export type Deps = { kv: Store; drop: (f: Files) => Promise<void>; settled?: () => Promise<void> };

/** Throws only when the DB delete fails (nothing changed then). Draft and file cleanup after the commit is best effort. */
export async function removeBaby(db: Db, baby: Baby, babies: Baby[], { kv, drop, settled = exportSettled }: Deps): Promise<void> {
  await settled(); // never delete files under a running export
  let draft: Draft | null = null;
  try {
    draft = parseDraft(kv.getItemSync(DRAFT_KEY));
  } catch {} // a broken store means no draft
  if (draft) {
    const owner = (await getEntry(db, draft.entryId))?.baby_id ?? draftOwner(draft, babies)?.id; // a saved entry knows its baby best
    if (owner !== baby.id) draft = null;
  }
  const files = await deleteBaby(db, baby.id);
  if (draft) {
    files.photos.push(...draft.added.photos);
    files.audio.push(...draft.added.audio);
    try {
      clearDraft(kv, draft.entryId);
    } catch {}
  }
  try {
    await drop(files);
  } catch {}
}
