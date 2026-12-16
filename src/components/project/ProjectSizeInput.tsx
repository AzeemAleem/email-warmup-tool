"use client";

import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import {
  PROJECT_SIZE_UNITS,
  formatProjectSize,
  isValidProjectSizeParts,
  parseProjectSize,
  type LengthUnit,
} from "@/lib/projectSize";

export interface ProjectSizeInputProps {
  /** Canonical size string stored on the project / invoice */
  value: string;
  onChange: (canonical: string) => void;
  disabled?: boolean;
  className?: string;
  /** Compact layout for denser forms */
  compact?: boolean;
}

function emptyParts(unit: LengthUnit = "in") {
  return { length: "", width: "", height: "", unit };
}

/**
 * Structured L × W × H + unit editor. Emits a canonical size string only
 * when all three dimensions are valid positive numbers.
 */
export function ProjectSizeInput({
  value,
  onChange,
  disabled = false,
  className,
  compact = false,
}: ProjectSizeInputProps) {
  const initial = useMemo(() => {
    const parsed = parseProjectSize(value);
    if (!parsed) return emptyParts("in");
    return {
      length: String(parsed.length),
      width: String(parsed.width),
      height: String(parsed.height),
      unit: parsed.unit,
    };
  }, [value]);

  const [length, setLength] = useState(initial.length);
  const [width, setWidth] = useState(initial.width);
  const [height, setHeight] = useState(initial.height);
  const [unit, setUnit] = useState<LengthUnit>(initial.unit);

  // Sync when parent value changes (e.g. project link fills size)
  useEffect(() => {
    const parsed = parseProjectSize(value);
    if (!parsed) {
      if (!value.trim()) {
        setLength("");
        setWidth("");
        setHeight("");
      }
      return;
    }
    setLength(String(parsed.length));
    setWidth(String(parsed.width));
    setHeight(String(parsed.height));
    setUnit(parsed.unit);
  }, [value]);

  function emit(
    nextL: string,
    nextW: string,
    nextH: string,
    nextUnit: LengthUnit,
  ) {
    if (!isValidProjectSizeParts(nextL, nextW, nextH, nextUnit)) {
      onChange("");
      return;
    }
    const formatted = formatProjectSize(
      Number(nextL),
      Number(nextW),
      Number(nextH),
      nextUnit,
    );
    onChange(formatted ?? "");
  }

  const inputCls = clsx(
    "w-full rounded-lg border border-gray-700 bg-gray-800 px-3 text-sm text-foreground placeholder-gray-600 focus:border-pacify-gold/60 focus:outline-none focus:ring-1 focus:ring-pacify-gold/40 tabular-nums",
    compact ? "py-1.5" : "py-2",
    disabled && "opacity-50 cursor-not-allowed",
  );

  const preview = isValidProjectSizeParts(length, width, height, unit)
    ? formatProjectSize(Number(length), Number(width), Number(height), unit)
    : null;

  return (
    <div className={clsx("space-y-2", className)}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <label className="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">
            Length (L)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={disabled}
            value={length}
            placeholder="0"
            onChange={(e) => {
              const v = e.target.value;
              setLength(v);
              emit(v, width, height, unit);
            }}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">
            Width (W)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={disabled}
            value={width}
            placeholder="0"
            onChange={(e) => {
              const v = e.target.value;
              setWidth(v);
              emit(length, v, height, unit);
            }}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">
            Height (H)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            disabled={disabled}
            value={height}
            placeholder="0"
            onChange={(e) => {
              const v = e.target.value;
              setHeight(v);
              emit(length, width, v, unit);
            }}
            className={inputCls}
          />
        </div>
        <div>
          <label className="block text-[10px] uppercase tracking-wide text-gray-500 mb-1">
            Unit
          </label>
          <select
            disabled={disabled}
            value={unit}
            onChange={(e) => {
              const next = e.target.value as LengthUnit;
              setUnit(next);
              emit(length, width, height, next);
            }}
            className={inputCls}
          >
            {PROJECT_SIZE_UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-[11px] text-gray-600">
        {preview ? (
          <>
            Saved as{" "}
            <span className="text-gray-400 tabular-nums">{preview}</span>
          </>
        ) : (
          "Enter L, W and H with a unit (in / cm / mm)."
        )}
      </p>
    </div>
  );
}
