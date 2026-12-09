/* fe-build-edge-personas.js: Frontend catalog nodes for visitors, build, edge and delivery, head metadata and WebMCP (Phase 5 content agent) */
(function (C) {
  "use strict";
  C.addNodes({
    "persona-human": {
      id: "persona-human", tab: "frontend", layer: "fe-personas", kind: "component",
      name: "Human visitor", short: "Human", icon: "🧑‍💻",
      plainEnglish: "A person with a browser. Their visit is the full journey: look up the site, pass the edge, download the page, build it on screen, and run its JavaScript until it responds to clicks.",
      whyItExists: "Most pages are designed for this visitor, so the full path matters: DNS, the CDN, rendering, hydration and the JavaScript runtime. Every slow or broken step shows up as a person waiting, a blank screen or a button that does nothing.",
      analogy: "A customer walking into a shop: they find the address, get past the door, see the shelves, and expect the tills to work as soon as they reach them.",
      connects: { from: [], to: ["fe-dns", "fe-waf", "fe-cdn", "auth-cookies", "html-doc", "core-web-vitals"] },
      config: {
        format: "code", lang: "http", title: "What a browser sends when a person opens a page",
        value: `GET /pricing HTTP/2
Host: www.example.com
Accept: text/html,application/xhtml+xml
Accept-Encoding: gzip, deflate, br, zstd
Accept-Language: en-GB,en;q=0.9
Cookie: session=EXAMPLE-SESSION-ID
Sec-Fetch-Dest: document
Sec-Fetch-Mode: navigate
Sec-Fetch-Site: none
User-Agent: Mozilla/5.0 (...) Chrome/150.0 Safari/537.36`
      },
      gotchas: [
        "A person can be on a slow phone, a metered connection or a screen reader. Test on a throttled mid-range phone, not only your fast laptop, or you will miss slow LCP and INP problems.",
        "A page that looks ready but ignores taps means hydration has not finished yet. Visitors respond with repeated clicks (rage clicks), which show up in RUM data as poor INP.",
        "Cached copies are shared: a personalized page cached by the CDN can show one visitor's data to another. Mark personal responses Cache-Control: private or no-store.",
        "A 5xx or 429 from the edge is seen by a person as a blank or error page. Give users a useful error page and a retry, not a raw gateway message."
      ],
      standard: { name: "HTTP and the browser navigation model (Fetch, HTML Standard)", note: "Stable web standards. What differs between visits is the device, network and cache state, not the protocol." }
    },

    "persona-seo-bot": {
      id: "persona-seo-bot", tab: "frontend", layer: "fe-personas", kind: "component",
      name: "Search crawler (SEO bot)", short: "SEO bot", icon: "🕷️",
      plainEnglish: "A program such as Googlebot that fetches your pages so a search engine can index them. It reads robots.txt and sitemap.xml first, then the HTML and its metadata.",
      whyItExists: "If a crawler cannot read your content, the page does not rank. Google renders JavaScript in a separate, deferred queue, and many other crawlers and link-preview bots never run it, so pure client-side rendering can leave them with an empty page.",
      analogy: "A librarian cataloguing books from their covers and contents pages: if the book arrives as blank pages that only fill in later, it may be filed wrongly or not at all.",
      connects: { from: [], to: ["robots-txt", "sitemap-xml", "fe-waf", "fe-cdn", "html-metadata", "opengraph", "json-ld"] },
      config: {
        format: "code", lang: "http", title: "A crawl request, and how to verify it is really Googlebot",
        value: `GET /pricing HTTP/1.1
Host: www.example.com
User-Agent: Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)
Accept: text/html
Accept-Encoding: gzip, br

# Anyone can fake the User-Agent. Verify:
#  1. reverse DNS of the client IP -> crawl-66-249-66-1.googlebot.com
#  2. forward DNS of that name -> the same IP
# Or compare against the IP ranges the search engine publishes.`
      },
      gotchas: [
        "A User-Agent string proves nothing: scrapers copy it. Verify with reverse and forward DNS, or the engine's published IP ranges, before giving a bot special treatment at the WAF.",
        "Client-side-rendered pages arrive as an empty shell. Google can render them later in a deferred queue, but many other crawlers and link-preview bots do not run JavaScript at all.",
        "Blocking a bot with the WAF (403) or a rate limit (429 or 503) for long makes the search engine crawl you less and can drop pages from the index. Allow verified crawlers.",
        "A soft 404 (a 200 response that says 'not found') or a 5xx on a page tells the crawler the page is gone or unhealthy. Return the correct status code.",
        "Do not serve crawlers different content from users (cloaking). Serve the same content and fix rendering instead."
      ],
      standard: { name: "robots.txt (RFC 9309), sitemaps.org protocol, search-engine crawler docs", note: "RFC 9309 is a standard. How each engine crawls and renders JavaScript is vendor behaviour that changes, so check current docs." }
    },

    "persona-ddos-bot": {
      id: "persona-ddos-bot", tab: "frontend", layer: "fe-personas", kind: "component",
      name: "Attack bot (DDoS flood)", short: "Attack bot", icon: "🤖",
      plainEnglish: "A malicious program, often thousands of machines at once, that sends huge numbers of requests to knock a site offline. It is stopped at the edge before it reaches your servers.",
      whyItExists: "Your origin servers can handle a limited number of requests. A flood is cheapest to handle at the CDN, WAF and rate limiter: they answer with 429 or 403, and cacheable pages are served from the edge cache without touching your app.",
      analogy: "A mob trying to enter a shop through one door: the doorman turns most people away, and a sign in the window answers the common questions so nobody needs to go inside.",
      connects: { from: [], to: ["fe-dns", "fe-waf", "fe-cdn"] },
      config: {
        format: "code", lang: "http", title: "What a flood looks like when the edge handles it",
        value: `# Request #1-#100 from one IP range: served from the edge cache
HTTP/2 200
cache-control: public, s-maxage=60
age: 41
x-cache: Hit from cdn

# Request #101 in the same minute: over the rate limit
HTTP/2 429
retry-after: 60
content-type: text/plain

# Known bad bot or IP reputation match
HTTP/2 403
content-type: text/plain`
      },
      gotchas: [
        "Cache hits protect you only for cacheable URLs. Search, login, checkout and API routes skip the cache, so they need the strictest rate limits.",
        "A cache-busting query string (/?x=1, /?x=2) gives every request a different cache key and bypasses the cache. Ignore unknown query parameters in the cache key.",
        "Rate limiting by IP alone blocks whole offices and mobile carriers sharing one address (429 for innocent users) while a botnet spreads across thousands of IPs. Combine with other signals.",
        "Volumetric network attacks (layers 3 and 4) are absorbed by the CDN and DDoS protection, not by your application code. A 503 from the origin means the attack got through."
      ],
      standard: { name: "HTTP 429 and Retry-After (RFC 6585, RFC 9110), CDN/WAF rate rules", note: "The status codes are standards. Bot scoring, challenges and rate-rule syntax are vendor-specific." }
    },

    "persona-ai-agent": {
      id: "persona-ai-agent", tab: "frontend", layer: "fe-personas", kind: "component",
      name: "Browser AI agent", short: "AI agent", icon: "🧠",
      plainEnglish: "An AI assistant that operates websites for a person: booking, searching, filling forms. It prefers clear signals (llms.txt, the accessibility tree, declared tools) over guessing from raw HTML.",
      whyItExists: "Agents that scrape the DOM break when a class name changes. Pages that are well labelled for assistive technology, and that declare tools an agent can call, give them a stable way to act, and give you control over what they do.",
      analogy: "A new assistant at your desk: given a labelled form and a list of things they are allowed to do, they work reliably; given a messy screen to figure out, they misclick.",
      connects: { from: [], to: ["llms-txt", "fe-waf", "fe-cdn", "accessibility-tree", "webmcp"] },
      config: {
        format: "code", lang: "text", title: "What an agent reads, in the order it tends to try",
        value: `1. GET /llms.txt
   site summary, links to clean Markdown pages (if the site has one)

2. GET /pricing  (HTML)
   <title>, meta description, JSON-LD

3. Accessibility tree of the rendered page
   button "Book flight"
   textbox "Destination" (required)
   combobox "Passengers" value="1"

4. Tools the page declared (WebMCP, where supported)
   searchFlights({ from, to, date })`
      },
      gotchas: [
        "Agents that only fetch HTML do not run JavaScript. A client-rendered page looks empty to them, while an agent driving a real browser sees it.",
        "Unlabelled icon buttons and div-based controls are invisible or ambiguous in the accessibility tree. What helps screen reader users helps agents too.",
        "Aggressive bot rules return 403 or 429 to legitimate agents. Decide which agent identities you allow, and rate-limit rather than block when unsure.",
        "Page text is untrusted input to an agent: hidden instructions in a page (prompt injection) can try to steer it. Never let an agent perform destructive actions without user confirmation."
      ],
      standard: { name: "Accessibility tree (ARIA), llms.txt, WebMCP", note: "ARIA is a W3C standard. llms.txt and WebMCP are proposals: no agent platform is guaranteed to use them." },
    },

    bundler: {
      id: "bundler", tab: "frontend", layer: "fe-build", kind: "component",
      name: "Bundler and compiler", short: "Bundler", icon: "📦",
      plainEnglish: "A build tool that turns your source (TypeScript, JSX, many small files) into a few optimized files browsers can run. Vite, esbuild, webpack and Turbopack are common ones.",
      whyItExists: "Browsers cannot run TypeScript or JSX, and loading hundreds of small modules is slow. A bundler compiles the code, joins and minifies it, gives each output file a content hash for long caching, and produces the assets the CDN serves.",
      analogy: "A print shop that takes your manuscript, proofreads it, trims it down and bundles it into numbered volumes ready for the shelves.",
      connects: { from: [], to: ["import-graph", "tree-shaking", "route-splitting", "compression"] },
      config: {
        format: "code", lang: "ts", title: "vite.config.ts (excerpt)",
        value: `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",          // modern browsers: less transpiling
    sourcemap: true,           // upload to error tracking, do not expose publicly
    rolldownOptions: {
      output: {
        // hashed names allow Cache-Control: immutable
        entryFileNames: "assets/[name]-[hash].js",
        chunkFileNames: "assets/[name]-[hash].js",
      },
    },
  },
});`
      },
      gotchas: [
        "A dev server (unbundled modules) and the production build can behave differently. Test the production build (vite preview) before shipping, since bugs may only appear there.",
        "Importing a package that only works on the server (fs, Node built-ins) fails the build or crashes in the browser with 'Module not found' or 'process is not defined'.",
        "Source maps published to the public web expose your original code. Upload them to your error tracker and keep them off the CDN.",
        "Changing a file name or hash without invalidating the HTML that references it gives 404 for scripts in open tabs after a deploy. Keep old assets live for a while after releasing."
      ],
      standard: { name: "ES modules plus tool families (Vite/Rollup/Rolldown, esbuild, webpack, Turbopack)", note: "ES modules are a standard. The bundlers are tools, and the ecosystem is changing quickly (Vite 8 replaced esbuild and Rollup with Rolldown in 2026)." },
    },

    "import-graph": {
      id: "import-graph", tab: "frontend", layer: "fe-build", kind: "component",
      name: "Static vs. dynamic imports", short: "Imports", icon: "🕸️",
      plainEnglish: "How the bundler sees your imports. A normal import joins the same file as the code that uses it, while import() marks a split point, so that code ships as a separate file loaded only when needed.",
      whyItExists: "The bundler starts at your entry file and follows every import to build a graph of what depends on what. That graph decides what ships in the first download and what is deferred, so imports are your main tool for controlling bundle size.",
      analogy: "A packing list for a trip: things on the main list go in the suitcase, things marked 'only if it rains' go in a separate bag you fetch on demand.",
      connects: { from: ["bundler"], to: ["tree-shaking", "route-splitting", "load-static-import", "load-dynamic-import"] },
      config: {
        format: "code", lang: "ts", title: "Static import vs. dynamic import()",
        value: `// Static: always in the same chunk as this file
import { formatPrice } from "./format";

// Dynamic: a split point. The bundler emits chart-[hash].js
// and the browser fetches it only when this runs.
async function showChart(el: HTMLElement) {
  const { renderChart } = await import("./chart");
  renderChart(el);
}

// Failing network or a deploy that removed the old file:
import("./chart").catch((err) => {
  // "Failed to fetch dynamically imported module"
  location.reload();
});`
      },
      gotchas: [
        "A static import of something heavy anywhere in the entry path puts it in the first download, even if you use it on one rare screen. Import it dynamically there.",
        "'Failed to fetch dynamically imported module' (404) happens when a new deploy removed the old hashed chunk but an open tab still asks for it. Retry, or reload the page.",
        "Circular imports can leave a value undefined when first used. They also stop the bundler from splitting cleanly.",
        "Dynamic imports with a computed path (import(name)) force the bundler to include every possible match, or fail, because it cannot see the target at build time."
      ],
      standard: { name: "ECMAScript modules: import and import()", note: "Both are part of the language standard and supported in all current browsers. Chunking behaviour is up to the bundler." }
    },

    "tree-shaking": {
      id: "tree-shaking", tab: "frontend", layer: "fe-build", kind: "component",
      name: "Tree shaking", short: "Tree shaking", icon: "🌳",
      plainEnglish: "The bundler leaves out code that nothing uses, so unused parts of a library never reach the visitor.",
      whyItExists: "Libraries export far more than any app uses. Because ES module imports and exports can be analysed without running the code, the bundler can safely remove the unused ones, which shrinks the download and the parse and run time on the main thread.",
      analogy: "Shaking a tree so the dead leaves fall off before you carry the branches home.",
      connects: { from: ["bundler", "import-graph"], to: ["route-splitting", "compression"] },
      config: {
        format: "code", lang: "json", title: "package.json: telling the bundler which files are safe to drop",
        value: `{
  "name": "my-ui-lib",
  "version": "1.4.0",
  "type": "module",
  "sideEffects": false,
  "exports": {
    ".": { "import": "./dist/index.js" }
  }
}

// sideEffects: false = no file does work just by being imported,
// so any unused import can be removed.
// Files that do (global CSS, polyfills) must be listed:
//   "sideEffects": ["./src/polyfills.js", "*.css"]`
      },
      gotchas: [
        "Importing from a CommonJS package (require, module.exports) or a barrel file that re-exports everything can defeat tree shaking, and a whole library ends up in the bundle.",
        "A wrong sideEffects: false removes code that must run (a polyfill, a CSS import), and the page then breaks only in the production build.",
        "Top-level code that runs on import (registering something, reading window) counts as a side effect, so the bundler must keep it.",
        "Check the real result with a bundle analyzer. A single import of a large library can add hundreds of kilobytes to the entry chunk without any warning."
      ],
      standard: { name: "ES module static structure, bundler optimization, package.json sideEffects", note: "ES modules make it possible. The sideEffects field is a bundler convention (webpack, Rollup, Vite, esbuild all read it), not a formal standard." }
    },

    "route-splitting": {
      id: "route-splitting", tab: "frontend", layer: "fe-build", kind: "component",
      name: "Route-based splitting", short: "Route split", icon: "🔀",
      plainEnglish: "Each page (route) of the app gets its own JavaScript file. A visitor downloads the code for the page they open, not for the whole site.",
      whyItExists: "One bundle for the whole app makes the first page wait for code it will never use. Routes are natural boundaries: people visit one at a time, so each can be loaded lazily with a dynamic import, or by the framework automatically.",
      analogy: "A department store directory: you get the floor map for the floor you are on, not a printed guide to every floor.",
      connects: { from: ["bundler", "import-graph", "tree-shaking"], to: ["compression", "fe-cdn", "load-dynamic-import", "load-prefetch"] },
      config: {
        format: "code", lang: "tsx", title: "Lazy routes with React Router and React.lazy",
        value: `import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router";

const Home = lazy(() => import("./routes/Home"));
const Settings = lazy(() => import("./routes/Settings"));

const router = createBrowserRouter([
  { path: "/", element: <Suspense fallback={null}><Home /></Suspense> },
  { path: "/settings", element: <Suspense fallback={<Spinner />}><Settings /></Suspense> },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
// Output: index-[hash].js, Home-[hash].js, Settings-[hash].js
// Frameworks such as Next.js, Remix and Astro do this per route for you.`
      },
      gotchas: [
        "Navigating to a lazy route on a slow connection shows a spinner while its chunk downloads. Prefetch likely next routes on hover or when idle.",
        "Code shared between routes goes into shared chunks. Too many tiny chunks means many requests, and too few means large downloads: look at the analyzer, not guesses.",
        "A chunk that fails to load (404 after a deploy, offline) throws an error in the router. Add an error boundary with a reload button.",
        "Splitting by route does not help a heavy component used on every route. That needs component-level dynamic imports or a smaller dependency."
      ],
      standard: { name: "Dynamic import() plus framework routing (React Router, Next.js, Remix, SvelteKit, Astro)", note: "import() is a standard. Automatic per-route splitting is a framework feature." }
    },

    compression: {
      id: "compression", tab: "frontend", layer: "fe-build", kind: "component",
      name: "Compression (Brotli, gzip, zstd)", short: "Compression", icon: "🗜️",
      plainEnglish: "Text files such as JavaScript, CSS and HTML are shrunk before they are sent. You compress them once at build time, and the browser tells the server which formats it can open.",
      whyItExists: "Text compresses very well, often to a fraction of its size, and fewer bytes means faster downloads on slow networks. Compressing at build time allows the slowest, smallest setting (Brotli level 11) without slowing any request.",
      analogy: "Vacuum-packing clothes before a trip: the bag is much smaller, and the airline (the network) charges by size.",
      connects: { from: ["bundler", "tree-shaking", "route-splitting"], to: ["fe-cdn", "persona-human"] },
      config: {
        format: "code", lang: "http", title: "Content negotiation for a precompressed file",
        value: `# Request
GET /assets/app-3f9a1c.js HTTP/2
Host: www.example.com
Accept-Encoding: gzip, deflate, br, zstd

# Response (the CDN picked the Brotli copy built at deploy time)
HTTP/2 200
content-type: text/javascript; charset=utf-8
content-encoding: br
vary: Accept-Encoding
cache-control: public, max-age=31536000, immutable
etag: "3f9a1c-br"

# Build outputs: app-3f9a1c.js, app-3f9a1c.js.br, app-3f9a1c.js.gz`
      },
      gotchas: [
        "Missing Vary: Accept-Encoding lets a cache serve a Brotli body to a client that did not ask for it, which shows up as garbled text or ERR_CONTENT_DECODING_FAILED.",
        "Compressing already compressed files (JPEG, PNG, WebP, video, woff2) wastes CPU and gains almost nothing. Only text-like types benefit.",
        "Setting content-encoding: br on a file that is not actually Brotli gives ERR_CONTENT_DECODING_FAILED in the browser. Check the build output and the server's mapping.",
        "Brotli is supported only over HTTPS in browsers. Plain HTTP requests do not offer it, so test with the real secure site."
      ],
      standard: { name: "HTTP Content-Encoding and Accept-Encoding (RFC 9110, Brotli RFC 7932, zstd RFC 8878, RFC 9659 for HTTP)", note: "gzip and Brotli are universally supported. zstd is supported in Chromium 123+, Firefox 126+ and Safari 26.3+; keep a Brotli or gzip fallback for older browsers." },
    },

    "fe-dns": {
      id: "fe-dns", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "lookup before the request",
      name: "DNS lookup (browser view)", short: "DNS", icon: "📖",
      plainEnglish: "Before the browser can ask for a page, it turns www.example.com into an IP address by asking a DNS resolver. For a CDN-backed site, the answer points to the CDN, not to your server.",
      whyItExists: "Networks route by IP address, not by name. DNS lets you move servers without changing the site name, and lets a CDN return the nearest edge address. The answer is cached for its TTL (time to live), so most visits skip the lookup.",
      analogy: "Looking up a shop's address in a phone book before you drive there. You write the address down, and only look it up again when the note gets old.",
      connects: { from: ["persona-human", "persona-seo-bot", "persona-ddos-bot", "persona-ai-agent"], to: ["fe-waf", "fe-cdn", "route53"] },
      config: {
        format: "code", lang: "text", title: "A DNS answer for a CDN-backed site (dig)",
        value: `$ dig www.example.com

;; ANSWER SECTION:
www.example.com.     300  IN  CNAME  d2example.cdn.example.net.
d2example.cdn.example.net. 60 IN A   203.0.113.10
d2example.cdn.example.net. 60 IN A   203.0.113.11

;; 300 and 60 are TTLs in seconds: how long to cache each answer.
;; Browsers can also use DNS over HTTPS (DoH):
;;   the lookup travels encrypted inside an HTTPS request to the
;;   resolver chosen in browser settings, instead of plain UDP port 53.`
      },
      gotchas: [
        "DNS_PROBE_FINISHED_NXDOMAIN or ERR_NAME_NOT_RESOLVED means the name does not exist or the lookup failed. Often a typo, an expired domain or a record not yet created.",
        "Changing a record is not instant: resolvers and browsers keep the old answer until its TTL expires. Lower the TTL before a planned move.",
        "A CNAME cannot sit at the zone apex (example.com). Use your DNS provider's ALIAS or ANAME record, or CNAME flattening.",
        "DNS over HTTPS in the browser can bypass your company or network resolver, so internal names may stop resolving until policy is set.",
        "Add <link rel=\"dns-prefetch\"> or preconnect for third-party hosts you know you will need, to move their lookup earlier."
      ],
      standard: { name: "DNS (RFC 1034/1035), DNS over HTTPS (RFC 8484)", note: "Stable standards. Whether a browser uses DoH by default depends on browser, region and settings." }
    },

    "fe-waf": {
      id: "fe-waf", tab: "frontend", layer: "fe-edge", kind: "component",
      name: "WAF and rate limiter", short: "WAF", icon: "🛡️",
      plainEnglish: "A filter at the edge that blocks known-bad traffic and slows down floods. It checks each request against bot rules, IP reputation and per-client request limits before the page is served.",
      whyItExists: "Bad requests are cheapest to refuse early, before they use your servers. A WAF applies rules (known attack patterns, bad IPs, bot scores) and rate limits so a few abusers cannot take the site away from everyone else.",
      analogy: "A doorman with a list: he turns away known troublemakers, and caps how many times one person can come back in a minute.",
      connects: { from: ["fe-dns", "persona-human", "persona-seo-bot", "persona-ddos-bot", "persona-ai-agent", "waf"], to: ["edge-middleware", "fe-cdn"] },
      config: {
        format: "code", lang: "text", title: "Rate rule and what the client sees (generic edge syntax)",
        value: `rule: rate-limit-search
  match:   path starts_with "/search"
  key:     client IP
  limit:   30 requests per 60 s
  action:  respond 429, Retry-After: 60

rule: block-bad-bots
  match:   bot_score < 10 AND NOT verified_crawler
  action:  respond 403

# Client sees:
HTTP/2 429
retry-after: 60
content-type: text/plain

Too many requests. Try again in 60 seconds.`
      },
      gotchas: [
        "403 Forbidden means the rule refuses this client outright, and 429 Too Many Requests means slow down and try later. A 429 should carry a Retry-After header so well-behaved clients know when to return.",
        "False positives block real people: shared office or mobile carrier IPs trip IP-based limits, and VPN users may be flagged. Start rules in count or log mode before blocking.",
        "Blocking verified search crawlers or AI agents by accident removes you from search results. Allow-list verified bots, and review bot-rule logs regularly.",
        "A WAF only sees traffic that goes through it. If attackers can reach your origin IP directly, they bypass it, so restrict the origin to accept only CDN traffic."
      ],
      standard: { name: "HTTP 403 and 429 with Retry-After (RFC 9110, RFC 6585); WAF products", note: "Status codes are standards. Rule languages and bot scoring are vendor-specific, and OWASP publishes the Core Rule Set many WAFs build on." }
    },

    "fe-cdn": {
      id: "fe-cdn", tab: "frontend", layer: "fe-edge", kind: "component",
      name: "CDN and edge cache", short: "CDN", icon: "🌍",
      plainEnglish: "A network of servers around the world that keeps copies of your files and serves them from the one nearest the visitor. Your origin server is only asked when the CDN does not have a fresh copy.",
      whyItExists: "Distance adds delay, and every request that reaches your origin costs capacity. A CDN serves hashed JavaScript, CSS, images and even whole pages from cache, and the Cache-Control header tells it and the browser how long a copy stays fresh.",
      analogy: "Neighbourhood branches of a library holding popular books: you borrow from the nearest one, and the central library is only visited for rare titles.",
      connects: { from: ["edge-middleware", "compression", "route-splitting", "cloudfront"], to: ["security-headers", "render-ssr", "render-ssg-isr", "s3"] },
      config: {
        format: "code", lang: "http", title: "Cache-Control for a hashed asset vs. an HTML page",
        value: `# /assets/app-3f9a1c.js  (name changes whenever content changes)
cache-control: public, max-age=31536000, immutable

# /pricing  (HTML: CDN keeps it 60 s, may serve stale while refreshing)
cache-control: public, max-age=0, s-maxage=60, stale-while-revalidate=300
etag: "a81f"
vary: Accept-Encoding

# Revalidation: browser asks "has this changed?"
GET /pricing
If-None-Match: "a81f"
# -> 304 Not Modified (no body, a few hundred bytes)

# Personalized or private data: never in a shared cache
cache-control: private, no-store`
      },
      gotchas: [
        "Caching an HTML page that includes a user's name or cart in a shared cache can show one person's data to another. Cache only content that is the same for everyone, or vary the cache key deliberately.",
        "The cache key decides what counts as the same request. Too many query parameters or cookies in it gives a low hit rate, and too few serves the wrong variant.",
        "Without cache busting (hashed file names), users see old JavaScript for hours after a deploy, or a purge is needed. Hash assets and keep HTML short-lived.",
        "502 or 504 from the CDN means it could not reach or wait for the origin. stale-if-error lets it serve an old copy instead of an error page.",
        "s-maxage applies to shared caches such as CDNs only, while max-age applies to the browser as well, so they can be set separately."
      ],
      standard: { name: "HTTP caching (RFC 9111), stale-while-revalidate and stale-if-error (RFC 5861), immutable (RFC 8246)", note: "Stable specifications. CDN features such as cache keys, purge APIs and tiered caching are vendor-specific." }
    },

    "edge-middleware": {
      id: "edge-middleware", tab: "frontend", layer: "fe-edge", kind: "component",
      name: "Edge middleware", short: "Middleware", icon: "🧩",
      plainEnglish: "Small pieces of code that run at the CDN edge, before the page is served. They can redirect, rewrite a URL, check a login cookie or pick an A/B test bucket in a few milliseconds.",
      whyItExists: "Some decisions need to happen per request but should not wait for a trip to your origin. Running them at the edge keeps them fast and lets cached pages stay shared while still handling redirects, access checks and experiments.",
      analogy: "A receptionist at the building entrance who checks your badge and points you to the right floor before you reach any office.",
      connects: { from: ["fe-waf", "cloudfront"], to: ["fe-cdn", "security-headers", "ab-flags", "auth-cookies", "render-ssr"] },
      config: {
        format: "code", lang: "ts", title: "Next.js proxy.ts (formerly middleware.ts): login check and A/B bucket",
        value: `import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const session = req.cookies.get("session");
  if (!session && req.nextUrl.pathname.startsWith("/account")) {
    return NextResponse.redirect(new URL("/login", req.url)); // 307
  }

  const res = NextResponse.next();
  if (!req.cookies.get("ab_checkout")) {
    const bucket = Math.random() < 0.5 ? "a" : "b";
    res.cookies.set("ab_checkout", bucket, { maxAge: 60 * 60 * 24 * 30 });
  }
  return res;
}

export const config = { matcher: ["/account/:path*", "/checkout"] };`
      },
      gotchas: [
        "Edge runtimes have limits: little CPU time, small code size and often no full Node.js APIs. A slow or throwing middleware adds latency or a 500 to every matched request.",
        "A matcher that is too broad runs the code on every asset request. Match only the paths that need it.",
        "Redirect loops (ERR_TOO_MANY_REDIRECTS) happen when the middleware redirects to a URL that it also matches, such as /login requiring a session.",
        "Check a session cookie only for cheap decisions. Real authorization still belongs on the server that returns the data."
      ],
      standard: { name: "Platform feature (Next.js Proxy, formerly Middleware; CloudFront Functions and Lambda@Edge; Cloudflare Workers; Netlify Edge Functions)", note: "Not a web standard: each CDN or framework defines its own API. Many use Web-standard Request and Response objects." },
    },

    "ab-flags": {
      id: "ab-flags", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "decided inside edge middleware",
      name: "A/B tests and feature flags", short: "A/B + flags", icon: "🚩",
      plainEnglish: "Switches that show different versions of a page to different visitors, or turn a new feature on for some people first. A cookie remembers which group you are in.",
      whyItExists: "You want to test changes on a small share of users, and ship unfinished features safely and switch them off without a deploy. Deciding at the edge, before the page is sent, avoids showing the wrong version and then swapping it (flicker).",
      analogy: "A restaurant trying two menus on different tables on the same night, and noting which one sells better. Each table keeps its menu for the whole meal.",
      connects: { from: ["edge-middleware"], to: ["fe-cdn", "render-ssr", "analytics"] },
      config: {
        format: "code", lang: "ts", title: "Evaluating a flag with OpenFeature, with the bucket in a cookie",
        value: `import { OpenFeature } from "@openfeature/server-sdk";

const client = OpenFeature.getClient();

export async function pickCheckout(userKey: string) {
  // the flag provider (your vendor or in-house service) decides
  const variant = await client.getStringValue(
    "checkout-redesign",      // flag key
    "control",                // default if the provider is down
    { targetingKey: userKey } // stable key = same user, same variant
  );
  return variant;             // "control" | "treatment"
}
// Set-Cookie: ab_checkout=treatment; Max-Age=2592000; Path=/; Secure`
      },
      gotchas: [
        "Flicker: if the page renders the default and JavaScript swaps in the variant later, users see a flash and layout shift (CLS). Decide before sending the HTML.",
        "A/B variants cached under the same URL show one person's variant to everyone. Include the bucket in the cache key, or vary on it, and keep the number of variants small.",
        "Without a stable key (cookie or user id), a visitor can be re-bucketed on each request, and test results are meaningless.",
        "Leaving old flags in the code makes it hard to read and test. Remove a flag once the rollout is complete.",
        "Bucketing cookies that identify people may need consent under privacy law in some regions."
      ],
      standard: { name: "OpenFeature (CNCF) plus vendor flag services and experimentation tools", note: "OpenFeature is an open vendor-neutral specification with SDKs for many languages. The A/B testing method itself is statistics, not a web standard." },
    },

    "auth-cookies": {
      id: "auth-cookies", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "set at sign-in, sent each request",
      name: "Session cookies", short: "Session", icon: "🍪",
      plainEnglish: "After sign-in, the server gives the browser a cookie that identifies the session, and the browser sends it back with every request. Cookie flags decide who can read or send it.",
      whyItExists: "HTTP has no memory, so each request needs to prove who it is from. A cookie set with the right flags is sent automatically and can be hidden from JavaScript, which keeps it out of reach of injected scripts, unlike a token kept in localStorage.",
      analogy: "A wristband at a festival: you get it at the gate, staff check it at every entrance without asking again, and a good one cannot be slipped off and copied.",
      connects: { from: ["persona-human", "cognito"], to: ["edge-middleware", "security-headers", "storage-cookies", "fe-bff"] },
      config: {
        format: "code", lang: "http", title: "Set-Cookie for a session",
        value: `HTTP/2 200
set-cookie: __Host-session=EXAMPLE-SESSION-ID; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=604800

# HttpOnly       JavaScript cannot read it (blunts XSS token theft)
# Secure         only sent over HTTPS
# SameSite=Lax   not sent on cross-site POSTs or subresource requests
#                (Strict: never cross-site; None: always, requires Secure)
# __Host- prefix browser enforces Secure, Path=/ and no Domain attribute,
#                so a sibling subdomain cannot overwrite it`
      },
      gotchas: [
        "Tokens in localStorage can be read by any script that runs on your page, so one XSS bug leaks every session. An HttpOnly cookie cannot be read that way.",
        "SameSite=None without Secure is rejected by the browser, and the console says the cookie was blocked. Third-party contexts also face browser tracking protections.",
        "Cookies are sent automatically, so cross-site requests can ride on them (CSRF). SameSite=Lax helps, but state-changing endpoints should also check an anti-CSRF token or Origin header.",
        "Cookies over about 4 KB per cookie are dropped, and all cookies go with every request. Store an id, not session data.",
        "Rotate the session id on sign-in, and invalidate it on the server at sign-out. Deleting the cookie in the browser does not end a stolen session."
      ],
      standard: { name: "HTTP cookies (RFC 6265bis), SameSite, cookie prefixes", note: "Cookies are long standing. Only Chromium browsers treat a cookie with no SameSite attribute as Lax; Firefox and Safari do not, so always set SameSite explicitly. Cookie prefixes work in all current browsers. RFC 6265bis is approved but not yet published as an RFC." },
    },

    "security-headers": {
      id: "security-headers", tab: "frontend", layer: "fe-edge", kind: "component",
      name: "Security headers and CORS", short: "Sec headers", icon: "🔒",
      plainEnglish: "Instructions your server sends with each page that tell the browser what is allowed: which scripts may run, to use only HTTPS, whether the page may be framed, and which other sites may call your API.",
      whyItExists: "Browsers trust a page by default. If an attacker injects a script, tricks someone into clicking inside a hidden frame, or sends requests from another site, these headers limit the damage and make whole classes of attack fail.",
      analogy: "House rules posted at the door: who may come in, which rooms are off limits, and that the front door must always be locked.",
      connects: { from: ["fe-cdn", "edge-middleware"], to: ["render-ssr", "html-doc", "fe-bff"] },
      config: {
        format: "code", lang: "http", title: "Response headers for a page, plus a CORS preflight",
        value: `HTTP/2 200
content-security-policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m' 'strict-dynamic'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
strict-transport-security: max-age=31536000; includeSubDomains
x-content-type-options: nosniff
referrer-policy: strict-origin-when-cross-origin
permissions-policy: camera=(), microphone=()

# CORS: browser asks first (preflight) before a cross-origin API call
OPTIONS /v1/orders
Origin: https://app.example.com
Access-Control-Request-Method: POST

HTTP/2 204
access-control-allow-origin: https://app.example.com
access-control-allow-methods: GET, POST
access-control-allow-headers: content-type
access-control-max-age: 600`
      },
      gotchas: [
        "A strict CSP blocks inline scripts and unlisted hosts. The console shows 'Refused to execute inline script because it violates the following Content Security Policy directive', so use nonces or hashes instead of 'unsafe-inline'.",
        "CORS errors ('No Access-Control-Allow-Origin header is present') are enforced by the browser, not the server. They are fixed by the API sending the right headers, and curl will not show them.",
        "Access-Control-Allow-Origin: * cannot be combined with credentials (cookies). Return the exact origin and add Vary: Origin.",
        "HSTS with a long max-age and preload is very hard to undo. Start with a short max-age and test every subdomain over HTTPS first.",
        "CORS controls which sites can read responses. It is not authentication, and does not stop requests being sent."
      ],
      standard: { name: "CSP Level 3, HSTS (RFC 6797), Fetch CORS protocol, frame-ancestors, Permissions-Policy", note: "Widely implemented. CSP Level 3 features such as strict-dynamic are well supported in current browsers; some newer headers vary by browser." }
    },

    "robots-txt": {
      id: "robots-txt", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "fetched by crawlers first",
      name: "robots.txt", short: "robots.txt", icon: "🤖",
      plainEnglish: "A plain text file at the root of your site that tells well-behaved crawlers which paths they may fetch. It is a polite request, not a lock.",
      whyItExists: "Crawlers fetch it before anything else, so it is the place to keep them out of search pages and infinite URL spaces, to save crawl budget, and to point them to your sitemap. It also lets you set separate rules for AI crawlers.",
      analogy: "A sign on a garden gate saying 'please keep off the grass'. Polite visitors obey, but it does not stop anyone determined.",
      connects: { from: ["persona-seo-bot", "persona-ai-agent"], to: ["sitemap-xml", "fe-cdn"] },
      config: {
        format: "code", lang: "text", title: "https://www.example.com/robots.txt",
        value: `User-agent: *
Disallow: /search
Disallow: /cart
Allow: /

# AI crawlers and AI-use controls each have their own user-agent token
User-agent: GPTBot
Disallow: /

User-agent: Google-Extended
Disallow: /

Sitemap: https://www.example.com/sitemap.xml`
      },
      gotchas: [
        "robots.txt controls crawling, not indexing. A blocked URL can still appear in results if other sites link to it, and crawlers cannot see a noindex tag on a page they are not allowed to fetch. Use a noindex meta tag or X-Robots-Tag header and allow crawling.",
        "It is not security. The file is public and lists the paths you want hidden, and bad bots ignore it. Protect private pages with authentication.",
        "Disallow: / on the production site (copied from staging) removes the site from search over time. Check it after every deploy.",
        "A 5xx response for robots.txt makes major crawlers pause crawling the whole site, while a 404 is treated as no restrictions.",
        "AI training and AI search crawlers use different user-agent tokens, and compliance is voluntary. Check each vendor's documentation for current names."
      ],
      standard: { name: "Robots Exclusion Protocol (RFC 9309)", note: "IETF standard since 2022. Extra lines such as Sitemap are widely honoured, while crawl-delay is ignored by Google." },
    },

    "sitemap-xml": {
      id: "sitemap-xml", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "list of pages for crawlers",
      name: "sitemap.xml", short: "sitemap", icon: "🗺️",
      plainEnglish: "An XML file listing the pages you want search engines to know about, with the date each last changed. It helps crawlers find pages that links alone would miss.",
      whyItExists: "Crawlers follow links, so new, deep or poorly linked pages can be found late. A sitemap tells them what exists and what changed, which matters most on big sites and sites that publish often.",
      analogy: "A table of contents handed to a visitor at the front desk, so they do not have to open every door to find the rooms.",
      connects: { from: ["persona-seo-bot", "robots-txt"], to: ["fe-cdn", "html-metadata"] },
      config: {
        format: "code", lang: "text", title: "https://www.example.com/sitemap.xml",
        value: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://www.example.com/pricing</loc>
    <lastmod>2026-11-20</lastmod>
  </url>
  <url>
    <loc>https://www.example.com/blog/edge-caching</loc>
    <lastmod>2026-12-01</lastmod>
  </url>
</urlset>

<!-- Limit: 50,000 URLs or 50 MB uncompressed per file.
     Beyond that, list several sitemaps in a sitemap index file. -->`
      },
      gotchas: [
        "A sitemap is a hint, not an order: listing a URL does not guarantee it is crawled or indexed. Only list canonical, indexable URLs that return 200.",
        "Listing URLs that redirect, return 404 or are blocked by robots.txt or noindex wastes crawl budget and gives conflicting signals.",
        "A lastmod that changes on every build teaches the crawler to ignore it. Update it only when the content really changes.",
        "More than 50,000 URLs or 50 MB (uncompressed) in one file is rejected. Split into several files and list them in a sitemap index.",
        "Google ignores the priority and changefreq fields, so skip them."
      ],
      standard: { name: "Sitemaps protocol (sitemaps.org)", note: "A de facto standard supported by all major search engines. It is not an IETF or W3C specification." }
    },

    "llms-txt": {
      id: "llms-txt", tab: "frontend", layer: "fe-edge", kind: "component", inPath: false, pathNote: "read by AI agents first",
      name: "llms.txt", short: "llms.txt", icon: "📄",
      plainEnglish: "A proposed Markdown file at /llms.txt that gives AI tools a short summary of your site and links to clean versions of your key pages. It is a proposal from 2024, not a standard.",
      whyItExists: "Language models have limited context, and full HTML pages are noisy. A short curated index with Markdown links lets an agent find the right documentation quickly, without crawling navigation, scripts and ads.",
      analogy: "A one-page cover note for a thick report: short, with pointers to the chapters that matter.",
      connects: { from: ["persona-ai-agent"], to: ["fe-cdn", "agent-readiness"] },
      config: {
        format: "code", lang: "text", title: "https://www.example.com/llms.txt",
        value: `# Example Co

> Example Co sells booking software for small hotels.
> This file lists the pages most useful to a language model.

## Docs

- [Getting started](https://www.example.com/docs/start.md): create an account and a first listing
- [API reference](https://www.example.com/docs/api.md): REST endpoints and errors

## Policies

- [Pricing](https://www.example.com/pricing.md): plans and limits

## Optional

- [Changelog](https://www.example.com/changelog.md)`
      },
      gotchas: [
        "Adoption is uneven: it is a community proposal, and major AI search providers have not all said they read it. Do not expect ranking or traffic changes from adding it.",
        "The links should point to pages that really exist as clean Markdown. A 404 on a listed link, or a stale file, misleads agents.",
        "It does not control access or training use. Use robots.txt and your WAF for that, since llms.txt only offers a summary.",
        "Everything in it is public. Do not list private or unreleased pages."
      ],
      standard: { name: "llms.txt proposal (llmstxt.org, 2024)", note: "A proposal, not a standard: no IETF or W3C specification, and support by AI products varies." },
      review: ["Which AI products fetch llms.txt today. Treat adoption claims with caution."]
    },

    "html-metadata": {
      id: "html-metadata", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "HTML head metadata", short: "Head / meta", icon: "🏷️",
      plainEnglish: "The <head> of a page holds information about it rather than content: the title, a description, the character set, the preferred URL, and hints that start downloads early.",
      whyItExists: "Search engines, browsers and sharing tools read the head before the body. The title and description appear in search results, the canonical URL merges duplicates, the viewport tag makes the page work on phones, and preload and preconnect hints start important downloads sooner.",
      analogy: "The label on a package: the recipient and contents are written on the outside, so handlers know what to do before it is opened.",
      connects: { from: ["render-csr", "render-ssr", "render-ssg-isr", "render-streaming-ssr", "render-islands"], to: ["opengraph", "json-ld", "html-doc", "load-prefetch"] },
      config: {
        format: "code", lang: "html", title: "A minimal, correct <head>",
        value: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pricing | Example Co</title>
  <meta name="description" content="Plans from $9 a month. Cancel any time.">
  <link rel="canonical" href="https://www.example.com/pricing">
  <meta name="robots" content="index, follow">

  <link rel="preconnect" href="https://fonts.example.com" crossorigin>
  <link rel="preload" href="/assets/hero-3f9a.avif" as="image" fetchpriority="high">
  <link rel="stylesheet" href="/assets/app-91ac.css">
</head>`
      },
      gotchas: [
        "Missing viewport meta makes phones render the page at desktop width, shrunk. The charset must appear early (within the first 1024 bytes), or text can show as garbled characters.",
        "A client-rendered app that sets the title only after JavaScript runs gives crawlers and preview bots the same generic title for every URL. Render head tags on the server.",
        "A wrong canonical (pointing every page to the home page) tells search engines to drop the rest. A noindex robots meta left over from staging removes the page from results.",
        "Preloading too many files makes them compete with each other and can slow LCP. Preload only what is needed for the first paint, and make sure the as value matches or the file is fetched twice.",
        "Titles and descriptions are truncated in results (roughly 60 and 160 characters, varying by device), so put the key words first."
      ],
      standard: { name: "HTML Standard: <head> elements, Resource Hints (preload, preconnect)", note: "Stable standards. Search engines treat title, description and canonical as hints and may rewrite them." }
    },

    opengraph: {
      id: "opengraph", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "OpenGraph and social cards", short: "OpenGraph", icon: "🖼️",
      plainEnglish: "Extra tags in the head that decide the title, image and description shown when your link is pasted into a chat or social post. Link preview bots read them without running JavaScript.",
      whyItExists: "A bare link looks like spam. Facebook introduced the Open Graph protocol so any page can describe itself as a rich card, and X (Twitter) and chat apps read the same or similar tags. Preview bots fetch only the HTML, so the tags must be in it.",
      analogy: "The cover of a book in a shop window: it is what makes a passer-by stop, and it has to be printed before the book goes on display.",
      connects: { from: ["html-metadata", "persona-seo-bot"], to: ["json-ld", "html-doc"] },
      config: {
        format: "code", lang: "html", title: "OpenGraph and X card tags in the head",
        value: `<meta property="og:type" content="article">
<meta property="og:site_name" content="Example Co">
<meta property="og:title" content="How edge caching works">
<meta property="og:description" content="A five-minute guide to CDN cache headers.">
<meta property="og:url" content="https://www.example.com/blog/edge-caching">
<meta property="og:image" content="https://www.example.com/og/edge-caching.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Diagram of a CDN serving cached pages">

<meta name="twitter:card" content="summary_large_image">
<!-- X falls back to the og: tags for title, description and image -->`
      },
      gotchas: [
        "Preview bots do not run JavaScript. Tags added by client-side code are never seen, so the card stays blank or shows the wrong page.",
        "og:image must be an absolute https URL that the bot can fetch (not behind login or a WAF rule that returns 403). Around 1200 by 630 pixels works well, and file size limits apply.",
        "Platforms cache previews. After fixing tags you may need to re-scrape through the platform's debugger tool before the new card appears.",
        "A relative og:url or image path, or a wrong og:type, makes some platforms ignore the tag."
      ],
      standard: { name: "Open Graph protocol (ogp.me) and X (Twitter) cards", note: "Open Graph is a de facto standard, not formally standardized by W3C or IETF. Each platform decides what it supports." },
    },

    "json-ld": {
      id: "json-ld", tab: "frontend", layer: "fe-rendering", kind: "component",
      name: "JSON-LD structured data", short: "JSON-LD", icon: "🧾",
      plainEnglish: "A block of JSON inside a script tag that describes the page in schema.org vocabulary (a product, an article, an event). Search engines can use it for rich results such as star ratings and prices.",
      whyItExists: "Reading meaning from free-form text is guesswork. Structured data states the facts explicitly (this is a product, it costs this, it has this rating), so engines can show enhanced results and other tools can read the page reliably.",
      analogy: "A nutrition label on food packaging: the facts are in a standard format, so a machine at the checkout does not have to read the marketing text.",
      connects: { from: ["html-metadata", "persona-seo-bot"], to: ["html-doc"] },
      config: {
        format: "code", lang: "html", title: "Product structured data in a script tag",
        value: `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Trail Running Shoe",
  "image": "https://www.example.com/img/shoe.jpg",
  "description": "Lightweight shoe for rough ground.",
  "offers": {
    "@type": "Offer",
    "price": "89.00",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  }
}
</script>
<!-- Check it with Google's Rich Results Test and the Schema Markup Validator -->`
      },
      gotchas: [
        "Markup must match what visitors see on the page. Marking up content that is not visible, or a fake rating, can lead to a manual action and loss of rich results.",
        "Invalid JSON (a trailing comma, unescaped quote) means the whole block is ignored with no visible error. Validate it in the Rich Results Test.",
        "Valid markup does not guarantee rich results: engines decide whether to show them, and support for some types has been reduced over time.",
        "Injected by JavaScript, it may be read late or not at all by crawlers that do not run scripts. Render it in the server HTML."
      ],
      standard: { name: "JSON-LD 1.1 (W3C Recommendation) with the schema.org vocabulary", note: "JSON-LD is a W3C standard. Which schema.org types produce rich results is decided by each search engine and changes over time." }
    },

    webmcp: {
      id: "webmcp", tab: "frontend", layer: "fe-runtime", kind: "component",
      name: "WebMCP (page tools for AI agents)", short: "WebMCP", icon: "🔌",
      plainEnglish: "A proposal that lets a web page tell an in-browser AI agent what it can do, such as searchFlights(), as named tools with inputs. The agent calls the tool instead of guessing which buttons to click.",
      whyItExists: "Agents that scrape the page break when the layout changes and can misclick. If the page declares its own actions with a description and an input schema, the site decides what an agent may do, and the code behind the tool is the same code the buttons use.",
      analogy: "A vending machine with labelled buttons instead of a shop counter: the machine says exactly what it offers, and the customer (agent) presses a button instead of improvising.",
      connects: { from: ["accessibility-tree", "persona-ai-agent", "event-loop"], to: ["state-management", "fe-bff", "fe-graphql"] },
      config: {
        format: "code", lang: "js", title: "Registering a tool (imperative API, Chrome early preview; shape still changing)",
        value: `// Feature-detect: other browsers have no model context at all.
const modelContext = document.modelContext; // navigator.modelContext was removed in Chrome 152

if (modelContext) {
  const controller = new AbortController();   // abort() unregisters the tool

  await modelContext.registerTool({
    name: "searchFlights",
    description: "Search flights by origin, destination and date.",
    inputSchema: {
      type: "object",
      properties: {
        from: { type: "string" }, to: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" }
      },
      required: ["from", "to", "date"]
    },
    annotations: { readOnlyHint: true },
    async execute({ from, to, date }, { signal }) {
      return await api.searchFlights({ from, to, date }, { signal }); // same code the UI uses; plain values are fine
    }
  }, { signal: controller.signal });
}`
      },
      gotchas: [
        "It is an early proposal and the API has changed repeatedly (methods removed, navigator.modelContext moved to document.modelContext). Treat code written today as likely to need updates, and feature-detect.",
        "Where it is not supported there is no modelContext object, so calling it throws TypeError. Always check first, and keep the normal UI working without it.",
        "A tool runs with the visitor's session, so a tool that changes data (buy, delete) needs the same authorization checks as a button, and a confirmation step. Mark read-only tools with annotations.",
        "Tool descriptions and returned text are read by a model. Content from other users or third parties in a result can contain instructions (prompt injection), so treat it as untrusted.",
        "Tools exist only while the page is open and the registering code has run. A client-rendered page that has not hydrated has not registered anything yet."
      ],
      standard: { name: "WebMCP (W3C Web Machine Learning Community Group draft; Google and Microsoft)", note: "A proposal in a W3C community group, not a W3C standard. Chrome only: origin trial since Chrome 149 (developer trial from 146); other browsers have not committed." },
    }
  });
})(window.CATALOG);
