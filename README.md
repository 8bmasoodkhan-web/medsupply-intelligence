# MedSupply Intelligence

PromptWars x Technical Community University, vertical: **The Last-Mile Healthcare Crisis** (medicine supply intelligence).

## The problem
Healthcare facilities run out of essential medicines while other nearby facilities hold unused or soon-to-expire stock. This project predicts shortages early and (coming next) recommends how to redistribute and reorder stock.

## Approach and logic
- **Simulated data only** (`src/data.js`): 4 facilities, 5 medicines, batch-level stock with expiry dates, and 14 days of consumption history. A seeded generator keeps the numbers identical on every run.
- **Stockout prediction** (`src/stockout.js`):
  1. Forecast daily use with a weighted average of the last 7 days (newer days count more, so rising demand is noticed).
  2. Count only usable stock (batches not past their expiry date).
  3. Days left = usable stock / forecast daily use. Risk is *critical* at 3 days or fewer, *warning* at 7 days or fewer.
- **Expiry intelligence** (`src/expiry.js`): stock is used oldest-expiry-first. A batch's units that cannot be used at the forecast rate before it expires are flagged as at risk.
- **Redistribution** (`src/redistribution.js`): facilities at risk are matched with facilities holding surplus. Donors keep 14 days of their own cover, transfers stay within 25 km, the soonest-expiring batches go first, and a batch is sent only if the receiver can use it before expiry. Donors with expiring stock are preferred.
- **Procurement** (`src/procurement.js`): a reorder-point rule. When stock (plus incoming transfers) drops to the demand expected during lead time plus a 3-day buffer, order enough for lead time plus 14 days plus the buffer. Orders are marked urgent if stock runs out before delivery.
- **Explanations** (`src/explain.js`): each warning gets plain-language reasons (days left, rising use) and suggested actions, built from templates so every statement is traceable to the numbers.
- **Interface** (`index.html`, `src/app.js`): choose a facility to see its warnings, transfers, expiry risks and orders. Transfers have an "Approve" button (simulated) because a person should authorise them.

## Security and accessibility
- No secrets, no external services, no user-supplied data. The page builds elements with `textContent` (never `innerHTML`), and the small local server only serves `index.html` and `src/`, with a strict Content-Security-Policy.
- Semantic headings, table captions and header scopes, labelled controls, keyboard operable, visible focus, a skip link, status messages announced to screen readers, and risk shown as text as well as colour.

## Run it
Requires Node.js 20 or newer. No dependencies to install.

```
npm test        # run the automated tests
npm run demo    # print the report in the terminal
npm start       # serve the web page, then open http://localhost:3000
```

## Assumptions
- All data is simulated; no real patient or hospital records are used.
- "Today" is fixed at 2026-12-06 so results are repeatable.
- A batch is usable through its expiry date.
- Stock is consumed at the forecast daily rate, oldest expiry first.
- Transit takes 1 day; transfers beyond 25 km are not proposed.
- Supplier lead times are fixed per medicine (see `src/data.js`).
