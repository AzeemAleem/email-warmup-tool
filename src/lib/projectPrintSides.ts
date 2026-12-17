/**
 * Project printing sides — selected in requirements, applied to
 * quotation calculators and invoice printing checklist.
 */

export type ProjectPrintSides = "ONE" | "TWO";

export function normalizeProjectPrintSides(
  value: unknown,
): ProjectPrintSides | null {
  if (value == null) return null;
  const raw = String(value).trim().toUpperCase();
  if (raw === "ONE" || raw === "1" || raw === "SINGLE") return "ONE";
  if (raw === "TWO" || raw === "2" || raw === "DOUBLE") return "TWO";
  const lower = String(value).trim().toLowerCase();
  if (lower === "one side" || lower === "one-side" || lower === "single side") {
    return "ONE";
  }
  if (lower === "two side" || lower === "two-side" || lower === "double side") {
    return "TWO";
  }
  return null;
}

export function projectPrintSidesLabel(
  value: ProjectPrintSides | null | undefined,
): string {
  if (value === "ONE") return "One side";
  if (value === "TWO") return "Two side";
  return "";
}

/** Rigid calculator printSides */
export function toRigidPrintSides(
  value: ProjectPrintSides,
): "single" | "double" {
  return value === "ONE" ? "single" : "double";
}

/** Mailer lamination / printing sides count */
export function toMailerLaminationSides(value: ProjectPrintSides): 1 | 2 {
  return value === "ONE" ? 1 : 2;
}

/** Invoice Product Description checklist ids */
export function invoicePrintingChecklistId(
  value: ProjectPrintSides,
): "extonly" | "both" {
  return value === "ONE" ? "extonly" : "both";
}

/** Swap Exterior only ↔ Exterior & interior in the invoice checklist. */
export function applyInvoicePrintingCheck(
  checked: Set<string>,
  sides: ProjectPrintSides | null | undefined,
): Set<string> {
  if (!sides) return checked;
  const next = new Set(checked);
  next.delete("extonly");
  next.delete("both");
  next.add(invoicePrintingChecklistId(sides));
  return next;
}
