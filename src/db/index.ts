import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import fs from 'node:fs';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    let host = process.env.SQL_HOST;
    if (host && host.startsWith('/') && !fs.existsSync(host)) {
      console.warn(`Cloud SQL socket path ${host} does not exist. Falling back to localhost Postgres.`);
      host = 'localhost';
    }

    global._postgresPool = new Pool({
      host: host || process.env.PGHOST || 'localhost',
      port: Number(process.env.SQL_PORT || process.env.PGPORT || 5432),
      user: process.env.SQL_USER || process.env.PGUSER || 'postgres',
      password: process.env.SQL_PASSWORD || process.env.PGPASSWORD || 'postgres',
      database: process.env.SQL_DB_NAME || process.env.PGDATABASE || 'socialise_db',
      max: 10,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5000,
    });

    global._postgresPool.on('error', (err, client) => {
      console.warn('PostgreSQL pool idle error caught safely:', err.message);
      if (client) {
        try {
          client.release(true);
        } catch {
          // Ignore release errors on dead client
        }
      }
    });

    global._postgresPool.on('connect', (client) => {
      client.on('error', (err) => {
        console.warn('PostgreSQL client error caught safely:', err.message);
      });
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
