// C:\Users\Production\Documents\Phoenix SDB\backend\migrateToTurso.js
const path = require("node:path");
const fs = require("node:fs");
const sqlite = require("node:sqlite");
const { createClient } = require("@libsql/client");

const Database = sqlite.Database ?? sqlite.DatabaseSync;
const localDbPath = process.env.SQLITE_PATH || path.join(__dirname, "phoenix_sdb.db");

const tursoUrl = process.env.TURSO_DATABASE_URL;
const tursoToken = process.env.TURSO_AUTH_TOKEN;

if (!fs.existsSync(localDbPath)) {
  console.error(`Local SQLite file not found at: ${localDbPath}`);
  process.exit(1);
}

if (!tursoUrl || !tursoToken) {
  console.error("Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN environment variables.");
  process.exit(1);
}

// Tables in foreign-key / dependency order
const TABLES_IN_ORDER = [
  "safety_officers",
  "annual_safety_plan",
  "employees",
  "hazards",
  "incidents",
  "equipment_inspections",
  "work_permits",
  "committee_protocols",
  "risk_matrix",
  "hazmat_register"
];

function sanitizeValue(val) {
  if (val === undefined) return null;
  if (typeof val === "bigint") return Number(val);
  return val;
}

async function migrate() {
  const localDb = new Database(localDbPath, { readOnly: true });
  const remoteDb = createClient({ url: tursoUrl, authToken: tursoToken });

  console.log(`Reading local DB: ${localDbPath}`);
  console.log(`Target Turso DB : ${tursoUrl}\n`);

  let totalMigrated = 0;

  try {
    for (const tableName of TABLES_IN_ORDER) {
      const existsRow = localDb
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
        .get(tableName);

      if (!existsRow) {
        console.log(`- Table "${tableName}" does not exist in local DB yet (skipping).`);
        continue;
      }

      // Ensure table schema exists on Turso without failing if already created
      const ddlRow = localDb
        .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
        .get(tableName);
      if (ddlRow?.sql) {
        const safeDdl = ddlRow.sql.replace(
          /^CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS\b)/i,
          "CREATE TABLE IF NOT EXISTS "
        );
        await remoteDb.execute(safeDdl);
      }

      const rows = localDb.prepare(`SELECT * FROM "${tableName}"`).all();
      if (!rows.length) {
        console.log(`- Table "${tableName}": 0 rows to copy.`);
        continue;
      }

      const columns = Object.keys(rows[0]);
      const quotedCols = columns.map((c) => `"${c}"`).join(", ");
      const placeholders = columns.map(() => "?").join(", ");
      const insertSql = `INSERT OR REPLACE INTO "${tableName}" (${quotedCols}) VALUES (${placeholders})`;

      // Batch inserts in chunks of 100 statements for reliability
      const chunkSize = 100;
      for (let i = 0; i < rows.length; i += chunkSize) {
        const batch = rows.slice(i, i + chunkSize).map((row) => ({
          sql: insertSql,
          args: columns.map((col) => sanitizeValue(row[col]))
        }));
        await remoteDb.batch(batch, "write");
      }

      totalMigrated += rows.length;
      console.log(`- Table "${tableName}": copied ${rows.length} row(s).`);
    }

    console.log(`\nMigration finished successfully! Total rows copied/synced: ${totalMigrated}.`);
  } finally {
    localDb.close();
    remoteDb.close();
  }
}

migrate().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});