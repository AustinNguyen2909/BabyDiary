import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("../backend/migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        // Never let tests reach the production D1/R2 that wrangler.jsonc marks "remote" (setup wipes tables).
        remoteBindings: false,
        miniflare: { bindings: { TEST_MIGRATIONS: migrations, RESEND_API_KEY: "re_test", FROM_EMAIL: "BabyDiary <support@example.test>" } },
      }),
    ],
    test: { setupFiles: ["./test/setup.ts"] },
  };
});
