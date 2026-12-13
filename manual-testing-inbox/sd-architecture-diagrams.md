# System design architecture diagrams

Branch: `triggerfish`
Files changed: `js/catalog/content/sd-diagrams.js`, `js/app/sd.js`, `css/app.css`, `check.mjs`

## What to verify

Each of the 12 questions opens with an editorial `diagram-design` architecture diagram (flat zones, role-differentiated nodes with type tags/sublabels/monochrome icons, orthogonal `r=8` connectors with fanned ports and masked labels, and a bottom legend strip) and two stepped flows. Checks confirm the structure and orthogonal geometry; a human needs to judge whether the layout, labels, and steps are clear and technically right.

## Steps

1. Open `index.html#system-design` and open "Design a URL shortener".
2. Press "Next ▶" through every step of "Create a short link", then switch to "Follow a short link" and press "▶ Play all".
3. Click a numbered row in the step list: the diagram jumps to that step.
4. Use only the keyboard: Tab to the flow buttons, Previous and Next, and also Tab onto a clickable node box inside the SVG; Enter opens its explainer modal and Escape returns focus.
5. Repeat a quick pass on chat, payments, rate limiter, and ticket booking; open one "Explain a box" button.
6. Turn Motion off (header): "Play all" disappears; stepping still works.
7. Check at 390px viewport with a question card open: the SVG scrolls horizontally inside `.sd-svg-scroll` without overflowing the page.

## Pass criteria

- Orthogonal arrows never cross boxes or stack on top of each other, masked arrow labels sit cleanly off the strokes without clipping, and the lit step matches the highlighted text row.
- Each flow's steps and focal/zone groupings are technically correct for the question and consistent with its recommended stack.
