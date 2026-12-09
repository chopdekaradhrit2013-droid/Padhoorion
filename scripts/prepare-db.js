const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function resolvePostgresEnv() {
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
      return { key, url: val };
    }
  }

  for (const [key, val] of Object.entries(process.env)) {
    if (
      (key.includes("DATABASE_URL") || key.includes("POSTGRES_URL")) &&
      val &&
      (val.startsWith("postgres://") || val.startsWith("postgresql://"))
    ) {
      return { key, url: val };
    }
  }

  return null;
}

const schemaPath = path.join(process.cwd(), "prisma", "schema.prisma");
let schema = fs.readFileSync(schemaPath, "utf-8");

const pg = resolvePostgresEnv();

if (pg) {
  console.log(`[prepare-db] PostgreSQL URL detected in ${pg.key}. Configuring Prisma for PostgreSQL...`);
  schema = schema.replace(
    /datasource\s+db\s*\{[\s\S]*?\}/,
    `datasource db {\n  provider = "postgresql"\n  url      = env("${pg.key}")\n}`
  );
  fs.writeFileSync(schemaPath, schema, "utf-8");

  try {
    console.log("[prepare-db] Syncing database schema with PostgreSQL (prisma db push)...");
    execSync("npx prisma db push --skip-generate --accept-data-loss", {
      stdio: "inherit",
      env: {
        ...process.env,
        [pg.key]: pg.url,
      },
    });
  } catch (err) {
    console.error("[prepare-db] Warning: prisma db push failed:", err.message);
  }
} else {
  console.log("[prepare-db] Using local SQLite datasource (prisma/dev.db).");
  schema = schema.replace(
    /datasource\s+db\s*\{[\s\S]*?\}/,
    `datasource db {\n  provider = "sqlite"\n  url      = "file:./dev.db"\n}`
  );
  fs.writeFileSync(schemaPath, schema, "utf-8");
}
