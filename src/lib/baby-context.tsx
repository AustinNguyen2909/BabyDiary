import { createContext, useContext } from "react";
import type { Baby } from "./db";

export const BabyContext = createContext<{
  baby: Baby | null;
  setBaby: (b: Baby) => void;
}>({ baby: null, setBaby: () => {} });

export const useBaby = () => useContext(BabyContext);
