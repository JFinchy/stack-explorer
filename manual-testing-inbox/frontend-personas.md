# Frontend tab: visitor personas and the rendering pipeline

Branch: `triggerfish`
Files changed: `js/catalog/structure-frontend.js`, `js/catalog/content/fe-*.js`, `js/app/frontend.js`, `js/engine/flow.js`

## What to verify

The Frontend tab animates a page from build to screen, and each visitor (Human, SEO bot, DDoS bot, AI agent) takes a different route. The automated suites check the event order and timing; a person needs to judge whether the parallel HTML/CSS lanes and the turnarounds actually read clearly.

## Steps

1. Open `index.html#frontend`.
2. With **Human visitor** selected, press **▶ Play**. In order: an orange build pass through the "Build and bundle" band (first visit only), a white DNS loop, the request down through WAF → Edge middleware → CDN → Security headers → Server-side rendering, then a teal pulse that splits into **HTML → DOM tree** and **CSS → CSSOM** side by side, which meet at **Render tree** and continue to Hydration.
3. Tick **Follow the request** and play again; the page should scroll to keep the pulse visible.
4. Click **Search crawler (SEO bot)**: it fetches robots.txt and sitemap.xml first, then reads metadata, OpenGraph and JSON-LD. Set **Rendering** to CSR: a warning appears and the DOM label says the content is empty.
5. Click **Attack bot (DDoS flood)**: the request turns around at **WAF and rate limiter** with 429. Change **Scenario** to the 403 and the cache-hit options.
6. Click **Browser AI agent**: llms.txt, then the accessibility tree and WebMCP.
7. In **Data and backend bridge**, click **Jump to Infrastructure**: you land on the Infrastructure tab's middle layer.
8. Turn **Motion** off: static arrows show the current persona's route, labels do not cover each other, and **The route, step by step** lists every step in words (build, side trips, request, return, rendering with the parallel DOM/CSSOM step).
9. With a screen reader (VoiceOver: Cmd+F5), tick a mistake in **Critical rendering path and Core Web Vitals**: the new LCP / INP / CLS values and grades are announced.

## Pass criteria

Each persona's route is visibly different; the HTML and CSS lanes move at the same time and join at the render tree; turnarounds are labelled with their status; no console errors.
