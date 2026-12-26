// Expo glue for remote-config.ts.
import * as Application from "expo-application";
import Storage from "expo-sqlite/kv-store";
import { Platform } from "react-native";

import { fetchTimeout } from "./feedback-device";
import { loadConfig, needsUpdate, refreshConfig, type RemoteConfig } from "./remote-config";

export const storedConfig = () => loadConfig(Storage);

export const fetchConfig = () =>
  refreshConfig({ store: Storage, fetch: (url) => fetchTimeout(url, { method: "GET" }, 10_000), platform: Platform.OS });

export const isBlocked = (c: RemoteConfig | null) => needsUpdate(Application.nativeApplicationVersion, c?.minVersion);
