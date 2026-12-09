# Frontend tab widgets

Branch: `triggerfish`
Files changed: `js/app/widgets-fe.js`, `css/app.css`

## What to verify

The three Frontend widgets explain trade-offs with illustrative numbers; a person should check that they are readable and that the story they tell is clear.

## Steps

1. Open `index.html#frontend`.
2. **Rendering and hydration timeline**: toggle the strategy buttons (CSR, SSR, SSG / ISR, Streaming, Islands); rows appear and disappear, your current Rendering pick is marked "your pick", and the readout names which becomes usable first.
3. **Critical rendering path and Core Web Vitals**: tick each mistake. The pipeline stage it affects is marked "stalls here" and the LCP / INP / CLS cards change grade (good / needs improvement / poor).
4. **Storage and caching matrix**: click a storage name; it becomes your Browser storage pick and the row is highlighted. Cookies' "Sent to the server?" cell is highlighted as a warning.
5. Repeat at 390 px wide (DevTools device mode): the storage table scrolls inside its box, the page itself does not scroll sideways.

## Pass criteria

All three widgets respond, text is readable at 1440 and 390 px, and grades are conveyed by words as well as colour.
