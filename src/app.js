import * as data from "./data.js";
import { analyze } from "./analysis.js";
import { expiryAction } from "./explain.js";

const result = analyze({ ...data, asOf: data.AS_OF });
const { facilityName, medicineName } = result;
const approved = new Set();

// Build elements with textContent only (never innerHTML) so data can never inject markup.
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function list(items) {
  const ul = el("ul");
  items.forEach((t) => ul.append(el("li", t)));
  return ul;
}

function table(caption, headers, rows) {
  const wrap = el("div", undefined, "scroll");
  const t = el("table");
  t.append(el("caption", caption));
  const head = el("tr");
  headers.forEach((h) => { const th = el("th", h); th.scope = "col"; head.append(th); });
  t.append(el("thead")).firstChild.append(head);
  const body = el("tbody");
  rows.forEach((cells) => {
    const tr = el("tr");
    cells.forEach((c) => tr.append(c instanceof Node ? c : el("td", String(c))));
    body.append(tr);
  });
  t.append(body);
  wrap.append(t);
  return wrap;
}

function riskCell(risk) {
  const td = el("td");
  td.append(el("span", risk === "critical" ? "Critical" : "Warning", `badge ${risk}`));
  return td;
}

function section(title, ...children) {
  const s = el("section");
  s.append(el("h2", title), ...children);
  return s;
}

const transferKey = (t) => `${t.fromId}>${t.toId}>${t.medicineId}`;

function render() {
  const view = document.getElementById("facility").value;
  const mine = (id) => view === "all" || id === view;
  const results = document.getElementById("results");
  results.replaceChildren();

  const explanations = result.explanations.filter((e) => mine(e.facilityId));
  const transfers = result.transfers.filter((t) => mine(t.fromId) || mine(t.toId));
  const stockouts = result.stockouts.filter((r) => r.risk !== "ok" && mine(r.facilityId));
  const expiry = result.expiryRisks.filter((r) => mine(r.facilityId));
  const orders = result.orders.filter((o) => mine(o.facilityId));

  document.getElementById("status").textContent =
    `${explanations.length} shortage warnings, ${transfers.length} proposed transfers, ` +
    `${expiry.length} batches at risk of expiring, ${orders.length} suggested orders.`;

  const advice = explanations.length
    ? explanations.map((e) => {
        const card = el("article", undefined, `card ${e.risk}`);
        const h = el("h3");
        h.append(el("span", e.risk === "critical" ? "Critical: " : "Warning: ", `badge ${e.risk}`), e.headline);
        card.append(h, el("h4", "Why"), list(e.reasons), el("h4", "Suggested action"), list(e.actions));
        return card;
      })
    : [el("p", "No shortage warnings for this view.", "empty")];
  results.append(section("Shortage warnings and what to do", ...advice));

  const transferRows = transfers.map((t) => {
    const actionCell = el("td");
    const button = el("button", approved.has(transferKey(t)) ? "Approved (simulated)" : "Approve transfer");
    button.type = "button";
    button.disabled = approved.has(transferKey(t));
    button.setAttribute("aria-label",
      `Approve transfer of ${t.quantity} ${medicineName[t.medicineId]} from ${facilityName[t.fromId]} to ${facilityName[t.toId]}`);
    button.addEventListener("click", () => {
      approved.add(transferKey(t));
      render();
      document.getElementById("status").textContent = `Transfer of ${t.quantity} ${medicineName[t.medicineId]} approved (simulated).`;
    });
    actionCell.append(button);
    return [medicineName[t.medicineId], facilityName[t.fromId], facilityName[t.toId], t.quantity,
      t.batches.map((b) => `${b.batchId} (${b.quantity}, expires ${b.expiry})`).join("; "), `${t.distanceKm} km`, actionCell];
  });
  results.append(section("Proposed transfers",
    transferRows.length
      ? table("Stock transfers awaiting approval", ["Medicine", "From", "To", "Units", "Batches", "Distance", "Action"], transferRows)
      : el("p", "No transfers proposed for this view.", "empty")));

  results.append(section("Stockout predictions",
    stockouts.length
      ? table("Medicines predicted to run out soon", ["Risk", "Facility", "Medicine", "Usable units", "Use per day", "Days left", "Runs out"],
          stockouts.map((r) => [riskCell(r.risk), facilityName[r.facilityId], medicineName[r.medicineId], r.usableQty,
            r.dailyUse.toFixed(1), r.daysLeft.toFixed(1), r.stockoutDate]))
      : el("p", "No stockout risks for this view.", "empty")));

  results.append(section("Expiry risks",
    expiry.length
      ? table("Batches likely to expire before use", ["Facility", "Medicine", "Batch", "Expires", "Days left", "Units at risk", "Action"],
          expiry.map((r) => [facilityName[r.facilityId], medicineName[r.medicineId], r.batchId, r.expiry, r.daysToExpiry,
            r.atRiskQty, expiryAction(r, result.transfers, facilityName)]))
      : el("p", "No expiry risks for this view.", "empty")));

  results.append(section("Procurement plan",
    orders.length
      ? table("Suggested purchase orders", ["Urgency", "Facility", "Medicine", "Order units", "Lead time"],
          orders.map((o) => [o.urgent ? "Urgent: runs out before delivery" : "Routine", facilityName[o.facilityId],
            medicineName[o.medicineId], o.quantity, `${o.leadTimeDays} days`]))
      : el("p", "No orders needed for this view.", "empty")));
}

const select = document.getElementById("facility");
select.append(new Option("All facilities", "all"));
data.facilities.forEach((f) => select.append(new Option(f.name, f.id)));
select.addEventListener("change", render);
render();
