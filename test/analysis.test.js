import { test } from "node:test";
import assert from "node:assert/strict";
import * as data from "../src/data.js";
import { analyze } from "../src/analysis.js";
import { resolvePublicPath } from "../server.js";

const result = analyze({ ...data, asOf: data.AS_OF });

test("analysis: every warning has at least one reason and one action", () => {
  assert.ok(result.explanations.length > 0);
  for (const e of result.explanations) {
    assert.ok(e.reasons.length >= 1 && e.actions.length >= 1);
  }
});

test("analysis: transfers are consistent with batches and never go to the same place", () => {
  for (const t of result.transfers) {
    assert.notEqual(t.fromId, t.toId);
    assert.ok(t.quantity > 0);
    assert.equal(t.batches.reduce((s, b) => s + b.quantity, 0), t.quantity);
  }
});

test("analysis: no batch is sent more than it holds", () => {
  const sent = new Map();
  for (const t of result.transfers) {
    for (const b of t.batches) sent.set(b.batchId, (sent.get(b.batchId) ?? 0) + b.quantity);
  }
  const held = new Map();
  for (const stock of Object.values(data.inventory)) {
    for (const batches of Object.values(stock)) batches.forEach((b) => held.set(b.batchId, b.quantity));
  }
  for (const [id, qty] of sent) assert.ok(qty <= held.get(id), id);
});

test("server: only the page and src files can be requested", () => {
  assert.ok(resolvePublicPath("/"));
  assert.ok(resolvePublicPath("/src/app.js"));
  assert.equal(resolvePublicPath("/package.json"), null);
  assert.equal(resolvePublicPath("/../etc/passwd"), null);
  assert.equal(resolvePublicPath("/src/../package.json"), null);
});
