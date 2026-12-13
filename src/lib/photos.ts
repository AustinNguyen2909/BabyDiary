import { randomUUID } from "expo-crypto";
import { Directory, File, Paths } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

const MAX_EDGE = 2000;
const photosDir = () => new Directory(Paths.document, "photos");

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
  // maxWidth/maxHeight downsample while decoding, so a 48 MP photo is never fully decoded
  const ctx = ImageManipulator.ImageManipulator.manipulate(asset.uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE });
  let ref: ImageManipulator.ImageRef | undefined;
  try {
    if (Math.max(asset.width, asset.height) > MAX_EDGE)
      ctx.resize(asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE });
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

export const photoUri = (fileName: string) => new File(photosDir(), fileName).uri;

/** Best effort: a missing or undeletable file is ignored. */
export function deletePhotoFiles(fileNames: string[]) {
  for (const n of fileNames) {
    try {
      const f = new File(photosDir(), n);
      if (f.exists) f.delete();
    } catch {}
  }
}
