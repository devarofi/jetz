import { rememberOf, stateOf } from "../../lib/jetz.js";
import "../../demo.css";
import { button, css, div, h1, id, inputText, main, p, text } from "../../lib/jetz-ui.js";

let count = rememberOf(0);
let count2 = rememberOf(0);
let myName = rememberOf({
    firstname: ""
});

export let counter = main(css`demo-card`,
    h1("Counter"),
    p("Both counts and the name are saved in this browser."),
    div( id`text-counter`, text`Count : ${count} and ${count2}`),
    button('Add to both counts', {
        onclick(){
            count.value++;
            count2.value += 2;
        }
    }),
    inputText({
        bind: myName.firstname,
        placeholder: "Your first name",
        "aria-label": "Your first name"
    }),
    p("Hello, ", myName.firstname)
);