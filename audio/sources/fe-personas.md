# Frontend: Who is visiting

> Audio id: `fe-personas`. Save the NotebookLM audio as `audio/fe-personas.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the same page is visited by people, search crawlers, attack bots and AI agents, and each takes a different path through it.

## Who is visiting

The same page is visited by people, search crawlers, attack bots and AI agents, and each takes a different path through it.

### Human visitor (Human)

A person with a browser. Their visit is the full journey: look up the site, pass the edge, download the page, build it on screen, and run its JavaScript until it responds to clicks.

**Why it exists:** Most pages are designed for this visitor, so the full path matters: DNS, the CDN, rendering, hydration and the JavaScript runtime. Every slow or broken step shows up as a person waiting, a blank screen or a button that does nothing.

**Analogy:** A customer walking into a shop: they find the address, get past the door, see the shelves, and expect the tills to work as soon as they reach them.

**Gotchas:**
- A person can be on a slow phone, a metered connection or a screen reader. Test on a throttled mid-range phone, not only your fast laptop, or you will miss slow LCP and INP problems.
- A page that looks ready but ignores taps means hydration has not finished yet. Visitors respond with repeated clicks (rage clicks), which show up in RUM data as poor INP.
- Cached copies are shared: a personalized page cached by the CDN can show one visitor's data to another. Mark personal responses Cache-Control: private or no-store.
- A 5xx or 429 from the edge is seen by a person as a blank or error page. Give users a useful error page and a retry, not a raw gateway message.

**Standard or tool:** HTTP and the browser navigation model (Fetch, HTML Standard). Stable web standards. What differs between visits is the device, network and cache state, not the protocol.

### Search crawler (SEO bot) (SEO bot)

A program such as Googlebot that fetches your pages so a search engine can index them. It reads robots.txt and sitemap.xml first, then the HTML and its metadata.

**Why it exists:** If a crawler cannot read your content, the page does not rank. Google renders JavaScript in a separate, deferred queue, and many other crawlers and link-preview bots never run it, so pure client-side rendering can leave them with an empty page.

**Analogy:** A librarian cataloguing books from their covers and contents pages: if the book arrives as blank pages that only fill in later, it may be filed wrongly or not at all.

**Gotchas:**
- A User-Agent string proves nothing: scrapers copy it. Verify with reverse and forward DNS, or the engine's published IP ranges, before giving a bot special treatment at the WAF.
- Client-side-rendered pages arrive as an empty shell. Google can render them later in a deferred queue, but many other crawlers and link-preview bots do not run JavaScript at all.
- Blocking a bot with the WAF (403) or a rate limit (429 or 503) for long makes the search engine crawl you less and can drop pages from the index. Allow verified crawlers.
- A soft 404 (a 200 response that says 'not found') or a 5xx on a page tells the crawler the page is gone or unhealthy. Return the correct status code.
- Do not serve crawlers different content from users (cloaking). Serve the same content and fix rendering instead.

**Standard or tool:** robots.txt (RFC 9309), sitemaps.org protocol, search-engine crawler docs. RFC 9309 is a standard. How each engine crawls and renders JavaScript is vendor behaviour that changes, so check current docs.

### Attack bot (DDoS flood) (Attack bot)

A malicious program, often thousands of machines at once, that sends huge numbers of requests to knock a site offline. It is stopped at the edge before it reaches your servers.

**Why it exists:** Your origin servers can handle a limited number of requests. A flood is cheapest to handle at the CDN, WAF and rate limiter: they answer with 429 or 403, and cacheable pages are served from the edge cache without touching your app.

**Analogy:** A mob trying to enter a shop through one door: the doorman turns most people away, and a sign in the window answers the common questions so nobody needs to go inside.

**Gotchas:**
- Cache hits protect you only for cacheable URLs. Search, login, checkout and API routes skip the cache, so they need the strictest rate limits.
- A cache-busting query string (/?x=1, /?x=2) gives every request a different cache key and bypasses the cache. Ignore unknown query parameters in the cache key.
- Rate limiting by IP alone blocks whole offices and mobile carriers sharing one address (429 for innocent users) while a botnet spreads across thousands of IPs. Combine with other signals.
- Volumetric network attacks (layers 3 and 4) are absorbed by the CDN and DDoS protection, not by your application code. A 503 from the origin means the attack got through.

**Standard or tool:** HTTP 429 and Retry-After (RFC 6585, RFC 9110), CDN/WAF rate rules. The status codes are standards. Bot scoring, challenges and rate-rule syntax are vendor-specific.

### Browser AI agent (AI agent)

An AI assistant that operates websites for a person: booking, searching, filling forms. It prefers clear signals (llms.txt, the accessibility tree, declared tools) over guessing from raw HTML.

**Why it exists:** Agents that scrape the DOM break when a class name changes. Pages that are well labelled for assistive technology, and that declare tools an agent can call, give them a stable way to act, and give you control over what they do.

**Analogy:** A new assistant at your desk: given a labelled form and a list of things they are allowed to do, they work reliably; given a messy screen to figure out, they misclick.

**Gotchas:**
- Agents that only fetch HTML do not run JavaScript. A client-rendered page looks empty to them, while an agent driving a real browser sees it.
- Unlabelled icon buttons and div-based controls are invisible or ambiguous in the accessibility tree. What helps screen reader users helps agents too.
- Aggressive bot rules return 403 or 429 to legitimate agents. Decide which agent identities you allow, and rate-limit rather than block when unsure.
- Page text is untrusted input to an agent: hidden instructions in a page (prompt injection) can try to steer it. Never let an agent perform destructive actions without user confirmation.

**Standard or tool:** Accessibility tree (ARIA), llms.txt, WebMCP. ARIA is a W3C standard. llms.txt and WebMCP are proposals: no agent platform is guaranteed to use them.
