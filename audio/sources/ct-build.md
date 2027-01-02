# Containers: 2. Docker: pack it once

> Audio id: `ct-build`. Save the NotebookLM audio as `audio/ct-build.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on you write a recipe, Docker turns it into an image, and the image is the same on every machine.

## 2. Docker: pack it once

You write a recipe, Docker turns it into an image, and the image is the same on every machine.

**Interactive widget: Why one line's position costs you a minute.** Each Dockerfile line makes a layer. When one changes, it and everything below it is built again. Times are illustrative.

### Dockerfile

A text file with the steps to build an image: start from this, copy these files, run this command, start the app like so.

**Why it exists:** Setup steps in someone's memory get lost. In a file they can be reviewed, repeated and versioned with the code.

**Analogy:** A recipe card that a machine follows exactly.

**Gotchas:**
- COPY . . copies everything, .env and .git included, unless a .dockerignore file leaves them out.
- Write CMD as a list. As plain text it is wrapped in a shell, which may not pass on the stop signal.

**Standard or tool:** Dockerfile reference, BuildKit. Podman and other tools read the same file.

### Build cache

Docker keeps the result of each line. If nothing above and in a line has changed, it reuses the saved result instead of running it again.

**Why it exists:** Installing dependencies can take minutes. You do not want that after every one-character fix.

**Analogy:** Repainting a wall: change the undercoat and every coat on top has to be redone.

**Gotchas:**
- RUN apt-get update on its own line is reused for months, and a later install then fails with 404. Join them in one RUN.
- CI machines start empty, so the cache has to be saved and loaded there, or every build is a full one.

**Standard or tool:** BuildKit cache, docker buildx --cache-from. Try the widget in this band.

### Multi-stage build (Multi-stage)

Build in one image that has all the tools, then copy only the finished result into a second, nearly empty image.

**Why it exists:** Compilers and test tools are needed to build, not to run. Leaving them in makes the image large and gives attackers more to use.

**Analogy:** Building furniture in a workshop and delivering only the chair.

**Gotchas:**
- Deleting a file in a later line does not shrink the image: the earlier layer still contains it. That includes secrets.
- An image without a shell is safer but you cannot exec into it. Use kubectl debug, or docker debug if you have Docker Desktop.

**Standard or tool:** Distroless, Alpine, slim images. Alpine uses a different C library (musl), which now and then surprises Python and Node packages.

### Image

The finished package: a stack of read-only layers plus a note saying what to start. It never changes after it is built.

**Why it exists:** If the thing you tested is byte for byte the thing you deploy, one whole kind of surprise is gone.

**Analogy:** A pressed record: you can play it a thousand times and it stays the same.

**Gotchas:**
- Anything ever copied in can be read by whoever has the image. Never build secrets into it.
- An image is not a container. Image = the package, container = one running copy, and you can have many.

**Standard or tool:** OCI image format. An open standard, so Docker images run under containerd, Podman and Kubernetes.

### Registry

A server that stores images. You push yours there, and every other machine pulls it from there.

**Why it exists:** The laptop or CI machine that builds an image is not where it will run.

**Analogy:** An app store for your own programs.

**Gotchas:**
- Docker Hub limits anonymous pulls. A busy cluster or CI gets 429 Too Many Requests, so sign in or keep a mirror.
- 401 or "pull access denied" means wrong credentials, or a typo in the name.

**Standard or tool:** Docker Hub, GHCR, Amazon ECR, Google Artifact Registry. They all speak the same protocol.

### Tags and digests (Tags)

A tag such as 1.4.2 is a label someone can move to another image. A digest is a fingerprint of the content and can never move.

**Why it exists:** You need to know exactly what is running, above all when it breaks.

**Analogy:** "The red car" compared with its chassis number.

**Gotchas:**
- latest does not mean newest. It is only the default label, and two machines can hold different ones.
- With :latest, a rollback has nothing to go back to.

**Standard or tool:** Image digests; signing with Sigstore cosign. Many registries can forbid moving a tag (immutable tags).
