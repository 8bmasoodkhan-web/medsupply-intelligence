import { daysBetween } from "./dates.js";
import { forecastDailyUse } from "./stockout.js";

/**
 * Find batches likely to expire before they are used.
 * Stock is used oldest-expiry-first (FEFO). Before a batch expires, the
 * facility can use about dailyUse x daysToExpiry units in total; whatever
 * earlier batches do not consume is what this batch can use. The rest is at risk.
 */
export function findExpiryRisks({ facilities, medicines, inventory, consumption, asOf }) {
  const risks = [];
  for (const facility of facilities) {
    for (const medicine of medicines) {
      const batches = [...(inventory[facility.id]?.[medicine.id] ?? [])].sort((a, b) =>
        a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : 0
      );
      const dailyUse = forecastDailyUse(consumption[facility.id]?.[medicine.id] ?? []);
      let consumedEarlier = 0;
      for (const batch of batches) {
        const daysToExpiry = daysBetween(asOf, batch.expiry);
        const expired = daysToExpiry < 0;
        const capacity = expired ? 0 : Math.max(0, Math.floor(dailyUse * daysToExpiry - consumedEarlier));
        const atRiskQty = Math.max(0, batch.quantity - capacity);
        consumedEarlier += batch.quantity - atRiskQty;
        if (atRiskQty > 0) {
          risks.push({
            facilityId: facility.id,
            medicineId: medicine.id,
            batchId: batch.batchId,
            quantity: batch.quantity,
            expiry: batch.expiry,
            daysToExpiry,
            atRiskQty,
            expired,
          });
        }
      }
    }
  }
  return risks.sort((a, b) => a.daysToExpiry - b.daysToExpiry);
}
