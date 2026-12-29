# Phone layout and touch controls

Branch: `JFinchy/mobile-responsive-layout`
Files changed: see `git log` on the branch

## What to verify

Layout at 320 and 390 px is asserted automatically; how it feels under a real finger, in real iOS Safari or Android Chrome, is not.

## Steps

1. Open `index.html` on a phone (or Chrome DevTools device mode with touch).
2. Swipe the tab row and open each tab.
3. On Infrastructure, press the floating Play button, scroll down, then pause it. Tap the small picker dots and an optional switch.
4. On Start here, press Next through the diagram; swipe it sideways as well.
5. Open a chip's explainer and the concept index (🔎), type in the search box, close both.
6. Rotate to landscape and scroll.

## Pass criteria

No sideways page scroll; taps hit what you aimed at; the page does not zoom when a field is focused; the floating Play button never hides something you cannot scroll past; the diagram follows the current step.
