// 顯示／畫面上的元素 (docs/MODULES.md, issue 584): the one way to find something on the page. The rest of src/ asks
// here by id or selector and never goes to `document` itself, so what is on the screen has one door.
/** The element with this id (null when the page has none). */
export const el = (document, id) => document.getElementById(id);
/** The first element matching the selector. */
export const one = (document, selector) => document.querySelector(selector);
/** Every element matching the selector, as an array. */
export const all = (document, selector) => [...document.querySelectorAll(selector)];
