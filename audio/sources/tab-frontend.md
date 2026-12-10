# Frontend tab: overview

> Audio id: `tab-frontend`. Save the NotebookLM audio as `audio/tab-frontend.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how a page gets built, delivered, rendered and made interactive in the browser, and how each rendering strategy changes what users wait for.

## The Frontend tab at a glance

- **Build and bundle:** Runs once when you deploy, before any visitor arrives: your source code becomes small, cacheable files on the CDN.
- **Who is visiting:** The same page is visited by people, search crawlers, attack bots and AI agents, and each takes a different path through it.
- **Connection and protocols:** Before any page data moves: the browser opens a connection to the edge, encrypts it with TLS, and agrees which version of HTTP to speak over it.
- **Edge, delivery and security:** Servers close to the visitor: they find the site, block bad traffic, serve cached files and add security rules before anything reaches your app.
- **Rendering and loading strategy:** Where the HTML gets built (server, build step or browser) and when each piece of JavaScript is downloaded.
- **Browser rendering engine:** Inside the browser: HTML and CSS are parsed side by side, meet in the render tree, and become pixels. Then JavaScript makes the page interactive.
- **Runtime, UI and state:** The running app: where data is kept, how long lists stay fast, and how people and agents operate the interface.
- **Data and backend bridge:** How the browser talks to your backend for data after the page loads.
- **Cross-cutting:** Things you measure and design for across every band.
- Scenario "Normal visit (CDN cache miss)"
- Scenario "CDN cache hit": ends with 200 OK (served from the CDN edge)
- Scenario "Crawl one page"
- Scenario "Flood → rate limited (429)": ends with 429 Too Many Requests (rate limit)
- Scenario "Known bad bot → blocked (403)": ends with 403 Forbidden (bot rule or IP reputation)
- Scenario "Cache absorbs it (200 from the edge)": ends with 200 OK from the edge cache (your servers never see it)
- Scenario "Agent completes a task"
