/** Percent change in use: last 7 days vs the 7 days before. Null if unknown. */
export function usageTrendPercent(history) {
  if (history.length < 14) return null;
  const sum = (list) => list.reduce((s, x) => s + x, 0);
  const prior = sum(history.slice(-14, -7));
  if (prior === 0) return null;
  return Math.round(((sum(history.slice(-7)) - prior) / prior) * 100);
}

/** What to do about an expiring batch. */
export function expiryAction(risk, transfers, facilityName) {
  if (risk.expired) return "Already expired: remove from stock and dispose of it safely.";
  const transfer = transfers.find(
    (t) => t.fromId === risk.facilityId && t.batches.some((b) => b.batchId === risk.batchId)
  );
  if (transfer) return `Included in the proposed transfer to ${facilityName[transfer.toId]}.`;
  return "Use this batch first and offer the surplus to other facilities.";
}

/** Plain-language reasons and actions for every stockout warning. */
export function buildExplanations({ stockouts, transfers, orders, consumption, facilityName, medicineName }) {
  return stockouts
    .filter((row) => row.risk !== "ok")
    .map((row) => {
      const med = medicineName[row.medicineId];
      const fac = facilityName[row.facilityId];
      const reasons = [
        `${fac} has ${row.usableQty} usable units of ${med} and uses about ${row.dailyUse.toFixed(1)} per day, ` +
          `so it runs out in about ${row.daysLeft.toFixed(1)} days (${row.stockoutDate}).`,
      ];
      const trend = usageTrendPercent(consumption[row.facilityId][row.medicineId]);
      if (trend !== null && trend >= 15) {
        reasons.push(`Daily use is up ${trend}% over the last 7 days compared with the 7 days before.`);
      }

      const actions = [];
      const inbound = transfers.filter((t) => t.toId === row.facilityId && t.medicineId === row.medicineId);
      for (const t of inbound) {
        actions.push(
          `Transfer ${t.quantity} units from ${facilityName[t.fromId]} (${t.distanceKm} km away), ` +
            `sending its soonest-expiring stock first.`
        );
      }
      const order = orders.find((o) => o.facilityId === row.facilityId && o.medicineId === row.medicineId);
      if (order) {
        let text = `Order ${order.quantity} units (supplier lead time ${order.leadTimeDays} days).`;
        if (order.urgent) {
          text += inbound.length
            ? " Stock runs out before delivery, so the transfer covers the gap."
            : " Stock runs out before delivery and no nearby surplus was found: ask the supplier to expedite.";
        }
        actions.push(text);
      }
      if (actions.length === 0) actions.push("Monitor daily; no transfer or order is needed yet.");

      return {
        facilityId: row.facilityId,
        medicineId: row.medicineId,
        risk: row.risk,
        headline: `${med} at ${fac}`,
        reasons,
        actions,
      };
    });
}
