// Writes a static HTML page for the home and docs routes into dist/, from the
// built dist/index.html, which is kept as dist/spa.html for every other route. Run after `build`:  pnpm build && pnpm prerender
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installDom, renderDocument, renderToString } from '../src/lib/server.js';

// The bundler gives stylesheets and images a meaning Node does not have. Match
// what rspack.config.js emits, so the static page points at the built files.
registerHooks({
	load(url, context, nextLoad) {
		const { pathname, search } = new URL(url);
		const file = path.posix.basename(pathname);
		const stub = source => ({ format: 'module', source, shortCircuit: true });
		if (pathname.endsWith('.css')) return stub('');
		if (/\.(png|svg|jpe?g|gif)$/.test(pathname)) return stub(`export default '/img/logo/${file}';`);
		if (search === '?url') return stub(`export default '/lib/${file}';`);
		return nextLoad(url, context);
	}
});

// the app's modules touch the document as they load
installDom();
const { App } = await import('../src/components/App.js');
const { routeWeb } = await import('../route/web.js');
const { Router, group } = await import('../src/lib/jetz-router.js');

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
// the home page overwrites index.html, so the blank one is kept: it is the
// fallback for the other routes, and the template when this runs again
let template = await readFile(path.join(dist, 'index.html'), 'utf8');
if (template.includes('<div id="app"></div>')) await writeFile(path.join(dist, 'spa.html'), template);
else template = await readFile(path.join(dist, 'spa.html'), 'utf8');
const docs = routeWeb.find(entry => entry.kind === 'group' && entry.path === '/docs');
const home = routeWeb.find(entry => entry.path === '/');
const urls = ['/', ...docs.routes.map(entry => entry.path === '/' ? '/docs' : `/docs${entry.path}`)];

let failed = 0;
for (const url of urls) {
	try {
		const result = renderToString(App, {
			url,
			hydratable: true,
			router: () => new Router(home, group('/docs', { routes: docs.routes })),
			onError(error) { throw error; }
		});
		if (result.status !== 200) throw new Error(`status ${result.status}`);
		const directory = path.join(dist, url);
		await mkdir(directory, { recursive: true });
		await writeFile(path.join(directory, 'index.html'), renderDocument(template, result));
		console.log(`prerender: ${url} (${result.html.length} characters)`);
	} catch (error) {
		failed++;
		console.error(`prerender: ${url} failed`, error);
	}
}
// search engines find the pages through these; both sit next to index.html
const origin = 'https://jetz.vercel.app';
const entries = urls.map(url => `  <url><loc>${origin}${url === '/' ? '' : url}</loc></url>`);
await writeFile(path.join(dist, 'sitemap.xml'),
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`);
await writeFile(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
console.log(`prerender: ${urls.length - failed} of ${urls.length} pages written`);
process.exit(failed ? 1 : 0);
