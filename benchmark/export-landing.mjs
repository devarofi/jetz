#!/usr/bin/env node
/**
 * Writes the figures the landing page shows, from a `cli.mjs` result plus the
 * size of each arm's bundle, so no number on the page is typed by hand.
 *
 *   npm run bench:cli -- --out=results/latest.json
 *   node export-landing.mjs
 */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const at = path => fileURLToPath(new URL(path, import.meta.url));
const report = JSON.parse(readFileSync(at('results/latest.json'), 'utf8'));
// heap needs no repeated sampling: a short run of its own is enough
//   node cli.mjs --ops=create10k --rounds=1 --samples=1 --out=results/memory.json
const memory = JSON.parse(readFileSync(at('results/memory.json'), 'utf8'));
const ARMS = ['vanilla', 'jetz', 'react', 'vue'];

async function gzipKb(arm) {
    const { outputFiles } = await build({
        entryPoints: [at(`src/arms/${arm}.js`)],
        bundle: true, minify: true, write: false, format: 'esm', logLevel: 'silent',
        define: { 'process.env.NODE_ENV': '"production"' }
    });
    return +(gzipSync(outputFiles[0].contents).length / 1024).toFixed(1);
}

const ops = Object.entries(report.ops).map(([id, op]) => ({
    id,
    label: op.label,
    ms: Object.fromEntries(ARMS.map(arm => {
        const stat = op.arms[arm];
        if (!stat?.passed) throw new Error(`${arm} did not pass ${id}`);
        return [arm, +stat.median.toFixed(2)];
    }))
}));
const gzip = {};
for (const arm of ARMS) gzip[arm] = await gzipKb(arm);
const heapMb = Object.fromEntries(ARMS.map(arm => [arm, +memory.ops.create10k.arms[arm].heapMb.toFixed(1)]));

const { env, options, ranAt } = report;
const data = {
    env: {
        date: ranAt.slice(0, 10), jetz: env.jetz, commit: env.commit, cpu: env.cpu, os: env.os,
        browser: env.browser, samples: options.samples * options.rounds
    },
    ops, gzipKb: gzip, heapMb
};
const out = at('../src/components/home/benchmark-data.js');
writeFileSync(out, '// Written by benchmark/export-landing.mjs. Do not edit: run the benchmark again.\n'
    + `export const BENCHMARK = ${JSON.stringify(data, null, 4)};\n`);
console.log(`wrote ${out}`);
