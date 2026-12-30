import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

// PGlite runs PostgreSQL in this Node process. A folder makes it persistent;
// tests omit the folder to use a fresh, isolated in-memory database.
export async function openDatabase(dataDirectory?: string) {
  const db = await PGlite.create(dataDirectory);
  const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await db.exec(schema);
  return db;
}
