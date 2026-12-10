# System design architecture diagrams

Branch: `triggerfish`
Files changed: `js/catalog/content/sd-diagrams.js`, `js/app/sd.js`, `css/app.css`, `check.mjs`

## What to verify

Each of the 12 questions opens with an architecture diagram and two flows, stepped through with numbered arrows. Checks confirm the structure; a human needs to judge whether the layout and steps are clear and technically right.

## Steps

1. Open `index.html#system-design` and open "Design a URL shortener".
2. Press "Next ▶" through every step of "Create a short link", then switch to "Follow a short link" and press "▶ Play all".
3. Click a numbered row in the step list: the diagram jumps to that step.
4. Use only the keyboard: Tab to the flow buttons, Previous and Next; focus should stay on the button you pressed.
5. Repeat a quick pass on chat, payments and ticket booking; open one "Explain a box" button.
6. Turn Motion off (header): "Play all" disappears; stepping still works.

## Pass criteria

- Arrows don't cross boxes confusingly, numbers are readable, and the lit step matches the highlighted text row.
- Each flow's steps are technically correct for the question and consistent with its recommended stack.
