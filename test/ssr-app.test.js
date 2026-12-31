// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { installDom } from '../src/lib/server.js';
import { createHandler } from '../src/lib/jetz-ssr-server.js';
import { DATA_ID, defineApp } from '../src/lib/jetz-ssr.js';
import { Jetz } from '../src/lib/jetz.js';
import { h1, title } from '../src/lib/jetz-ui.js';
import { route } from '../src/lib/jetz-router.js';
import { Middleware } from '../src/lib/middleware.js';

const lib = name => pathToFileURL(path.resolve(`src/lib/${name}`)).href;
let folder;
let handle;
const errors = [];

beforeAll(async () => {
	folder = await mkdtemp(path.join(os.tmpdir(), 'jetz-ssr-'));
	await mkdir(path.join(folder, 'public'));
	await writeFile(path.join(folder, 'public', 'site.css'), 'body{}');
	await writeFile(path.join(folder, 'secret.js'), 'export const key = 1;');
	await writeFile(path.join(folder, 'page.js'), `
		import { h1 } from '${lib('jetz-ui.js')}';
		export const Product = ({ id, data }) => h1('Product ', id, ': ', data.name);`);
	await writeFile(path.join(folder, 'app.js'), `
		import { defineApp } from '${lib('jetz-ssr.js')}';
		import { route } from '${lib('jetz-router.js')}';
		import { h1, title } from '${lib('jetz-ui.js')}';
		import { Product } from './page.js';
		export default defineApp({ ssr: true, title: 'Shop <1>', icon: '/i.png', lang: 'id',
			meta: { description: 'A "shop"', 'og:title': 'Shop' }, routes: [
			route('/', () => h1('Home')),
			route('product/:id', {
				component: Product,
				load: ({ params }) => ({ name: '</script>' + params.id }),
				head: ({ data }) => title(data.name)
			}),
			route('plain', { component: () => h1('Plain'), ssr: false }),
			route('broken', { component: () => h1('x'), load: () => { throw new Error('boom'); } })
		] });`);
	handle = await createHandler({ entry: path.join(folder, 'app.js'), onError: error => errors.push(error) });
});
afterAll(() => rm(folder, { recursive: true, force: true }));

async function get(url, method = 'GET') {
	const response = {
		headersSent: false,
		writeHead(status, headers) { this.status = status; this.headers = headers; },
		end(body) { this.body = body == null ? '' : String(body); }
	};
	await handle({ url, method }, response);
	return response;
}

describe('ssr server', () => {
	it('builds the page from title, icon, meta and lang, escaped', async () => {
		const { body } = await get('/');
		expect(body).toContain('<html lang="id">');
		expect(body).toContain('<title>Shop &lt;1&gt;</title>');
		expect(body).toContain('<link rel="icon" href="/i.png">');
		expect(body).toContain('<meta name="description" content="A &quot;shop&quot;">');
		expect(body).toContain('<meta property="og:title" content="Shop">');
		// a route's own head wins over the app's
		expect((await get('/product/7')).body).not.toContain('<title>Shop');
	});

	it('renders a page with its loaded data, head and payload', async () => {
		const { status, body } = await get('/product/7');
		expect(status).toBe(200);
		expect(body).toMatch(/<h1>Product [^]*7[^]*&lt;\/script&gt;/);
		expect(body).toContain('<title data-jetz-head="">');
		expect(body).toContain(`id="${DATA_ID}">{"url":"/product/7","data":{"name":"\\u003c/script>7"}}</script>`);
		expect(body).toContain('type="importmap"');
	});

	it('sends an empty shell for a route with ssr: false', async () => {
		const { body } = await get('/plain');
		expect(body).toContain('<div id="app"></div>');
		expect(body).not.toContain(DATA_ID);
	});

	it('answers 404 and 500', async () => {
		expect((await get('/nope')).status).toBe(404);
		expect((await get('/broken')).status).toBe(500);
		expect(errors.at(-1).message).toBe('boom');
		expect((await get('/', 'POST')).status).toBe(405);
	});

	it('serves only what the app imports, Jetz and public files', async () => {
		expect((await get('/_jetz/app/page.js')).body).toContain('Product');
		expect((await get('/_jetz/lib/jetz.js')).status).toBe(200);
		expect((await get('/site.css')).body).toBe('body{}');
		for (const url of ['/_jetz/app/secret.js', '/secret.js', '/_jetz/lib/server.js',
			'/..%2fsecret.js', '/_jetz/app/..%2fsecret.js', '//secret.js']) {
			expect((await get(url)).body, url).not.toContain('key = 1');
		}
	});
});

describe('defineApp in the browser', () => {
	const open = (url, html = '') => {
		installDom();
		window.history.replaceState(null, '', url);
		document.head.innerHTML = '';
		document.body.innerHTML = html;
	};
	const stop = router => {
		router.destroy();
		Jetz.unmount('#app');
		document.body.innerHTML = '';
	};
	const make = load => defineApp({
		ssr: true,
		routes: [
			route('/', () => h1('Home')),
			route('item/:id', { component: ({ data }) => h1(data), load, head: ({ data }) => title(data) })
		]
	});

	it('hydrates server data without calling load again', () => {
		const load = vi.fn();
		open('/item/1', `<div id="app"><div><h1>one</h1></div></div>`
			+ `<script type="application/json" id="${DATA_ID}">{"url":"/item/1","data":"one"}</script>`);
		const node = document.querySelector('h1');
		const app = make(load);
		const router = app.start();
		expect(document.querySelector('h1')).toBe(node);
		expect(load).not.toHaveBeenCalled();
		expect(document.title).toBe('one');
		stop(router);
	});

	it('returns to the app title on a route that sets none', async () => {
		open('/item/1', '<div id="app"></div>');
		const router = defineApp({
			title: 'Shop',
			routes: [route('/', () => h1('Home')), route('item/:id', { component: () => h1('x'), head: () => title('Item') })]
		}).start();
		expect(document.title).toBe('Item');
		router.to('/');
		await vi.waitFor(() => expect(document.title).toBe('Shop'));
		stop(router);
	});

	it('loads on navigation and ignores an answer that arrives late', async () => {
		const answers = {};
		const load = ({ params }) => new Promise(resolve => { answers[params.id] = resolve; });
		open('/', '<div id="app"></div>');
		const router = make(load).start();
		router.to('item/1');
		await vi.waitFor(() => expect(answers[1]).toBeDefined());
		router.to('item/2');
		await vi.waitFor(() => expect(answers[2]).toBeDefined());
		answers[2]('two');
		await vi.waitFor(() => expect(document.querySelector('h1').textContent).toBe('two'));
		answers[1]('one');
		await new Promise(resolve => setTimeout(resolve));
		expect(document.querySelector('h1').textContent).toBe('two');
		stop(router);
	});
});
