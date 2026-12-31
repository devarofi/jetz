// Every code sample the docs show must parse, and may only import names the
// package really exports.
import { describe, it, expect } from 'vitest';
import * as core from '../src/lib/jetz.js';
import * as ui from '../src/lib/jetz-ui.js';
import * as router from '../src/lib/jetz-router.js';
import * as session from '../src/lib/jetz-session.js';
import * as middleware from '../src/lib/middleware.js';
import * as server from '../src/lib/server.js';
import * as devtools from '../src/lib/jetz-devtools.js';
import * as jtest from '../src/lib/jetz-test.js';
import * as ssr from '../src/lib/jetz-ssr.js';
import * as ssrServer from '../src/lib/jetz-ssr-server.js';
import { routeWeb } from '../route/web.js';
import { Router, group } from '../src/lib/jetz-router.js';
import { App } from '../src/components/App.js';

// parsed as a function body, so the module syntax is taken out first
const AsyncFunction = (async () => {}).constructor;
const parse = source => new AsyncFunction(source
	.replace(/^\s*import\s[^'"]*?from\s*[^\n]+$/gm, '')
	.replace(/^export default /gm, 'return ')
	.replace(/^export\s+/gm, '')
	.replace(/\bimport\.meta\.url\b/g, '""')
	.replace(/\bawait import\(/g, 'await load('));

const modules = {
	'@daevsoft/jetz': core, '@daevsoft/jetz/ui': ui, '@daevsoft/jetz/router': router,
	'@daevsoft/jetz/session': session, '@daevsoft/jetz/middleware': middleware,
	'@daevsoft/jetz/server': server, '@daevsoft/jetz/devtools': devtools, '@daevsoft/jetz/test': jtest,
	'@daevsoft/jetz/ssr': ssr, '@daevsoft/jetz/ssr/server': ssrServer
};
const docs = routeWeb.find(entry => entry.kind === 'group' && entry.path === '/docs');
const urls = docs.routes.map(entry => entry.path === '/' ? '/docs' : `/docs${entry.path}`);

describe.each(urls)('code samples on %s', url => {
	it('parse and import only what exists', () => {
		const { html } = server.renderToString(App, {
			url, router: () => new Router(group('/docs', { routes: docs.routes }))
		});
		const page = document.createElement('div');
		page.innerHTML = html;
		const problems = [];
		for (const block of page.querySelectorAll('code.language-javascript')) {
			const source = block.textContent;
			// a sample may show several files: check the imports file by file
			for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
				const from = modules[match[2]];
				if (!from) continue;
				for (const name of match[1].split(',').map(part => part.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
					if (!(name in from)) problems.push(`${name} is not exported by ${match[2]}`);
				}
			}
			for (const file of source.split(/(?=^\/\/ [\w./-]+\.js\b)/m)) {
				try { parse(file); }
				catch (error) { problems.push(`${error.message}: ${file.slice(0, 60)}`); }
			}
		}
		expect(problems).toEqual([]);
	});
});
