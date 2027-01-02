import { Component, stateOf } from "../../lib/jetz.js";
import { button, css, div, h2, p, span } from "../../lib/jetz-ui.js";
import { codeBlock, lesson, lessonExample } from "./docs-layout.js";

export class DocsQuickStart extends Component {
    render() {
        const count = stateOf(0);

        return lesson("/docs/quick-start", "Getting started", "Start with a tiny app",
            "Follow the example to create a value, show it on the page, and change it with a button. Jetz updates the displayed count for you.",
            div(css`mb-6 grid gap-4`,
                h2(css`text-xl font-semibold text-white`, "1. Create a project"),
                codeBlock('mkdir my-app\ncd my-app\nnpm init -y\nnpm install @daevsoft/jetz\nnpm install -D vite', "bash", "Terminal"),
                h2(css`mt-4 text-xl font-semibold text-white`, "2. Add the page"),
                codeBlock('<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8">\n    <title>My Jetz app</title>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/main.js"></script>\n  </body>\n</html>', "xml", "index.html", "HTML"),
                h2(css`mt-4 text-xl font-semibold text-white`, "3. Write main.js"),
                p(css`text-sm leading-6 text-zinc-400`, "Copy the example below into main.js, then run npx vite and open the address it prints.")
            ),
            lessonExample(
                'import { Jetz, stateOf } from "@daevsoft/jetz";\n' +
                'import { button, div, h2, p } from "@daevsoft/jetz/ui";\n\n' +
                'const count = stateOf(0);\n\n' +
                'Jetz.mount(\n' +
                '  div(\n' +
                '    h2("A counter"),\n' +
                '    p("Clicks: ", count),\n' +
                '    button("Increment", {\n' +
                '      onclick: () => count.value++\n' +
                '    })\n' +
                '  ),\n' +
                '  "#app"\n' +
                ');',
                div(css`w-full max-w-sm rounded-xl border border-zinc-700 bg-[#09090b] p-5`,
                    span(css`text-xs font-semibold uppercase tracking-wider text-emerald-400`, "Reactive counter"),
                    h2(css`mt-3 text-xl font-semibold text-white`, "A counter"),
                    p(css`mt-1 text-sm text-zinc-300`, "Clicks: ", count),
                    button({
                        type: "button",
                        onclick: () => { count.value++; },
                    }, css`mt-4 rounded-lg bg-emerald-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-300`, "Increment")
                ),
                "stateOf(0) stores the starting count. The p() element displays that State, and the button's onclick function increases it when clicked. Jetz.mount() creates the page inside the #app element."
            )
        );
    }
}
