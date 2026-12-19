import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

const MAX_EDGE = 2000;
export const photosDir = () => new Directory(Paths.document, "photos");

export type PickedPhoto = { uri: string; width: number; height: number };

export async function pickPhotos(limit: number): Promise<PickedPhoto[]> {
  if (limit <= 0) return [];
  const r = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    orderedSelection: true,
  });
  return r.canceled ? [] : r.assets.map(({ uri, width, height }) => ({ uri, width, height }));
}

/** Resizes (long edge <= 2000), saves as JPEG 0.8 and returns the relative file name. */
export async function storePhoto(asset: PickedPhoto): Promise<string> {
  // maxWidth/maxHeight cap the decoded size (checked on device: 4500x3000 -> 2000x1333); no resize from picker dims, which can be EXIF-swapped
  const ctx = ImageManipulator.ImageManipulator.manipulate(asset.uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE });
  let ref: ImageManipulator.ImageRef | undefined;
  try {
    ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.8 });
    const dir = photosDir();
    dir.create({ idempotent: true, intermediates: true });
    const name = `${randomUUID()}.jpg`;
    await new File(out.uri).move(new File(dir, name));
    return name;
  } finally {
    ref?.release();
    ctx.release();
  }
}

/** Copies a stored photo inside the folder. The caller picks the new name, so it can delete a half-written copy. */
export const copyPhoto = (name: string, to: string): Promise<void> => new File(photosDir(), name).copy(new File(photosDir(), to));

export const photoUri = (fileName: string) => new File(photosDir(), fileName).uri;

/** An error reading the file system counts as present: never drop a photo on doubt. */
export const photoExists = (fileName: string) => {
  try {
    return new File(photosDir(), fileName).exists;
  } catch {
    return true;
  }
};

/** Best effort: a missing or undeletable file is ignored. */
export function deletePhotoFiles(fileNames: string[]) {
  for (const n of fileNames) {
    try {
      const f = new File(photosDir(), n);
      if (f.exists) f.delete();
    } catch {}
  }
}
