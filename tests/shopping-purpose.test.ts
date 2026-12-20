import assert from "node:assert/strict";
import { test } from "node:test";

import { cleanPurpose, shoppingPurposes } from "../src/lib/purpose.ts";

test("cleanPurpose trimmar och gör tomt till null", () => {
  assert.equal(cleanPurpose("  Nyårsefterrätt  "), "Nyårsefterrätt");
  assert.equal(cleanPurpose("Taco   kväll"), "Taco kväll");
  assert.equal(cleanPurpose("   "), null);
  assert.equal(cleanPurpose(null), null);
});

test("shoppingPurposes slår ihop oavsett versaler och räknar kvarvarande", () => {
  const result = shoppingPurposes([
    { purpose: "Nyårsefterrätt", done: false },
    { purpose: "nyårsefterrätt", done: true },
    { purpose: "Nyårsefterrätt", done: false },
    { purpose: "Tacokväll", done: false },
    { purpose: null, done: false },
  ]);
  assert.deepEqual(result, [
    { purpose: "Nyårsefterrätt", open: 2 },
    { purpose: "Tacokväll", open: 1 },
  ]);
});
