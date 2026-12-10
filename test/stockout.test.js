import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, daysBetween } from "../src/dates.js";
import {
  forecastDailyUse,
  usableQuantity,
  daysOfStockLeft,
  classifyRisk,
  predictStockouts,
} from "../src/stockout.js";

test("addDays moves forward, including across month and year ends", () => {
  assert.equal(addDays("2026-12-06", 4), "2026-12-10");
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
});

test("daysBetween counts whole days", () => {
  assert.equal(daysBetween("2026-12-06", "2026-12-28"), 22);
});

test("forecastDailyUse of steady usage equals that usage", () => {
  assert.equal(forecastDailyUse([10, 10, 10, 10]), 10);
});

test("forecastDailyUse weights recent days more", () => {
  // weights 1,2,3 -> (1*1 + 2*2 + 3*3) / 6 = 14/6
  assert.ok(Math.abs(forecastDailyUse([1, 2, 3]) - 14 / 6) < 1e-9);
  // rising usage forecasts higher than a plain average
  assert.ok(forecastDailyUse([1, 2, 3, 4, 5, 6, 7]) > 4);
});

test("forecastDailyUse of empty history is 0", () => {
  assert.equal(forecastDailyUse([]), 0);
});

test("usableQuantity ignores expired batches but keeps ones expiring today", () => {
  const batches = [
    { batchId: "old", quantity: 10, expiry: "2026-12-05" },
    { batchId: "today", quantity: 5, expiry: "2026-12-06" },
    { batchId: "later", quantity: 20, expiry: "2027-01-01" },
  ];
  assert.equal(usableQuantity(batches, "2026-12-06"), 25);
});

test("daysOfStockLeft divides stock by daily use", () => {
  assert.equal(daysOfStockLeft(50, 10), 5);
  assert.equal(daysOfStockLeft(50, 0), Infinity);
});

test("classifyRisk uses the 3 and 7 day thresholds", () => {
  assert.equal(classifyRisk(3), "critical");
  assert.equal(classifyRisk(3.1), "warning");
  assert.equal(classifyRisk(7), "warning");
  assert.equal(classifyRisk(7.1), "ok");
  assert.equal(classifyRisk(Infinity), "ok");
});

test("predictStockouts flags the shortage and sorts most urgent first", () => {
  const facilities = [{ id: "A" }, { id: "B" }];
  const medicines = [{ id: "X" }];
  const inventory = {
    A: { X: [{ batchId: "a1", quantity: 5, expiry: "2027-06-30" }] },
    B: { X: [{ batchId: "b1", quantity: 100, expiry: "2027-06-30" }] },
  };
  const consumption = { A: { X: [1, 1, 1, 1, 1, 1, 1] }, B: { X: [2, 2, 2, 2, 2, 2, 2] } };
  const rows = predictStockouts({ facilities, medicines, inventory, consumption, asOf: "2026-12-06" });

  assert.equal(rows[0].facilityId, "A");
  assert.equal(rows[0].risk, "warning"); // 5 days left
  assert.equal(rows[0].stockoutDate, "2026-12-11");
  assert.equal(rows[1].facilityId, "B");
  assert.equal(rows[1].risk, "ok"); // 50 days left
});

test("expired stock does not count towards what is left", () => {
  const facilities = [{ id: "A" }];
  const medicines = [{ id: "X" }];
  const inventory = {
    A: { X: [{ batchId: "a1", quantity: 100, expiry: "2026-12-01" }] },
  };
  const consumption = { A: { X: [5, 5, 5, 5, 5, 5, 5] } };
  const [row] = predictStockouts({ facilities, medicines, inventory, consumption, asOf: "2026-12-06" });
  assert.equal(row.usableQty, 0);
  assert.equal(row.risk, "critical");
});
