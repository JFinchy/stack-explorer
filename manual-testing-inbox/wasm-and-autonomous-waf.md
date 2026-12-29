# WebAssembly explainer and Autonomous WAF reference

Branch: `main` (main checkout, uncommitted when written)
Files changed: `js/catalog/content/fe-render-engine.js`, `js/catalog/structure-frontend.js`, `js/catalog/content/infra-edge-auth.js`, `audio/sources/`

## What to verify

A new Wasm node beside Web Workers on the Frontend tab, and a new last sentence on the AWS WAF explainer. Tests check the structure; a person needs to judge whether the JavaScript vs Wasm tradeoffs read clearly.

## Steps

1. Run `open index.html`, go to **Frontend**, scroll to **Browser rendering engine** and open **Wasm**.
2. Read the config example and gotchas.
3. Open **Concept index**, search `webassembly`, and check that it finds the node.
4. Go to **Infrastructure**, open **AWS WAF** and read **Why it exists**.

## Pass criteria

You can say when to use Wasm instead of JavaScript and what it costs. The WAF text makes clear that Autonomous WAF is a Cloudflare closed beta, not an AWS feature.
