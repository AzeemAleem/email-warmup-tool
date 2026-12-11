# Rigid Box Public Calculator — Full Spec (A→Z)

Hand this document to another Cursor thread to implement the **public website** rigid-box calculator.

Source of truth: `email-warmup-tool` repo (internal rigid calculator), **current defaults**.
Public UI should typically show **only total USD + per-unit USD** (no rates, no line breakdown).

Related sibling doc: `docs/mailer-public-calculator-spec.md` (different product — do not mix formulas).

---

## 0) Product definition

**Rigid box** (greyboard core + wrap paper). Flat open size is a vertical strip of panels.

Visitor inputs:

| Input | Meaning |
|---|---|
| Length `L` | Long side of base |
| Width `W` | Short side / depth of base |
| Height `H` | Box height |
| Unit | `in` / `cm` / `mm` (costing uses inches) |
| Quantity `qty` | Whole number ≥ 1 |
| Paper type | `art` (default public) or `morocco` (optional) |
| Print sides | `none` \| `single` \| `double` |
| Color mode | `cmyk` (4) or `one` (1) — only if print on |
| Finishes | lamination, spot UV, foiling, embossing, debossing (toggles) |
| Shipping mode | `actual` (default) or `volumetric` |
| Profit ratio | default `1.5` |
| USD rate | default `255` PKR / USD |

### Always included (typical public quote)

1. Greyboard  
2. Paper (art wrap)  
3. Die  
4. Labor (= greyboard total)  
5. Shipping  

### Included only when selected / print on

- Lamination  
- Spot UV  
- Foiling  
- Embossing  
- Debossing  
- Printing  
- Plates  

> **Soft touch:** not a separate priced finish in this engine.  
> Public “Lamination” uses the matte-style formula below. If website UI shows Soft Touch, either map it to lamination or treat as custom quote until a distinct rate exists.

---

## 1) Open size (always first)

```text
openWidth  = L
openHeight = (3 × H) + (2 × W)
```

(Allowances default to 0 in repo.)

### Example: 10 × 8 × 3 in

```text
open = 10 × 25 in
```

### Art wrap piece (for nesting only)

```text
pieceW = openWidth  + 2
pieceH = openHeight + 2
→ piece = 12 × 27 in   // for 10×8×3
```

Padding defaults: **+2 in** on both axes.

---

## 2) Art sheet pool + nesting

Sheets (inches):

```text
20×30, 23×36, 25×36, 30×40, 30×50, 40×60
```

Rules:

1. Nest `pieceW × pieceH` on each sheet (rotation allowed).  
2. Pick best fit: lowest wastage %, then more pieces, then smaller sheet area.  
3. If none fit → **custom quote** (no auto paper/lamination price).

Example for piece 12×27: best often **40×60 @ 7 pcs/sheet**.

---

## 3) Wrap / sides multiplier

```text
wrap = printSides === "double" ? 2 : 1
```

So `none` and `single` both use wrap **1**.  
`double` uses wrap **2**.

This wrap multiplies art paper pieces and lamination sheet qty.

---

## 4) Cost lines (all PKR) — current repo defaults

### 4.1 Greyboard (always)

```text
gsm=1200, factor=400, divisor=15500, scale=100, markup=1.25

perUnit = round( (((openW × openH × 1200 × 400) / 15500) / 100) × 1.25 )
greyboardTotal = round(perUnit × qty)
```

### 4.2 Art paper (always if sheet fits)

```text
gsm=150, factor=500, divisor=3100, scale=500, markup=1.25
extraSheets = 200   // wastage per print side

perSheetRaw   = (sheetW × sheetH × 150 × 500) / 3100 / 500
costPerPiece  = round( (perSheetRaw / piecesPerSheet) × 1.25 )

piecesPerSide = qty + 200
piecesRequired = wrap × piecesPerSide
                 // single/none: 1×(qty+200)
                 // double:      2×(qty+200)

paperTotal = round(costPerPiece × piecesRequired)
```

If no sheet fits → exclude paper + warn / custom quote.

### 4.3 Die (always on public)

```text
dieTotal = 5000
```

### 4.4 Labor (always on public) — qty-tier fixed PKR

```text
qty ≤ 100            → 25,000
101–200              → 40,000
201–250              → 50,000
251–300              → 60,000
301–400              → 80,000
401–500              → 100,000
qty > 500            → 100,000 + ceil((qty − 500) / 100) × 20,000
                       (501–600 → 120k, 601–700 → 140k, …)
```

### 4.5 Lamination (optional finish)

Uses **recommended art sheet** size (not open size):

```text
divisor=144, rate=5   // matte-style

perSheet = round( (sheetW × sheetH / 144) × 5 )
lamQty   = wrap × (qty + 200)
laminationTotal = round(perSheet × lamQty)
```

No sheet / morocco → skip or N/A.

### 4.6 Spot UV (optional finish) — tiered

```text
fixedCost=10000, fixedMaxQty=200
midMaxQty=500, midRate=50, highRate=25

if qty <= 200:     spotUv = 10000
else if qty <= 500: spotUv = 50 × qty
else:               spotUv = 25 × qty
```

Examples:

| qty | Spot UV |
|---|---|
| 100 | 10,000 |
| 300 | 15,000 |
| 500 | 25,000 |
| 800 | 20,000 |

> Do **not** skip above 200 anymore (old website behavior). Use tiers.

### 4.7 Foiling (optional)

```text
foilingTotal = 10000
```

### 4.8 Embossing (optional)

```text
embossingTotal = 10000
```

### 4.9 Debossing (optional)

```text
debossTotal = 10000
```

### 4.10 Printing (only if print on)

```text
costPerColor = 3000
colors = cmyk ? 4 : 1
sides = wrap   // 1 or 2

printingTotal = colors × 3000 × sides
// CMYK double = 4 × 3000 × 2 = 24000
```

If print sides = `none` → omit printing.

### 4.11 Plates (only if print on) — qty tiered

```text
costPerPlate = 2000
base = colors × 2000 × sides
// CMYK double base = 16000

if qty <= 1000:       plates = base × 1
else if qty <= 2500:  plates = base × 2
else:                 plates = base × 3
```

### 4.12 Shipping — two modes

#### A) Actual weight (default public)

**Displayed open size stays unchanged.**  
Weight formula only adjusts width:

```text
weightW = openW + (2 × boxHeightIn)   // box H, not open H
weightH = openH
gsm = 1800
divisor = 15500
scale = 100
ratePerKg = 3000

perUnitKg = (weightW × weightH × 1800) / 15500 / 100
shippingTotal = round(perUnitKg × qty × 3000)
```

Example 10×8×3 (open 10×25):

```text
weight size = 10 + 2×3 = 16 × 25
perUnitKg   ≈ 0.464516
qty 500 ship ≈ 696,774 PKR
```

#### B) Volumetric weight (optional mode)

Uses **closed** box L×W×H in cm + air cartons:

```text
perUnitKg = (Lcm × Wcm × Hcm) / 5000
```

For each carton:

```text
unitsByVolume = max boxes fitting (6 orientations)
unitsByWeight = floor(billedKg / perUnitKg)
unitsPerCarton = min(volume, weight)
cartonsNeeded  = ceil(qty / unitsPerCarton)
chargeableKg   = cartonsNeeded × labeledKg   // bill rating, not fill
```

Pick carton with lowest `chargeableKg` (then fewer cartons, then smaller labeledKg).

```text
shippingTotal = round(chargeableKg × 3000)
```

Default carton catalog:

| Label | Size (in) | labeledKg (bill) | billedKg (fill) |
|---|---|---|---|
| 25 kg | 21×17×16 | 25 | 22 |
| 20 kg | 18.9×15.7×15.4 | 20 | 18 |
| 15 kg | 16.5×14.2×14.6 | 15 | 13 |
| 10 kg | 13.4×12.6×13.8 | 10 | 9 |
| 5 kg | 13.4×12.6×7.1 | 5 | 4.5 |
| 2.5 kg | 13.4×12.6×3.5 | 2.5 | 2.2 |
| 1.5 kg | 13.4×7.1×3.1 | 1.5 | 1.3 |

If no carton fits → custom quote / no shipping line.

---

## 5) Totals, profit, USD

```text
basePkr    = sum(included line totals)
sellingPkr = basePkr × profitRatio     // default 1.5
totalUsd   = sellingPkr / usdRate      // default 255
perUnitUsd = totalUsd / qty
```

Public visitor sees: **totalUsd**, **perUnitUsd**.

---

## 6) Worked checks (repo defaults)

### 6A) No print, no finishes, actual shipping

**10 × 8 × 3 in, qty 500**

```text
open           = 10 × 25
piece          = 12 × 27
weight size    = 16 × 25
sheet          ≈ 40×60 @ 7

greyboard      ≈ 48,385
paper          ≈ 14,518
die            =  5,000
labor          ≈ 48,385
shipping       ≈ 696,774

basePkr        ≈ 813,062
sellingPkr     ≈ 1,219,593   (@1.5)
totalUsd       ≈ $4,782.72   (@255)
perUnitUsd     ≈ $9.57
```

### 6B) Double print + all finishes (same size/qty)

Approx extras on top of base materials:

```text
paper doubles (wrap 2)
lamination large (sheet×rate×wrap×(qty+200))
spotUv = 25,000 (50×500)
printing = 24,000
plates = 16,000
foiling/emboss/deboss = 10,000 each
```

Fixture from repo run:

```text
basePkr ≈ 1,039,242
totalUsd ≈ $6,113.19
perUnitUsd ≈ $12.23
```

---

## 7) Finish / print scenario matrix

| Change | Effect |
|---|---|
| Print none → single | Still wrap 1; enable printing+plates (1 side) |
| Print → double | Paper & lamination wrap ×2; printing/plates ×2 sides |
| Lamination on | Add matte sheet formula |
| Spot UV on | Add tiered Spot UV |
| Foil / emboss / deboss on | +10,000 each |
| Soft touch UI | Map to lamination **or** custom quote (no separate formula) |
| Shipping actual → volumetric | Switch to carton billing; usually different total |
| Larger open / higher qty | Shipping rises; paper/lam rise with sheets |

---

## 8) What is still NOT in the number

- Taxes / duties / customs  
- Samples / prototypes  
- Inserts / foam / trays  
- Soft-touch as its own rate (unless you invent one)  
- Oversize that doesn’t fit art sheets → custom quote  

---

## 9) Public recommended defaults

```text
open: L × (3H+2W)
artPaddingIn = 2
greyboard: 1200 / 400 / 15500 / 100 / markup 1.25
art paper: 150 / 500 / 3100 / 500 / markup 1.25 / extra 200
die = 5000
labor = greyboard total
lamination: rate 5 / divisor 144
spotUv: 10000 / 200 / 500 / 50 / 25
foiling = 10000
embossing = 10000
debossing = 10000
printing: 3000 per color
plates: 2000 per plate + qty multipliers 1/2/3
weight GSM = 1800
weight width = openW + 2×boxH
shipping rate = 3000 / kg
volumetric divisor = 5000
profitRatio = 1.5
usdRate = 255
shippingMode default = actual
```

---

## 10) Suggested public API

### Request

```json
{
  "length": 10,
  "width": 8,
  "height": 3,
  "unit": "in",
  "quantity": 500,
  "printSides": "none",
  "printColorMode": "cmyk",
  "lamination": false,
  "spotUv": false,
  "foiling": false,
  "embossing": false,
  "debossing": false,
  "shippingMode": "actual"
}
```

### Response

```json
{
  "ok": true,
  "openSizeIn": { "width": 10, "height": 25 },
  "totalUsd": 4782.72,
  "perUnitUsd": 9.57,
  "currency": "USD",
  "customQuote": false
}
```

---

## 11) Pseudo-code (actual shipping path)

```js
function quoteRigidBox({
  L, W, H, unit, qty,
  printSides = "none",          // none | single | double
  printColorMode = "cmyk",
  lamination = false,
  spotUv = false,
  foiling = false,
  embossing = false,
  debossing = false,
  shippingMode = "actual",      // actual | volumetric
  profitRatio = 1.5,
  usdRate = 255,
}) {
  const { openW, openH } = calcRigidOpenInches(L, W, H, unit);
  const pieceW = openW + 2, pieceH = openH + 2;
  const sheet = recommendArtSheet(pieceW, pieceH); // or customQuote
  if (!sheet) return { customQuote: true };

  const wrap = printSides === "double" ? 2 : 1;
  const colors = printColorMode === "cmyk" ? 4 : 1;
  const printOn = printSides === "single" || printSides === "double";

  const greyPer = round((((openW*openH*1200*400)/15500)/100)*1.25);
  const greyboard = round(greyPer * qty);
  const labor = greyboard;
  const die = 5000;

  const perSheetRaw = (sheet.w*sheet.h*150*500)/3100/500;
  const costPerPiece = round((perSheetRaw / sheet.pcs) * 1.25);
  const paper = round(costPerPiece * wrap * (qty + 200));

  let lam = 0;
  if (lamination) {
    const perSheet = round(((sheet.w*sheet.h)/144)*5);
    lam = round(perSheet * wrap * (qty + 200));
  }

  let spot = 0;
  if (spotUv) {
    if (qty <= 200) spot = 10000;
    else if (qty <= 500) spot = 50 * qty;
    else spot = 25 * qty;
  }

  const foil = foiling ? 10000 : 0;
  const emb = embossing ? 10000 : 0;
  const deb = debossing ? 10000 : 0;

  let printing = 0, plates = 0;
  if (printOn) {
    printing = colors * 3000 * wrap;
    let basePlates = colors * 2000 * wrap;
    const mult = qty <= 1000 ? 1 : qty <= 2500 ? 2 : 3;
    plates = basePlates * mult;
  }

  let shipping = 0;
  if (shippingMode === "actual") {
    const wW = openW + 2 * toInches(H, unit);
    const perKg = (wW * openH * 1800) / 15500 / 100;
    shipping = round(perKg * qty * 3000);
  } else {
    shipping = volumetricShippingPKR({ L, W, H, unit, qty, rate: 3000 });
  }

  const basePkr = greyboard + paper + die + labor + lam + spot + foil + emb + deb + printing + plates + shipping;
  const sellingPkr = round(basePkr * profitRatio);
  const totalUsd = round(sellingPkr / usdRate);
  const perUnitUsd = round(totalUsd / qty);
  return { openW, openH, basePkr, sellingPkr, totalUsd, perUnitUsd };
}
```

---

## 12) Implementation order for the other thread

1. Open size + art piece (+2).  
2. Sheet nesting + custom-quote if none fit.  
3. Greyboard, paper, die, labor.  
4. Actual shipping (`openW+2H`, GSM 1800).  
5. Optional finishes: lamination, spot UV tiers, foil/emboss/deboss.  
6. Print + plates when sides single/double.  
7. Profit 1.5 + FX 255.  
8. (Phase 2) Volumetric air-carton shipping.  
9. Fixture: **10×8×3 / 500 / no print / no finishes → ~$9.57/unit**.

---

## 13) Repo file map

- Open size: `src/lib/rigidBoxCalc.ts`
- Art sheets/padding: `src/lib/rigidSheetSizes.ts`
- Config defaults: `src/lib/cost/costConfig.ts`
- Engine: `src/lib/cost/costEngine.ts`
- Greyboard / paper / lamination / spot UV / die / labor / printing / plates / foiling / embossing / deboss / shipping under `src/lib/cost/items/`
- Weight helpers: `src/lib/cost/items/weightCalc.ts`
- Air cartons: `src/lib/cost/airCartons.ts`
- Profit/FX: `src/lib/cost/calculationSnapshot.ts`
- Nesting: `src/lib/sheetNesting.ts` (`recommendBestSheet`)
- Tests: `scripts/test-rigid-cost.ts`

---

## 14) Acceptance checks

- [ ] Open for 10×8×3 = **10 × 25**
- [ ] Art piece = **12 × 27**
- [ ] Weight size (actual) = **16 × 25**, GSM **1800**
- [ ] No print/finishes qty 500 → ≈ **$9.57/unit** @ 255 / 1.5
- [ ] Double print doubles paper wrap
- [ ] Spot UV qty 500 = **25,000** (not skipped)
- [ ] Plates CMYK double qty 500 = **16,000**; qty 1500 = **32,000**
- [ ] Foil/emboss/deboss each add **10,000** before profit
- [ ] Lamination uses sheet size × 5 / 144 × wrap × (qty+200)
- [ ] Soft touch has no separate formula unless explicitly added
- [ ] Public response hides internal rates/lines

---

## 15) Rigid vs mailer (do not confuse)

| Topic | Rigid | Mailer |
|---|---|---|
| Open formula | `L` × `3H+2W` | `L+4H+13mm` × `2W+3H` |
| Core board | Greyboard | Stock cardboard/kraft |
| Wrap paper | Art sheet nesting | N/A (stock area formula) |
| Shipping | Actual (`+2H`, GSM 1800) or volumetric cartons | Padded × GSM 650 |
| Spot UV / foil / emboss / deboss | Yes | No in current engine |
| Soft touch | Not separate | Not separate |
| Print cost/color | 3000 | 4000 |
| Plates tier | ×1 / ×2 / ×3 | full / half / 0 |
