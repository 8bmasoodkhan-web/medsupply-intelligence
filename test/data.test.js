import { test } from "node:test";
import assert from "node:assert/strict";
import {
  facilities, medicines, inventory, consumption, distancesKm, generateHistory, HISTORY_DAYS,
} from "../src/data.js";

test("every facility has inventory and history for every medicine", () => {
  for (const f of facilities) {
    for (const m of medicines) {
      assert.ok(inventory[f.id][m.id].length > 0, `${f.id}/${m.id} inventory`);
      assert.equal(consumption[f.id][m.id].length, HISTORY_DAYS, `${f.id}/${m.id} history`);
    }
  }
});

test("quantities and usage are whole, non-negative numbers", () => {
  for (const f of facilities) {
    for (const m of medicines) {
      for (const batch of inventory[f.id][m.id]) {
        assert.ok(Number.isInteger(batch.quantity) && batch.quantity >= 0);
      }
      for (const units of consumption[f.id][m.id]) {
        assert.ok(Number.isInteger(units) && units >= 0);
      }
    }
  }
});

test("distances are defined between every pair of facilities", () => {
  for (const a of facilities) {
    for (const b of facilities) {
      if (a.id !== b.id) assert.ok(distancesKm[a.id][b.id] > 0);
    }
  }
});

test("generateHistory is repeatable for the same seed", () => {
  assert.deepEqual(generateHistory(7, 3, 0.02), generateHistory(7, 3, 0.02));
});
