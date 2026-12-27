import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { back, HEIGHT, MENU, place, PLUS, SIZE, WIDTH, type Level } from "./add-menu.ts";

const levels = Object.keys(MENU) as Level[];

test("back goes up one level and closes from root", () => {
  assert.equal(back("log"), "health");
  assert.equal(back("health"), "root");
  assert.equal(back("root"), "closed");
});

test("every button leads to an existing screen or level", () => {
  for (const item of levels.flatMap((l) => MENU[l])) {
    if ("to" in item) assert.ok(existsSync(new URL(`../app${item.to.pathname}.tsx`, import.meta.url)), item.to.pathname);
    else assert.ok(levels.includes(item.next), item.next);
  }
});

test("buttons don't overlap and stay on screen on narrow phones", () => {
  for (const screen of [320, 360]) {
    for (const level of levels) {
      const at = MENU[level].map((i) => place(i, screen / 2));
      at.forEach((a, i) => {
        assert.ok(Math.abs(a.x) + WIDTH / 2 <= screen / 2, `${MENU[level][i].id} off ${screen}`);
        assert.ok(a.y - SIZE / 2 + HEIGHT < -PLUS / 2 || Math.abs(a.x) - WIDTH / 2 > PLUS / 2, `${MENU[level][i].id} covers +`);
        for (const b of at.slice(i + 1)) assert.ok(Math.abs(a.x - b.x) >= WIDTH || Math.abs(a.y - b.y) >= HEIGHT, `${level} overlap at ${screen}`);
      });
    }
  }
});
