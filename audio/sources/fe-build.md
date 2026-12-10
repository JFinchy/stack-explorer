# Frontend: Build and bundle

> Audio id: `fe-build`. Save the NotebookLM audio as `audio/fe-build.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on runs once when you deploy, before any visitor arrives: your source code becomes small, cacheable files on the CDN.

## Build and bundle

Runs once when you deploy, before any visitor arrives: your source code becomes small, cacheable files on the CDN.

### Bundler and compiler (Bundler)

A build tool that turns your source (TypeScript, JSX, many small files) into a few optimized files browsers can run. Vite, esbuild, webpack and Turbopack are common ones.

**Why it exists:** Browsers cannot run TypeScript or JSX, and loading hundreds of small modules is slow. A bundler compiles the code, joins and minifies it, gives each output file a content hash for long caching, and produces the assets the CDN serves.

**Analogy:** A print shop that takes your manuscript, proofreads it, trims it down and bundles it into numbered volumes ready for the shelves.

**Gotchas:**
- A dev server (unbundled modules) and the production build can behave differently. Test the production build (vite preview) before shipping, since bugs may only appear there.
- Importing a package that only works on the server (fs, Node built-ins) fails the build or crashes in the browser with 'Module not found' or 'process is not defined'.
- Source maps published to the public web expose your original code. Upload them to your error tracker and keep them off the CDN.
- Changing a file name or hash without invalidating the HTML that references it gives 404 for scripts in open tabs after a deploy. Keep old assets live for a while after releasing.

**Standard or tool:** ES modules plus tool families (Vite/Rollup/Rolldown, esbuild, webpack, Turbopack). ES modules are a standard. The bundlers are tools, and the ecosystem is changing quickly (Vite 8 replaced esbuild and Rollup with Rolldown in 2026).

### Static vs. dynamic imports (Imports)

How the bundler sees your imports. A normal import joins the same file as the code that uses it, while import() marks a split point, so that code ships as a separate file loaded only when needed.

**Why it exists:** The bundler starts at your entry file and follows every import to build a graph of what depends on what. That graph decides what ships in the first download and what is deferred, so imports are your main tool for controlling bundle size.

**Analogy:** A packing list for a trip: things on the main list go in the suitcase, things marked 'only if it rains' go in a separate bag you fetch on demand.

**Gotchas:**
- A static import of something heavy anywhere in the entry path puts it in the first download, even if you use it on one rare screen. Import it dynamically there.
- 'Failed to fetch dynamically imported module' (404) happens when a new deploy removed the old hashed chunk but an open tab still asks for it. Retry, or reload the page.
- Circular imports can leave a value undefined when first used. They also stop the bundler from splitting cleanly.
- Dynamic imports with a computed path (import(name)) force the bundler to include every possible match, or fail, because it cannot see the target at build time.

**Standard or tool:** ECMAScript modules: import and import(). Both are part of the language standard and supported in all current browsers. Chunking behaviour is up to the bundler.

### Tree shaking

The bundler leaves out code that nothing uses, so unused parts of a library never reach the visitor.

**Why it exists:** Libraries export far more than any app uses. Because ES module imports and exports can be analysed without running the code, the bundler can safely remove the unused ones, which shrinks the download and the parse and run time on the main thread.

**Analogy:** Shaking a tree so the dead leaves fall off before you carry the branches home.

**Gotchas:**
- Importing from a CommonJS package (require, module.exports) or a barrel file that re-exports everything can defeat tree shaking, and a whole library ends up in the bundle.
- A wrong sideEffects: false removes code that must run (a polyfill, a CSS import), and the page then breaks only in the production build.
- Top-level code that runs on import (registering something, reading window) counts as a side effect, so the bundler must keep it.
- Check the real result with a bundle analyzer. A single import of a large library can add hundreds of kilobytes to the entry chunk without any warning.

**Standard or tool:** ES module static structure, bundler optimization, package.json sideEffects. ES modules make it possible. The sideEffects field is a bundler convention (webpack, Rollup, Vite, esbuild all read it), not a formal standard.

### Route-based splitting (Route split)

Each page (route) of the app gets its own JavaScript file. A visitor downloads the code for the page they open, not for the whole site.

**Why it exists:** One bundle for the whole app makes the first page wait for code it will never use. Routes are natural boundaries: people visit one at a time, so each can be loaded lazily with a dynamic import, or by the framework automatically.

**Analogy:** A department store directory: you get the floor map for the floor you are on, not a printed guide to every floor.

**Gotchas:**
- Navigating to a lazy route on a slow connection shows a spinner while its chunk downloads. Prefetch likely next routes on hover or when idle.
- Code shared between routes goes into shared chunks. Too many tiny chunks means many requests, and too few means large downloads: look at the analyzer, not guesses.
- A chunk that fails to load (404 after a deploy, offline) throws an error in the router. Add an error boundary with a reload button.
- Splitting by route does not help a heavy component used on every route. That needs component-level dynamic imports or a smaller dependency.

**Standard or tool:** Dynamic import() plus framework routing (React Router, Next.js, Remix, SvelteKit, Astro). import() is a standard. Automatic per-route splitting is a framework feature.

### Compression (Brotli, gzip, zstd) (Compression)

Text files such as JavaScript, CSS and HTML are shrunk before they are sent. You compress them once at build time, and the browser tells the server which formats it can open.

**Why it exists:** Text compresses very well, often to a fraction of its size, and fewer bytes means faster downloads on slow networks. Compressing at build time allows the slowest, smallest setting (Brotli level 11) without slowing any request.

**Analogy:** Vacuum-packing clothes before a trip: the bag is much smaller, and the airline (the network) charges by size.

**Gotchas:**
- Missing Vary: Accept-Encoding lets a cache serve a Brotli body to a client that did not ask for it, which shows up as garbled text or ERR_CONTENT_DECODING_FAILED.
- Compressing already compressed files (JPEG, PNG, WebP, video, woff2) wastes CPU and gains almost nothing. Only text-like types benefit.
- Setting content-encoding: br on a file that is not actually Brotli gives ERR_CONTENT_DECODING_FAILED in the browser. Check the build output and the server's mapping.
- Brotli is supported only over HTTPS in browsers. Plain HTTP requests do not offer it, so test with the real secure site.

**Standard or tool:** HTTP Content-Encoding and Accept-Encoding (RFC 9110, Brotli RFC 7932, zstd RFC 8878, RFC 9659 for HTTP). gzip and Brotli are universally supported. zstd is supported in Chromium 123+, Firefox 126+ and Safari 26.3+; keep a Brotli or gzip fallback for older browsers.
