import { JSDOM } from 'jsdom';
import { Component, Jetz, State } from './jetz.js';

const DOM_GLOBALS = [
	'window', 'document', 'location', 'Node', 'NodeList', 'Element', 'HTMLElement',
	'HTMLInputElement', 'Text', 'Comment', 'Attr', 'DocumentFragment'
];

/**
 * Gives the core a DOM to build in. Does nothing when a document already exists.
 * `renderToString()` calls it; call it yourself before importing an app whose
 * modules touch the DOM as they load.
 */
export function installDom() {
	if (typeof globalThis.document !== 'undefined') return;
	const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
		url: 'http://localhost/'
	});
	for (const name of DOM_GLOBALS) {
		if (globalThis[name] === undefined) globalThis[name] = window[name];
	}
}

/**
 * `innerHTML` only writes attributes, while form bindings live in properties.
 * Copies what the user would see back into the markup. Password values are
 * dropped so they never end up in a response body.
 */
function reflectFormState(root) {
	for (const input of root.querySelectorAll('input')) {
		if (input.type === 'checkbox' || input.type === 'radio') {
			input.toggleAttribute('checked', input.checked);
		} else if (input.type === 'password') {
			input.removeAttribute('value');
		}
	}
	for (const textarea of root.querySelectorAll('textarea')) {
		const value = textarea.value;
		textarea.removeAttribute('value');
		// the HTML parser swallows one newline right after the opening tag
		textarea.textContent = value.startsWith('\n') ? `\n${value}` : value;
	}
	for (const select of root.querySelectorAll('select[value]')) {
		const value = select.getAttribute('value');
		for (const option of select.querySelectorAll('option')) {
			option.toggleAttribute('selected', option.value === value);
		}
		select.removeAttribute('value');
	}
}

/** Removes the anchors `ifElse()` leaves behind; a fresh `mount` makes its own. */
function removeMarkers(node) {
	for (const child of [...node.childNodes]) {
		// an ifElse() marker, or the empty text bounding a list
		if (child.jetzAnchor || (child.nodeType === 8 && child.data === ' jetz:ifElse ')) child.remove();
		else removeMarkers(child);
	}
}

/** A route's head entry as markup, marked so the client router can replace it. */
function renderHeadEntry(entry) {
	let node = entry;
	if (typeof entry.render === 'function') {
		entry.render();
		node = entry.getElement();
	}
	node.setAttribute('data-jetz-head', '');
	return node.outerHTML;
}

/**
 * Puts a render result into an HTML document: `html` inside `#target`, `head`
 * at the end of `<head>`, replacing the title and meta tags it repeats.
 */
export function renderDocument(template, { html, head = '' }, { target = 'app' } = {}) {
	const dom = new JSDOM(template);
	const { document: page } = dom.window;
	const host = page.getElementById(target);
	if (host == null) throw new Error(`Jetz: the template has no element with id "${target}".`);
	host.innerHTML = html;

	const fragment = page.createElement('template');
	fragment.innerHTML = head;
	for (const node of fragment.content.children) {
		const key = node.tagName === 'META'
			? ['name', 'property'].find(name => node.hasAttribute(name))
			: null;
		if (node.tagName === 'TITLE') page.head.querySelector('title')?.remove();
		else if (key) {
			for (const meta of page.head.querySelectorAll('meta')) {
				if (meta.getAttribute(key) === node.getAttribute(key)) meta.remove();
			}
		}
	}
	page.head.append(fragment.content);
	return dom.serialize();
}

/**
 * Marks what HTML cannot express on its own: where two text nodes meet, and a
 * text node that is empty.
 */
function addHydrationMarkers(node) {
	if (['TEXTAREA', 'SCRIPT', 'STYLE', 'TITLE'].includes(node.nodeName)) return;
	for (const child of [...node.childNodes]) {
		if (child.nodeType === 1) addHydrationMarkers(child);
		else if (child.nodeType !== 3) continue;
		else if (child.data === '') child.replaceWith(document.createComment('t'));
		else if (child.nextSibling?.nodeType === 3) node.insertBefore(document.createComment('|'), child.nextSibling);
	}
}

/**
 * Renders an application to HTML. Rendering is synchronous: load the data first
 * and pass it in, and create state inside `createApp` so requests share none.
 *
 * In the browser, call `Jetz.hydrate()` on markup rendered with `hydratable`,
 * or empty the target before calling `Jetz.mount()`.
 *
 * @param {Function} createApp - `(data) => JetzElement`, or a Component class
 * @param {object} [options]
 * @param {any} [options.data] passed to `createApp`
 * @param {Function} [options.router] returns a new Router; needs `url`
 * @param {string} [options.url] the requested URL, such as `/docs`
 * @param {(error: unknown, info: object) => void} [options.onError]
 * @param {boolean} [options.hydratable] leave the markers `Jetz.hydrate()` reads
 * @returns {{ html: string, head: string, status: number, redirect: string | null }}
 *   `head` holds the route's head and what the render added to `document.head`
 */
export function renderToString(createApp, options = {}) {
	if (typeof createApp !== 'function') {
		throw new TypeError('Jetz: renderToString() expects a function that creates the app.');
	}
	const { data, url, router: createRouter, onError = null, hydratable = false } = options;
	if (createRouter != null && typeof url !== 'string') {
		throw new TypeError('Jetz: renderToString() needs a url to use with the router.');
	}
	installDom();

	return Jetz.runOnServer(() => {
		const container = document.createElement('div');
		const headBefore = new Set(document.head.childNodes);
		const addedToHead = () => [...document.head.childNodes].filter(node => !headBefore.has(node));
		const root = createApp.prototype instanceof Component
			? createApp
			: () => {
				const view = createApp(data);
				if (typeof view?.then === 'function') {
					throw new TypeError('Jetz: renderToString() is synchronous; createApp must not return a promise.');
				}
				return view;
			};
		const previousRoute = Jetz.$route;
		const previousUrl = window.location.href;
		try {
			let status = 200;
			let routeHead = '';
			if (url != null) {
				// components that read `location` must see the requested page
				const { pathname, search } = new URL(url, previousUrl);
				window.history.replaceState(null, '', pathname + search);
			}
			if (createRouter != null) {
				const router = createRouter();
				const resolved = router.resolve(url);
				status = resolved.status;
				if (resolved.redirect != null) {
					return { html: '', head: '', status, redirect: resolved.redirect };
				}
				router.installStatic(resolved);
				Jetz.$route = router;
				routeHead = resolved.head.map(renderHeadEntry).join('');
			}
			Jetz.mount(root, container);
			removeMarkers(container);
			reflectFormState(container);
			if (hydratable) addHydrationMarkers(container);
			return {
				html: container.innerHTML,
				head: routeHead + addedToHead().map(node => node.outerHTML ?? '').join(''),
				status,
				redirect: null
			};
		} finally {
			Jetz.unmount(container);
			addedToHead().forEach(node => node.remove());
			Jetz.$route = previousRoute;
			if (url != null) window.history.replaceState(null, '', previousUrl);
		}
	}, onError, hydratable);
}

/**
 * JSON that is safe to place inside a `<script>` element. States are written as
 * their current value.
 */
export function serialize(data) {
	const json = JSON.stringify(data, (_key, item) => item instanceof State ? item.getValue() : item);
	return (json ?? 'null')
		.replace(/</g, '\\u003c')
		.replace(/\u2028/g, '\\u2028')
		.replace(/\u2029/g, '\\u2029');
}
