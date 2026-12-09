# Infrastructure pickers, switches and rules

Branch: `triggerfish`
Files changed: see `git log` on the branch

## What to verify

Pickers, optional switches and compatibility rules reshape the diagram. Needs a human eye on layout changes and announcements.

## Steps

1. For each band's picker, click **›** and **‹** and the dots; the chip in the diagram, the option card and the Stack Summary should all change together.
2. Turn off the **AWS WAF** switch: the chip turns dashed and struck through, the route skips it, a rule explains the risk.
3. Turn off **Amazon CloudFront**: the DNS loop now answers with the load balancer.
4. Pick Compute = **AWS Lambda** and Load balancer = **Network Load Balancer**: a red rule appears.
5. Set **Real-time pattern** to WebSocket, then SSE, then long polling, and watch the animation change.
6. Turn the DataLoader switch inside its widget off and on; the call count changes.

## Pass criteria

Diagram, rules and summary always agree with the picks; no layout jumps that hide content.
