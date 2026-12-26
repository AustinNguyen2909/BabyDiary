import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Chip, Hint, Icon, Progress } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { createBook, yearCount, yearHasEntries } from "@/lib/book";
import { reportError, track } from "@/lib/monitoring";
import { rateAfter } from "@/lib/rating-device";
import { makeStyles, radius, type, useTheme } from "@/theme";

export default function Book() {
  const db = useSQLiteContext();
  const { baby } = useBaby();
  const { top, bottom } = useSafeAreaInsets();
  const years = baby ? yearCount(baby.birth_date, todayISO()) : 0;
  const [year, setYear] = useState(Math.max(years, 1));
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [error, setError] = useState(false);
  const [has, setHas] = useState<boolean | null>(null); // null while checking
  const busyRef = useRef(false);
  useEffect(() => track("book_opened"), []);
  useEffect(() => {
    if (!baby || years === 0) return;
    let live = true;
    yearHasEntries(db, baby.id, baby.birth_date, year, todayISO()).then((h) => live && setHas(h), () => live && setHas(false));
    return () => { live = false; };
  }, [db, baby, years, year]);
  const styles = useStyles();
  const { tokens: t } = useTheme();
  if (!baby) return null;

  async function create() {
    if (busyRef.current || !baby) return;
    busyRef.current = true;
    setError(false);
    setProgress([0, 1]);
    try {
      if ((await createBook(db, baby, year, (done, total) => setProgress([done, total]))) !== "ok") setError(true);
      else rateAfter({ kind: "book" });
    } catch (e) {
      reportError("book", e);
      setError(true);
    } finally {
      busyRef.current = false;
      setProgress(null);
    }
  }

  const busy = !!progress;
  const none = years === 0 || has === false;
  const off = busy || none || has === null;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: top + 16, paddingBottom: bottom + 40 }]}>
      <Pressable testID="book-back" accessibilityRole="button" accessibilityLabel={tr("common.back")} onPress={() => router.back()} hitSlop={8} style={styles.back}>
        <Icon name="chevronLeft" size={20} color={t.text} />
      </Pressable>
      <Text accessibilityRole="header" style={styles.title}>{tr("book.title")}</Text>
      <View style={styles.chips}>
        {Array.from({ length: years }, (_, i) => i + 1).map((n) => (
          <Chip key={n} testID={`book-year-${n}`} accessibilityLabel={tr("book.year", { n })} label={tr("book.year", { n })} selected={year === n} onPress={() => !busy && n !== year && (setYear(n), setHas(null), setError(false))} />
        ))}
      </View>
      {none && <Hint testID="book-empty">{tr("book.empty")}</Hint>}
      {error && <Hint testID="book-error">{tr("book.error")}</Hint>}
      <Progress>{progress && tr("book.busy", { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })}</Progress>
      <Button testID="book-create" label={tr("book.create")} loading={busy} accessibilityState={{ disabled: off }} disabled={off} onPress={create} style={styles.cta} />
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { backgroundColor: t.bg },
  content: { paddingHorizontal: 20, gap: 12 },
  back: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: "center", justifyContent: "center" },
  title: { ...type.display, color: t.text, marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cta: { marginTop: 12 },
}));
