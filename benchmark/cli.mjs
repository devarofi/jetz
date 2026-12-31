#!/usr/bin/env node
/**
 * One-command benchmark: build, serve, run, report, compare.
 * Every arm runs in its own fresh browser process, in a new random order each
 * round, and the samples of all rounds are pooled. Needs Node 22+.
 */
import { spawn, execFileSync } from 'node:child_process';
import { accessSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus, platform, release, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const ARMS = ['vanilla', 'jetz', 'react', 'vue'];
const OPS = ['startup', 'create1k', 'create10k', 'replace10k', 'partial10k', 'select10k', 'swap10k', 'remove10k', 'clear10k'];

const HELP = `Usage: node cli.mjs [options]

  --arms=jetz,vanilla    frameworks to run (${ARMS.join(', ')})
  --ops=swap10k,create1k operations to run (${OPS.join(', ')})
  --samples=5            samples per op per round (short ops take 3x)
  --rounds=3             fresh browser rounds per arm
  --warmup=3             discarded runs before each op is sampled
  --throttle=1           CPU slowdown factor, e.g. 4
  --out=FILE             result file (default results/latest.json)
  --compare=FILE         compare with an earlier result file
  --browser=PATH         Chromium, Chrome or Edge executable (or CHROME_PATH)
  --no-sandbox           needed when running as root (containers, CI)
  --no-build             reuse dist/
  --help`;

const { values: args } = parseArgs({
    options: {
        arms: { type: 'string', default: ARMS.join(',') },
        ops: { type: 'string', default: OPS.join(',') },
        samples: { type: 'string', default: '5' },
        rounds: { type: 'string', default: '3' },
        throttle: { type: 'string', default: '1' },
        warmup: { type: 'string', default: '3' },
        out: { type: 'string', default: join(here, 'results', 'latest.json') },
        compare: { type: 'string' },
        browser: { type: 'string' },
        'no-sandbox': { type: 'boolean' },
        'no-build': { type: 'boolean' },
        help: { type: 'boolean' }
    }
});

function fail(message) {
    console.error(message);
    process.exit(1);
}

if (args.help) {
    console.log(HELP);
    process.exit(0);
}

const list = (name, known) => {
    const picked = args[name].split(',').filter(Boolean);
    const unknown = picked.filter(item => !known.includes(item));
    if (unknown.length || !picked.length) fail(`--${name}: unknown "${unknown.join(', ')}". Use: ${known.join(', ')}`);
    return picked;
};
const number = (name, min) => {
    const value = Number(args[name]);
    if (!(value >= min)) fail(`--${name} must be a number >= ${min}`);
    return value;
};
const arms = list('arms', ARMS);
const ops = list('ops', OPS);
const samples = number('samples', 1);
const rounds = number('rounds', 1);
const throttle = number('throttle', 1);
const warmup = number('warmup', 0);
if (typeof WebSocket === 'undefined') fail('Node 22 or newer is required.');
// read the baseline first: --out may point at the same file
const baseline = args.compare ? JSON.parse(readFileSync(resolve(args.compare), 'utf8')) : null;

const binary = [
    args.browser,
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
].filter(Boolean).find(path => { try { accessSync(path); return true; } catch { return false; } });
if (!binary) fail('No Chromium browser found. Pass --browser=PATH.');

if (!args['no-build']) {
    try {
        execFileSync(process.execPath, ['build.mjs', '--release'], { cwd: here, stdio: ['ignore', 'ignore', 'pipe'] });
    } catch (error) {
        const output = String(error.stderr ?? error.message);
        if (/another platform|could not be found|Cannot find (module|package)/.test(output)) {
            fail('Build failed: benchmark/node_modules is missing or was installed on another OS '
                + '(for example WSL or Docker).\nDelete benchmark/node_modules, then run "npm ci" in this shell.');
        }
        fail(output);
    }
}

// Cross-origin isolation gives performance.now() microsecond resolution.
const server = createServer((request, response) => {
    const script = request.url.startsWith('/app.bundle.js');
    try {
        const body = readFileSync(join(here, 'dist', script ? 'app.bundle.js' : 'index.html'));
        response.writeHead(200, {
            'content-type': script ? 'text/javascript' : 'text/html; charset=utf-8',
            'cross-origin-opener-policy': 'same-origin',
            'cross-origin-embedder-policy': 'require-corp'
        });
        response.end(body);
    } catch {
        response.writeHead(404).end();
    }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const sleep = ms => new Promise(done => setTimeout(done, ms));

/** Runs one arm in a new browser and returns what the page measured. */
async function runArm(arm) {
    const profile = mkdtempSync(join(tmpdir(), 'jetz-bench-'));
    const chrome = spawn(binary, [
        '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
        '--no-first-run', '--no-default-browser-check', '--disable-extensions',
        '--enable-precise-memory-info', '--js-flags=--expose-gc',
        ...(args['no-sandbox'] ? ['--no-sandbox'] : []),
        'about:blank'
    ], { stdio: 'ignore' });
    let socket;
    try {
        let target;
        for (let attempt = 0; attempt < 100 && !target; attempt++) {
            await sleep(200);
            try {
                const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
                const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
                target = targets.find(item => item.type === 'page');
            } catch { /* not listening yet */ }
        }
        if (!target) throw new Error('browser did not start (as root, add --no-sandbox)');

        socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((done, reject) => { socket.onopen = done; socket.onerror = reject; });
        let nextId = 0;
        const pending = new Map();
        socket.onmessage = event => {
            const message = JSON.parse(event.data);
            const wait = pending.get(message.id);
            if (!wait) return;
            pending.delete(message.id);
            message.error ? wait.reject(new Error(message.error.message)) : wait.done(message.result);
        };
        const send = (method, params = {}) => new Promise((done, reject) => {
            pending.set(++nextId, { done, reject });
            socket.send(JSON.stringify({ id: nextId, method, params }));
        });
        const evaluate = async expression =>
            (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;

        const { product } = await send('Browser.getVersion');
        await send('Emulation.setCPUThrottlingRate', { rate: throttle });
        await send('Page.navigate', { url: `${origin}/index.html?autorun=1&samples=${samples}&warmup=${warmup}&arms=${arm}&ops=${ops.join(',')}` });

        const deadline = Date.now() + 10 * 60_000 * throttle;
        while (Date.now() < deadline) {
            await sleep(500);
            const raw = await evaluate('window.__JETZ_BENCH__ && JSON.stringify(window.__JETZ_BENCH__)');
            if (raw) return { browser: product, ops: JSON.parse(raw).ops };
            const status = await evaluate('document.querySelector(".status")?.textContent');
            if (status?.startsWith('Failed:')) throw new Error(status);
        }
        throw new Error('timed out');
    } finally {
        socket?.close();
        const exited = new Promise(done => chrome.once('exit', done));
        if (chrome.kill()) {
            // cleared afterwards, so a finished run does not wait out the timer
            let timer;
            await Promise.race([exited, new Promise(done => { timer = setTimeout(done, 5000); })]);
            clearTimeout(timer);
        }
        try {
            rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        } catch { /* Windows may still hold a lock: leave it in the temp dir */ }
    }
}

function quantile(values, q) {
    const sorted = values.slice().sort((a, b) => a - b);
    const at = (sorted.length - 1) * q;
    const low = Math.floor(at);
    return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low);
}

const git = () => {
    try {
        const run = (...a) => execFileSync('git', a, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        return run('rev-parse', '--short', 'HEAD') + (run('status', '--porcelain') ? '+changes' : '');
    } catch { return 'unknown'; }
};

const report = {
    env: {
        jetz: JSON.parse(readFileSync(join(here, '..', 'packages', 'jetz', 'package.json'), 'utf8')).version,
        commit: git(),
        node: process.version,
        os: `${platform()} ${release()}`,
        cpu: `${cpus()[0]?.model.trim()} x${cpus().length}`,
        throttle
    },
    ranAt: new Date().toISOString(),
    options: { samples, rounds, warmup },
    ops: {}
};

try {
    for (let round = 1; round <= rounds; round++) {
        const order = arms.map(arm => [Math.random(), arm]).sort((a, b) => a[0] - b[0]).map(pair => pair[1]);
        for (const arm of order) {
            process.stderr.write(`round ${round}/${rounds} · ${arm}\n`);
            const run = await runArm(arm);
            report.env.browser = run.browser;
            for (const id of ops) {
                const result = run.ops[id][arm];
                const op = report.ops[id] ??= { label: run.ops[id].label, arms: {} };
                const pooled = op.arms[arm] ??= { runs: [], passed: true };
                pooled.runs.push(...result.runs);
                pooled.passed &&= result.passed;
                pooled.heapMb = result.heapMb;
            }
        }
    }
} finally {
    server.close();
}

for (const op of Object.values(report.ops)) {
    for (const stat of Object.values(op.arms)) {
        stat.median = +quantile(stat.runs, 0.5).toFixed(3);
        stat.q1 = +quantile(stat.runs, 0.25).toFixed(3);
        stat.q3 = +quantile(stat.runs, 0.75).toFixed(3);
    }
}

const ms = value => value.toFixed(value < 10 ? 2 : 1);
const table = rows => {
    const widths = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
    for (const row of rows) console.log(row.map((cell, i) => cell.padEnd(widths[i])).join('  '));
};

console.log(`\n${Object.entries(report.env).map(([k, v]) => `${k}: ${v}`).join('\n')}`);
console.log('\nmedian ms [middle 50% of samples], lower is better\n');
table([['operation', ...arms], ...ops.map(id => [id, ...arms.map(arm => {
    const s = report.ops[id].arms[arm];
    return `${ms(s.median)} [${ms(s.q1)}–${ms(s.q3)}]${s.passed ? '' : ' FAIL'}`;
})])]);

if (baseline) {
    const differs = ['cpu', 'os', 'browser', 'throttle'].filter(key => baseline.env?.[key] !== report.env[key]);
    if (baseline.options?.warmup !== warmup) differs.push('warmup');
    if (differs.length) console.log(`\nWARNING: different ${differs.join(', ')} — the comparison is not like for like.`);
    console.log(`\ncompared with jetz ${baseline.env?.jetz} (${baseline.env?.commit})\n`);
    const rows = [['operation', 'arm', 'before', 'now', 'change', 'verdict']];
    for (const id of ops) {
        for (const arm of arms) {
            const before = baseline.ops?.[id]?.arms?.[arm];
            if (!before) continue;
            const now = report.ops[id].arms[arm];
            const change = (now.median / Math.max(before.median, 0.001) - 1) * 100;
            // a verdict needs both a visible change and no overlap of the middle halves
            const verdict = Math.abs(change) < 5 ? 'same'
                : now.q3 < before.q1 ? 'faster'
                : now.q1 > before.q3 ? 'SLOWER' : 'within noise';
            rows.push([id, arm, ms(before.median), ms(now.median), `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`, verdict]);
        }
    }
    if (rows.length > 1) table(rows);
    else console.log('Nothing in common with the baseline file.');
}

const out = resolve(args.out);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(`\nSaved ${out}`);
if (Object.values(report.ops).some(op => Object.values(op.arms).some(s => !s.passed))) process.exitCode = 1;
