import { Jetz } from '@daevsoft/jetz';
import { App } from './app.js';

const data = JSON.parse(document.getElementById('jetz-data').textContent);

Jetz.hydrate(() => App(data), '#app', {
    onMismatch: info => console.warn('hydration mismatch', info)
});
