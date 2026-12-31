#!/usr/bin/env node
import { serve } from './jetz-ssr-server.js';

const [entry = 'app.js', ...rest] = process.argv.slice(2);
const port = Number(rest[rest.indexOf('--port') + 1] && rest.includes('--port')
	? rest[rest.indexOf('--port') + 1]
	: process.env.PORT ?? 3000);

const server = await serve({ entry, port });
console.log(`Jetz SSR: http://localhost:${server.address().port}`);
