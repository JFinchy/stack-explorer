# Delivery tab: a change from laptop to production

Branch: `triggerfish`
Files changed: `js/catalog/structure-delivery.js`, `js/catalog/content/dl-*.js`, `js/app/delivery.js`, `js/app/widgets-dl.js`, `js/engine/core.js` (turnFor / fork turnarounds), `js/engine/flow.js`, `css/app.css`

## What to verify

The fourth tab animates a code change through review, parallel CI lanes, versioning, deploy strategies and feature flags, and the scenarios stop it where it would really stop. The automated suites check the routes and widget numbers; a human needs to judge whether the animation reads clearly and the content is right.

## Steps

1. Open `index.html#delivery` with Motion on. Watch one full cycle with "New feature", then "Hotfix", then "Dependency update (bot)".
2. In the CI band, confirm the two lanes (Lint → Unit tests, Dependency scan → Secret scan) pulse at the same time and meet at "Build the artifact".
3. Switch Scenario through each option: "Review requests changes", "A unit test fails in CI", "Bad version: automatic rollback", "Feature misbehaves: flag turned off". Watch where the pulse turns back and read the red/green label.
4. Change Branching strategy to GitFlow and Change to Hotfix: the route should branch from main (hotfix variant) and a GitFlow + continuous delivery warning appears.
5. Turn "Feature flags" off: the flag stop disappears and the "deploying = releasing" note appears.
6. Widgets: press "Use this" on Trunk-based; tick changesets and check the version table; switch the rollout simulator to "Ship a bad version"; drag the flag percentage slider and press the kill switch.
7. Turn Motion off and open "The change, step by step": the CI jobs show as one "In parallel" step.

## Pass criteria

- Pulses never leave the lane, the parallel lanes visibly run together, and each scenario turns back at the stop named in its label.
- Widget numbers make sense: a minor plus a patch on one package gives one minor release; canary exposes the least traffic to a bad version; raising the flag percentage only adds users.
- Content reads as accurate to someone who ships software (Changesets, semantic-release, Argo Rollouts, OIDC examples).
- Known cosmetic issue: with motion off and "A unit test fails in CI", the red turnaround label partly covers the "Build and dependency cache" box. Note if it bothers you.
