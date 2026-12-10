/**
 * Database-agnostic helpers for case-insensitive tokenized search across SQLite & PostgreSQL.
 * - On PostgreSQL (Vercel/Neon), Prisma `contains` is case-sensitive unless `mode: "insensitive"` is set.
 * - On SQLite (local dev), Prisma does not support `mode`, and `LIKE` is ASCII case-insensitive.
 */

export function containsInsensitive(value: string): any {
  const dbUrl = process.env.DATABASE_URL || "";
  if (dbUrl.startsWith("postgres")) {
    return { contains: value, mode: "insensitive" };
  }
  return { contains: value };
}

export function tokenizeQuery(rawQuery: string): string[] {
  return Array.from(
    new Set(
      rawQuery
        .trim()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean)
    )
  ).slice(0, 5);
}

export function matchesAllTokensCaseInsensitive(
  tokens: string[],
  fields: Array<string | null | undefined>
): boolean {
  if (tokens.length === 0) return true;
  const haystack = fields
    .filter((f): f is string => Boolean(f))
    .join(" ")
    .toLowerCase();
  return tokens.every((tok) => haystack.includes(tok.toLowerCase()));
}
