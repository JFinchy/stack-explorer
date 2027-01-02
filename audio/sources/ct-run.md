# Containers: 3. Docker: run it anywhere

> Audio id: `ct-run`. Save the NotebookLM audio as `audio/ct-run.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on an image is a file. Running it makes a container, and a container forgets everything unless you tell it where to keep things.

## 3. Docker: run it anywhere

An image is a file. Running it makes a container, and a container forgets everything unless you tell it where to keep things.

### Container

One running copy of an image: its process, in its own room, with a thin writable layer on top for temporary files.

**Why it exists:** Starting a fresh copy is so cheap that you replace a container instead of repairing it.

**Analogy:** A paper cup: made in an instant, used, thrown away.

**Gotchas:**
- It lives only as long as its main process. If that ends, the container stops, even with other work going on.
- Files written inside are gone once it is removed.
- Ignoring the stop signal (SIGTERM) means being killed 10 seconds later, in the middle of requests.

**Standard or tool:** OCI runtime specification. Log to standard output and let the platform collect it.

### What "Docker" is made of (Docker parts)

The docker command talks to a background service, which hands the work to containerd, which uses a small tool called runc to start the process.

**Why it exists:** Each part can be used alone. Kubernetes uses containerd directly and does not need Docker.

**Analogy:** Waiter, head chef, cook: you only ever speak to the waiter.

**Gotchas:**
- "Cannot connect to the Docker daemon" means the background service is not running. Your command was fine.
- Access to the Docker socket is as good as root on that machine. Do not mount it into containers.

**Standard or tool:** containerd, runc, CRI-O, Podman. Kubernetes removed its Docker adapter in 1.24. Docker-built images work as before.

### Ports and container networks (Ports)

A container has its own private network. Nothing outside reaches it until you connect a port on your machine to a port inside.

**Why it exists:** Ten containers can all listen on port 3000 without getting in each other's way.

**Analogy:** A phone extension: outside callers dial the main number and are put through.

**Gotchas:**
- An app that listens on 127.0.0.1 inside is unreachable from outside. It has to listen on 0.0.0.0.
- localhost inside a container is the container itself, not your laptop. Use the other container's name.
- -p opens the port on every network card. On a server, write 127.0.0.1:8080:3000 to keep it private.

**Standard or tool:** Bridge networks. The same address swap as your home router: NAT.

### Volumes

A folder that lives outside the container and is plugged into it. The container can be thrown away and the folder stays.

**Why it exists:** Containers are disposable. Your database is not.

**Analogy:** A removable drive you move from one laptop to the next.

**Gotchas:**
- docker compose down -v also deletes the volumes, and the data in them.
- "Permission denied" on a mounted folder usually means the user inside has a different number from the owner outside.

**Standard or tool:** Persistent volumes in Kubernetes. Same idea, but the disk can follow the pod to another machine.

### Docker Compose (Compose)

One file that describes all the containers your app needs, such as web, database and cache. One command starts them together.

**Why it exists:** Five long docker run commands in the right order are easy to get wrong.

**Analogy:** Sheet music for the whole band, rather than telling each player separately.

**Gotchas:**
- depends_on alone waits for the container to start, not for the database to be ready. Add a health check.
- It manages one machine. If that machine dies, so does everything on it.

**Standard or tool:** Compose specification. Ideal for development and tests, and honestly enough for some small products.
