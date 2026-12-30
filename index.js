import { App } from "./src/components/App.js";
import { Router } from "./src/lib/jetz-router.js";
import { Jetz } from "./src/lib/jetz.js";
import { JetzDevtools } from "./src/lib/jetz-devtools.js";
import { find } from "./src/lib/jetz-ui.js";
import { routeWeb } from "./route/web.js";
App.displayName = "App";
let router = new Router(routeWeb)

Jetz.use(router);
Jetz.use(new JetzDevtools());
// takes over a prerendered page, and simply mounts into an empty one
Jetz.hydrate(App, find('#app'), {
    onMismatch: info => console.warn('Jetz: hydration mismatch', info)
});