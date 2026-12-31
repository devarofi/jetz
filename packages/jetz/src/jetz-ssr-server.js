/**
 * Serves an app from `defineApp()`. Without a bundler: the browser gets the
 * app's own ES modules and an import map for Jetz.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installDom, renderDocument, renderToString, serialize } from './server.js';
import { DATA_ID } from './jetz-ssr.js';

const LIB = path.dirname(fileURLToPath(import.meta.url));
const LIB_URL = '/_jetz/lib/';
const APP_URL = '/_jetz/app/';

/** The modules a browser may import, by the name an app imports them with. */
const MODULES = {
	'': 'index.js',
	'/jetz': 'jetz.js',
	'/ui': 'jetz-ui.js',
	'/router': 'jetz-router.js',
	'/session': 'jetz-session.js',
	'/middleware': 'middleware.js',
	'/ssr': 'jetz-ssr.js',
	'/devtools': 'jetz-devtools.js'
};
const LIB_FILES = new Set([...Object.values(MODULES), 'jetz.js']);

const TYPES = {
	'.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
	'.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
	'.woff2': 'font/woff2', '.txt': 'text/plain'
};

const IMPORTS = /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"\n]+)\1/g;

/**
 * Every file the entry imports, directly or not. Only these are sent to a
 * browser, so server code next to the app stays private.
 */
function moduleGraph(entry) {
	const files = new Set();
	const queue = [entry];
	while (queue.length) {
		const file = queue.pop();
		if (files.has(file)) continue;
		files.add(file);
		const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
		for (const [, , specifier] of source.matchAll(IMPORTS)) {
			if (!specifier.startsWith('.')) continue;
			const next = path.resolve(path.dirname(file), specifier);
			if (existsSync(next) && statSync(next).isFile()) queue.push(next);
		}
	}
	return files;
}

function commonDirectory(files) {
	let root = path.dirname(files[0]);
	while (files.some(file => path.relative(root, file).startsWith('..'))) root = path.dirname(root);
	return root;
}

const toUrl = (root, file) => APP_URL + path.relative(root, file).split(path.sep).map(encodeURIComponent).join('/');

const escapeHtml = value => String(value)
	.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The page around an app, built from its `title`, `icon`, `meta` and `lang`. */
function defaultTemplate(entryUrl, { target, title, icon, meta = {}, lang = 'en' }) {
	const imports = {};
	for (const [name, file] of Object.entries(MODULES)) imports[`@daevsoft/jetz${name}`] = LIB_URL + file;
	const tags = Object.entries(meta).map(([name, content]) =>
		`<meta ${name.startsWith('og:') ? 'property' : 'name'}="${escapeHtml(name)}" content="${escapeHtml(content)}">`);
	return `<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8">`
		+ '<meta name="viewport" content="width=device-width, initial-scale=1">'
		+ (title == null ? '' : `<title>${escapeHtml(title)}</title>`)
		+ (icon == null ? '' : `<link rel="icon" href="${escapeHtml(icon)}">`)
		+ tags.join('')
		+ `<script type="importmap">${JSON.stringify({ imports })}</script>`
		+ `</head><body><div id="${target}"></div>`
		+ `<script type="module" src="${entryUrl}"></script></body></html>`;
}

function parseCookies(header = '') {
	const cookies = Object.create(null);
	for (const part of header.split(';')) {
		const at = part.indexOf('=');
		if (at < 1) continue;
		const name = part.slice(0, at).trim();
		const value = part.slice(at + 1).trim().replace(/^"(.*)"$/, '$1');
		if (name in cookies) continue;
		try {
			cookies[name] = decodeURIComponent(value);
		} catch {
			cookies[name] = value;
		}
	}
	return cookies;
}

/**
 * The address this server answers on. Never taken from the Host header, which a
 * visitor can set to have their request, cookie included, sent elsewhere.
 */
function ownOrigin(socket) {
	if (!socket?.localPort) return null;
	const address = socket.localAddress.replace(/^::ffff:/, '');
	const host = address.includes(':') ? `[${address}]` : address;
	return `${socket.encrypted ? 'https' : 'http'}://${host}:${socket.localPort}`;
}

/**
 * fetch() for load(): relative addresses reach this app, and the visitor's
 * cookie goes there and nowhere else.
 */
function serverFetch(origin, cookie) {
	return (input, init) => {
		const request = input instanceof Request
			? new Request(input, init)
			: new Request(new URL(input, origin ?? undefined), init);
		if (cookie && new URL(request.url).origin === origin && !request.headers.has('cookie')) {
			request.headers.set('cookie', cookie);
		}
		return fetch(request);
	};
}

async function pageFor(app, url, template, { request, fetch: fetchWithCookie }) {
	const router = app.createRouter();
	const found = router.match(url, { request });
	if (found.redirect != null) return { status: 302, location: found.redirect };

	const ssr = found.route?.ssr ?? app.ssr;
	if (!ssr) return { status: found.status, body: template };

	const payload = { url };
	if (found.status === 200 && typeof found.route.load === 'function') {
		payload.data = await found.route.load({
			params: found.params ?? {}, url, request, fetch: fetchWithCookie
		});
		router.preload(url, payload.data);
	}
	const result = renderToString(app.shell, { url, router: () => router, hydratable: true });
	const script = `<script type="application/json" id="${DATA_ID}">${serialize(payload)}</script>`;
	const document = renderDocument(template, result, { target: app.target });
	const end = document.lastIndexOf('</body>');
	return { status: result.status, body: document.slice(0, end) + script + document.slice(end) };
}

/**
 * A `node:http` request handler for an app.
 *
 * @param {object} options
 * @param {string} options.entry path of the file whose default export is the app
 * @param {string} [options.publicDir] static files, `public` beside the entry by default
 * @param {string} [options.origin] where load() sends relative requests and the
 *   visitor's cookie; this server's own address by default
 * @param {string} [options.template] your own HTML document, with the app's target element
 * @param {(error: unknown) => void} [options.onError]
 */
export async function createHandler({ entry, publicDir, template, origin, onError = console.error }) {
	const fixedOrigin = origin ? new URL(origin).origin : null;
	const file = path.resolve(entry);
	installDom();
	const app = (await import(pathToFileURL(file))).default;
	if (typeof app?.createRouter !== 'function') {
		throw new Error(`Jetz: ${entry} must export default defineApp({ ... }).`);
	}
	const files = moduleGraph(file);
	const root = commonDirectory([...files]);
	const served = new Map([...files].map(source => [toUrl(root, source), source]));
	for (const name of LIB_FILES) served.set(LIB_URL + name, path.join(LIB, name));
	const assets = path.resolve(publicDir ?? path.join(path.dirname(file), 'public'));
	const page = template ?? defaultTemplate(toUrl(root, file), app);

	const send = (response, status, type, body, headers) => {
		response.writeHead(status, {
			'content-type': `${type}; charset=utf-8`, 'x-content-type-options': 'nosniff', ...headers
		});
		response.end(body);
	};

	return async function handle(request, response) {
		try {
			if (request.method !== 'GET' && request.method !== 'HEAD') {
				return send(response, 405, 'text/plain', 'Method not allowed');
			}
			// a leading `//` would read as a host name
			const address = request.url.replace(/^\/+/, '/');
			const pathname = decodeURIComponent(new URL(address, 'http://localhost').pathname);
			let source = served.get(new URL(address, 'http://localhost').pathname);
			if (source == null) {
				const asset = path.join(assets, pathname);
				if (asset.startsWith(assets + path.sep) && existsSync(asset) && statSync(asset).isFile()) source = asset;
			}
			if (source != null) {
				const type = TYPES[path.extname(source).toLowerCase()] ?? 'application/octet-stream';
				return send(response, 200, type, await readFile(source));
			}
			// a missing file is not a page
			if (pathname.startsWith('/_jetz/') || path.extname(pathname) in TYPES) {
				return send(response, 404, 'text/plain', 'Not found');
			}
			const headers = request.headers ?? {};
			const result = await pageFor(app, address, page, {
				request: { headers, cookies: parseCookies(headers.cookie) },
				fetch: serverFetch(fixedOrigin ?? ownOrigin(request.socket), headers.cookie)
			});
			if (result.location != null) {
				response.writeHead(result.status, { location: result.location });
				return response.end();
			}
			// a page made for one visitor must not be cached for the next
			send(response, result.status, 'text/html', result.body,
				headers.cookie ? { 'cache-control': 'private, no-store' } : undefined);
		} catch (error) {
			onError(error);
			if (!response.headersSent) send(response, 500, 'text/plain', 'Something went wrong');
			else response.end();
		}
	};
}

/** Starts a server for an app and resolves once it listens. */
export async function serve({ port = 3000, host, ...options }) {
	const server = createServer(await createHandler(options));
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(port, host, resolve);
	});
	return server;
}
