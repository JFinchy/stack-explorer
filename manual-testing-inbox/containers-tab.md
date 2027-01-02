# Containers tab (Docker and Kubernetes)

Branch: `JFinchy/oystercatcher`
Files changed: `js/catalog/structure-containers.js`, `js/catalog/content/containers.js`, `js/app/widgets-containers.js`, `js/app/diagram.js`

## What to verify

A new tab on Docker and on how Kubernetes works. A person should judge whether it is clear, and whether it fits with the EKS band on the Infrastructure tab.

## Steps

1. Run `open index.html` and click Containers.
2. Play every flow in "Build, ship, run" and "Inside Kubernetes".
3. In "Program, container or virtual machine?", compare all three.
4. In the Dockerfile widget, change one line of code with each order: 58 s against 13 s.
5. In "Break the cluster", pull the plug on node B, then press "Let Kubernetes act" until want equals running.
6. In "Will it fit?", find a setting where pods stay Pending although CPU is free.
7. Go through all seven statuses in "What is my pod trying to tell me?".
8. Click "Kubernetes on AWS". You should land on the Kubernetes band of the Infrastructure tab.

## Pass criteria

You could explain image, container, pod and desired state to someone else, and the link lands on the band.
