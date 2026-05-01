import fs from "node:fs";
import path from "node:path";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";

import { getDatabaseFile } from "@/src/lib/env";
import * as schema from "@/src/lib/schema";

type DatabaseWithInit = Database.Database & { __initialized?: boolean };

const globalForDatabase = globalThis as typeof globalThis & {
  blindTestDatabase?: DatabaseWithInit;
};

function createDatabase() {
  const filePath = path.resolve(/* turbopackIgnore: true */ process.cwd(), getDatabaseFile());
  fs.mkdirSync(path.dirname(filePath), { recursive: true });

  const sqlite = new Database(filePath) as DatabaseWithInit;
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  if (!sqlite.__initialized) {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS tests (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        total_rounds INTEGER NOT NULL,
        current_round INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'in_progress',
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS rounds (
        id TEXT PRIMARY KEY,
        test_id TEXT NOT NULL,
        round_number INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'generating',
        prompt TEXT NOT NULL,
        slot_a_model_key TEXT NOT NULL,
        slot_b_model_key TEXT NOT NULL,
        slot_a_response TEXT,
        slot_b_response TEXT,
        selected_side TEXT,
        strength INTEGER,
        selected_model_key TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        voted_at TEXT,
        FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE
      );

      CREATE UNIQUE INDEX IF NOT EXISTS rounds_test_round_idx ON rounds(test_id, round_number);
      CREATE INDEX IF NOT EXISTS tests_session_id_idx ON tests(session_id);
    `);
    sqlite.__initialized = true;
  }

  return sqlite;
}

const sqlite = globalForDatabase.blindTestDatabase ?? createDatabase();

if (process.env.NODE_ENV !== "production") {
  globalForDatabase.blindTestDatabase = sqlite;
}

export const rawDatabase = sqlite;
export const db = drizzle(sqlite, { schema });
