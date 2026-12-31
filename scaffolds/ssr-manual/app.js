// Imported by both the server and the browser.
import { listOf, loop, stateOf } from '@daevsoft/jetz';
import { button, div, h1, li, ul } from '@daevsoft/jetz/ui';

export function App(data) {
    // create state inside the function, so two requests never share it
    const count = stateOf(0);
    const items = listOf(...data.items);

    return div(
        h1(data.title),
        ul(loop(items, item => li(item))),
        button({ type: 'button', onclick: () => count.value++ }, 'Clicked ', count)
    );
}
