/**
 * The page must start in a real browser.
 *
 * Parsing (runtime-syntax.test.mjs) misses a renamed export, an undefined name and
 * anything else that stops ui/app.js while it runs. This opens a comparison link in
 * headless Chrome and checks the finished page. Set CHROME to use another browser.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { createSiteServer } from './serve.mjs';

const chrome = [
  process.env.CHROME,
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(path => path && existsSync(path));
const weapons = JSON.parse(readFileSync(join(import.meta.dirname, '../data/weapons.json'), 'utf8'));

// CI must run this; a computer without Chrome skips it.
test('the page starts and shows a linked comparison', { skip: !chrome && !process.env.CI && 'Chrome not found' }, async () => {
  assert.ok(chrome, 'Chrome not found');
  const [first, second] = weapons;
  const server = createSiteServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = mkdtempSync(join(tmpdir(), 'bf6-page-'));
  try {
    const { stdout, stderr } = await promisify(execFile)(chrome, [
      '--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`,
      // Nothing leaves the computer, so a test run is never counted as a visit.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      // Console messages, uncaught errors included, go to stderr.
      '--enable-logging=stderr', '--virtual-time-budget=10000', '--dump-dom',
      `http://127.0.0.1:${server.address().port}/#w=${first.id}&cmp=1&w2=${second.id}`,
    ], { maxBuffer: 64 * 1024 * 1024, timeout: 60000 });
    assert.deepEqual(stderr.split('\n').filter(line => /CONSOLE.*Uncaught/.test(line)), [], 'the page threw an error');
    const main = stdout.slice(stdout.indexOf('<main'), stdout.indexOf('</main>'));
    for (const weapon of [first, second]) assert.ok(main.includes(weapon.name), `${weapon.name} is not on the page`);
    assert.match(stdout, /class="wbtn[^"]*"[^>]*aria-pressed="true"/, 'the weapon list was not drawn');
  } finally {
    server.close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
