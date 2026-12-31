// Every JavaScript sample in the README must parse, and may only import names
// the package really exports.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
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

const modules = {
	'@daevsoft/jetz': core, '@daevsoft/jetz/ui': ui, '@daevsoft/jetz/router': router,
	'@daevsoft/jetz/session': session, '@daevsoft/jetz/middleware': middleware,
	'@daevsoft/jetz/server': server, '@daevsoft/jetz/devtools': devtools, '@daevsoft/jetz/test': jtest, '@daevsoft/jetz/ssr': ssr, '@daevsoft/jetz/ssr/server': ssrServer
};

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const readme = read('../README.md');

const samples = [...readme.matchAll(/^```(?:javascript|js)\n([\s\S]*?)^```/gm)].map(match => ({
	line: readme.slice(0, match.index).split('\n').length,
	source: match[1]
}));

// parsed as a function body, so the module syntax is taken out first
const AsyncFunction = (async () => {}).constructor;
const parse = source => new AsyncFunction(source
	.replace(/^\s*import\b[^'"]*?from\s*["'][^"'\n]+["'];?/gm, '')
	.replace(/^\s*import\s*["'][^"'\n]+["'];?/gm, '')
	.replace(/^export default /gm, 'return ')
	.replace(/^export\s+/gm, '')
	.replace(/\bawait import\(/g, 'await load('));

describe('README samples', () => {
	it('is the same file in the package', () => {
		expect(read('../packages/jetz/README.md')).toBe(readme);
	});

	it.each(samples)('line $line parses and imports only what exists', ({ source }) => {
		const problems = [];
		for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
			if (match[2].startsWith('.') || match[2].startsWith('node:') || match[2].startsWith('@rspack')) continue;
			const from = modules[match[2]];
			if (!from) { problems.push(`unknown module ${match[2]}`); continue; }
			for (const name of match[1].split(',').map(part => part.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
				if (!(name in from)) problems.push(`${name} is not exported by ${match[2]}`);
			}
		}
		// a block may show several files: parse them one by one
		for (const file of source.split(/(?=^\/\/ [\w./-]+\.js\b)/m)) {
			try { parse(file); }
			catch (error) { problems.push(error.message); }
		}
		expect(problems).toEqual([]);
	});

	it('links only to headings that exist, once each in the contents', () => {
		const slug = text => text.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');
		const prose = readme.replace(/^```[\s\S]*?^```/gm, '');
		const headings = new Set([...prose.matchAll(/^#{1,6} (.+)$/gm)].map(m => slug(m[1])));
		const broken = [...prose.matchAll(/(?:\]\(|href=")#([^)"]+)/g)].map(m => m[1]).filter(id => !headings.has(id));
		expect(broken).toEqual([]);
		const contents = prose.split('## Table of Contents')[1].split('\n## ')[0];
		const listed = [...contents.matchAll(/\]\(#([^)]+)\)/g)].map(m => m[1]);
		expect(listed.filter((id, index) => listed.indexOf(id) !== index)).toEqual([]);
	});
});

// Parsing is not enough for the samples a newcomer copies first: run them.
describe('README samples that run', () => {
	const find = start => {
		const found = samples.find(entry => entry.source.includes(start));
		if (!found) throw new Error('no README sample containing ' + start);
		return found.source;
	};
	const run = (start, tail = '') => {
		document.body.innerHTML = '<div id="app"></div>';
		const source = find(start);
		// only what the sample imports, so its own names cannot collide
		const imported = Object.fromEntries([...source.matchAll(/import\s*\{([^}]*)\}/g)]
			.flatMap(match => match[1].split(',').map(name => name.trim()))
			.map(name => [name, core[name] ?? ui[name]]));
		const scope = { Jetz: core.Jetz, ...imported };
		const result = new Function(...Object.keys(scope), source.replace(/^import[^\n]*\n/gm, '').replace(/^export\s+/gm, '') + tail)(...Object.values(scope));
		return { app: document.getElementById('app'), result };
	};
	const click = (app, label) => [...app.querySelectorAll('button')].find(b => b.textContent === label).click();

	it('calculator adds up', () => {
		const { app } = run('function CalculatorApp');
		for (const key of ['7', '+', '4', '1', '=']) click(app, key);
		expect(app.textContent).toContain('History:7+41 = 48');
	});

	it('listen() keeps its class current', () => {
		const { app } = run('listen(parent =>', '\nJetz.mount(Box, "#app");');
		for (let i = 0; i < 4; i++) click(app, '+1');
		expect(app.firstElementChild.classList.contains('is-high')).toBe(true);
	});

	it('the error boundary keeps the rest of the page', () => {
		const report = vi.spyOn(core.Jetz, 'reportError').mockImplementation(() => {});
		const { app } = run('const Profile = () =>');
		expect(app.textContent).toBe('HeaderThis part failed to load.');
		expect(report).toHaveBeenCalledOnce();
		report.mockRestore();
	});

	it('DOM utility calls work once mounted', () => {
		const log = vi.spyOn(console, 'log').mockImplementation(() => {});
		expect(() => run('box.toggleClass')).not.toThrow();
		log.mockRestore();
	});
});
