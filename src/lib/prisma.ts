import { PrismaClient } from "@prisma/client";
import path from "path";
import fs from "fs";

export function resolvePostgresUrl(): string | null {
  const priorityKeys = [
    "DATABASE_URL",
    "POSTGRES_PRISMA_URL",
    "POSTGRES_URL",
    "DATABASE_POSTGRES_URL",
    "STORAGE_DATABASE_URL",
    "STORAGE_POSTGRES_URL",
    "NEON_DATABASE_URL",
  ];

  for (const key of priorityKeys) {
    const val = process.env[key];
    if (val && (val.startsWith("postgres://") || val.startsWith("postgresql://"))) {
      return val;
    }
  }

  for (const [key, val] of Object.entries(process.env)) {
    if (
      (key.includes("DATABASE_URL") || key.includes("POSTGRES_URL")) &&
      val &&
      (val.startsWith("postgres://") || val.startsWith("postgresql://"))
    ) {
      return val;
    }
  }

  return null;
}

function getDatabaseUrl(): string {
  // 1. External persistent PostgreSQL database (Neon / Supabase / Vercel Postgres)
  const pgUrl = resolvePostgresUrl();
  if (pgUrl) {
    // Ensure Neon pooled URLs include pgbouncer=true to prevent serverless prepared-statement errors
    try {
      const parsed = new URL(pgUrl);
      if (parsed.hostname.includes("-pooler.") && !parsed.searchParams.has("pgbouncer")) {
        parsed.searchParams.set("pgbouncer", "true");
        return parsed.toString();
      }
    } catch {}
    return pgUrl;
  }

  // 2. Non-file DATABASE_URL (MySQL/libSQL/etc.)
  if (
    process.env.DATABASE_URL &&
    !process.env.DATABASE_URL.startsWith("file:")
  ) {
    return process.env.DATABASE_URL;
  }

  // 3. Fallback on Vercel serverless without an external DB: ephemeral /tmp SQLite copy
  if (process.env.VERCEL) {
    const tmpDbPath = path.join("/tmp", "dev.db");
    const sourceDbPath = path.join(process.cwd(), "prisma", "dev.db");

    try {
      if (!fs.existsSync(tmpDbPath) && fs.existsSync(sourceDbPath)) {
        fs.copyFileSync(sourceDbPath, tmpDbPath);
      }
      return `file:${tmpDbPath}`;
    } catch (e) {
      console.warn("Notice: could not copy dev.db to /tmp:", e);
    }
  }

  // 4. Local SQLite file resolution
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.startsWith("file:")) {
    const rawPath = process.env.DATABASE_URL.replace("file:", "");
    if (!path.isAbsolute(rawPath)) {
      const resolved = path.join(process.cwd(), "prisma", path.basename(rawPath));
      return `file:${resolved}`;
    }
    return process.env.DATABASE_URL;
  }

  const defaultDbPath = path.join(process.cwd(), "prisma", "dev.db");
  return `file:${defaultDbPath}`;
}

export function isEphemeralVercelSqlite(): boolean {
  return Boolean(process.env.VERCEL && !resolvePostgresUrl());
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: getDatabaseUrl(),
      },
    },
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
