/**
 * Backfill Client.company from email domains.
 * Sendoso → "Sendoso"; other work domains → title-cased label; personal inboxes stay null.
 *
 * Run (PowerShell):
 *   npx ts-node --transpile-only --compiler-options '{\"module\":\"commonjs\",\"moduleResolution\":\"node\"}' scripts/backfill-client-company.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PERSONAL_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.co.in",
  "hotmail.com",
  "hotmail.co.uk",
  "outlook.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "protonmail.com",
  "proton.me",
  "mail.com",
  "gmx.com",
  "gmx.net",
  "yandex.com",
  "yandex.ru",
  "zoho.com",
  "qq.com",
  "163.com",
  "126.com",
  "rediffmail.com",
  "fastmail.com",
  "tutanota.com",
  "hey.com",
  "pm.me",
]);

const MULTI_PART_TLDS = new Set([
  "co.uk",
  "com.au",
  "co.in",
  "com.br",
  "co.nz",
  "co.za",
  "com.mx",
  "co.jp",
  "com.sg",
  "co.kr",
  "org.uk",
  "net.au",
]);

function companyFromEmail(email: string | null | undefined): string | null {
  if (!email?.trim()) return null;
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at < 0 || at === trimmed.length - 1) return null;
  const domain = trimmed.slice(at + 1).replace(/\.+$/, "");
  if (!domain || PERSONAL_EMAIL_DOMAINS.has(domain)) return null;

  if (
    domain === "sendoso.com" ||
    domain.endsWith(".sendoso.com") ||
    domain.includes("sendoso")
  ) {
    return "Sendoso";
  }

  const parts = domain.split(".").filter(Boolean);
  let label = parts[0] ?? domain;
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join(".");
    label = MULTI_PART_TLDS.has(lastTwo)
      ? parts[parts.length - 3]!
      : parts[parts.length - 2]!;
  } else if (parts.length >= 2) {
    label = parts[parts.length - 2]!;
  }

  if (!label) return null;
  return label
    .split(/[-_]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}

async function main() {
  const clients = await prisma.client.findMany({
    select: { id: true, email: true, company: true, name: true },
  });

  let updated = 0;
  let skipped = 0;

  for (const c of clients) {
    const inferred = companyFromEmail(c.email);
    if (inferred == null) {
      skipped += 1;
      continue;
    }
    if (c.company === inferred) {
      skipped += 1;
      continue;
    }
    // Only fill blank company; do not overwrite a manually set different value
    if (c.company != null && c.company.trim() !== "") {
      skipped += 1;
      continue;
    }
    await prisma.client.update({
      where: { id: c.id },
      data: { company: inferred },
    });
    updated += 1;
    console.log(`  ${c.name} <${c.email}> → ${inferred}`);
  }

  console.log(
    `Done. updated=${updated} skipped=${skipped} total=${clients.length}`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
