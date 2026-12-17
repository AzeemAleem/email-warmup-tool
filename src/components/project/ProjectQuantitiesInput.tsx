"use client";

import { useState } from "react";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { clsx } from "clsx";
import { normalizeProjectQuantities } from "@/lib/projectQuantities";

export interface ProjectQuantitiesInputProps {
  value: number[];
  onChange: (next: number[]) => void;
  className?: string;
}

export function ProjectQuantitiesInput({
  value,
  onChange,
  className,
}: ProjectQuantitiesInputProps) {
  const [draft, setDraft] = useState("");
  const quantities = normalizeProjectQuantities(value);

  function addFromDraft() {
    const parsed = normalizeProjectQuantities(
      draft.split(/[,;\s]+/).filter(Boolean),
    );
    if (parsed.length === 0) return;
    const merged = normalizeProjectQuantities([...quantities, ...parsed]);
    onChange(merged);
    setDraft("");
  }

  function removeAt(index: number) {
    onChange(quantities.filter((_, i) => i !== index));
  }

  return (
    <div className={clsx("space-y-2", className)}>
      {quantities.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {quantities.map((q, i) => (
            <span
              key={`${q}-${i}`}
              className={clsx(
                "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-sm tabular-nums",
                i === 0
                  ? "border-pacify-gold/40 bg-pacify-forest/30 text-pacify-gold"
                  : "border-gray-700 bg-gray-800 text-gray-300",
              )}
              title={i === 0 ? "Primary — auto-fills quotation & invoice" : undefined}
            >
              {q.toLocaleString("en-US")}
              {i === 0 && (
                <span className="text-[9px] uppercase tracking-wide text-pacify-gold/70">
                  1st
                </span>
              )}
              <button
                type="button"
                onClick={() => removeAt(i)}
                className="text-gray-500 hover:text-red-400"
                aria-label={`Remove ${q}`}
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addFromDraft();
            }
          }}
          placeholder="e.g. 200 or 200, 300, 500"
          className="flex-1 rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-foreground placeholder-gray-500 focus:border-pacify-gold/60 focus:outline-none focus:ring-1 focus:ring-pacify-gold/40"
        />
        <button
          type="button"
          onClick={addFromDraft}
          disabled={!draft.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium border border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-foreground disabled:opacity-40 transition-colors"
        >
          <PlusIcon className="h-4 w-4" />
          Add
        </button>
      </div>
      <p className="text-[11px] text-gray-600">
        First quantity auto-fills quotation &amp; invoice; others stay as
        selectable options.
      </p>
    </div>
  );
}

/** Clickable chips for alternate project quantities (does not auto-select). */
export function ProjectQuantityOptions({
  quantities,
  active,
  onSelect,
}: {
  quantities: number[];
  active?: string | number | null;
  onSelect: (qty: number) => void;
}) {
  const list = normalizeProjectQuantities(quantities);
  if (list.length <= 1) return null;
  const activeNum =
    active == null || active === ""
      ? null
      : Number(active);

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] uppercase tracking-wide text-gray-600">
        Project qtys
      </span>
      {list.map((q) => {
        const isActive = activeNum === q;
        return (
          <button
            key={q}
            type="button"
            onClick={() => onSelect(q)}
            className={clsx(
              "rounded-md border px-2 py-0.5 text-xs tabular-nums transition-colors",
              isActive
                ? "border-pacify-gold/50 bg-pacify-forest/40 text-pacify-gold"
                : "border-gray-700 bg-gray-800/80 text-gray-400 hover:border-gray-600 hover:text-gray-200",
            )}
          >
            {q.toLocaleString("en-US")}
          </button>
        );
      })}
    </div>
  );
}
