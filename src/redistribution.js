import { daysBetween } from "./dates.js";

export const TARGET_COVER_DAYS = 14; // stock each facility should hold after a transfer
export const MAX_TRANSFER_KM = 25;
export const TRANSIT_DAYS = 1;

const keyOf = (facilityId, medicineId) => `${facilityId}|${medicineId}`;

/**
 * Match facilities facing a shortage with facilities holding surplus.
 * Rules: donors keep TARGET_COVER_DAYS of their own stock, transfers stay within
 * MAX_TRANSFER_KM, the soonest-expiring batches go first, and a batch is only sent
 * if the receiver can use it before it expires.
 */
export function suggestTransfers({ stockouts, inventory, distancesKm, expiryRisks = [], asOf }) {
  const rowByKey = new Map(stockouts.map((r) => [keyOf(r.facilityId, r.medicineId), r]));
  const surplus = new Map();
  for (const r of stockouts) {
    surplus.set(keyOf(r.facilityId, r.medicineId), Math.floor(r.usableQty - r.dailyUse * TARGET_COVER_DAYS));
  }
  const batchLeft = new Map();
  for (const facilityStock of Object.values(inventory)) {
    for (const batches of Object.values(facilityStock)) {
      for (const batch of batches) batchLeft.set(batch.batchId, batch.quantity);
    }
  }
  const expiryQty = new Map();
  for (const risk of expiryRisks) {
    const k = keyOf(risk.facilityId, risk.medicineId);
    expiryQty.set(k, (expiryQty.get(k) ?? 0) + risk.atRiskQty);
  }

  const transfers = [];
  const receivers = stockouts.filter((r) => r.risk !== "ok"); // already most urgent first
  for (const receiver of receivers) {
    let need = Math.ceil(receiver.dailyUse * TARGET_COVER_DAYS - receiver.usableQty);
    if (need <= 0) continue;

    const donors = stockouts
      .filter((d) => d.medicineId === receiver.medicineId && d.facilityId !== receiver.facilityId)
      .filter((d) => (distancesKm[d.facilityId]?.[receiver.facilityId] ?? Infinity) <= MAX_TRANSFER_KM)
      .filter((d) => surplus.get(keyOf(d.facilityId, d.medicineId)) > 0)
      .sort((a, b) => {
        const expiryDiff =
          (expiryQty.get(keyOf(b.facilityId, b.medicineId)) ?? 0) -
          (expiryQty.get(keyOf(a.facilityId, a.medicineId)) ?? 0);
        if (expiryDiff !== 0) return expiryDiff;
        return distancesKm[a.facilityId][receiver.facilityId] - distancesKm[b.facilityId][receiver.facilityId];
      });

    for (const donor of donors) {
      if (need <= 0) break;
      const donorKey = keyOf(donor.facilityId, donor.medicineId);
      const batches = [...(inventory[donor.facilityId][donor.medicineId] ?? [])].sort((a, b) =>
        a.expiry < b.expiry ? -1 : a.expiry > b.expiry ? 1 : 0
      );
      const sent = [];
      for (const batch of batches) {
        if (need <= 0 || surplus.get(donorKey) <= 0) break;
        const daysToExpiry = daysBetween(asOf, batch.expiry);
        if (daysToExpiry < TRANSIT_DAYS) continue;
        const receiverCapacity = Math.floor(receiver.dailyUse * (daysToExpiry - TRANSIT_DAYS));
        const quantity = Math.min(need, surplus.get(donorKey), batchLeft.get(batch.batchId), receiverCapacity);
        if (quantity <= 0) continue;
        batchLeft.set(batch.batchId, batchLeft.get(batch.batchId) - quantity);
        surplus.set(donorKey, surplus.get(donorKey) - quantity);
        need -= quantity;
        sent.push({ batchId: batch.batchId, quantity, expiry: batch.expiry });
      }
      if (sent.length > 0) {
        transfers.push({
          medicineId: receiver.medicineId,
          fromId: donor.facilityId,
          toId: receiver.facilityId,
          quantity: sent.reduce((s, b) => s + b.quantity, 0),
          batches: sent,
          distanceKm: distancesKm[donor.facilityId][receiver.facilityId],
          receiverDaysLeft: receiver.daysLeft,
        });
      }
    }
  }
  return transfers;
}
