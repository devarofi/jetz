import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Jetz } from '../src/lib/jetz.js';
import { Router, route, link } from '../src/lib/jetz-router.js';
import { JTest } from '../src/lib/jetz-test.js';
import { a, div, p } from '../src/lib/jetz-ui.js';
import { Middleware } from '../src/lib/middleware.js';

beforeEach(() => {
	document.body.innerHTML = '<div id="app"></div>';
	window.history.replaceState(null, '', '/');
});

describe('link()', () => {
	it('gives an anchor without href one, and leaves modified clicks to the browser', () => {
		const anchor = link('/about', a('About'));
		const router = new Router(route('/', () => div(anchor)), route('/about', () => p('About page')));
		Jetz.use(router);
		Jetz.mount(() => div(router.browser()), '#app');
		const node = document.querySelector('a');
		expect(node.getAttribute('href')).toBe('/about');

		const navigate = vi.spyOn(router, 'to');
		const modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
		// jsdom cannot open tabs: stop it from trying after our handlers ran
		document.addEventListener('click', e => e.preventDefault(), { once: true });
		node.dispatchEvent(modified);
		expect(navigate).not.toHaveBeenCalled();

		node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		expect(navigate).toHaveBeenCalledWith('/about', null);
		router.destroy();
	});
});

describe('a denied first page', () => {
	it('renders nothing instead of the text "false"', () => {
		class Deny extends Middleware { next() { return this.deny('no'); } }
		const router = new Router(route('/', () => p('secret'), Deny));
		Jetz.use(router);
		Jetz.mount(() => div(router.browser()), '#app');
		expect(document.getElementById('app').textContent).toBe('');
		router.destroy();
	});
});

describe('JTest text()', () => {
	it('reads the text where there is no innerText', () => {
		expect(JTest.new(div(p('hello'))).find('p').text()).toBe('hello');
	});
});
