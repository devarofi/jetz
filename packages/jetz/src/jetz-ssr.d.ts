import type { Component, JetzElement } from './jetz.js';
import type { Router, RouteInput } from './jetz-router.js';

export interface AppOptions {
	routes: RouteInput[];
	/** Render pages on the server. A route's own `ssr` overrides it. */
	ssr?: boolean;
	/** The frame around the routed page; show the page with `Jetz.$route.browser()`. */
	shell?: (() => JetzElement) | (new () => Component);
	/** Shown when no route matches. */
	notFound?: any;
	/** Id of the element the app lives in. */
	target?: string;
	/** Title of pages whose route sets none. */
	title?: string;
	/** Address of the favicon, such as `/icon.png` in `public/`. */
	icon?: string;
	/** Meta tags by name; keys starting with `og:` become properties. */
	meta?: Record<string, string>;
	/** The document's language. Defaults to `en`. */
	lang?: string;
}

export interface JetzApp {
	ssr: boolean;
	shell: (() => JetzElement) | (new () => Component);
	target: string;
	title?: string;
	icon?: string;
	meta: Record<string, string>;
	lang: string;
	createRouter(): Router;
	start(): Router;
}

/** Defines an app, and starts it when the page has the target element. */
export declare function defineApp(options: AppOptions): JetzApp;

export declare const DATA_ID: string;
