import { useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";

import { Header } from "@/components/Header";
import { Button, Chip, FooterBar, Hint, Progress } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { todayISO } from "@/lib/age";
import { useBaby } from "@/lib/baby-context";
import { createBook, yearCount, yearHasEntries } from "@/lib/book";
import { reportError, track } from "@/lib/monitoring";
import { rateAfter } from "@/lib/rating-device";
import { makeStyles } from "@/theme";

export default function Book() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { babies } = useBaby();
  const baby = babies.find((b) => b.id === id) ?? null; // no fallback: a book of the wrong child is worse than none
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
    <View style={styles.screen}>
      <Header backTestID="book-back" title={tr("book.title")} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={styles.chips}>
          {Array.from({ length: years }, (_, i) => i + 1).map((n) => (
            <Chip key={n} testID={`book-year-${n}`} accessibilityLabel={tr("book.year", { n })} label={tr("book.year", { n })} selected={year === n} onPress={() => !busy && n !== year && (setYear(n), setHas(null), setError(false))} />
          ))}
        </View>
        {none && <Hint testID="book-empty">{tr("book.empty")}</Hint>}
      </ScrollView>
      <FooterBar>
        {error && <Hint testID="book-error">{tr("book.error")}</Hint>}
        <Progress>{progress && tr("book.busy", { n: Math.min(progress[0] + 1, progress[1]), total: progress[1] })}</Progress>
        <Button testID="book-create" label={tr("book.create")} loading={busy} accessibilityState={{ disabled: off }} disabled={off} onPress={create} />
      </FooterBar>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.bg },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 12, paddingTop: 8, paddingBottom: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
