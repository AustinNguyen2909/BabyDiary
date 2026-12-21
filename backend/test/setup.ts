import { beforeEach } from "vitest";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

await applyD1Migrations(env.DB, (env as unknown as { TEST_MIGRATIONS: never[] }).TEST_MIGRATIONS);

// Fresh rate counters for every test.
beforeEach(async () => {
  await env.DB.exec("DELETE FROM rate");
  for (const p of ["ios", "android"]) await (caches as unknown as { default: Cache }).default.delete(`https://api.test/v1/config?platform=${p}`);
});
