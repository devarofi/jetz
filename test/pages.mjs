import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer';

// ---------------------------------------------------------------------------
// Page test for the *built* app (dist/).
//
// The suite in test/smoke/ renders components into a bare sandbox page, so it
// cannot catch conflicts with the app shell (public/css/style.css + index.html).
// This script loads the real pages and asserts the shell rules still apply to
// the legacy demo pages while the landing page keeps its own template styling.
// Run with: pnpm test:pages  (builds dist first)
// ---------------------------------------------------------------------------

const dist = path.join(process.cwd(), 'dist');
if (!existsSync(path.join(dist, 'index.html'))) {
	console.error('test:pages needs a build first: run "pnpm build"');
	process.exit(1);
}

const results = [];
const assert = (name, actual, expected) => {
	const pass = actual === expected;
	results.push(`${pass ? 'PASS' : 'FAIL'} :: ${name} | actual: ${JSON.stringify(actual)} | expected: ${JSON.stringify(expected)}`);
};
const assertTrue = (name, actual) => assert(name, !!actual, true);
const assertContains = (name, actual, expected) => {
	const pass = String(actual).includes(expected);
	results.push(`${pass ? 'PASS' : 'FAIL'} :: ${name} | actual: ${JSON.stringify(actual)} | expected to contain: ${JSON.stringify(expected)}`);
};
const section = name => results.push(`# ${name}`);

// Jetz drops lifecycle hooks (onMount/onDestroy/...) registered outside a render
// pass. That failure is silent - the component simply never wires itself up (a
// stuck editor, a missing canvas, a dead subscription) - so it is treated as a
// test failure instead of a console warning nobody reads.
const LIFECYCLE_WARNING = /called outside of a component render/;
const lifecycleWarnings = [];

const server = http.createServer(async (req, res) => {
	try {
		const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
		const rel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
		let file = path.join(dist, rel);
		// a prerendered route is a folder: serve its page, as a static host does
		if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
		// the router owns the paths: unknown extension-less paths serve index.html
		if (!existsSync(file) && !path.extname(rel)) {
			// the same fallback vercel.json uses once the pages are prerendered
			const blank = path.join(dist, 'spa.html');
			file = existsSync(blank) ? blank : path.join(dist, 'index.html');
		}
		if (!existsSync(file)) { res.statusCode = 404; res.end('not found'); return; }
		const ext = path.extname(file);
		res.setHeader('Content-Type', ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : ext === '.html' ? 'text/html' : 'application/octet-stream');
		// the preview runs in a sandboxed frame, whose opaque origin makes its fetch
		// of the library files in ./lib a cross-origin request
		res.setHeader('Access-Control-Allow-Origin', '*');
		res.end(await readFile(file));
	} catch (error) {
		res.statusCode = 500;
		res.end('error: ' + error.message);
	}
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

const browser = await puppeteer.launch({
	// 'new' headless: the legacy mode puppeteer 19 defaults to was removed
	// from current Chrome/Edge, so the default launch exits immediately
	headless: 'new',
	executablePath: [
		process.env.CHROME_PATH,
		'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
		'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
	].filter(Boolean).find(candidate => existsSync(candidate))
});
const pageErrors = [];
const page = await browser.newPage();
page.on('pageerror', error => pageErrors.push(`pageerror: ${error.message}`));
page.on('console', message => {
	if (LIFECYCLE_WARNING.test(message.text())) {
		lifecycleWarnings.push(message.text());
		return;
	}
	// the demo pages request /favicon.ico, which the static server does not serve
	if (message.type() === 'error' && !/favicon/.test(message.text())) pageErrors.push('console.error: ' + message.text());
});

await page.setViewport({ width: 1280, height: 900 });

const probe = () => page.evaluate(() => {
	const boxOf = selector => {
		const el = document.querySelector(selector);
		if (!el) return null;
		const rect = el.getBoundingClientRect();
		return { top: Math.round(rect.top), height: Math.round(rect.height) };
	};
	const styleOf = (selector, property) => {
		const el = document.querySelector(selector);
		return el ? getComputedStyle(el)[property] : 'MISSING';
	};
	return {
		appDisplay: styleOf('#app', 'display'),
		bodyFont: styleOf('body', 'fontFamily'),
		h1Font: styleOf('h1', 'fontFamily'),
		h1Text: document.querySelector('h1')?.textContent ?? 'NO H1',
		hero: boxOf('#landing-page > header'),
		productCards: document.querySelectorAll('#product-grid > div').length,
		landingFooterPosition: styleOf('#landing-page > footer', 'position'),
		demoFooterHidden: styleOf('#app > div > footer', 'display') === 'none',
		welcomePage: document.querySelector('#welcome-page') !== null,
		welcomeExamples: document.querySelectorAll('.welcome-example-link').length,
		// the theme is one class on <html>; everything else reads the tokens
		themeClass: document.documentElement.classList.contains('jetz-theme-dark'),
		themeAttr: document.documentElement.getAttribute('data-theme'),
		themeLabel: document.querySelector('.jetz-theme-toggle')?.getAttribute('aria-label') ?? 'NO TOGGLE',
		themeTitle: document.querySelector('.jetz-theme-toggle')?.getAttribute('title') ?? 'NO TOGGLE',
		themeGlyph: document.querySelector('.jetz-theme-toggle')?.textContent.trim() ?? 'NO TOGGLE',
		themeTag: document.querySelector('.jetz-theme-toggle')?.tagName ?? 'NO TOGGLE',
		// the storage key is built from the pathname, so look the entry up by its
		// `__key__theme` suffix instead of hardcoding the mangled path
		themeStored: (() => {
			const store = JSON.parse(localStorage.getItem('app-remember-state') || '{}');
			for (const collection of Object.values(store)) {
				for (const [key, value] of Object.entries(collection)) {
					if (key.endsWith('__key__theme')) return value;
				}
			}
			return null;
		})(),
		themeSurfaces: {
			page: styleOf('body', 'backgroundColor'),
			card: styleOf('.jetz-benefit-card', 'backgroundColor'),
			header: styleOf('.jetz-header', 'backgroundColor'),
			table: styleOf('.jetz-compare', 'backgroundColor'),
			heroWash: styleOf('.jetz-hero', 'backgroundImage'),
			ctaWash: styleOf('.jetz-cta', 'backgroundImage'),
		},
		themeInk: styleOf('body', 'color'),
		themeToggleBox: (() => {
			const el = document.querySelector('.jetz-theme-toggle');
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { w: Math.round(r.width), h: Math.round(r.height) };
		})(),
		todoPage: document.querySelector('#todo-page') !== null,
		todoTasks: document.querySelectorAll('.todo-task').length,
		// the stress test ships as its own document, so it only appears when that
		// page is the one being loaded
		stressTitle: document.title,
		stressTable: document.querySelector('#app table') !== null,
		stressDevtools: document.querySelector('[data-jetz-devtools]') !== null,
		stressRows: document.querySelectorAll('#grid-body tr').length,
		stressFirstRowId: document.querySelector('#grid-body tr td')?.textContent.trim() ?? '',
		stressUndefinedCells: [...document.querySelectorAll('#grid-body td')]
			.filter(cell => cell.textContent.trim() === 'undefined').length,
		stressSelection: (() => {
			const label = [...document.querySelectorAll('#app div')].find(el => el.textContent === 'Selection');
			return label?.parentElement?.querySelector('div:nth-child(2)')?.textContent.trim() ?? '';
		})(),
		// the tagged-template ticker: one reactive string per rendered row
		stressTicker: document.querySelector('#app table tbody tr .stress-ticker')?.textContent ?? '',
		stressTickerCells: document.querySelectorAll('#app table tbody tr .stress-ticker').length,
		stressStringCard: (() => {
			const label = [...document.querySelectorAll('#app div')].find(el => el.textContent === 'Reactive string');
			return label?.parentElement?.textContent ?? '';
		})(),
		// the defer() task cards on the stress page (label maps to parent card text)
		stressDeferCard: (() => {
			const label = [...document.querySelectorAll('#app div')].find(el => el.textContent === 'Last task');
			return label?.parentElement?.textContent ?? '';
		})(),
		// the click -> task gap defer() recorded for the last deferred task
		stressGapCard: (() => {
			const label = [...document.querySelectorAll('#app div')].find(el => el.textContent === 'Paint gap');
			return label?.parentElement?.textContent ?? '';
		})(),
	};
});

const open = async pathname => {
	await page.goto(`http://127.0.0.1:${port}${pathname}`, { waitUntil: 'load', timeout: 20000 });
	await new Promise(resolve => setTimeout(resolve, 600)); // let the router mount
	return probe();
};

// --- the landing page keeps the template styling ---------------------------
section('/landing: full-page template layout');
const landing = await open('/landing');
assertTrue('/landing renders the landing page', landing.h1Text !== 'NO H1');
assertTrue('/landing hero heading matches the template', landing.h1Text.includes('premium digital assets'));
assert('/landing shell is not the centered flex container', landing.appDisplay, 'block');
assertTrue('/landing hero starts at the top of the document', landing.hero != null && landing.hero.top === 0);
assertTrue('/landing hero is tall enough to be visible', landing.hero != null && landing.hero.height > 400);
assert('/landing uses the Inter font', landing.h1Font, 'Inter, sans-serif');
assert('/landing renders all 6 product cards', landing.productCards, 6);
assert('/landing footer flows with the page', landing.landingFooterPosition, 'static');
assertTrue('/landing hides the demo shell footer', landing.demoFooterHidden);

// --- the home page is a full-page welcome layout ---------------------------
section('/: framework welcome page');
const home = await open('/');
assert('/ home uses the full-page shell', home.appDisplay, 'block');
assert('/ home uses its welcome typography', home.bodyFont, '"Avenir Next", "Segoe UI", sans-serif');
assertTrue('/ home renders the welcome page', home.welcomePage);
assertTrue('/ home introduces Jetz', home.h1Text.includes('Build interfaces'));
assert('/ home shows the product tagline', await page.$eval('.jetz-tagline', el => el.textContent.trim()), 'Javascript, Compose.');
assert('/ home offers both interactive examples', home.welcomeExamples, 2);

// --- the "learn by doing" tabs swap their panel content --------------------
section('/: learn-by-doing code explorer');
const panelHeading = () => page.$eval('.jetz-code-content .jetz-code-heading strong', el => el.textContent);
assert('/ home code explorer opens on the State panel', await panelHeading(), 'Reactive state without ceremony');
// The first panel is rendered before Prism would ever see it, so its line
// numbers have to survive to first paint: an automatic document sweep rebuilds
// each `code[class*="language-"]` from its textContent and flattens them.
assert('/ home numbers the opening panel lines on first render', await page.$$eval('.jetz-code-pane .jetz-code-line', lines => lines.length), 15);
for (const [index, heading] of [
	[1, 'Components are just functions'],
	[2, 'Simple client-side routing'],
	[3, 'Events stay close to your UI'],
	[0, 'Reactive state without ceremony']
]) {
	await page.click(`.jetz-code-tabs .jetz-code-tab:nth-child(${index + 1})`);
	assert(`/ home tab ${index + 1} renders its own panel`, await panelHeading(), heading);
	assertTrue(`/ home tab ${index + 1} is syntax highlighted`, (await page.$$eval('.jetz-code .token', tokens => tokens.length)) > 0);
}
assert('/ home keeps a single code block in view', await page.$$eval('.jetz-code-content pre.jetz-code', blocks => blocks.length), 1);
assertTrue('/ home never renders a placeholder panel', !(await page.$eval('.jetz-code-content', el => el.textContent)).includes('[object Object]'));

// --- Prism paints the code explorer ---------------------------------------
section('/: learn-by-doing syntax highlighting');
assert('/ home tags the code block with the highlighted language', await page.$eval('.jetz-code-content pre.jetz-code code', el => el.className), 'language-javascript');
assertTrue('/ home turns keywords into Prism tokens', (await page.$$eval('.jetz-code .token.keyword', tokens => tokens.length)) > 0);
assertTrue('/ home turns strings into Prism tokens', (await page.$$eval('.jetz-code .token.string', tokens => tokens.length)) > 0);
assertTrue('/ home turns numbers into Prism tokens', (await page.$$eval('.jetz-code .token.number', tokens => tokens.length)) > 0);
assertTrue('/ home keeps the highlighted source unchanged', (await page.$eval('.jetz-code', el => el.textContent)).includes('import { stateOf } from "@daevsoft/jetz";'));
assert('/ home paints the explorer tokens with the Prism palette', await page.$eval('.jetz-code .token.keyword', el => getComputedStyle(el).color), 'rgb(101, 191, 240)');

// --- the split IDE window: chrome, gutter, copy button, live widget ---------
section('/: learn-by-doing split window');
assert('/ home labels the file in the editor window bar', await page.$eval('.jetz-code-window-bar .jetz-code-file', el => el.textContent), 'Counter.js');
assert('/ home offers the playground from the window bar', await page.$eval('.jetz-code-window-bar .jetz-code-open', el => el.textContent.trim()), 'Open Playground ↗');
assert('/ home paints the window traffic lights', await page.$$eval('.jetz-code-window-bar .jetz-window-dots span', dots => dots.length), 3);
assert('/ home splits code and preview side by side', await page.$eval('.jetz-code-split', el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2);
assertTrue('/ home numbers every source line with a CSS counter', (await page.$eval('.jetz-code-line', el => getComputedStyle(el).counterIncrement)).startsWith('jetz-line'));
assert('/ home offers a copy button for the snippet', await page.$eval('.jetz-code-pane .jetz-code-copy', el => el.textContent), 'Copy');
assert('/ home badges the pattern under the snippet', await page.$eval('.jetz-code-pane .jetz-code-badge', el => el.textContent), 'stateOf(0) — one signal, zero boilerplate');
assert('/ home labels the live pane', await page.$eval('.jetz-live-pane .jetz-live-tag', el => el.textContent.trim().replace(/\s+/g, ' ')), 'LIVE PREVIEW');

// the widget is wired to real state: one click updates the readout in place
const liveReadout = () => page.$eval('.jetz-live-pane .jetz-live-readout', el => el.textContent.trim());
assert('/ home live preview starts at zero', await liveReadout(), 'Clicked 0 times');
await page.click('.jetz-live-pane .jetz-live-btn');
assert('/ home live preview reacts to a click', await liveReadout(), 'Clicked 1 times');

// demo state lives at the top of Home(): switching tabs keeps what was clicked
await page.click('.jetz-code-tabs .jetz-code-tab:nth-child(5)'); // Lists
await page.click('.jetz-live-pane .jetz-live-btn'); // Add a task
assert('/ home list preview appends an item', await page.$$eval('.jetz-live-list li', items => items.length), 3);
await page.click('.jetz-code-tabs .jetz-code-tab:nth-child(1)'); // back to State
assert('/ home keeps the touched demo after a tab switch', await liveReadout(), 'Clicked 1 times');

// _if/_else built lazily by the tab switch must get their first trigger in the
// same pass - otherwise both branches stay in the DOM until the next click
await page.click('.jetz-code-tabs .jetz-code-tab:nth-child(6)'); // Conditional
assert('/ home conditional preview renders a single branch', await page.$$eval('.jetz-live-pane .jetz-live-readout', items => items.length), 1);
assert('/ home conditional preview starts offline', await liveReadout(), 'You are offline');
await page.click('.jetz-live-pane .jetz-live-btn'); // Toggle status
assert('/ home conditional preview flips on toggle', await liveReadout(), 'You are online');

// --- Prism paints the hero code window too ---------------------------------
section('/: hero code window syntax highlighting');
assert('/ home tags the hero code block with the highlighted language', await page.$eval('.jetz-hero-code-content code', el => el.className), 'language-javascript');
assertTrue('/ home turns hero keywords into Prism tokens', (await page.$$eval('.jetz-hero-code-content .token.keyword', tokens => tokens.length)) > 0);
assertTrue('/ home turns hero strings into Prism tokens', (await page.$$eval('.jetz-hero-code-content .token.string', tokens => tokens.length)) > 0);
assertTrue('/ home turns hero numbers into Prism tokens', (await page.$$eval('.jetz-hero-code-content .token.number', tokens => tokens.length)) > 0);
assert('/ home paints hero tokens with the same Prism palette', await page.$eval('.jetz-hero-code-content .token.keyword', el => getComputedStyle(el).color), 'rgb(101, 191, 240)');
assertTrue('/ home keeps the highlighted hero source unchanged', (await page.$eval('.jetz-hero-code-content', el => el.textContent)).includes('Jetz.mount(App, "#app");'));

// --- the header keeps the primary destinations easy to find ------------------
section('/: header navigation');
assert('/ home links to the documentation', await page.$eval('.jetz-nav a[href="/docs"]', el => el.textContent.trim()), 'Docs');
assert('/ home links to the playground', await page.$eval('.jetz-nav a[href="/playground"]', el => el.textContent.trim()), 'Playground');
assert('/ home logo uses the built image path', await page.$eval('.jetz-brand img', el => new URL(el.src).pathname), '/img/logo/small.png');
assert('/ home logo image loads', await page.$eval('.jetz-brand img', el => el.complete && el.naturalWidth > 0), true);
assert('/ home groups section links under Explore', await page.$eval('.jetz-nav-dropdown summary', el => el.textContent.trim().startsWith('Explore')), true);
assert('/ home keeps section links collapsed by default', await page.$eval('.jetz-nav-dropdown', el => el.open), false);
await page.click('.jetz-nav-dropdown-trigger');
assert('/ home includes all six section links in Explore', await page.$$eval('.jetz-nav-dropdown-menu a', links => links.map(link => link.textContent.trim()).join('|')), 'Core primitives|Examples|Compare|Benchmark|Chart|Get started');
await page.evaluate(() => {
	const sectionLink = document.querySelector('.jetz-nav-dropdown-menu a[href="#why"]');
	sectionLink.addEventListener('click', event => event.preventDefault(), { once: true });
	sectionLink.click();
});
assert('/ home closes Explore after selecting a section', await page.$eval('.jetz-nav-dropdown', el => el.open), false);
await page.setViewport({ width: 375, height: 812 });
assertTrue('/ home keeps Docs visible on mobile', await page.$eval('.jetz-nav a[href="/docs"]', el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0));
assertTrue('/ home keeps Playground visible on mobile', await page.$eval('.jetz-nav a[href="/playground"]', el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0));
assertTrue('/ home keeps GitHub visible on mobile', await page.$eval('.jetz-nav-github', el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0));
assertTrue('/ home keeps the theme toggle visible on mobile', await page.$eval('.jetz-theme-toggle', el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0));
assertTrue('/ home keeps the mobile navigation inside the viewport', await page.$eval('.jetz-header-inner', el => el.getBoundingClientRect().right <= document.documentElement.clientWidth));
// under 900px the split window stacks instead of squeezing both panes
assert('/ home stacks the split window on mobile', await page.$eval('.jetz-code-split', el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 1);
await page.setViewport({ width: 1280, height: 900 });
await page.goto(`http://127.0.0.1:${port}/docs`, { waitUntil: 'load' });
assert('/docs uses the built PNG favicon', await page.$eval('link[rel="icon"]:last-of-type', el => new URL(el.href).pathname), '/img/logo/small.png');
assert('/docs header logo loads', await page.$eval('.jetz-docs-topbar img', el => el.complete && el.naturalWidth > 0), true);
assert('/docs header has an explicit Home link', await page.$eval('.jetz-docs-home-link', el => el.getAttribute('href')), '/');
assert('/docs theme toggle starts in light mode', await page.$eval('.jetz-docs-theme-toggle', el => el.getAttribute('aria-label')), 'Switch to dark theme');
assert('/docs starts with its light surface', await page.$eval('#jetz-docs', el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
// the group parent must not keep the dark zinc hover utilities: they are not
// remapped by docs.css, so they would paint a near-black chip over the light
// sidebar. The themed rule in docs.css owns this state instead.
assertTrue('/docs parent menu drops the dark hover utilities', await page.$eval('.jetz-docs-nav-group > summary', el => !/hover:bg-zinc-9|hover:text-zinc-3/.test(el.className)));
await page.hover('.jetz-docs-nav-group > summary');
// the summary animates background-color/color over 200ms, so the computed
// style still reports the pre-hover values right after the mouse move.
await new Promise(resolve => setTimeout(resolve, 400));
const parentHover = await page.evaluate(() => {
	const el = document.querySelector('.jetz-docs-nav-group > summary');
	const { backgroundColor, color } = getComputedStyle(el);
	return { backgroundColor, color, hovering: el.matches(':hover') };
});
assertTrue('/docs parent menu enters the hover state', parentHover.hovering);
assert('/docs parent menu hovers with the light theme', parentHover.backgroundColor, 'rgb(241, 245, 249)');
assert('/docs parent menu text stays readable on hover', parentHover.color, 'rgb(23, 32, 51)');
await page.click('.jetz-docs-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 100));
assert('/docs theme toggle applies the shared dark theme', await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark')), true);
assert('/docs dark mode repaints its page surface', await page.$eval('#jetz-docs', el => getComputedStyle(el).backgroundColor), 'rgb(10, 22, 32)');
assert('/docs dark mode repaints the header', await page.$eval('.jetz-docs-topbar', el => getComputedStyle(el).backgroundColor), 'rgba(10, 22, 32, 0.94)');
assert('/docs dark mode repaints its sidebar', await page.$eval('.jetz-docs-sidebar', el => getComputedStyle(el).backgroundColor), 'rgb(10, 22, 32)');
assert('/docs dark mode repaints lesson headings', await page.$eval('#jetz-docs main h1', el => getComputedStyle(el).color), 'rgb(230, 240, 247)');
assert('/docs dark mode updates the action label', await page.$eval('.jetz-docs-theme-toggle', el => el.getAttribute('aria-label')), 'Switch to light theme');
assert('/docs favicon image loads', await page.evaluate(async () => {
	const response = await fetch('/img/logo/small.png');
	return response.ok;
}), true);

// --- the API reference renders themed collapsible examples -----------------
await page.goto(`http://127.0.0.1:${port}/docs/api-reference`, { waitUntil: 'load' });
await new Promise(resolve => setTimeout(resolve, 500));
// the earlier /docs flow leaves the toggle in dark mode, so reset to light.
if (await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark'))) {
	await page.click('.jetz-docs-theme-toggle');
	await new Promise(resolve => setTimeout(resolve, 200));
}
assert('/docs api-reference renders its heading', await page.$eval('#jetz-docs main h1', el => el.textContent), 'API reference');
assert('/docs api-reference renders six section cards', await page.$$eval('#jetz-docs .jetz-docs-ref-list', lists => lists.length), 6);
assert('/docs api-reference closes every example by default', await page.$$eval('#jetz-docs .jetz-docs-ref-item', items => items.filter(item => item.open).length), 0);
assert('/docs api-reference paints cards with the light surface', await page.evaluate(() => {
	const card = document.querySelector('#jetz-docs .jetz-docs-ref-item')?.closest('div.rounded-xl');
	return card ? getComputedStyle(card).backgroundColor : null;
}), 'rgb(248, 250, 252)');
await page.click('#jetz-docs .jetz-docs-ref-item > summary');
await new Promise(resolve => setTimeout(resolve, 300));
assert('/docs api-reference opens the example on click', await page.$eval('#jetz-docs .jetz-docs-ref-item', item => item.open), true);
assert('/docs api-reference reveals the highlighted example', await page.evaluate(() => {
	const first = document.querySelector('#jetz-docs .jetz-docs-ref-item');
	return first.querySelector('pre').offsetHeight > 0 && first.querySelectorAll('pre code [class*="hljs-"]').length > 0;
}), true);
await page.click('#jetz-docs .jetz-docs-ref-item > summary');
assert('/docs api-reference collapses the example on second click', await page.$eval('#jetz-docs .jetz-docs-ref-item', item => item.open), false);
await page.click('.jetz-docs-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 200));
assert('/docs api-reference repaints cards in dark mode', await page.evaluate(() => {
	const card = document.querySelector('#jetz-docs .jetz-docs-ref-item')?.closest('div.rounded-xl');
	return card ? getComputedStyle(card).backgroundColor : null;
}), 'rgb(16, 32, 44)');
// the flow below expects docs to exit in dark mode (Home carries it over),
// and the api-reference page is already dark here, so keep it that way.
assert('/docs api-reference keeps the dark theme for the next flow', await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark')), true);
await page.evaluate(() => localStorage.removeItem('app-remember-state'));
await page.$eval('.jetz-docs-sidebar', el => { el.scrollTop = 150; el.dispatchEvent(new Event('scroll')); });
await page.$eval('.jetz-docs-sidebar a[href="/docs/lifecycle"]', el => el.click());
await page.waitForFunction(() => location.pathname === '/docs/lifecycle');
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
assert('/docs sidebar keeps its scroll position across pages', await page.$eval('.jetz-docs-sidebar', el => el.scrollTop), 150);
await page.click('.jetz-docs-home-link');
await page.waitForFunction(() => location.pathname === '/');
assert('/docs Home link navigates back to home', new URL(page.url()).pathname, '/');
assert('/docs theme preference carries over to home', await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark')), true);
assert('/home theme toggle reflects the Docs theme choice', await page.$eval('.jetz-theme-toggle', el => el.getAttribute('aria-label')), 'Beralih ke tema terang');
await page.click('.jetz-theme-toggle');
// the flip restarts the 220ms color transition on .jetz-chart-name, and the
// chart colour asserts below must not catch it mid-flight (an un-settled read
// reports rgb(37,60,84) instead of the final rgb(36,59,83))
await new Promise(resolve => setTimeout(resolve, 300));
assert('/home can switch back to light after changing theme in Docs', await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark')), false);
await page.evaluate(() => localStorage.removeItem('app-remember-state'));

// --- the comparison section answers "why another framework?" -----------------
section('/: comparison section');
assert('/ home compares seven framework concerns', await page.$$eval('#special .jetz-compare-row:not(.jetz-compare-head)', rows => rows.length), 7);
assertTrue('/ home names Jetz and the alternatives', (await page.$eval('.jetz-compare-head', el => el.textContent)).includes('Jetz'));
assert('/ home shows both the fit and the trade-off cards', await page.$$eval('#special .jetz-fit-card', cards => cards.length), 2);
assertTrue('/ home keeps the comparison anchored on the page', await page.$eval('#special', el => el.classList.contains('jetz-section')));

// --- the benchmark section proves the memory & speed claims ------------------
section('/: benchmark section');
assertTrue('/ home renders the benchmark section', await page.$eval('#benchmark', el => el.classList.contains('jetz-section-soft')));
assert('/ home badges the section as a benchmark', (await page.$eval('#benchmark .jetz-eyebrow', el => el.textContent.trim())), 'BENCHMARK & PERFORMANCE');
assert('/ home headlines the 50,000 row scale', (await page.$eval('#benchmark h2', el => el.textContent.replace(/\s+/g, ' ').trim())), 'Scale 50,000 Data Without Memory Compromise');
assert('/ home shows four key metric cards', await page.$$eval('#benchmark .jetz-metric-card', cards => cards.length), 4);
assert('/ home reuses the page card shell for its metrics', await page.$$eval('#benchmark .jetz-metric-card', cards => cards.every(card => card.classList.contains('jetz-benefit-card'))), true);
assert('/ home lays the metric cards out two by two', await page.$eval('#benchmark .jetz-metric-grid', el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2);
assert('/ home reports the heap footprint', (await page.$$eval('#benchmark .jetz-metric-value', els => els.map(el => el.textContent).join('|'))), '87.7 MB|14.03 ms|5.2 ms|< 60 ms');
assert('/ home names every metric card', (await page.$$eval('#benchmark .jetz-metric-label', els => els.map(el => el.textContent).join('|'))), 'JS Heap Footprint|Average Page Change|Non-Blocking Paint Gap|P95 Frame Latency');
assert('/ home explains every metric card', (await page.$$eval('#benchmark .jetz-metric-note', els => els.map(el => el.textContent).join('|'))), 'Raw RAM usage for 50,000 live reactive rows in memory.|Instant 500-row DOM reconciliation under 1 frame (60 FPS).|Powered by native defer() scheduling for zero visual delay.|Uninterrupted Main Thread');
assert('/ home accents the metric numbers in the house blue', await page.$eval('.jetz-metric-value', el => getComputedStyle(el).color), 'rgb(36, 118, 173)');
assert('/ home backs the cards with a measured proof strip', await page.$$eval('.jetz-bench-proof-item', items => items.length), 4);
assert('/ home backs the cards with the supporting metrics', (await page.$eval('.jetz-bench-proof', el => el.textContent.replace(/\s+/g, ' ').trim())), '87.7 MBJS Heap After GC1.6 msSingle Row Update0%Memory Leak (Auto-cleanup on unmount)2,500+Tested Stable Page Cycles');
assertTrue('/ home cites the DevTools measurement behind the numbers', (await page.$eval('#benchmark .jetz-bench-source', el => el.textContent)).includes('87.7 MB (post-GC)'));
assert('/ home keeps both comparison tables in the mega section', await page.$$eval('#benchmark .jetz-compare', tables => tables.length), 2);
assert('/ home compares six benchmark concerns', await page.$eval('#benchmark .jetz-compare', table => table.querySelectorAll('.jetz-compare-row:not(.jetz-compare-head)').length), 6);
assert('/ home heads the benchmark table with both architectures', (await page.$eval('#benchmark .jetz-compare', table => [...table.querySelectorAll('.jetz-compare-head > span')].map(el => el.textContent).join('|'))), 'Feature / Metric|Jetz Framework|Virtual DOM (React-like)');
assertTrue('/ home keeps the Jetz column highlighted', await page.$eval('#benchmark .jetz-compare-jetz', el => el.classList.contains('jetz-compare-cell')));
assertTrue('/ home leaves the authoring comparison wording alone', (await page.$eval('#special .jetz-compare-head', el => el.textContent)).includes('JSX and template frameworks'));
assertTrue('/ home states the single row update win', (await page.$eval('#benchmark .jetz-compare', el => el.textContent)).includes('1.6 ms (Near Instant)'));
// the whole benchmark section is English-only: no Indonesian wording survives
assertTrue('/ home writes the benchmark section in English', !(await page.$eval('#benchmark', el => el.textContent))
	.match(/Skala|Kompromi|Penggunaan|reaktif aktif|Mendekati|Footprint Memori|Stabilitas Sweep|Siklus paginasi|Fitur \/ Metrik|Diukur|dibersihkan otomatis|Perlu dipantau|Coba Stress|Baca Dokumentasi|Arsitektur Reaktivitas/));
assert('/ home keeps the English thousands separator in the figure', (await page.$eval('#benchmark .jetz-bench-figure', el => el.textContent)), '50,000');
assert('/ home sends the primary CTA to the stress test', await page.$eval('#benchmark .jetz-btn-primary', el => el.getAttribute('href')), '/stress.html');
assert('/ home points the secondary CTA at the reconciler docs', await page.$eval('#benchmark .jetz-btn-secondary', el => el.getAttribute('href')), 'https://github.com/devarofi/jetz#7-keyed-list-reconciliation-loop');
assertTrue('/ home never renders a placeholder benchmark value', !(await page.$eval('#benchmark', el => el.textContent)).includes('[object Object]'));

// --- the performance chart answers "how fast, really?" ----------------------
section('/: performance chart section');
assert('/ home renders the chart section', await page.$eval('#chart', el => el.classList.contains('jetz-section')), true);
assert('/ home badges the chart as a speed spectrum', (await page.$eval('#chart .jetz-eyebrow', el => el.textContent.trim())), 'BENCHMARK & SPEED SPECTRUM');
assert('/ home offers four metric tabs', await page.$$eval('#chart .jetz-chart-tab', tabs => tabs.length), 4);
assert('/ home labels every metric tab', (await page.$$eval('#chart .jetz-chart-tab', tabs => tabs.map(tab => tab.textContent.trim()).join('|'))), 'Partial Update Speed (ms)|Memory Footprint (MB)|Page Change Speed (ms)|DOM Mount Speed (ms)');
assert('/ home marks one metric tab as selected by default', await page.$$eval('#chart .jetz-chart-tab', tabs => tabs.filter(tab => tab.getAttribute('aria-selected') === 'true').length), 1);
assert('/ home marks the first metric tab active by default', await page.$eval('#chart .jetz-chart-tab', tab => tab.classList.contains('is-active')), true);
// only the active panel is in the DOM, so the bars can never disagree with the tab
assert('/ home renders exactly one chart panel at a time', await page.$$eval('#chart .jetz-chart-panel', panels => panels.length), 1);
assert('/ home titles the default metric panel', (await page.$eval('#chart .jetz-chart-panel .jetz-chart-axis strong', el => el.textContent)), 'Single Row Partial Update Time');
// "lower is better" is stated, because a shorter bar winning is otherwise ambiguous
assert('/ home states the direction that wins', (await page.$eval('#chart .jetz-chart-axis span', el => el.textContent)), 'Lower is better');
assert('/ home draws one bar per framework', await page.$$eval('#chart .jetz-chart-bar', bars => bars.length), 5);
assert('/ home names every framework on the default metric', (await page.$$eval('#chart .jetz-chart-name', els => els.map(el => el.textContent).join('|'))), 'Jetz Framework|SolidJS|Svelte 5|Vue 3|React 19');
assert('/ home prints the update figures', (await page.$$eval('#chart .jetz-chart-value', els => els.map(el => el.textContent).join('|'))), '1.60 ms|2.10 ms|2.80 ms|3.20 ms|12.50 ms');
assert('/ home badges exactly the Jetz bar', (await page.$$eval('#chart .jetz-chart-badge', els => els.map(el => el.textContent).join('|'))), 'JETZ');
assert('/ home highlights only the Jetz bar', await page.$$eval('#chart .jetz-chart-bar', bars => bars.filter(bar => bar.classList.contains('jetz-chart-bar-jetz')).length), 1);
assert('/ home colours the Jetz bar in the house cyan', await page.$eval('#chart .jetz-chart-bar-jetz .jetz-chart-name', el => getComputedStyle(el).color), 'rgb(8, 145, 178)');
assert('/ home mutes the competing bars', await page.$eval('#chart .jetz-chart-bar:not(.jetz-chart-bar-jetz) .jetz-chart-name', el => getComputedStyle(el).color), 'rgb(36, 59, 83)');
// the fastest result is 1.60 ms, so the Jetz bar must be visibly narrower but present
assertTrue('/ home keeps the 1.60 ms Jetz bar visible', parseFloat(await page.$eval('#chart .jetz-chart-bar-jetz .jetz-chart-fill', el => el.style.width)) > 0);
assert('/ home scales the slowest bar to full width', await page.$eval('#chart .jetz-chart-bar:last-child .jetz-chart-fill', el => el.style.width), '100%');
assertTrue('/ home cites the methodology under the chart', (await page.$eval('#chart .jetz-bench-source', el => el.textContent)).includes('Intel i7/M-Series'));
assertTrue('/ home discloses the post-GC condition', (await page.$eval('#chart .jetz-bench-source', el => el.textContent)).toLowerCase().includes('post-gc'));
assert('/ home links the chart to the stress test', await page.$eval('#chart .jetz-chart-method-link', el => el.getAttribute('href')), '/stress.html');
assertTrue('/ home names the methodology link', (await page.$eval('#chart .jetz-chart-method-link', el => el.textContent)).includes('Methodology'));
// the chart section is English-only, like the benchmark section above it.
// word boundaries matter here: a bare "Performa" also matches "Performance"
assertTrue('/ home writes the chart section in English', !(await page.$eval('#chart', el => el.textContent))
	.match(/\bPerforma\b|\bLihat\b|\bDites\b|\bKompromi\b|reaktif aktif|\bMengungguli\b|\bTanpa\b|dataset reaktif|baris DOM|\bSiklus\b|\bPenggunaan\b|\bMemori\b/));
assertTrue('/ home never renders a placeholder chart value', !(await page.$eval('#chart', el => el.textContent)).includes('[object Object]'));

// --- defer() keeps the frame budget intact under a heavy DOM -----------------
section('/: paint-aware scheduling section');
assertTrue('/ home renders the paint-aware section', await page.$eval('#defer', el => el.classList.contains('jetz-section-soft')));
assert('/ home badges the paint-aware block', (await page.$eval('#defer .jetz-eyebrow', el => el.textContent.trim())), 'PAINT-AWARE SCHEDULING');
assert('/ home tags the defer() snippet with its language', await page.$eval('#defer pre.jetz-hero-code-content code', el => el.className), 'language-javascript');
assertTrue('/ home highlights the defer() snippet', (await page.$$eval('#defer pre.jetz-hero-code-content .token.keyword', tokens => tokens.length)) > 0);
assertTrue('/ home keeps the defer() call intact', (await page.$eval('#defer pre.jetz-hero-code-content', el => el.textContent)).includes('defer(() => currentPage.value++, { loadingState: isPending });'));
assertTrue('/ home cites the measurement behind the paint gap', (await page.$eval('#defer .jetz-bench-source', el => el.textContent)).includes('paint gap'));
assertTrue('/ home writes the paint-aware section in English', !(await page.$eval('#defer', el => el.textContent)).match(/Skala|Kompromi|Penggunaan|Mendekati|reaktif aktif/));
assertTrue('/ home never renders a placeholder paint value', !(await page.$eval('#defer', el => el.textContent)).includes('[object Object]'));

// switching tabs swaps the whole panel, values and bar order included
const switchTo = async label => {
	await page.evaluate(text => [...document.querySelectorAll('#chart .jetz-chart-tab')]
		.find(tab => tab.textContent.trim() === text).click(), label);
	await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	return page.evaluate(() => ({
		title: document.querySelector('#chart .jetz-chart-panel .jetz-chart-axis strong').textContent,
		names: [...document.querySelectorAll('#chart .jetz-chart-name')].map(el => el.textContent).join('|'),
		values: [...document.querySelectorAll('#chart .jetz-chart-value')].map(el => el.textContent).join('|'),
		panels: document.querySelectorAll('#chart .jetz-chart-panel').length,
		selected: [...document.querySelectorAll('#chart .jetz-chart-tab')].filter(tab => tab.getAttribute('aria-selected') === 'true').map(tab => tab.textContent.trim()).join('|'),
		widths: [...document.querySelectorAll('#chart .jetz-chart-fill')].map(el => el.style.width).join('|')
	}));
};

const memory = await switchTo('Memory Footprint (MB)');
assert('/ home switches the chart to the memory metric', memory.title, 'Memory Footprint After Garbage Collection');
assert('/ home prints the memory figures', memory.values, '87.7 MB|110 MB|135 MB|180 MB|230 MB');
assert('/ home keeps the memory bar order', memory.names, 'Jetz Framework|SolidJS|Svelte 5|Vue 3|React 19');
assert('/ home still shows one panel after switching', memory.panels, 1);
assert('/ home moves the selected tab with the panel', memory.selected, 'Memory Footprint (MB)');

const pageChange = await switchTo('Page Change Speed (ms)');
assert('/ home switches the chart to the page-change metric', pageChange.title, 'Page Change with defer() Scheduling');
assert('/ home prints the page-change figures', pageChange.values, '14.03 ms|~25 ms|~35 ms|~65 ms|~110 ms');
assert('/ home keeps the page-change bar order', pageChange.names, 'Jetz Framework|SolidJS|Svelte 5|Vue 3|React 19');
assert('/ home still shows one panel after switching tabs', pageChange.panels, 1);
assert('/ home moves the selected tab with the page-change panel', pageChange.selected, 'Page Change Speed (ms)');

const mount = await switchTo('DOM Mount Speed (ms)');
assert('/ home switches the chart to the mount metric', mount.title, 'Mounting 500 Rows to the DOM');
assert('/ home prints the mount figures', mount.values, '58 ms|65 ms|77 ms|95 ms|150 ms');
// on this metric Jetz is third, so the rendered order has to actually change
assert('/ home re-ranks the bars for the mount metric', mount.names, 'SolidJS|Svelte 5|Jetz Framework|Vue 3|React 19');
assert('/ home repaints the bars on every switch', mount.widths !== memory.widths, true);
assert('/ home keeps the Jetz bar highlighted across switches', await page.$$eval('#chart .jetz-chart-bar-jetz .jetz-chart-value', els => els.map(el => el.textContent).join('|')), '77 ms');
// --- the scroll reveal ------------------------------------------------------
// The animation must never be able to hide content it cannot bring back, so
// these check both the animation itself and the class that guards it.
section('/: scroll reveal');
assertTrue('/ home adds the reveal gate to <html>', await page.evaluate(() => document.documentElement.classList.contains('jetz-has-reveal')));
assertTrue('/ home marks the static blocks for reveal', await page.$$eval('#welcome-page .jetz-reveal', els => els.length) >= 10, true);
assertTrue('/ home reveals everything above the fold on load', await page.evaluate(() =>
	[...document.querySelectorAll('#welcome-page .jetz-hero-col')].every(el => el.classList.contains('is-visible'))));
assertTrue('/ home runs the fade-in-up keyframes', await page.evaluate(() =>
	getComputedStyle(document.querySelector('#welcome-page .jetz-reveal.is-visible')).animationName === 'jetz-fade-in-up'));
// the panels behind both tab strips are rebuilt by ifElse() on click, so they
// must stay out of the reveal set or they would never be un-hidden
assert('/ home leaves the chart panel out of the reveal set', await page.$$eval('#chart .jetz-chart-panel', els => els.filter(el => el.classList.contains('jetz-reveal')).length), 0);
assert('/ home leaves the code panel out of the reveal set', await page.$$eval('.jetz-code-panel', els => els.filter(el => el.classList.contains('jetz-reveal')).length), 0);
// switching a tab builds a brand new panel: it has to be visible, not stranded
await page.evaluate(() => [...document.querySelectorAll('#chart .jetz-chart-tab')]
	.find(tab => tab.textContent.trim() === 'Memory Footprint (MB)').click());
await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
assert('/ home keeps a freshly swapped chart panel visible', await page.$eval('#chart .jetz-chart-panel', el => getComputedStyle(el).opacity), '1');

// the gate is what holds content at opacity 0, so with it gone nothing is hidden
assertTrue('/ home hides nothing without the gate class', await page.evaluate(() => {
	const el = document.querySelector('#welcome-page .jetz-reveal');
	el.classList.remove('is-visible');
	document.documentElement.classList.remove('jetz-has-reveal');
	const opacity = getComputedStyle(el).opacity;
	document.documentElement.classList.add('jetz-has-reveal');
	el.classList.add('is-visible');
	return opacity === '1';
}));



// --- the chart's visual upgrade ---------------------------------------------
// Logos, the highlight strip, the thick gradient bar and the glass control are
// the things that make the section read as a benchmark rather than a list.
section('/: chart visual design');
assert('/ home marks every framework with a logo', await page.$$eval('#chart .jetz-chart-logo', els => els.length), 5);
assert('/ home draws the rival marks as inline svg', await page.$$eval('#chart .jetz-chart-logo svg', els => els.length), 4);
assert('/ home keeps the real Jetz logo as an image', (await page.$$eval('#chart .jetz-chart-logo img', els => els.map(el => el.getAttribute('alt')).join('|'))), 'Jetz Framework logo');
assert('/ home gives every mark a readable box', await page.$eval('#chart .jetz-chart-logo', el => getComputedStyle(el).width), '26px');

assert('/ home shows three highlight cards', await page.$$eval('#chart .jetz-chart-highlight', els => els.length), 3);
assert('/ home derives the highlights from the measured bars', (await page.$$eval('#chart .jetz-chart-highlight-body > strong', els => els.map(el => el.textContent).join('|'))), '1.60 ms|62% less memory|1.9× faster mount');
assert('/ home labels what each highlight compares', (await page.$$eval('#chart .jetz-chart-highlight-body > small', els => els.map(el => el.textContent).join('|'))), 'single row partial update|than React 19 at 50,000 rows|than React 19 for 500 rows');

assert('/ home draws the bars thick', await page.$eval('#chart .jetz-chart-track', el => getComputedStyle(el).height), '18px');
assertTrue('/ home rounds the bars fully', await page.$eval('#chart .jetz-chart-track', el => getComputedStyle(el).borderRadius) === '999px');
assertTrue('/ home gives the Jetz bar the neon gradient', (await page.$eval('#chart .jetz-chart-bar-jetz .jetz-chart-fill', el => getComputedStyle(el).backgroundImage)).includes('linear-gradient'));
assertTrue('/ home glows the Jetz bar', (await page.$eval('#chart .jetz-chart-bar-jetz .jetz-chart-fill', el => getComputedStyle(el).boxShadow)).includes('34, 211, 238'));
assert('/ home keeps the rival bars a flat slate', await page.$eval('#chart .jetz-chart-bar:not(.jetz-chart-bar-jetz) .jetz-chart-fill', el => getComputedStyle(el).backgroundImage), 'none');
assert('/ home outlines the framework badge in neon', await page.$eval('#chart .jetz-chart-badge', el => getComputedStyle(el).borderTopColor), 'rgb(8, 145, 178)');
assert('/ home rounds the tab control into a pill', await page.$eval('#chart .jetz-chart-tabs', el => getComputedStyle(el).borderRadius), '999px');
assert('/ home lights the active tab as a white pill', await page.$eval('#chart .jetz-chart-tab.is-active', el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
assertTrue('/ home glows the active tab', (await page.$eval('#chart .jetz-chart-tab.is-active', el => getComputedStyle(el).boxShadow)).includes('34, 211, 238'));

// bars grow from nothing to their target, staggered row by row
const growth = await page.evaluate(() => ({
	grown: document.querySelector('#chart .jetz-chart-panel').classList.contains('is-grown'),
	delays: [...document.querySelectorAll('#chart .jetz-chart-fill')].map(el => el.style.transitionDelay).join('|'),
	collapsed: (() => {
		const el = document.querySelector('#chart .jetz-chart-fill');
		const panel = document.querySelector('#chart .jetz-chart-panel');
		// suppress the transition so the reading is the resting value rather
		// than whatever the animation happens to be at this instant
		el.style.transition = 'none';
		panel.classList.remove('is-grown');
		const before = getComputedStyle(el).transform;
		panel.classList.add('is-grown');
		el.style.transition = '';
		return before;
	})()
}));
assertTrue('/ home grows the bars when the chart arrives', growth.grown, true);
assert('/ home staggers the rows as they grow', growth.delays, '0ms|90ms|180ms|270ms|360ms');
assertTrue('/ home holds the bars at zero width before they grow', growth.collapsed.includes('matrix(0,'), true);



// the chart follows the theme like everything else on the page. The chart name
// cross-fades between themes, so this has to let the transition settle before
// reading the colour rather than catching it mid-flight.
const chartThemed = await page.evaluate(async () => {
	const settle = () => new Promise(resolve => setTimeout(resolve, 400));
	document.documentElement.classList.add('jetz-theme-dark');
	await settle();
	const read = () => getComputedStyle(document.querySelector('#chart .jetz-chart-bar-jetz .jetz-chart-name')).color;
	const dark = read();
	const darkTrack = getComputedStyle(document.querySelector('#chart .jetz-chart-track')).backgroundColor;
	document.documentElement.classList.remove('jetz-theme-dark');
	await settle();
	return { dark, light: read(), darkTrack };
});
assert('/ home lightens the chart accent in the dark theme', chartThemed.dark, 'rgb(34, 211, 238)');
assert('/ home restores the chart accent in the light theme', chartThemed.light, 'rgb(8, 145, 178)');
assert('/ home darkens the chart track in the dark theme', chartThemed.darkTrack, 'rgb(22, 41, 58)');

// --- the dark theme ----------------------------------------------------------
// The whole page is styled from the --jetz-* tokens, so a theme switch is one
// class on <html>. These assert the class flips, the tokens actually repaint
// every surface that used to be a hardcoded white, and the choice is remembered.
section('/: dark theme toggle');
const themeOf = async () => await probe();
const light = await themeOf();
assert('/ home starts on the light theme', light.themeClass, false);
assert('/ home mirrors the theme onto the document', light.themeAttr, 'light');
assert('/ home leaves the theme switch unpressed by default', light.themeStored, null);
assert('/ home paints a white page by default', light.themeSurfaces.page, 'rgb(255, 255, 255)');
assert('/ home paints white cards by default', light.themeSurfaces.card, 'rgb(255, 255, 255)');
assertContains('/ home keeps the hero wash light by default', light.themeSurfaces.heroWash, 'rgb(255, 255, 255)');
assert('/ home keeps the primary button in the house blue', await page.$eval('.jetz-btn-primary', el => getComputedStyle(el).backgroundImage.includes('rgb(52, 152, 219)')), true);

// the switch is a real button, so it is reachable and operable from the keyboard
assert('/ home renders the switch as a button', light.themeTag, 'BUTTON');
assert('/ home labels the switch with the action it performs', light.themeLabel, 'Beralih ke tema gelap');
assert('/ home mirrors the label into a tooltip', light.themeTitle, 'Tema gelap');
assert('/ home shows a moon glyph while the page is light', light.themeGlyph, '☾');
assertTrue('/ home gives the switch a 40px tap target', light.themeToggleBox.h >= 40 && light.themeToggleBox.w >= 40);

await page.click('.jetz-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 300));
const dark = await themeOf();
assert('/ clicking the switch turns the document dark', dark.themeClass, true);
assert('/ clicking the switch mirrors the theme onto the document', dark.themeAttr, 'dark');
assert('/ the dark theme is remembered for the next visit', dark.themeStored, 'dark');
assert('/ the dark theme repaints the page', dark.themeSurfaces.page, 'rgb(10, 22, 32)');
assert('/ the dark theme repaints the cards', dark.themeSurfaces.card, 'rgb(16, 32, 44)');
assert('/ the dark theme repaints the comparison table', dark.themeSurfaces.table, 'rgb(16, 32, 44)');
assert('/ the dark theme repaints the translucent header', dark.themeSurfaces.header, 'rgba(10, 22, 32, 0.88)');
assert('/ the dark theme inverts the text colour', dark.themeInk, 'rgb(230, 240, 247)');
// the hero and the closing call to action were light gradients: the regression
// these two guard is a hardcoded #fff slipping back into either of them
assertContains('/ the dark theme repaints the hero wash', dark.themeSurfaces.heroWash, 'rgb(10, 22, 32)');
assertContains('/ the dark theme repaints the call to action', dark.themeSurfaces.ctaWash, 'rgb(13, 33, 48)');
assertTrue('/ the dark hero wash has no light stop left', !dark.themeSurfaces.heroWash.includes('rgb(255, 255, 255)'));
assertTrue('/ the dark call to action has no light stop left', !dark.themeSurfaces.ctaWash.includes('rgb(255, 255, 255)'));
assert('/ the dark theme keeps the primary button in the house blue', await page.$eval('.jetz-btn-primary', el => getComputedStyle(el).backgroundImage.includes('rgb(52, 152, 219)')), true);
assert('/ the dark theme flips the switch label to the opposite action', dark.themeLabel, 'Beralih ke tema terang');
assert('/ the dark theme flips the tooltip too', dark.themeTitle, 'Tema terang');
assert('/ the dark theme swaps the glyph to a sun', dark.themeGlyph, '☀');

// the theme has to survive a reload, and it is applied before the first paint
await page.reload({ waitUntil: 'load' });
await new Promise(resolve => setTimeout(resolve, 600));
const reloaded = await themeOf();
assert('/ the dark theme survives a reload', reloaded.themeClass, true);
assert('/ the reloaded dark theme still shows the sun', reloaded.themeGlyph, '☀');
assert('/ the reloaded dark theme still repaints the page', reloaded.themeSurfaces.page, 'rgb(10, 22, 32)');

// back to light, driven from the keyboard this time
await page.focus('.jetz-theme-toggle');
await page.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 300));
const keyboarded = await themeOf();
assert('/ the switch is operable from the keyboard', keyboarded.themeClass, false);
assert('/ switching back restores the light page', keyboarded.themeSurfaces.page, 'rgb(255, 255, 255)');
assert('/ switching back remembers the light choice', keyboarded.themeStored, 'light');
assert('/ switching back shows the moon again', keyboarded.themeGlyph, '☾');
assert('/ switching back restores the house blue accent', await page.$eval('.jetz-metric-value', el => getComputedStyle(el).color), 'rgb(36, 118, 173)');
assert('/ the light theme is byte-for-byte the documented colour', keyboarded.themeInk, 'rgb(16, 32, 47)');

// the stress test ships as its own document because it mounts itself into #app
section('/stress.html: benchmark page');
const stress = await open('/stress.html');
assert('/stress.html serves its own title', stress.stressTitle, 'Jetz Stress Test - Reactive Table');
assert('/stress.html keeps DevTools opt-in by default', stress.stressDevtools, false);
assertTrue('/stress.html mounts the reactive grid', stress.stressTable);
assertTrue('/stress.html renders a page of rows', stress.stressRows > 0);
assert('/stress.html renders the first row on initial load', stress.stressFirstRowId, '1');
assert('/stress.html has no undefined cells on initial load', stress.stressUndefinedCells, 0);
assertContains('/stress.html renders a tagged-template ticker per row', stress.stressTicker, ' pts · t');
assert('/stress.html one ticker cell per rendered row', stress.stressTickerCells, stress.stressRows);
assertContains('/stress.html reports the reactive-string metric', stress.stressStringCard, 'row strings');

await page.evaluate(() => {
	[...document.querySelectorAll('#app button')]
		.find(button => button.textContent.trim() === '50')
		?.click();
});
await page.waitForFunction(() => document.querySelectorAll('#grid-body tr').length === 50, { timeout: 5000 });
assert('/stress.html changes rows per page after initial render', await page.$$eval('#grid-body tr', rows => rows.length), 50);

await page.evaluate(() => document.querySelector('#grid-body tr')?.click());
assert('/stress.html increments selection count for a selected row', (await probe()).stressSelection, '1 selected');
await page.evaluate(() => document.querySelectorAll('#grid-body tr')[1]?.click());
assert('/stress.html counts multiple selected rows', (await probe()).stressSelection, '2 selected');
await page.evaluate(() => document.querySelector('#grid-body tr')?.click());
assert('/stress.html decrements selection count when deselecting a row', (await probe()).stressSelection, '1 selected');
await page.evaluate(() => document.querySelectorAll('#grid-body tr')[1]?.click());
assert('/stress.html returns selection count to zero when all rows are deselected', (await probe()).stressSelection, '0 selected');

// one shared state write has to re-render every row's tagged string
const tickOf = value => Number(/· t(\d+)\s*$/.exec(String(value ?? '').trim())?.[1] ?? -1);
const tickBefore = tickOf(stress.stressTicker);
await page.evaluate(() => {
	const button = [...document.querySelectorAll('button')].find(el => el.textContent.includes('Pulse strings'));
	if (button) button.click();
});
await new Promise(resolve => setTimeout(resolve, 150));
const pulsed = await probe();
assert('/stress.html one pulse re-renders every tagged string', tickOf(pulsed.stressTicker), tickBefore + 1);

// defer(): the loading signal flips synchronously on the click and the heavy
// status-filter task runs after the next painted frame
const deferIndicator = () => page.$eval('#app', el => {
	const pill = [...el.querySelectorAll('span')].find(span => span.textContent.includes('defer '));
	return pill ? pill.textContent : '';
});
// the click flips the loading signal synchronously, so the indicator has to be
// read inside the same evaluate: a separate round-trip would arrive after the
// deferred task already ran
const pendingIndicator = await page.evaluate(() => {
	const chip = [...document.querySelectorAll('button')].find(el => el.textContent.trim() === 'active');
	if (chip) chip.click();
	const pill = [...document.querySelectorAll('span')].find(span => span.textContent.includes('defer '));
	return pill ? pill.textContent : '';
});
assertContains('/stress.html defer() flips the indicator before the task runs', pendingIndicator, 'task pending');
await new Promise(resolve => setTimeout(resolve, 400));
assertContains('/stress.html defer() clears the indicator after the task', await deferIndicator(), 'idle');
const settled = await probe();
assertContains('/stress.html defer() reports the task it ran', settled.stressDeferCard, 'status filter');
// the recorded gap is the frame defer() waited out before running the task
const gapMs = Number(/([\d.]+)\s*ms/.exec(settled.stressGapCard)?.[1] ?? 0);
assertTrue('/stress.html defer() runs the task after a painted frame', gapMs > 0);

section('/stress.html: opt-in Jetz DevTools plugin');
await page.goto(`http://127.0.0.1:${port}/stress.html?jetz-devtools`, { waitUntil: 'load' });
await page.waitForFunction(() => !!document.querySelector('[data-jetz-devtools]'), { timeout: 5000 });
await page.evaluate(() => document.querySelector('[data-jetz-devtools]').shadowRoot.querySelector('.toggle').click());
const devtoolsTree = await page.evaluate(() => {
	const shadow = document.querySelector('[data-jetz-devtools]').shadowRoot;
	return {
		title: shadow.querySelector('h2')?.textContent ?? '',
		tree: shadow.querySelector('.tree')?.textContent ?? '',
		count: shadow.querySelector('.count')?.textContent ?? ''
	};
});
assert('/stress.html enables DevTools only when requested', devtoolsTree.title, 'Jetz DevTools');
assertTrue('/stress.html DevTools shows the root sample component', devtoolsTree.tree.includes('StressTestApp'));
assertTrue('/stress.html DevTools observes a populated element tree', Number.parseInt(devtoolsTree.count, 10) > 50);

await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 20000 });
await new Promise(resolve => setTimeout(resolve, 600));
await page.click('.welcome-example-link');
await page.waitForFunction(() => location.pathname === '/open-todo');
assert('/ home task-list link navigates through the router', new URL(page.url()).pathname, '/open-todo');

// --- Todo CRUD and reactive search ----------------------------------------
section('/open-todo: task management');
const todo = await open('/open-todo');
assertTrue('/open-todo renders the task workspace', todo.todoPage);
assert('/open-todo starts with three example tasks', todo.todoTasks, 3);

await page.type('[aria-label="Search tasks"]', 'reactive');
const searchMatches = await page.$$eval('.todo-task', rows => rows.filter(row => getComputedStyle(row).display !== 'none').length);
assert('/open-todo search filters tasks as you type', searchMatches, 1);
await page.$eval('.todo-search', input => {
	input.value = '';
	input.dispatchEvent(new Event('input', { bubbles: true }));
});

await page.type('[aria-label="New task title"]', 'Draft release notes');
await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelectorAll('.todo-task').length === 4);
assert('/open-todo creates tasks with Enter', await page.$$eval('.todo-task', rows => rows.length), 4);

await page.click('.todo-task:nth-child(4) .todo-icon-button');
await page.$eval('.todo-task:nth-child(4) .todo-task__editor', input => {
	input.focus();
	input.value = 'Write release notes';
	input.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.keyboard.press('Enter');
assert('/open-todo saves inline edits', await page.$eval('.todo-task:nth-child(4) .todo-task__title', title => title.textContent), 'Write release notes');

await page.click('.todo-task:first-child input[type="checkbox"]');
assertTrue('/open-todo marks a task complete', (await page.$eval('.todo-task:first-child', row => row.textContent)).includes('Completed'));
await page.click('.todo-filter:nth-child(3)');
assert('/open-todo filters completed tasks', await page.$$eval('.todo-task', rows => rows.filter(row => getComputedStyle(row).display !== 'none').length), 2);
await page.click('.todo-filter:first-child');
await page.click('.todo-task:nth-child(4) .todo-icon-button--delete');
assert('/open-todo deletes tasks', await page.$$eval('.todo-task', rows => rows.length), 3);
await page.click('.todo-clear-button');
assert('/open-todo clears completed tasks', await page.$$eval('.todo-task', rows => rows.length), 1);
await page.click('.todo-task:first-child .todo-icon-button--delete');
assert('/open-todo shows an empty state after the final delete', await page.$eval('.todo-empty strong', heading => heading.textContent), "You're all caught up.");

// --- the legacy demo pages keep the centered shell styling -----------------
section('/counter: centered demo shell');
const counter = await open('/counter');
assert('/counter shell is the centered flex container', counter.appDisplay, 'flex');
assert('/counter keeps the shell font', counter.bodyFont, '"Segoe UI", Tahoma, Geneva, Verdana, sans-serif');

// --- the calculator page keeps full-page layout and evaluates calculations --
section('/calculator: full-page calculator layout & interactivity');
const calcProbe = await open('/calculator');
assert('/calculator shell is not the centered flex container', calcProbe.appDisplay, 'block');
assertTrue('/calculator renders the calculator heading', calcProbe.h1Text.includes('Calculator'));
assertTrue('/calculator hides the demo shell footer', calcProbe.demoFooterHidden);

// test calculator button clicks & operations
const calcInitialDisplay = await page.$eval('#calc-display', el => el.textContent);
assert('/calculator initial display is 0', calcInitialDisplay, '0');

// Click 7 + 8 =
await page.click('#btn-7');
await page.click('#btn-add');
await page.click('#btn-8');
await page.click('#btn-eq');
const calcAddResult = await page.$eval('#calc-display', el => el.textContent);
assert('/calculator evaluates 7 + 8 = 15', calcAddResult, '15');
// Click 6 × 7 = (multiplication test)
await page.click('#btn-6');
await page.click('#btn-mul');
await page.click('#btn-7');
await page.click('#btn-eq');
const calcMulResult = await page.$eval('#calc-display', el => el.textContent);
assert('/calculator evaluates 6 × 7 = 42', calcMulResult, '42');

// Check history recorded the expression
const historyCount = await page.$$eval('#calc-history-list > div', els => els.length);
assert('/calculator records calculation in history', historyCount, 2);
const historyLastText = await page.$eval('#calc-history-list > div:nth-child(2)', el => el.textContent);
assertTrue('/calculator history contains expression and result', historyLastText.includes('6 × 7') && historyLastText.includes('42'));

// --- the playground boots its editor and previews the sample code -----------
// Regression: onMount used to fire while the tree was still detached, so
// getElementById('playground-editor') returned null and the page was stuck on
// "Loading editor…" forever.
// the preview lives in a sandboxed frame, so its content is only reachable
// through the CDP frame handle - polling is required because every preview run
// replaces the frame
const readPreviewFrame = async (timeout = 20000) => {
	const deadline = Date.now() + timeout;
	while (Date.now() < deadline) {
		for (const frame of page.frames()) {
			if (frame === page.mainFrame()) continue;
			try {
				const info = await frame.evaluate(() => ({
					text: (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim(),
					error: document.getElementById('preview-error')?.textContent ?? ''
				}));
				// still booting = not a real render yet
				if (info.text && !/^Loading/.test(info.error)) return info;
			} catch { /* frame swapped mid-poll */ }
		}
		await new Promise(resolve => setTimeout(resolve, 200));
	}
	return null;
};

section('/playground: editor boots and loads the sample code');
await open('/playground');
await page.waitForSelector('.playground-textarea', { timeout: 10000 }).catch(() => { });
const playground = await page.evaluate(() => ({
	editorHost: !!document.getElementById('playground-editor'),
	stillLoading: document.body.innerText.includes('Loading editor'),
	textarea: !!document.querySelector('.playground-textarea'),
	hasSampleCode: (document.querySelector('.playground-textarea')?.value ?? '').includes('Jetz.mount'),
	preview: (document.getElementById('playground-preview')?.getAttribute('srcdoc') ?? '').includes('Jetz.mount'),
	exampleCount: document.querySelectorAll('#playground-example option').length,
	concept: document.getElementById('playground-concept')?.textContent ?? ''
}));
assertTrue('/playground renders the editor host', playground.editorHost);
assert('/playground never stays on the loading placeholder', playground.stillLoading, false);
assertTrue('/playground mounts the editor input', playground.textarea);
assertTrue('/playground loads the sample code into the editor', playground.hasSampleCode);
assertTrue('/playground renders the sample in the preview frame', playground.preview);
assert('/playground offers every example', playground.exampleCount, 7);
assertTrue('/playground shows the concept of the selected example', playground.concept.includes('stateOf'));

// setting srcdoc is not enough: the frame must actually run the sample
const renderedPreview = await readPreviewFrame();
assertTrue('/playground preview actually renders (not a blank frame)', renderedPreview !== null);
assertTrue('/playground preview shows the running counter', (renderedPreview?.text ?? '').includes('A counter, no re-render loop'));

// the sample must be served by this build, not resolved from a CDN
const previewWiring = await (async () => {
	const frame = page.frames().find(candidate => candidate !== page.mainFrame());
	const map = frame
		? await frame.evaluate(() => JSON.parse(document.querySelector('script[type=importmap]').textContent).imports)
		: {};
	const loaded = frame
		? await frame.evaluate(() => performance.getEntriesByType('resource').map(entry => entry.name))
		: [];
	const served = await page.evaluate(() => fetch('/lib/jetz.js').then(response => response.status).catch(() => 0));
	return { map, loaded, served };
})();
assertTrue('/playground preview resolves the core entry from this build', /\/lib\/jetz\.js$/.test(previewWiring.map['@daevsoft/jetz'] ?? ''));
assertTrue('/playground preview resolves the ui entry from this build', /\/lib\/jetz-ui\.js$/.test(previewWiring.map['@daevsoft/jetz/ui'] ?? ''));
assert('/playground serves the core library file', previewWiring.served, 200);
assertTrue('/playground preview loads the core library from this origin', previewWiring.loaded.some(name => /\/lib\/jetz\.js$/.test(name)));
assertTrue('/playground preview loads no modules from a CDN', !previewWiring.loaded.some(name => /esm\.sh|unpkg|jsdelivr|skypack/.test(name)));

// switching example must update the editor, the label and the preview
await page.select('#playground-example', 'lists');
await new Promise(resolve => setTimeout(resolve, 400));
const switched = await page.evaluate(() => ({
	hasListSample: (document.querySelector('.playground-textarea')?.value ?? '').includes('listOf'),
	concept: document.getElementById('playground-concept')?.textContent ?? ''
}));
assertTrue('/playground swaps the editor code with the example', switched.hasListSample);
assertTrue('/playground swaps the concept label with the example', switched.concept.includes('listOf'));

const switchedPreview = await readPreviewFrame();
assertTrue('/playground preview re-renders for the new example', (switchedPreview?.text ?? '').includes('A list that stays in sync'));

// Which library ran is not a matter of opinion: `data_counter` and `className` are
// working-tree forms, so seeing them in the frame proves the preview executed this
// source tree rather than a released copy.
await page.evaluate(() => {
	document.querySelector('.playground-textarea').value = [
		'import { Jetz, stateOf } from "@daevsoft/jetz";',
		'import { div, span } from "@daevsoft/jetz/ui";',
		'const count = stateOf(7);',
		'Jetz.mount(div({ id: "local-probe", data_counter: count, className: "from-tree" }, span("value")), "#app");'
	].join('\n');
});
await page.evaluate(() => {
	const runButton = [...document.querySelectorAll('button')].find(candidate => candidate.textContent.includes('Run preview'));
	if (runButton) runButton.click();
});
const readLocalProbe = async (timeout = 20000) => {
	const deadline = Date.now() + timeout;
	while (Date.now() < deadline) {
		for (const frame of page.frames()) {
			if (frame === page.mainFrame()) continue;
			try {
				const probe = await frame.evaluate(() => {
					const element = document.getElementById('local-probe');
					return element ? { counter: element.getAttribute('data-counter'), className: element.className } : null;
				});
				if (probe) return probe;
			} catch { /* frame swapped mid-poll */ }
		}
		await new Promise(resolve => setTimeout(resolve, 200));
	}
	return null;
};
const localProbe = await readLocalProbe();
assert('/playground preview applies the working-tree data_ form', localProbe?.counter, '7');
assert('/playground preview applies the working-tree className alias', localProbe?.className, 'from-tree');

// Regression: the editable keyed sample binds every row's checkbox and text input
// to stateOf() fields, so a pushed item that omits a bound field makes the checkbox
// binding read `undefined.value` and throw inside the preview frame.
section('/playground: editable keyed sample adds a row');
await page.select('#playground-example', 'editableTasks');
await new Promise(resolve => setTimeout(resolve, 400));
const clickFrameButton = async (label, timeout = 20000) => {
	const deadline = Date.now() + timeout;
	while (Date.now() < deadline) {
		for (const frame of page.frames()) {
			if (frame === page.mainFrame()) continue;
			try {
				const clicked = await frame.evaluate(text => {
					const target = [...document.querySelectorAll('button')].find(candidate => candidate.textContent.trim() === text);
					if (!target) return false;
					target.click();
					return true;
				}, label);
				if (clicked) return frame;
			} catch { /* frame swapped mid-poll */ }
		}
		await new Promise(resolve => setTimeout(resolve, 200));
	}
	return null;
};
const taskFrame = await clickFrameButton('Add a task');
assertTrue('/playground editable sample renders the add button', taskFrame !== null);
await new Promise(resolve => setTimeout(resolve, 500));
const taskRows = taskFrame
	? await taskFrame.evaluate(() => document.querySelectorAll('.task-list .task-row').length).catch(() => -1)
	: 0;
assert('/playground editable sample appends a keyed row', taskRows, 3);
// A thrown handler is reported back over postMessage, which makes the pane stop
// naming a running preview - the exact symptom of the missing bound field.
const previewStatus = await page.evaluate(() => document.getElementById('playground-status')?.textContent ?? '');
assertTrue('/playground editable sample keeps the preview out of an error state', !previewStatus.startsWith('Preview error'));

// Regression: leaving and re-entering the route rebuilds the frame, and a pane
// that never starts looks exactly like a blank one. The re-entry below is a real
// same-document router round trip: home -> playground -> home -> playground.
const clickLink = label => page.evaluate(text => {
	const link = [...document.querySelectorAll('a')].find(a => a.textContent.trim() === text);
	if (link) link.click();
}, label);
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
await new Promise(resolve => setTimeout(resolve, 700));
await clickLink('Playground');
await new Promise(resolve => setTimeout(resolve, 700));
await clickLink('Back to home');
await new Promise(resolve => setTimeout(resolve, 500));
await clickLink('Playground');
await new Promise(resolve => setTimeout(resolve, 250));
const reentryDuring = await page.evaluate(() => ({
	path: location.pathname,
	frames: document.querySelectorAll('#playground-preview').length,
	stage: document.querySelector('.preview-stage')?.getAttribute('data-state') ?? 'NO STAGE',
	overlay: !!document.querySelector('.preview-loading')
}));
const reentryPreview = await readPreviewFrame();
const reentryReady = await page.evaluate(() => {
	const stage = document.querySelector('.preview-stage');
	const overlay = document.querySelector('.preview-loading');
	return {
		path: location.pathname,
		stage: stage?.getAttribute('data-state') ?? 'NO STAGE',
		status: document.getElementById('playground-status')?.textContent ?? '',
		overlayDisplay: overlay ? getComputedStyle(overlay).display : 'NO OVERLAY'
	};
});
assert('/playground re-entry actually lands on the playground', reentryDuring.path, '/playground');
assert('/playground re-entry leaves exactly one preview frame', reentryDuring.frames, 1);
assertTrue('/playground re-entry keeps a loading state element', reentryDuring.overlay);
assert('/playground re-entry names the running state', reentryReady.status, 'Running in an isolated preview');
assert('/playground re-entry clears the loading overlay', reentryReady.overlayDisplay, 'none');
assert('/playground re-entry leaves the stage ready', reentryReady.stage, 'ready');
assertTrue('/playground re-entry renders the preview again (not blank)', (reentryPreview?.text ?? '').includes('A counter, no re-render loop'));

// --- no component may silently lose its lifecycle hooks ---------------------
// --- the playground follows the saved theme ---------------------------------
// One remembered signal is shared by every page, so the playground honours a
// choice made on the home page, can make one of its own, and stores it.
section('/playground: dark theme toggle');
const playgroundTheme = () => page.evaluate(() => ({
  isDark: document.documentElement.classList.contains('jetz-theme-dark'),
  attr: document.documentElement.getAttribute('data-theme'),
  stored: (() => {
    const store = JSON.parse(localStorage.getItem('app-remember-state') || '{}');
    for (const collection of Object.values(store)) {
      for (const [key, value] of Object.entries(collection)) {
        if (key.endsWith('__key__theme')) return value;
      }
    }
    return null;
  })(),
  shell: getComputedStyle(document.querySelector('.playground-shell')).backgroundColor,
  header: getComputedStyle(document.querySelector('.playground-header')).backgroundColor,
  pane: getComputedStyle(document.querySelector('.preview-pane')).backgroundColor,
  label: document.querySelector('.playground-theme-toggle')?.getAttribute('aria-label') ?? 'NO TOGGLE',
  glyph: document.querySelector('.playground-theme-toggle')?.textContent.trim() ?? 'NO TOGGLE',
  size: (() => {
    const el = document.querySelector('.playground-theme-toggle');
    if (!el) return { w: 0, h: 0 };
    const box = el.getBoundingClientRect();
    return { w: Math.round(box.width), h: Math.round(box.height) };
  })(),
  previewDark: document.getElementById('playground-preview')?.getAttribute('srcdoc')?.includes('class="jetz-theme-dark"') ?? false,
}));

const pgLight = await playgroundTheme();
assert('/playground starts on the light theme', pgLight.isDark, false);
assert('/playground mirrors the theme onto the document', pgLight.attr, 'light');
assert('/playground renders a theme switch', pgLight.label, 'Switch to the dark theme');
assert('/playground shows a moon while the page is light', pgLight.glyph, '☾');
assertTrue('/playground gives the switch a 37px tap target', pgLight.size.w >= 34 && pgLight.size.h >= 34);
assert('/playground paints a light shell', pgLight.shell, 'rgb(243, 247, 250)');

await page.click('.playground-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 300));
const pgDark = await playgroundTheme();
assert('/ the playground switch turns the document dark', pgDark.isDark, true);
assert('/ the playground switch mirrors the theme', pgDark.attr, 'dark');
assert('/ the playground theme is written to localStorage', pgDark.stored, 'dark');
assert('/ the dark theme repaints the playground shell', pgDark.shell, 'rgb(10, 22, 32)');
assert('/ the dark theme repaints the playground header', pgDark.header, 'rgb(12, 26, 37)');
assert('/ the dark theme repaints the preview pane', pgDark.pane, 'rgb(16, 32, 44)');
assert('/ the dark theme flips the switch label', pgDark.label, 'Switch to the light theme');
assert('/ the dark theme swaps the glyph to a sun', pgDark.glyph, '☀');
assertTrue('/ the dark theme reaches the sandboxed preview', pgDark.previewDark);

// the preference is shared, so the home page is already dark when we go back
await open('/');
assertTrue('/ the playground theme follows the visitor to the home page', await page.evaluate(() => document.documentElement.classList.contains('jetz-theme-dark')));

await open('/playground');
assert('/ the playground theme survives a reload', (await playgroundTheme()).isDark, true);

// leave the suite on light, the way the home theme block above finished
await page.click('.playground-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 300));
assert('/ the playground can be switched back to light', (await playgroundTheme()).isDark, false);


// --- the saved theme reaches every other page -------------------------------
// counter, play and the remembered todo share one switch in the shell footer;
// the todo bar carries its own. Flipping the theme once has to be enough for
// every one of them to come up dark.
section('/theme: the saved theme reaches every page');
const pageTheme = () => page.evaluate(() => ({
  isDark: document.documentElement.classList.contains('jetz-theme-dark'),
  attr: document.documentElement.getAttribute('data-theme'),
  stored: localStorage.getItem('jetz-theme'),
  body: getComputedStyle(document.body).backgroundColor,
  ink: getComputedStyle(document.body).color,
  toggle: (() => {
    const el = document.querySelector('.jetz-theme-toggle');
    if (!el) return null;
    return { label: el.getAttribute('aria-label'), glyph: el.textContent.trim() };
  })(),
}));

await open('/counter');
let tour = await pageTheme();
assert('/counter renders the shared switch', tour.toggle?.label, 'Switch to the dark theme');
assert('/counter starts on the theme the visitor left off with', tour.isDark, false);

await page.click('.jetz-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 250));
tour = await pageTheme();
assert('/ the shell switch turns the document dark', tour.isDark, true);
assert('/ the shell switch mirrors the theme', tour.attr, 'dark');
assert('/ the shell switch writes the shared key', tour.stored, 'dark');
assert('/ the shell switch swaps its glyph', tour.toggle?.glyph, '☀');
assert('/ the demo shell repaints in dark', tour.body, 'rgb(10, 22, 32)');
assert('/ the demo shell inverts its text', tour.ink, 'rgb(230, 240, 247)');

await open('/play');
assertTrue('/play inherits the saved dark theme', (await pageTheme()).isDark);

await open('/remember-todo');
assertTrue('/remember-todo inherits the saved dark theme', (await pageTheme()).isDark);

await open('/open-todo');
const todoTour = await pageTheme();
assertTrue('/open-todo inherits the saved dark theme', todoTour.isDark);
assert('/ the todo bar carries the shared switch', todoTour.toggle?.label, 'Switch to the light theme');
assert('/ the dark theme repaints the todo bar', await page.$eval('.todo-topbar', el => getComputedStyle(el).backgroundColor), 'rgb(12, 26, 37)');
assert('/ the dark theme repaints the todo search field', await page.$eval('.todo-search', el => getComputedStyle(el).backgroundColor), 'rgb(16, 32, 44)');

// the calculator is a dark gradient by design in both themes, so it only has to
// agree about the preference
await open('/calculator');
assertTrue('/calculator agrees with the saved theme', (await pageTheme()).isDark);

// the landing page is a Tailwind template with no dark layer of its own: the
// preference is recorded, but the page keeps its own light styling
await open('/landing');
assert('/landing records the preference without restyling itself', (await pageTheme()).attr, 'dark');

// leave the suite on light, the way every theme block above finished
await open('/counter');
await page.click('.jetz-theme-toggle');
await new Promise(resolve => setTimeout(resolve, 250));
assert('/ the shared switch can be turned back to light', (await pageTheme()).isDark, false);

section('/: opt-in Jetz DevTools plugin');
await page.goto(`http://127.0.0.1:${port}/?jetz-devtools`, { waitUntil: 'load' });
await page.waitForFunction(() => !!document.querySelector('[data-jetz-devtools]'), { timeout: 5000 });
await page.evaluate(() => document.querySelector('[data-jetz-devtools]').shadowRoot.querySelector('.toggle').click());
const homeDevtoolsTree = await page.evaluate(() =>
	document.querySelector('[data-jetz-devtools]').shadowRoot.querySelector('.tree').textContent
);
assertTrue('/ enables the inspector through the lazy plugin chunk', homeDevtoolsTree.includes('App'));

section('runtime hygiene: no dropped lifecycle hooks');
assert('no lifecycle hook was registered outside a render', lifecycleWarnings.length, 0);

await browser.close();
server.close();

console.log(results.join('\n'));
const failed = results.filter(line => line.startsWith('FAIL ::'));
console.log(`\n${results.filter(line => line.startsWith('PASS ::')).length} passed, ${failed.length} failed`);
if (pageErrors.length > 0) {
	console.log('\nPAGE ERRORS:\n' + pageErrors.join('\n'));
}
if (lifecycleWarnings.length > 0) {
	console.log('\nDROPPED LIFECYCLE HOOKS:\n' + lifecycleWarnings.join('\n'));
}
process.exit(failed.length === 0 ? 0 : 1);
