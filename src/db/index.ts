import "server-only";
import path from "node:path";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

// Production (the droplet) sets DATABASE_URL and uses real Postgres.
// Local development without DATABASE_URL uses PGlite: the same Postgres
// engine embedded in-process, stored in ./.data/pglite. Same schema and
// migrations either way.

export type DB = NodePgDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __dbPromise?: Promise<DB> };

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const db = drizzle(new Pool({ connectionString: url }), { schema });
    await migrate(db, { migrationsFolder });
    return db;
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dataDir = path.join(process.cwd(), ".data");
  await (await import("node:fs/promises")).mkdir(dataDir, { recursive: true });
  const client = new PGlite(path.join(dataDir, "pglite"));
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as DB;
}

/** Lazily connects (and runs pending migrations) on first use. */
export function getDb(): Promise<DB> {
  if (!globalForDb.__dbPromise) {
    globalForDb.__dbPromise = connect().catch((err) => {
      globalForDb.__dbPromise = undefined;
      throw err;
    });
  }
  return globalForDb.__dbPromise;
}

export { schema };
