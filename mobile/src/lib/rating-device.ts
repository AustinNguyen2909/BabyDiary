import Storage from "expo-sqlite/kv-store";
import * as StoreReview from "expo-store-review";
import { AppState } from "react-native";

import { askForRating, type Moment } from "./rating";

/** Fire and forget. The delay lets the composer or share sheet finish closing, so the system dialog isn't on a dismissing modal. */
export function rateAfter(moment: Moment) {
  setTimeout(() => askForRating(moment, { store: Storage, review: StoreReview, active: () => AppState.currentState === "active" }), 1000);
}
