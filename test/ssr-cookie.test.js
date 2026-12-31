// @vitest-environment node
// Signed-in pages: load() and middleware see the visitor's cookie on the server,
// and the cookie never leaves for another host.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHandler } from '../src/lib/jetz-ssr-server.js';

const lib = name => pathToFileURL(path.resolve(`src/lib/${name}`)).href;
const seen = [];
let folder;
let app;
let other;
let address;

const listen = handler => new Promise(resolve => {
	const server = createServer(handler);
	server.listen(0, '127.0.0.1', () => resolve(server));
});
const urlOf = server => `http://127.0.0.1:${server.address().port}`;

beforeAll(async () => {
	other = await listen((request, response) => {
		seen.push({ host: 'other', cookie: request.headers.cookie });
		response.end('{}');
	});
	folder = await mkdtemp(path.join(os.tmpdir(), 'jetz-cookie-'));
	await writeFile(path.join(folder, 'app.js'), `
		import { defineApp } from '${lib('jetz-ssr.js')}';
		import { route } from '${lib('jetz-router.js')}';
		import { Middleware } from '${lib('middleware.js')}';
		import { h1 } from '${lib('jetz-ui.js')}';

		class Auth extends Middleware {
			next() {
				if (!this.request) return true;
				return this.request.cookies.sid ? true : this.redirect('/login');
			}
		}

		export default defineApp({ ssr: true, routes: [
			route('/login', () => h1('Sign in')),
			route('account', {
				middlewares: [Auth],
				component: ({ data }) => h1('Hello ', data.name),
				load: ({ fetch }) => fetch('/api/me').then(res => res.json())
			}),
			route('elsewhere', {
				component: () => h1('ok'),
				load: ({ fetch }) => fetch('${urlOf(other)}/x').then(res => res.json())
			}),
			route('bounce', {
				component: () => h1('ok'),
				load: ({ fetch }) => fetch('/api/bounce').then(res => res.json())
			})
		] });`);
	const pages = await createHandler({ entry: path.join(folder, 'app.js') });
	app = await listen((request, response) => {
		if (request.url === '/api/me') {
			seen.push({ host: 'own', cookie: request.headers.cookie });
			const name = request.headers.cookie?.includes('sid=ani') ? 'Ani' : 'nobody';
			return response.end(JSON.stringify({ name }));
		}
		if (request.url === '/api/bounce') {
			response.writeHead(302, { location: `${urlOf(other)}/bounced` });
			return response.end();
		}
		return pages(request, response);
	});
	address = urlOf(app);
});
afterAll(async () => {
	app.close();
	other.close();
	await rm(folder, { recursive: true, force: true });
});

const get = (url, headers) => fetch(address + url, { headers, redirect: 'manual' });

describe('server rendering with a session cookie', () => {
	it('renders the signed-in page and keeps it out of caches', async () => {
		const response = await get('/account', { cookie: 'sid=ani' });
		expect(await response.text()).toContain('Hello <!--|-->Ani');
		expect(response.headers.get('cache-control')).toBe('private, no-store');
		expect(seen.at(-1)).toEqual({ host: 'own', cookie: 'sid=ani' });
	});

	it('lets middleware redirect before anything is loaded', async () => {
		const before = seen.length;
		const response = await get('/account');
		expect(response.status).toBe(302);
		expect(response.headers.get('location')).toBe('/login');
		expect(seen.length).toBe(before);
	});

	it('ignores the Host header when choosing where the cookie goes', async () => {
		const { request } = await import('node:http');
		const body = await new Promise((resolve, reject) => {
			request(address + '/account', { headers: { cookie: 'sid=ani', host: new URL(urlOf(other)).host } }, response => {
				let text = '';
				response.on('data', chunk => text += chunk).on('end', () => resolve(text));
			}).on('error', reject).end();
		});
		expect(body).toContain('Hello <!--|-->Ani');
		expect(seen.at(-1).host).toBe('own');
	});

	it('does not send the cookie to another origin, directly or by redirect', async () => {
		for (const url of ['/elsewhere', '/bounce']) {
			await get(url, { cookie: 'sid=ani' });
			expect(seen.at(-1)).toEqual({ host: 'other', cookie: undefined });
		}
	});
});
