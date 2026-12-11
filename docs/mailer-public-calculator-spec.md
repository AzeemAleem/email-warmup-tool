# Mailer Box Public Calculator — Full Spec (A→Z)

Hand this document to another Cursor thread to implement the **public website** mailer-box calculator.

Source of truth: `email-warmup-tool` repo (internal mailer calculator).
Public UI should show **only total USD + per-unit USD** (no rates, no line breakdown), unless you choose otherwise.

---

## 0) Product definition

**Mailer box type:** Roll-end tuck-top (RETT) with double side walls.

Visitor inputs:

| Input | Meaning |
|---|---|
| Length `L` | Long side of base |
| Width `W` | Short side / depth of base |
| Height `H` | Wall height |
| Unit | `in` / `cm` / `mm` (convert to inches for costing) |
| Quantity `qty` | Whole number ≥ 1 |
| Material | `cardboard` (default) or `kraft` |
| Print / lamination sides | `0`, `1`, or `2` (default `2`) |
| Color mode | `cmyk` (4 colors, default) or `one` (1 color) |
| Corrugation | on (default) / off |
| Profit ratio | default `1.5` (50% markup on base PKR) |
| USD rate | default `255` PKR per 1 USD |

Always-included cost lines (unless noted):

1. Stock  
2. Lamination (only if sides > 0)  
3. Plates  
4. Printing  
5. Die  
6. Cutting  
7. Pasting (finishing)  
8. Corrugation (optional; default on)  
9. Shipping  

---

## 1) Open size (always first)

Convert `L,W,H` to millimetres, then:

```text
foldAllowanceMm = 13          // ≈ 0.5118 in

openWidthMm  = Lmm + (4 × Hmm) + foldAllowanceMm
openHeightMm = (2 × Wmm) + (3 × Hmm)
```

Then convert open size to inches for costing.

### Example: 10 × 8 × 3 in

```text
openWidth  = 10 + 4×3 + 13/25.4 = 22.5118 in
openHeight = 2×8 + 3×3          = 25 in
```

### Layout idea (for context)

- Width direction: wing + side + base(L) + side + wing → `L + 4H` (+ fold)
- Height direction: front(H) + base(W) + back(H) + lid(W) + tuck(H) → `2W + 3H`

---

## 2) Two different paddings (do not mix)

### A) Nesting padding (sheet fit only)

Used only to choose which print sheet the dieline fits on:

```text
nestW = openWidthIn  + 1
nestH = openHeightIn + 1
```

Default nesting pad = **1 in** each side (not the same as stock pad).

### B) Stock / cost padding (money formulas)

Used for stock, lamination, corrugation, shipping:

```text
paddedW = round(openWidthIn  + 2)   // Math.round; .5 goes up
paddedH = round(openHeightIn + 2)
```

Default stock pad = **2 in**.

Example for 10×8×3:

```text
nest piece   = 23.5118 × 26
padded cost  = round(22.5118+2) × round(25+2) = 25 × 27
```

---

## 3) Sheet nesting (optimization / fit)

### Sheet pools

**STANDARD (preferred — 7):**  
`20×30, 22×28, 23×36, 25×36, 25×30, 30×40, 27×40`

**OUT (fallback — 10):**  
`22×32, 20×36, 22×34, 25×32, 25×34, 36×50, 30×50, 25×40, 31×43, 20×32`

### Nesting rules

1. Try to pack `nestW × nestH` on each sheet (allow rotation).
2. Prefer any **STANDARD** sheet that fits.
3. Only if none fit, use best **OUT** sheet.
4. Best among a batch: lowest wastage %, then more pieces, then smaller sheet area.
5. If nothing fits → **custom quote** (no auto price), or still price materials with sheet count formula and warn.

### Important for public costing

`piecesPerSheet` is mainly for nesting UI / info.  
**Stock cost does NOT use `qty / piecesPerSheet`.**  
Sheet count for money comes from the formula in §4.

---

## 4) Total sheets (printing sides driven)

`printSides` = lamination/print sides (`0|1|2`).  
For sheet formula, treat sides as:

```text
sidesForSheets = printSides >= 2 ? 2 : 1
```

(So sides `0` and `1` both use the 1-side sheet rule.)

```text
if qty <= 200:
  totalSheets = (sidesForSheets === 2) ? 600 : 400
else:
  totalSheets = (qty × sidesForSheets) + 200
```

Examples:

| qty | sides | totalSheets |
|---|---|---|
| 100 | 2 | 600 |
| 100 | 1 | 400 |
| 250 | 2 | 700 |
| 250 | 1 | 450 |
| 300 | 2 | 800 |
| 500 | 2 | 1200 |
| 500 | 1 | 700 |

Allow optional manual override of `totalSheets` if needed (internal tool has it; public can omit).

---

## 5) Cost lines (all PKR)

Defaults below are live repo defaults.

### 5.1 Stock (always)

```text
materialRate = cardboard ? 550 : kraft ? 450
gsmStock     = 350

weightUnit = (paddedW × paddedH × gsmStock × totalSheets) / 15500 / 100
stockTotal = round(weightUnit × materialRate)
```

### 5.2 Lamination (only if sides > 0)

```text
rate = 4.5
divisor = 144
sides = 0 | 1 | 2

if sides === 0: skip line (total 0)
else:
  laminationTotal = round( (paddedW × paddedH / 144) × 4.5 × totalSheets × sides )
```

### 5.3 Plates (always computed)

```text
colors = cmyk ? 4 : 1
costPerPlate = 4000
baseMaxQty = 1000
midMaxQty  = 2500

if qty <= 1000:
  platesTotal = colors × 4000          // CMYK = 16000
else if qty <= 2500:
  platesTotal = (colors × 4000) / 2    // CMYK = 8000
else:
  platesTotal = 0
```

> Note: this is **different from rigid boxes**. Mailer mid-tier is half, and above 2500 becomes 0.

### 5.4 Printing (always computed; scaled by sides)

Repo treats `costPerColor × colors` as the **2-side** total:

```text
costPerColor = 4000
bothSidesTotal = colors × 4000          // CMYK = 16000
printSides = clamp(sides, 0, 2)

printingTotal = round(bothSidesTotal × (printSides / 2))
```

So:

| sides | CMYK printing |
|---|---|
| 2 | 16000 |
| 1 | 8000 |
| 0 | 0 |

### 5.5 Die (always)

```text
dieTotal = 5000
```

### 5.6 Cutting (always)

```text
cuttingTotal = 5000
```

### 5.7 Pasting / finishing (always)

```text
pastingTotal = 5000
```

### 5.8 Corrugation (optional; default ON)

```text
ratePerRoll = 150
rollCapacity = 2400
pastingPerSheet = 10

pcsPerRoll = rollCapacity / paddedW
totalRolls = qty / pcsPerRoll
corrugationCost = totalRolls × ratePerRoll × paddedH
corrugationPasting = totalSheets × pastingPerSheet
corrugationTotal = round(corrugationCost + corrugationPasting)
```

If corrugation disabled → omit line.

### 5.9 Shipping (always)

Uses **padded** size and a **different GSM** from stock:

```text
gsmShip = 650
ratePerKg = 3000

totalWeightKg = (paddedW × paddedH × gsmShip × qty) / 15500 / 100
shippingTotal = round(totalWeightKg × ratePerKg)
```

> Mailer shipping is **not** the rigid volumetric/air-carton system.  
> It is a simple padded-open × GSM × qty formula.

---

## 6) Totals, profit, USD

```text
basePkr      = sum of included line totals
sellingPkr   = basePkr × profitRatio          // default 1.5
totalUsd     = sellingPkr / usdRate           // default 255
perUnitUsd   = totalUsd / qty
```

Public visitor should see:

- `totalUsd`
- `perUnitUsd`

Optionally hide PKR and all line items.

---

## 7) Worked check (repo defaults)

**Inputs:** 10 × 8 × 3 in, qty **500**, cardboard, sides **2**, CMYK, corrugation **ON**, profit **1.5**, FX **255**

```text
open           = 22.5118 × 25 in
padded         = 25 × 27 in
totalSheets    = 500×2 + 200 = 1200
nest piece     = 23.5118 × 26 → best STANDARD ~ 25×30 (1 up)

Approx lines (PKR):
  stock        ≈ 100,596.77
  lamination   ≈  50,625.00
  plates       =  16,000.00
  printing     =  16,000.00
  die          =   5,000.00
  cutting      =   5,000.00
  pasting      =   5,000.00
  corrugation  ≈  33,093.75
  shipping     ≈ 424,596.77

basePkr        ≈ 655,912.29
sellingPkr     ≈ 983,868.44
totalUsd       ≈ $3,858.31
perUnitUsd     ≈ $7.72
```

Use this as a regression fixture on the website.

---

## 8) Scenario matrix (what must change when)

| Change | Effect |
|---|---|
| Bigger L/W/H | Larger open → larger padded → stock/lam/corrugation/shipping rise |
| Cardboard → Kraft | Stock uses 450 instead of 550 (cheaper stock) |
| Sides 2 → 1 | Fewer sheets; lamination halves; printing halves |
| Sides → 0 | No lamination line; printing 0; sheets use 1-side rule |
| CMYK → 1-color | Plates/printing use 1 color (much cheaper) |
| qty ≤ 200 | Sheet floor kicks in (400 or 600) |
| qty 1001–2500 | Plates become half |
| qty > 2500 | Plates become 0 |
| Corrugation off | Remove corrugation line only |
| qty up | Shipping rises linearly with qty; sheets rise after 200 |

---

## 9) Public website recommended defaults

```text
foldAllowanceMm     = 13
nestingPaddingIn    = 1
stockPaddingIn      = 2
stockGsm            = 350
shippingGsm         = 650
cardboardRate       = 550
kraftRate           = 450
laminationRate      = 4.5
laminationDivisor   = 144
laminationSides     = 2
corrugationEnabled  = true
corrugationRate     = 150
rollCapacity        = 2400
corrugationPasting  = 10
platesCostPerPlate  = 4000
printingCostPerColor= 4000
die                 = 5000
cutting             = 5000
pasting             = 5000
shippingRatePerKg   = 3000
profitRatio         = 1.5
usdRate             = 255
printColorMode      = cmyk
materialType        = cardboard
```

---

## 10) Suggested public API shape

### Request

```json
{
  "length": 10,
  "width": 8,
  "height": 3,
  "unit": "in",
  "quantity": 500,
  "materialType": "cardboard",
  "sides": 2,
  "printColorMode": "cmyk",
  "corrugationEnabled": true
}
```

### Response (public)

```json
{
  "ok": true,
  "openSizeIn": { "width": 22.5118, "height": 25 },
  "totalUsd": 3858.31,
  "perUnitUsd": 7.72,
  "currency": "USD",
  "customQuote": false
}
```

If oversize / no sheet fit (optional policy):

```json
{
  "ok": false,
  "customQuote": true,
  "reason": "No standard sheet fits this size"
}
```

---

## 11) Implementation order (for the other Cursor thread)

1. Open-size function (+ fold 13 mm).  
2. Padded size helper (`+2`, `Math.round`).  
3. `calcMailerTotalSheets(qty, sides)`.  
4. Stock / lamination / plates / printing / fixed lines.  
5. Corrugation toggle.  
6. Shipping (padded × GSM 650).  
7. Profit + FX.  
8. Nesting (can be phase 2 if public only needs price; still needed for custom-quote detection).  
9. Fixture test: **10×8×3 / 500 / sides2 / cardboard / corrugation on → ~$7.72/unit @ 255**.

---

## 12) Explicit non-goals / differences from rigid

- No greyboard / art-paper wrap count.  
- No rigid open formula (`L` × `3H+2W`).  
- No rigid actual-weight (`openW + 2H`) and no volumetric air-carton billing.  
- Mailer plates tiering is half/zero, not ×2/×3.  
- Mailer printing default per-color is **4000**, not rigid’s 3000.  
- Two paddings (nesting 1" vs cost 2").  
- Shipping GSM **650**, stock GSM **350**.

---

## 13) Pseudo-code (end-to-end)

```js
function quoteMailerBox({
  L, W, H, unit, qty,
  materialType = "cardboard",
  sides = 2,
  printColorMode = "cmyk",
  corrugationEnabled = true,
  profitRatio = 1.5,
  usdRate = 255,
}) {
  // 1) open size in inches
  const { openW, openH } = calcMailerOpenInches(L, W, H, unit, foldMm = 13);

  // 2) padded for money
  const paddedW = Math.round(openW + 2);
  const paddedH = Math.round(openH + 2);

  // 3) sheets
  const sidesForSheets = sides >= 2 ? 2 : 1;
  const totalSheets =
    qty <= 200
      ? (sidesForSheets === 2 ? 600 : 400)
      : qty * sidesForSheets + 200;

  const colors = printColorMode === "cmyk" ? 4 : 1;
  const materialRate = materialType === "cardboard" ? 550 : 450;

  // 4) lines
  const stock =
    round(((paddedW * paddedH * 350 * totalSheets) / 15500 / 100) * materialRate);

  const lamination =
    sides > 0
      ? round(((paddedW * paddedH) / 144) * 4.5 * totalSheets * sides)
      : 0;

  let plates = colors * 4000;
  if (qty > 2500) plates = 0;
  else if (qty > 1000) plates = plates / 2;

  const printing = round(colors * 4000 * (Math.max(0, Math.min(2, sides)) / 2));

  const die = 5000, cutting = 5000, pasting = 5000;

  let corrugation = 0;
  if (corrugationEnabled) {
    const pcsPerRoll = 2400 / paddedW;
    const rolls = qty / pcsPerRoll;
    corrugation = round(rolls * 150 * paddedH + totalSheets * 10);
  }

  const shipWeight = (paddedW * paddedH * 650 * qty) / 15500 / 100;
  const shipping = round(shipWeight * 3000);

  const basePkr =
    stock + lamination + plates + printing + die + cutting + pasting + corrugation + shipping;

  const sellingPkr = round(basePkr * profitRatio);
  const totalUsd = round(sellingPkr / usdRate);
  const perUnitUsd = round(totalUsd / qty);

  return { openW, openH, paddedW, paddedH, totalSheets, basePkr, sellingPkr, totalUsd, perUnitUsd };
}
```

---

## 14) Repo file map (if implementing by porting code)

- Open size: `src/lib/mailerBoxCalc.ts`
- Config defaults: `src/lib/cost/mailerCostConfig.ts`
- Engine: `src/lib/cost/mailerCostEngine.ts`
- Stock: `src/lib/cost/items/mailerStockCost.ts`
- Lamination: `src/lib/cost/items/mailerLaminationCost.ts`
- Corrugation: `src/lib/cost/items/mailerCorrugationCost.ts`
- Shipping: `src/lib/cost/items/mailerShippingCost.ts`
- Sheets: `src/lib/sheetSizes.ts`
- Nesting: `src/lib/sheetNesting.ts` (`recommendSheet`)
- Profit/FX helper: `src/lib/cost/calculationSnapshot.ts`
- Tests: `scripts/test-mailer-cost.ts`

---

## 15) Acceptance checks for the other thread

- [ ] 10×8×3 in open ≈ **22.5118 × 25**
- [ ] padded ≈ **25 × 27**
- [ ] qty 500 / sides 2 → sheets **1200**
- [ ] qty 100 / sides 2 → sheets **600**
- [ ] qty 100 / sides 1 → sheets **400**
- [ ] cardboard stock uses **550**, kraft **450**
- [ ] sides 2 CMYK printing **16000**, sides 1 **8000**, sides 0 **0**
- [ ] plates: ≤1000 = full, 1001–2500 = half, >2500 = 0
- [ ] shipping GSM **650** on padded size
- [ ] corrugation can be disabled
- [ ] final public quote ≈ **$7.72/unit** for the worked example @ FX 255 / profit 1.5
- [ ] public response hides internal rates/line items
