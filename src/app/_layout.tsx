import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";

import { DB_NAME, initDb } from "@/lib/db";

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DB_NAME} onInit={initDb}>
      <Stack />
    </SQLiteProvider>
  );
}
