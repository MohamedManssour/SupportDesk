import { copyFile } from 'node:fs/promises';
await copyFile('server/schema.sql', 'dist/server/server/schema.sql');
