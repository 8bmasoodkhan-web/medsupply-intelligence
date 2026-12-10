import { addDays, daysBetween } from "./dates.js";

// Risk thresholds in days of stock left.
export const CRITICAL_DAYS = 3;
export const WARNING_DAYS = 7;

/**
 * Forecast daily use from recent history.
 * Recent days count more: with the last `window` days, the oldest gets
 * weight 1, the next 2, ... the newest gets weight `window`.
 * This reacts to rising demand but is still simple to explain.
 */
export function forecastDailyUse(history, window = 7) {
  const recent = history.slice(-window);
  if (recent.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  recent.forEach((units, i) => {
    const weight = i + 1;
    weightedSum += units * weight;
    totalWeight += weight;
  });
  return weightedSum / totalWeight;
}

/** Units that can still be used on `asOf` (a batch is usable through its expiry date). */
export function usableQuantity(batches, asOf) {
  return batches
    .filter((batch) => batch.expiry >= asOf)
    .reduce((sum, batch) => sum + batch.quantity, 0);
}

/** How many days the stock lasts at the forecast rate. Infinity if nothing is used. */
export function daysOfStockLeft(quantity, dailyUse) {
  if (dailyUse <= 0) return Infinity;
  return quantity / dailyUse;
}

export function classifyRisk(daysLeft) {
  if (daysLeft <= CRITICAL_DAYS) return "critical";
  if (daysLeft <= WARNING_DAYS) return "warning";
  return "ok";
}

/**
 * Predict stockouts for every facility/medicine pair.
 * Returns rows sorted with the most urgent first.
 */
export function predictStockouts({ facilities, medicines, inventory, consumption, asOf }) {
  const rows = [];
  for (const facility of facilities) {
    for (const medicine of medicines) {
      const batches = inventory[facility.id]?.[medicine.id] ?? [];
      const history = consumption[facility.id]?.[medicine.id] ?? [];
      const usableQty = usableQuantity(batches, asOf);
      const dailyUse = forecastDailyUse(history);
      const daysLeft = daysOfStockLeft(usableQty, dailyUse);
      rows.push({
        facilityId: facility.id,
        medicineId: medicine.id,
        usableQty,
        dailyUse,
        daysLeft,
        stockoutDate: Number.isFinite(daysLeft) ? addDays(asOf, Math.floor(daysLeft)) : null,
        risk: classifyRisk(daysLeft),
      });
    }
  }
  return rows.sort((x, y) => x.daysLeft - y.daysLeft);
}

export { daysBetween };
