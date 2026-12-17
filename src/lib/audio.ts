import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";

export const audioDir = () => new Directory(Paths.document, "audio");

/** Moves a finished recording from the cache into the document folder; returns the relative file name. */
export async function storeRecording(cacheUri: string): Promise<string> {
  const dir = audioDir();
  dir.create({ idempotent: true, intermediates: true });
  const name = `${randomUUID()}.m4a`;
  await new File(cacheUri).move(new File(dir, name));
  return name;
}

/** Copies a stored recording inside the folder. The caller picks the new name, so it can delete a half-written copy. */
export const copyRecording = (name: string, to: string): Promise<void> => new File(audioDir(), name).copy(new File(audioDir(), to));

export const audioUri = (fileName: string) => new File(audioDir(), fileName).uri;

/** An error reading the file system counts as present: never drop a voice note on doubt. */
export const audioExists = (fileName: string) => {
  try {
    return new File(audioDir(), fileName).exists;
  } catch {
    return true;
  }
};

/** Best effort: a missing or undeletable file is ignored. */
export function deleteAudioFiles(fileNames: string[]) {
  for (const n of fileNames) {
    try {
      const f = new File(audioDir(), n);
      if (f.exists) f.delete();
    } catch {}
  }
}

/** Best effort delete of a file by full uri (an unstored recording in the cache). */
export function deleteUri(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {}
}
