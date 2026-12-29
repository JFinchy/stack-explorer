/* fe-render-engine.js: rendering and loading pickers plus the browser rendering engine nodes (Phase 5 content agent) */
(function (C) {
  "use strict";
  C.addNodes({
    /* ---------------- Rendering picker ---------------- */
    "render-csr": {
      id: "render-csr", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Client-side rendering (CSR)", short: "CSR", icon: "🖥️",
      plainEnglish: "The server sends an almost empty HTML page plus JavaScript. The browser downloads the script, runs it, and builds the whole page itself.",
      whyItExists: "It makes hosting trivial (static files on a CDN) and gives app-like navigation after the first load. It suits logged-in dashboards where search engines and first-paint speed matter less.",
      analogy: "Flat-pack furniture: the box arrives quickly, but nothing is usable until you have unpacked it and assembled it at home.",
      connects: { from: ["fe-cdn", "load-static-import", "load-dynamic-import"], to: ["html-doc", "event-loop", "react-fiber"] },
      config: {
        format: "code", lang: "html", title: "What a CSR app actually sends: an empty shell and a script",
        value: "<!doctype html>\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\" />\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n  <title>Dashboard</title>\n  <link rel=\"modulepreload\" href=\"/assets/app-3f9a1c.js\" />\n</head>\n<body>\n  <!-- nothing to read or paint until app.js has run -->\n  <div id=\"root\"></div>\n  <noscript>This app needs JavaScript.</noscript>\n  <script type=\"module\" src=\"/assets/app-3f9a1c.js\"></script>\n</body>\n</html>"
      },
      gotchas: [
        "Crawlers and link-preview bots that do not run JavaScript see an empty page. Google renders JS in a later queue, so indexing is slower and less reliable than with server HTML.",
        "A blank white screen until the bundle downloads and runs. On a slow phone, FCP and LCP wait for download, parse, execution and data fetches in sequence (a request waterfall).",
        "Deep links return 404 on hosts with no single-page-app fallback: /settings is not a file. Configure the host to serve index.html for unknown paths (but still return real 404s for missing assets).",
        "An uncaught error during startup leaves the user staring at an empty <div id=\"root\">. Add an error boundary and monitoring, since no server HTML is there as a fallback."
      ],
      standard: { name: "Browser-only rendering (React, Vue, Svelte SPAs built with Vite or similar)", note: "Not a standard: a pattern. Still valid for authenticated apps; for public content most frameworks now default to server rendering." },
      option: {
        summary: "Ship an empty HTML shell and let JavaScript build every screen in the browser.",
        pros: ["Cheapest hosting: static files on a CDN, no render servers", "Fast TTFB and instant, app-like navigation after the first load", "Simple mental model: one runtime, the browser"],
        cons: ["Blank screen until JS downloads and runs: slow FCP and LCP", "Poor for SEO and link previews without extra work", "Performance depends on the visitor's device and network"],
        bestFor: "Logged-in dashboards and internal tools where SEO does not matter and users stay for long sessions."
      },
      extras: { timeline: { ttfb: 80, fcp: 2600, lcp: 3800, tti: 3900, note: "The visitor sees a blank or spinner screen for over two seconds (FCP is often just the spinner); once the real content appears it is interactive almost at once, because the browser built it itself." } }
    },

    "render-ssr": {
      id: "render-ssr", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Server-side rendering (SSR)", short: "SSR", icon: "🏭",
      plainEnglish: "For each request the server builds the full HTML, fetching any data it needs, and sends a finished page. JavaScript then hydrates it so it becomes interactive.",
      whyItExists: "Visitors and crawlers get real content in the first response, and pages can be personalised or always fresh. The cost is server work on every request and a slower first byte.",
      analogy: "A restaurant kitchen cooking each order fresh: the plate arrives ready to eat, but you wait longer at the counter than for something pre-made.",
      connects: { from: ["fe-cdn", "edge-middleware", "bff", "fe-bff"], to: ["html-metadata", "html-doc", "hydration"] },
      config: {
        format: "code", lang: "tsx", title: "A server-rendered page (Next.js App Router, dynamic per request)",
        value: "// app/products/[id]/page.tsx: runs on the server for every request\nimport { cookies } from \"next/headers\";\n\nexport const dynamic = \"force-dynamic\"; // opt out of static caching\n\nexport default async function ProductPage({\n  params,\n}: {\n  params: Promise<{ id: string }>;\n}) {\n  const { id } = await params;\n  const session = (await cookies()).get(\"session\");\n  const res = await fetch(`https://api.example.com/products/${id}`, {\n    headers: { cookie: `session=${session?.value}` },\n    cache: \"no-store\",\n  });\n  if (res.status === 404) return <p>Product not found</p>;\n  const product = await res.json();\n  return <h1>{product.name}</h1>;\n}"
      },
      gotchas: [
        "Slow TTFB: the browser gets nothing until the slowest data fetch finishes. One slow API call delays the whole page unless you stream.",
        "500 or 504 from the origin means the user sees an error page, not a partial app. Server errors during render need a fallback and alerting.",
        "Hydration mismatch warnings when server and browser output differ (dates, random ids, window checks).",
        "Every request costs compute, so a traffic spike hits your servers directly. Cache at the CDN with Cache-Control or s-maxage where the page is not personalised, and never cache pages that contain private data."
      ],
      standard: { name: "Framework feature (Next.js, Remix/React Router, Nuxt, SvelteKit, Angular SSR)", note: "Not a web standard. React exposes it through renderToString and the streaming APIs; each framework wraps it with routing and data loading." },
      option: {
        summary: "Render the full HTML on the server for each request, then hydrate in the browser.",
        pros: ["Real content in the first response: good for SEO and previews", "Can use per-request data: cookies, personalisation, fresh prices", "Earlier FCP and LCP than CSR on slow devices"],
        cons: ["Slower TTFB: the server works before it sends anything", "Server cost and scaling concerns on every request", "Page looks ready before hydration finishes, so early clicks can be ignored"],
        bestFor: "Public pages that change per user or per request, such as search results, carts or news with live data."
      },
      extras: { timeline: { ttfb: 900, fcp: 1300, lcp: 2200, tti: 4000, note: "The visitor sees and can read the full page from about 1.3 s, but buttons are dead until hydration finishes around 4 s." } }
    },

    "render-ssg-isr": {
      id: "render-ssg-isr", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Static generation with ISR (SSG/ISR)", short: "SSG / ISR", icon: "🧱",
      plainEnglish: "Pages are built ahead of time into plain HTML files and served from a CDN. Incremental static regeneration (ISR) quietly rebuilds a page in the background after it gets old.",
      whyItExists: "Most pages are the same for every visitor, so building them once is cheaper and faster than building them on every request. ISR keeps that speed without a full site rebuild for each content change.",
      analogy: "A bakery selling bread baked this morning: instant service from the shelf, and a baker who quietly bakes a fresh batch when the old one gets stale.",
      connects: { from: ["bundler", "fe-cdn", "route-splitting"], to: ["html-metadata", "html-doc", "hydration"] },
      config: {
        format: "code", lang: "tsx", title: "Static pages with background revalidation (Next.js App Router)",
        value: "// app/blog/[slug]/page.tsx\nexport const revalidate = 3600; // rebuild in the background at most once an hour\n\n// pre-build these pages at deploy time\nexport async function generateStaticParams() {\n  const posts = await fetch(\"https://api.example.com/posts\").then((r) => r.json());\n  return posts.map((p: { slug: string }) => ({ slug: p.slug }));\n}\n\nexport default async function Post({ params }: { params: Promise<{ slug: string }> }) {\n  const { slug } = await params;\n  const post = await fetch(`https://api.example.com/posts/${slug}`).then((r) => r.json());\n  return <article><h1>{post.title}</h1></article>;\n}\n\n// the CDN then serves:  Cache-Control: s-maxage=3600, stale-while-revalidate"
      },
      gotchas: [
        "Stale content: with ISR the first visitor after expiry still gets the old page while the new one builds. Use on-demand revalidation (a webhook calling revalidatePath) when edits must show immediately.",
        "Never bake private or per-user data into a static page: the same cached HTML goes to everyone. Personalise in edge middleware or in the browser after load.",
        "Build times grow with page count. Pre-build the popular pages and let the rest generate on first request.",
        "If a background rebuild fails (500 from your data source), the old page keeps being served. Monitor it, or the site can quietly stay stale.",
        "ISR needs a server or platform that supports it. A purely static export on plain file hosting has no background rebuild."
      ],
      standard: { name: "Framework feature (Next.js ISR, Astro, Eleventy, Nuxt, Gatsby)", note: "Not a web standard. The HTTP piece is Cache-Control with s-maxage and stale-while-revalidate (RFC 5861)." },
      option: {
        summary: "Build pages ahead of time and serve them from the CDN, refreshing them in the background.",
        pros: ["Fastest TTFB: files come from the edge nearest the visitor", "Cheap and resilient: little compute, handles traffic spikes", "Full HTML for SEO and previews"],
        cons: ["Content can be stale until the next revalidation", "Not suited to per-user pages without extra work", "Large sites need careful build and revalidation planning"],
        bestFor: "Marketing pages, docs, blogs and product catalogues that change occasionally, not on every request."
      },
      extras: { timeline: { ttfb: 80, fcp: 700, lcp: 1400, tti: 3000, note: "The visitor sees the finished page almost at once from the CDN; it is read-only until JavaScript hydrates at about 3 s." } }
    },

    "render-streaming-ssr": {
      id: "render-streaming-ssr", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Streaming SSR", short: "Streaming", icon: "🌊",
      plainEnglish: "The server sends the page shell immediately, then streams each slower section as its data arrives. Sections become interactive one by one instead of all at once.",
      whyItExists: "Plain SSR waits for the slowest query before sending anything. Streaming sends what is ready now and fills in the rest, so one slow API no longer blocks the whole page.",
      analogy: "A tasting menu: the first course comes out straight away and the others follow as the kitchen finishes them, instead of waiting for the whole meal to be ready.",
      connects: { from: ["fe-cdn", "edge-middleware", "fe-bff"], to: ["html-doc", "hydration", "core-web-vitals"] },
      config: {
        format: "code", lang: "tsx", title: "Suspense boundaries and renderToPipeableStream (React 19)",
        value: "// server.tsx (Node)\nimport { renderToPipeableStream } from \"react-dom/server\";\n\napp.get(\"*\", (req, res) => {\n  const { pipe } = renderToPipeableStream(<App url={req.url} />, {\n    bootstrapScripts: [\"/assets/client.js\"],\n    onShellReady() {            // shell (everything outside Suspense) is ready\n      res.statusCode = 200;     // status is locked in once streaming starts\n      res.setHeader(\"Content-Type\", \"text/html\");\n      pipe(res);\n    },\n    onShellError() { res.status(500).send(\"Something went wrong\"); },\n  });\n});\n\n// App.tsx: the slow part streams in later\n<Suspense fallback={<ReviewsSkeleton />}>\n  <Reviews productId={id} />  {/* awaits a slow API */}\n</Suspense>"
      },
      gotchas: [
        "The status code and headers are sent with the shell. If a Suspense section fails later, you can no longer change a 200 to a 500 or a redirect; handle it with an error boundary.",
        "Proxies and CDNs that buffer the whole response defeat streaming. Check that the platform passes chunks through and that compression flushes.",
        "Layout shift: if fallbacks are a different size from the final content, the page jumps as sections arrive (bad CLS). Size skeletons to match.",
        "Crawlers that do not wait for the full stream may miss late sections. Put content that must be indexed in the shell or an early boundary.",
        "Streamed pages are harder to cache whole at the CDN than a single static document."
      ],
      standard: { name: "React streaming APIs (renderToPipeableStream, renderToReadableStream), Suspense", note: "Framework feature built on the browser's chunked transfer and Streams API. Supported in Next.js, Remix/React Router, TanStack Start and others." },
      option: {
        summary: "Send the shell first, stream slow sections as their data resolves, and hydrate each part as it arrives.",
        pros: ["Early FCP: the shell does not wait for slow data", "Slow sections no longer block the whole page", "Selective hydration: sections become interactive progressively"],
        cons: ["More complex: Suspense boundaries, error handling and fallbacks to design", "Status code is fixed once streaming starts", "Needs infrastructure that does not buffer responses"],
        bestFor: "Pages that mix quick content with slower data, like a product page with a slow reviews or recommendations section."
      },
      extras: { timeline: { ttfb: 300, fcp: 900, lcp: 1800, tti: 3200, note: "The visitor sees the page frame and skeletons from about 0.9 s, the main section streams in around 1.8 s, and each part becomes clickable as it hydrates." } }
    },

    "render-islands": {
      id: "render-islands", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Islands architecture", short: "Islands", icon: "🏝️",
      plainEnglish: "The page is mostly plain static HTML. Only the few interactive widgets (islands) get JavaScript, and each one loads and starts up on its own schedule.",
      whyItExists: "Most of a content page never needs JavaScript, yet full-page hydration ships and runs code for all of it. Islands send zero JS for static parts, which helps load time and interactivity on weak phones.",
      analogy: "A mostly printed magazine with a few pop-up cards: only the pop-ups need handling, the rest of the pages are just there.",
      connects: { from: ["fe-cdn", "bundler", "load-on-visibility"], to: ["html-doc", "hydration", "core-web-vitals"] },
      config: {
        format: "code", lang: "text", title: "Astro page with client directives (.astro file)",
        value: "---\nimport Header from \"../components/Header.astro\";   // static: no JS shipped\nimport Search from \"../components/Search.tsx\";\nimport Comments from \"../components/Comments.tsx\";\nimport Chart from \"../components/Chart.svelte\";\n---\n<Header />\n<article>...long static content...</article>\n\n<!-- hydrates as soon as the page loads -->\n<Search client:load />\n\n<!-- hydrates when the browser is idle -->\n<Chart client:idle />\n\n<!-- hydrates only when scrolled into view -->\n<Comments client:visible />\n\n<!-- no directive: rendered to HTML at build time, never hydrated -->"
      },
      gotchas: [
        "A component without a client:* directive renders to static HTML only, so a button that does nothing is usually a missing directive.",
        "Islands do not share one app-wide tree. Share state between them with a small store (for example nanostores) or custom events, not React context across islands.",
        "client:visible depends on IntersectionObserver. An island near the top of the page that hydrates late can ignore early clicks, which hurts INP.",
        "Props passed to an island must be serialisable, because they are written into the HTML. Functions and class instances cannot be passed.",
        "Per-island loading can create many small requests; check the network waterfall."
      ],
      standard: { name: "Pattern (Astro, Fresh, Eleventy Is Land; Qwik is a related resumability approach)", note: "Not a web standard: an architecture popularised by Astro and described by Katie Sylor-Miller and Jason Miller. Each framework implements its own directives." },
      option: {
        summary: "Serve static HTML and hydrate only the isolated interactive widgets, each when needed.",
        pros: ["Very little JavaScript: fast load and early interactivity", "Static parts are cacheable and crawler-friendly", "Mix frameworks or load each island when visible or idle"],
        cons: ["Awkward for highly interactive apps where everything shares state", "Cross-island communication needs extra tooling", "Navigation between pages is full-page by default unless you add view transitions or a client router"],
        bestFor: "Content-heavy sites (docs, blogs, marketing, shops) with a handful of interactive widgets."
      },
      extras: { timeline: { ttfb: 100, fcp: 700, lcp: 1300, tti: 1500, note: "The visitor sees the finished page almost immediately, and since only the small islands hydrate it becomes usable around 1.5 s." } }
    },

    /* ---------------- Loading picker ---------------- */
    "load-static-import": {
      id: "load-static-import", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Static import", short: "Static import", icon: "📦",
      plainEnglish: "Code is pulled in with a normal import statement at the top of a file, so everything it needs is bundled into the initial download.",
      whyItExists: "It is the default and simplest way to share code. The bundler can see every dependency up front, tree-shake unused exports and optimise them, at the price of one larger first download.",
      analogy: "Packing everything you might need for the trip into one suitcase: nothing to fetch later, but the suitcase is heavy to carry on day one.",
      connects: { from: ["bundler", "import-graph", "tree-shaking"], to: ["event-loop", "render-csr"] },
      config: {
        format: "code", lang: "ts", title: "Static imports: resolved at build time, always in the initial bundle",
        value: "// App.tsx\nimport { useState } from \"react\";\nimport { Chart } from \"./Chart\";        // heavy charting lib comes along\nimport { Editor } from \"./Editor\";      // so does the editor\nimport { formatDate } from \"./utils\";\n\nexport function App() {\n  const [tab, setTab] = useState(\"home\");\n  // Chart and Editor are downloaded and parsed even if the user\n  // never opens those tabs.\n  return tab === \"chart\" ? <Chart /> : tab === \"edit\" ? <Editor /> : <Home />;\n}"
      },
      gotchas: [
        "Everything imported at the top of the entry file ships in the first bundle, even code behind a tab the user never opens. Large bundles delay FCP, LCP and TTI.",
        "Importing a whole library for one function (import _ from \"lodash\") defeats tree-shaking. Use named or per-method imports and check the bundle analyzer.",
        "Static imports are hoisted and evaluated before the rest of the module, so side effects at import time run early and can block startup.",
        "Circular imports can leave a value undefined at runtime (a TDZ ReferenceError or an unexpected undefined)."
      ],
      standard: { name: "ECMAScript modules: import declarations (ES2015)", note: "Baseline for years across modern browsers. Static analysis is what enables tree-shaking." },
      option: {
        summary: "Import everything with normal import statements so it all lands in the initial bundle.",
        pros: ["Simplest: no loading states or extra requests", "Bundler can tree-shake and optimise fully", "Code is ready the moment the app starts"],
        cons: ["Bigger initial download and slower startup", "Downloads code for features the user may never use", "Gets worse as the app grows"],
        bestFor: "Small apps and the code every page genuinely needs on first load."
      }
    },

    "load-dynamic-import": {
      id: "load-dynamic-import", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Dynamic import (route-based)", short: "Dynamic import", icon: "🧩",
      plainEnglish: "Instead of bundling a screen up front, the code asks for it with import() when it is needed. Bundlers turn each such call into a separate file the browser downloads on demand.",
      whyItExists: "Most users only visit a few routes. Splitting by route means the first page downloads only its own code, and other routes download as people navigate to them.",
      analogy: "Ordering from a menu rather than buying the whole kitchen: each dish is made when somebody asks for it.",
      connects: { from: ["route-splitting", "bundler", "import-graph"], to: ["event-loop", "load-prefetch", "render-csr"] },
      config: {
        format: "code", lang: "tsx", title: "Route-based code splitting with React.lazy and Suspense",
        value: "import { lazy, Suspense } from \"react\";\nimport { Routes, Route } from \"react-router-dom\";\n\n// each import() becomes its own chunk (e.g. Settings-9c1f.js)\nconst Settings = lazy(() => import(\"./routes/Settings\"));\nconst Reports = lazy(() => import(\"./routes/Reports\"));\n\nexport function App() {\n  return (\n    <Suspense fallback={<Spinner />}>\n      <Routes>\n        <Route path=\"/\" element={<Home />} />\n        <Route path=\"/settings\" element={<Settings />} />\n        <Route path=\"/reports\" element={<Reports />} />\n      </Routes>\n    </Suspense>\n  );\n}\n\n// plain JS equivalent:\n// const mod = await import(\"./routes/Settings\");"
      },
      gotchas: [
        "ChunkLoadError / \"Failed to fetch dynamically imported module\": usually a new deploy removed the old hashed file while a user still has the old app open. Catch it and reload, and keep old assets for a while.",
        "Navigation waterfall: the route chunk starts downloading only after the router decides, then it may fetch data. Prefetch likely routes and start data fetching in parallel.",
        "React.lazy needs a default export and a Suspense boundary above it, or React throws an error about a suspended component.",
        "Too many tiny chunks cost more in requests than they save. Split at route or heavy-feature level."
      ],
      standard: { name: "ECMAScript dynamic import() (ES2020); React.lazy", note: "Baseline for years. Bundlers (Vite, webpack, Rollup, esbuild) create the chunks; the browser only sees ordinary module requests." },
      option: {
        summary: "Load each route's code on demand with import() or React.lazy and Suspense.",
        pros: ["Smaller initial bundle: first route downloads only what it needs", "Natural fit with routers and frameworks", "Low effort for a big win"],
        cons: ["Navigation may wait on a chunk download, so needs a loading state", "Deploy mismatches can break chunk loads", "Waterfalls if chunks and data are fetched in sequence"],
        bestFor: "Most apps with multiple routes: the sensible default for big client bundles."
      }
    },

    "load-on-visibility": {
      id: "load-on-visibility", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Load on visibility", short: "On visible", icon: "👀",
      plainEnglish: "Heavy pieces further down the page (comments, maps, charts, images) only load when the visitor scrolls near them. The browser tells the page when they are about to appear.",
      whyItExists: "Content nobody scrolls to should not slow down the part everybody sees. Waiting for visibility saves bandwidth and main-thread time on first load.",
      analogy: "Turning on the lights in a room only when someone walks in.",
      connects: { from: ["render-islands", "html-doc", "bundler"], to: ["event-loop", "core-web-vitals"] },
      config: {
        format: "code", lang: "tsx", title: "Load a heavy component when it nears the viewport, plus native lazy images",
        value: "import { useEffect, useRef, useState, lazy, Suspense } from \"react\";\nconst Comments = lazy(() => import(\"./Comments\"));\n\nfunction LazyOnVisible({ children }: { children: React.ReactNode }) {\n  const ref = useRef<HTMLDivElement>(null);\n  const [seen, setSeen] = useState(false);\n  useEffect(() => {\n    const io = new IntersectionObserver(([e]) => {\n      if (e.isIntersecting) { setSeen(true); io.disconnect(); }\n    }, { rootMargin: \"200px\" });   // start a bit early\n    if (ref.current) io.observe(ref.current);\n    return () => io.disconnect();\n  }, []);\n  // reserve height so the page does not jump when content arrives\n  return <div ref={ref} style={{ minHeight: 400 }}>{seen && children}</div>;\n}\n\n// <LazyOnVisible><Suspense><Comments /></Suspense></LazyOnVisible>\n// Native: <img src=\"photo.jpg\" width=\"800\" height=\"450\" loading=\"lazy\" alt=\"...\">"
      },
      gotchas: [
        "Never lazy-load the LCP image (hero). loading=\"lazy\" on it delays LCP; use fetchpriority=\"high\" instead.",
        "Layout shift: lazily loaded images and widgets with no reserved size push content down when they appear. Set width and height or aspect-ratio and a min-height.",
        "Content loaded only when visible may be missed by crawlers that do not scroll. Do not lazy-load text you need indexed.",
        "A fast scroller can reach the element before its code is ready, showing a blank gap. Use rootMargin to start earlier."
      ],
      standard: { name: "IntersectionObserver API; loading=\"lazy\" on img and iframe", note: "Baseline for both for years. In Astro it appears as the client:visible directive." },
      option: {
        summary: "Download and start code or media only once it is about to scroll into view.",
        pros: ["Saves bandwidth and CPU for content most visitors never reach", "Native support for images and iframes needs no JavaScript", "Works with components, widgets and embeds"],
        cons: ["Can show blank gaps if the user scrolls fast", "Risk of layout shift without reserved space", "Wrong for above-the-fold content, especially the LCP element"],
        bestFor: "Below-the-fold sections: comments, maps, carousels, long image galleries and video embeds."
      }
    },

    "load-on-interaction": {
      id: "load-on-interaction", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Load on interaction", short: "On interact", icon: "👆",
      plainEnglish: "A heavy feature, such as a chat widget, editor or date picker, is only downloaded when the user first clicks, hovers or focuses on it.",
      whyItExists: "Many widgets are used by a small share of visitors. Delaying their code until someone shows intent keeps the initial load small.",
      analogy: "A fire extinguisher kept in the cupboard: not in your way, and fetched only at the moment you need it.",
      connects: { from: ["event-loop", "bundler"], to: ["load-dynamic-import", "load-prefetch", "core-web-vitals"] },
      config: {
        format: "code", lang: "ts", title: "Import on first interaction; warm up on hover or focus",
        value: "const button = document.querySelector<HTMLButtonElement>(\"#open-editor\")!;\nlet editorPromise: Promise<typeof import(\"./editor\")> | undefined;\n\n// idempotent: the module is fetched only once\nconst loadEditor = () => (editorPromise ??= import(\"./editor\"));\n\n// start early on intent, not just on click\nbutton.addEventListener(\"pointerenter\", loadEditor, { once: true });\nbutton.addEventListener(\"focus\", loadEditor, { once: true });\n\nbutton.addEventListener(\"click\", async () => {\n  button.setAttribute(\"aria-busy\", \"true\");\n  const { openEditor } = await loadEditor();\n  button.removeAttribute(\"aria-busy\");\n  openEditor();\n});"
      },
      gotchas: [
        "The first click waits for the download, which feels laggy on a slow network and can hurt INP. Preload on hover or focus, or prefetch when idle.",
        "Touch screens have no hover, so a hover trigger gives no head start there. Use touchstart or pointerdown as an earlier signal.",
        "If the request fails (offline, a stale chunk after a deploy), the click does nothing visible. Handle the rejection and show an error.",
        "Add a visible loading state (aria-busy) so users do not click again and trigger duplicate work."
      ],
      standard: { name: "Dynamic import() triggered from DOM events; Angular @defer (on interaction), Qwik's lazy event handlers", note: "Pattern, not a standard. Widely used with chat, editors, video players and consent managers." },
      option: {
        summary: "Download a feature's code on the first click, hover or focus.",
        pros: ["Smallest possible initial bundle for rarely used features", "Code is fetched only for users who need it", "Hover and focus give an early, cheap hint of intent"],
        cons: ["First use is delayed by the download", "Hurts INP if the network is slow and nothing warms it up", "Needs loading and error states"],
        bestFor: "Heavy, optional features: rich-text editors, chat widgets, export dialogs and modals."
      }
    },

    "load-prefetch": {
      id: "load-prefetch", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Preload and prefetch", short: "Preload", icon: "🚀",
      plainEnglish: "Hints that tell the browser to fetch files early. Preload means \"I need this very soon on this page\"; prefetch means \"the next page will probably need this, fetch it when idle\".",
      whyItExists: "The browser only discovers some files late (fonts, background images, route chunks). Hints let you start those downloads sooner, or warm up the next navigation, so it feels instant.",
      analogy: "Preload is putting your keys on the table before you leave; prefetch is warming up the car because you will probably drive later.",
      connects: { from: ["html-metadata", "load-dynamic-import", "route-splitting"], to: ["html-doc", "load-prpl", "core-web-vitals"] },
      config: {
        format: "code", lang: "html", title: "Resource hints, early hints and Speculation Rules",
        value: "<head>\n  <!-- needed now: fonts must be crossorigin even on the same origin -->\n  <link rel=\"preload\" href=\"/fonts/inter.woff2\" as=\"font\" type=\"font/woff2\" crossorigin />\n  <link rel=\"preload\" as=\"image\" href=\"/hero.avif\" fetchpriority=\"high\" />\n  <!-- an ES module and its imports, parsed ahead of time -->\n  <link rel=\"modulepreload\" href=\"/assets/app-3f9a1c.js\" />\n  <!-- likely next page, fetched at low priority when idle -->\n  <link rel=\"prefetch\" href=\"/pricing\" />\n  <link rel=\"preconnect\" href=\"https://cdn.example.com\" />\n\n  <!-- Speculation Rules: prefetch or prerender whole pages -->\n  <script type=\"speculationrules\">\n  { \"prerender\": [{ \"where\": { \"href_matches\": \"/products/*\" }, \"eagerness\": \"moderate\" }],\n    \"prefetch\":  [{ \"urls\": [\"/pricing\"] }] }\n  </script>\n</head>\n<!-- Server: HTTP/1.1 103 Early Hints\n     Link: </assets/app-3f9a1c.js>; rel=modulepreload -->"
      },
      gotchas: [
        "Console warning \"The resource ... was preloaded using link preload but not used within a few seconds\": the preload does not match the real request (wrong as, missing crossorigin, different URL), so it is fetched twice.",
        "Preload too much and you compete with your own critical files for bandwidth. Reserve it for a few late-discovered, high-priority resources like the LCP image and fonts.",
        "Prefetch and prerender spend the visitor's data. Respect Save-Data and avoid them on metered connections, and never prerender pages with side effects (logout, one-click purchase, analytics counts).",
        "Speculation Rules are not supported in every browser. Prefetch and prerender work in Chromium browsers; treat them as progressive enhancement, since unsupported browsers just ignore the script.",
        "103 Early Hints needs support in the server or CDN (HTTP/2 or HTTP/3 in Chrome) and is only applied on top-level navigations. Browsers support it differently: Chrome and Firefox accept preload and preconnect, Safari only preconnect."
      ],
      standard: { name: "Resource Hints (preload, prefetch, preconnect, modulepreload) and Speculation Rules API", note: "Resource hints are broadly supported. Speculation Rules ship in Chromium; support elsewhere is limited and should be checked before relying on it. 103 Early Hints is RFC 8297." },
      option: {
        summary: "Use preload, prefetch, modulepreload and Speculation Rules to fetch or render things before they are asked for.",
        pros: ["Starts critical downloads earlier, improving LCP", "Makes the next navigation feel instant", "Declarative: a few lines of HTML or JSON"],
        cons: ["Wrong or excessive hints waste bandwidth and can slow the page", "Prefetch and prerender use data and server capacity", "Support varies, especially for Speculation Rules"],
        bestFor: "Finishing touches once the basics are right: LCP image and fonts now, likely next pages when idle."
      }
    },

    "load-prpl": {
      id: "load-prpl", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "PRPL pattern", short: "PRPL", icon: "🧭",
      plainEnglish: "A checklist from Google for fast apps: Push or preload critical resources, Render the first route quickly, Pre-cache the rest, and Lazy-load other routes as needed.",
      whyItExists: "It bundles several loading techniques into one plan: get the first screen up with minimum code, then quietly prepare everything else so later navigation is instant and works offline.",
      analogy: "Moving house in stages: take the essentials first and set up the kitchen, then bring over the rest of the boxes while you are already living there.",
      connects: { from: ["load-prefetch", "route-splitting", "load-dynamic-import"], to: ["storage-cache-api", "render-csr", "core-web-vitals"] },
      config: {
        format: "code", lang: "js", title: "PRPL in practice: preload, render, pre-cache with a service worker, lazy-load",
        value: "// 1. Preload critical resources (HTML head or 103 Early Hints; HTTP/2 Server Push is gone)\n//    <link rel=\"modulepreload\" href=\"/assets/shell-1a2b.js\">\n\n// 2. Render the first route fast: small entry chunk, nothing else needed\n\n// 3. Pre-cache the rest in a service worker (sw.js)\nconst CACHE = \"shell-v7\";\nself.addEventListener(\"install\", (e) => {\n  e.waitUntil(caches.open(CACHE).then((c) =>\n    c.addAll([\"/\", \"/assets/shell-1a2b.js\", \"/assets/routes-reports-77de.js\"])));\n});\nself.addEventListener(\"fetch\", (e) => {\n  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));\n});\n\n// 4. Lazy-load other routes when navigated to\nconst Reports = lazy(() => import(\"./routes/Reports\"));"
      },
      gotchas: [
        "HTTP/2 Server Push, the original \"Push\", was removed from Chrome and other browsers. Today use rel=preload or modulepreload and 103 Early Hints.",
        "Service-worker pre-caching can serve a stale shell: if you forget to version the cache or update the worker, users keep seeing an old app after a deploy.",
        "A service worker only works over HTTPS (localhost excepted) and a bad one can break the whole site; test the update and rollback path.",
        "PRPL was written in the era of HTTP/2 and big client apps. It is a set of ideas rather than a product, so apply the parts that fit."
      ],
      standard: { name: "Pattern from Google web.dev (Push/Preload, Render, Pre-cache, Lazy-load)", note: "Not a standard. The \"push\" part is now preload or 103 Early Hints; the pre-cache part uses Service Workers and the Cache API." },
      option: {
        summary: "A four-step plan: preload critical files, render the first route, pre-cache the rest, lazy-load other routes.",
        pros: ["A clear plan combining several proven techniques", "Fast first load and instant later navigation", "Works well offline with a service worker"],
        cons: ["Service worker caching adds complexity and stale-cache risk", "Original \"push\" step no longer exists as such", "Overkill for simple sites"],
        bestFor: "Installable, app-like sites and PWAs with many routes and repeat visitors."
      }
    },

    "load-third-party": {
      id: "load-third-party", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "Third-party script loading", short: "3rd-party JS", icon: "🔌",
      plainEnglish: "Analytics, ads, chat widgets and embeds are code you do not control, and they compete with your own code for the browser. How you load them decides whether they slow your page.",
      whyItExists: "Third-party scripts are among the most common causes of slow, janky pages. Loading them late, asynchronously, or off the main thread keeps their cost away from the first screen.",
      analogy: "Guests who bring their own noisy entertainment to your party: you decide when they come in and which room they use.",
      connects: { from: ["html-metadata", "analytics", "security-headers"], to: ["event-loop", "web-workers", "core-web-vitals"] },
      config: {
        format: "code", lang: "html", title: "Loading third-party code without blocking the page",
        value: "<!-- async: runs as soon as it arrives, in any order. Good for independent tags -->\n<script async src=\"https://analytics.example.com/tag.js\"></script>\n\n<!-- defer: runs after parsing, in order. Good for your own dependent scripts -->\n<script defer src=\"/assets/widgets.js\"></script>\n\n<!-- module scripts are deferred by default -->\n<script type=\"module\" src=\"/assets/app.js\"></script>\n\n<!-- run after the page is interactive -->\n<script>\n  addEventListener(\"load\", () => {\n    (window.requestIdleCallback || setTimeout)(() => {\n      const s = document.createElement(\"script\");\n      s.src = \"https://chat.example.com/widget.js\"; s.async = true;\n      document.head.append(s);\n    });\n  });\n</script>\n\n<!-- facade: a lightweight placeholder instead of the real video embed -->\n<lite-youtube videoid=\"VIDEO_ID\"></lite-youtube>"
      },
      gotchas: [
        "A plain <script src> in the head blocks the HTML parser while it downloads and runs. A slow third-party host can freeze the page; always use async or defer.",
        "async scripts run in unpredictable order and can run before the DOM is ready; defer keeps order and waits for parsing. Use defer when scripts depend on each other.",
        "Tag managers let marketing add scripts without a deploy, which can silently add long tasks and hurt INP. Audit what loads.",
        "A strict Content-Security-Policy will block third-party scripts that are not allowed (a console error saying the request violates the policy). Pair loading changes with CSP updates.",
        "Moving scripts to a Web Worker (Partytown) works only for scripts that mostly need the DOM through proxies and can break ones that rely on synchronous DOM access."
      ],
      standard: { name: "HTML script loading attributes (async, defer, type=module); Web Workers", note: "Baseline attributes. Partytown is a library, not a standard, and is still described by its authors as beta." },
      option: {
        summary: "Load outside code with async or defer, after interactive, from a worker, or behind a facade.",
        pros: ["Keeps the main thread free for your own code", "Facades can save hundreds of KB until a user clicks", "Simple attributes already give a big win"],
        cons: ["Delayed scripts can miss early events (analytics, A/B tests)", "Workers and facades need extra setup and testing", "You still cannot control what the vendor's code does"],
        bestFor: "Any site with analytics, ads, chat, tag managers or video and map embeds."
      }
    },

    /* ---------------- Engine ---------------- */
    "html-doc": {
      id: "html-doc", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "HTML (parsing)", short: "HTML", icon: "📄",
      plainEnglish: "The browser reads the HTML text, breaks it into tags and builds a structured page out of it as it streams in. It stops and waits whenever it meets a normal script tag.",
      whyItExists: "Raw text is not something a browser can draw. Parsing turns it into a tree it can style, measure and script, and doing it while the file is still downloading means the page can appear before the download ends.",
      analogy: "Reading a recipe aloud one line at a time and writing each step into a checklist as you go, pausing whenever a line says \"first go and fetch this ingredient\".",
      connects: { from: ["render-csr", "render-ssr", "render-ssg-isr", "render-streaming-ssr", "render-islands", "html-metadata"], to: ["dom-tree", "css-doc"] },
      config: {
        format: "code", lang: "html", title: "What blocks the parser, and what does not",
        value: "<!doctype html>   <!-- without this, the browser uses quirks mode -->\n<html lang=\"en\">\n<head>\n  <meta charset=\"utf-8\" />   <!-- must be in the first 1024 bytes -->\n  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n  <link rel=\"stylesheet\" href=\"/app.css\" />       <!-- render-blocking -->\n\n  <script src=\"/legacy.js\"></script>               <!-- parser-blocking! -->\n  <script src=\"/analytics.js\" async></script>      <!-- not blocking -->\n  <script src=\"/app.js\" defer></script>            <!-- runs after parsing -->\n</head>\n<body>\n  <h1>Hello</h1>\n  <img src=\"/hero.avif\" width=\"800\" height=\"450\" alt=\"...\" />\n</body>\n</html>\n<!-- The preload scanner looks ahead and fetches app.css, app.js and the image\n     while the main parser is paused on legacy.js -->"
      },
      gotchas: [
        "A classic <script src> without async or defer blocks the parser: nothing after it is parsed until it downloads and runs. Use defer for your own scripts.",
        "Script after a stylesheet waits for the CSS too, because the script might read styles. Slow CSS can therefore delay scripts and the DOM.",
        "HTML parsing is forgiving: unclosed or misnested tags are silently repaired, so a typo can quietly change the DOM structure and produce odd layouts rather than errors.",
        "Missing <!doctype html> triggers quirks mode, which changes layout rules. A missing charset can cause mojibake (broken characters).",
        "document.write() in a script can block parsing and is discouraged; Chrome may block it for slow connections."
      ],
      standard: { name: "HTML Living Standard (WHATWG): parsing", note: "The parsing algorithm, including error recovery, is fully specified, so all modern browsers build the same tree from the same bad HTML." }
    },

    "css-doc": {
      id: "css-doc", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "CSS (selectors, box sizing)", short: "CSS", icon: "🎨",
      plainEnglish: "Style rules are downloaded and parsed alongside the HTML. The browser will not paint anything until it has the CSS, because otherwise the page would flash unstyled.",
      whyItExists: "Separating style from structure lets one stylesheet restyle thousands of pages. The cascade and specificity decide which rule wins when several match the same element, and box-sizing decides how width is counted.",
      analogy: "A dress code applied to a crowd: many rules may apply to one person, and a clear precedence order decides which one wins.",
      connects: { from: ["html-doc", "html-metadata", "load-prefetch"], to: ["cssom"] },
      config: {
        format: "code", lang: "css", title: "Box sizing, specificity and cascade layers",
        value: "/* order of layers decides precedence, regardless of specificity inside */\n@layer reset, base, components, utilities;\n\n@layer reset {\n  *, *::before, *::after { box-sizing: border-box; }  /* width includes padding and border */\n}\n\n@layer components {\n  .card { width: 300px; padding: 16px; border: 1px solid #ccc; } /* still 300px wide */\n  .card.featured { border-color: gold; }   /* specificity 0,2,0 */\n}\n\n@layer utilities {\n  .hidden { display: none; }  /* later layer wins over components, even with low specificity */\n}\n\n/* Unlayered rules beat all layered rules; !important reverses layer order */"
      },
      gotchas: [
        "CSS in the <head> is render-blocking: the browser will not paint until it is downloaded and parsed. Inline critical CSS, keep the rest small, and avoid chains of @import (each one is a serial request).",
        "Content-box is the default, so width: 300px plus padding and border is wider than 300px and overflows. Setting box-sizing: border-box globally avoids this.",
        "Specificity wars: a more specific selector or !important beats your rule even if yours comes later. The DevTools Styles pane shows struck-through losing rules.",
        "A 404 for the stylesheet fails silently: the page renders unstyled with only a console and network error. Check the Network panel when styles are missing.",
        "Overly complex descendant selectors cost matching time on large DOMs; keep them short and flat."
      ],
      standard: { name: "CSS specifications (W3C CSS WG): Selectors, Cascade and Inheritance (incl. @layer), Box Sizing", note: "Cascade layers (@layer) are Baseline since 2022. Individual modules advance at different speeds, so check MDN's compatibility tables for newer features." }
    },

    "dom-tree": {
      id: "dom-tree", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "DOM tree", short: "DOM", icon: "🌳",
      plainEnglish: "The browser's live, in-memory family tree of the page: every tag becomes a node with parents, children and attributes. JavaScript reads and changes the page by editing this tree.",
      whyItExists: "Text cannot be edited safely while the page is running. A tree of objects can be searched, modified and observed, and the browser re-renders when it changes.",
      analogy: "An org chart of the page: every box reports to a parent, and changing the chart changes what the company looks like.",
      connects: { from: ["html-doc", "render-csr"], to: ["render-tree", "accessibility-tree", "react-fiber"] },
      config: {
        format: "code", lang: "js", title: "Reading and changing the DOM, cheaply",
        value: "// the HTML  <ul id=\"list\"><li>One</li></ul>  becomes nodes you can reach:\nconst list = document.getElementById(\"list\");\nconsole.log(list.children.length); // 1\n\n// build offscreen, insert once: one update instead of many\nconst frag = document.createDocumentFragment();\nfor (const text of [\"Two\", \"Three\"]) {\n  const li = document.createElement(\"li\");\n  li.textContent = text;         // textContent, not innerHTML, for user data\n  frag.append(li);\n}\nlist.append(frag);\n\n// observe changes instead of polling\nnew MutationObserver((records) => console.log(records.length, \"changes\"))\n  .observe(list, { childList: true });\n\n// Check in DevTools: Elements panel shows the DOM, which can differ from View Source"
      },
      gotchas: [
        "View Source shows the HTML sent; the Elements panel shows the live DOM after JavaScript and parser repairs. They often differ, and for CSR apps the source is nearly empty.",
        "Huge DOMs (thousands of nodes) slow style calculation, layout and memory use. Lighthouse flags an excessive DOM size; virtualise long lists.",
        "Setting innerHTML with user text creates cross-site scripting (XSS) holes. Use textContent or a sanitiser.",
        "Detached nodes still referenced by JavaScript are not freed, a common cause of memory leaks in single-page apps.",
        "Duplicate ids are tolerated by the parser, but getElementById returns only the first; this breaks labels, anchors and ARIA references."
      ],
      standard: { name: "DOM Living Standard (WHATWG)", note: "Stable and universally implemented. Shadow DOM (part of the DOM and HTML standards) gives components encapsulated subtrees." }
    },

    "cssom": {
      id: "cssom", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "CSSOM (CSS Object Model)", short: "CSSOM", icon: "🧮",
      plainEnglish: "The browser's tree of every style rule, plus for each element the final, computed values after all rules, inheritance and defaults have been resolved.",
      whyItExists: "Many rules can target one element, and relative values like em, % and inherit must become real values before anything can be measured. The CSSOM does that resolution, so layout has concrete numbers to work with.",
      analogy: "A final exam grade: lots of coursework (rules) feeds in, but what goes on the transcript is one resolved result per subject.",
      connects: { from: ["css-doc"], to: ["render-tree", "accessibility-tree"] },
      config: {
        format: "code", lang: "js", title: "Reading computed styles and changing CSS via the CSSOM",
        value: "const el = document.querySelector(\".card\");\n\n// final values after cascade and inheritance (px, rgb(), etc.)\nconst cs = getComputedStyle(el);\nconsole.log(cs.width, cs.color, cs.display);\n\n// inspect rules from stylesheets\nfor (const rule of document.styleSheets[0].cssRules) {\n  console.log(rule.cssText);\n}\n\n// set a custom property: cheap way to restyle many things\ndocument.documentElement.style.setProperty(\"--accent\", \"#0a7\");\n\n// constructable stylesheets (shared, adoptable by shadow roots)\nconst sheet = new CSSStyleSheet();\nsheet.replaceSync(\".card { border-radius: 8px }\");\ndocument.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];\n\n// Warning: reading cs.width right after a write can force layout (see Layout)."
      },
      gotchas: [
        "getComputedStyle returns resolved values and can force the browser to recalculate styles immediately; mixing it with writes in a loop is a performance trap.",
        "Cross-origin stylesheets throw a SecurityError (\"Cannot access rules\") when you read cssRules without CORS.",
        "Inline style writes, a class change on a high ancestor, or a variable change near the root can invalidate many elements and trigger a wide style recalculation.",
        "Computed values are not what you wrote: shorthand and relative units are expanded, and pseudo-classes like :hover change them at runtime."
      ],
      standard: { name: "CSS Object Model (CSSOM) specification (W3C CSS WG)", note: "Core parts (CSSStyleSheet, cssRules, getComputedStyle) are universal. Constructable stylesheets are Baseline in modern browsers." }
    },

    "render-tree": {
      id: "render-tree", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Render tree", short: "Render tree", icon: "🔗",
      plainEnglish: "The DOM and the styles meet here. The browser keeps only what will actually show, each element paired with its final styles, and leaves out things like display: none.",
      whyItExists: "Neither the DOM (structure) nor the CSSOM (styles) is enough to draw. Combining them gives layout a single list of visible boxes to measure. Hidden elements are skipped so no work is spent on them.",
      analogy: "A film shooting script made from the story and the costume notes together, with scenes cut from the film left out.",
      connects: { from: ["dom-tree", "cssom"], to: ["layout", "accessibility-tree"] },
      config: {
        format: "code", lang: "html", title: "What enters the render tree, and what does not",
        value: "<body>\n  <h1>Title</h1>                          <!-- in the tree -->\n  <p style=\"display: none\">Hidden</p>    <!-- NOT in the tree: no box at all -->\n  <p style=\"visibility: hidden\">Ghost</p> <!-- in the tree: takes space, not painted -->\n  <p style=\"opacity: 0\">Clear</p>         <!-- in the tree: takes space, painted transparent -->\n  <head>...</head>                        <!-- never in the tree -->\n  <span>Text</span>\n</body>\n\n<!-- Pseudo-elements are in the tree but NOT in the DOM:\n     p::before { content: \"Note: \" }  -->\n\n<!-- Chrome DevTools: Elements > Computed shows the final styles per box.\n     Modern engines call this the layout tree (Blink: LayoutObject tree). -->"
      },
      gotchas: [
        "display: none removes an element from the render tree, but visibility: hidden and opacity: 0 keep it, still taking space.",
        "The render tree is not the DOM: pseudo-elements like ::before and ::after appear in it, and <head> and display: none elements do not.",
        "Toggling display on large subtrees rebuilds part of the tree, then reruns layout and paint. Prefer class toggles with transform/opacity for animations.",
        "Engines call it by different names (Chrome: layout tree, Firefox: frame tree). The \"render tree\" is a teaching term for the same stage, not an API you can query."
      ],
      standard: { name: "Browser-engine concept (not named in a spec); CSS Display Module defines which elements generate boxes", note: "Teaching model. Blink, WebKit and Gecko each have their own internal structures, and these differ in detail." },
    },

    "layout": {
      id: "layout", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Layout (reflow)", short: "Layout", icon: "📐",
      plainEnglish: "The browser works out the exact size and position of every box on the page. If anything changes size or position later, it has to recalculate, which is called reflow.",
      whyItExists: "Styles say things like \"50% wide\" or \"below the heading\", but drawing needs pixel coordinates. Layout turns the rules into real numbers for the current window size and fonts.",
      analogy: "An architect turning a sketch into measured floor plans: moving one wall means redrawing the plans for every room that touches it.",
      connects: { from: ["render-tree"], to: ["paint", "core-web-vitals"] },
      config: {
        format: "code", lang: "js", title: "Layout thrashing and how to avoid it",
        value: "const boxes = document.querySelectorAll(\".box\");\n\n// BAD: read, write, read, write. Each read forces a synchronous layout\nfor (const box of boxes) {\n  const h = box.offsetHeight;          // read: forces layout if styles are dirty\n  box.style.height = h * 2 + \"px\";     // write: invalidates layout again\n}\n\n// GOOD: batch all reads, then all writes\nconst heights = [...boxes].map((b) => b.offsetHeight);   // reads\nboxes.forEach((b, i) => { b.style.height = heights[i] * 2 + \"px\"; }); // writes\n\n// Layout-triggering reads: offsetHeight, getBoundingClientRect(), scrollTop...\n// Avoid layout shift: reserve space\n// <img src=\"a.jpg\" width=\"800\" height=\"450\">   or   img { aspect-ratio: 16 / 9 }"
      },
      gotchas: [
        "Layout thrashing: alternating reads (offsetHeight, getBoundingClientRect) and writes forces a synchronous layout on every loop turn. DevTools shows \"Forced reflow\" warnings in the Performance panel.",
        "Layout shift (CLS): images without width and height, late-loading fonts and injected banners move content after the first paint. Reserve space with width/height, aspect-ratio or min-height.",
        "Animating width, height, top or left triggers layout every frame. Animate transform and opacity instead.",
        "Layout cost grows with the number of affected elements; a change near the top of a huge DOM can reflow almost everything. CSS containment (contain) limits the blast radius."
      ],
      standard: { name: "CSS layout modules (CSS Display, Flexbox, Grid, Box Model); Layout Instability API for CLS", note: "Layout is implementation-defined within the spec rules. CLS is measured through the Layout Instability API and is one of the Core Web Vitals." }
    },

    "paint": {
      id: "paint", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Paint", short: "Paint", icon: "🖌️",
      plainEnglish: "The browser records what to draw: backgrounds, borders, text and images, in the right order. It splits them into layers and turns the instructions into pixels.",
      whyItExists: "Once everything has a position, the browser must decide the drawing order (stacking) and produce actual colours. Painting into separate layers means a change in one layer does not force a repaint of everything else.",
      analogy: "A painter working on transparent sheets: backgrounds on one, text on another, so changing one sheet does not mean repainting the others.",
      connects: { from: ["layout"], to: ["composite", "core-web-vitals"] },
      config: {
        format: "code", lang: "css", title: "Cheap and expensive paint properties",
        value: "/* Paint-only changes (no layout): color, background, box-shadow, border-radius */\n.btn:hover { background: #0a7; }\n\n/* Expensive to paint, especially large or animated */\n.card {\n  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);\n  filter: blur(8px);\n  backdrop-filter: blur(12px);   /* costly on low-end GPUs */\n}\n\n/* Skip painting off-screen sections until they are near the viewport */\n.section {\n  content-visibility: auto;\n  contain-intrinsic-size: auto 800px;  /* placeholder size avoids layout jumps */\n}\n\n/* DevTools: Rendering > Paint flashing highlights repainted regions;\n   Performance panel shows Paint durations. */"
      },
      gotchas: [
        "Large blurs, shadows and filters are costly to paint, particularly when they animate or cover big areas. They make scrolling and animation janky on low-end phones.",
        "Painting a huge area (full-screen backgrounds, giant images) takes longer. Use appropriately sized images and avoid unnecessary full-page overlays.",
        "Changing color or background triggers repaint but not layout, which is cheaper than changing width, but still not free.",
        "content-visibility: auto without contain-intrinsic-size makes the scrollbar jump as sections render."
      ],
      standard: { name: "CSS Painting and Backgrounds specs; CSS Containment (content-visibility)", note: "Paint is an engine stage, not an API. content-visibility: auto is Baseline across modern browsers (Safari added support in 2024)." },
    },

    "composite": {
      id: "composite", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Composite", short: "Composite", icon: "🎞️",
      plainEnglish: "The graphics card stacks the painted layers into the final image on screen. Moving, fading or scaling a whole layer can be done here without redoing layout or paint, which is why those animations are smooth.",
      whyItExists: "The GPU is very good at moving and blending existing images. Doing animation there keeps frames at 60 or more per second even when the main thread is busy.",
      analogy: "Sliding transparent sheets around on an overhead projector: moving a sheet does not require redrawing what is on it.",
      connects: { from: ["paint"], to: ["event-loop", "core-web-vitals"] },
      config: {
        format: "code", lang: "css", title: "Compositor-friendly animation, will-change and View Transitions",
        value: "/* transform and opacity can run on the compositor: no layout, no paint */\n.drawer {\n  transform: translateX(-100%);\n  transition: transform 250ms ease;\n}\n.drawer.open { transform: translateX(0); }\n\n/* Hint sparingly: promotes the element to its own layer (uses GPU memory) */\n.modal { will-change: transform; }\n\n/* Respect motion preferences */\n@media (prefers-reduced-motion: reduce) { .drawer { transition: none; } }\n\n/* Cross-document View Transitions (multi-page sites) */\n@view-transition { navigation: auto; }\n\n/* Same-document View Transitions (JS) */\n/* document.startViewTransition(() => updateTheDom()); */\n::view-transition-old(root) { animation: fade-out 200ms; }"
      },
      gotchas: [
        "Animating width, height, top, left or margin triggers layout and paint each frame. Animate transform and opacity to stay on the compositor.",
        "will-change on many elements creates many layers and wastes GPU memory, and can make things worse. Apply only just before an animation, and remove it afterwards.",
        "Too many layers on a mobile device can cause memory pressure and flickering; check the Layers panel in DevTools.",
        "document.startViewTransition does not exist in every browser, so feature-detect before calling it (if (document.startViewTransition)). Cross-document @view-transition is not yet fully supported in Firefox.",
        "Respect prefers-reduced-motion: large animations can trigger motion sickness."
      ],
      standard: { name: "CSS Transforms, CSS Animations, CSS View Transitions Module Level 1 and 2", note: "Same-document view transitions are Baseline (all major browsers since October 2025). Cross-document (@view-transition) works in Chromium and Safari 18.2+, but not yet fully in Firefox." },
    },

    "event-loop": {
      id: "event-loop", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "JavaScript event loop", short: "Event loop", icon: "🔄",
      plainEnglish: "JavaScript on the page runs one task at a time on the main thread. The event loop picks the next job (a click, a timer, a network reply) and runs it to completion. The browser can only redraw between tasks.",
      whyItExists: "One thread keeps scripting simple, with no locks and no data races on the DOM. The price is that any long-running task freezes clicks, scrolling and drawing until it finishes.",
      analogy: "A single cashier serving a queue: each customer gets served fully before the next, so one person with a huge order makes everyone wait.",
      connects: { from: ["composite", "react-fiber", "load-third-party", "load-static-import"], to: ["react-fiber", "hydration", "core-web-vitals", "web-workers"] },
      config: {
        format: "code", lang: "js", title: "Tasks, microtasks, and breaking up long work with scheduler.yield()",
        value: "console.log(\"1 sync\");\nsetTimeout(() => console.log(\"4 task\"), 0);               // task queue\nPromise.resolve().then(() => console.log(\"3 microtask\")); // runs before next task\nconsole.log(\"2 sync\");\n// output: 1 sync, 2 sync, 3 microtask, 4 task\n\n// A long task (>50 ms) blocks input and rendering. Split it and yield:\nasync function processAll(items) {\n  for (const item of items) {\n    processOne(item);\n    if (\"scheduler\" in globalThis && \"yield\" in scheduler) {\n      await scheduler.yield();                    // lets input and rendering run\n    } else {\n      await new Promise((r) => setTimeout(r, 0)); // fallback\n    }\n  }\n}\n\n// Rendering opportunity: the browser may paint between tasks,\n// before the next requestAnimationFrame callbacks run."
      },
      gotchas: [
        "A task longer than 50 ms is a long task. While it runs, clicks and scrolling are not handled, which shows up as poor INP (aim for 200 ms or less at the 75th percentile).",
        "Microtasks (promises, queueMicrotask) run to completion before the browser can render. An endless microtask chain freezes the page just like a loop.",
        "setTimeout(fn, 0) is not instant: it is clamped (nested timers get a minimum delay) and background tabs are throttled heavily.",
        "scheduler.yield() is not available in every browser, so feature-detect it and keep a setTimeout fallback.",
        "Use requestAnimationFrame for visual updates and requestIdleCallback only for non-urgent work; the latter is not supported in Safari."
      ],
      standard: { name: "HTML Living Standard: event loop processing model; Scheduler API; Long Tasks and Event Timing APIs", note: "The event loop is fully specified in HTML. scheduler.yield() shipped in Chromium and has landed in some other engines; check support before relying on it. INP is a Core Web Vital." },
      review: ["requestIdleCallback support in Safari in late 2026"]
    },

    "react-fiber": {
      id: "react-fiber", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "React Fiber and Virtual DOM", short: "React Fiber", icon: "⚛️",
      plainEnglish: "React keeps a lightweight copy of the page in memory. When state changes it works out what changed (a diff), then updates only those real DOM parts. Fiber lets it split the work into small chunks.",
      whyItExists: "Updating the real DOM by hand across a complex UI is error-prone and slow. Declaring what the UI should look like and letting React find the minimal change is simpler, and Fiber's chunked rendering keeps urgent updates such as typing responsive.",
      analogy: "An editor comparing two drafts and marking only the sentences that differ, instead of retyping the whole document.",
      connects: { from: ["event-loop", "dom-tree", "render-csr"], to: ["hydration", "dom-tree", "state-management"] },
      config: {
        format: "code", lang: "tsx", title: "Keys, concurrent rendering and the React Compiler",
        value: "import { useState, useTransition, memo } from \"react\";\n\nfunction List({ items }: { items: { id: string; text: string }[] }) {\n  return (\n    <ul>\n      {/* stable key: lets React match items between renders and keep their state */}\n      {items.map((item) => <li key={item.id}>{item.text}</li>)}\n    </ul>\n  );\n}\n\nfunction Search({ all }: { all: string[] }) {\n  const [query, setQuery] = useState(\"\");\n  const [shown, setShown] = useState(all);\n  const [pending, startTransition] = useTransition();\n  return (\n    <input value={query} onChange={(e) => {\n      setQuery(e.target.value);                 // urgent: keep typing smooth\n      startTransition(() => setShown(all.filter((s) => s.includes(e.target.value)))); // can be interrupted\n    }} />\n  );\n}\n\n// Render phase: pure, may be paused or restarted. Commit phase: DOM changes, effects run.\n// React Compiler (babel-plugin-react-compiler) auto-memoizes, so manual memo/useMemo are rarely needed."
      },
      gotchas: [
        "Using array index as a key on a list that can reorder or insert causes wrong state to stick to the wrong rows and extra DOM work. Use a stable id.",
        "Render must be pure: side effects during render (mutations, fetches, Math.random in output) misbehave because React can run or discard renders more than once, including twice in Strict Mode in development.",
        "\"Too many re-renders\" error: calling setState directly in the body of a component creates an infinite loop; set state in an event handler or effect.",
        "The virtual DOM is not magic: it has its own cost, and unnecessary re-renders of big subtrees still hurt. Measure with the React DevTools Profiler before adding memoization.",
        "The React Compiler only helps code that follows the Rules of React. Components that mutate props or state may be skipped or behave differently."
      ],
      standard: { name: "React (library); React Fiber architecture; React Compiler", note: "Not a web standard: a library. React 19 is current stable; the React Compiler reached a stable 1.0 release in 2025 (check the React blog for the latest status)." },
    },

    "web-workers": {
      id: "web-workers", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Web Workers", short: "Web Workers", icon: "👷",
      plainEnglish: "Background threads for JavaScript. A worker runs heavy code without freezing the page, and talks to the main thread by sending messages. It cannot touch the DOM.",
      whyItExists: "The main thread must stay free to respond to clicks and draw frames. Moving heavy computing (parsing, image processing, search indexing) to a worker keeps the interface smooth.",
      analogy: "A back-office team: the front desk keeps serving customers while they crunch the paperwork and send back a note when done.",
      connects: { from: ["event-loop", "load-third-party"], to: ["event-loop", "state-management"] },
      config: {
        format: "code", lang: "js", title: "Offloading work to a worker with postMessage",
        value: "// main.js\nconst worker = new Worker(new URL(\"./search-worker.js\", import.meta.url), { type: \"module\" });\n\nworker.postMessage({ type: \"index\", docs });   // data is copied (structured clone)\nworker.onmessage = (e) => render(e.data.results);\nworker.onerror = (e) => console.error(\"worker failed\", e.message);\n\n// search-worker.js: no document, no window; has self, fetch, IndexedDB\nlet index;\nself.onmessage = ({ data }) => {\n  if (data.type === \"index\") index = buildIndex(data.docs);\n  if (data.type === \"query\") self.postMessage({ results: index.search(data.q) });\n};\n\n// Large binary data: transfer, do not copy\n// worker.postMessage(buffer, [buffer]);"
      },
      gotchas: [
        "Workers have no access to the DOM, document or window. Referencing them throws a ReferenceError; use self, and send results back for the main thread to apply.",
        "postMessage copies data with structured clone, which is slow for big objects. Use transferable objects (ArrayBuffer) or SharedArrayBuffer, which needs cross-origin isolation headers (COOP and COEP).",
        "A worker script must follow same-origin rules; a cross-origin URL fails with a SecurityError. Bundlers need the new URL(..., import.meta.url) pattern to bundle them.",
        "Each worker has startup and memory cost. Reuse one or a small pool instead of creating one per task, and call terminate() when finished.",
        "Uncaught errors inside a worker do not crash the page; they surface only through the error event, so it is easy to miss them."
      ],
      standard: { name: "HTML Living Standard: Web Workers (dedicated, shared; Service Workers are a separate spec)", note: "Baseline for many years. Module workers are supported in all current major browsers." },
      inPath: false, pathNote: "runs off the main thread"
    },

    "webassembly": {
      id: "webassembly", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Wasm", short: "Wasm", icon: "⚙️",
      plainEnglish: "WebAssembly (Wasm) is a compact, pre-compiled format that lets code written in Rust or C++ run in the browser, beside JavaScript and in the same security sandbox. It suits heavy number crunching, not building pages.",
      whyItExists: "JavaScript is text that the engine has to parse and then optimize while it runs. Wasm arrives already compiled to a low-level form, so CPU-heavy work (codecs, image editing, cryptography, CAD, games) runs at a steadier speed, and existing native libraries can run on the web without a rewrite.",
      analogy: "A specialist contractor: brought in for the heavy job with their own tools, while your usual staff (JavaScript) still deal with customers.",
      connects: { from: ["event-loop", "web-workers"], to: ["web-workers", "event-loop"] },
      config: {
        format: "code", lang: "js", title: "Load a .wasm module inside a worker and call it",
        value: "// image-worker.js: heavy work stays off the main thread\nconst imports = { env: { log: (n) => console.log(n) } };\nconst ready = WebAssembly.instantiateStreaming(\n  fetch(\"/resize.wasm\"),   // must be served as Content-Type: application/wasm\n  imports\n);\n\nself.onmessage = async ({ data }) => {\n  const { instance } = await ready;\n  const { memory, alloc, grayscale } = instance.exports;\n\n  // Wasm only sees its own linear memory: copy the pixels in, then out\n  const ptr = alloc(data.pixels.length);\n  new Uint8Array(memory.buffer, ptr, data.pixels.length).set(data.pixels);\n  grayscale(ptr, data.pixels.length);\n  self.postMessage(new Uint8Array(memory.buffer, ptr, data.pixels.length).slice());\n};\n\n// JavaScript vs Wasm\n// Use JavaScript: UI, DOM updates, fetching data, glue code\n// Use Wasm: hot loops you have measured, or a C/C++/Rust library you need\n// Costs: extra download and toolchain, copying at the boundary, harder debugging"
      },
      gotchas: [
        "Wasm is not automatically faster. The engine already optimizes hot JavaScript well, and many small calls or string copies across the boundary can cancel the gain. Measure both.",
        "instantiateStreaming rejects with a TypeError if the server does not send Content-Type: application/wasm, and a 404 on the .wasm file fails the same way.",
        "A strict Content-Security-Policy blocks compilation with a CompileError unless script-src includes 'wasm-unsafe-eval'.",
        "Wasm cannot touch the DOM directly; it goes through JavaScript. A long Wasm call on the main thread freezes the page and hurts INP, so run heavy work in a Web Worker.",
        "Threads need SharedArrayBuffer, which only works on cross-origin isolated pages (COOP and COEP headers). Languages that bring their own runtime, such as Go or .NET, add a large download."
      ],
      standard: { name: "W3C WebAssembly specification", note: "Supported in all current major browsers. It also runs outside the browser, for example on some edge platforms and server runtimes." },
      inPath: false, pathNote: "only on pages that ship a .wasm file"
    },

    "accessibility-tree": {
      id: "accessibility-tree", tab: "frontend", layer: "fe-engine", kind: "component",
      name: "Accessibility tree", short: "A11y tree", icon: "♿",
      plainEnglish: "A simplified version of the page that the browser builds for assistive technology. It lists each meaningful element with its role (button, link), its name and its state. Screen readers and some AI agents read this instead of the pixels.",
      whyItExists: "Visual layout means nothing to a blind user or a program. The browser derives a semantic tree from the DOM and styles so tools can ask what is on the page, what each part is called and what can be done with it.",
      analogy: "A building directory in the lobby: it lists who is where and what each door does, without describing the paint colours.",
      connects: { from: ["dom-tree", "cssom", "render-tree"], to: ["a11y", "a11y-aria-focus", "webmcp", "persona-ai-agent"] },
      config: {
        format: "code", lang: "html", title: "Native elements give you the tree for free; ARIA fills the gaps",
        value: "<!-- Good: role, name and keyboard behaviour all come from the element -->\n<button type=\"submit\">Book flight</button>\n<!-- tree: button, name \"Book flight\" -->\n\n<!-- Bad: looks like a button, but the tree sees an anonymous generic container -->\n<div class=\"btn\" onclick=\"book()\">Book flight</div>\n\n<!-- Icon-only control needs an explicit name -->\n<button aria-label=\"Close dialog\"><svg aria-hidden=\"true\">...</svg></button>\n\n<label for=\"email\">Email</label>\n<input id=\"email\" type=\"email\" required aria-describedby=\"email-hint\" />\n<p id=\"email-hint\">We only use this for your receipt.</p>\n\n<!-- Hidden from the tree: display:none, hidden, aria-hidden=\"true\" -->\n<!-- Inspect: Chrome DevTools > Elements > Accessibility pane -->"
      },
      gotchas: [
        "Unlabelled controls: an icon button without text or aria-label has no accessible name, so a screen reader or an agent hears only \"button\". Lighthouse and axe flag this.",
        "A clickable <div> has no role or keyboard support. Use native <button> and <a>; ARIA adds meaning but not behaviour.",
        "aria-hidden=\"true\" on a focusable element removes it from the tree but leaves it in the tab order, which confuses screen reader users.",
        "The \"Accessibility Object Model\" JavaScript API proposals (such as computedRole and computedName) are mostly unshipped or still experimental. Rely on DevTools, testing libraries (getByRole) and platform screen readers, not on a script API.",
        "Which tree an AI agent reads depends on the agent: some read screenshots, some the DOM, some the accessibility tree. Good semantics help in all these cases, but there is no guarantee."
      ],
      standard: { name: "WAI-ARIA, Core-AAM, HTML-AAM (W3C); Accessibility Object Model (WICG proposal)", note: "The accessibility tree is implemented by every browser but exposed to assistive tech through platform APIs, not to scripts. The AOM JavaScript API is a proposal, not a standard." },
    }
  });
})(window.CATALOG);
