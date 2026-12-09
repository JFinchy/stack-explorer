# Seven-section explainer modal

Branch: `triggerfish`
Files changed: see `git log` on the branch

## What to verify

The modal is the main reading surface; focus handling and readability need a person.

## Steps

1. Click any chip; the modal shows sections 1–7 ending with **Google Cloud equivalent**.
2. Click a link under **How it connects**, then **Back**.
3. Open **Network Load Balancer** from the load balancer's "Learn more" when ALB is picked; press **Use this in my stack**.
4. Press **Escape**; focus should land back where you were.
5. Use only the keyboard: Tab to a chip, Enter, Tab around (focus stays inside), Escape.

## Pass criteria

All seven sections have real content; focus never gets lost; dragging text inside the modal doesn't close it.
