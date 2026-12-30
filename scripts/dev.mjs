import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(
    `SupportDesk requires Node.js 24 or newer. Detected ${process.version}. Install Node.js 24 LTS from https://nodejs.org/en/download, close VS Code, reopen it, and run node --version before trying again.`,
  );
  process.exit(1);
}

// Resolve paths from this file, even if the terminal starts in another folder.
const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const viteEntry = path.join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = portIndex === -1 ? 5173 : Number(args[portIndex + 1]);
if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 3001) {
  throw new Error('Choose an available UI port from 1024–65535, other than API port 3001.');
}
if (!existsSync(viteEntry)) {
  throw new Error('Dependencies are missing. Run npm.cmd ci in the supportdesk folder first.');
}

const children = new Set();
let stopping = false;

function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) {
    if (!child.pid) continue;
    if (process.platform === 'win32') {
      // The API watcher has a child of its own. Stop the whole tree on Windows.
      // Use the absolute executable path; this does not invoke cmd.exe.
      const taskkill = path.join(
        process.env.SystemRoot || 'C:\\Windows',
        'System32',
        'taskkill.exe',
      );
      const cleanup = spawn(taskkill, ['/PID', String(child.pid), '/T', '/F'], {
        shell: false,
        stdio: 'ignore',
      });
      cleanup.once('error', (error) => {
        console.error(`Could not stop the process tree: ${error.message}`);
        child.kill();
      });
    } else {
      child.kill('SIGTERM');
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
      timeout.unref();
      child.once('close', () => clearTimeout(timeout));
    }
  }
}

function start(name, arguments_) {
  // process.execPath is the absolute path to the Node executable already running.
  // Separate arguments + shell:false avoid shell lookup and quoting problems.
  const child = spawn(process.execPath, arguments_, {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: false,
  });
  children.add(child);
  child.once('error', (error) => {
    console.error(`[${name}] Could not start: ${error.message}`);
    stop(1);
  });
  child.once('close', (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(`[${name}] Stopped (${signal || code}). Stopping the other server.`);
      stop(code ?? 1);
    }
  });
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
console.log(`Starting SupportDesk. Open http://127.0.0.1:${port} when Vite is ready.`);
console.log('Press Ctrl+C to stop both servers.');
start('api', ['--watch', '--import', 'tsx', path.join(projectRoot, 'server', 'index.ts')]);
start('web', [viteEntry, '--host', '127.0.0.1', '--port', String(port), '--strictPort']);
