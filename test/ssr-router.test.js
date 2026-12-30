// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { installDom, renderDocument, renderToString } from '../src/lib/server.js';
import { Jetz } from '../src/lib/jetz.js';
import { a, button, div, meta, p, title } from '../src/lib/jetz-ui.js';
import { Router, asLink, group, route } from '../src/lib/jetz-router.js';
import { Middleware } from '../src/lib/middleware.js';

const App = () => div(Jetz.$route.browser());

class Auth extends Middleware {
	next() { return this.redirect('/login'); }
}
class Forbidden extends Middleware {
	next() { return this.deny('no'); }
}
const createRouter = () => new Router(
	route('/', () => p('home')),
	route('product/:id', {
		component: params => p(`product ${params.id} at ${window.location.pathname}`),
		head: params => [title(`Product ${params.id}`), meta({ name: 'description', content: `About ${params.id}` })]
	}),
	group('admin', { middlewares: Auth, routes: [route('/', () => p('admin'))] }),
	route('secret', () => p('secret'), [Forbidden])
);
const render = (url, options = {}) => renderToString(App, { url, router: createRouter, ...options });

describe('renderToString with a router', () => {
	it('renders the route for the url, with its params and location', () => {
		const out = render('/product/12?x=1#frag');
		expect(out.status).toBe(200);
		expect(out.html).toBe('<div><p>product 12 at /product/12</p></div>');
		expect(out.head).toBe('<title data-jetz-head="">Product 12</title>'
			+ '<meta name="description" content="About 12" data-jetz-head="">');
	});

	it('does not leak a route, url or head into the next render', () => {
		const before = Jetz.$route;
		render('/product/12');
		expect(Jetz.$route).toBe(before);
		expect(window.location.pathname).toBe('/');
		expect(render('/').head).toBe('');
		expect(document.head.childNodes.length).toBe(0);
	});

	it('answers 404, with the notFound component when there is one', () => {
		expect(render('/nope')).toMatchObject({ status: 404, html: '<div></div>' });
		const out = renderToString(App, { url: '/nope', router: () => createRouter().notFound(() => p('missing')) });
		expect(out).toMatchObject({ status: 404, html: '<div><p>missing</p></div>' });
	});

	it('answers 302 or 403 without rendering when middleware denies', () => {
		expect(render('/admin')).toEqual({ html: '', head: '', status: 302, redirect: '/login' });
		expect(render('/secret')).toMatchObject({ html: '<div></div>', status: 403, redirect: null });
	});

	it('needs a url', () => {
		expect(() => renderToString(App, { router: createRouter })).toThrow('url');
	});

	it('navigates on click when asLink() is passed as a child', () => {
		installDom();
		const before = Jetz.$route;
		Jetz.$route = { to: vi.fn() };
		const box = document.createElement('div');
		Jetz.mount(button(asLink('/help'), 'Open'), box);
		box.firstChild.click();
		expect(box.innerHTML).toBe('<button>Open</button>');
		expect(Jetz.$route.to).toHaveBeenCalledWith('/help', null);
		Jetz.unmount(box);
		Jetz.$route = before;
	});

	it('gives asLink() anchors a real href', () => {
		const out = renderToString(() => div(a(asLink('docs'), 'x'), a(asLink('/'), 'y'), a(asLink('z'), { href: '/kept' }, 'z')));
		expect(out.html).toBe('<div><a href="/docs">x</a><a href="/">y</a><a href="/kept">z</a></div>');
	});
});

describe('renderDocument', () => {
	const template = '<!DOCTYPE html><html><head><title>App</title><meta name="description" content="old"></head>'
		+ '<body><div id="app"></div><script src="/main.js"></script></body></html>';

	it('fills the target and replaces the title and meta it repeats', () => {
		const out = renderDocument(template, render('/product/3'));
		expect(out.match(/<title/g)).toHaveLength(1);
		expect(out.match(/name="description"/g)).toHaveLength(1);
		expect(out).toContain('content="About 3"');
		expect(out).toContain('<div id="app"><div><p>product 3 at /product/3</p></div></div>');
		expect(out).toContain('<script src="/main.js"></script>');
	});

	it('rejects a template without the target', () => {
		expect(() => renderDocument('<p></p>', { html: '' })).toThrow('id "app"');
	});
});

describe('client router after a server render', () => {
	const open = path => {
		installDom();
		window.history.replaceState(null, '', path);
		document.head.innerHTML = '';
		document.body.innerHTML = '';
		return document.body.appendChild(document.createElement('div'));
	};
	const start = (router, target) => {
		Jetz.use(router);
		Jetz.mount(App, target);
	};

	it('replaces the prerendered head instead of repeating it', () => {
		const target = open('/product/5');
		document.head.innerHTML = render('/product/5').head;
		window.history.replaceState(null, '', '/product/5');
		const router = createRouter();
		start(router, target);
		expect(document.head.querySelectorAll('title')).toHaveLength(1);
		expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
		router.destroy();
		Jetz.unmount(target);
	});

	it('follows a redirect on the first load and on navigation', async () => {
		const routes = () => createRouter().notFound(() => p('missing'));
		const target = open('/admin');
		const router = routes();
		start(router, target);
		expect(window.location.pathname).toBe('/login');
		expect(target.textContent).toBe('missing');

		router.to('/');
		await vi.waitFor(() => expect(target.textContent).toBe('home'));
		router.to('/admin');
		await vi.waitFor(() => expect(target.textContent).toBe('missing'));
		expect(window.location.pathname).toBe('/login');
		router.destroy();
		Jetz.unmount(target);
	});

	it('stops a redirect cycle', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		class Loop extends Middleware {
			next() { return this.redirect('/loop'); }
		}
		const target = open('/loop');
		const router = new Router(route('loop', () => p('x'), [Loop]));
		start(router, target);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('too many redirects'));
		router.destroy();
		Jetz.unmount(target);
		warn.mockRestore();
	});
});
