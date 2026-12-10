export const REVIEW_DAYS = 14; // how many days of demand each order should cover beyond lead time
export const SAFETY_DAYS = 3; // extra buffer for demand spikes

/**
 * Reorder-point rule. Order when stock (plus incoming transfers) falls to the
 * demand expected during lead time + safety buffer; order up to demand for
 * lead time + review period + safety buffer.
 */
export function planProcurement({ stockouts, transfers = [], leadTimeDays }) {
  const inbound = new Map();
  for (const t of transfers) {
    const k = `${t.toId}|${t.medicineId}`;
    inbound.set(k, (inbound.get(k) ?? 0) + t.quantity);
  }
  const orders = [];
  for (const row of stockouts) {
    const lead = leadTimeDays[row.medicineId];
    const position = row.usableQty + (inbound.get(`${row.facilityId}|${row.medicineId}`) ?? 0);
    const reorderPoint = row.dailyUse * (lead + SAFETY_DAYS);
    if (row.dailyUse <= 0 || position > reorderPoint) continue;
    const orderUpTo = row.dailyUse * (lead + REVIEW_DAYS + SAFETY_DAYS);
    orders.push({
      facilityId: row.facilityId,
      medicineId: row.medicineId,
      quantity: Math.ceil(orderUpTo - position),
      leadTimeDays: lead,
      urgent: row.daysLeft < lead, // stock runs out before an order could arrive
    });
  }
  return orders.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}
