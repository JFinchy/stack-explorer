/* fe-runtime-bridge-rail.js: Frontend runtime/state, storage options, API bridge and cross-cutting rail nodes (Phase 5 content agent) */
(function (C) {
  "use strict";
  C.addNodes({
    "state-management": {
      id: "state-management", tab: "frontend", layer: "fe-runtime", kind: "component",
      name: "State management", short: "State", icon: "🗃️",
      plainEnglish: "How the running app remembers things: what is typed in a form, which tab is open, who is signed in, and the data fetched from the server. Different kinds of state need different tools.",
      whyItExists: "Without a plan, every component keeps its own copy of the data and the screen drifts out of sync. The key idea is that data from the server is a cache of someone else's data, not app state: it can go stale, needs refetching and sharing, and is best handled by a tool built for that.",
      analogy: "A kitchen with three places to keep things: a chopping board for what you are working on right now (local state), a shared pass where every cook can see the orders (global state), and a fridge of ingredients delivered by suppliers that you must check for freshness (server cache).",
      connects: { from: ["hydration", "fe-realtime", "fe-bff", "fe-graphql", "storage-local", "storage-indexeddb"], to: ["fe-bff", "fe-graphql", "virtualized-lists", "design-system", "storage-cookies", "storage-session", "storage-cache-api", "rum-observability"] },
      config: {
        format: "code", lang: "tsx", title: "Three kinds of state in one component (React + TanStack Query)",
        value: "import { useState } from \"react\";\nimport { useQuery, useMutation, useQueryClient } from \"@tanstack/react-query\";\n\nfunction Cart() {\n  // 1. Local state: only this component cares\n  const [open, setOpen] = useState(false);\n\n  // 2. Server cache: fetched, cached, refetched when stale\n  const qc = useQueryClient();\n  const { data, isPending, error } = useQuery({\n    queryKey: [\"cart\"],\n    queryFn: () => fetch(\"/api/cart\").then((r) => r.json()),\n    staleTime: 30_000,\n  });\n\n  const add = useMutation({\n    mutationFn: (id: string) => fetch(`/api/cart/${id}`, { method: \"POST\" }),\n    onSuccess: () => qc.invalidateQueries({ queryKey: [\"cart\"] }),\n  });\n\n  // 3. Global client state (theme, sidebar) would live in a store such as Zustand\n  if (isPending) return <p>Loading...</p>;\n  if (error) return <p>Could not load the cart.</p>;\n  return <button onClick={() => setOpen(!open)}>{data.items.length} items</button>;\n}"
      },
      gotchas: [
        "Copying server data into a global store (Redux, Zustand) means you now own caching, refetching and invalidation by hand. Use a server-cache library (TanStack Query, SWR, RSC) for fetched data and keep the store for genuinely client-only state.",
        "Stale data: a cached list that is never invalidated after a mutation shows old values until a refresh. Invalidate or update the query after every write.",
        "Putting everything in one global store re-renders large parts of the tree on each change, which shows up as poor INP. Keep state as local as possible and select narrow slices.",
        "State that must survive a reload (cart, draft) needs storage or the server; in-memory state is gone on refresh. Reading storage during server rendering fails with 'window is not defined' or causes hydration mismatches."
      ],
      standard: { name: "Pattern and library family (React state/context, Redux, Zustand, signals, TanStack Query, SWR, RSC)", note: "Not a web standard. Signals are being explored for JavaScript itself (a TC39 proposal, not yet part of the language)." },
      review: ["TC39 Signals proposal still pre-standard in late 2026"]
    },

    "storage-cookies": {
      id: "storage-cookies", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "where state is saved",
      name: "Cookies", short: "Cookies", icon: "🍪",
      plainEnglish: "Tiny pieces of text the server asks the browser to keep and send back with every request to that site. They are the standard way to remember who is signed in.",
      whyItExists: "HTTP forgets each request, so the server needs a way to recognise a returning browser. A cookie rides along automatically with every request, which makes it ideal for session ids, and the HttpOnly flag hides it from JavaScript so scripts cannot steal it.",
      analogy: "A wristband at a festival: staff glance at it at every gate, you never have to show your ticket again, and you cannot take it off and hand it to a script.",
      connects: { from: ["state-management", "auth-cookies"], to: ["edge-middleware", "security-headers"] },
      config: {
        format: "code", lang: "http", title: "Setting and sending a session cookie",
        value: "# Response: the server sets the cookie\nHTTP/2 200\nSet-Cookie: __Host-session=opaque-random-id; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400\n\n# A cookie for an embedded widget needs SameSite=None, Secure and, ideally, Partitioned (CHIPS)\nSet-Cookie: widget_prefs=dark; Path=/; Secure; SameSite=None; Partitioned\n\n# Every later request to the same site carries it automatically\nGET /account HTTP/2\nHost: www.example.com\nCookie: __Host-session=opaque-random-id\n\n# JavaScript can read and write only cookies that are not HttpOnly\n#   document.cookie = \"theme=dark; Path=/; Max-Age=31536000; SameSite=Lax\""
      },
      gotchas: [
        "Cookies are sent with every request to their domain, including images and scripts. A big cookie slows every request, and some servers answer 431 Request Header Fields Too Large or 400 when headers grow too large. Keep them small.",
        "A cookie that is not HttpOnly can be read by any script on the page, so an XSS bug exposes it. Session cookies should be HttpOnly, Secure and SameSite.",
        "Browsers reject a cookie with SameSite=None unless it is also Secure (console warning: 'Cookie rejected because it has SameSite=None but not Secure'). Third-party contexts such as embeds may still be blocked.",
        "Safari blocks third-party cookies by default and Firefox partitions them per site. Chrome has kept them available (Google dropped its plan to phase them out in 2025), but do not build on them; use first-party cookies, CHIPS partitioned cookies, or explicit APIs.",
        "SameSite=Lax means a cookie is not sent on cross-site POSTs or fetches, so a login that works on your domain can seem broken when called from another site. CSRF protection still needs tokens or checks beyond SameSite."
      ],
      standard: { name: "Cookies (RFC 6265bis, HTTP State Management) and CHIPS", note: "Mature and universal. Third-party cookie behaviour differs by browser and has changed repeatedly; CHIPS (Partitioned) is supported in Chromium and Firefox 141+; Safari support is recent and inconsistent, so test it." },
      option: {
        summary: "Small named strings set by the server (or by script) that the browser automatically sends back with every request to that site.",
        pros: ["Sent automatically, so the server sees the session with no extra code", "HttpOnly hides them from JavaScript, defending against token theft", "Work in server rendering, middleware and the edge", "Expiry, scope and security flags are built in"],
        cons: ["About 4 KB each, and added to every request", "Easy to misconfigure (SameSite, Secure, Domain)", "Third-party use is restricted or blocked in most browsers", "Open to CSRF if used without extra protection"],
        bestFor: "Session ids and auth tokens that the server needs on every request."
      },
      extras: { storage: { capacity: "about 4 KB per cookie", persistence: "until expiry, or when the browser session ends", network: "added to every request to its domain", access: "server and JavaScript; HttpOnly ones are invisible to JavaScript", blocks: "yes, briefly: document.cookie reads and writes run on the main thread", sentToServer: "yes: with every request to its domain" } },
    },

    "storage-local": {
      id: "storage-local", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "where state is saved",
      name: "localStorage", short: "localStorage", icon: "📦",
      plainEnglish: "A simple key and value store in the browser that keeps text until you delete it, even after the browser closes. It is easy to use, but every read and write briefly pauses the page, and any script on the page can read it.",
      whyItExists: "Apps often need to remember small preferences (theme, last tab, a draft) without a server round trip. localStorage gives every site a few megabytes of persistent string storage with a two-line API.",
      analogy: "A sticky note on your own fridge: quick to write, stays for months, but anyone who walks into your kitchen can read it, so no passwords.",
      connects: { from: ["state-management"], to: ["state-management"] },
      config: {
        format: "code", lang: "ts", title: "Saving a preference safely (strings only, can throw)",
        value: "const KEY = \"prefs:v1\";\n\nexport function savePrefs(prefs: { theme: string; compact: boolean }) {\n  try {\n    localStorage.setItem(KEY, JSON.stringify(prefs)); // values are always strings\n  } catch (err) {\n    // QuotaExceededError, or storage blocked by the browser or private mode\n    console.warn(\"Could not save preferences\", err);\n  }\n}\n\nexport function loadPrefs() {\n  try {\n    const raw = localStorage.getItem(KEY);\n    return raw ? JSON.parse(raw) : null;\n  } catch {\n    return null; // corrupt JSON or storage unavailable\n  }\n}\n\n// Other tabs get notified when this one writes:\naddEventListener(\"storage\", (e) => { if (e.key === KEY) refreshFromStorage(); });"
      },
      gotchas: [
        "Never store tokens or secrets here: any script on the page (including an XSS payload or a compromised third-party tag) can read it. Use HttpOnly cookies for sessions.",
        "It is synchronous, so large reads and writes block the main thread and hurt INP. Keep values small.",
        "setItem can throw QuotaExceededError (about 5 MB per origin) or SecurityError when storage is blocked. Always wrap it in try/catch.",
        "Values are strings only: storing an object without JSON.stringify saves '[object Object]'.",
        "It does not exist during server rendering ('localStorage is not defined'). Read it in an effect after hydration to avoid mismatches. Safari can clear script-writable storage for sites the user has not interacted with for 7 days."
      ],
      standard: { name: "Web Storage (WHATWG HTML)", note: "Baseline: supported everywhere for over a decade. Origin-scoped, no expiry." },
      option: {
        summary: "A synchronous string key and value store, scoped to the origin, that persists until cleared.",
        pros: ["Trivial API, supported everywhere", "Persists across restarts", "Tabs can react to changes through the storage event", "Never sent over the network"],
        cons: ["Synchronous, blocks the main thread", "Strings only, about 5 MB per origin", "Readable by any script, so unsafe for tokens", "Unavailable on the server and in workers"],
        bestFor: "Small non-sensitive preferences such as theme or last-used filters."
      },
      extras: { storage: { capacity: "about 5 MB per origin", persistence: "until cleared by the site or user (Safari may clear after 7 days without interaction)", network: "never sent", access: "JavaScript on the same origin", blocks: "yes: every read and write briefly pauses the page", sentToServer: "no" } },
    },

    "storage-session": {
      id: "storage-session", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "where state is saved",
      name: "sessionStorage", short: "sessionStorage", icon: "🗂️",
      plainEnglish: "Like localStorage, but each browser tab gets its own private copy that disappears when the tab is closed. Good for short-lived, per-tab data.",
      whyItExists: "Some data should not leak between tabs or outlive the visit: a multi-step form in progress, a scroll position, a one-time redirect target. sessionStorage gives each tab its own scratch space with the same simple API.",
      analogy: "A paper pad on your desk for one meeting: your notes stay with you through the meeting, a colleague in another meeting has their own pad, and the pad is thrown away when you leave.",
      connects: { from: ["state-management"], to: ["state-management"] },
      config: {
        format: "code", lang: "ts", title: "Keeping a wizard draft for this tab only",
        value: "const DRAFT = \"checkout-draft\";\n\n// Save as the user types (debounce in real code)\nfunction saveDraft(form: HTMLFormElement) {\n  const data = Object.fromEntries(new FormData(form));\n  sessionStorage.setItem(DRAFT, JSON.stringify(data));\n}\n\n// Restore after a reload of this same tab\nfunction restoreDraft(form: HTMLFormElement) {\n  const raw = sessionStorage.getItem(DRAFT);\n  if (!raw) return;\n  for (const [name, value] of Object.entries(JSON.parse(raw))) {\n    const field = form.elements.namedItem(name);\n    if (field instanceof HTMLInputElement) field.value = String(value);\n  }\n}\n\n// Another tab on the same site starts with an empty sessionStorage"
      },
      gotchas: [
        "It is per tab, not per site: opening a link in a new tab gives an empty store (a tab opened with window.open may start with a copy). Do not use it for data other tabs need.",
        "Anything stored is readable by any script on the page, so it has the same XSS exposure as localStorage. No tokens.",
        "It survives a reload and back/forward in the same tab, but is cleared when the tab or window closes, and browsers may restore it with 'reopen closed tab'.",
        "Same limits as localStorage: strings only, about 5 MB, synchronous, QuotaExceededError on overflow, and not available during server rendering."
      ],
      standard: { name: "Web Storage (WHATWG HTML)", note: "Baseline: supported everywhere. Scoped to origin and top-level browsing context (tab)." },
      option: {
        summary: "The same API as localStorage, but scoped to one tab and cleared when the tab closes.",
        pros: ["Isolated per tab, so two tabs never overwrite each other", "Cleans itself up when the tab closes", "Same simple API as localStorage", "Never sent over the network"],
        cons: ["Lost when the tab closes, and not shared across tabs", "Synchronous, strings only, about 5 MB", "Readable by any script on the page", "Unavailable on the server and in workers"],
        bestFor: "Draft form data, wizard steps and one-off flags that belong to a single tab."
      },
      extras: { storage: { capacity: "about 5 MB per origin per tab", persistence: "until the tab or window closes", network: "never sent", access: "JavaScript on the same origin, in this tab only", blocks: "yes: every read and write briefly pauses the page", sentToServer: "no" } }
    },

    "storage-indexeddb": {
      id: "storage-indexeddb", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "where state is saved",
      name: "IndexedDB", short: "IndexedDB", icon: "🗄️",
      plainEnglish: "A real database inside the browser. It stores large amounts of structured data and files, asynchronously, so it does not freeze the page. The raw API is clunky, so most apps use a small wrapper library.",
      whyItExists: "localStorage is too small and too blocking for offline apps, large caches or drafts with attachments. IndexedDB offers indexed queries, transactions and a quota that is a share of free disk space, and works in web workers.",
      analogy: "A filing cabinet in the back office with labelled drawers and an index card system: far more room than a sticky note, and you ask a clerk to fetch things instead of stopping everything to look.",
      connects: { from: ["state-management", "web-workers"], to: ["state-management"] },
      config: {
        format: "code", lang: "ts", title: "A typed object store with the idb wrapper",
        value: "import { openDB } from \"idb\";\n\nconst db = await openDB(\"app-db\", 1, {\n  upgrade(db) {\n    // runs once when the version number goes up\n    const store = db.createObjectStore(\"drafts\", { keyPath: \"id\" });\n    store.createIndex(\"by-updated\", \"updatedAt\");\n  },\n});\n\nawait db.put(\"drafts\", { id: \"post-1\", body: \"Hello\", updatedAt: Date.now() });\n\nconst draft = await db.get(\"drafts\", \"post-1\");\nconst recent = await db.getAllFromIndex(\"drafts\", \"by-updated\");\n\n// Ask the browser not to evict this data under storage pressure\nif (navigator.storage?.persist) await navigator.storage.persist();"
      },
      gotchas: [
        "The raw API is event-based and verbose. Use idb or Dexie rather than hand-written request callbacks.",
        "Schema changes only happen in the upgrade handler when the version number rises. If another tab holds the old version open, the upgrade is blocked until it closes (handle the 'blocked' and 'versionchange' events).",
        "A transaction auto-commits when the event loop has nothing left to do for it, so awaiting a fetch() in the middle of one ends it with 'TransactionInactiveError'.",
        "Quota is a share of free disk, but the browser can evict data under storage pressure unless you request navigator.storage.persist(). Safari may also clear script-writable storage after 7 days without user interaction. Writes can fail with QuotaExceededError, and private browsing modes may restrict it.",
        "Anything stored is readable by scripts on the page, so keep tokens out of it."
      ],
      standard: { name: "IndexedDB 3.0 (W3C)", note: "Baseline: supported everywhere. Good for offline-first apps; the Storage Standard governs quota and persistence." },
      option: {
        summary: "An asynchronous, transactional object database in the browser that holds structured data, files and blobs.",
        pros: ["Large capacity, a share of free disk", "Asynchronous, so it does not block the main thread", "Indexes and transactions for real queries", "Works in web workers and service workers"],
        cons: ["Verbose raw API; most teams need a wrapper such as idb or Dexie", "Versioned schema migrations need care", "Data can be evicted unless persistence is granted", "Still readable by page scripts"],
        bestFor: "Offline-first apps, large client caches and drafts with attachments."
      },
      extras: { storage: { capacity: "large: a share of free disk (often hundreds of MB to GB)", persistence: "until cleared; the browser may delete it when the disk is nearly full, unless the site asks to keep it", network: "never sent", access: "JavaScript on the same origin, also in workers", blocks: "no: works in the background", sentToServer: "no" } },
    },

    "storage-cache-api": {
      id: "storage-cache-api", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "where state is saved",
      name: "Cache API and Service Workers", short: "Cache API", icon: "📥",
      plainEnglish: "A browser store for whole HTTP requests and responses, controlled by a service worker. It lets a site serve files and API replies instantly or even offline, using strategies like 'show the saved copy, then update it'.",
      whyItExists: "The normal HTTP cache is controlled by headers and the browser. The Cache API lets your own code decide, per request, whether to answer from storage or the network, which is what makes offline pages, instant repeat visits and installable apps possible.",
      analogy: "A concierge who keeps copies of the pages you read most. Ask for one and they hand you the copy at once, then quietly check whether a newer edition has arrived.",
      connects: { from: ["state-management", "fe-cdn", "compression"], to: ["fe-cdn"] },
      config: {
        format: "code", lang: "js", title: "Service worker: stale-while-revalidate with the Cache API",
        value: "// sw.js (registered with navigator.serviceWorker.register(\"/sw.js\"))\nconst CACHE = \"static-v3\";\n\nself.addEventListener(\"install\", (event) => {\n  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([\"/\", \"/offline.html\"])));\n});\n\nself.addEventListener(\"activate\", (event) => {\n  // delete old caches so storage does not grow forever\n  event.waitUntil(caches.keys().then((keys) =>\n    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));\n});\n\nself.addEventListener(\"fetch\", (event) => {\n  if (event.request.method !== \"GET\") return;\n  event.respondWith((async () => {\n    const cache = await caches.open(CACHE);\n    const cached = await cache.match(event.request);\n    const network = fetch(event.request).then((res) => {\n      if (res.ok) cache.put(event.request, res.clone());\n      return res;\n    });\n    return cached || network.catch(() => caches.match(\"/offline.html\"));\n  })());\n});"
      },
      gotchas: [
        "A response body can be read only once. Forgetting res.clone() before cache.put() throws 'TypeError: Response body is already used'.",
        "A buggy service worker can serve stale or broken pages for a long time and is hard to evict. Version your cache names, delete old ones on activate, and test the update path (skipWaiting and clients.claim need care).",
        "Service workers need HTTPS (localhost is allowed), otherwise registration fails with a SecurityError.",
        "Cache API stores only GET responses and never expires entries by itself, so you must limit its size. Workbox adds expiration plugins and ready-made strategies.",
        "Cached private API responses can leak between users on a shared device. Do not cache authenticated data without clearing it on sign-out."
      ],
      standard: { name: "Service Workers and Cache API (W3C Service Workers, WHATWG Fetch/Storage)", note: "Baseline: supported in all current browsers. Workbox (Google) is the common helper library." },
      option: {
        summary: "Stores request and response pairs under your control, usually from a service worker, so pages and data can be served from storage.",
        pros: ["Enables offline pages and instant repeat visits", "Per-request strategies: cache first, network first, stale-while-revalidate", "Large capacity shared with other origin storage", "Workbox makes common patterns short"],
        cons: ["Needs a service worker, HTTPS and careful update handling", "No automatic expiry; you manage size and versions", "GET responses only", "Stale or broken workers are painful to roll back"],
        bestFor: "Offline support and instant loads of static assets and rarely changing data."
      },
      extras: { storage: { capacity: "large: shared origin quota (hundreds of MB or more)", persistence: "until deleted by your code or evicted under pressure", network: "never sent itself; it stores responses fetched earlier", access: "JavaScript on the page and in service workers", blocks: "no: works in the background", sentToServer: "no" } },
    },

    "virtualized-lists": {
      id: "virtualized-lists", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "keeps long lists fast",
      name: "Virtualized lists", short: "Virtual lists", icon: "📜",
      plainEnglish: "A technique for long lists: only the rows currently on screen (plus a few spare) exist in the page. Scrolling swaps rows in and out, so ten thousand items cost about as much as twenty.",
      whyItExists: "Every DOM node costs memory, style calculation and layout. A list of thousands of rows makes the page slow to open and sluggish to scroll. Windowing keeps the DOM small, and CSS content-visibility: auto offers a lighter option that skips rendering for off-screen content.",
      analogy: "A shop window display: the store holds thousands of items, but only the few that fit in the window are on show, and staff swap them as you walk past.",
      connects: { from: ["state-management", "react-fiber"], to: ["layout", "core-web-vitals"] },
      config: {
        format: "code", lang: "tsx", title: "Windowing 10,000 rows with TanStack Virtual",
        value: "import { useRef } from \"react\";\nimport { useVirtualizer } from \"@tanstack/react-virtual\";\n\nexport function BigList({ rows }: { rows: string[] }) {\n  const parentRef = useRef<HTMLDivElement>(null);\n  const virtualizer = useVirtualizer({\n    count: rows.length,\n    getScrollElement: () => parentRef.current,\n    estimateSize: () => 36, // px; measured per row if heights vary\n    overscan: 8,\n  });\n\n  return (\n    <div ref={parentRef} style={{ height: 400, overflow: \"auto\" }}>\n      <div style={{ height: virtualizer.getTotalSize(), position: \"relative\" }}>\n        {virtualizer.getVirtualItems().map((v) => (\n          <div key={v.key} style={{ position: \"absolute\", top: 0, transform: `translateY(${v.start}px)`, height: v.size }}>\n            {rows[v.index]}\n          </div>\n        ))}\n      </div>\n    </div>\n  );\n}\n\n/* CSS alternative for long static content: skip off-screen rendering */\n/* .card { content-visibility: auto; contain-intrinsic-size: auto 200px; } */"
      },
      gotchas: [
        "Rows that are not in the DOM cannot be found with Ctrl+F, and are invisible to screen readers and agents unless you add roles such as aria-rowcount and aria-rowindex.",
        "Variable row heights make the scroll bar jump. Measure rows or give a good size estimate, and use contain-intrinsic-size with content-visibility: auto.",
        "Keyboard focus is lost when the focused row scrolls out and is unmounted. Keep the focused item rendered or restore focus on return.",
        "Virtualizing short lists adds complexity for no gain. Consider pagination or 'load more' first, which also keeps all items reachable by URL."
      ],
      standard: { name: "Technique plus CSS Containment (content-visibility: auto)", note: "Windowing is a library pattern (react-window, TanStack Virtual). content-visibility: auto is in Baseline browsers since 2024." },
    },

    "design-system": {
      id: "design-system", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "shared UI building blocks",
      name: "Design system", short: "Design system", icon: "🧩",
      plainEnglish: "A shared kit of colours, spacing, fonts and ready-made components (buttons, dialogs, menus) so every screen looks and behaves the same. Some kits ship only behaviour and accessibility, leaving the styling to you.",
      whyItExists: "Without one, each team rebuilds the same button and modal slightly differently, and each version has its own accessibility bugs. A design system fixes choices once as tokens and components, so changes and fixes spread everywhere.",
      analogy: "A box of standard building bricks and a style guide: any builder can assemble a new room quickly and it still matches the rest of the house.",
      connects: { from: ["state-management", "css-doc"], to: ["a11y-aria-focus", "a11y", "core-web-vitals"] },
      config: {
        format: "code", lang: "css", title: "Design tokens as CSS variables, used by a component",
        value: ":root {\n  /* tokens: the single source of truth */\n  --color-bg: #ffffff;\n  --color-text: #1a1a1a;\n  --color-accent: #0b5fff;\n  --space-2: 0.5rem;\n  --space-4: 1rem;\n  --radius: 0.5rem;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n    --color-bg: #121212;\n    --color-text: #f2f2f2;\n    --color-accent: #6ea0ff;\n  }\n}\n\n.button {\n  background: var(--color-accent);\n  color: var(--color-bg);\n  padding: var(--space-2) var(--space-4);\n  border-radius: var(--radius);\n}\n.button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 2px; }"
      },
      gotchas: [
        "Wrapping a native element badly (a div styled as a button) loses keyboard support and semantics. Start from native elements or a headless library such as Radix or React Aria that handles focus and ARIA for you.",
        "Component libraries can inflate the JavaScript bundle if you import the whole package. Check that the library supports tree shaking and import only what you use.",
        "Tokens drift when designers and developers keep separate copies. Generate both from one source, and check contrast ratios in every theme (dark mode often breaks them).",
        "Upgrading a shared library is a breaking change for every team. Version it, document changes, and keep deprecated props working for a while."
      ],
      standard: { name: "Practice with library families (Radix, React Aria, shadcn/ui, Material, web components)", note: "Not a web standard. CSS custom properties and the Design Tokens Community Group format (first stable version 2025.10; a community spec, not a W3C standard) give a portable base." },
    },

    "a11y-aria-focus": {
      id: "a11y-aria-focus", tab: "frontend", layer: "fe-runtime", kind: "component", inPath: false, pathNote: "how people operate the UI",
      name: "ARIA and focus management", short: "ARIA + focus", icon: "🎯",
      plainEnglish: "ARIA adds extra labels so assistive technology knows what custom widgets are. Focus management controls where the keyboard cursor goes, for example into a dialog when it opens and back to the button when it closes.",
      whyItExists: "Browsers build an accessibility tree from your HTML, and screen readers and AI agents read that tree. Native elements fill it in for free; custom widgets need ARIA to describe them, and keyboard users need focus to move sensibly. The first rule of ARIA is to use a native element when one exists.",
      analogy: "Signs and a guide in a building: native doors are labelled automatically, a custom hatch needs a sign saying what it is, and the guide walks you to the right room and back out again.",
      connects: { from: ["design-system", "dom-tree", "event-loop"], to: ["accessibility-tree", "a11y", "agent-readiness"] },
      config: {
        format: "code", lang: "html", title: "A native dialog with focus handled, plus a correct ARIA example",
        value: "<!-- Prefer native elements: <dialog> traps focus, handles Esc, and sets inert behind it -->\n<button id=\"open\">Delete project</button>\n\n<dialog id=\"confirm\" aria-labelledby=\"confirm-title\">\n  <h2 id=\"confirm-title\">Delete this project?</h2>\n  <p>This cannot be undone.</p>\n  <button id=\"cancel\" autofocus>Cancel</button>\n  <button id=\"ok\">Delete</button>\n</dialog>\n\n<script>\n  const dlg = document.getElementById(\"confirm\");\n  document.getElementById(\"open\").addEventListener(\"click\", () => dlg.showModal());\n  document.getElementById(\"cancel\").addEventListener(\"click\", () => dlg.close());\n  // on close, the browser returns focus to the button that opened the dialog\n</script>\n\n<!-- ARIA only where HTML has no equivalent: a live status message -->\n<p role=\"status\" aria-live=\"polite\" id=\"saved\"></p>\n\n<style> button:focus-visible { outline: 3px solid #0b5fff; } </style>"
      },
      gotchas: [
        "No ARIA is better than bad ARIA. role=\"button\" on a div gives it the label but not Enter and Space key handling or focusability; use a real <button>.",
        "Removing the focus outline (outline: none) with no replacement makes the page unusable by keyboard. Style :focus-visible instead.",
        "Hiding content with aria-hidden=\"true\" on something focusable creates a control that keyboard users can reach but screen readers cannot describe. Use inert or the hidden attribute to take things out of both.",
        "Custom modals must trap focus, close on Escape and return focus to the opener; a missing aria-label or accessible name triggers axe errors such as 'Buttons must have discernible text'.",
        "Single-page route changes do not move focus or announce the new page. Move focus to the new heading or announce the title change."
      ],
      standard: { name: "WAI-ARIA 1.2 (W3C), ARIA Authoring Practices, HTML dialog and inert", note: "ARIA 1.2 is a W3C Recommendation; ARIA 1.3 is in draft. The dialog element and inert attribute are Baseline." },
    },

    "fe-bff": {
      id: "fe-bff", tab: "frontend", layer: "fe-bridge", kind: "component",
      name: "Browser to BFF (REST/JSON)", short: "BFF (REST)", icon: "🌉",
      plainEnglish: "The browser calls a small server built just for this frontend, a Backend for Frontend, over ordinary REST and JSON. It offers one endpoint per screen and gathers the data from the real services behind it.",
      whyItExists: "A screen often needs data from several services. Making the browser call each one is slow and leaks internal details. A BFF assembles exactly what the screen needs, keeps secrets and tokens on the server, and shares the page's own domain, so session cookies work and CORS is not needed.",
      analogy: "A waiter who takes your whole order, visits the kitchen, bar and bakery, and brings back one tray, instead of you queuing at each counter.",
      connects: { from: ["state-management", "webmcp"], to: ["bff", "state-management"] },
      config: {
        format: "code", lang: "ts", title: "Calling the BFF with cookie auth and error handling",
        value: "// Same origin as the page: the session cookie rides along, no CORS preflight\nasync function getDashboard(signal?: AbortSignal) {\n  const res = await fetch(\"/api/dashboard\", {\n    credentials: \"same-origin\", // default for same-origin, shown for clarity\n    headers: { Accept: \"application/json\" },\n    signal,\n  });\n\n  if (res.status === 401) {\n    location.assign(\"/login?next=\" + encodeURIComponent(location.pathname));\n    return null;\n  }\n  if (!res.ok) throw new Error(`Dashboard failed: ${res.status}`);\n  return res.json(); // { user, orders: [...], notifications: [...] } in one response\n}\n\n// Mutations from the browser should carry CSRF protection when auth is a cookie\nawait fetch(\"/api/orders\", {\n  method: \"POST\",\n  headers: { \"Content-Type\": \"application/json\", \"X-CSRF-Token\": csrfToken },\n  body: JSON.stringify({ sku: \"A-100\", qty: 1 }),\n});"
      },
      gotchas: [
        "401 Unauthorized means the session cookie is missing or expired; 403 Forbidden means you are signed in but not allowed. Treat them differently in the UI.",
        "If the BFF is on a different origin, the browser blocks the call with 'blocked by CORS policy' unless the server sends Access-Control-Allow-Origin and, for cookies, Access-Control-Allow-Credentials. Serving the BFF under the same domain (/api) avoids this.",
        "Cookie-based auth makes cross-site request forgery possible: use SameSite cookies and CSRF tokens or custom headers for state-changing requests.",
        "Per-screen endpoints can drift into duplicated logic across BFFs. Keep the BFF thin: aggregate and shape data, leave business rules in the services.",
        "A slow upstream service makes the whole screen slow, and the gateway may return 502 or 504. Set timeouts, and return partial data where the page can still be useful."
      ],
      standard: { name: "HTTP, Fetch and JSON (WHATWG Fetch, RFC 9110) with the BFF pattern", note: "The HTTP pieces are universal. 'Backend for Frontend' is an architectural pattern, not a standard." },
      option: {
        summary: "The browser calls a purpose-built server over REST and JSON, with one endpoint per screen and cookie-based auth.",
        pros: ["One round trip per screen", "Secrets and upstream tokens stay on the server", "Same origin means cookies work and no CORS", "Plain HTTP caching and tooling"],
        cons: ["Another service per frontend to build and run", "Endpoints are tied to screens and change with the UI", "Over-fetching if one endpoint serves several screens", "Cookie auth needs CSRF protection"],
        bestFor: "Apps with a clear set of screens and a single main web client."
      },
    },

    "fe-graphql": {
      id: "fe-graphql", tab: "frontend", layer: "fe-bridge", kind: "component",
      name: "Browser to GraphQL", short: "GraphQL", icon: "🔗",
      plainEnglish: "The browser sends one query to a single endpoint listing exactly the fields the screen needs, and gets back JSON in that shape. Clients such as Apollo, urql and Relay manage the cache and the requests.",
      whyItExists: "Screens differ in what data they need. Fixed REST endpoints either return too much or need several calls. GraphQL lets each screen ask for its own shape, while the server stays one typed schema, which suits many clients and fast-changing UIs.",
      analogy: "A restaurant where you tick exactly the items you want on one order slip, and the kitchen returns precisely those, instead of a fixed set meal.",
      connects: { from: ["state-management", "webmcp"], to: ["graphql-gateway", "state-management"] },
      config: {
        format: "code", lang: "ts", title: "A persisted GraphQL query from the browser",
        value: "// Normal request: one POST to one endpoint, with exactly the fields this screen needs\nconst query = `\n  query ProductPage($id: ID!) {\n    product(id: $id) { name price { amount currency } reviews(first: 3) { rating } }\n  }`;\n\nconst res = await fetch(\"/graphql\", {\n  method: \"POST\",\n  headers: { \"Content-Type\": \"application/json\" },\n  body: JSON.stringify({ query, variables: { id: \"42\" } }),\n});\nconst { data, errors } = await res.json(); // HTTP 200 can still carry errors[]\n\n// Persisted query: build time stores the text, runtime sends only a hash.\n// A GET can be cached by the CDN, and the server can reject unknown queries.\nconst hash = \"ecf4edb46db40b5132295c0291d62fb65d6759a9eedfa4d5d612dd5ec54a6b38\";\nconst cached = await fetch(\n  `/graphql?extensions=${encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }))}` +\n  `&variables=${encodeURIComponent(JSON.stringify({ id: \"42\" }))}`,\n);"
      },
      gotchas: [
        "A GraphQL response often returns HTTP 200 even when something failed. Always check the errors array in the body, not just res.ok.",
        "POST requests are not cached by CDNs or the browser. Use persisted queries with GET, or the client's normal cache, to get caching back.",
        "Letting any client send arbitrary queries invites expensive nested ones. Use persisted queries (an allowlist), depth and cost limits, and disable introspection in production if it fits your policy.",
        "Without a normalised client cache, two components asking for the same object keep separate copies. Give types stable ids and let Apollo, urql or Relay normalise them.",
        "Query text bundled in the client grows the JavaScript; compile queries at build time and send ids instead."
      ],
      standard: { name: "GraphQL (GraphQL Foundation specification), GraphQL over HTTP", note: "An open specification governed by the GraphQL Foundation, not a W3C or IETF standard. Persisted queries are a widely used convention; the GraphQL over HTTP spec is still maturing." },
      option: {
        summary: "The browser sends a typed query to one endpoint and receives exactly the fields it asked for.",
        pros: ["Each screen asks for exactly its data, no over-fetching", "One typed schema serves many clients", "Mature client caches (Apollo, urql, Relay)", "Persisted queries give CDN-cacheable GET and a safer allowlist"],
        cons: ["POST by default, so HTTP caching needs extra work", "Errors arrive as HTTP 200 with an errors array", "Query cost and N+1 problems move to the server", "More tooling and concepts to learn than plain REST"],
        bestFor: "Many different screens or clients that each need a different shape of the same data."
      },
      review: ["GraphQL over HTTP spec status (draft vs released) in late 2026"]
    },

    "fe-realtime": {
      id: "fe-realtime", tab: "frontend", layer: "fe-bridge", kind: "component",
      name: "Real-time from the browser (SSE and WebSockets)", short: "Real-time", icon: "📡",
      plainEnglish: "Ways for the server to push updates to an open page without the page asking again. Server-Sent Events (EventSource) stream text from server to browser; WebSockets keep a two-way channel open.",
      whyItExists: "Polling wastes requests and feels slow for live scores, chat, progress bars or notifications. A long-lived connection delivers each update the moment it exists. Choose SSE for one-way feeds and WebSockets when the browser also sends frequent messages.",
      analogy: "A phone call versus checking your letterbox: polling is walking to the letterbox every minute; SSE is a radio broadcast you listen to; a WebSocket is a phone call where both can talk.",
      connects: { from: ["alb", "api-gateway"], to: ["state-management"] },
      config: {
        format: "code", lang: "ts", title: "SSE with automatic reconnect, and a WebSocket with a heartbeat",
        value: "// Server-Sent Events: the browser reconnects by itself and sends Last-Event-ID\nconst es = new EventSource(\"/api/events\");\nes.addEventListener(\"order-updated\", (e) => {\n  queryClient.setQueryData([\"order\", JSON.parse(e.data).id], JSON.parse(e.data));\n});\nes.onerror = () => { /* readyState CONNECTING means it is retrying */ };\n\n// WebSocket: reconnect and heartbeat are your job\nlet ws: WebSocket, retry = 0;\nfunction connect() {\n  ws = new WebSocket(\"wss://api.example.com/ws\");\n  ws.onopen = () => { retry = 0; };\n  ws.onmessage = (e) => handle(JSON.parse(e.data));\n  ws.onclose = () => setTimeout(connect, Math.min(30000, 1000 * 2 ** retry++)); // backoff\n}\nconnect();\nsetInterval(() => ws.readyState === 1 && ws.send(\"ping\"), 25000); // keep idle timeouts away"
      },
      gotchas: [
        "Load balancers and proxies close idle connections (the AWS ALB default idle timeout is 60 seconds). Send a heartbeat or comment line every 15 to 30 seconds, or the stream silently drops.",
        "Over HTTP/1.1 browsers allow only about 6 connections per domain, so several SSE streams in several tabs can starve normal requests. HTTP/2 multiplexes streams on one connection and removes that problem.",
        "WebSockets do not reconnect by themselves, and EventSource cannot set custom headers (so no Authorization header). Plan auth with cookies or short-lived tokens, and handle reconnect with backoff.",
        "After a reconnect, updates sent during the gap are lost unless events have ids and the server can replay from Last-Event-ID (SSE) or your own cursor (WebSocket).",
        "Some corporate proxies buffer or block these connections; a 400 or 426 on the upgrade, or a stream that arrives in bursts, usually means buffering. Use wss:// and disable proxy buffering for the stream."
      ],
      standard: { name: "Server-Sent Events (WHATWG HTML), WebSocket (RFC 6455, WHATWG)", note: "Both are mature and supported everywhere. WebTransport is a newer alternative but not as widely used." },
      review: ["WebTransport availability in Safari in late 2026"]
    },

    "core-web-vitals": {
      id: "core-web-vitals", tab: "frontend", layer: "fe-rail", kind: "component", inPath: false, pathNote: "measured on every page",
      name: "Core Web Vitals", short: "Web Vitals", icon: "⏱️",
      plainEnglish: "Google's three measures of how a page feels to real visitors: how fast the main content appears (LCP), how quickly it reacts to taps and clicks (INP), and whether it jumps around while loading (CLS).",
      whyItExists: "'Fast' is vague. These three numbers turn loading, responsiveness and visual stability into things you can measure from real users, track over time and fix. Scores are judged at the 75th percentile of visits, so the slower quarter of your visitors decides the result. Google uses them as a ranking signal, though content relevance matters more.",
      analogy: "A restaurant review with three scores: how long until your food arrives, how fast the staff respond when you ask for something, and whether the table keeps moving while you eat.",
      connects: { from: ["render-tree", "paint", "event-loop", "hydration", "load-third-party", "virtualized-lists", "design-system"], to: ["rum-observability", "analytics"] },
      config: {
        format: "code", lang: "js", title: "Reporting the three Core Web Vitals from real users (web-vitals library)",
        value: "import { onLCP, onINP, onCLS } from \"web-vitals\";\n\nfunction send(metric) {\n  const body = JSON.stringify({\n    name: metric.name,      // \"LCP\" | \"INP\" | \"CLS\"\n    value: metric.value,    // ms for LCP and INP, unitless for CLS\n    rating: metric.rating,  // \"good\" | \"needs-improvement\" | \"poor\"\n    id: metric.id,\n    page: location.pathname,\n  });\n  // survives the page being closed\n  if (!navigator.sendBeacon(\"/rum\", body)) {\n    fetch(\"/rum\", { method: \"POST\", body, keepalive: true });\n  }\n}\n\nonLCP(send);\nonINP(send);\nonCLS(send);\n\n// Targets at the 75th percentile: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1"
      },
      gotchas: [
        "Lab tools (Lighthouse) and field data (Chrome UX Report, your own RUM) disagree because real devices and networks are slower. Pass/fail is judged on field data at the 75th percentile.",
        "INP replaced First Input Delay as a Core Web Vital in March 2024. It reports roughly the slowest interaction of the visit (ignoring rare outliers), so one long task on a click can fail the whole page, and FID-based advice is out of date.",
        "A lazy-loaded hero image delays LCP, and images or ads without reserved width and height cause layout shift (CLS). Reserve space and never lazy-load the largest above-the-fold image.",
        "LCP and INP can be measured in all major browsers (Safari since 26.2), but CLS only in Chromium. Google's own field data (CrUX) comes from Chrome users only.",
        "A page that passes in a quick test can still fail in the field because of third-party tags, consent banners and slow phones. Measure on real devices."
      ],
      standard: { name: "Core Web Vitals (Google, measured via Chrome UX Report)", note: "Not a W3C standard. Built on the W3C Performance Timeline APIs. Thresholds (good / poor): LCP 2.5 s / 4 s, INP 200 ms / 500 ms, CLS 0.1 / 0.25, at the 75th percentile." },
      extras: {
        crp: {
          baseline: { lcp: 1800, inp: 120, cls: 0.04 },
          thresholds: { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] },
          factors: [
            { id: "render-blocking-js", label: "Render-blocking JavaScript in <head>", stage: "dom-tree",
              delta: { lcp: 1400, inp: 40, cls: 0 },
              explain: "A script without async or defer stops the HTML parser until it downloads and runs, so nothing can be painted and LCP arrives later." },
            { id: "unoptimized-images", label: "Unoptimized images (no width/height, huge files, lazy-loaded hero)", stage: "layout",
              delta: { lcp: 1100, inp: 0, cls: 0.18 },
              explain: "Large files and a lazy-loaded hero delay the biggest element, and images with no reserved size push content down when they arrive, causing layout shift." },
            { id: "heavy-hydration", label: "Heavy hydration of the whole page", stage: "hydration",
              delta: { lcp: 300, inp: 280, cls: 0.02 },
              explain: "The browser downloads and runs the code for every component, keeping the main thread busy, so taps wait in line and INP gets worse." }
          ]
        }
      }
    },

    "rum-observability": {
      id: "rum-observability", tab: "frontend", layer: "fe-rail", kind: "component", inPath: false, pathNote: "measured on every page",
      name: "Real User Monitoring and observability", short: "RUM", icon: "🔭",
      plainEnglish: "Collecting performance numbers and errors from real visitors' browsers, so you see what users actually experience, on their phones and networks, instead of only what your own computer shows.",
      whyItExists: "Your laptop on fast Wi-Fi hides the problems of a mid-range phone on 4G. RUM sends back vitals, JavaScript errors and traces so you can spot regressions after a release, find the slow pages, and link a front-end failure to the back-end request behind it.",
      analogy: "Customer feedback cards from every table instead of the owner tasting the food alone in the kitchen.",
      connects: { from: ["core-web-vitals", "state-management", "event-loop"], to: ["cloudwatch", "analytics"] },
      config: {
        format: "code", lang: "js", title: "Observing long tasks and errors, then sending them reliably",
        value: "// Performance data from the browser\nnew PerformanceObserver((list) => {\n  for (const e of list.getEntries()) {\n    if (e.duration > 100) queue({ type: \"long-animation-frame\", ms: Math.round(e.duration) });\n  }\n}).observe({ type: \"long-animation-frame\", buffered: true });\n\n// Errors\naddEventListener(\"error\", (e) => queue({ type: \"error\", msg: e.message, src: e.filename }));\naddEventListener(\"unhandledrejection\", (e) => queue({ type: \"promise\", msg: String(e.reason) }));\n\n// Sampling keeps cost down: report 10% of sessions\nconst sampled = Math.random() < 0.1;\n\nfunction queue(item) { if (sampled) buffer.push(item); }\naddEventListener(\"visibilitychange\", () => {\n  if (document.visibilityState === \"hidden\" && buffer.length)\n    navigator.sendBeacon(\"/rum\", JSON.stringify(buffer.splice(0)));\n});"
      },
      gotchas: [
        "Sending data in unload handlers is unreliable. Send on visibilitychange (hidden) with navigator.sendBeacon or fetch with keepalive: true, so reports survive the tab closing.",
        "Minified stack traces are useless without source maps. Upload them to your error tracker (and keep them private, not on the public CDN if the source is sensitive).",
        "Ad blockers and privacy tools often block third-party monitoring domains, so data is biased. Sending to your own domain (first-party) loses less.",
        "Collecting everything is costly and can capture personal data. Sample, strip query strings and form values, and follow your consent rules.",
        "Averages hide the tail. Look at percentiles (p75, p95), not means."
      ],
      standard: { name: "W3C Performance APIs (PerformanceObserver, Beacon, Long Animation Frames) and OpenTelemetry for the browser", note: "PerformanceObserver and Beacon are widely supported; Long Animation Frames is Chromium-only. OpenTelemetry browser/JS instrumentation is less mature than its server SDKs." },
      review: ["Long Animation Frames support outside Chromium in late 2026", "OpenTelemetry browser SDK stability status"]
    },

    "analytics": {
      id: "analytics", tab: "frontend", layer: "fe-rail", kind: "component", inPath: false, pathNote: "measured on every page",
      name: "Analytics", short: "Analytics", icon: "📊",
      plainEnglish: "Counting what visitors do: which pages they view, what they click and where they drop out. It needs their consent in many regions, and it should never slow the page down.",
      whyItExists: "Teams need evidence to decide what to build and fix. Analytics provides page views, events and funnels, but it adds third-party scripts and handles personal data, so consent rules, ad blockers and performance cost all shape how it is done.",
      analogy: "A shop counter clicking tally counters as customers enter and pick things up, but only if customers have agreed to be counted.",
      connects: { from: ["core-web-vitals", "load-third-party", "rum-observability"], to: [] },
      config: {
        format: "code", lang: "js", title: "Consent-aware analytics, loaded off the critical path",
        value: "// Default: nothing is stored until the visitor chooses (Google consent mode style)\nwindow.dataLayer = window.dataLayer || [];\nfunction gtag() { dataLayer.push(arguments); }\ngtag(\"consent\", \"default\", { analytics_storage: \"denied\", ad_storage: \"denied\", ad_user_data: \"denied\", ad_personalization: \"denied\" });\n\nfunction onConsentGranted() {\n  gtag(\"consent\", \"update\", { analytics_storage: \"granted\" });\n  // load the vendor script only now, and only when the browser is idle\n  requestIdleCallback(() => {\n    const s = document.createElement(\"script\");\n    s.src = \"https://analytics.example.com/tag.js\";\n    s.async = true;\n    document.head.append(s);\n  });\n}\n\n// Custom event, sent as a beacon so it survives navigation\nfunction track(name, props) {\n  navigator.sendBeacon(\"/collect\", JSON.stringify({ name, props, path: location.pathname }));\n}"
      },
      gotchas: [
        "In the EU and UK, non-essential analytics cookies and storage generally need prior opt-in consent (GDPR, ePrivacy). Loading the tag before consent is a common compliance failure; seek legal advice for your case.",
        "Ad blockers and browser tracking protection block many analytics domains, so numbers undercount. Server-side tagging or first-party endpoints recover some data but do not remove the consent duty.",
        "Tag managers make it easy for anyone to add scripts, and each tag costs main-thread time, hurting INP. Audit tags regularly and load them with async or defer, after the page is interactive.",
        "Single-page apps do not reload on navigation, so page views are missed unless you send them on route changes.",
        "Sending personal data (email in a URL, form values) into analytics breaks privacy rules. Strip it before it is sent."
      ],
      standard: { name: "Practice and vendor tools (GA4, Plausible, PostHog, server-side tagging), Beacon API", note: "Not a web standard. Privacy law (GDPR, ePrivacy, CCPA) and browser tracking protections define what is allowed." },
    },

    "a11y": {
      id: "a11y", tab: "frontend", layer: "fe-rail", kind: "component", inPath: false, pathNote: "built into every page",
      name: "Accessibility", short: "Accessibility", icon: "♿",
      plainEnglish: "Making the site usable by everyone: people using screen readers, keyboards only, voice control, zoom or captions. The usual target is WCAG 2.2 level AA, and in many places it is also a legal duty.",
      whyItExists: "Many visitors cannot use a mouse or see the screen, and everyone benefits from clear labels and keyboard support. In the EU, the European Accessibility Act has applied to many consumer-facing services since June 2025, and other laws (ADA in the US) are enforced through lawsuits.",
      analogy: "Building a shop with ramps, clear signs and a doorbell as well as steps: the ramp is for wheelchair users, and parents with prams and delivery staff use it too.",
      connects: { from: ["a11y-aria-focus", "design-system", "accessibility-tree"], to: ["agent-readiness", "analytics"] },
      config: {
        format: "code", lang: "js", title: "Automated check with axe in a test, then a manual checklist",
        value: "// Playwright test: axe finds roughly a third to a half of issues, never all\nimport { test, expect } from \"@playwright/test\";\nimport AxeBuilder from \"@axe-core/playwright\";\n\ntest(\"home page has no detectable WCAG A/AA violations\", async ({ page }) => {\n  await page.goto(\"https://www.example.com/\");\n  const results = await new AxeBuilder({ page })\n    .withTags([\"wcag2a\", \"wcag2aa\", \"wcag21aa\", \"wcag22aa\"])\n    .analyze();\n  expect(results.violations).toEqual([]);\n});\n\n// Manual checks automated tools cannot do:\n// 1. Tab through the page: every control reachable, order logical, focus visible\n// 2. Operate it with only the keyboard (Enter, Space, Esc, arrow keys)\n// 3. Turn on a screen reader (VoiceOver, NVDA): are names and states announced?\n// 4. Zoom to 200 percent and 400 percent: nothing cut off or overlapping\n// 5. Check contrast and do not use colour as the only signal"
      },
      gotchas: [
        "Automated tools such as axe and Lighthouse catch only part of the problems (commonly cited as roughly 30 to 50 percent). A page can score 100 and still be unusable by keyboard; manual testing is required.",
        "Colour contrast failures are the most common finding: normal text needs at least 4.5 to 1 against its background, large text 3 to 1.",
        "Images need meaningful alt text (or alt=\"\" when decorative), and form fields need visible labels. Missing ones show up in axe as 'Images must have alternate text' and 'Form elements must have labels'.",
        "WCAG 2.2 added requirements such as minimum target size (24 by 24 CSS pixels), focus not obscured and accessible authentication. Check them when upgrading from 2.1.",
        "Accessibility overlay widgets that promise instant compliance do not fix the underlying code and have been the subject of legal action. Fix the markup."
      ],
      standard: { name: "WCAG 2.2 (W3C)", note: "W3C Recommendation since October 2023; AA is the common legal benchmark. The EU's EN 301 549 references WCAG, and the European Accessibility Act has applied since 28 June 2025." },
    },

    "agent-readiness": {
      id: "agent-readiness", tab: "frontend", layer: "fe-rail", kind: "component", inPath: false, pathNote: "built into every page",
      name: "Agent readiness", short: "Agent ready", icon: "🤖",
      plainEnglish: "Making a site easy for AI agents to read and use: clean semantic HTML, a good accessibility tree, stable labels, a llms.txt summary, structured data and, experimentally, tools the page declares for agents. Most of this is still emerging.",
      whyItExists: "Agents browse by reading page text and the accessibility tree, or by fetching HTML. Sites that are semantic, labelled and structured are easier for them to understand and operate, and these are the same things that help screen reader users and search engines. Crawler rules in robots.txt also decide which AI crawlers may read the content.",
      analogy: "Putting clear signs, a staffed information desk and a printed menu in a shop so a visitor who has never been there, human or robot, can find things and place an order.",
      connects: { from: ["a11y-aria-focus", "a11y", "html-metadata"], to: ["llms-txt", "webmcp", "accessibility-tree", "json-ld"] },
      config: {
        format: "code", lang: "html", title: "Signals an agent can use: semantic HTML, labels, structured data",
        value: "<!-- 1. Real elements with clear names: appear in the accessibility tree as 'button: Book flight' -->\n<main>\n  <h1>Flights to Lisbon</h1>\n  <form action=\"/search\" method=\"get\">\n    <label for=\"to\">Destination</label>\n    <input id=\"to\" name=\"to\" autocomplete=\"off\">\n    <button type=\"submit\">Search flights</button>\n  </form>\n</main>\n\n<!-- 2. Structured data: machine-readable facts -->\n<script type=\"application/ld+json\">\n{ \"@context\": \"https://schema.org\", \"@type\": \"Organization\", \"name\": \"Example Air\", \"url\": \"https://www.example.com\" }\n</script>\n\n<!-- 3. Site-level pointers (served as separate files) -->\n<!--   /llms.txt   : short Markdown summary and links to key docs (a proposal, not a standard) -->\n<!--   /robots.txt : User-agent: GPTBot / ClaudeBot ... Disallow or Allow, as you choose -->\n<!-- 4. WebMCP: pages declare tools such as searchFlights() (early proposal) -->"
      },
      gotchas: [
        "llms.txt is a community proposal, not a standard, and there is no firm evidence that major AI systems use it. Treat it as low-cost documentation, not as a ranking lever.",
        "WebMCP (page-declared tools for agents) is an early proposal under incubation, with limited browser support. Do not depend on it, and keep the normal UI fully working.",
        "Agents that only fetch HTML see an empty page on client-rendered sites. Server-rendered content, descriptive link text and labelled controls work for both agents and screen readers.",
        "Blocking AI crawlers in robots.txt is a request, not enforcement; crawlers that ignore it need WAF or bot rules. Blocking also stops legitimate agent use, so decide per bot.",
        "CAPTCHAs, hover-only menus and unlabeled icon buttons stop agents just as they stop assistive technology users."
      ],
      standard: { name: "Emerging practices: semantic HTML and ARIA, schema.org JSON-LD, llms.txt, WebMCP", note: "Mixed maturity: semantic HTML, ARIA and JSON-LD are standards; llms.txt is a proposal; WebMCP is an early proposal." },
      review: ["Whether any major AI provider documents llms.txt support in late 2026"]
    }
  });
})(window.CATALOG);
