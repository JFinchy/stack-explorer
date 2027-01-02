# Containers tab: overview

> Audio id: `tab-containers`. Save the NotebookLM audio as `audio/tab-containers.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on what a container really is, how Docker builds, ships and runs images, and how Kubernetes keeps containers running across many machines.

## The Containers tab at a glance

- **1. What a container really is:** Not a small computer. It is an ordinary program that the operating system has put in a room with the door shut.
- **2. Docker: pack it once:** You write a recipe, Docker turns it into an image, and the image is the same on every machine.
- **3. Docker: run it anywhere:** An image is a file. Running it makes a container, and a container forgets everything unless you tell it where to keep things.
- **4. Kubernetes: keep it running:** Docker runs containers on one machine. Kubernetes looks after many machines, called nodes, and runs your containers on them in units called pods. You say what you want, and it keeps making that true.
- **5. Living with it:** New versions, health checks, traffic, and reading what a broken pod is telling you.
- **Keep in mind:** Two habits that prevent most container trouble.
- Scenario "Ship it to Kubernetes": ends with 200 OK
- Scenario "Run it on your laptop": ends with 200 OK
