const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const schemaPath = path.join(process.cwd(), "prisma", "schema.prisma");
let schema = fs.readFileSync(schemaPath, "utf-8");

const dbUrl = process.env.DATABASE_URL || "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

if (isPostgres) {
  console.log("[prepare-db] PostgreSQL DATABASE_URL detected. Configuring Prisma for PostgreSQL...");
  schema = schema.replace(
    /datasource\s+db\s*\{[\s\S]*?\}/,
    `datasource db {\n  provider = "postgresql"\n  url      = env("DATABASE_URL")\n}`
  );
  fs.writeFileSync(schemaPath, schema, "utf-8");

  try {
    console.log("[prepare-db] Syncing database schema with PostgreSQL (prisma db push)...");
    execSync("npx prisma db push --skip-generate --accept-data-loss", {
      stdio: "inherit",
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

