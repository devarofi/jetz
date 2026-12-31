import type { IncomingMessage, Server, ServerResponse } from 'node:http';

export interface HandlerOptions {
	/** Path of the file whose default export is `defineApp(...)`. */
	entry: string;
	/** Static files; `public` beside the entry by default. */
	publicDir?: string;
	/** Your own HTML document, holding the app's target element and script. */
	template?: string;
	onError?: (error: unknown) => void;
}

export declare function createHandler(
	options: HandlerOptions
): Promise<(request: IncomingMessage, response: ServerResponse) => Promise<unknown>>;

export declare function serve(options: HandlerOptions & { port?: number; host?: string }): Promise<Server>;
