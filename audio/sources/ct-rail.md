# Containers: Keep in mind

> Audio id: `ct-rail`. Save the NotebookLM audio as `audio/ct-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on two habits that prevent most container trouble.

## Keep in mind

Two habits that prevent most container trouble.

### Replace, never repair (Replace)

Do not log in and fix a running container. Change the recipe, build a new image and replace the old one.

**Why it exists:** A fix made by hand disappears at the next restart, and nobody knows it was there.

**Analogy:** Correct the master copy and print again, instead of writing on one printout.

**Gotchas:**
- Building again for production means you ship something you did not test.
- A container that works only after someone "did something" in it is a bug in the Dockerfile.

**Standard or tool:** Immutable infrastructure. Also called cattle, not pets.

### Container security basics (Safety)

Run as an ordinary user, use small base images, keep secrets out, and scan for known holes.

**Why it exists:** The wall around a container is thinner than that of a virtual machine, so leave an intruder as little as possible.

**Analogy:** Locking inner doors too, not only the front gate.

**Gotchas:**
- --privileged turns nearly all of the walls off. Fixing "operation not permitted" that way is a bad trade.
- An image that was clean in March has known holes by June. Rebuild regularly, even without code changes.

**Standard or tool:** CIS Benchmarks, Pod Security Standards, Trivy. The Security tab covers supply-chain attacks.
