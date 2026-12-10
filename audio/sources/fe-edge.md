# Frontend: Edge, delivery and security

> Audio id: `fe-edge`. Save the NotebookLM audio as `audio/fe-edge.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on servers close to the visitor: they find the site, block bad traffic, serve cached files and add security rules before anything reaches your app.

## Edge, delivery and security

Servers close to the visitor: they find the site, block bad traffic, serve cached files and add security rules before anything reaches your app.

**Warnings the page shows for some combinations:**
- Pre-built pages are the same for every visitor. Personalize in edge middleware or in the browser after load, and never bake private data into a cached page.
- Floods are stopped at the edge: rate limits and bot rules return 429 or 403, and cached pages are served without touching your servers. Uncacheable routes (search, login, APIs) need the tightest limits.

### DNS lookup (browser view) (DNS)

Before the browser can ask for a page, it turns www.example.com into an IP address by asking a DNS resolver. For a CDN-backed site, the answer points to the CDN, not to your server.

**Why it exists:** Networks route by IP address, not by name. DNS lets you move servers without changing the site name, and lets a CDN return the nearest edge address. The answer is cached for its TTL (time to live), so most visits skip the lookup.

**Analogy:** Looking up a shop's address in a phone book before you drive there. You write the address down, and only look it up again when the note gets old.

**Gotchas:**
- DNS_PROBE_FINISHED_NXDOMAIN or ERR_NAME_NOT_RESOLVED means the name does not exist or the lookup failed. Often a typo, an expired domain or a record not yet created.
- Changing a record is not instant: resolvers and browsers keep the old answer until its TTL expires. Lower the TTL before a planned move.
- A CNAME cannot sit at the zone apex (example.com). Use your DNS provider's ALIAS or ANAME record, or CNAME flattening.
- DNS over HTTPS in the browser can bypass your company or network resolver, so internal names may stop resolving until policy is set.
- Add <link rel="dns-prefetch"> or preconnect for third-party hosts you know you will need, to move their lookup earlier.

**Standard or tool:** DNS (RFC 1034/1035), DNS over HTTPS (RFC 8484). Stable standards. Whether a browser uses DoH by default depends on browser, region and settings.

### WAF and rate limiter (WAF)

A filter at the edge that blocks known-bad traffic and slows down floods. It checks each request against bot rules, IP reputation and per-client request limits before the page is served.

**Why it exists:** Bad requests are cheapest to refuse early, before they use your servers. A WAF applies rules (known attack patterns, bad IPs, bot scores) and rate limits so a few abusers cannot take the site away from everyone else.

**Analogy:** A doorman with a list: he turns away known troublemakers, and caps how many times one person can come back in a minute.

**Gotchas:**
- 403 Forbidden means the rule refuses this client outright, and 429 Too Many Requests means slow down and try later. A 429 should carry a Retry-After header so well-behaved clients know when to return.
- False positives block real people: shared office or mobile carrier IPs trip IP-based limits, and VPN users may be flagged. Start rules in count or log mode before blocking.
- Blocking verified search crawlers or AI agents by accident removes you from search results. Allow-list verified bots, and review bot-rule logs regularly.
- A WAF only sees traffic that goes through it. If attackers can reach your origin IP directly, they bypass it, so restrict the origin to accept only CDN traffic.

**Standard or tool:** HTTP 403 and 429 with Retry-After (RFC 9110, RFC 6585); WAF products. Status codes are standards. Rule languages and bot scoring are vendor-specific, and OWASP publishes the Core Rule Set many WAFs build on.

### CDN and edge cache (CDN)

A network of servers around the world that keeps copies of your files and serves them from the one nearest the visitor. Your origin server is only asked when the CDN does not have a fresh copy.

**Why it exists:** Distance adds delay, and every request that reaches your origin costs capacity. A CDN serves hashed JavaScript, CSS, images and even whole pages from cache, and the Cache-Control header tells it and the browser how long a copy stays fresh.

**Analogy:** Neighbourhood branches of a library holding popular books: you borrow from the nearest one, and the central library is only visited for rare titles.

**Gotchas:**
- Caching an HTML page that includes a user's name or cart in a shared cache can show one person's data to another. Cache only content that is the same for everyone, or vary the cache key deliberately.
- The cache key decides what counts as the same request. Too many query parameters or cookies in it gives a low hit rate, and too few serves the wrong variant.
- Without cache busting (hashed file names), users see old JavaScript for hours after a deploy, or a purge is needed. Hash assets and keep HTML short-lived.
- 502 or 504 from the CDN means it could not reach or wait for the origin. stale-if-error lets it serve an old copy instead of an error page.
- s-maxage applies to shared caches such as CDNs only, while max-age applies to the browser as well, so they can be set separately.

**Standard or tool:** HTTP caching (RFC 9111), stale-while-revalidate and stale-if-error (RFC 5861), immutable (RFC 8246). Stable specifications. CDN features such as cache keys, purge APIs and tiered caching are vendor-specific.

### Edge middleware (Middleware)

Small pieces of code that run at the CDN edge, before the page is served. They can redirect, rewrite a URL, check a login cookie or pick an A/B test bucket in a few milliseconds.

**Why it exists:** Some decisions need to happen per request but should not wait for a trip to your origin. Running them at the edge keeps them fast and lets cached pages stay shared while still handling redirects, access checks and experiments.

**Analogy:** A receptionist at the building entrance who checks your badge and points you to the right floor before you reach any office.

**Gotchas:**
- Edge runtimes have limits: little CPU time, small code size and often no full Node.js APIs. A slow or throwing middleware adds latency or a 500 to every matched request.
- A matcher that is too broad runs the code on every asset request. Match only the paths that need it.
- Redirect loops (ERR_TOO_MANY_REDIRECTS) happen when the middleware redirects to a URL that it also matches, such as /login requiring a session.
- Check a session cookie only for cheap decisions. Real authorization still belongs on the server that returns the data.

**Standard or tool:** Platform feature (Next.js Proxy, formerly Middleware; CloudFront Functions and Lambda@Edge; Cloudflare Workers; Netlify Edge Functions). Not a web standard: each CDN or framework defines its own API. Many use Web-standard Request and Response objects.

### A/B tests and feature flags (A/B + flags)

Switches that show different versions of a page to different visitors, or turn a new feature on for some people first. A cookie remembers which group you are in.

**Why it exists:** You want to test changes on a small share of users, and ship unfinished features safely and switch them off without a deploy. Deciding at the edge, before the page is sent, avoids showing the wrong version and then swapping it (flicker).

**Analogy:** A restaurant trying two menus on different tables on the same night, and noting which one sells better. Each table keeps its menu for the whole meal.

**Gotchas:**
- Flicker: if the page renders the default and JavaScript swaps in the variant later, users see a flash and layout shift (CLS). Decide before sending the HTML.
- A/B variants cached under the same URL show one person's variant to everyone. Include the bucket in the cache key, or vary on it, and keep the number of variants small.
- Without a stable key (cookie or user id), a visitor can be re-bucketed on each request, and test results are meaningless.
- Leaving old flags in the code makes it hard to read and test. Remove a flag once the rollout is complete.
- Bucketing cookies that identify people may need consent under privacy law in some regions.

**Standard or tool:** OpenFeature (CNCF) plus vendor flag services and experimentation tools. OpenFeature is an open vendor-neutral specification with SDKs for many languages. The A/B testing method itself is statistics, not a web standard.

### Session cookies (Session)

After sign-in, the server gives the browser a cookie that identifies the session, and the browser sends it back with every request. Cookie flags decide who can read or send it.

**Why it exists:** HTTP has no memory, so each request needs to prove who it is from. A cookie set with the right flags is sent automatically and can be hidden from JavaScript, which keeps it out of reach of injected scripts, unlike a token kept in localStorage.

**Analogy:** A wristband at a festival: you get it at the gate, staff check it at every entrance without asking again, and a good one cannot be slipped off and copied.

**Gotchas:**
- Tokens in localStorage can be read by any script that runs on your page, so one XSS bug leaks every session. An HttpOnly cookie cannot be read that way.
- SameSite=None without Secure is rejected by the browser, and the console says the cookie was blocked. Third-party contexts also face browser tracking protections.
- Cookies are sent automatically, so cross-site requests can ride on them (CSRF). SameSite=Lax helps, but state-changing endpoints should also check an anti-CSRF token or Origin header.
- Cookies over about 4 KB per cookie are dropped, and all cookies go with every request. Store an id, not session data.
- Rotate the session id on sign-in, and invalidate it on the server at sign-out. Deleting the cookie in the browser does not end a stolen session.

**Standard or tool:** HTTP cookies (RFC 6265bis), SameSite, cookie prefixes. Cookies are long standing. Only Chromium browsers treat a cookie with no SameSite attribute as Lax; Firefox and Safari do not, so always set SameSite explicitly. Cookie prefixes work in all current browsers. RFC 6265bis is approved but not yet published as an RFC.

### Security headers and CORS (Sec headers)

Instructions your server sends with each page that tell the browser what is allowed: which scripts may run, to use only HTTPS, whether the page may be framed, and which other sites may call your API.

**Why it exists:** Browsers trust a page by default. If an attacker injects a script, tricks someone into clicking inside a hidden frame, or sends requests from another site, these headers limit the damage and make whole classes of attack fail.

**Analogy:** House rules posted at the door: who may come in, which rooms are off limits, and that the front door must always be locked.

**Gotchas:**
- A strict CSP blocks inline scripts and unlisted hosts. The console shows 'Refused to execute inline script because it violates the following Content Security Policy directive', so use nonces or hashes instead of 'unsafe-inline'.
- CORS errors ('No Access-Control-Allow-Origin header is present') are enforced by the browser, not the server. They are fixed by the API sending the right headers, and curl will not show them.
- Access-Control-Allow-Origin: * cannot be combined with credentials (cookies). Return the exact origin and add Vary: Origin.
- HSTS with a long max-age and preload is very hard to undo. Start with a short max-age and test every subdomain over HTTPS first.
- CORS controls which sites can read responses. It is not authentication, and does not stop requests being sent.

**Standard or tool:** CSP Level 3, HSTS (RFC 6797), Fetch CORS protocol, frame-ancestors, Permissions-Policy. Widely implemented. CSP Level 3 features such as strict-dynamic are well supported in current browsers; some newer headers vary by browser.

### robots.txt

A plain text file at the root of your site that tells well-behaved crawlers which paths they may fetch. It is a polite request, not a lock.

**Why it exists:** Crawlers fetch it before anything else, so it is the place to keep them out of search pages and infinite URL spaces, to save crawl budget, and to point them to your sitemap. It also lets you set separate rules for AI crawlers.

**Analogy:** A sign on a garden gate saying 'please keep off the grass'. Polite visitors obey, but it does not stop anyone determined.

**Gotchas:**
- robots.txt controls crawling, not indexing. A blocked URL can still appear in results if other sites link to it, and crawlers cannot see a noindex tag on a page they are not allowed to fetch. Use a noindex meta tag or X-Robots-Tag header and allow crawling.
- It is not security. The file is public and lists the paths you want hidden, and bad bots ignore it. Protect private pages with authentication.
- Disallow: / on the production site (copied from staging) removes the site from search over time. Check it after every deploy.
- A 5xx response for robots.txt makes major crawlers pause crawling the whole site, while a 404 is treated as no restrictions.
- AI training and AI search crawlers use different user-agent tokens, and compliance is voluntary. Check each vendor's documentation for current names.

**Standard or tool:** Robots Exclusion Protocol (RFC 9309). IETF standard since 2022. Extra lines such as Sitemap are widely honoured, while crawl-delay is ignored by Google.

### sitemap.xml (sitemap)

An XML file listing the pages you want search engines to know about, with the date each last changed. It helps crawlers find pages that links alone would miss.

**Why it exists:** Crawlers follow links, so new, deep or poorly linked pages can be found late. A sitemap tells them what exists and what changed, which matters most on big sites and sites that publish often.

**Analogy:** A table of contents handed to a visitor at the front desk, so they do not have to open every door to find the rooms.

**Gotchas:**
- A sitemap is a hint, not an order: listing a URL does not guarantee it is crawled or indexed. Only list canonical, indexable URLs that return 200.
- Listing URLs that redirect, return 404 or are blocked by robots.txt or noindex wastes crawl budget and gives conflicting signals.
- A lastmod that changes on every build teaches the crawler to ignore it. Update it only when the content really changes.
- More than 50,000 URLs or 50 MB (uncompressed) in one file is rejected. Split into several files and list them in a sitemap index.
- Google ignores the priority and changefreq fields, so skip them.

**Standard or tool:** Sitemaps protocol (sitemaps.org). A de facto standard supported by all major search engines. It is not an IETF or W3C specification.

### llms.txt

A proposed Markdown file at /llms.txt that gives AI tools a short summary of your site and links to clean versions of your key pages. It is a proposal from 2024, not a standard.

**Why it exists:** Language models have limited context, and full HTML pages are noisy. A short curated index with Markdown links lets an agent find the right documentation quickly, without crawling navigation, scripts and ads.

**Analogy:** A one-page cover note for a thick report: short, with pointers to the chapters that matter.

**Gotchas:**
- Adoption is uneven: it is a community proposal, and major AI search providers have not all said they read it. Do not expect ranking or traffic changes from adding it.
- The links should point to pages that really exist as clean Markdown. A 404 on a listed link, or a stale file, misleads agents.
- It does not control access or training use. Use robots.txt and your WAF for that, since llms.txt only offers a summary.
- Everything in it is public. Do not list private or unreleased pages.

**Standard or tool:** llms.txt proposal (llmstxt.org, 2024). A proposal, not a standard: no IETF or W3C specification, and support by AI products varies.
