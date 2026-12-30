import type { Component, JetzElement } from './jetz.js';
import type { Router } from './jetz-router.js';

export interface RenderOptions {
	/** Passed to `createApp`. */
	data?: any;
	/** The requested URL. Required with `router`. */
	url?: string;
	/** Returns a new Router for this render. */
	router?: () => Router;
	/** Leave the markers `Jetz.hydrate()` reads. */
	hydratable?: boolean;
	/** Receives errors the reactive core catches during the render. */
	onError?: (error: unknown, info: Record<string, unknown>) => void;
}

export interface RenderResult {
	html: string;
	/** The route's head and what the render added to `document.head`. */
	head: string;
	status: 200 | 302 | 403 | 404;
	redirect: string | null;
}

export declare function renderToString(
	createApp: ((data?: any) => JetzElement) | (new () => Component),
	options?: RenderOptions
): RenderResult;

export declare function serialize(data: unknown): string;

export declare function renderDocument(
	template: string,
	result: { html: string; head?: string },
	options?: { target?: string }
): string;

export declare function installDom(): void;
