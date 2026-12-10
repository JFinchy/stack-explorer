# Frontend: Rendering and loading strategy

> Audio id: `fe-rendering`. Save the NotebookLM audio as `audio/fe-rendering.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on where the HTML gets built (server, build step or browser) and when each piece of JavaScript is downloaded.

## Rendering and loading strategy

Where the HTML gets built (server, build step or browser) and when each piece of JavaScript is downloaded.

**Choice on the page: Rendering.** Options: Client-side rendering (CSR), Server-side rendering (SSR), Static generation with ISR (SSG/ISR), Streaming SSR, Islands architecture.

**Choice on the page: Loading.** Options: Static import, Dynamic import (route-based), Load on visibility, Load on interaction, Preload and prefetch, PRPL pattern, Third-party script loading.

**Interactive widget: Rendering and hydration timeline.** When does the visitor see something, and when can they use it? Same page, same network, different rendering strategy (illustrative numbers).

**Warnings the page shows for some combinations:**
- Client-side rendering sends crawlers an empty page. Google renders JavaScript later in a separate queue, and many other crawlers and link-preview bots never run it. Use SSR or SSG for pages that must be found.
- Agents that drive a real browser can see client-rendered content, but agents and tools that only fetch HTML see an empty shell. Server-rendered HTML works for both.
- Client-side rendering with one big bundle: nothing appears until all the JavaScript has downloaded and run. Split the bundle by route so the first screen needs less.
- Pre-built pages are the same for every visitor. Personalize in edge middleware or in the browser after load, and never bake private data into a cached page.
- Each island hydrates on its own. State shared between islands needs a small shared store or events, not one app-wide React tree.
- The first click waits for the code to download, which can hurt INP on slow networks. Start the download on hover or focus, or prefetch when idle.
- Third-party tags compete with your code for the browser's single JavaScript thread. Load them with async or defer, after the page is interactive, or move them to a Web Worker.

### HTML head metadata (Head / meta)

The <head> of a page holds information about it rather than content: the title, a description, the character set, the preferred URL, and hints that start downloads early.

**Why it exists:** Search engines, browsers and sharing tools read the head before the body. The title and description appear in search results, the canonical URL merges duplicates, the viewport tag makes the page work on phones, and preload and preconnect hints start important downloads sooner.

**Analogy:** The label on a package: the recipient and contents are written on the outside, so handlers know what to do before it is opened.

**Gotchas:**
- Missing viewport meta makes phones render the page at desktop width, shrunk. The charset must appear early (within the first 1024 bytes), or text can show as garbled characters.
- A client-rendered app that sets the title only after JavaScript runs gives crawlers and preview bots the same generic title for every URL. Render head tags on the server.
- A wrong canonical (pointing every page to the home page) tells search engines to drop the rest. A noindex robots meta left over from staging removes the page from results.
- Preloading too many files makes them compete with each other and can slow LCP. Preload only what is needed for the first paint, and make sure the as value matches or the file is fetched twice.
- Titles and descriptions are truncated in results (roughly 60 and 160 characters, varying by device), so put the key words first.

**Standard or tool:** HTML Standard: <head> elements, Resource Hints (preload, preconnect). Stable standards. Search engines treat title, description and canonical as hints and may rewrite them.

### OpenGraph and social cards (OpenGraph)

Extra tags in the head that decide the title, image and description shown when your link is pasted into a chat or social post. Link preview bots read them without running JavaScript.

**Why it exists:** A bare link looks like spam. Facebook introduced the Open Graph protocol so any page can describe itself as a rich card, and X (Twitter) and chat apps read the same or similar tags. Preview bots fetch only the HTML, so the tags must be in it.

**Analogy:** The cover of a book in a shop window: it is what makes a passer-by stop, and it has to be printed before the book goes on display.

**Gotchas:**
- Preview bots do not run JavaScript. Tags added by client-side code are never seen, so the card stays blank or shows the wrong page.
- og:image must be an absolute https URL that the bot can fetch (not behind login or a WAF rule that returns 403). Around 1200 by 630 pixels works well, and file size limits apply.
- Platforms cache previews. After fixing tags you may need to re-scrape through the platform's debugger tool before the new card appears.
- A relative og:url or image path, or a wrong og:type, makes some platforms ignore the tag.

**Standard or tool:** Open Graph protocol (ogp.me) and X (Twitter) cards. Open Graph is a de facto standard, not formally standardized by W3C or IETF. Each platform decides what it supports.

### JSON-LD structured data (JSON-LD)

A block of JSON inside a script tag that describes the page in schema.org vocabulary (a product, an article, an event). Search engines can use it for rich results such as star ratings and prices.

**Why it exists:** Reading meaning from free-form text is guesswork. Structured data states the facts explicitly (this is a product, it costs this, it has this rating), so engines can show enhanced results and other tools can read the page reliably.

**Analogy:** A nutrition label on food packaging: the facts are in a standard format, so a machine at the checkout does not have to read the marketing text.

**Gotchas:**
- Markup must match what visitors see on the page. Marking up content that is not visible, or a fake rating, can lead to a manual action and loss of rich results.
- Invalid JSON (a trailing comma, unescaped quote) means the whole block is ignored with no visible error. Validate it in the Rich Results Test.
- Valid markup does not guarantee rich results: engines decide whether to show them, and support for some types has been reduced over time.
- Injected by JavaScript, it may be read late or not at all by crawlers that do not run scripts. Render it in the server HTML.

**Standard or tool:** JSON-LD 1.1 (W3C Recommendation) with the schema.org vocabulary. JSON-LD is a W3C standard. Which schema.org types produce rich results is decided by each search engine and changes over time.

### Client-side rendering (CSR) (CSR)

The server sends an almost empty HTML page plus JavaScript. The browser downloads the script, runs it, and builds the whole page itself.

**Why it exists:** It makes hosting trivial (static files on a CDN) and gives app-like navigation after the first load. It suits logged-in dashboards where search engines and first-paint speed matter less.

**Analogy:** Flat-pack furniture: the box arrives quickly, but nothing is usable until you have unpacked it and assembled it at home.

**As a choice:** Ship an empty HTML shell and let JavaScript build every screen in the browser.

Pros:
- Cheapest hosting: static files on a CDN, no render servers
- Fast TTFB and instant, app-like navigation after the first load
- Simple mental model: one runtime, the browser

Cons:
- Blank screen until JS downloads and runs: slow FCP and LCP
- Poor for SEO and link previews without extra work
- Performance depends on the visitor's device and network

**Best for:** Logged-in dashboards and internal tools where SEO does not matter and users stay for long sessions.

**Gotchas:**
- Crawlers and link-preview bots that do not run JavaScript see an empty page. Google renders JS in a later queue, so indexing is slower and less reliable than with server HTML.
- A blank white screen until the bundle downloads and runs. On a slow phone, FCP and LCP wait for download, parse, execution and data fetches in sequence (a request waterfall).
- Deep links return 404 on hosts with no single-page-app fallback: /settings is not a file. Configure the host to serve index.html for unknown paths (but still return real 404s for missing assets).
- An uncaught error during startup leaves the user staring at an empty <div id="root">. Add an error boundary and monitoring, since no server HTML is there as a fallback.

**Standard or tool:** Browser-only rendering (React, Vue, Svelte SPAs built with Vite or similar). Not a standard: a pattern. Still valid for authenticated apps; for public content most frameworks now default to server rendering.

### Server-side rendering (SSR) (SSR)

For each request the server builds the full HTML, fetching any data it needs, and sends a finished page. JavaScript then hydrates it so it becomes interactive.

**Why it exists:** Visitors and crawlers get real content in the first response, and pages can be personalised or always fresh. The cost is server work on every request and a slower first byte.

**Analogy:** A restaurant kitchen cooking each order fresh: the plate arrives ready to eat, but you wait longer at the counter than for something pre-made.

**As a choice:** Render the full HTML on the server for each request, then hydrate in the browser.

Pros:
- Real content in the first response: good for SEO and previews
- Can use per-request data: cookies, personalisation, fresh prices
- Earlier FCP and LCP than CSR on slow devices

Cons:
- Slower TTFB: the server works before it sends anything
- Server cost and scaling concerns on every request
- Page looks ready before hydration finishes, so early clicks can be ignored

**Best for:** Public pages that change per user or per request, such as search results, carts or news with live data.

**Gotchas:**
- Slow TTFB: the browser gets nothing until the slowest data fetch finishes. One slow API call delays the whole page unless you stream.
- 500 or 504 from the origin means the user sees an error page, not a partial app. Server errors during render need a fallback and alerting.
- Hydration mismatch warnings when server and browser output differ (dates, random ids, window checks).
- Every request costs compute, so a traffic spike hits your servers directly. Cache at the CDN with Cache-Control or s-maxage where the page is not personalised, and never cache pages that contain private data.

**Standard or tool:** Framework feature (Next.js, Remix/React Router, Nuxt, SvelteKit, Angular SSR). Not a web standard. React exposes it through renderToString and the streaming APIs; each framework wraps it with routing and data loading.

### Static generation with ISR (SSG/ISR) (SSG / ISR)

Pages are built ahead of time into plain HTML files and served from a CDN. Incremental static regeneration (ISR) quietly rebuilds a page in the background after it gets old.

**Why it exists:** Most pages are the same for every visitor, so building them once is cheaper and faster than building them on every request. ISR keeps that speed without a full site rebuild for each content change.

**Analogy:** A bakery selling bread baked this morning: instant service from the shelf, and a baker who quietly bakes a fresh batch when the old one gets stale.

**As a choice:** Build pages ahead of time and serve them from the CDN, refreshing them in the background.

Pros:
- Fastest TTFB: files come from the edge nearest the visitor
- Cheap and resilient: little compute, handles traffic spikes
- Full HTML for SEO and previews

Cons:
- Content can be stale until the next revalidation
- Not suited to per-user pages without extra work
- Large sites need careful build and revalidation planning

**Best for:** Marketing pages, docs, blogs and product catalogues that change occasionally, not on every request.

**Gotchas:**
- Stale content: with ISR the first visitor after expiry still gets the old page while the new one builds. Use on-demand revalidation (a webhook calling revalidatePath) when edits must show immediately.
- Never bake private or per-user data into a static page: the same cached HTML goes to everyone. Personalise in edge middleware or in the browser after load.
- Build times grow with page count. Pre-build the popular pages and let the rest generate on first request.
- If a background rebuild fails (500 from your data source), the old page keeps being served. Monitor it, or the site can quietly stay stale.
- ISR needs a server or platform that supports it. A purely static export on plain file hosting has no background rebuild.

**Standard or tool:** Framework feature (Next.js ISR, Astro, Eleventy, Nuxt, Gatsby). Not a web standard. The HTTP piece is Cache-Control with s-maxage and stale-while-revalidate (RFC 5861).

### Streaming SSR (Streaming)

The server sends the page shell immediately, then streams each slower section as its data arrives. Sections become interactive one by one instead of all at once.

**Why it exists:** Plain SSR waits for the slowest query before sending anything. Streaming sends what is ready now and fills in the rest, so one slow API no longer blocks the whole page.

**Analogy:** A tasting menu: the first course comes out straight away and the others follow as the kitchen finishes them, instead of waiting for the whole meal to be ready.

**As a choice:** Send the shell first, stream slow sections as their data resolves, and hydrate each part as it arrives.

Pros:
- Early FCP: the shell does not wait for slow data
- Slow sections no longer block the whole page
- Selective hydration: sections become interactive progressively

Cons:
- More complex: Suspense boundaries, error handling and fallbacks to design
- Status code is fixed once streaming starts
- Needs infrastructure that does not buffer responses

**Best for:** Pages that mix quick content with slower data, like a product page with a slow reviews or recommendations section.

**Gotchas:**
- The status code and headers are sent with the shell. If a Suspense section fails later, you can no longer change a 200 to a 500 or a redirect; handle it with an error boundary.
- Proxies and CDNs that buffer the whole response defeat streaming. Check that the platform passes chunks through and that compression flushes.
- Layout shift: if fallbacks are a different size from the final content, the page jumps as sections arrive (bad CLS). Size skeletons to match.
- Crawlers that do not wait for the full stream may miss late sections. Put content that must be indexed in the shell or an early boundary.
- Streamed pages are harder to cache whole at the CDN than a single static document.

**Standard or tool:** React streaming APIs (renderToPipeableStream, renderToReadableStream), Suspense. Framework feature built on the browser's chunked transfer and Streams API. Supported in Next.js, Remix/React Router, TanStack Start and others.

### Islands architecture (Islands)

The page is mostly plain static HTML. Only the few interactive widgets (islands) get JavaScript, and each one loads and starts up on its own schedule.

**Why it exists:** Most of a content page never needs JavaScript, yet full-page hydration ships and runs code for all of it. Islands send zero JS for static parts, which helps load time and interactivity on weak phones.

**Analogy:** A mostly printed magazine with a few pop-up cards: only the pop-ups need handling, the rest of the pages are just there.

**As a choice:** Serve static HTML and hydrate only the isolated interactive widgets, each when needed.

Pros:
- Very little JavaScript: fast load and early interactivity
- Static parts are cacheable and crawler-friendly
- Mix frameworks or load each island when visible or idle

Cons:
- Awkward for highly interactive apps where everything shares state
- Cross-island communication needs extra tooling
- Navigation between pages is full-page by default unless you add view transitions or a client router

**Best for:** Content-heavy sites (docs, blogs, marketing, shops) with a handful of interactive widgets.

**Gotchas:**
- A component without a client:* directive renders to static HTML only, so a button that does nothing is usually a missing directive.
- Islands do not share one app-wide tree. Share state between them with a small store (for example nanostores) or custom events, not React context across islands.
- client:visible depends on IntersectionObserver. An island near the top of the page that hydrates late can ignore early clicks, which hurts INP.
- Props passed to an island must be serialisable, because they are written into the HTML. Functions and class instances cannot be passed.
- Per-island loading can create many small requests; check the network waterfall.

**Standard or tool:** Pattern (Astro, Fresh, Eleventy Is Land; Qwik is a related resumability approach). Not a web standard: an architecture popularised by Astro and described by Katie Sylor-Miller and Jason Miller. Each framework implements its own directives.

### Static import

Code is pulled in with a normal import statement at the top of a file, so everything it needs is bundled into the initial download.

**Why it exists:** It is the default and simplest way to share code. The bundler can see every dependency up front, tree-shake unused exports and optimise them, at the price of one larger first download.

**Analogy:** Packing everything you might need for the trip into one suitcase: nothing to fetch later, but the suitcase is heavy to carry on day one.

**As a choice:** Import everything with normal import statements so it all lands in the initial bundle.

Pros:
- Simplest: no loading states or extra requests
- Bundler can tree-shake and optimise fully
- Code is ready the moment the app starts

Cons:
- Bigger initial download and slower startup
- Downloads code for features the user may never use
- Gets worse as the app grows

**Best for:** Small apps and the code every page genuinely needs on first load.

**Gotchas:**
- Everything imported at the top of the entry file ships in the first bundle, even code behind a tab the user never opens. Large bundles delay FCP, LCP and TTI.
- Importing a whole library for one function (import _ from "lodash") defeats tree-shaking. Use named or per-method imports and check the bundle analyzer.
- Static imports are hoisted and evaluated before the rest of the module, so side effects at import time run early and can block startup.
- Circular imports can leave a value undefined at runtime (a TDZ ReferenceError or an unexpected undefined).

**Standard or tool:** ECMAScript modules: import declarations (ES2015). Baseline for years across modern browsers. Static analysis is what enables tree-shaking.

### Dynamic import (route-based) (Dynamic import)

Instead of bundling a screen up front, the code asks for it with import() when it is needed. Bundlers turn each such call into a separate file the browser downloads on demand.

**Why it exists:** Most users only visit a few routes. Splitting by route means the first page downloads only its own code, and other routes download as people navigate to them.

**Analogy:** Ordering from a menu rather than buying the whole kitchen: each dish is made when somebody asks for it.

**As a choice:** Load each route's code on demand with import() or React.lazy and Suspense.

Pros:
- Smaller initial bundle: first route downloads only what it needs
- Natural fit with routers and frameworks
- Low effort for a big win

Cons:
- Navigation may wait on a chunk download, so needs a loading state
- Deploy mismatches can break chunk loads
- Waterfalls if chunks and data are fetched in sequence

**Best for:** Most apps with multiple routes: the sensible default for big client bundles.

**Gotchas:**
- ChunkLoadError / "Failed to fetch dynamically imported module": usually a new deploy removed the old hashed file while a user still has the old app open. Catch it and reload, and keep old assets for a while.
- Navigation waterfall: the route chunk starts downloading only after the router decides, then it may fetch data. Prefetch likely routes and start data fetching in parallel.
- React.lazy needs a default export and a Suspense boundary above it, or React throws an error about a suspended component.
- Too many tiny chunks cost more in requests than they save. Split at route or heavy-feature level.

**Standard or tool:** ECMAScript dynamic import() (ES2020); React.lazy. Baseline for years. Bundlers (Vite, webpack, Rollup, esbuild) create the chunks; the browser only sees ordinary module requests.

### Load on visibility (On visible)

Heavy pieces further down the page (comments, maps, charts, images) only load when the visitor scrolls near them. The browser tells the page when they are about to appear.

**Why it exists:** Content nobody scrolls to should not slow down the part everybody sees. Waiting for visibility saves bandwidth and main-thread time on first load.

**Analogy:** Turning on the lights in a room only when someone walks in.

**As a choice:** Download and start code or media only once it is about to scroll into view.

Pros:
- Saves bandwidth and CPU for content most visitors never reach
- Native support for images and iframes needs no JavaScript
- Works with components, widgets and embeds

Cons:
- Can show blank gaps if the user scrolls fast
- Risk of layout shift without reserved space
- Wrong for above-the-fold content, especially the LCP element

**Best for:** Below-the-fold sections: comments, maps, carousels, long image galleries and video embeds.

**Gotchas:**
- Never lazy-load the LCP image (hero). loading="lazy" on it delays LCP; use fetchpriority="high" instead.
- Layout shift: lazily loaded images and widgets with no reserved size push content down when they appear. Set width and height or aspect-ratio and a min-height.
- Content loaded only when visible may be missed by crawlers that do not scroll. Do not lazy-load text you need indexed.
- A fast scroller can reach the element before its code is ready, showing a blank gap. Use rootMargin to start earlier.

**Standard or tool:** IntersectionObserver API; loading="lazy" on img and iframe. Baseline for both for years. In Astro it appears as the client:visible directive.

### Load on interaction (On interact)

A heavy feature, such as a chat widget, editor or date picker, is only downloaded when the user first clicks, hovers or focuses on it.

**Why it exists:** Many widgets are used by a small share of visitors. Delaying their code until someone shows intent keeps the initial load small.

**Analogy:** A fire extinguisher kept in the cupboard: not in your way, and fetched only at the moment you need it.

**As a choice:** Download a feature's code on the first click, hover or focus.

Pros:
- Smallest possible initial bundle for rarely used features
- Code is fetched only for users who need it
- Hover and focus give an early, cheap hint of intent

Cons:
- First use is delayed by the download
- Hurts INP if the network is slow and nothing warms it up
- Needs loading and error states

**Best for:** Heavy, optional features: rich-text editors, chat widgets, export dialogs and modals.

**Gotchas:**
- The first click waits for the download, which feels laggy on a slow network and can hurt INP. Preload on hover or focus, or prefetch when idle.
- Touch screens have no hover, so a hover trigger gives no head start there. Use touchstart or pointerdown as an earlier signal.
- If the request fails (offline, a stale chunk after a deploy), the click does nothing visible. Handle the rejection and show an error.
- Add a visible loading state (aria-busy) so users do not click again and trigger duplicate work.

**Standard or tool:** Dynamic import() triggered from DOM events; Angular @defer (on interaction), Qwik's lazy event handlers. Pattern, not a standard. Widely used with chat, editors, video players and consent managers.

### Preload and prefetch (Preload)

Hints that tell the browser to fetch files early. Preload means "I need this very soon on this page"; prefetch means "the next page will probably need this, fetch it when idle".

**Why it exists:** The browser only discovers some files late (fonts, background images, route chunks). Hints let you start those downloads sooner, or warm up the next navigation, so it feels instant.

**Analogy:** Preload is putting your keys on the table before you leave; prefetch is warming up the car because you will probably drive later.

**As a choice:** Use preload, prefetch, modulepreload and Speculation Rules to fetch or render things before they are asked for.

Pros:
- Starts critical downloads earlier, improving LCP
- Makes the next navigation feel instant
- Declarative: a few lines of HTML or JSON

Cons:
- Wrong or excessive hints waste bandwidth and can slow the page
- Prefetch and prerender use data and server capacity
- Support varies, especially for Speculation Rules

**Best for:** Finishing touches once the basics are right: LCP image and fonts now, likely next pages when idle.

**Gotchas:**
- Console warning "The resource ... was preloaded using link preload but not used within a few seconds": the preload does not match the real request (wrong as, missing crossorigin, different URL), so it is fetched twice.
- Preload too much and you compete with your own critical files for bandwidth. Reserve it for a few late-discovered, high-priority resources like the LCP image and fonts.
- Prefetch and prerender spend the visitor's data. Respect Save-Data and avoid them on metered connections, and never prerender pages with side effects (logout, one-click purchase, analytics counts).
- Speculation Rules are not supported in every browser. Prefetch and prerender work in Chromium browsers; treat them as progressive enhancement, since unsupported browsers just ignore the script.
- 103 Early Hints needs support in the server or CDN (HTTP/2 or HTTP/3 in Chrome) and is only applied on top-level navigations. Browsers support it differently: Chrome and Firefox accept preload and preconnect, Safari only preconnect.

**Standard or tool:** Resource Hints (preload, prefetch, preconnect, modulepreload) and Speculation Rules API. Resource hints are broadly supported. Speculation Rules ship in Chromium; support elsewhere is limited and should be checked before relying on it. 103 Early Hints is RFC 8297.

### PRPL pattern (PRPL)

A checklist from Google for fast apps: Push or preload critical resources, Render the first route quickly, Pre-cache the rest, and Lazy-load other routes as needed.

**Why it exists:** It bundles several loading techniques into one plan: get the first screen up with minimum code, then quietly prepare everything else so later navigation is instant and works offline.

**Analogy:** Moving house in stages: take the essentials first and set up the kitchen, then bring over the rest of the boxes while you are already living there.

**As a choice:** A four-step plan: preload critical files, render the first route, pre-cache the rest, lazy-load other routes.

Pros:
- A clear plan combining several proven techniques
- Fast first load and instant later navigation
- Works well offline with a service worker

Cons:
- Service worker caching adds complexity and stale-cache risk
- Original "push" step no longer exists as such
- Overkill for simple sites

**Best for:** Installable, app-like sites and PWAs with many routes and repeat visitors.

**Gotchas:**
- HTTP/2 Server Push, the original "Push", was removed from Chrome and other browsers. Today use rel=preload or modulepreload and 103 Early Hints.
- Service-worker pre-caching can serve a stale shell: if you forget to version the cache or update the worker, users keep seeing an old app after a deploy.
- A service worker only works over HTTPS (localhost excepted) and a bad one can break the whole site; test the update and rollback path.
- PRPL was written in the era of HTTP/2 and big client apps. It is a set of ideas rather than a product, so apply the parts that fit.

**Standard or tool:** Pattern from Google web.dev (Push/Preload, Render, Pre-cache, Lazy-load). Not a standard. The "push" part is now preload or 103 Early Hints; the pre-cache part uses Service Workers and the Cache API.

### Third-party script loading (3rd-party JS)

Analytics, ads, chat widgets and embeds are code you do not control, and they compete with your own code for the browser. How you load them decides whether they slow your page.

**Why it exists:** Third-party scripts are among the most common causes of slow, janky pages. Loading them late, asynchronously, or off the main thread keeps their cost away from the first screen.

**Analogy:** Guests who bring their own noisy entertainment to your party: you decide when they come in and which room they use.

**As a choice:** Load outside code with async or defer, after interactive, from a worker, or behind a facade.

Pros:
- Keeps the main thread free for your own code
- Facades can save hundreds of KB until a user clicks
- Simple attributes already give a big win

Cons:
- Delayed scripts can miss early events (analytics, A/B tests)
- Workers and facades need extra setup and testing
- You still cannot control what the vendor's code does

**Best for:** Any site with analytics, ads, chat, tag managers or video and map embeds.

**Gotchas:**
- A plain <script src> in the head blocks the HTML parser while it downloads and runs. A slow third-party host can freeze the page; always use async or defer.
- async scripts run in unpredictable order and can run before the DOM is ready; defer keeps order and waits for parsing. Use defer when scripts depend on each other.
- Tag managers let marketing add scripts without a deploy, which can silently add long tasks and hurt INP. Audit what loads.
- A strict Content-Security-Policy will block third-party scripts that are not allowed (a console error saying the request violates the policy). Pair loading changes with CSP updates.
- Moving scripts to a Web Worker (Partytown) works only for scripts that mostly need the DOM through proxies and can break ones that rely on synchronous DOM access.

**Standard or tool:** HTML script loading attributes (async, defer, type=module); Web Workers. Baseline attributes. Partytown is a library, not a standard, and is still described by its authors as beta.
