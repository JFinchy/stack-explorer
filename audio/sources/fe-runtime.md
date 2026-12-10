# Frontend: Runtime, UI and state

> Audio id: `fe-runtime`. Save the NotebookLM audio as `audio/fe-runtime.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the running app: where data is kept, how long lists stay fast, and how people and agents operate the interface.

## Runtime, UI and state

The running app: where data is kept, how long lists stay fast, and how people and agents operate the interface.

**Choice on the page: Browser storage.** Options: Cookies, localStorage, sessionStorage, IndexedDB, Cache API and Service Workers.

**Interactive widget: Storage and caching matrix.** Where can the browser keep data, how much, for how long, and does it travel with every request?

**Warnings the page shows for some combinations:**
- Each island hydrates on its own. State shared between islands needs a small shared store or events, not one app-wide React tree.
- Cookies travel with every request to their domain, including image and script requests. Keep them small (about 4 KB each) and use them for session ids, not app data.

### WebMCP (page tools for AI agents) (WebMCP)

A proposal that lets a web page tell an in-browser AI agent what it can do, such as searchFlights(), as named tools with inputs. The agent calls the tool instead of guessing which buttons to click.

**Why it exists:** Agents that scrape the page break when the layout changes and can misclick. If the page declares its own actions with a description and an input schema, the site decides what an agent may do, and the code behind the tool is the same code the buttons use.

**Analogy:** A vending machine with labelled buttons instead of a shop counter: the machine says exactly what it offers, and the customer (agent) presses a button instead of improvising.

**Gotchas:**
- It is an early proposal and the API has changed repeatedly (methods removed, navigator.modelContext moved to document.modelContext). Treat code written today as likely to need updates, and feature-detect.
- Where it is not supported there is no modelContext object, so calling it throws TypeError. Always check first, and keep the normal UI working without it.
- A tool runs with the visitor's session, so a tool that changes data (buy, delete) needs the same authorization checks as a button, and a confirmation step. Mark read-only tools with annotations.
- Tool descriptions and returned text are read by a model. Content from other users or third parties in a result can contain instructions (prompt injection), so treat it as untrusted.
- Tools exist only while the page is open and the registering code has run. A client-rendered page that has not hydrated has not registered anything yet.

**Standard or tool:** WebMCP (W3C Web Machine Learning Community Group draft; Google and Microsoft). A proposal in a W3C community group, not a W3C standard. Chrome only: origin trial since Chrome 149 (developer trial from 146); other browsers have not committed.

### State management (State)

How the running app remembers things: what is typed in a form, which tab is open, who is signed in, and the data fetched from the server. Different kinds of state need different tools.

**Why it exists:** Without a plan, every component keeps its own copy of the data and the screen drifts out of sync. The key idea is that data from the server is a cache of someone else's data, not app state: it can go stale, needs refetching and sharing, and is best handled by a tool built for that.

**Analogy:** A kitchen with three places to keep things: a chopping board for what you are working on right now (local state), a shared pass where every cook can see the orders (global state), and a fridge of ingredients delivered by suppliers that you must check for freshness (server cache).

**Gotchas:**
- Copying server data into a global store (Redux, Zustand) means you now own caching, refetching and invalidation by hand. Use a server-cache library (TanStack Query, SWR, RSC) for fetched data and keep the store for genuinely client-only state.
- Stale data: a cached list that is never invalidated after a mutation shows old values until a refresh. Invalidate or update the query after every write.
- Putting everything in one global store re-renders large parts of the tree on each change, which shows up as poor INP. Keep state as local as possible and select narrow slices.
- State that must survive a reload (cart, draft) needs storage or the server; in-memory state is gone on refresh. Reading storage during server rendering fails with 'window is not defined' or causes hydration mismatches.

**Standard or tool:** Pattern and library family (React state/context, Redux, Zustand, signals, TanStack Query, SWR, RSC). Not a web standard. Signals are being explored for JavaScript itself (a TC39 proposal, not yet part of the language).

### Cookies

Tiny pieces of text the server asks the browser to keep and send back with every request to that site. They are the standard way to remember who is signed in.

**Why it exists:** HTTP forgets each request, so the server needs a way to recognise a returning browser. A cookie rides along automatically with every request, which makes it ideal for session ids, and the HttpOnly flag hides it from JavaScript so scripts cannot steal it.

**Analogy:** A wristband at a festival: staff glance at it at every gate, you never have to show your ticket again, and you cannot take it off and hand it to a script.

**As a choice:** Small named strings set by the server (or by script) that the browser automatically sends back with every request to that site.

Pros:
- Sent automatically, so the server sees the session with no extra code
- HttpOnly hides them from JavaScript, defending against token theft
- Work in server rendering, middleware and the edge
- Expiry, scope and security flags are built in

Cons:
- About 4 KB each, and added to every request
- Easy to misconfigure (SameSite, Secure, Domain)
- Third-party use is restricted or blocked in most browsers
- Open to CSRF if used without extra protection

**Best for:** Session ids and auth tokens that the server needs on every request.

**Gotchas:**
- Cookies are sent with every request to their domain, including images and scripts. A big cookie slows every request, and some servers answer 431 Request Header Fields Too Large or 400 when headers grow too large. Keep them small.
- A cookie that is not HttpOnly can be read by any script on the page, so an XSS bug exposes it. Session cookies should be HttpOnly, Secure and SameSite.
- Browsers reject a cookie with SameSite=None unless it is also Secure (console warning: 'Cookie rejected because it has SameSite=None but not Secure'). Third-party contexts such as embeds may still be blocked.
- Safari blocks third-party cookies by default and Firefox partitions them per site. Chrome has kept them available (Google dropped its plan to phase them out in 2025), but do not build on them; use first-party cookies, CHIPS partitioned cookies, or explicit APIs.
- SameSite=Lax means a cookie is not sent on cross-site POSTs or fetches, so a login that works on your domain can seem broken when called from another site. CSRF protection still needs tokens or checks beyond SameSite.

**Standard or tool:** Cookies (RFC 6265bis, HTTP State Management) and CHIPS. Mature and universal. Third-party cookie behaviour differs by browser and has changed repeatedly; CHIPS (Partitioned) is supported in Chromium and Firefox 141+; Safari support is recent and inconsistent, so test it.

### localStorage

A simple key and value store in the browser that keeps text until you delete it, even after the browser closes. It is easy to use, but every read and write briefly pauses the page, and any script on the page can read it.

**Why it exists:** Apps often need to remember small preferences (theme, last tab, a draft) without a server round trip. localStorage gives every site a few megabytes of persistent string storage with a two-line API.

**Analogy:** A sticky note on your own fridge: quick to write, stays for months, but anyone who walks into your kitchen can read it, so no passwords.

**As a choice:** A synchronous string key and value store, scoped to the origin, that persists until cleared.

Pros:
- Trivial API, supported everywhere
- Persists across restarts
- Tabs can react to changes through the storage event
- Never sent over the network

Cons:
- Synchronous, blocks the main thread
- Strings only, about 5 MB per origin
- Readable by any script, so unsafe for tokens
- Unavailable on the server and in workers

**Best for:** Small non-sensitive preferences such as theme or last-used filters.

**Gotchas:**
- Never store tokens or secrets here: any script on the page (including an XSS payload or a compromised third-party tag) can read it. Use HttpOnly cookies for sessions.
- It is synchronous, so large reads and writes block the main thread and hurt INP. Keep values small.
- setItem can throw QuotaExceededError (about 5 MB per origin) or SecurityError when storage is blocked. Always wrap it in try/catch.
- Values are strings only: storing an object without JSON.stringify saves '[object Object]'.
- It does not exist during server rendering ('localStorage is not defined'). Read it in an effect after hydration to avoid mismatches. Safari can clear script-writable storage for sites the user has not interacted with for 7 days.

**Standard or tool:** Web Storage (WHATWG HTML). Baseline: supported everywhere for over a decade. Origin-scoped, no expiry.

### sessionStorage

Like localStorage, but each browser tab gets its own private copy that disappears when the tab is closed. Good for short-lived, per-tab data.

**Why it exists:** Some data should not leak between tabs or outlive the visit: a multi-step form in progress, a scroll position, a one-time redirect target. sessionStorage gives each tab its own scratch space with the same simple API.

**Analogy:** A paper pad on your desk for one meeting: your notes stay with you through the meeting, a colleague in another meeting has their own pad, and the pad is thrown away when you leave.

**As a choice:** The same API as localStorage, but scoped to one tab and cleared when the tab closes.

Pros:
- Isolated per tab, so two tabs never overwrite each other
- Cleans itself up when the tab closes
- Same simple API as localStorage
- Never sent over the network

Cons:
- Lost when the tab closes, and not shared across tabs
- Synchronous, strings only, about 5 MB
- Readable by any script on the page
- Unavailable on the server and in workers

**Best for:** Draft form data, wizard steps and one-off flags that belong to a single tab.

**Gotchas:**
- It is per tab, not per site: opening a link in a new tab gives an empty store (a tab opened with window.open may start with a copy). Do not use it for data other tabs need.
- Anything stored is readable by any script on the page, so it has the same XSS exposure as localStorage. No tokens.
- It survives a reload and back/forward in the same tab, but is cleared when the tab or window closes, and browsers may restore it with 'reopen closed tab'.
- Same limits as localStorage: strings only, about 5 MB, synchronous, QuotaExceededError on overflow, and not available during server rendering.

**Standard or tool:** Web Storage (WHATWG HTML). Baseline: supported everywhere. Scoped to origin and top-level browsing context (tab).

### IndexedDB

A real database inside the browser. It stores large amounts of structured data and files, asynchronously, so it does not freeze the page. The raw API is clunky, so most apps use a small wrapper library.

**Why it exists:** localStorage is too small and too blocking for offline apps, large caches or drafts with attachments. IndexedDB offers indexed queries, transactions and a quota that is a share of free disk space, and works in web workers.

**Analogy:** A filing cabinet in the back office with labelled drawers and an index card system: far more room than a sticky note, and you ask a clerk to fetch things instead of stopping everything to look.

**As a choice:** An asynchronous, transactional object database in the browser that holds structured data, files and blobs.

Pros:
- Large capacity, a share of free disk
- Asynchronous, so it does not block the main thread
- Indexes and transactions for real queries
- Works in web workers and service workers

Cons:
- Verbose raw API; most teams need a wrapper such as idb or Dexie
- Versioned schema migrations need care
- Data can be evicted unless persistence is granted
- Still readable by page scripts

**Best for:** Offline-first apps, large client caches and drafts with attachments.

**Gotchas:**
- The raw API is event-based and verbose. Use idb or Dexie rather than hand-written request callbacks.
- Schema changes only happen in the upgrade handler when the version number rises. If another tab holds the old version open, the upgrade is blocked until it closes (handle the 'blocked' and 'versionchange' events).
- A transaction auto-commits when the event loop has nothing left to do for it, so awaiting a fetch() in the middle of one ends it with 'TransactionInactiveError'.
- Quota is a share of free disk, but the browser can evict data under storage pressure unless you request navigator.storage.persist(). Safari may also clear script-writable storage after 7 days without user interaction. Writes can fail with QuotaExceededError, and private browsing modes may restrict it.
- Anything stored is readable by scripts on the page, so keep tokens out of it.

**Standard or tool:** IndexedDB 3.0 (W3C). Baseline: supported everywhere. Good for offline-first apps; the Storage Standard governs quota and persistence.

### Cache API and Service Workers (Cache API)

A browser store for whole HTTP requests and responses, controlled by a service worker. It lets a site serve files and API replies instantly or even offline, using strategies like 'show the saved copy, then update it'.

**Why it exists:** The normal HTTP cache is controlled by headers and the browser. The Cache API lets your own code decide, per request, whether to answer from storage or the network, which is what makes offline pages, instant repeat visits and installable apps possible.

**Analogy:** A concierge who keeps copies of the pages you read most. Ask for one and they hand you the copy at once, then quietly check whether a newer edition has arrived.

**As a choice:** Stores request and response pairs under your control, usually from a service worker, so pages and data can be served from storage.

Pros:
- Enables offline pages and instant repeat visits
- Per-request strategies: cache first, network first, stale-while-revalidate
- Large capacity shared with other origin storage
- Workbox makes common patterns short

Cons:
- Needs a service worker, HTTPS and careful update handling
- No automatic expiry; you manage size and versions
- GET responses only
- Stale or broken workers are painful to roll back

**Best for:** Offline support and instant loads of static assets and rarely changing data.

**Gotchas:**
- A response body can be read only once. Forgetting res.clone() before cache.put() throws 'TypeError: Response body is already used'.
- A buggy service worker can serve stale or broken pages for a long time and is hard to evict. Version your cache names, delete old ones on activate, and test the update path (skipWaiting and clients.claim need care).
- Service workers need HTTPS (localhost is allowed), otherwise registration fails with a SecurityError.
- Cache API stores only GET responses and never expires entries by itself, so you must limit its size. Workbox adds expiration plugins and ready-made strategies.
- Cached private API responses can leak between users on a shared device. Do not cache authenticated data without clearing it on sign-out.

**Standard or tool:** Service Workers and Cache API (W3C Service Workers, WHATWG Fetch/Storage). Baseline: supported in all current browsers. Workbox (Google) is the common helper library.

### Virtualized lists (Virtual lists)

A technique for long lists: only the rows currently on screen (plus a few spare) exist in the page. Scrolling swaps rows in and out, so ten thousand items cost about as much as twenty.

**Why it exists:** Every DOM node costs memory, style calculation and layout. A list of thousands of rows makes the page slow to open and sluggish to scroll. Windowing keeps the DOM small, and CSS content-visibility: auto offers a lighter option that skips rendering for off-screen content.

**Analogy:** A shop window display: the store holds thousands of items, but only the few that fit in the window are on show, and staff swap them as you walk past.

**Gotchas:**
- Rows that are not in the DOM cannot be found with Ctrl+F, and are invisible to screen readers and agents unless you add roles such as aria-rowcount and aria-rowindex.
- Variable row heights make the scroll bar jump. Measure rows or give a good size estimate, and use contain-intrinsic-size with content-visibility: auto.
- Keyboard focus is lost when the focused row scrolls out and is unmounted. Keep the focused item rendered or restore focus on return.
- Virtualizing short lists adds complexity for no gain. Consider pagination or 'load more' first, which also keeps all items reachable by URL.

**Standard or tool:** Technique plus CSS Containment (content-visibility: auto). Windowing is a library pattern (react-window, TanStack Virtual). content-visibility: auto is in Baseline browsers since 2024.

### Design system

A shared kit of colours, spacing, fonts and ready-made components (buttons, dialogs, menus) so every screen looks and behaves the same. Some kits ship only behaviour and accessibility, leaving the styling to you.

**Why it exists:** Without one, each team rebuilds the same button and modal slightly differently, and each version has its own accessibility bugs. A design system fixes choices once as tokens and components, so changes and fixes spread everywhere.

**Analogy:** A box of standard building bricks and a style guide: any builder can assemble a new room quickly and it still matches the rest of the house.

**Gotchas:**
- Wrapping a native element badly (a div styled as a button) loses keyboard support and semantics. Start from native elements or a headless library such as Radix or React Aria that handles focus and ARIA for you.
- Component libraries can inflate the JavaScript bundle if you import the whole package. Check that the library supports tree shaking and import only what you use.
- Tokens drift when designers and developers keep separate copies. Generate both from one source, and check contrast ratios in every theme (dark mode often breaks them).
- Upgrading a shared library is a breaking change for every team. Version it, document changes, and keep deprecated props working for a while.

**Standard or tool:** Practice with library families (Radix, React Aria, shadcn/ui, Material, web components). Not a web standard. CSS custom properties and the Design Tokens Community Group format (first stable version 2025.10; a community spec, not a W3C standard) give a portable base.

### ARIA and focus management (ARIA + focus)

ARIA adds extra labels so assistive technology knows what custom widgets are. Focus management controls where the keyboard cursor goes, for example into a dialog when it opens and back to the button when it closes.

**Why it exists:** Browsers build an accessibility tree from your HTML, and screen readers and AI agents read that tree. Native elements fill it in for free; custom widgets need ARIA to describe them, and keyboard users need focus to move sensibly. The first rule of ARIA is to use a native element when one exists.

**Analogy:** Signs and a guide in a building: native doors are labelled automatically, a custom hatch needs a sign saying what it is, and the guide walks you to the right room and back out again.

**Gotchas:**
- No ARIA is better than bad ARIA. role="button" on a div gives it the label but not Enter and Space key handling or focusability; use a real <button>.
- Removing the focus outline (outline: none) with no replacement makes the page unusable by keyboard. Style :focus-visible instead.
- Hiding content with aria-hidden="true" on something focusable creates a control that keyboard users can reach but screen readers cannot describe. Use inert or the hidden attribute to take things out of both.
- Custom modals must trap focus, close on Escape and return focus to the opener; a missing aria-label or accessible name triggers axe errors such as 'Buttons must have discernible text'.
- Single-page route changes do not move focus or announce the new page. Move focus to the new heading or announce the title change.

**Standard or tool:** WAI-ARIA 1.2 (W3C), ARIA Authoring Practices, HTML dialog and inert. ARIA 1.2 is a W3C Recommendation; ARIA 1.3 is in draft. The dialog element and inert attribute are Baseline.
