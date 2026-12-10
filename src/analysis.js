import { predictStockouts } from "./stockout.js";
import { findExpiryRisks } from "./expiry.js";
import { suggestTransfers } from "./redistribution.js";
import { planProcurement } from "./procurement.js";
import { buildExplanations } from "./explain.js";

/** Run the whole workflow: predict, find waste, redistribute, order, explain. */
export function analyze(data) {
  const { facilities, medicines, inventory, consumption, distancesKm, leadTimeDays, asOf } = data;
  const facilityName = Object.fromEntries(facilities.map((f) => [f.id, f.name]));
  const medicineName = Object.fromEntries(medicines.map((m) => [m.id, m.name]));

  const stockouts = predictStockouts(data);
  const expiryRisks = findExpiryRisks(data);
  const transfers = suggestTransfers({ stockouts, inventory, distancesKm, expiryRisks, asOf });
  const orders = planProcurement({ stockouts, transfers, leadTimeDays });
  const explanations = buildExplanations({
    stockouts, transfers, orders, consumption, facilityName, medicineName,
  });
  return { stockouts, expiryRisks, transfers, orders, explanations, facilityName, medicineName };
}
