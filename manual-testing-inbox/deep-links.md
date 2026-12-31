# Links to one widget or question

Branch: `JFinchy/deep-links`
Files changed: `js/app/main.js`, `js/catalog/examples.js`, `js/catalog/content/sd-diagrams.js`, `audio/sources/sd-url-shortener.md`

## What to verify

Other apps can link straight to a widget or a design question. The URL shortener design no longer loses clicks that CloudFront answers.

## Steps

1. Open `index.html#frontend/widget:crp-simulator`. The Frontend tab opens at the Critical rendering path widget, just below the top bar.
2. Click another tab. The address changes to that tab. Press reload: that tab opens, not the widget.
3. Open `index.html#system-design/question:url-shortener`. The URL shortener card is open and in view.
4. Open `index.html#frontend/widget:nope`. The Frontend tab opens normally.
5. Repeat step 1 on a phone.
6. In the URL shortener card, read the 301 vs 302 trade-off, **Where it breaks** and the "Follow a short link" steps. They agree: CloudFront may cache the 302, and clicks are counted from its logs.

## Pass criteria

Links land on their target and the address stays correct. The URL shortener's click counting makes sense throughout.
