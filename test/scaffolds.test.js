// @vitest-environment node
// The downloadable projects must work, and their zips must unpack.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { createHandler } from '../src/lib/jetz-ssr-server.js';

describe('scaffolds', () => {
	// inside the repository and without their package.json, the copies resolve
	// @daevsoft/jetz to this working tree, as an install would to a release
	const work = mkdtempSync('test/.scaffold-');
	for (const name of ['ssr-simple', 'ssr-manual']) {
		cpSync(`scaffolds/${name}`, `${work}/${name}`, {
			recursive: true, filter: file => !/node_modules|package\.json$/.test(file)
		});
	}
	afterAll(() => rmSync(work, { recursive: true, force: true }));

	it('serves the simple project', async () => {
		const handle = await createHandler({ entry: `${work}/ssr-simple/app.js` });
		const get = async url => {
			const response = { writeHead(status) { this.status = status; }, end(body) { this.body = String(body ?? ''); } };
			await handle({ url, method: 'GET' }, response);
			return response;
		};
		expect((await get('/')).body).toContain('<h1>Products</h1>');
		expect((await get('/product/2')).body).toContain('<h1>Mango</h1>');
		expect((await get('/_jetz/app/pages/pages.js')).status).toBe(200);
		expect((await get('/icon.svg')).status).toBe(200);
	});

	it('serves the manual project', async () => {
		const port = 39517;
		const server = spawn(process.execPath, [`${work}/ssr-manual/server.js`], { env: { ...process.env, PORT: port } });
		try {
			await new Promise((resolve, reject) => {
				server.stdout.once('data', resolve);
				server.once('exit', code => reject(new Error(`server exited with ${code}`)));
			});
			const body = await (await fetch(`http://localhost:${port}/`)).text();
			expect(body).toContain('<li>Apple</li>');
			expect(body).toContain('id="jetz-data"');
		} finally {
			server.kill();
		}
	});

	it('writes zips holding the project files', () => {
		execFileSync(process.execPath, ['scripts/scaffolds.mjs']);
		for (const name of ['ssr-simple', 'ssr-manual']) {
			const zip = readFileSync(`public/downloads/jetz-${name}.zip`);
			const files = {};
			for (let at = 0; zip.readUInt32LE(at) === 0x04034b50;) {
				const packed = zip.readUInt32LE(at + 18);
				const length = zip.readUInt16LE(at + 26);
				const start = at + 30 + length;
				files[zip.toString('utf8', at + 30, at + 30 + length)] = inflateRawSync(zip.subarray(start, start + packed)).toString();
				at = start + packed;
			}
			expect(files[`jetz-${name}/app.js`]).toBe(readFileSync(`scaffolds/${name}/app.js`, 'utf8'));
			expect(JSON.parse(files[`jetz-${name}/package.json`]).type).toBe('module');
		}
	});
});
