import { test } from "node:test";
import assert from "node:assert/strict";
import { findExpiryRisks } from "../src/expiry.js";
import { predictStockouts } from "../src/stockout.js";
import { suggestTransfers, MAX_TRANSFER_KM } from "../src/redistribution.js";
import { planProcurement } from "../src/procurement.js";
import { usageTrendPercent, expiryAction } from "../src/explain.js";

const asOf = "2026-12-06";
const facilities = [{ id: "A" }, { id: "B" }];
const medicines = [{ id: "X" }];
const flat = (n) => Array(14).fill(n);
const distancesKm = { A: { B: 6 }, B: { A: 6 } };

function fixture({ bBatches, distance = 6 }) {
  const inventory = {
    A: { X: [{ batchId: "a1", quantity: 5, expiry: "2027-06-30" }] },
    B: { X: bBatches },
  };
  const consumption = { A: { X: flat(1) }, B: { X: flat(1) } };
  const stockouts = predictStockouts({ facilities, medicines, inventory, consumption, asOf });
  const km = { A: { B: distance }, B: { A: distance } };
  const expiryRisks = findExpiryRisks({ facilities, medicines, inventory, consumption, asOf });
  return { inventory, consumption, stockouts, expiryRisks, km };
}

test("expiry: units that cannot be used before expiry are flagged", () => {
  const f = fixture({
    bBatches: [
      { batchId: "b1", quantity: 40, expiry: "2026-12-28" }, // 22 days, use 1/day -> 18 wasted
      { batchId: "b2", quantity: 60, expiry: "2027-08-31" },
    ],
  });
  const risk = f.expiryRisks.find((r) => r.batchId === "b1");
  assert.equal(risk.atRiskQty, 18);
  assert.equal(risk.daysToExpiry, 22);
  assert.ok(!f.expiryRisks.some((r) => r.batchId === "b2"));
});

test("expiry: an already expired batch is entirely at risk", () => {
  const f = fixture({ bBatches: [{ batchId: "old", quantity: 10, expiry: "2026-12-01" }] });
  const risk = f.expiryRisks.find((r) => r.batchId === "old");
  assert.equal(risk.atRiskQty, 10);
  assert.equal(risk.expired, true);
});

test("redistribution: sends the soonest-expiring batch first, only what is needed", () => {
  const f = fixture({
    bBatches: [
      { batchId: "b2", quantity: 60, expiry: "2027-08-31" },
      { batchId: "b1", quantity: 40, expiry: "2026-12-28" },
    ],
  });
  const transfers = suggestTransfers({ ...f, distancesKm: f.km, asOf });
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].fromId, "B");
  assert.equal(transfers[0].toId, "A");
  assert.equal(transfers[0].quantity, 9); // 14 days of cover (14) - 5 on hand
  assert.equal(transfers[0].batches[0].batchId, "b1");
});

test("redistribution: a donor never drops below its own 14 days of cover", () => {
  const f = fixture({ bBatches: [{ batchId: "b1", quantity: 20, expiry: "2027-08-31" }] });
  const [t] = suggestTransfers({ ...f, distancesKm: f.km, asOf });
  assert.equal(t.quantity, 6); // donor surplus = 20 - 14
});

test("redistribution: facilities beyond the distance limit are not used", () => {
  const f = fixture({
    bBatches: [{ batchId: "b1", quantity: 100, expiry: "2027-08-31" }],
    distance: MAX_TRANSFER_KM + 1,
  });
  assert.equal(suggestTransfers({ ...f, distancesKm: f.km, asOf }).length, 0);
});

test("redistribution: a batch the receiver cannot use before expiry is not sent", () => {
  const f = fixture({ bBatches: [{ batchId: "b1", quantity: 100, expiry: "2026-12-07" }] });
  assert.equal(suggestTransfers({ ...f, distancesKm: f.km, asOf }).length, 0);
});

test("procurement: orders up to target when stock is below the reorder point", () => {
  const stockouts = [{ facilityId: "A", medicineId: "X", usableQty: 4, dailyUse: 2, daysLeft: 2 }];
  const [order] = planProcurement({ stockouts, leadTimeDays: { X: 5 } });
  assert.equal(order.quantity, 40); // 2 * (5 + 14 + 3) - 4
  assert.equal(order.urgent, true); // runs out in 2 days, delivery takes 5
});

test("procurement: no order when stock is ample, and transfers reduce the order", () => {
  const ample = [{ facilityId: "A", medicineId: "X", usableQty: 100, dailyUse: 2, daysLeft: 50 }];
  assert.equal(planProcurement({ stockouts: ample, leadTimeDays: { X: 5 } }).length, 0);

  const low = [{ facilityId: "A", medicineId: "X", usableQty: 4, dailyUse: 2, daysLeft: 2 }];
  const transfers = [{ toId: "A", medicineId: "X", quantity: 10 }];
  const [order] = planProcurement({ stockouts: low, transfers, leadTimeDays: { X: 5 } });
  assert.equal(order.quantity, 30);
});

test("explain: usage trend compares the last 7 days with the 7 before", () => {
  assert.equal(usageTrendPercent([...Array(7).fill(1), ...Array(7).fill(2)]), 100);
  assert.equal(usageTrendPercent([1, 2, 3]), null);
});

test("explain: expiry action mentions the transfer that includes the batch", () => {
  const names = { A: "Facility A", B: "Facility B" };
  const risk = { facilityId: "B", batchId: "b1", expired: false };
  const transfers = [{ fromId: "B", toId: "A", batches: [{ batchId: "b1" }] }];
  assert.match(expiryAction(risk, transfers, names), /Facility A/);
  assert.match(expiryAction(risk, [], names), /first/);
  assert.match(expiryAction({ ...risk, expired: true }, [], names), /expired/i);
});
