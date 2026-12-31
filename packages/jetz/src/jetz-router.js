import { Component, Jetz, JetzArgument, JetzElement, renderComponent, stateOf } from "./jetz.js";
import { Middleware } from "./middleware.js";

/** Returned while a route's load() is still running. */
const PENDING = Symbol('jetz.pending');

function middlewareList(middlewares) {
	if (middlewares == null) return [];
	return Array.isArray(middlewares) ? middlewares.flat(Infinity) : [middlewares];
}

function joinRoutePath(prefix, path) {
	const segments = [prefix, path]
		.flatMap(value => typeof value === 'string' ? value.replace(/^#+/, '').split('/') : [])
		.filter(Boolean);
	return segments.length > 0 ? `/${segments.join('/')}` : '/';
}

function flattenRoutes(routes, prefix = '', inheritedMiddlewares = []) {
	return routes.flat(Infinity).flatMap(entry => {
		if (entry == null || typeof entry !== 'object') return [];
		const path = joinRoutePath(prefix, entry.path);
		const middlewares = [...inheritedMiddlewares, ...middlewareList(entry.middlewares)];
		if (entry.kind === 'group') {
			return flattenRoutes(entry.routes ?? [], path, middlewares);
		}
		return [{ ...entry, path, middlewares }];
	});
}

export class Router {
	#varname = '$route';
	#stateTarget;
	#routes;
	#navigationObserver;
	#routeHeadNodes = [];
	#lastListenerUrl = null;
	#defaultTitle;
	#notFound = null;
	/** Redirect asked for by the middleware that last denied navigation. */
	#redirectTo = null;
	/** Redirects followed in a row, to break middleware that redirect in a cycle. */
	#redirects = 0;
	/** Bound listeners kept as fields so destroy() can detach them from window. */
	#onNavigateEvent = null;
	#onHashChange = null;
	/** Data already loaded for one path: `{ path, data }`. */
	#preloaded = null;
	/** The server request being matched, shown to middleware. */
	#request = null;
	/** Outcome of the last match(), reused by the next resolve() of that URL. */
	#matched = null;
	/** Bumped per navigation so a slow load() cannot overwrite a newer page. */
	#ticket = 0;

	constructor(...route) {
		// no window or document here: a server builds a router to resolve() a URL
		this.#routes = flattenRoutes(route);
	}
	/** Sets what is shown when no route matches the URL. */
	notFound(component, head) {
		this.#notFound = { component, head };
		return this;
	}
	#initialNavigateListener() {
		if ('navigation' in window) {
			this.#onNavigateEvent = (event) => {
				this.#fallbackNavigateListener(event.destination.url);
			};
			this.#navigationObserver.addEventListener("navigate", this.#onNavigateEvent);
		} else {
			this.#onNavigateEvent = () => {
				this.#fallbackNavigateListener(window.location.href);
			};
			window.addEventListener('popstate', this.#onNavigateEvent);
		}
		// Hash routing (`#/...`) works without any opt-in: a fragment shaped
		// like a route always wins over the pathname, so static hosts without
		// server rewrites stay navigable. Plain anchors (`#section`) fall
		// through to the pathname route.
		this.#onHashChange = () => {
			this.#fallbackNavigateListener(window.location.href);
		};
		window.addEventListener('hashchange', this.#onHashChange);
	}
	/**
	 * Detaches every window listener this router installed and drops its head
	 * nodes. A router is otherwise a permanent global listener owner, so a
	 * discarded instance (tests, micro-frontends, hot reload) kept receiving
	 * navigate events and re-rendering forever.
	 */
	destroy() {
		this.#ticket++;
		if (this.#navigationObserver && this.#onNavigateEvent) {
			this.#navigationObserver.removeEventListener('navigate', this.#onNavigateEvent);
		}
		if (this.#onNavigateEvent) window.removeEventListener('popstate', this.#onNavigateEvent);
		if (this.#onHashChange) window.removeEventListener('hashchange', this.#onHashChange);
		this.#onNavigateEvent = null;
		this.#onHashChange = null;
		this.#routeHeadNodes.forEach(node => node.remove());
		this.#routeHeadNodes = [];
		return this;
	}
	/**
	 * Reads a route out of a URL fragment. Only fragments shaped like a
	 * route (`#/product`, `#/`) qualify; anything else (e.g. `#section`)
	 * returns null so in-page anchors never hijack routing.
	 */
	#routeFromHash(hash) {
		if (typeof hash === 'string' && hash.length > 1 && hash[1] === '/')
			return this.#fixRoutename(hash.slice(1));
		return null;
	}
	#fallbackNavigateListener(url) {
		// popstate/navigate and hashchange can both fire for one hash
		// navigation; the second delivery carries the same URL and is skipped.
		if (url === this.#lastListenerUrl) return;
		this.#lastListenerUrl = url;
		const parsed = new URL(url);
		const routeDestination = this.#routeFromHash(parsed.hash)
			?? this.#fixRoutename(parsed.pathname);
		const savedParams = this.#getSavedParams(routeDestination);
		this.#navigate(routeDestination, savedParams);
	}
	#fixRoutename(route) {
		if (typeof route !== 'string') return route;
		route = route.trim();
		if (route[0] === '#')
			route = route.replace(/^#+/, '');
		if (route[0] === '/' && route.length > 1)
			route = route.substring(1);
		// normalize trailing slashes ('about/' -> 'about')
		route = route.replace(/\/+$/, '');
		if (route == '')
			return '/';
		return route;
	}
	#getCurrentUri() {
		// A route-shaped fragment always wins over the pathname, so loading
		// `index.html#/product` (or typing it) boots straight into the route.
		return this.#routeFromHash(window.location.hash)
			?? this.#fixRoutename(window.location.pathname);
	}
	#setDefaultPage() {
		let currentPath = this.#getCurrentUri();
		let getSavedParams = this.#getSavedParams(currentPath);
		let defaultPathComponent = this.#getPath(currentPath, getSavedParams);
		if (this.#redirectTo != null) {
			const target = this.#takeRedirect();
			if (target != null) {
				window.history.replaceState('', '', target);
				this.#setDefaultPage();
				return;
			}
		}
		this.#redirects = 0;
		// a denied first page shows nothing, not the text "false", and neither
		// does one still waiting for its data
		this.#stateTarget = stateOf(defaultPathComponent === false || defaultPathComponent === PENDING
			? '' : defaultPathComponent)
	}
	to(route_name, params) {
		// An explicit hash target (`to('#/product')`) opts that navigation
		// into hash mode, so static hosts without server rewrites stay
		// navigable. Plain targets keep the existing pathname behaviour.
		const hashTarget = typeof route_name === 'string' && route_name.trim()[0] === '#';
		route_name = this.#fixRoutename(route_name);
		this.#saveParams(route_name, params);
		// a fresh programmatic navigation must never be swallowed by the
		// duplicate-delivery guard below: `to('/users', {page: 2})` while
		// already at /users is a real navigation (new params / re-render)
		this.#lastListenerUrl = null;
		if (hashTarget)
			window.history.pushState('', '', route_name === '/' ? '#/' : `#/${route_name}`);
		else
			window.history.pushState('', '', route_name === '/' ? '/' : `/${route_name}`);
		// scroll to top page
		window.scroll(0, 0);
		this.#fallbackNavigationSupport();
	}
	#fallbackNavigationSupport() {
		if (this.#navigationObserver == null) {
			this.#fallbackNavigateListener(window.location.href);
		}
	}
	back() {
		// popstate / navigation events fire asynchronously and trigger the
		// listener; resolving the url here would navigate to the OLD page.
		// The duplicate-delivery guard is cleared so landing on the same URL
		// as the current one (two history entries, one path) still resolves.
		this.#lastListenerUrl = null;
		window.history.back();
	}
	#saveParams(routename, params) {
		if (params != null) {
			try {
				sessionStorage.setItem(routename, JSON.stringify(params));
			} catch (e) { /* storage unavailable or full */ }
		}
	}
	#getSavedParams(routename) {
		let data = null;
		try {
			data = sessionStorage.getItem(routename);
			if (data == null) return null;
			sessionStorage.removeItem(routename);
		} catch (e) {
			// storage unavailable (privacy mode, sandboxed iframe): no saved params
			return null;
		}
		try {
			return JSON.parse(data);
		} catch (e) {
			return null;
		}
	}
	browser() {
		return this.#stateTarget;
	}
	/** The pending redirect as a URL, or null when a cycle has to be stopped. */
	#takeRedirect() {
		const path = this.#fixRoutename(this.#redirectTo);
		this.#redirectTo = null;
		if (++this.#redirects > 10) {
			console.warn(`Jetz Router: too many redirects, stopped at "${path}"`);
			return null;
		}
		return path === '/' ? '/' : `/${path}`;
	}
	/** First route matching `routename`; an exact path wins over a `:param` one. */
	#findRoute(routename) {
		const exactRoute = this.#routes.find(route => this.#fixRoutename(route.path) === routename);
		const candidates = exactRoute
			? [exactRoute, ...this.#routes.filter(route => route !== exactRoute)]
			: this.#routes;
		for (let i = 0; i < candidates.length; i++) {
			const route = candidates[i];
			const pathParams = this.#matchPath(route.path, routename);
			if (pathParams !== null) return { route, pathParams };
		}
		return null;
	}
	#allows(route, params) {
		this.#redirectTo = null;
		if (!route.middlewares || route.middlewares.length == 0) return true;
		return this.verifyMiddlewares(route.middlewares, params) === true;
	}
	static #mergeParams(params, pathParams) {
		return Object.keys(pathParams).length > 0
			? { ...(params && typeof params === 'object' ? params : {}), ...pathParams }
			: params;
	}
	#getPath(routename, params) {
		this.#ticket++;
		const match = this.#findRoute(routename);
		if (match == null) {
			this.#redirectTo = null;
			if (this.#notFound == null) return;
			this.#applyRouteHead(this.#notFound, params);
			return toElement(this.#notFound.component, params);
		}
		const resolvedParams = Router.#mergeParams(params, match.pathParams);
		if (!this.#allows(match.route, resolvedParams)) return false;
		this.#saveParams(routename, resolvedParams);
		if (typeof match.route.load !== 'function') return this.#show(match.route, resolvedParams);

		const preloaded = this.#preloaded;
		this.#preloaded = null;
		if (preloaded?.path === routename) {
			return this.#show(match.route, { ...resolvedParams, data: preloaded.data });
		}
		this.#loadThenShow(match.route, resolvedParams);
		return PENDING;
	}
	#show(route, props) {
		this.#applyRouteHead(route, props);
		return toElement(route.component, props);
	}
	#loadThenShow(route, params) {
		const ticket = this.#ticket;
		const url = window.location.pathname + window.location.search;
		Promise.resolve()
			.then(() => route.load({
				params: params ?? {}, url, request: null,
				// the same call works on the server, where it carries the cookie
				fetch: (input, init) => globalThis.fetch(input, init)
			}))
			.then(data => {
				if (ticket !== this.#ticket) return;
				this.#stateTarget.value = this.#show(route, { ...params, data });
			})
			.catch(error => {
				if (ticket === this.#ticket) Jetz.reportError(error, { source: 'load', path: url });
			});
	}
	/**
	 * Hands the router data that was already loaded for `url`, so the route's
	 * load() is skipped the next time it is shown.
	 */
	preload(url, data) {
		this.#preloaded = { path: this.#pathOf(url), data };
		return this;
	}
	#pathOf(url) {
		return this.#fixRoutename(new URL(url, 'http://localhost').pathname);
	}
	#headEntries(route, params) {
		if (typeof route?.head !== 'function') return [];
		const content = route.head(params);
		return (Array.isArray(content) ? content.flat(Infinity) : [content])
			.filter(entry => entry instanceof JetzElement || entry instanceof HTMLElement);
	}
	/**
	 * Matches a URL without touching the page, history or storage, for server
	 * rendering. Middleware runs, so call it once per request. The URL's
	 * fragment is ignored: a server never receives it.
	 */
	resolve(url) {
		const { route: target, ...found } = this.#matched?.url === url ? this.#matched : this.match(url);
		this.#matched = null;
		const result = { component: null, params: found.params, head: [], status: found.status, redirect: found.redirect };
		if (target == null || result.status === 403 || result.redirect != null) return result;

		let props = result.params;
		if (this.#preloaded?.path === this.#pathOf(url)) {
			props = { ...props, data: this.#preloaded.data };
			this.#preloaded = null;
		}
		result.head = this.#headEntries(target, props);
		result.component = toElement(target.component, props);
		return result;
	}
	/**
	 * Which route answers `url`, and whether its middleware lets it through,
	 * without building the component. A following resolve() of the same URL
	 * reuses the answer, so middleware runs once.
	 */
	match(url, { request = null } = {}) {
		const match = this.#findRoute(this.#pathOf(url));
		const result = { url, route: match?.route ?? null, params: null, status: 200, redirect: null };
		if (match == null) {
			result.status = 404;
			result.route = this.#notFound;
		} else {
			result.params = Router.#mergeParams(null, match.pathParams);
			this.#request = request;
			let allowed;
			try {
				allowed = this.#allows(match.route, result.params);
			} finally {
				this.#request = null;
			}
			if (!allowed) {
				result.redirect = this.#redirectTo;
				result.status = result.redirect == null ? 403 : 302;
				this.#redirectTo = null;
			}
		}
		this.#matched = result;
		return result;
	}
	/** @internal Lets `Jetz.$route.browser()` serve a resolved route on the server. */
	installStatic(resolution) {
		this.#stateTarget = stateOf(resolution.component ?? '');
		return this;
	}
	#matchPath(routePath, targetPath) {
		const routeSegments = this.#fixRoutename(routePath).split('/').filter(Boolean);
		const targetSegments = this.#fixRoutename(targetPath).split('/').filter(Boolean);
		if (routeSegments.length !== targetSegments.length) return null;

		const params = {};
		for (let index = 0; index < routeSegments.length; index++) {
			const routeSegment = routeSegments[index];
			const targetSegment = targetSegments[index];
			if (routeSegment.startsWith(':') && routeSegment.length > 1) {
				try {
					params[routeSegment.slice(1)] = decodeURIComponent(targetSegment);
				} catch {
					return null;
				}
			} else if (routeSegment !== targetSegment) {
				return null;
			}
		}
		return params;
	}
	#applyRouteHead(route, params) {
		this.#routeHeadNodes.forEach(node => node.remove());
		this.#routeHeadNodes = [];
		document.title = this.#defaultTitle;
		this.#headEntries(route, params).forEach(entry => {
			let node = entry;
			if (entry instanceof JetzElement) {
				entry.render();
				node = entry.getElement();
			}
			if (node?.tagName?.toLowerCase() === 'title') {
				document.title = node.textContent ?? '';
				return;
			}
			document.head.append(node);
			this.#routeHeadNodes.push(node);
		});
	}
	verifyMiddlewares(middlewares, params) {
		let _next = false;
		for (const middleware of middlewares) {
			const isClass = typeof middleware === 'function' && middleware.prototype instanceof Middleware;
			const instance = isClass ? new middleware() : (middleware instanceof Middleware ? middleware : null);
			if (instance == null) continue;
			instance.redirectTo = null;
			instance.request = this.#request;
			_next = instance.next(params, function () {
				return true;
			});
			// an instance may be shared by every request: do not let it keep this one
			instance.request = null;
			// stop at the first middleware that denies navigation
			if (_next !== true) {
				this.#redirectTo = instance.redirectTo;
				return false;
			}
		}
		return _next;
	}
	#navigate(routename, params) {
		routename = this.#fixRoutename(routename);
		let targetComponent = this.#getPath(routename, params);
		if (targetComponent === PENDING) {
			this.#redirects = 0;
			return;
		}
		if (this.#redirectTo != null) {
			const target = this.#takeRedirect();
			if (target != null) {
				window.history.replaceState('', '', target);
				this.#navigate(target, null);
			}
			return;
		}
		this.#redirects = 0;
		if (targetComponent) {
			this.#stateTarget.value = targetComponent;
		} else {
			console.warn(`Jetz Router: route "${routename}" not resolved (not found or blocked by middleware)`);
		}
	}
	// REQUIRED
	install(context) {
		context[this.#varname] = this;
		if ('navigation' in window) {
			this.#navigationObserver = window.navigation;
		}
		this.#defaultTitle = document.title;
		// a prerendered page already carries this route's head: replace, not repeat
		document.head.querySelectorAll('[data-jetz-head]').forEach(node => node.remove());
		this.#setDefaultPage();
		this.#initialNavigateListener();
	}
}
function toElement(component, params = null) {
	if (component instanceof JetzElement) return component;
	if (component instanceof Component || typeof component === 'function') {
		return renderComponent(component, params);
	}
	return component;
}


export function route(path, componentOrOptions, middlewares = []) {
	if (componentOrOptions != null && typeof componentOrOptions === 'object' &&
		Object.prototype.hasOwnProperty.call(componentOrOptions, 'component')) {
		return {
			path,
			component: componentOrOptions.component,
			middlewares: componentOrOptions.middlewares ?? [],
			head: componentOrOptions.head,
			load: componentOrOptions.load,
			ssr: componentOrOptions.ssr
		};
	}
	return {
		path,
		component: componentOrOptions,
		middlewares
	}
}

/** Groups child routes under a path prefix and inherited middleware. */
export function group(path, { middlewares = [], routes = [] } = {}) {
	return { kind: 'group', path, middlewares, routes };
}

export function link(routename, element, params = null) {
	// without an href a link is neither focusable nor crawlable; the element may
	// not be rendered yet, so this is applied when it is
	element.append(new Href(routename));
	return element.on('click', e => {
		if (opensElsewhere(e)) return;
		e.preventDefault();
		Jetz.$route.to(routename, params)
	})
}

/** A modified or non-primary click asks the browser for a new tab or window. */
function opensElsewhere(e) {
	return e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button > 0;
}

/** Gives an anchor the address its router link leads to. */
function setHref(element, name) {
	const node = element?.getElement();
	if (node?.tagName === 'A' && !node.hasAttribute('href') && typeof name === 'string') {
		node.setAttribute('href', /^[#/]/.test(name) ? name : `/${name}`);
	}
}

class Href extends JetzArgument {
	constructor(routename) {
		super();
		this.routename = routename;
	}
	onAssigned() {
		setHref(this.element, this.routename);
	}
}

class Link extends JetzArgument {
	routename;
	params = null;
	constructor(routename, params = null) {
		super();
		this.routename = routename;
		this.params = params;
	}
	onAssigned() {
		if (this.element == null) return;
		setHref(this.element, this.routename);
		this.element.on('click', e => {
			if (opensElsewhere(e)) return;
			e.preventDefault();
			Jetz.$route.to(this.routename, this.params);
		});
	}
}

export function asLink(routeName, params = null) {
	return new Link(routeName, params);
}

export let asBackLink = {
	onclick(e) {
		e.preventDefault();
		Jetz.$route.back();
	}
}
export function redirect(url) {
	// a script-bearing URL would execute in the page instead of navigating
	const scheme = String(url ?? '').replace(/[\u0000-\u001F\u007F\s]+/g, '');
	if (/^(?:javascript:|vbscript:|data:text\/html)/i.test(scheme) && !Jetz.allowUnsafeUrls) {
		console.warn('Jetz router: redirect() blocked an unsafe URL.');
		return;
	}
	window.location.href = url;
}
