import type { SQLiteDatabase } from "expo-sqlite";

import { deleteAudioFiles } from "./audio";
import { unreferenced, type Files } from "./draft";
import { deletePhotoFiles } from "./photos";

/** The only way a session or draft file is deleted: names a photo or audio row still uses are kept. */
export async function dropFiles(db: SQLiteDatabase, f: Files) {
  const u = await unreferenced(db, f);
  deletePhotoFiles(u.photos);
  deleteAudioFiles(u.audio);
}
