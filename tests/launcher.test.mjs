import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

async function waitUntil(check, output) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (check()) return;
    await delay(40);
  }
  assert.fail(`Timed out waiting for launcher: ${output()}`);
}

test('starts both children without shell/PATH lookup, handles spaces, and cleans up a failed server', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'supportdesk launch test '));
  let launcher;
  let output = '';
  try {
    await mkdir(path.join(root, 'scripts'));
    await mkdir(path.join(root, 'server'));
    await mkdir(path.join(root, 'node_modules', 'vite', 'bin'), { recursive: true });
    await mkdir(path.join(root, 'node_modules', 'tsx'), { recursive: true });
    await writeFile(path.join(root, 'package.json'), '{"type":"module"}');
    await cp(new URL('../scripts/dev.mjs', import.meta.url), path.join(root, 'scripts', 'dev.mjs'));
    // Small fixture programs isolate process startup from the application and database.
    await writeFile(
      path.join(root, 'node_modules', 'tsx', 'package.json'),
      '{"type":"module","exports":"./index.mjs"}',
    );
    await writeFile(path.join(root, 'node_modules', 'tsx', 'index.mjs'), 'export {};');
    await writeFile(
      path.join(root, 'server', 'index.ts'),
      `
      console.log('API_READY:' + process.pid);
      setInterval(() => {}, 1000);
    `,
    );
    await writeFile(
      path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
      `
      const { existsSync } = require('node:fs');
      console.log('WEB_READY:' + process.pid);
      console.log('WEB_ARGS:' + JSON.stringify(process.argv.slice(2)));
      setInterval(() => { if (existsSync('stop-web')) process.exit(7); }, 40);
    `,
    );
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
      if (['path', 'comspec', 'shell'].includes(key.toLowerCase())) delete env[key];
    }
    env.PATH = path.join(root, 'nonexistent-path');
    env.ComSpec = path.join(root, 'nonexistent-cmd.exe');
    env.SHELL = path.join(root, 'nonexistent-shell');
    launcher = spawn(process.execPath, [path.join(root, 'scripts', 'dev.mjs'), '--port', '5189'], {
      cwd: os.tmpdir(),
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    const closed = once(launcher, 'close');
    launcher.stdout.on('data', (data) => {
      output += data;
    });
    launcher.stderr.on('data', (data) => {
      output += data;
    });
    await waitUntil(
      () => output.includes('API_READY:') && output.includes('WEB_READY:'),
      () => output,
    );
    assert.match(output, /WEB_ARGS:\["--host","127\.0\.0\.1","--port","5189","--strictPort"\]/);
    const apiPid = Number(output.match(/API_READY:(\d+)/)[1]);
    await writeFile(path.join(root, 'stop-web'), 'stop');
    const result = await Promise.race([
      closed,
      delay(15000, null, { ref: false }).then(() => {
        throw new Error(`Launcher did not stop: ${output}`);
      }),
    ]);
    assert.equal(result[0], 7, output);
    await waitUntil(
      () => {
        try {
          process.kill(apiPid, 0);
          return false;
        } catch (error) {
          if (error.code === 'ESRCH') return true;
          throw error;
        }
      },
      () => output,
    );
  } finally {
    if (launcher?.exitCode === null && launcher.signalCode === null) launcher.kill('SIGTERM');
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('rejects an invalid UI port before starting servers', async () => {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('../scripts/dev.mjs', import.meta.url)), '--port', '3001'],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    },
  );
  let error = '';
  child.stderr.on('data', (data) => {
    error += data;
  });
  const [code] = await once(child, 'close');
  assert.notEqual(code, 0);
  assert.match(error, /other than API port 3001/);
});

test('explains an unsupported Node version before starting either server', async () => {
  // Simulate the user's older runtime without installing a second Node executable.
  const preload = `
    Object.defineProperty(process.versions, 'node', { value: '21.3.0' });
    Object.defineProperty(process, 'version', { value: 'v21.3.0' });
  `;
  const child = spawn(
    process.execPath,
    [
      '--import',
      `data:text/javascript,${encodeURIComponent(preload)}`,
      fileURLToPath(new URL('../scripts/dev.mjs', import.meta.url)),
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], shell: false },
  );
  let output = '';
  child.stdout.on('data', (data) => {
    output += data;
  });
  child.stderr.on('data', (data) => {
    output += data;
  });
  const [code] = await once(child, 'close');
  assert.equal(code, 1);
  assert.match(output, /requires Node\.js 24 or newer/);
  assert.match(output, /Detected v21\.3\.0/);
  assert.doesNotMatch(output, /Starting SupportDesk/);
});
