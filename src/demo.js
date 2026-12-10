import * as data from "./data.js";
import { analyze } from "./analysis.js";

const result = analyze({ ...data, asOf: data.AS_OF });
console.log(`Medicine supply report as of ${data.AS_OF}\n`);
for (const e of result.explanations) {
  console.log(`[${e.risk.toUpperCase()}] ${e.headline}`);
  e.reasons.forEach((r) => console.log(`  Why: ${r}`));
  e.actions.forEach((a) => console.log(`  Do:  ${a}`));
  console.log("");
}
console.log(`Expiry risks: ${result.expiryRisks.length}, transfers: ${result.transfers.length}, orders: ${result.orders.length}`);
