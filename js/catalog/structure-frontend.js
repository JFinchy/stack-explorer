/* Structure for the Frontend tab: layers, pickers, widgets, persona flows and rules.
   Node content lives in js/catalog/content/fe-*.js and js/catalog/examples.js (hydration). */
(function (C) {
  "use strict";

  C.addLayers([
    { id: "fe-build", tab: "frontend", deploy: true, title: "Build and bundle",
      blurb: "Runs once when you deploy, before any visitor arrives: your source code becomes small, cacheable files on the CDN.",
      rows: [
        { spine: "bundler", right: ["import-graph"] },
        { spine: "tree-shaking" },
        { spine: "route-splitting" },
        { spine: "compression" }
      ] },
    { id: "fe-personas", tab: "frontend", title: "Who is visiting",
      blurb: "The same page is visited by people, search crawlers, attack bots and AI agents, and each takes a different path through it.",
      rows: [{ nodes: ["persona-human", "persona-seo-bot", "persona-ddos-bot", "persona-ai-agent"] }] },
    { id: "fe-connection", tab: "frontend", title: "Connection and protocols",
      blurb: "Before any page data moves: the browser opens a connection to the edge, encrypts it with TLS, and agrees which version of HTTP to speak over it.",
      pickers: ["http-version"], widgets: ["ttfb-handshakes", "tls-steps"],
      rows: [
        { left: ["http-basics"], right: ["tls-handshake", "tls-certificates"] },
        { left: ["tcp-udp"], right: ["slot:http-version"] }
      ] },
    { id: "fe-edge", tab: "frontend", title: "Edge, delivery and security",
      blurb: "Servers close to the visitor: they find the site, block bad traffic, serve cached files and add security rules before anything reaches your app.",
      rows: [
        { spine: "fe-waf", left: ["fe-dns"] },
        { spine: "edge-middleware", left: ["auth-cookies"], right: ["ab-flags"] },
        { spine: "fe-cdn", left: ["robots-txt", "sitemap-xml"], right: ["llms-txt"] },
        { spine: "security-headers" }
      ] },
    { id: "fe-rendering", tab: "frontend", title: "Rendering and loading strategy",
      blurb: "Where the HTML gets built (server, build step or browser) and when each piece of JavaScript is downloaded.",
      pickers: ["render", "loading"], widgets: ["hydration-timeline"],
      rows: [
        { spine: "slot:render" },
        { spine: "html-metadata", left: ["opengraph"], right: ["json-ld"] },
        { spine: "slot:loading" }
      ] },
    { id: "fe-engine", tab: "frontend", title: "Browser rendering engine",
      blurb: "Inside the browser: HTML and CSS are parsed side by side, meet in the render tree, and become pixels. Then JavaScript makes the page interactive.",
      widgets: ["crp-simulator"],
      rows: [
        { pair: ["html-doc", "css-doc"] },
        { pair: ["dom-tree", "cssom"] },
        { spine: "render-tree", right: ["accessibility-tree"] },
        { spine: "layout" },
        { spine: "paint" },
        { spine: "composite" },
        { spine: "event-loop", left: ["web-workers", "webassembly"], right: ["react-fiber"] },
        { spine: "hydration" }
      ] },
    { id: "fe-runtime", tab: "frontend", title: "Runtime, UI and state",
      blurb: "The running app: where data is kept, how long lists stay fast, and how people and agents operate the interface.",
      pickers: ["storage"], widgets: ["storage-matrix"],
      rows: [
        { spine: "state-management", left: ["slot:storage"], right: ["webmcp"] },
        { nodes: ["virtualized-lists", "design-system", "a11y-aria-focus"] }
      ] },
    { id: "fe-bridge", tab: "frontend", title: "Data and backend bridge",
      blurb: "How the browser talks to your backend for data after the page loads.",
      pickers: ["fe-api"],
      jump: { tab: "infra", layer: "middle", label: "Jump to Infrastructure: middle layer and compute" },
      rows: [{ spine: "slot:fe-api", right: ["fe-realtime"] }] },
    { id: "fe-rail", tab: "frontend", rail: true, title: "Cross-cutting",
      blurb: "Things you measure and design for across every band.",
      rows: [{ nodes: ["core-web-vitals", "rum-observability", "analytics", "a11y", "agent-readiness"] }] }
  ]);

  C.addPickers({
    persona: { id: "persona", tab: "frontend", layer: "fe-personas", label: "Visitor",
      options: ["persona-human", "persona-seo-bot", "persona-ddos-bot", "persona-ai-agent"], default: "persona-human", display: "segmented" },
    render: { id: "render", tab: "frontend", layer: "fe-rendering", label: "Rendering",
      options: ["render-csr", "render-ssr", "render-ssg-isr", "render-streaming-ssr", "render-islands"], default: "render-ssr", display: "cards" },
    loading: { id: "loading", tab: "frontend", layer: "fe-rendering", label: "Loading",
      options: ["load-static-import", "load-dynamic-import", "load-on-visibility", "load-on-interaction", "load-prefetch", "load-prpl", "load-third-party"],
      default: "load-dynamic-import", display: "cards" },
    storage: { id: "storage", tab: "frontend", layer: "fe-runtime", label: "Browser storage",
      options: ["storage-cookies", "storage-local", "storage-session", "storage-indexeddb", "storage-cache-api"], default: "storage-indexeddb", display: "cards" },
    "fe-api": { id: "fe-api", tab: "frontend", layer: "fe-bridge", label: "API style",
      options: ["fe-bff", "fe-graphql"], default: "fe-bff", display: "cards" },
    "http-version": { id: "http-version", tab: "frontend", layer: "fe-connection", label: "HTTP version",
      options: ["http-1-1", "http-2", "http-3"], default: "http-2", display: "cards" }
  });

  C.addWidgets({
    "hydration-timeline": { id: "hydration-timeline", tab: "frontend", layer: "fe-rendering", title: "Rendering and hydration timeline",
      intro: "When does the visitor see something, and when can they use it? Same page, same network, different rendering strategy (illustrative numbers)." },
    "crp-simulator": { id: "crp-simulator", tab: "frontend", layer: "fe-engine", title: "Critical rendering path and Core Web Vitals",
      intro: "Turn on common mistakes and watch where the pipeline stalls and how LCP, INP and CLS move (illustrative numbers).", nodes: ["core-web-vitals"] },
    "ttfb-handshakes": { id: "ttfb-handshakes", tab: "frontend", layer: "fe-connection", title: "Round trips before the first byte", nodes: ["tcp-udp"],
      intro: "Every round trip to the server costs the network latency. Compare how many each protocol needs before the page starts to arrive (illustrative: server time not included)." },
    "tls-steps": { id: "tls-steps", tab: "frontend", layer: "fe-connection", title: "TLS handshake, step by step", nodes: ["tls-handshake"],
      intro: "Step through what the browser and server send before HTTPS can carry a request, then break it to see the error each mistake causes." },
    "storage-matrix": { id: "storage-matrix", tab: "frontend", layer: "fe-runtime", title: "Storage and caching matrix",
      intro: "Where can the browser keep data, how much, for how long, and does it travel with every request?" }
  });

  var RENDER_OK = { ok: ["200 OK"], err: ["500 Internal Server Error", "504 Gateway Timeout"] };
  function renderStop(extra) {
    return Object.assign({ stop: "slot:render", works: true, egress: "pass", label: "server renders full HTML for this request", statuses: RENDER_OK,
      variants: [
        { when: { render: ["render-csr"] }, label: "returns the same nearly empty HTML shell for every URL",
          statuses: { ok: ["200 OK"], err: ["404 Not Found (host has no single-page-app fallback)"] } },
        { when: { render: ["render-ssg-isr"] }, label: "serves HTML built ahead of time; ISR rebuilds it in the background after it goes stale (if the rebuild fails, the old page keeps being served)",
          statuses: { ok: ["200 OK"], err: ["404 Not Found", "500 Internal Server Error (first request for a page never built, and its render failed)"] } },
        { when: { render: ["render-streaming-ssr"] }, label: "sends the page shell at once, then streams each Suspense section when its data is ready",
          statuses: { ok: ["200 OK (streamed)"], err: ["500 Internal Server Error (before the shell is sent)"] } },
        { when: { render: ["render-islands"] }, label: "server HTML with a few interactive islands marked for hydration" }
      ] }, extra || {});
  }
  function edgeStops(o) {
    o = o || {};
    return [
      { stop: "slot:persona" },
      { stop: "fe-waf", egress: "skip", blocker: true, label: o.waf || "bot and rate-limit rules pass",
        statuses: { err: ["403 Forbidden", "429 Too Many Requests"] } },
      { stop: "edge-middleware", egress: "pass", label: o.middleware || "reads the session cookie, picks an A/B bucket",
        statuses: { ok: ["307 Temporary Redirect (no session → /login)"] } },
      { stop: "fe-cdn", egress: "pass", edgeCache: true, label: "cache MISS → origin", returnLabel: "kept at the edge (Cache-Control: s-maxage)",
        statuses: { ok: ["200 OK", "304 Not Modified"], err: ["502 Bad Gateway", "504 Gateway Timeout"] } },
      { stop: "security-headers", egress: "pass", label: "request passes through", returnLabel: "adds CSP, HSTS and nosniff headers" },
      renderStop(o.render)
    ];
  }
  var DNS = { id: "dns", kind: "dns", type: "loop", trigger: "dns", host: "www.example.com", stops: [{ stop: "slot:persona" }, { stop: "fe-dns" }],
    label: "DNS: www.example.com → {entry} ({host})" };
  var ENTRY = [{ node: "fe-cdn", host: "d2example.cdn.example.net" }];
  var CONNECT = { id: "connect", kind: "connection", type: "loop", trigger: "once", stops: [{ stop: "slot:persona" }, { stop: "tls-handshake" }],
    label: "TCP + TLS 1.3 handshake: 2 round trips, then HTTP/2 on one connection",
    variants: [
      { when: { "http-version": ["http-1-1"] }, label: "TCP + TLS handshake on each of up to 6 connections, then HTTP/1.1" },
      { when: { "http-version": ["http-3"] }, label: "QUIC: transport + TLS 1.3 in 1 round trip (0 on a return visit), then HTTP/3" }
    ] };
  var HYDRATE = { stop: "hydration", label: "attaches event handlers to the server HTML", unless: { render: ["render-csr"] },
    skipNote: "With client-side rendering there is no server HTML to hydrate: React builds the page in the browser instead.",
    variants: [
      { when: { render: ["render-islands"] }, label: "only the interactive islands hydrate; the rest stays static HTML" },
      { when: { render: ["render-streaming-ssr"] }, label: "each Suspense section hydrates as it arrives" }
    ] };
  var LOADING = { stop: "slot:loading", label: "route chunk loads now; other routes load when visited",
    variants: [
      { when: { loading: ["load-static-import"] }, label: "one bundle: everything downloads before the app runs" },
      { when: { loading: ["load-on-visibility"] }, label: "below-the-fold widgets load when scrolled into view" },
      { when: { loading: ["load-on-interaction"] }, label: "heavy widgets load on first click or focus" },
      { when: { loading: ["load-prefetch"] }, label: "preload: critical files now; prefetch: likely next pages when idle" },
      { when: { loading: ["load-prpl"] }, label: "push critical, render first route, pre-cache the rest, lazy-load" },
      { when: { loading: ["load-third-party"] }, label: "third-party scripts: async or defer, off the critical path" }
    ] };

  C.addFlows({
    "fe-human": {
      id: "fe-human", tab: "frontend", origin: "slot:persona", dnsTtlSeconds: 15, entryPoints: ENTRY,
      scenarios: [
        { id: "miss", label: "Normal visit (CDN cache miss)" },
        { id: "edge-hit", label: "CDN cache hit", turnAt: "edgeCache", status: "200 OK (served from the CDN edge)", statusKind: "ok",
          when: { render: ["render-csr", "render-ssg-isr", "render-islands"] } }
      ],
      segments: [
        { id: "build", kind: "build", type: "pipeline", trigger: "once", label: "deployed: hashed, compressed files on the CDN",
          stops: [{ stop: "bundler", label: "compiles TypeScript and JSX" }, { stop: "import-graph", label: "follows every import" },
            { stop: "tree-shaking", label: "drops unused exports" }, { stop: "route-splitting", label: "one chunk per route" },
            { stop: "compression", label: "Brotli and gzip copies, uploaded to the CDN with long cache lifetimes" }] },
        DNS,
        CONNECT,
        { id: "token", kind: "token", type: "loop", trigger: "once", stops: [{ stop: "slot:persona" }, { stop: "auth-cookies" }],
          label: "sign in → Set-Cookie: session (HttpOnly; Secure; SameSite=Lax)" },
        { id: "request", kind: "request", type: "request", stops: edgeStops() },
        { id: "render", kind: "render", type: "pipeline", label: "first paint, then interactive",
          stops: [
            { stop: "slot:render", label: "HTML streams to the browser" },
            { stop: "html-metadata", label: "<head>: charset, viewport, preload hints" },
            LOADING,
            { fork: [
              [{ stop: "html-doc", label: "HTML parsed" },
                { stop: "dom-tree", label: "DOM tree built", variants: [{ when: { render: ["render-csr"] }, label: "nearly empty DOM: <div id=\"root\">" }] }],
              [{ stop: "css-doc", label: "CSS downloaded (blocks rendering)" }, { stop: "cssom", label: "CSSOM built" }]
            ] },
            { stop: "render-tree", label: "DOM + CSSOM meet: visible nodes with their styles" },
            { stop: "layout", label: "sizes and positions (reflow)" },
            { stop: "paint", label: "pixels drawn into layers" },
            { stop: "composite", label: "GPU combines layers: first paint" },
            { stop: "event-loop", label: "JavaScript runs, one task at a time" },
            { stop: "react-fiber", label: "Virtual DOM compared with the page",
              variants: [{ when: { render: ["render-csr"] }, label: "React builds the whole page in the browser" }] },
            HYDRATE,
            { stop: "state-management", label: "app state ready" }
          ] },
        { id: "api", kind: "request", type: "loop", stops: [{ stop: "state-management" }, { stop: "slot:fe-api" }],
          label: "fetch data → JSON, kept in the server cache",
          variants: [{ when: { "fe-api": ["fe-graphql"] }, label: "POST /graphql → only the fields the screen asked for" }] },
        { id: "push", kind: "event", type: "oneway", stops: [{ stop: "fe-realtime" }, { stop: "state-management" }],
          label: "server push (SSE or WebSocket) updates state" }
      ]
    },
    "fe-seo-bot": {
      id: "fe-seo-bot", tab: "frontend", origin: "slot:persona", dnsTtlSeconds: 15, entryPoints: ENTRY,
      scenarios: [{ id: "miss", label: "Crawl one page" }],
      segments: [
        DNS,
        CONNECT,
        { id: "robots", kind: "request", type: "loop", trigger: "once", stops: [{ stop: "slot:persona" }, { stop: "robots-txt" }],
          label: "GET /robots.txt → Allow: /, Sitemap: …" },
        { id: "sitemap", kind: "request", type: "loop", trigger: "once", stops: [{ stop: "slot:persona" }, { stop: "sitemap-xml" }],
          label: "GET /sitemap.xml → page URLs with last-modified dates" },
        { id: "request", kind: "request", type: "request",
          stops: edgeStops({ waf: "verified crawler allowed", middleware: "no cookie: default variant, no A/B test",
            render: { variants: [
              { when: { render: ["render-csr"] }, label: "empty HTML shell: the content needs JavaScript to appear", statuses: { ok: ["200 OK"] } },
              { when: { render: ["render-ssg-isr"] }, label: "full pre-built HTML, ready to index" },
              { when: { render: ["render-streaming-ssr"] }, label: "full HTML once the stream finishes", statuses: { ok: ["200 OK (streamed)"] } }
            ] } }) },
        { id: "render", kind: "render", type: "pipeline", label: "indexed",
          stops: [
            { stop: "slot:render", label: "HTML arrives" },
            { stop: "html-metadata", label: "reads title, meta description, canonical, robots meta" },
            { fork: [[{ stop: "opengraph", label: "og:title and og:image for link previews" }],
              [{ stop: "json-ld", label: "schema.org data → rich results" }]] },
            { stop: "html-doc", label: "indexes the text and follows links" },
            { stop: "dom-tree", label: "full content indexed on the first pass",
              variants: [{ when: { render: ["render-csr"] }, label: "empty <div id=\"root\">: content waits for a later JavaScript render, if it happens at all" }] }
          ] }
      ]
    },
    "fe-ddos-bot": {
      id: "fe-ddos-bot", tab: "frontend", origin: "slot:persona", dnsTtlSeconds: 15, entryPoints: ENTRY,
      scenarios: [
        { id: "rate-limit", label: "Flood → rate limited (429)", turnAt: "blocker", status: "429 Too Many Requests (rate limit)", statusKind: "err" },
        { id: "waf-block", label: "Known bad bot → blocked (403)", turnAt: "blocker", status: "403 Forbidden (bot rule or IP reputation)", statusKind: "err" },
        { id: "edge-hit", label: "Cache absorbs it (200 from the edge)", turnAt: "edgeCache", status: "200 OK from the edge cache (your servers never see it)", statusKind: "ok",
          when: { render: ["render-csr", "render-ssg-isr", "render-islands"] } }
      ],
      segments: [
        DNS,
        CONNECT,
        { id: "request", kind: "request", type: "request", repeat: 3, repeatLabel: "request #{n} from the same IP range",
          stops: edgeStops({ waf: "request counted against the rate limit" }) }
      ]
    },
    "fe-ai-agent": {
      id: "fe-ai-agent", tab: "frontend", origin: "slot:persona", dnsTtlSeconds: 15, entryPoints: ENTRY,
      scenarios: [{ id: "miss", label: "Agent completes a task" }],
      segments: [
        DNS,
        CONNECT,
        { id: "llms", kind: "request", type: "loop", trigger: "once", stops: [{ stop: "slot:persona" }, { stop: "llms-txt" }],
          label: "GET /llms.txt → site summary and links to Markdown docs" },
        { id: "request", kind: "request", type: "request",
          stops: edgeStops({ waf: "identified agent allowed", middleware: "no cookie yet: default variant" }) },
        { id: "render", kind: "render", type: "pipeline", label: "acts through declared tools",
          stops: [
            { stop: "slot:render", label: "HTML arrives" },
            { stop: "html-metadata", label: "title, description and structured data hints" },
            { stop: "html-doc", label: "HTML parsed" },
            { stop: "dom-tree", label: "DOM built",
              variants: [{ when: { render: ["render-csr"] }, label: "agent runs JavaScript, so CSR content appears; HTML-only fetchers see an empty shell" }] },
            { stop: "accessibility-tree", label: "reads roles, names and states (\"button: Book flight\")" },
            { stop: "webmcp", label: "calls a tool the page declared, e.g. searchFlights()" }
          ] },
        { id: "api", kind: "request", type: "loop", stops: [{ stop: "webmcp" }, { stop: "slot:fe-api" }],
          label: "the tool makes the app's own API call → JSON",
          variants: [{ when: { "fe-api": ["fe-graphql"] }, label: "the tool sends the app's own GraphQL query → JSON" }] }
      ]
    }
  });

  C.addRules([
    { id: "csr-seo", tab: "frontend", level: "warn", when: { render: ["render-csr"], persona: ["persona-seo-bot"] }, layers: ["fe-rendering", "fe-engine"],
      text: "Client-side rendering sends crawlers an empty page. Google renders JavaScript later in a separate queue, and many other crawlers and link-preview bots never run it. Use SSR or SSG for pages that must be found." },
    { id: "csr-agent", tab: "frontend", level: "info", when: { render: ["render-csr"], persona: ["persona-ai-agent"] }, layers: ["fe-rendering"],
      text: "Agents that drive a real browser can see client-rendered content, but agents and tools that only fetch HTML see an empty shell. Server-rendered HTML works for both." },
    { id: "csr-static-bundle", tab: "frontend", level: "warn", when: { render: ["render-csr"], loading: ["load-static-import"] }, layers: ["fe-rendering"],
      text: "Client-side rendering with one big bundle: nothing appears until all the JavaScript has downloaded and run. Split the bundle by route so the first screen needs less." },
    { id: "ssg-personalized", tab: "frontend", level: "info", when: { render: ["render-ssg-isr"] }, layers: ["fe-rendering", "fe-edge"],
      text: "Pre-built pages are the same for every visitor. Personalize in edge middleware or in the browser after load, and never bake private data into a cached page." },
    { id: "islands-shared-state", tab: "frontend", level: "info", when: { render: ["render-islands"] }, layers: ["fe-rendering", "fe-runtime"],
      text: "Each island hydrates on its own. State shared between islands needs a small shared store or events, not one app-wide React tree." },
    { id: "interaction-inp", tab: "frontend", level: "info", when: { loading: ["load-on-interaction"] }, layers: ["fe-rendering"],
      text: "The first click waits for the code to download, which can hurt INP on slow networks. Start the download on hover or focus, or prefetch when idle." },
    { id: "third-party-main-thread", tab: "frontend", level: "info", when: { loading: ["load-third-party"] }, layers: ["fe-rendering", "fe-engine"],
      text: "Third-party tags compete with your code for the browser's single JavaScript thread. Load them with async or defer, after the page is interactive, or move them to a Web Worker." },
    { id: "ddos-edge", tab: "frontend", level: "info", when: { persona: ["persona-ddos-bot"] }, layers: ["fe-edge"],
      text: "Floods are stopped at the edge: rate limits and bot rules return 429 or 403, and cached pages are served without touching your servers. Uncacheable routes (search, login, APIs) need the tightest limits." },
    { id: "graphql-caching", tab: "frontend", level: "info", when: { "fe-api": ["fe-graphql"] }, layers: ["fe-bridge"],
      text: "GraphQL usually uses POST, which CDNs do not cache. Persisted queries turn each query into a short id sent with GET, so responses can be cached and arbitrary queries rejected." },
    { id: "http1-connections", tab: "frontend", level: "warn", when: { "http-version": ["http-1-1"] }, layers: ["fe-connection"],
      text: "HTTP/1.1 sends one request at a time per connection, so browsers open about six per host and queue the rest, each new connection paying its own handshake. Turn on HTTP/2 at the CDN; it costs nothing and every browser supports it." },
    { id: "http2-sharding", tab: "frontend", level: "info", when: { "http-version": ["http-2"] }, layers: ["fe-connection"],
      text: "HTTP/2 carries every request on one connection, so HTTP/1.1 tricks now hurt: extra hostnames (domain sharding) add DNS lookups and handshakes. Lost packets still stall the whole connection on TCP; that is what HTTP/3 fixes." },
    { id: "http3-fallback", tab: "frontend", level: "info", when: { "http-version": ["http-3"] }, layers: ["fe-connection"],
      text: "Browsers learn about HTTP/3 from an Alt-Svc header or an HTTPS DNS record, and fall back to HTTP/2 when UDP port 443 is blocked. Keep HTTP/2 enabled alongside it." },
    { id: "storage-cookies-size", tab: "frontend", level: "info", when: { storage: ["storage-cookies"] }, layers: ["fe-runtime"],
      text: "Cookies travel with every request to their domain, including image and script requests. Keep them small (about 4 KB each) and use them for session ids, not app data." }
  ]);
})(window.CATALOG);
