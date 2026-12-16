/**
 * Derive a company / org label from a client email.
 * Personal inbox domains stay blank; Sendoso emails map to "Sendoso";
 * other work domains use the registrable label (e.g. jane@acme.com → Acme).
 */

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

/** Compound public suffixes where the brand is the part before these. */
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

function titleCaseLabel(raw: string): string {
  return raw
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function emailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at < 0 || at === trimmed.length - 1) return null;
  const domain = trimmed.slice(at + 1).replace(/\.+$/, "");
  return domain || null;
}

function registrableLabel(domain: string): string {
  const parts = domain.split(".").filter(Boolean);
  if (parts.length === 0) return domain;
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join(".");
    if (MULTI_PART_TLDS.has(lastTwo)) {
      return parts[parts.length - 3]!;
    }
  }
  if (parts.length >= 2) return parts[parts.length - 2]!;
  return parts[0]!;
}

/**
 * Infer company from email. Returns null for missing / personal inboxes.
 */
export function companyFromEmail(
  email: string | null | undefined,
): string | null {
  if (!email?.trim()) return null;
  const domain = emailDomain(email);
  if (!domain) return null;
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return null;

  if (domain === "sendoso.com" || domain.endsWith(".sendoso.com")) {
    return "Sendoso";
  }

  // Catch sendoso addresses on unusual hosts (e.g. sendoso.mail.protection…)
  if (domain.includes("sendoso")) {
    return "Sendoso";
  }

  const label = registrableLabel(domain);
  if (!label || PERSONAL_EMAIL_DOMAINS.has(`${label}.com`)) return null;
  return titleCaseLabel(label);
}

/**
 * Resolve company for create/update: explicit value wins; otherwise derive.
 * Pass `company: ""` to clear; omit / undefined to auto-derive from email.
 */
export function resolveClientCompany(opts: {
  company?: string | null;
  email?: string | null;
  /** When true, empty company means clear (null), not auto-derive. */
  explicitCompany?: boolean;
}): string | null {
  if (opts.explicitCompany) {
    const c = opts.company?.trim() || null;
    return c;
  }
  const provided = opts.company?.trim();
  if (provided) return provided;
  return companyFromEmail(opts.email);
}
