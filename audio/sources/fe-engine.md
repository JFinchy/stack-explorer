# Frontend: Browser rendering engine

> Audio id: `fe-engine`. Save the NotebookLM audio as `audio/fe-engine.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on inside the browser: HTML and CSS are parsed side by side, meet in the render tree, and become pixels. Then JavaScript makes the page interactive.

## Browser rendering engine

Inside the browser: HTML and CSS are parsed side by side, meet in the render tree, and become pixels. Then JavaScript makes the page interactive.

**Interactive widget: Critical rendering path and Core Web Vitals.** Turn on common mistakes and watch where the pipeline stalls and how LCP, INP and CLS move (illustrative numbers).

**Warnings the page shows for some combinations:**
- Client-side rendering sends crawlers an empty page. Google renders JavaScript later in a separate queue, and many other crawlers and link-preview bots never run it. Use SSR or SSG for pages that must be found.
- Third-party tags compete with your code for the browser's single JavaScript thread. Load them with async or defer, after the page is interactive, or move them to a Web Worker.

### Hydration

The step where JavaScript takes over HTML the server already sent. The page looks finished, but buttons only start working once hydration attaches their event handlers.

**Why it exists:** Server rendering shows content fast and gives crawlers real HTML, but that HTML is inert. Hydration re-runs the components in the browser, matches them to the existing HTML, and wires up clicks and state, without rebuilding the page from scratch.

**Analogy:** A shop fitted out overnight: the shelves and signs are all in place when you arrive, but the tills only work once the staff turn up and switch them on.

**Gotchas:**
- Hydration mismatch: if the browser renders different HTML than the server (dates, random ids, window checks), React warns and may re-render that part from scratch. Use useId for ids and move browser-only values into useEffect.
- The uncanny valley: the page looks ready but ignores clicks until hydration finishes. Heavy hydration on a slow phone shows up as poor INP and rage clicks.
- Hydration downloads and runs the code for every component on the page, even purely static ones. Islands and React Server Components cut this by hydrating only what is interactive.
- Browser extensions that edit the DOM before hydration (translators, password managers) can cause mismatch warnings you cannot reproduce locally.

**Standard or tool:** Framework feature (React hydrateRoot, Vue createSSRApp, Svelte hydrate, Astro islands). Not a web standard: each framework implements it. Declarative Shadow DOM is the closest browser-level primitive for server-rendered components.

### HTML (parsing) (HTML)

The browser reads the HTML text, breaks it into tags and builds a structured page out of it as it streams in. It stops and waits whenever it meets a normal script tag.

**Why it exists:** Raw text is not something a browser can draw. Parsing turns it into a tree it can style, measure and script, and doing it while the file is still downloading means the page can appear before the download ends.

**Analogy:** Reading a recipe aloud one line at a time and writing each step into a checklist as you go, pausing whenever a line says "first go and fetch this ingredient".

**Gotchas:**
- A classic <script src> without async or defer blocks the parser: nothing after it is parsed until it downloads and runs. Use defer for your own scripts.
- Script after a stylesheet waits for the CSS too, because the script might read styles. Slow CSS can therefore delay scripts and the DOM.
- HTML parsing is forgiving: unclosed or misnested tags are silently repaired, so a typo can quietly change the DOM structure and produce odd layouts rather than errors.
- Missing <!doctype html> triggers quirks mode, which changes layout rules. A missing charset can cause mojibake (broken characters).
- document.write() in a script can block parsing and is discouraged; Chrome may block it for slow connections.

**Standard or tool:** HTML Living Standard (WHATWG): parsing. The parsing algorithm, including error recovery, is fully specified, so all modern browsers build the same tree from the same bad HTML.

### CSS (selectors, box sizing) (CSS)

Style rules are downloaded and parsed alongside the HTML. The browser will not paint anything until it has the CSS, because otherwise the page would flash unstyled.

**Why it exists:** Separating style from structure lets one stylesheet restyle thousands of pages. The cascade and specificity decide which rule wins when several match the same element, and box-sizing decides how width is counted.

**Analogy:** A dress code applied to a crowd: many rules may apply to one person, and a clear precedence order decides which one wins.

**Gotchas:**
- CSS in the <head> is render-blocking: the browser will not paint until it is downloaded and parsed. Inline critical CSS, keep the rest small, and avoid chains of @import (each one is a serial request).
- Content-box is the default, so width: 300px plus padding and border is wider than 300px and overflows. Setting box-sizing: border-box globally avoids this.
- Specificity wars: a more specific selector or !important beats your rule even if yours comes later. The DevTools Styles pane shows struck-through losing rules.
- A 404 for the stylesheet fails silently: the page renders unstyled with only a console and network error. Check the Network panel when styles are missing.
- Overly complex descendant selectors cost matching time on large DOMs; keep them short and flat.

**Standard or tool:** CSS specifications (W3C CSS WG): Selectors, Cascade and Inheritance (incl. @layer), Box Sizing. Cascade layers (@layer) are Baseline since 2022. Individual modules advance at different speeds, so check MDN's compatibility tables for newer features.

### DOM tree (DOM)

The browser's live, in-memory family tree of the page: every tag becomes a node with parents, children and attributes. JavaScript reads and changes the page by editing this tree.

**Why it exists:** Text cannot be edited safely while the page is running. A tree of objects can be searched, modified and observed, and the browser re-renders when it changes.

**Analogy:** An org chart of the page: every box reports to a parent, and changing the chart changes what the company looks like.

**Gotchas:**
- View Source shows the HTML sent; the Elements panel shows the live DOM after JavaScript and parser repairs. They often differ, and for CSR apps the source is nearly empty.
- Huge DOMs (thousands of nodes) slow style calculation, layout and memory use. Lighthouse flags an excessive DOM size; virtualise long lists.
- Setting innerHTML with user text creates cross-site scripting (XSS) holes. Use textContent or a sanitiser.
- Detached nodes still referenced by JavaScript are not freed, a common cause of memory leaks in single-page apps.
- Duplicate ids are tolerated by the parser, but getElementById returns only the first; this breaks labels, anchors and ARIA references.

**Standard or tool:** DOM Living Standard (WHATWG). Stable and universally implemented. Shadow DOM (part of the DOM and HTML standards) gives components encapsulated subtrees.

### CSSOM (CSS Object Model) (CSSOM)

The browser's tree of every style rule, plus for each element the final, computed values after all rules, inheritance and defaults have been resolved.

**Why it exists:** Many rules can target one element, and relative values like em, % and inherit must become real values before anything can be measured. The CSSOM does that resolution, so layout has concrete numbers to work with.

**Analogy:** A final exam grade: lots of coursework (rules) feeds in, but what goes on the transcript is one resolved result per subject.

**Gotchas:**
- getComputedStyle returns resolved values and can force the browser to recalculate styles immediately; mixing it with writes in a loop is a performance trap.
- Cross-origin stylesheets throw a SecurityError ("Cannot access rules") when you read cssRules without CORS.
- Inline style writes, a class change on a high ancestor, or a variable change near the root can invalidate many elements and trigger a wide style recalculation.
- Computed values are not what you wrote: shorthand and relative units are expanded, and pseudo-classes like :hover change them at runtime.

**Standard or tool:** CSS Object Model (CSSOM) specification (W3C CSS WG). Core parts (CSSStyleSheet, cssRules, getComputedStyle) are universal. Constructable stylesheets are Baseline in modern browsers.

### Render tree

The DOM and the styles meet here. The browser keeps only what will actually show, each element paired with its final styles, and leaves out things like display: none.

**Why it exists:** Neither the DOM (structure) nor the CSSOM (styles) is enough to draw. Combining them gives layout a single list of visible boxes to measure. Hidden elements are skipped so no work is spent on them.

**Analogy:** A film shooting script made from the story and the costume notes together, with scenes cut from the film left out.

**Gotchas:**
- display: none removes an element from the render tree, but visibility: hidden and opacity: 0 keep it, still taking space.
- The render tree is not the DOM: pseudo-elements like ::before and ::after appear in it, and <head> and display: none elements do not.
- Toggling display on large subtrees rebuilds part of the tree, then reruns layout and paint. Prefer class toggles with transform/opacity for animations.
- Engines call it by different names (Chrome: layout tree, Firefox: frame tree). The "render tree" is a teaching term for the same stage, not an API you can query.

**Standard or tool:** Browser-engine concept (not named in a spec); CSS Display Module defines which elements generate boxes. Teaching model. Blink, WebKit and Gecko each have their own internal structures, and these differ in detail.

### Layout (reflow) (Layout)

The browser works out the exact size and position of every box on the page. If anything changes size or position later, it has to recalculate, which is called reflow.

**Why it exists:** Styles say things like "50% wide" or "below the heading", but drawing needs pixel coordinates. Layout turns the rules into real numbers for the current window size and fonts.

**Analogy:** An architect turning a sketch into measured floor plans: moving one wall means redrawing the plans for every room that touches it.

**Gotchas:**
- Layout thrashing: alternating reads (offsetHeight, getBoundingClientRect) and writes forces a synchronous layout on every loop turn. DevTools shows "Forced reflow" warnings in the Performance panel.
- Layout shift (CLS): images without width and height, late-loading fonts and injected banners move content after the first paint. Reserve space with width/height, aspect-ratio or min-height.
- Animating width, height, top or left triggers layout every frame. Animate transform and opacity instead.
- Layout cost grows with the number of affected elements; a change near the top of a huge DOM can reflow almost everything. CSS containment (contain) limits the blast radius.

**Standard or tool:** CSS layout modules (CSS Display, Flexbox, Grid, Box Model); Layout Instability API for CLS. Layout is implementation-defined within the spec rules. CLS is measured through the Layout Instability API and is one of the Core Web Vitals.

### Paint

The browser records what to draw: backgrounds, borders, text and images, in the right order. It splits them into layers and turns the instructions into pixels.

**Why it exists:** Once everything has a position, the browser must decide the drawing order (stacking) and produce actual colours. Painting into separate layers means a change in one layer does not force a repaint of everything else.

**Analogy:** A painter working on transparent sheets: backgrounds on one, text on another, so changing one sheet does not mean repainting the others.

**Gotchas:**
- Large blurs, shadows and filters are costly to paint, particularly when they animate or cover big areas. They make scrolling and animation janky on low-end phones.
- Painting a huge area (full-screen backgrounds, giant images) takes longer. Use appropriately sized images and avoid unnecessary full-page overlays.
- Changing color or background triggers repaint but not layout, which is cheaper than changing width, but still not free.
- content-visibility: auto without contain-intrinsic-size makes the scrollbar jump as sections render.

**Standard or tool:** CSS Painting and Backgrounds specs; CSS Containment (content-visibility). Paint is an engine stage, not an API. content-visibility: auto is Baseline across modern browsers (Safari added support in 2024).

### Composite

The graphics card stacks the painted layers into the final image on screen. Moving, fading or scaling a whole layer can be done here without redoing layout or paint, which is why those animations are smooth.

**Why it exists:** The GPU is very good at moving and blending existing images. Doing animation there keeps frames at 60 or more per second even when the main thread is busy.

**Analogy:** Sliding transparent sheets around on an overhead projector: moving a sheet does not require redrawing what is on it.

**Gotchas:**
- Animating width, height, top, left or margin triggers layout and paint each frame. Animate transform and opacity to stay on the compositor.
- will-change on many elements creates many layers and wastes GPU memory, and can make things worse. Apply only just before an animation, and remove it afterwards.
- Too many layers on a mobile device can cause memory pressure and flickering; check the Layers panel in DevTools.
- document.startViewTransition does not exist in every browser, so feature-detect before calling it (if (document.startViewTransition)). Cross-document @view-transition is not yet fully supported in Firefox.
- Respect prefers-reduced-motion: large animations can trigger motion sickness.

**Standard or tool:** CSS Transforms, CSS Animations, CSS View Transitions Module Level 1 and 2. Same-document view transitions are Baseline (all major browsers since October 2025). Cross-document (@view-transition) works in Chromium and Safari 18.2+, but not yet fully in Firefox.

### JavaScript event loop (Event loop)

JavaScript on the page runs one task at a time on the main thread. The event loop picks the next job (a click, a timer, a network reply) and runs it to completion. The browser can only redraw between tasks.

**Why it exists:** One thread keeps scripting simple, with no locks and no data races on the DOM. The price is that any long-running task freezes clicks, scrolling and drawing until it finishes.

**Analogy:** A single cashier serving a queue: each customer gets served fully before the next, so one person with a huge order makes everyone wait.

**Gotchas:**
- A task longer than 50 ms is a long task. While it runs, clicks and scrolling are not handled, which shows up as poor INP (aim for 200 ms or less at the 75th percentile).
- Microtasks (promises, queueMicrotask) run to completion before the browser can render. An endless microtask chain freezes the page just like a loop.
- setTimeout(fn, 0) is not instant: it is clamped (nested timers get a minimum delay) and background tabs are throttled heavily.
- scheduler.yield() is not available in every browser, so feature-detect it and keep a setTimeout fallback.
- Use requestAnimationFrame for visual updates and requestIdleCallback only for non-urgent work; the latter is not supported in Safari.

**Standard or tool:** HTML Living Standard: event loop processing model; Scheduler API; Long Tasks and Event Timing APIs. The event loop is fully specified in HTML. scheduler.yield() shipped in Chromium and has landed in some other engines; check support before relying on it. INP is a Core Web Vital.

### React Fiber and Virtual DOM (React Fiber)

React keeps a lightweight copy of the page in memory. When state changes it works out what changed (a diff), then updates only those real DOM parts. Fiber lets it split the work into small chunks.

**Why it exists:** Updating the real DOM by hand across a complex UI is error-prone and slow. Declaring what the UI should look like and letting React find the minimal change is simpler, and Fiber's chunked rendering keeps urgent updates such as typing responsive.

**Analogy:** An editor comparing two drafts and marking only the sentences that differ, instead of retyping the whole document.

**Gotchas:**
- Using array index as a key on a list that can reorder or insert causes wrong state to stick to the wrong rows and extra DOM work. Use a stable id.
- Render must be pure: side effects during render (mutations, fetches, Math.random in output) misbehave because React can run or discard renders more than once, including twice in Strict Mode in development.
- "Too many re-renders" error: calling setState directly in the body of a component creates an infinite loop; set state in an event handler or effect.
- The virtual DOM is not magic: it has its own cost, and unnecessary re-renders of big subtrees still hurt. Measure with the React DevTools Profiler before adding memoization.
- The React Compiler only helps code that follows the Rules of React. Components that mutate props or state may be skipped or behave differently.

**Standard or tool:** React (library); React Fiber architecture; React Compiler. Not a web standard: a library. React 19 is current stable; the React Compiler reached a stable 1.0 release in 2025 (check the React blog for the latest status).

### Web Workers

Background threads for JavaScript. A worker runs heavy code without freezing the page, and talks to the main thread by sending messages. It cannot touch the DOM.

**Why it exists:** The main thread must stay free to respond to clicks and draw frames. Moving heavy computing (parsing, image processing, search indexing) to a worker keeps the interface smooth.

**Analogy:** A back-office team: the front desk keeps serving customers while they crunch the paperwork and send back a note when done.

**Gotchas:**
- Workers have no access to the DOM, document or window. Referencing them throws a ReferenceError; use self, and send results back for the main thread to apply.
- postMessage copies data with structured clone, which is slow for big objects. Use transferable objects (ArrayBuffer) or SharedArrayBuffer, which needs cross-origin isolation headers (COOP and COEP).
- A worker script must follow same-origin rules; a cross-origin URL fails with a SecurityError. Bundlers need the new URL(..., import.meta.url) pattern to bundle them.
- Each worker has startup and memory cost. Reuse one or a small pool instead of creating one per task, and call terminate() when finished.
- Uncaught errors inside a worker do not crash the page; they surface only through the error event, so it is easy to miss them.

**Standard or tool:** HTML Living Standard: Web Workers (dedicated, shared; Service Workers are a separate spec). Baseline for many years. Module workers are supported in all current major browsers.

### Wasm

WebAssembly (Wasm) is a compact, pre-compiled format that lets code written in Rust or C++ run in the browser, beside JavaScript and in the same security sandbox. It suits heavy number crunching, not building pages.

**Why it exists:** JavaScript is text that the engine has to parse and then optimize while it runs. Wasm arrives already compiled to a low-level form, so CPU-heavy work (codecs, image editing, cryptography, CAD, games) runs at a steadier speed, and existing native libraries can run on the web without a rewrite.

**Analogy:** A specialist contractor: brought in for the heavy job with their own tools, while your usual staff (JavaScript) still deal with customers.

**Gotchas:**
- Wasm is not automatically faster. The engine already optimizes hot JavaScript well, and many small calls or string copies across the boundary can cancel the gain. Measure both.
- instantiateStreaming rejects with a TypeError if the server does not send Content-Type: application/wasm, and a 404 on the .wasm file fails the same way.
- A strict Content-Security-Policy blocks compilation with a CompileError unless script-src includes 'wasm-unsafe-eval'.
- Wasm cannot touch the DOM directly; it goes through JavaScript. A long Wasm call on the main thread freezes the page and hurts INP, so run heavy work in a Web Worker.
- Threads need SharedArrayBuffer, which only works on cross-origin isolated pages (COOP and COEP headers). Languages that bring their own runtime, such as Go or .NET, add a large download.

**Standard or tool:** W3C WebAssembly specification. Supported in all current major browsers. It also runs outside the browser, for example on some edge platforms and server runtimes.

### Accessibility tree (A11y tree)

A simplified version of the page that the browser builds for assistive technology. It lists each meaningful element with its role (button, link), its name and its state. Screen readers and some AI agents read this instead of the pixels.

**Why it exists:** Visual layout means nothing to a blind user or a program. The browser derives a semantic tree from the DOM and styles so tools can ask what is on the page, what each part is called and what can be done with it.

**Analogy:** A building directory in the lobby: it lists who is where and what each door does, without describing the paint colours.

**Gotchas:**
- Unlabelled controls: an icon button without text or aria-label has no accessible name, so a screen reader or an agent hears only "button". Lighthouse and axe flag this.
- A clickable <div> has no role or keyboard support. Use native <button> and <a>; ARIA adds meaning but not behaviour.
- aria-hidden="true" on a focusable element removes it from the tree but leaves it in the tab order, which confuses screen reader users.
- The "Accessibility Object Model" JavaScript API proposals (such as computedRole and computedName) are mostly unshipped or still experimental. Rely on DevTools, testing libraries (getByRole) and platform screen readers, not on a script API.
- Which tree an AI agent reads depends on the agent: some read screenshots, some the DOM, some the accessibility tree. Good semantics help in all these cases, but there is no guarantee.

**Standard or tool:** WAI-ARIA, Core-AAM, HTML-AAM (W3C); Accessibility Object Model (WICG proposal). The accessibility tree is implemented by every browser but exposed to assistive tech through platform APIs, not to scripts. The AOM JavaScript API is a proposal, not a standard.
