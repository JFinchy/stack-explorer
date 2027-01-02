# Containers: 1. What a container really is

> Audio id: `ct-what`. Save the NotebookLM audio as `audio/ct-what.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on not a small computer. It is an ordinary program that the operating system has put in a room with the door shut.

## 1. What a container really is

Not a small computer. It is an ordinary program that the operating system has put in a room with the door shut.

**Interactive widget: Program, container or virtual machine?.** Two apps on one server, kept apart in three ways. Compare what is shared and what is repeated. Sizes and times are typical, not exact.

### "It works on my machine" (The problem)

A program needs more than its own code: a language version, libraries, settings. If the server has different ones, it breaks there.

**Why it exists:** Listing the differences by hand never ends. Shipping the program together with everything it needs does.

**Analogy:** Sending a meal kit with every ingredient, rather than a recipe and hoping the kitchen has saffron.

**Gotchas:**
- The box does not include the processor type. An image built on an Arm laptop fails on an x86 server with "exec format error".
- A container still behaves differently if its settings or data differ.

**Standard or tool:** Twelve-factor app. An older list of habits that containers made easy to follow.

### Container or virtual machine (VM or not)

A virtual machine pretends to be a whole computer and runs its own operating system. A container shares the one that is already running.

**Why it exists:** Sharing makes containers start in well under a second and take little space. Not sharing makes virtual machines harder to break out of.

**Analogy:** Flats in one building compared with separate houses: shared pipes are cheaper, separate ones are more private.

**Gotchas:**
- Linux containers need a Linux kernel. On a Mac or Windows, Docker quietly runs a small Linux virtual machine for them.
- Cloud providers run different customers in separate virtual machines, because one shared kernel is one shared risk.

**Standard or tool:** Hypervisors; gVisor, Kata, Firecracker. The last three sit in between: close to container speed with a stronger wall.

### Linux namespaces (Namespaces)

A Linux feature that changes what a program can see. Inside, it sees only its own processes, its own files and its own network.

**Why it exists:** Programs cannot interfere with what they cannot see.

**Analogy:** A hotel room: you know other guests exist, but your key opens one door.

**Gotchas:**
- A container is a normal process on the host, which is why the host can see and stop it.
- These are not Kubernetes namespaces, which only group names inside a cluster.

**Standard or tool:** pid, net, mnt, uts, ipc, user namespaces. Docker did not invent them. It made them easy to use.

### Limits (cgroups) (Limits)

A Linux feature that caps how much processor time and memory a group of programs may use.

**Why it exists:** Without limits, one leaking program takes the memory of everything else on the machine.

**Analogy:** A prepaid card instead of the company credit card.

**Gotchas:**
- Exit code 137 (128 + signal 9) often means out of memory. Confirm with docker inspect: OOMKilled true.
- A program may read the machine's total memory instead of its limit and size itself too big. Older Java versions did.

**Standard or tool:** cgroups v2. Kubernetes limits are passed down to exactly this.
