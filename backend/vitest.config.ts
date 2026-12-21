import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: { bindings: { TEST_MIGRATIONS: migrations, RATE_SALT: "test-salt", TURNSTILE_SECRET: "test-secret", ALLOWED_ORIGINS: "https://babydiary.test" } },
      }),
    ],
    test: { setupFiles: ["./test/setup.ts"] },
  };
});
