import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { Text } from "react-native";

import { BabyForm, type BabyFields } from "@/components/BabyForm";
import { DeleteBaby } from "@/components/DeleteBaby";
import { Button, Section } from "@/components/ui";
import { t as tr } from "@/i18n/device";
import { upsertBaby } from "@/lib/babies";
import { useBaby } from "@/lib/baby-context";
import { saveBaby } from "@/lib/db";
import { syncVaccineReminders } from "@/lib/reminders";
import { makeStyles, type, FONT } from "@/theme";

const IDS = { back: "edit-baby-back", name: "edit-baby-name", birth: "edit-baby-birth-date", dueToggle: "edit-baby-due-toggle", due: "edit-baby-due-date", save: "edit-baby-save" };

export default function EditBaby() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { babies, setBabies } = useBaby();
  const current = babies.find((b) => b.id === id);
  const [initial] = useState(current); // keeps the screen filled while it closes after a delete
  const [deleting, setDeleting] = useState(false); // the delete dialog is open
  const styles = useStyles();
  if (!initial) return null;

  async function save(fields: BabyFields) {
    if (!current) return; // deleted: saveBaby is an upsert and would bring it back
    const next = { ...current, ...fields };
    await saveBaby(db, next);
    setBabies(upsertBaby(babies, next)); // not setBaby: editing must not change the active baby
    await syncVaccineReminders(db); // swallows its own errors
    router.back();
  }

  return (
    <BabyForm title={tr("editBaby.title")} ids={IDS} initial={initial} disabled={deleting || !current} onSave={save}>
      <Section>
        <Text style={styles.sectionTitle}>{tr("settings.bookTitle")}</Text>
        <Text style={styles.body}>{tr("settings.bookHelper")}</Text>
        <Button testID="edit-baby-book" variant="soft" label={tr("settings.bookButton")} accessibilityLabel={tr("settings.bookButton")} onPress={() => router.push({ pathname: "/book", params: { id: initial.id } })} />
      </Section>
      <DeleteBaby baby={current ?? initial} onBusyChange={setDeleting} />
    </BabyForm>
  );
}

const useStyles = makeStyles((t) => ({
  body: { fontFamily: FONT, fontSize: 13, lineHeight: 18, color: t.textMuted },
  sectionTitle: { ...type.bodyMedium, color: t.text },
}));
