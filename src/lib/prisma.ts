import { PrismaClient } from "@prisma/client";
import path from "path";
import fs from "fs";

function getDatabaseUrl(): string {
  // 1. External persistent database (e.g. PostgreSQL on Neon/Supabase/Vercel Postgres)
  if (
    process.env.DATABASE_URL &&
    !process.env.DATABASE_URL.startsWith("file:")
  ) {
    return process.env.DATABASE_URL;
  }

  // 2. Fallback on Vercel serverless without an external DB: ephemeral /tmp SQLite copy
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

  // 3. Local SQLite file resolution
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
  return Boolean(
    process.env.VERCEL &&
      (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith("file:"))
  );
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
