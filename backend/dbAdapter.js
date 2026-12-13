// C:\Users\Production\Documents\Phoenix SDB\backend\dbAdapter.js
const path = require("node:path");
const sqlite = require("node:sqlite");
const { createClient } = require("@libsql/client");

function createDbAdapter() {
  const tursoUrl = process.env.TURSO_DATABASE_URL;
  const tursoToken = process.env.TURSO_AUTH_TOKEN;

  if (tursoUrl) {
    const client = createClient({ url: tursoUrl, authToken: tursoToken });
    return {
      isRemote: true,
      async exec(sql) {
        await client.executeMultiple(sql);
      },
      prepare(sql) {
        return {
          async get(...params) {
            const res = await client.execute({ sql, args: params });
            return res.rows[0] || undefined;
          },
          async all(...params) {
            const res = await client.execute({ sql, args: params });
            return res.rows;
          },
          async run(...params) {
            const res = await client.execute({ sql, args: params });
            return {
              lastInsertRowid: res.lastInsertRowid ? Number(res.lastInsertRowid) : null,
              changes: res.rowsAffected ?? 0
            };
          }
        };
      }
    };
  }

  const Database = sqlite.Database || sqlite.DatabaseSync;
  const dbPath = process.env.SQLITE_PATH || path.join(__dirname, "phoenix_sdb.db");
  const localDb = new Database(dbPath);

  return {
    isRemote: false,
    async exec(sql) {
      localDb.exec(sql);
    },
    prepare(sql) {
      const stmt = localDb.prepare(sql);
      return {
        async get(...params) {
          return stmt.get(...params);
        },
        async all(...params) {
          return stmt.all(...params);
        },
        async run(...params) {
          return stmt.run(...params);
        }
      };
    }
  };
}

module.exports = { createDbAdapter };