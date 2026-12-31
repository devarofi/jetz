#!/usr/bin/env node
import { serve } from './jetz-ssr-server.js';

const [entry = 'app.js', ...rest] = process.argv.slice(2);
const flag = name => rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined;
const port = Number(flag('--port') || process.env.PORT || 3000);
const origin = flag('--origin') || process.env.ORIGIN;

const server = await serve({ entry, port, origin });
console.log(`Jetz SSR: http://localhost:${server.address().port}`);
