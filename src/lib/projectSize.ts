import type { LengthUnit } from "@/lib/lengthUnits";
import { roundForUnit } from "@/lib/lengthUnits";

export type { LengthUnit };

export interface ProjectBoxSize {
  length: number;
  width: number;
  height: number;
  unit: LengthUnit;
}

/** Pretty number for quotes: 12, 12.5, 12.25 — no trailing zeros. */
function formatSizeNumber(value: number, unit: LengthUnit): string {
  const rounded = roundForUnit(value, unit);
  const maxDecimals = unit === "in" ? 4 : 2;
  return Number(rounded.toFixed(maxDecimals)).toString();
}

export const PROJECT_SIZE_UNITS: readonly {
  value: LengthUnit;
  label: string;
}[] = [
  { value: "in", label: "inches (in)" },
  { value: "cm", label: "centimetres (cm)" },
  { value: "mm", label: "millimetres (mm)" },
] as const;

function unitLabel(unit: LengthUnit): string {
  if (unit === "in") return "inches";
  if (unit === "cm") return "cm";
  return "mm";
}

function parseUnitToken(raw: string): LengthUnit | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  if (
    t === "in" ||
    t === "inch" ||
    t === "inches" ||
    t === '"' ||
    t === "″"
  ) {
    return "in";
  }
  if (t === "cm" || t === "centimeter" || t === "centimeters" || t === "centimetre" || t === "centimetres") {
    return "cm";
  }
  if (t === "mm" || t === "millimeter" || t === "millimeters" || t === "millimetre" || t === "millimetres") {
    return "mm";
  }
  return null;
}

/**
 * Canonical display / storage format:
 *   12 × 9 × 3 inches
 *   30 × 22 × 8 cm
 *   300 × 220 × 80 mm
 */
export function formatProjectSize(
  length: number,
  width: number,
  height: number,
  unit: LengthUnit,
): string | null {
  if (
    ![length, width, height].every((n) => Number.isFinite(n) && n > 0) ||
    !unit
  ) {
    return null;
  }
  const L = formatSizeNumber(length, unit);
  const W = formatSizeNumber(width, unit);
  const H = formatSizeNumber(height, unit);
  return `${L} × ${W} × ${H} ${unitLabel(unit)}`;
}

export function formatProjectSizeFromParts(
  size: ProjectBoxSize | null | undefined,
): string | null {
  if (!size) return null;
  return formatProjectSize(size.length, size.width, size.height, size.unit);
}

/**
 * Parse canonical or common free-form sizes back into L×W×H + unit.
 * Accepts: 12x9x3 in | 12 × 9 × 3 inches | 12" x 9" x 3" | 300x220x80mm
 */
export function parseProjectSize(
  raw: string | null | undefined,
): ProjectBoxSize | null {
  if (raw == null) return null;
  const text = raw.trim();
  if (!text) return null;

  // Prefer trailing unit word/token
  let unit: LengthUnit | null = null;
  let body = text;

  const trailingUnit = text.match(
    /(?:\s+|-)(inches?|in|cm|mm|centimet(?:er|re)s?|millimet(?:er|re)s?)\s*$/i,
  );
  if (trailingUnit) {
    unit = parseUnitToken(trailingUnit[1]);
    body = text.slice(0, trailingUnit.index).trim();
  }

  // Strip inch marks on numbers: 12" × 9" × 3"
  body = body.replace(/["″]/g, " ");

  const nums = body
    .split(/[×xX*\/,|\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => Number(p.replace(/[^0-9.]/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (nums.length < 3) return null;

  // Embedded unit like 12x9x3in (no space) already handled by trailing regex mostly;
  // if still missing unit, try last leftover token from original
  if (!unit) {
    const maybe = text.match(/(in|cm|mm)\b/i);
    if (maybe) unit = parseUnitToken(maybe[1]);
  }
  if (!unit) unit = "in";

  return {
    length: nums[0],
    width: nums[1],
    height: nums[2],
    unit,
  };
}

export function isValidProjectSizeParts(
  lengthRaw: string,
  widthRaw: string,
  heightRaw: string,
  unit: LengthUnit,
): boolean {
  const length = Number(lengthRaw);
  const width = Number(widthRaw);
  const height = Number(heightRaw);
  return (
    Boolean(unit) &&
    [length, width, height].every((n) => Number.isFinite(n) && n > 0)
  );
}

/**
 * Resolve a project's size for invoice / quotation auto-fill.
 * Prefers dedicated sizeText (normalized when parseable);
 * falls back to a requirement line like "Size: …".
 */
export function extractSizeFromRequirements(
  requirements: unknown,
): string | null {
  if (!Array.isArray(requirements)) return null;
  for (const raw of requirements) {
    if (typeof raw !== "string") continue;
    const m = raw.trim().match(/^size\s*[:\-–—]\s*(.+)$/i);
    const value = m?.[1]?.trim();
    if (!value) continue;
    const parsed = parseProjectSize(value);
    if (parsed) {
      return formatProjectSizeFromParts(parsed);
    }
    return value;
  }
  return null;
}

export function resolveProjectSize(
  sizeText: string | null | undefined,
  requirements: unknown = [],
): string {
  const direct = sizeText?.trim() ?? "";
  if (direct) {
    const parsed = parseProjectSize(direct);
    return parsed ? (formatProjectSizeFromParts(parsed) ?? direct) : direct;
  }
  return extractSizeFromRequirements(requirements) ?? "";
}
