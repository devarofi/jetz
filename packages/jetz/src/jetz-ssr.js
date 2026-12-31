/**
 * One file for both sides:
 *
 *   export default defineApp({ ssr: true, routes: [route('/', Home)] });
 *
 * In the browser it starts itself; `jetz-ssr app.js` serves it from Node.
 */
import { Jetz } from './jetz.js';
import { div } from './jetz-ui.js';
import { Router } from './jetz-router.js';

export const DATA_ID = 'jetz-data';

const defaultShell = () => div(Jetz.$route.browser());

export function defineApp({
	routes, ssr = false, shell = defaultShell, notFound, target = 'app', title, icon, meta = {}, lang = 'en'
}) {
	let started = null;
	const app = {
		ssr,
		shell,
		target,
		title,
		icon,
		meta,
		lang,
		createRouter() {
			const router = new Router(...routes);
			if (notFound) router.notFound(notFound);
			return router;
		},
		/** Starts in the browser; calling it again returns the same router. */
		start() {
			if (started) return started;
			const host = document.getElementById(target);
			const script = document.getElementById(DATA_ID);
			const payload = script ? JSON.parse(script.textContent) : null;
			started = app.createRouter();
			if (payload && 'data' in payload) started.preload(payload.url, payload.data);
			// the router returns to this title on a route that sets none
			if (title != null) document.title = title;
			Jetz.use(started);
			// without server markup there is nothing to take over
			if (!payload) host.replaceChildren();
			Jetz.hydrate(shell, host, {
				onMismatch: info => console.warn('Jetz: hydration mismatch', info)
			});
			return started;
		}
	};
	// a server has no target element, so importing the file there only defines it
	if (globalThis.document?.getElementById(target)) app.start();
	return app;
}
