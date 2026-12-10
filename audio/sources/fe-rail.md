# Frontend: Cross-cutting

> Audio id: `fe-rail`. Save the NotebookLM audio as `audio/fe-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on things you measure and design for across every band.

## Cross-cutting

Things you measure and design for across every band.

### Core Web Vitals (Web Vitals)

Google's three measures of how a page feels to real visitors: how fast the main content appears (LCP), how quickly it reacts to taps and clicks (INP), and whether it jumps around while loading (CLS).

**Why it exists:** 'Fast' is vague. These three numbers turn loading, responsiveness and visual stability into things you can measure from real users, track over time and fix. Scores are judged at the 75th percentile of visits, so the slower quarter of your visitors decides the result. Google uses them as a ranking signal, though content relevance matters more.

**Analogy:** A restaurant review with three scores: how long until your food arrives, how fast the staff respond when you ask for something, and whether the table keeps moving while you eat.

**Gotchas:**
- Lab tools (Lighthouse) and field data (Chrome UX Report, your own RUM) disagree because real devices and networks are slower. Pass/fail is judged on field data at the 75th percentile.
- INP replaced First Input Delay as a Core Web Vital in March 2024. It reports roughly the slowest interaction of the visit (ignoring rare outliers), so one long task on a click can fail the whole page, and FID-based advice is out of date.
- A lazy-loaded hero image delays LCP, and images or ads without reserved width and height cause layout shift (CLS). Reserve space and never lazy-load the largest above-the-fold image.
- LCP and INP can be measured in all major browsers (Safari since 26.2), but CLS only in Chromium. Google's own field data (CrUX) comes from Chrome users only.
- A page that passes in a quick test can still fail in the field because of third-party tags, consent banners and slow phones. Measure on real devices.

**Standard or tool:** Core Web Vitals (Google, measured via Chrome UX Report). Not a W3C standard. Built on the W3C Performance Timeline APIs. Thresholds (good / poor): LCP 2.5 s / 4 s, INP 200 ms / 500 ms, CLS 0.1 / 0.25, at the 75th percentile.

### Real User Monitoring and observability (RUM)

Collecting performance numbers and errors from real visitors' browsers, so you see what users actually experience, on their phones and networks, instead of only what your own computer shows.

**Why it exists:** Your laptop on fast Wi-Fi hides the problems of a mid-range phone on 4G. RUM sends back vitals, JavaScript errors and traces so you can spot regressions after a release, find the slow pages, and link a front-end failure to the back-end request behind it.

**Analogy:** Customer feedback cards from every table instead of the owner tasting the food alone in the kitchen.

**Gotchas:**
- Sending data in unload handlers is unreliable. Send on visibilitychange (hidden) with navigator.sendBeacon or fetch with keepalive: true, so reports survive the tab closing.
- Minified stack traces are useless without source maps. Upload them to your error tracker (and keep them private, not on the public CDN if the source is sensitive).
- Ad blockers and privacy tools often block third-party monitoring domains, so data is biased. Sending to your own domain (first-party) loses less.
- Collecting everything is costly and can capture personal data. Sample, strip query strings and form values, and follow your consent rules.
- Averages hide the tail. Look at percentiles (p75, p95), not means.

**Standard or tool:** W3C Performance APIs (PerformanceObserver, Beacon, Long Animation Frames) and OpenTelemetry for the browser. PerformanceObserver and Beacon are widely supported; Long Animation Frames is Chromium-only. OpenTelemetry browser/JS instrumentation is less mature than its server SDKs.

### Analytics

Counting what visitors do: which pages they view, what they click and where they drop out. It needs their consent in many regions, and it should never slow the page down.

**Why it exists:** Teams need evidence to decide what to build and fix. Analytics provides page views, events and funnels, but it adds third-party scripts and handles personal data, so consent rules, ad blockers and performance cost all shape how it is done.

**Analogy:** A shop counter clicking tally counters as customers enter and pick things up, but only if customers have agreed to be counted.

**Gotchas:**
- In the EU and UK, non-essential analytics cookies and storage generally need prior opt-in consent (GDPR, ePrivacy). Loading the tag before consent is a common compliance failure; seek legal advice for your case.
- Ad blockers and browser tracking protection block many analytics domains, so numbers undercount. Server-side tagging or first-party endpoints recover some data but do not remove the consent duty.
- Tag managers make it easy for anyone to add scripts, and each tag costs main-thread time, hurting INP. Audit tags regularly and load them with async or defer, after the page is interactive.
- Single-page apps do not reload on navigation, so page views are missed unless you send them on route changes.
- Sending personal data (email in a URL, form values) into analytics breaks privacy rules. Strip it before it is sent.

**Standard or tool:** Practice and vendor tools (GA4, Plausible, PostHog, server-side tagging), Beacon API. Not a web standard. Privacy law (GDPR, ePrivacy, CCPA) and browser tracking protections define what is allowed.

### Accessibility

Making the site usable by everyone: people using screen readers, keyboards only, voice control, zoom or captions. The usual target is WCAG 2.2 level AA, and in many places it is also a legal duty.

**Why it exists:** Many visitors cannot use a mouse or see the screen, and everyone benefits from clear labels and keyboard support. In the EU, the European Accessibility Act has applied to many consumer-facing services since June 2025, and other laws (ADA in the US) are enforced through lawsuits.

**Analogy:** Building a shop with ramps, clear signs and a doorbell as well as steps: the ramp is for wheelchair users, and parents with prams and delivery staff use it too.

**Gotchas:**
- Automated tools such as axe and Lighthouse catch only part of the problems (commonly cited as roughly 30 to 50 percent). A page can score 100 and still be unusable by keyboard; manual testing is required.
- Colour contrast failures are the most common finding: normal text needs at least 4.5 to 1 against its background, large text 3 to 1.
- Images need meaningful alt text (or alt="" when decorative), and form fields need visible labels. Missing ones show up in axe as 'Images must have alternate text' and 'Form elements must have labels'.
- WCAG 2.2 added requirements such as minimum target size (24 by 24 CSS pixels), focus not obscured and accessible authentication. Check them when upgrading from 2.1.
- Accessibility overlay widgets that promise instant compliance do not fix the underlying code and have been the subject of legal action. Fix the markup.

**Standard or tool:** WCAG 2.2 (W3C). W3C Recommendation since October 2023; AA is the common legal benchmark. The EU's EN 301 549 references WCAG, and the European Accessibility Act has applied since 28 June 2025.

### Agent readiness (Agent ready)

Making a site easy for AI agents to read and use: clean semantic HTML, a good accessibility tree, stable labels, a llms.txt summary, structured data and, experimentally, tools the page declares for agents. Most of this is still emerging.

**Why it exists:** Agents browse by reading page text and the accessibility tree, or by fetching HTML. Sites that are semantic, labelled and structured are easier for them to understand and operate, and these are the same things that help screen reader users and search engines. Crawler rules in robots.txt also decide which AI crawlers may read the content.

**Analogy:** Putting clear signs, a staffed information desk and a printed menu in a shop so a visitor who has never been there, human or robot, can find things and place an order.

**Gotchas:**
- llms.txt is a community proposal, not a standard, and there is no firm evidence that major AI systems use it. Treat it as low-cost documentation, not as a ranking lever.
- WebMCP (page-declared tools for agents) is an early proposal under incubation, with limited browser support. Do not depend on it, and keep the normal UI fully working.
- Agents that only fetch HTML see an empty page on client-rendered sites. Server-rendered content, descriptive link text and labelled controls work for both agents and screen readers.
- Blocking AI crawlers in robots.txt is a request, not enforcement; crawlers that ignore it need WAF or bot rules. Blocking also stops legitimate agent use, so decide per bot.
- CAPTCHAs, hover-only menus and unlabeled icon buttons stop agents just as they stop assistive technology users.

**Standard or tool:** Emerging practices: semantic HTML and ARIA, schema.org JSON-LD, llms.txt, WebMCP. Mixed maturity: semantic HTML, ARIA and JSON-LD are standards; llms.txt is a proposal; WebMCP is an early proposal.
