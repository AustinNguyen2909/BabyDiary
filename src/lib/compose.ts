export const canSave = (note: string, photoCount: number, dateOk: boolean) =>
  dateOk && (note.trim() !== "" || photoCount > 0);

/** Files stored this session that the saved entry doesn't reference. */
export const unsavedFiles = (stored: string[], kept: string[]) => stored.filter((f) => !kept.includes(f));

/** "YYYY-MM-DD" to a local-midnight Date; null if malformed or not a real calendar day. */
export const parseISO = (iso: string | undefined) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
};
