"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ClipboardDocumentListIcon,
  ArrowTopRightOnSquareIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import { clsx } from "clsx";
import type { ProjectSelection } from "@/components/project/ProjectPicker";
import { projectPrintSidesLabel } from "@/lib/projectPrintSides";

export function ProjectRequirementsPanel({
  project,
  className,
  /** Stick to the top of the scrollable main area while quoting */
  sticky = false,
}: {
  project: ProjectSelection;
  className?: string;
  sticky?: boolean;
}) {
  const [expanded, setExpanded] = useState(true);

  const reqs = Array.isArray(project.requirements)
    ? project.requirements.filter((r) => r.trim().length > 0)
    : [];
  const printLabel = projectPrintSidesLabel(project.printSides);
  const qtyLabel =
    project.quantities.length > 0
      ? project.quantities.map((q) => q.toLocaleString("en-US")).join(" · ")
      : "";

  const meta: { label: string; value: string }[] = [];
  if (project.sizeText?.trim()) {
    meta.push({ label: "Size", value: project.sizeText.trim() });
  }
  if (printLabel) meta.push({ label: "Printing", value: printLabel });
  if (qtyLabel) meta.push({ label: "Qty", value: qtyLabel });

  const hasAnything = meta.length > 0 || reqs.length > 0;
  const preview =
    reqs.length > 0
      ? reqs.slice(0, 2).join(" · ") + (reqs.length > 2 ? "…" : "")
      : meta.map((m) => m.value).join(" · ") || "No requirements yet";

  return (
    <div
      className={clsx(
        "rounded-xl border border-pacify-gold/30 bg-gray-950/95 shadow-lg shadow-black/20",
        sticky &&
          "sticky top-0 z-40 -mx-1 px-1 backdrop-blur-md supports-[backdrop-filter]:bg-gray-950/85",
        className,
      )}
    >
      <div className="rounded-xl border border-pacify-gold/20 bg-pacify-forest/20 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <ClipboardDocumentListIcon className="h-4 w-4 text-pacify-gold shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-xs font-semibold text-pacify-gold">
                Project requirements
              </p>
              <span className="inline-flex items-center rounded-full border border-pacify-gold/30 bg-pacify-gold/10 px-2 py-0.5 text-[10px] font-medium text-pacify-gold/90 truncate max-w-[14rem]">
                {project.clientName} / {project.projectName}
              </span>
              {reqs.length > 0 && (
                <span className="text-[10px] text-gray-500">
                  {reqs.length} note{reqs.length !== 1 ? "s" : ""}
                </span>
              )}
            </div>
            {!expanded && (
              <p className="mt-0.5 text-[11px] text-gray-400 truncate">
                {preview}
              </p>
            )}
          </div>

          <Link
            href={`/clients/${project.clientId}/projects/${project.projectId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-gray-700 px-2 py-1 text-[10px] text-gray-400 hover:border-pacify-gold/40 hover:text-pacify-gold shrink-0 transition-colors"
            title="Open project in new tab"
          >
            Open
            <ArrowTopRightOnSquareIcon className="h-3 w-3" />
          </Link>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-800 hover:text-foreground shrink-0 transition-colors"
            aria-expanded={expanded}
            aria-label={expanded ? "Collapse requirements" : "Expand requirements"}
          >
            <ChevronDownIcon
              className={clsx(
                "h-4 w-4 transition-transform duration-200",
                expanded && "rotate-180",
              )}
            />
          </button>
        </div>

        {expanded && (
          <div className="mt-2.5 pt-2.5 border-t border-pacify-gold/15">
            {!hasAnything ? (
              <p className="text-[11px] text-gray-500 italic">
                No structured requirements on this project yet.
              </p>
            ) : (
              <div className="space-y-2">
                {meta.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {meta.map((m) => (
                      <span
                        key={m.label}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-700/80 bg-gray-900/60 px-2 py-0.5 text-[11px]"
                      >
                        <span className="text-gray-500">{m.label}</span>
                        <span className="text-foreground tabular-nums">
                          {m.value}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
                {reqs.length > 0 && (
                  <ul className="space-y-1 max-h-40 overflow-y-auto pr-1 scrollbar-thin">
                    {reqs.map((r, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-pacify-gold/70 shrink-0" />
                        <span className="text-[12px] text-gray-200 leading-snug">
                          {r}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
