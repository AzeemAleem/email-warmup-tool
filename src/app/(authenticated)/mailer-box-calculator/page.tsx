"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ClipboardDocumentIcon,
  ArrowPathIcon,
  ChevronDownIcon,
  CheckIcon,
  BookmarkIcon,
} from "@heroicons/react/24/outline";
import { clsx } from "clsx";
import { Card } from "@/components/ui/Card";
import { SheetOptimization } from "@/components/mailer/SheetOptimization";
import {
  CostTotalsStickyBar,
  CostTotalsSummary,
} from "@/components/cost/CostTotalsSummary";
import { MailerCostCalculation } from "@/components/cost/MailerCostCalculation";
import {
  calcMailerBox,
  convertLength,
  DEFAULT_OPTIONS,
  formatLength,
  fromMm,
  openSizeToAllUnits,
  toMm,
  type LengthUnit,
  type MailerBoxResultAllUnits,
} from "@/lib/mailerBoxCalc";
import {
  DEFAULT_MAILER_COST_CONFIG,
  type MailerCostConfig,
  type MailerMaterialType,
} from "@/lib/cost/mailerCostConfig";
import {
  calcMailerTotalSheets,
  runMailerCostEngine,
  type MailerCostEngineResult,
} from "@/lib/cost/mailerCostEngine";
import { parseExtraTotal } from "@/lib/cost/items/extraCost";
import {
  SaveToProjectModal,
  type EditCalculationMeta,
} from "@/components/project/SaveToProjectModal";
import {
  ProjectPicker,
  type ProjectSelection,
} from "@/components/project/ProjectPicker";
import { parseProjectSize } from "@/lib/projectSize";
import { toMailerLaminationSides } from "@/lib/projectPrintSides";
import { formatProjectQuantity } from "@/lib/projectQuantities";
import { ProjectQuantityOptions } from "@/components/project/ProjectQuantitiesInput";
import { ProjectRequirementsPanel } from "@/components/project/ProjectRequirementsPanel";
import { buildCalculationCore } from "@/lib/cost/calculationSnapshot";
import {
  editMetaFromSaved,
  mergeCostConfigFromSnapshot,
  restoreArtSheetKey,
  restoreExtraRaw,
  restoreLineOverride,
  snapBool,
  snapNum,
  snapStr,
  type SavedCalculationResponse,
} from "@/lib/cost/savedCalculation";
import { parseQuantity, quantityError } from "@/lib/cost/costEngine";
import { recommendSheet } from "@/lib/sheetNesting";
import { ALL_SHEETS, sheetKey } from "@/lib/sheetSizes";

const UNITS: LengthUnit[] = ["mm", "cm", "in"];

const UNIT_FULL: Record<LengthUnit, string> = {
  mm: "millimetres",
  cm: "centimetres",
  in: "inches",
};

type FieldKey = "length" | "width" | "height";

function parsePositive(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function fieldError(raw: string, touched: boolean): string | null {
  if (!touched && raw.trim() === "") return null;
  if (raw.trim() === "") return "Required";
  const n = Number(raw);
  if (Number.isNaN(n)) return "Must be a number";
  if (!Number.isFinite(n)) return "Invalid value";
  if (n === 0) return "Must be greater than zero";
  if (n < 0) return "Must be positive";
  return null;
}

function formatForInput(value: number, unit: LengthUnit): string {
  const decimals = unit === "in" ? 4 : 3;
  const rounded = Math.round(value * 10 ** decimals) / 10 ** decimals;
  return String(parseFloat(rounded.toFixed(decimals)));
}

export default function MailerBoxCalculatorPage() {
  return (
    <Suspense
      fallback={
        <div className="text-sm text-gray-400 py-8">Loading calculator…</div>
      }
    >
      <MailerBoxCalculatorForm />
    </Suspense>
  );
}

function MailerBoxCalculatorForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editCalcId = searchParams.get("calc");

  const [unit, setUnit] = useState<LengthUnit>("in");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [touched, setTouched] = useState<Record<FieldKey, boolean>>({
    length: false,
    width: false,
    height: false,
  });
  const [showFoldAdvanced, setShowFoldAdvanced] = useState(false);
  const [foldAllowanceMm, setFoldAllowanceMm] = useState(
    DEFAULT_OPTIONS.foldAllowanceMm,
  );
  const [foldInput, setFoldInput] = useState(() =>
    formatForInput(fromMm(DEFAULT_OPTIONS.foldAllowanceMm, "in"), "in"),
  );
  const [paddingWIn, setPaddingWIn] = useState(DEFAULT_OPTIONS.paddingWIn ?? 1);
  const [paddingHIn, setPaddingHIn] = useState(DEFAULT_OPTIONS.paddingHIn ?? 1);
  const [paddingWInput, setPaddingWInput] = useState(
    String(DEFAULT_OPTIONS.paddingWIn ?? 1),
  );
  const [paddingHInput, setPaddingHInput] = useState(
    String(DEFAULT_OPTIONS.paddingHIn ?? 1),
  );
  const [copied, setCopied] = useState(false);
  const [openOverride, setOpenOverride] = useState(false);
  const [openWidthRaw, setOpenWidthRaw] = useState("");
  const [openHeightRaw, setOpenHeightRaw] = useState("");

  // Cost calculation state
  const [quantityRaw, setQuantityRaw] = useState("");
  const [quantityTouched, setQuantityTouched] = useState(false);
  const [profitRatioRaw, setProfitRatioRaw] = useState("1.5");
  const [extraRaw, setExtraRaw] = useState("");
  const [clientName, setClientName] = useState("");
  const [linkedProject, setLinkedProject] = useState<ProjectSelection | null>(
    null,
  );
  const [mailerCostConfig, setMailerCostConfig] = useState<MailerCostConfig>(() => ({
    ...DEFAULT_MAILER_COST_CONFIG,
  }));
  const [materialType, setMaterialType] = useState<MailerMaterialType>("cardboard");
  /** Print + lamination sides (0 / 1 / 2). Default both sides. */
  const [laminationSides, setLaminationSides] = useState(2);
  const [corrugationEnabled, setCorrugationEnabled] = useState(true);
  const [printColorMode, setPrintColorMode] = useState<"one" | "cmyk">("cmyk");
  const [totalSheetsOverride, setTotalSheetsOverride] = useState(false);
  const [totalSheetsManualRaw, setTotalSheetsManualRaw] = useState("");
  const [stockOverride, setStockOverride] = useState(false);
  const [stockManualRaw, setStockManualRaw] = useState("");
  const [laminationOverride, setLaminationOverride] = useState(false);
  const [laminationManualRaw, setLaminationManualRaw] = useState("");
  const [platesOverride, setPlatesOverride] = useState(false);
  const [platesManualRaw, setPlatesManualRaw] = useState("");
  const [printingOverride, setPrintingOverride] = useState(false);
  const [printingManualRaw, setPrintingManualRaw] = useState("");
  const [dieOverride, setDieOverride] = useState(false);
  const [dieManualRaw, setDieManualRaw] = useState("");
  const [cuttingOverride, setCuttingOverride] = useState(false);
  const [cuttingManualRaw, setCuttingManualRaw] = useState("");
  const [pastingOverride, setPastingOverride] = useState(false);
  const [pastingManualRaw, setPastingManualRaw] = useState("");
  const [corrugationOverride, setCorrugationOverride] = useState(false);
  const [corrugationManualRaw, setCorrugationManualRaw] = useState("");
  const [shippingOverride, setShippingOverride] = useState(false);
  const [shippingManualRaw, setShippingManualRaw] = useState("");
  const [artSheetKeyOverride, setArtSheetKeyOverride] = useState<string | null>(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [editCalculation, setEditCalculation] =
    useState<EditCalculationMeta | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editCalcId));
  const [editLoadError, setEditLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!editCalcId) {
      setEditCalculation(null);
      setLoadingEdit(false);
      setEditLoadError(null);
      return;
    }

    let cancelled = false;
    setLoadingEdit(true);
    setEditLoadError(null);

    fetch(`/api/calculations/${editCalcId}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Estimation not found");
        return res.json() as Promise<SavedCalculationResponse>;
      })
      .then((calc) => {
        if (cancelled) return;
        if (calc.type === "RIGID_BOX") {
          router.replace(`/rigid-box-calculator?calc=${encodeURIComponent(calc.id)}`);
          return;
        }

        const snap = calc.snapshot ?? {};
        const nextUnit =
          snap.unit === "mm" || snap.unit === "cm" || snap.unit === "in"
            ? snap.unit
            : "in";
        setUnit(nextUnit);
        setLength(snapStr(snap.length));
        setWidth(snapStr(snap.width));
        setHeight(snapStr(snap.height));
        setTouched({ length: true, width: true, height: true });
        setQuantityRaw(snapStr(snap.quantity));
        setQuantityTouched(true);
        const ratio = snapNum(snap.profitRatio);
        setProfitRatioRaw(ratio != null ? String(ratio) : "1.5");
        setClientName(snapStr(snap.clientName));
        setExtraRaw(restoreExtraRaw(snap));

        const material =
          snap.material === "kraft" || snap.material === "cardboard"
            ? snap.material
            : "cardboard";
        setMaterialType(material);

        const sides = snapNum(snap.laminationSides);
        setLaminationSides(
          sides != null ? Math.max(0, Math.min(2, Math.round(sides))) : 2,
        );
        setCorrugationEnabled(snapBool(snap.corrugationEnabled, true));
        setPrintColorMode(snap.printColorMode === "one" ? "one" : "cmyk");

        const foldMm = snapNum(snap.foldAllowanceMm);
        if (foldMm != null && foldMm >= 0) {
          setFoldAllowanceMm(foldMm);
          setFoldInput(formatForInput(fromMm(foldMm, nextUnit), nextUnit));
        }
        const padW = snapNum(snap.paddingWIn);
        const padH = snapNum(snap.paddingHIn);
        if (padW != null && padW >= 0) {
          setPaddingWIn(padW);
          setPaddingWInput(String(padW));
        }
        if (padH != null && padH >= 0) {
          setPaddingHIn(padH);
          setPaddingHInput(String(padH));
        }

        const openWIn = snapNum(snap.openWidthIn);
        const openHIn = snapNum(snap.openHeightIn);
        const restoreOpen =
          snapBool(snap.openOverride, false) ||
          (typeof snap.openOverride !== "boolean" &&
            openWIn != null &&
            openHIn != null);
        if (restoreOpen && openWIn != null && openHIn != null) {
          setOpenOverride(true);
          const rawW = snapStr(snap.openWidthRaw);
          const rawH = snapStr(snap.openHeightRaw);
          setOpenWidthRaw(
            rawW ||
              formatForInput(convertLength(openWIn, "in", nextUnit), nextUnit),
          );
          setOpenHeightRaw(
            rawH ||
              formatForInput(convertLength(openHIn, "in", nextUnit), nextUnit),
          );
        } else {
          setOpenOverride(false);
          setOpenWidthRaw("");
          setOpenHeightRaw("");
        }

        if (typeof snap.totalSheetsOverride === "boolean") {
          setTotalSheetsOverride(snap.totalSheetsOverride);
          setTotalSheetsManualRaw(
            snap.totalSheetsOverride ? snapStr(snap.totalSheetsManualRaw) : "",
          );
        } else {
          // Older saves: lock the sheet count that was used at save time
          const stockItem = Array.isArray(snap.items)
            ? (
                snap.items as {
                  id?: string;
                  meta?: { totalSheets?: unknown };
                }[]
              ).find((i) => i?.id === "stock")
            : undefined;
          const savedSheets = snapNum(stockItem?.meta?.totalSheets);
          if (savedSheets != null && savedSheets >= 1) {
            setTotalSheetsOverride(true);
            setTotalSheetsManualRaw(String(savedSheets));
          } else {
            setTotalSheetsOverride(false);
            setTotalSheetsManualRaw("");
          }
        }

        const applyOv = (
          setterOv: (v: boolean) => void,
          setterRaw: (v: string) => void,
          overrideKey: string,
          rawKey: string,
          itemId: string,
        ) => {
          const ov = restoreLineOverride(snap, { overrideKey, rawKey, itemId });
          setterOv(ov.override);
          setterRaw(ov.raw);
        };
        applyOv(setStockOverride, setStockManualRaw, "stockOverride", "stockManualRaw", "stock");
        applyOv(
          setLaminationOverride,
          setLaminationManualRaw,
          "laminationOverride",
          "laminationManualRaw",
          "lamination",
        );
        applyOv(setPlatesOverride, setPlatesManualRaw, "platesOverride", "platesManualRaw", "plates");
        applyOv(
          setPrintingOverride,
          setPrintingManualRaw,
          "printingOverride",
          "printingManualRaw",
          "printing",
        );
        applyOv(setDieOverride, setDieManualRaw, "dieOverride", "dieManualRaw", "die");
        applyOv(
          setCuttingOverride,
          setCuttingManualRaw,
          "cuttingOverride",
          "cuttingManualRaw",
          "cutting",
        );
        applyOv(
          setPastingOverride,
          setPastingManualRaw,
          "pastingOverride",
          "pastingManualRaw",
          "pasting",
        );
        applyOv(
          setCorrugationOverride,
          setCorrugationManualRaw,
          "corrugationOverride",
          "corrugationManualRaw",
          "corrugation",
        );
        applyOv(
          setShippingOverride,
          setShippingManualRaw,
          "shippingOverride",
          "shippingManualRaw",
          "shipping",
        );

        setArtSheetKeyOverride(restoreArtSheetKey(snap, ["stock", "paper"]));

        const stockGsm = snapNum(snap.stockGsm);
        const shippingGsm = snapNum(snap.shippingGsm);
        const shippingRate = snapNum(snap.shippingRatePerKg);
        const usdRate = snapNum(snap.usdRate);
        setMailerCostConfig((prev) => {
          const merged = mergeCostConfigFromSnapshot(
            prev as unknown as Record<string, unknown>,
            snap.mailerCostConfig,
          ) as unknown as MailerCostConfig;
          return {
            ...merged,
            stock: {
              ...merged.stock,
              materialType: material,
              ...(stockGsm != null ? { gsm: stockGsm } : {}),
            },
            shipping: {
              ...merged.shipping,
              ...(shippingGsm != null ? { gsm: shippingGsm } : {}),
              ...(shippingRate != null ? { ratePerKg: shippingRate } : {}),
            },
            fx: {
              ...merged.fx,
              ...(usdRate != null ? { usdRate } : {}),
            },
          };
        });

        const meta = editMetaFromSaved(calc);
        setEditCalculation(meta);
        setLinkedProject(meta.project);
        setLoadingEdit(false);
      })
      .catch(() => {
        if (cancelled) return;
        setEditLoadError("Could not load this estimation for editing.");
        setLoadingEdit(false);
      });

    return () => {
      cancelled = true;
    };
  }, [editCalcId, router]);

  function switchUnit(next: LengthUnit) {
    if (next === unit) return;

    const convertField = (raw: string) => {
      const n = parsePositive(raw);
      if (n == null) return raw;
      return formatForInput(convertLength(n, unit, next), next);
    };

    setLength((v) => convertField(v));
    setWidth((v) => convertField(v));
    setHeight((v) => convertField(v));
    setOpenWidthRaw((v) => convertField(v));
    setOpenHeightRaw((v) => convertField(v));
    setFoldInput(formatForInput(fromMm(foldAllowanceMm, next), next));
    setUnit(next);
  }

  function applyLinkedProject(sel: ProjectSelection | null) {
    setLinkedProject(sel);
    if (!sel) return;
    if (sel.clientName) setClientName(sel.clientName);
    if (sel.printSides) {
      setLaminationSides(toMailerLaminationSides(sel.printSides));
      clearSheetsOverride();
    }
    if (sel.primaryQuantity != null) {
      setQuantityRaw(formatProjectQuantity(sel.primaryQuantity));
      setQuantityTouched(true);
      clearSheetsOverride();
    }
    const parsed = parseProjectSize(sel.sizeText);
    if (!parsed) return;
    setUnit(parsed.unit);
    setLength(formatForInput(parsed.length, parsed.unit));
    setWidth(formatForInput(parsed.width, parsed.unit));
    setHeight(formatForInput(parsed.height, parsed.unit));
    setFoldInput(
      formatForInput(fromMm(foldAllowanceMm, parsed.unit), parsed.unit),
    );
    setTouched({ length: true, width: true, height: true });
  }

  function updateFoldAllowance(raw: string) {
    setFoldInput(raw);
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return;
    setFoldAllowanceMm(toMm(n, unit));
  }

  function updatePadding(axis: "w" | "h", raw: string) {
    if (axis === "w") setPaddingWInput(raw);
    else setPaddingHInput(raw);
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return;
    if (axis === "w") setPaddingWIn(n);
    else setPaddingHIn(n);
  }

  const L = parsePositive(length);
  const W = parsePositive(width);
  const H = parsePositive(height);

  const calculated: MailerBoxResultAllUnits | null = useMemo(() => {
    if (L == null || W == null || H == null) return null;
    if (!Number.isFinite(foldAllowanceMm) || foldAllowanceMm < 0) return null;
    return calcMailerBox(
      { length: L, width: W, height: H },
      unit,
      { foldAllowanceMm },
    );
  }, [L, W, H, unit, foldAllowanceMm]);

  useEffect(() => {
    if (!calculated || openOverride) return;
    setOpenWidthRaw(formatForInput(calculated[unit].openWidth, unit));
    setOpenHeightRaw(formatForInput(calculated[unit].openHeight, unit));
  }, [calculated, unit, openOverride]);

  const effectiveOpen: MailerBoxResultAllUnits | null = useMemo(() => {
    if (openOverride) {
      const w = parsePositive(openWidthRaw);
      const h = parsePositive(openHeightRaw);
      if (w == null || h == null) return null;
      return openSizeToAllUnits(toMm(w, unit), toMm(h, unit));
    }
    return calculated;
  }, [openOverride, openWidthRaw, openHeightRaw, unit, calculated]);

  const result = effectiveOpen;

  const quantity = parseQuantity(quantityRaw);
  const profitRatio = (() => {
    const t = profitRatioRaw.trim();
    if (t === "") return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
  })();

  // Sheet nesting for cost calculation
  const nestingPiece = useMemo(() => {
    if (!result) return null;
    return {
      widthIn: result.in.openWidth + paddingWIn,
      heightIn: result.in.openHeight + paddingHIn,
    };
  }, [result, paddingWIn, paddingHIn]);

  const nestingRecommendation = useMemo(() => {
    if (!nestingPiece) return null;
    return recommendSheet(nestingPiece, ALL_SHEETS);
  }, [nestingPiece]);

  // Drop manual sheet only after nesting is ready and the sheet no longer fits
  useEffect(() => {
    if (!artSheetKeyOverride || !nestingRecommendation) return;
    const stillFits = nestingRecommendation.allResults.some(
      (r) => r.fits && sheetKey(r.sheet) === artSheetKeyOverride,
    );
    if (!stillFits) setArtSheetKeyOverride(null);
  }, [nestingRecommendation, artSheetKeyOverride]);

  const nestingSheetSelection = useMemo(() => {
    if (!nestingRecommendation) return null;
    let nest = nestingRecommendation.recommended;
    if (artSheetKeyOverride) {
      const found = nestingRecommendation.allResults.find(
        (r) => r.fits && sheetKey(r.sheet) === artSheetKeyOverride,
      );
      if (found) nest = found;
    }
    if (!nest) return null;
    return {
      width: nest.sheet.width,
      height: nest.sheet.height,
      piecesPerSheet: nest.pieces,
    };
  }, [nestingRecommendation, artSheetKeyOverride]);

  function clearSheetsOverride() {
    if (!totalSheetsOverride) return;
    setTotalSheetsOverride(false);
    setTotalSheetsManualRaw("");
  }

  const autoTotalSheets = useMemo(() => {
    if (quantity == null) return null;
    if (totalSheetsOverride) {
      const n = Number(totalSheetsManualRaw);
      if (Number.isInteger(n) && n >= 1) return n;
    }
    return calcMailerTotalSheets(quantity, laminationSides);
  }, [quantity, laminationSides, totalSheetsOverride, totalSheetsManualRaw]);

  function parseManualTotal(override: boolean, raw: string): number | null {
    if (!override) return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.round(n * 100) / 100;
  }

  // Cost engine result
  const costResult: MailerCostEngineResult | null = useMemo(() => {
    if (!result) return null;
    if (quantity == null) return null;

    const parseTotalSheetsManual = () => {
      if (!totalSheetsOverride) return null;
      const n = Number(totalSheetsManualRaw);
      if (!Number.isInteger(n) || n < 1) return null;
      return n;
    };

    return runMailerCostEngine(
      result.in.openWidth,
      result.in.openHeight,
      quantity,
      nestingSheetSelection?.piecesPerSheet ?? null,
      {
        ...mailerCostConfig,
        stock: { ...mailerCostConfig.stock, materialType },
      },
      {
        totalSheetsOverride: parseTotalSheetsManual(),
        laminationSides,
        stockManualTotal: parseManualTotal(stockOverride, stockManualRaw),
        laminationManualTotal: parseManualTotal(
          laminationOverride,
          laminationManualRaw,
        ),
        platesManualTotal: parseManualTotal(platesOverride, platesManualRaw),
        printingManualTotal: parseManualTotal(
          printingOverride,
          printingManualRaw,
        ),
        dieManualTotal: parseManualTotal(dieOverride, dieManualRaw),
        cuttingManualTotal: parseManualTotal(cuttingOverride, cuttingManualRaw),
        pastingManualTotal: parseManualTotal(pastingOverride, pastingManualRaw),
        corrugationManualTotal: parseManualTotal(
          corrugationOverride,
          corrugationManualRaw,
        ),
        shippingManualTotal: parseManualTotal(
          shippingOverride,
          shippingManualRaw,
        ),
        extraTotal: parseExtraTotal(extraRaw),
        corrugationEnabled,
        printColorMode,
      },
    );
  }, [
    result,
    quantity,
    nestingSheetSelection,
    mailerCostConfig,
    materialType,
    laminationSides,
    corrugationEnabled,
    printColorMode,
    totalSheetsOverride,
    totalSheetsManualRaw,
    stockOverride,
    stockManualRaw,
    laminationOverride,
    laminationManualRaw,
    platesOverride,
    platesManualRaw,
    printingOverride,
    printingManualRaw,
    dieOverride,
    dieManualRaw,
    cuttingOverride,
    cuttingManualRaw,
    pastingOverride,
    pastingManualRaw,
    corrugationOverride,
    corrugationManualRaw,
    shippingOverride,
    shippingManualRaw,
    extraRaw,
  ]);

  const errors = {
    length: fieldError(length, touched.length),
    width: fieldError(width, touched.width),
    height: fieldError(height, touched.height),
    quantity: quantityError(quantityRaw, quantityTouched),
  };

  function reset() {
    setLength("");
    setWidth("");
    setHeight("");
    setTouched({ length: false, width: false, height: false });
    setFoldAllowanceMm(DEFAULT_OPTIONS.foldAllowanceMm);
    setFoldInput(
      formatForInput(fromMm(DEFAULT_OPTIONS.foldAllowanceMm, unit), unit),
    );
    setPaddingWIn(DEFAULT_OPTIONS.paddingWIn ?? 1);
    setPaddingHIn(DEFAULT_OPTIONS.paddingHIn ?? 1);
    setPaddingWInput(String(DEFAULT_OPTIONS.paddingWIn ?? 1));
    setPaddingHInput(String(DEFAULT_OPTIONS.paddingHIn ?? 1));
    setCopied(false);
    setOpenOverride(false);
    setOpenWidthRaw("");
    setOpenHeightRaw("");
    setQuantityRaw("");
    setQuantityTouched(false);
    setProfitRatioRaw("1.5");
    setExtraRaw("");
    setClientName("");
    setLinkedProject(null);
    setMailerCostConfig({ ...DEFAULT_MAILER_COST_CONFIG });
    setMaterialType("cardboard");
    setLaminationSides(2);
    setCorrugationEnabled(true);
    setPrintColorMode("cmyk");
    setTotalSheetsOverride(false);
    setTotalSheetsManualRaw("");
    setStockOverride(false);
    setStockManualRaw("");
    setLaminationOverride(false);
    setLaminationManualRaw("");
    setPlatesOverride(false);
    setPlatesManualRaw("");
    setPrintingOverride(false);
    setPrintingManualRaw("");
    setDieOverride(false);
    setDieManualRaw("");
    setCuttingOverride(false);
    setCuttingManualRaw("");
    setPastingOverride(false);
    setPastingManualRaw("");
    setCorrugationOverride(false);
    setCorrugationManualRaw("");
    setShippingOverride(false);
    setShippingManualRaw("");
    setArtSheetKeyOverride(null);
  }

  function clearOpenOverride() {
    setOpenOverride(false);
    if (calculated) {
      setOpenWidthRaw(formatForInput(calculated[unit].openWidth, unit));
      setOpenHeightRaw(formatForInput(calculated[unit].openHeight, unit));
    }
  }

  async function copyResult() {
    if (!result) return;
    const primary = result[unit];
    const text = [
      `RETT Mailer Box Open Size (${unit})${openOverride ? " [manual override]" : ""}`,
      `Open Width:  ${formatLength(primary.openWidth, unit)} ${unit}`,
      `Open Height: ${formatLength(primary.openHeight, unit)} ${unit}`,
      "",
      `mm:  ${formatLength(result.mm.openWidth, "mm")} × ${formatLength(result.mm.openHeight, "mm")}`,
      `cm:  ${formatLength(result.cm.openWidth, "cm")} × ${formatLength(result.cm.openHeight, "cm")}`,
      `in:  ${formatLength(result.in.openWidth, "in")} × ${formatLength(result.in.openHeight, "in")}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  const inputCls = (hasError: boolean) =>
    clsx(
      "w-full px-3 py-2.5 bg-gray-800 border rounded-lg text-sm text-foreground placeholder-gray-500 focus:outline-none focus:ring-1",
      hasError
        ? "border-red-500/60 focus:border-red-500 focus:ring-red-500/30"
        : "border-gray-700 focus:border-indigo-500 focus:ring-indigo-500/30",
    );

  const showStickyTotals =
    result != null &&
    quantity != null &&
    costResult != null &&
    L != null &&
    W != null &&
    H != null;

  return (
    <div className="space-y-4">
      {linkedProject && (
        <ProjectRequirementsPanel project={linkedProject} sticky />
      )}
    <div
      className={clsx(
        "flex flex-col xl:flex-row gap-6",
        showStickyTotals && "pb-24 xl:pb-0",
      )}
    >
      <div className="flex-1 min-w-0 space-y-6 max-w-4xl">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Mailer Box Calculator</h1>
          <p className="text-sm text-gray-400 mt-1">
            Enter closed RETT mailer dimensions (double side walls) to get the flat
            die-cut open size, then calculate production cost.
          </p>
        </div>

        {loadingEdit && (
          <p className="rounded-lg border border-gray-700 bg-gray-800/60 px-3 py-2 text-sm text-gray-400">
            Loading saved estimation…
          </p>
        )}
        {editLoadError && (
          <p className="rounded-lg border border-red-700/60 bg-red-900/30 px-3 py-2 text-sm text-red-300">
            {editLoadError}
          </p>
        )}
        {editCalculation && !loadingEdit && (
          <div className="rounded-lg border border-pacify-gold/30 bg-pacify-gold/5 px-3 py-2 text-sm text-pacify-gold/90">
            Editing{" "}
            <span className="font-medium text-pacify-gold">
              {editCalculation.label || "saved estimate"}
            </span>
            {" · "}
            {editCalculation.project.projectName}. Adjust values, then update it
            under Save to Project.
          </div>
        )}

        {/* Closed box dimensions & Cost inputs */}
        <Card>
          <h2 className="text-sm font-semibold text-foreground mb-4">
            Closed Box Dimensions & Cost Settings
          </h2>

          <div className="mb-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Client / project
              </label>
              <ProjectPicker
                value={linkedProject}
                onChange={applyLinkedProject}
                placeholder="Select project to fill size…"
                disabled={Boolean(editCalculation)}
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Selecting a project fills client name and L×W×H from project size.
                Requirements stay pinned at the top while you quote.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Client name
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Acme Packaging Co."
                className={inputCls(false)}
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Included on the PNG quote export
              </p>
            </div>
          </div>

          {/* Top row: Unit, Material, Lamination, USD Rate */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-3">
                Unit
              </p>
              <div className="inline-flex rounded-lg border border-gray-700 bg-gray-800/60 p-1 gap-1 w-full">
                {UNITS.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => switchUnit(u)}
                    className={clsx(
                      "flex-1 py-1.5 rounded-md text-sm font-medium transition-colors",
                      unit === u
                        ? "seg-selected"
                        : "text-gray-400 hover:text-gray-200 hover:bg-gray-700/50",
                    )}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-600 mt-2">
                Values auto-convert ({UNIT_FULL[unit]})
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Material Type
              </label>
              <select
                value={materialType}
                onChange={(e) => setMaterialType(e.target.value as MailerMaterialType)}
                className={inputCls(false)}
              >
                <option value="cardboard">Cardboard ({mailerCostConfig.stock.cardboardRate} PKR)</option>
                <option value="kraft">Kraft ({mailerCostConfig.stock.kraftRate} PKR)</option>
              </select>
              <p className="mt-1 text-[11px] text-gray-600">Default: Cardboard</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Printing sides
              </label>
              <select
                value={laminationSides}
                onChange={(e) => {
                  setLaminationSides(Number(e.target.value));
                  clearSheetsOverride();
                }}
                className={inputCls(false)}
              >
                <option value={0}>0 (None)</option>
                <option value={1}>1 Side</option>
                <option value={2}>2 Sides</option>
              </select>
              <p className="mt-1 text-[11px] text-gray-600">
                Applies to printing &amp; lamination · Default: 2 sides
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                USD Rate (PKR)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="1"
                min="0"
                value={mailerCostConfig.fx.usdRate}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n > 0) {
                    setMailerCostConfig((c) => ({
                      ...c,
                      fx: { ...c.fx, usdRate: n },
                    }));
                  }
                }}
                className={inputCls(false)}
              />
              <p className="mt-1 text-[11px] text-gray-600">Default: 255</p>
            </div>
          </div>

          {/* Box dimensions */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Length ({unit}) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder={unit === "in" ? "12" : unit === "cm" ? "30" : "300"}
                value={length}
                onChange={(e) => setLength(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, length: true }))}
                className={inputCls(!!errors.length)}
              />
              {errors.length && (
                <p className="mt-1 text-xs text-red-400">{errors.length}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Width ({unit}) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder={unit === "in" ? "9" : unit === "cm" ? "23" : "230"}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, width: true }))}
                className={inputCls(!!errors.width)}
              />
              {errors.width && (
                <p className="mt-1 text-xs text-red-400">{errors.width}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Height ({unit}) *
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                placeholder={unit === "in" ? "3" : unit === "cm" ? "7.5" : "75"}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, height: true }))}
                className={inputCls(!!errors.height)}
              />
              {errors.height && (
                <p className="mt-1 text-xs text-red-400">{errors.height}</p>
              )}
            </div>
          </div>

          {/* Cost settings row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Stock GSM
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="1"
                min="0"
                value={mailerCostConfig.stock.gsm}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n > 0) {
                    setMailerCostConfig((c) => ({
                      ...c,
                      stock: { ...c.stock, gsm: n },
                    }));
                  }
                }}
                className={inputCls(false)}
              />
              <p className="mt-1 text-[11px] text-gray-600">Default: 350</p>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Quantity *
              </label>
              <input
                type="number"
                inputMode="numeric"
                step="1"
                min="1"
                placeholder="e.g. 500"
                value={quantityRaw}
                onChange={(e) => {
                  setQuantityRaw(e.target.value);
                  clearSheetsOverride();
                }}
                onBlur={() => setQuantityTouched(true)}
                className={inputCls(!!errors.quantity)}
              />
              {linkedProject && linkedProject.quantities.length > 1 && (
                <ProjectQuantityOptions
                  quantities={linkedProject.quantities}
                  active={quantityRaw}
                  onSelect={(q) => {
                    setQuantityRaw(formatProjectQuantity(q));
                    setQuantityTouched(true);
                    clearSheetsOverride();
                  }}
                />
              )}
              {errors.quantity ? (
                <p className="mt-1 text-xs text-red-400">{errors.quantity}</p>
              ) : (
                <p className="mt-1 text-[11px] text-gray-600">Required for cost</p>
              )}
            </div>
          </div>

          {/* Profit ratio + Extra */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Profit Ratio (optional)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                min="1"
                placeholder="e.g. 1.3 for 30% markup"
                value={profitRatioRaw}
                onChange={(e) => setProfitRatioRaw(e.target.value)}
                className={inputCls(false)}
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Leave empty or enter multiplier (e.g., 1.3 = 30% profit)
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">
                Extra (PKR)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="1"
                min="0"
                placeholder="e.g. 5000"
                value={extraRaw}
                onChange={(e) => setExtraRaw(e.target.value)}
                className={inputCls(false)}
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Optional lump sum added into production cost
              </p>
            </div>
          </div>

          <div className="mt-4">
            <label className="inline-flex items-center gap-2 text-sm text-gray-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={corrugationEnabled}
                onChange={(e) => setCorrugationEnabled(e.target.checked)}
                className="rounded border-gray-600 bg-gray-800 text-pacify-gold focus:ring-pacify-gold/40"
              />
              Include corrugation
            </label>
            <p className="mt-1 text-[11px] text-gray-600">
              Default on. Uncheck to exclude corrugation from production cost.
            </p>
          </div>

          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-400 hover:text-gray-200 hover:bg-gray-800 rounded-lg transition-colors"
            >
              <ArrowPathIcon className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </Card>

        {/* Fold / nesting advanced */}
        <Card>
          <button
            type="button"
            onClick={() => setShowFoldAdvanced((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            <ChevronDownIcon
              className={clsx(
                "h-3.5 w-3.5 transition-transform",
                showFoldAdvanced && "rotate-180",
              )}
            />
            Fold & nesting settings
          </button>
          {showFoldAdvanced && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  Fold allowance ({unit})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={foldInput}
                  onChange={(e) => updateFoldAllowance(e.target.value)}
                  className={inputCls(false)}
                />
                <p className="mt-1 text-[11px] text-gray-600">
                  Default{" "}
                  {formatLength(fromMm(DEFAULT_OPTIONS.foldAllowanceMm, unit), unit)}{" "}
                  {unit} (13 mm). Open width only.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  Nesting padding W (in)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={paddingWInput}
                  onChange={(e) => updatePadding("w", e.target.value)}
                  className={inputCls(false)}
                />
                <p className="mt-1 text-[11px] text-gray-600">
                  Default {DEFAULT_OPTIONS.paddingWIn ?? 1} in
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  Nesting padding H (in)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={paddingHInput}
                  onChange={(e) => updatePadding("h", e.target.value)}
                  className={inputCls(false)}
                />
                <p className="mt-1 text-[11px] text-gray-600">
                  Default {DEFAULT_OPTIONS.paddingHIn ?? 1} in
                </p>
              </div>
            </div>
          )}
        </Card>

      {/* Results */}
      <Card>
        <div className="flex items-start justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-foreground">Open size (flat sheet)</h2>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={copyResult}
              disabled={!result}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-700 bg-gray-800 text-gray-300 hover:text-foreground hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {copied ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <ClipboardDocumentIcon className="h-3.5 w-3.5" />
                  Copy result
                </>
              )}
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-700 bg-gray-800 text-gray-300 hover:text-foreground hover:bg-gray-700 transition-colors"
            >
              <ArrowPathIcon className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </div>

        {!calculated ? (
          <p className="text-sm text-gray-600 py-6 text-center">
            Enter positive Length, Width, and Height to see the open size.
          </p>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-500">
                Calculated from closed size — edit below to override. Sheet nesting
                uses the effective open size.
              </p>
              {openOverride && (
                <button
                  type="button"
                  onClick={clearOpenOverride}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200 hover:bg-amber-500/20 transition-colors"
                >
                  <ArrowPathIcon className="h-3.5 w-3.5" />
                  Use calculated
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className={clsx(
                  "rounded-lg p-4 border",
                  openOverride
                    ? "bg-amber-500/10 border-amber-500/30"
                    : "bg-indigo-500/10 border-indigo-500/20",
                )}
              >
                <label className="text-xs font-medium text-indigo-300/70 uppercase tracking-wide">
                  Open Width
                </label>
                <div className="mt-1.5 relative">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={openWidthRaw}
                    onChange={(e) => {
                      setOpenOverride(true);
                      setOpenWidthRaw(e.target.value);
                    }}
                    className={clsx(
                      "w-full px-3 py-2 bg-gray-900/60 border rounded-lg text-2xl font-bold tabular-nums focus:outline-none focus:ring-1",
                      openOverride
                        ? "border-amber-500/40 text-amber-800 dark:text-amber-200 focus:border-amber-400 focus:ring-amber-500/30"
                        : "border-indigo-500/30 text-indigo-300 focus:border-indigo-400 focus:ring-indigo-500/30",
                    )}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 pointer-events-none">
                    {unit}
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 mt-1.5">
                  Formula: L + 4H + fold allowance →{" "}
                  {formatLength(calculated[unit].openWidth, unit)} {unit}
                </p>
              </div>
              <div
                className={clsx(
                  "rounded-lg p-4 border",
                  openOverride
                    ? "bg-amber-500/10 border-amber-500/30"
                    : "bg-cyan-500/10 border-cyan-500/20",
                )}
              >
                <label className="text-xs font-medium text-cyan-300/70 uppercase tracking-wide">
                  Open Height
                </label>
                <div className="mt-1.5 relative">
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={openHeightRaw}
                    onChange={(e) => {
                      setOpenOverride(true);
                      setOpenHeightRaw(e.target.value);
                    }}
                    className={clsx(
                      "w-full px-3 py-2 bg-gray-900/60 border rounded-lg text-2xl font-bold tabular-nums focus:outline-none focus:ring-1",
                      openOverride
                        ? "border-amber-500/40 text-amber-800 dark:text-amber-200 focus:border-amber-400 focus:ring-amber-500/30"
                        : "border-cyan-500/30 text-cyan-300 focus:border-cyan-400 focus:ring-cyan-500/30",
                    )}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500 pointer-events-none">
                    {unit}
                  </span>
                </div>
                <p className="text-[11px] text-gray-600 mt-1.5">
                  Formula: 2W + 3H →{" "}
                  {formatLength(calculated[unit].openHeight, unit)} {unit}
                </p>
              </div>
            </div>

            {result ? (
              <p className="text-sm text-gray-400">
                Effective:{" "}
                <span className="text-foreground font-semibold tabular-nums">
                  {formatLength(result[unit].openWidth, unit)} ×{" "}
                  {formatLength(result[unit].openHeight, unit)} {unit}
                </span>
                {openOverride && (
                  <span className="ml-2 text-amber-300/80 text-xs font-medium">
                    (manual override)
                  </span>
                )}
              </p>
            ) : (
              <p className="text-sm text-amber-300/90">
                Enter positive open width and height to continue.
              </p>
            )}

            {result && (
              <>
                <div className="overflow-x-auto rounded-lg border border-gray-800">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-800 bg-gray-800/40">
                        <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                          Unit
                        </th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                          Open Width
                        </th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase tracking-wide">
                          Open Height
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800/60">
                      {UNITS.map((u) => (
                        <tr
                          key={u}
                          className={clsx(u === unit && "bg-indigo-500/5")}
                        >
                          <td className="px-3 py-2 text-gray-400 font-medium">{u}</td>
                          <td className="px-3 py-2 text-right text-foreground tabular-nums">
                            {formatLength(result[u].openWidth, u)}
                          </td>
                          <td className="px-3 py-2 text-right text-foreground tabular-nums">
                            {formatLength(result[u].openHeight, u)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <FlatLayoutPreview
                  openWidth={result[unit].openWidth}
                  openHeight={result[unit].openHeight}
                  unit={unit}
                  length={L!}
                  width={W!}
                  height={H!}
                  foldAllowance={fromMm(foldAllowanceMm, unit)}
                />
              </>
            )}
          </div>
        )}
      </Card>

        {/* Production Cost — section cards like rigid box */}
        {result && quantity == null && (
          <Card>
            <h2 className="text-sm font-semibold text-foreground mb-2">Production Cost</h2>
            <p className="text-sm text-amber-300/90 py-4 text-center">
              Enter quantity in the top section to calculate Stock, Lamination,
              Plates, Printing, Die, Cutting, Pasting, Corrugation & Shipping.
            </p>
          </Card>
        )}

        {result && quantity != null && costResult && autoTotalSheets != null && (
          <MailerCostCalculation
            result={costResult}
            quantity={quantity}
            config={{
              ...mailerCostConfig,
              stock: { ...mailerCostConfig.stock, materialType },
            }}
            onConfigChange={setMailerCostConfig}
            autoTotalSheets={autoTotalSheets}
            laminationSides={laminationSides}
            totalSheetsOverride={totalSheetsOverride}
            totalSheetsManualRaw={totalSheetsManualRaw}
            onTotalSheetsOverrideChange={setTotalSheetsOverride}
            onTotalSheetsManualRawChange={setTotalSheetsManualRaw}
            stock={{
              override: stockOverride,
              manualRaw: stockManualRaw,
              onOverrideChange: setStockOverride,
              onManualRawChange: setStockManualRaw,
            }}
            lamination={{
              override: laminationOverride,
              manualRaw: laminationManualRaw,
              onOverrideChange: setLaminationOverride,
              onManualRawChange: setLaminationManualRaw,
            }}
            plates={{
              override: platesOverride,
              manualRaw: platesManualRaw,
              onOverrideChange: setPlatesOverride,
              onManualRawChange: setPlatesManualRaw,
            }}
            printing={{
              override: printingOverride,
              manualRaw: printingManualRaw,
              onOverrideChange: setPrintingOverride,
              onManualRawChange: setPrintingManualRaw,
            }}
            die={{
              override: dieOverride,
              manualRaw: dieManualRaw,
              onOverrideChange: setDieOverride,
              onManualRawChange: setDieManualRaw,
            }}
            cutting={{
              override: cuttingOverride,
              manualRaw: cuttingManualRaw,
              onOverrideChange: setCuttingOverride,
              onManualRawChange: setCuttingManualRaw,
            }}
            pasting={{
              override: pastingOverride,
              manualRaw: pastingManualRaw,
              onOverrideChange: setPastingOverride,
              onManualRawChange: setPastingManualRaw,
            }}
            corrugation={{
              override: corrugationOverride,
              manualRaw: corrugationManualRaw,
              onOverrideChange: setCorrugationOverride,
              onManualRawChange: setCorrugationManualRaw,
            }}
            shipping={{
              override: shippingOverride,
              manualRaw: shippingManualRaw,
              onOverrideChange: setShippingOverride,
              onManualRawChange: setShippingManualRaw,
            }}
            onDownloadImage={() => {
              if (!result || quantity == null || !costResult || L == null || W == null || H == null) {
                return;
              }
              void import("@/lib/cost/exportCostImage").then(
                ({ downloadMailerCostImage }) =>
                  downloadMailerCostImage({
                    clientName,
                    length: L,
                    width: W,
                    height: H,
                    unit,
                    openWidthIn: result.in.openWidth,
                    openHeightIn: result.in.openHeight,
                    quantity,
                    materialType,
                    laminationSides,
                    stockGsm: mailerCostConfig.stock.gsm,
                    shippingGsm: mailerCostConfig.shipping.gsm,
                    shippingRatePerKg: mailerCostConfig.shipping.ratePerKg,
                    profitRatio: profitRatio ?? 1,
                    usdRate: mailerCostConfig.fx.usdRate,
                    costResult,
                  }),
              );
            }}
          />
        )}

        {/* Sheet Optimization */}
        {result && (
          <Card>
            <SheetOptimization
              openWidthIn={result.in.openWidth}
              openHeightIn={result.in.openHeight}
              paddingWIn={paddingWIn}
              paddingHIn={paddingHIn}
              unit={unit}
              costSheetKey={artSheetKeyOverride}
              onCostSheetChange={setArtSheetKeyOverride}
            />
          </Card>
        )}
      </div>

      {/* Right sidebar - sticky cost summary */}
      {showStickyTotals && costResult && (
        <>
          <aside className="xl:w-80 xl:flex-shrink-0">
            <div className="xl:sticky xl:top-6 space-y-4">
              <p className="text-xs font-medium text-pacify-gold/70 uppercase tracking-[0.14em] mb-2 px-0.5">
                Live totals
              </p>
              <CostTotalsSummary
                result={costResult}
                quantity={quantity!}
                profitRatio={profitRatio}
                usdRate={mailerCostConfig.fx.usdRate}
                compact
              />
              <button
                type="button"
                onClick={() => setShowSaveModal(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold border border-pacify-gold/40 text-pacify-gold hover:bg-pacify-gold/10 transition-colors"
              >
                <BookmarkIcon className="h-4 w-4" />
                {editCalculation ? "Update Project Estimate" : "Save to Project"}
              </button>
            </div>
          </aside>
          <CostTotalsStickyBar
            result={costResult}
            quantity={quantity!}
            profitRatio={profitRatio}
            usdRate={mailerCostConfig.fx.usdRate}
          />
        </>
      )}

      {/* Save to project modal */}
      {showSaveModal && costResult && result && (
        <SaveToProjectModal
          type="MAILER_BOX"
          editCalculation={editCalculation}
          defaultProject={linkedProject}
          snapshot={{
            ...buildCalculationCore(costResult, {
              quantity: quantity!,
              profitRatio,
              usdRate: mailerCostConfig.fx.usdRate,
            }),
            calculator: "MAILER_BOX",
            unit,
            length: L,
            width: W,
            height: H,
            openWidthIn: result.in.openWidth,
            openHeightIn: result.in.openHeight,
            openOverride,
            openWidthRaw: openOverride ? openWidthRaw : "",
            openHeightRaw: openOverride ? openHeightRaw : "",
            foldAllowanceMm,
            paddingWIn,
            paddingHIn,
            material: materialType,
            laminationSides,
            corrugationEnabled,
            printColorMode,
            stockGsm: mailerCostConfig.stock.gsm,
            shippingGsm: mailerCostConfig.shipping.gsm,
            shippingRatePerKg: mailerCostConfig.shipping.ratePerKg,
            mailerCostConfig,
            clientName: clientName || null,
            extraRaw: extraRaw || null,
            extraTotal: parseExtraTotal(extraRaw),
            artSheetKeyOverride,
            totalSheetsOverride,
            totalSheetsManualRaw: totalSheetsOverride ? totalSheetsManualRaw : "",
            stockOverride,
            stockManualRaw: stockOverride ? stockManualRaw : "",
            laminationOverride,
            laminationManualRaw: laminationOverride ? laminationManualRaw : "",
            platesOverride,
            platesManualRaw: platesOverride ? platesManualRaw : "",
            printingOverride,
            printingManualRaw: printingOverride ? printingManualRaw : "",
            dieOverride,
            dieManualRaw: dieOverride ? dieManualRaw : "",
            cuttingOverride,
            cuttingManualRaw: cuttingOverride ? cuttingManualRaw : "",
            pastingOverride,
            pastingManualRaw: pastingOverride ? pastingManualRaw : "",
            corrugationOverride,
            corrugationManualRaw: corrugationOverride ? corrugationManualRaw : "",
            shippingOverride,
            shippingManualRaw: shippingOverride ? shippingManualRaw : "",
          }}
          onClose={() => setShowSaveModal(false)}
        />
      )}
    </div>
    </div>
  );
}

/** Simplified RETT dieline: width = H+H+L+H+H (+fold), height = H+W+H+W+H */
function FlatLayoutPreview({
  openWidth,
  openHeight,
  unit,
  length,
  width,
  height,
  foldAllowance,
}: {
  openWidth: number;
  openHeight: number;
  unit: LengthUnit;
  length: number;
  width: number;
  height: number;
  foldAllowance: number;
}) {
  const vbW = 340;
  const vbH = 240;
  const pad = 30;

  // Draw without fold strip so panels stay proportional; fold labelled separately
  const panelW = length + 4 * height;
  const panelH = 2 * width + 3 * height;
  const scale = Math.min(
    (vbW - pad * 2) / panelW,
    (vbH - pad * 2) / panelH,
  );
  const rw = panelW * scale;
  const rh = panelH * scale;
  const ox = (vbW - rw) / 2;
  const oy = (vbH - rh) / 2;
  const s = (v: number) => v * scale;

  // Horizontal: H | H | L | H | H
  const x1 = ox + s(height);
  const x2 = x1 + s(height);
  const x3 = x2 + s(length);
  const x4 = x3 + s(height);

  // Vertical: H | W | H | W | H
  const y1 = oy + s(height);
  const y2 = y1 + s(width);
  const y3 = y2 + s(height);
  const y4 = y3 + s(width);

  const fmt = (v: number) => formatLength(v, unit);

  return (
    <div>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
        Flat layout preview
      </p>
      <div className="rounded-lg bg-gray-950 border border-gray-800 p-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${vbW} ${vbH}`}
          className="w-full max-w-lg mx-auto h-auto"
          role="img"
          aria-label={`Flat sheet ${fmt(openWidth)} by ${fmt(openHeight)} ${unit}`}
        >
          <rect
            x={ox}
            y={oy}
            width={rw}
            height={rh}
            fill="#1A1A1A"
            stroke="#C9A96E"
            strokeWidth={1.5}
            rx={2}
          />

          {[x1, x2, x3, x4].map((x, i) => (
            <line
              key={`v${i}`}
              x1={x}
              y1={oy}
              x2={x}
              y2={oy + rh}
              stroke="#C9A96E"
              strokeWidth={1}
              strokeDasharray="3 2"
              opacity={0.55}
            />
          ))}
          {[y1, y2, y3, y4].map((y, i) => (
            <line
              key={`h${i}`}
              x1={ox}
              y1={y}
              x2={ox + rw}
              y2={y}
              stroke="#C9A96E"
              strokeWidth={1}
              strokeDasharray="3 2"
              opacity={0.55}
            />
          ))}

          {/* Base panel highlight */}
          <rect
            x={x2}
            y={y1}
            width={s(length)}
            height={s(width)}
            fill="#1A3A2F"
            opacity={0.45}
          />

          <text
            x={ox + rw / 2}
            y={oy - 8}
            textAnchor="middle"
            className="fill-pacify-gold"
            style={{ fontSize: 10 }}
          >
            {fmt(openWidth)} {unit}
          </text>
          <text
            x={ox - 10}
            y={oy + rh / 2}
            textAnchor="middle"
            className="fill-pacify-silver"
            style={{ fontSize: 10 }}
            transform={`rotate(-90 ${ox - 10} ${oy + rh / 2})`}
          >
            {fmt(openHeight)} {unit}
          </text>

          {s(length) > 20 && s(width) > 14 && (
            <text
              x={x2 + s(length) / 2}
              y={y1 + s(width) / 2 + 3}
              textAnchor="middle"
              className="fill-gray-300"
              style={{ fontSize: 9 }}
            >
              L×W
            </text>
          )}
        </svg>
      </div>
      <p className="text-[11px] text-gray-600 mt-2">
        Width: H + H + L + H + H + fold ({fmt(foldAllowance)} {unit})
        {" · "}
        Height: H + W + H + W + H
      </p>
    </div>
  );
}
