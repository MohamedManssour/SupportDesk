import { diagnosticReportSchema } from '../server/validation.ts';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const executable =
  process.env.SUPPORTDESK_PWSH || (process.platform === 'win32' ? 'powershell.exe' : 'pwsh');
let available = false;
try {
  execFileSync(executable, ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'], {
    stdio: 'pipe',
  });
  available = true;
} catch {}

it(
  'PowerShell demo generates labelled JSON and a readable HTML report',
  { skip: !available && 'PowerShell is not installed; live Windows checks remain manual.' },
  async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'supportdesk-collector-'));
    try {
      execFileSync(
        executable,
        [
          '-NoProfile',
          '-File',
          path.join(root, 'toolkit', 'Collect-SupportDiagnostics.ps1'),
          '-Demo',
          '-DeviceAlias',
          'TEST-PC-01',
          '-OutputDirectory',
          folder,
        ],
        { stdio: 'pipe', timeout: 30000 },
      );
      const files = await readdir(folder);
      const report = JSON.parse(
        await readFile(
          path.join(
            folder,
            files.find((name) => name.endsWith('.json')),
          ),
          'utf8',
        ),
      );
      const html = await readFile(
        path.join(
          folder,
          files.find((name) => name.endsWith('.html')),
        ),
        'utf8',
      );
      assert.deepEqual(diagnosticReportSchema.parse(report), report);
      assert.equal(report.source, 'demo-fixture');
      assert.equal(report.deviceAlias, 'TEST-PC-01');
      assert.equal(report.checks.length, 7);
      assert.match(html, /SIMULATED SAMPLE/);
      assert.match(html, /System-drive space/);
      assert.ok(Number.isFinite(Date.parse(report.collectedAt)));
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  },
);
