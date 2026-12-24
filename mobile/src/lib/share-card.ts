/** Only diary and milestone entries can be shared as a card; vaccine and health never. */
export const isShareable = (category: string) => category === "diary" || category === "milestone";

/** Card text: the note, else the milestone label, else the category label. */
export const cardText = (e: { note: string | null; milestone_tag: string | null }, milestoneLabel: string | null, categoryLabel: string) =>
  e.note?.trim() || milestoneLabel || e.milestone_tag || categoryLabel;
