# Infrastructure request flow animation

Branch: `triggerfish`
Files changed: see `git log` on the branch

## What to verify

The core animated route: DNS loop, request, return lane, walls, status pills, scenarios. Automated suites check event order and geometry, but only a person can judge whether the motion reads correctly.

## Steps

1. Open `index.html` (repo root) in Chrome (no server needed).
2. Watch one full cycle: a white DNS loop to Route 53 first, then the blue request down to the database, then green back up on a lane 14 px to the right.
3. On the way back, check the green line detours around **AWS Shield** and **AWS WAF** instead of passing through them.
4. Check the wall rows: the private NACL says "egress rules checked (stateless)", the security groups say "reply allowed (stateful)".
5. Change **Scenario** to *CloudFront cache hit*, *WAF blocks (403)* and *Poison message*; each should turn around or divert as named.
6. Wait more than 15 s; the next cycle should repeat the DNS loop. Click **Clear DNS cache** and confirm it repeats immediately.

## Pass criteria

Every step behaves as described, labels are readable and don't overlap chips, and nothing in the browser console turns red.
