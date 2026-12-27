import { createContext, useContext } from "react";
import type { Baby } from "./db";

export const BabyContext = createContext<{
  baby: Baby | null;
  babies: Baby[];
  /** Adds or replaces b in the list (by id) and makes it the active baby. */
  setBaby: (b: Baby) => void;
  /** Replaces the whole list. The active baby stays; if it is gone, the first one is. */
  setBabies: (list: Baby[]) => void;
}>({ baby: null, babies: [], setBaby: () => {}, setBabies: () => {} });

export const useBaby = () => useContext(BabyContext);
