// Simulated data only. No real patient or hospital records are used.
// Consumption history is generated with a seeded random generator, so the
// same numbers appear on every run (important for repeatable tests).

export const AS_OF = "2026-12-06"; // the "today" the simulation is based on
export const HISTORY_DAYS = 14;

export const medicines = [
  { id: "M1", name: "Paracetamol 500 mg" },
  { id: "M2", name: "Amoxicillin 500 mg" },
  { id: "M3", name: "ORS sachets" },
  { id: "M4", name: "Metformin 500 mg" },
  { id: "M5", name: "Salbutamol inhaler" },
];

export const facilities = [
  { id: "A", name: "City General Hospital" },
  { id: "B", name: "Eastside Health Centre" },
  { id: "C", name: "Riverside Clinic" },
  { id: "D", name: "Northgate Primary Care" },
];

// Straight-line distance in km between facilities (used for transfers later).
export const distancesKm = {
  A: { B: 6, C: 14, D: 9 },
  B: { A: 6, C: 11, D: 15 },
  C: { A: 14, B: 11, D: 7 },
  D: { A: 9, B: 15, C: 7 },
};

// Stock on hand, split into batches so each batch has its own expiry date.
const b = (batchId, quantity, expiry) => ({ batchId, quantity, expiry });
export const inventory = {
  A: {
    M1: [b("A-M1-1", 5, "2027-06-30")],
    M2: [b("A-M2-1", 80, "2027-03-31")],
    M3: [b("A-M3-1", 20, "2027-01-15")],
    M4: [b("A-M4-1", 150, "2027-08-31")],
    M5: [b("A-M5-1", 12, "2027-05-31")],
  },
  B: {
    M1: [b("B-M1-1", 40, "2026-12-28"), b("B-M1-2", 60, "2027-08-31")],
    M2: [b("B-M2-1", 10, "2027-03-31")],
    M3: [b("B-M3-1", 15, "2027-02-28")],
    M4: [b("B-M4-1", 60, "2027-07-31")],
    M5: [b("B-M5-1", 25, "2027-06-30")],
  },
  C: {
    M1: [b("C-M1-1", 20, "2027-05-31")],
    M2: [b("C-M2-1", 15, "2027-04-30")],
    M3: [b("C-M3-1", 50, "2026-12-20"), b("C-M3-2", 70, "2027-09-30")],
    M4: [b("C-M4-1", 90, "2027-08-31")],
    M5: [b("C-M5-1", 6, "2027-05-31")],
  },
  D: {
    M1: [b("D-M1-1", 60, "2027-07-31")],
    M2: [b("D-M2-1", 40, "2027-05-31")],
    M3: [b("D-M3-1", 30, "2027-04-30")],
    M4: [b("D-M4-1", 20, "2027-08-31")],
    M5: [b("D-M5-1", 30, "2027-06-30")],
  },
};

// [facility][medicine] -> [typical units used per day, growth per day].
// A growth of 0.05 means usage has been rising about 5% per day.
const usageProfile = {
  A: { M1: [1.3, 0.05], M2: [3, 0], M3: [4, 0.02], M4: [5, 0], M5: [0.8, 0] },
  B: { M1: [1.5, 0], M2: [2.5, 0.03], M3: [1, 0], M4: [4, 0], M5: [0.5, 0] },
  C: { M1: [1.2, 0], M2: [1.5, 0], M3: [3, 0], M4: [3, 0], M5: [0.9, 0] },
  D: { M1: [2, 0], M2: [2, 0], M3: [1.5, 0], M4: [3, 0], M5: [1, 0] },
};

// Small seeded random number generator (mulberry32): same seed, same numbers.
function seededRandom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Daily usage for the last `days` days, oldest first, whole units, never negative.
export function generateHistory(seed, base, growthPerDay, days = HISTORY_DAYS) {
  const random = seededRandom(seed);
  const history = [];
  for (let i = 0; i < days; i++) {
    const level = base * (1 + growthPerDay * (i - (days - 1)));
    const noise = 1 + (random() - 0.5) * 0.4; // +/- 20% day-to-day variation
    history.push(Math.max(0, Math.round(level * noise)));
  }
  return history;
}

export const consumption = {};
let seed = 1;
for (const f of facilities) {
  consumption[f.id] = {};
  for (const m of medicines) {
    const [base, growth] = usageProfile[f.id][m.id];
    consumption[f.id][m.id] = generateHistory(seed++, base, growth);
  }
}

// Supplier lead time in days (how long a purchase order takes to arrive).
export const leadTimeDays = { M1: 5, M2: 7, M3: 4, M4: 7, M5: 10 };
