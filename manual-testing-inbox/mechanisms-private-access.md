# Mechanism widgets, new building blocks, private access, firewalls, IPv6 and Kafka

Branch: `triggerfish`
Files changed: `js/app/widgets-mech.js` (new), `js/app/widgets-infra.js`, `js/app/sd.js`, `js/catalog/content/sd-building-blocks-2.js` (new), `js/catalog/content/infra-ip-access-firewalls.js` (new), `js/catalog/structure-infra.js`, `css/app.css`, `check.mjs`, `tests/browser-suite.js`

## What to verify

Seven new System design simulations, nine new building blocks (plus the circuit breaker in the grid), an IP addressing picker, Amazon MSK as a messaging option, and a new "Private access and firewalls" band with two widgets. The automated tests check the numbers. A person still needs to judge whether each picture teaches the idea at a glance and reads well in narrow cards.

## Steps

1. Run `open index.html` and go to **System design**.
2. Building blocks: confirm the grid shows 24 entries, including **Circuit breaker**, **Bloom filter** and **Distributed locks and fencing tokens**. Open two of them and check that all seven sections read well.
3. Under **Try the mechanisms**, work through each card:
   - **Consistency vs availability**: pick *Majority quorum*, tick *Cut the network*. You should see a 503 on the read and a CP verdict. Pick *Favor availability*: the read is stale and the verdict says AP.
   - **Circuit breaker**: compare *With a breaker* and *No breaker* (12 s vs 36 s waiting).
   - **Retries**: compare all three strategies. Jitter should keep the bars near the capacity line and finish first.
   - **Kafka partitions**: slide to 8 consumers (2 idle), tick *Add 2 partitions* (moved keys are outlined).
   - **Bloom filter**: press *bob*, then *erin*, then *Add 10 more names*, then the third *Try* name (a false positive).
   - **Leader election**: *Split the network (2 | 3)*: S3 leads, S1 is marked as the old leader. Stop followers until writes fail.
   - **Backpressure**: switch to *Bounded*: the queue flattens at 500 and the readout shows 429 rejections.
4. Go to **Infrastructure**. In **Network boundary (VPC)**, cycle **IP addressing** to *Dual-stack*. Check that the egress-only internet gateway appears beside the NAT Gateway and the "IPv6 twin" warning shows. In **IPv4 vs IPv6 addresses**, press *IPv6* and move the prefix slider.
5. In **Async messaging**, cycle **Messaging** to *Amazon MSK (Apache Kafka)*. Check the rule about partitions, then choose the *Async failure → DLQ* scenario and confirm the label says "dead-letter topic".
6. Scroll to **Private access and firewalls** (below Data):
   - Open **Zero trust / SSE (Zscaler, Netskope…)** and confirm the vendors are listed.
   - In **Which firewall stops what?**, pick each attack.
   - In **How does an engineer reach the production database?**, compare the four options.
   - Pick EKS under Compute and check that **Kubernetes NetworkPolicy** appears.
7. Repeat steps 3 and 6 at 390 px wide (DevTools device toolbar).

## Pass criteria

- Every card is readable, with nothing clipped: replica C, S5 and the capacity label stay visible.
- Each control changes the picture and the readout together.
- Keyboard focus stays on the control you pressed.
- At 390 px, nothing forces horizontal page scroll; only the inner tables or pictures scroll.
