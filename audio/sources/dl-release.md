# Delivery: Versioning and release

> Audio id: `dl-release`. Save the NotebookLM audio as `audio/dl-release.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on turning merged commits into a numbered release: the version, the changelog, and a signed artifact stored in a registry.

## Versioning and release

Turning merged commits into a numbered release: the version, the changelog, and a signed artifact stored in a registry.

**Choice on the page: Versioning.** Options: Changesets, semantic-release, Manual tags or date versions.

**Interactive widget: Changesets: from notes to version numbers.** Tick the changes merged since the last release. The highest bump per package wins, and the changelog is written for you.

**Warnings the page shows for some combinations:**
- semantic-release reads commit messages to choose the version, so a mistyped prefix ships the wrong number. Enforce Conventional Commits with a commit-msg hook and squash-merge titles.

### Changesets

Each pull request adds a small file saying which packages changed, how big the change is (patch, minor or major) and a one-line note. A bot turns those files into versions and changelogs.

**Why it exists:** In a monorepo with many packages, someone has to decide each package's next version. Changesets captures that decision when the change is made, by the person who knows it best.

**Analogy:** Leaving a sticky note on each box saying what changed, so whoever ships the order just reads the notes.

**As a choice:** Developers write a small release note per pull request; a bot opens a Version Packages pull request that publishes.

Pros:
- Built for monorepos
- Human-written changelogs
- Version decided by the author

Cons:
- One more file per pull request
- Mostly the JavaScript ecosystem

**Best for:** JavaScript and TypeScript monorepos publishing several packages.

**Gotchas:**
- A pull request without a changeset releases nothing. The changeset bot comments on pull requests that are missing one.
- Packages that depend on a bumped package may need a bump too; Changesets handles internal dependents, but check the config.
- Publishing fails with 401 or 403 from the registry when the CI token has expired or lacks publish rights.

**Standard or tool:** Tool (@changesets/cli, changesets GitHub Action). An open-source tool from the JavaScript ecosystem; versions follow Semantic Versioning.

### semantic-release (semantic-rel.)

Reads the commit messages since the last release and picks the next version automatically: a fix means a patch, a feat means a minor version, a breaking change a major one.

**Why it exists:** Choosing version numbers and writing release notes by hand is slow and inconsistent. If every commit follows a format, the whole release can happen on merge with no human step.

**Analogy:** A cashier that totals your basket by scanning each label instead of asking you the price.

**As a choice:** Versions and release notes computed from Conventional Commit messages on every merge.

Pros:
- Fully automatic
- No extra files
- Works in many languages

Cons:
- Depends on perfect commit messages
- Release notes read like commit logs

**Best for:** Single-package libraries and services with disciplined commit messages.

**Gotchas:**
- It is only as accurate as the commit messages. One wrongly typed commit releases the wrong version.
- It needs the full Git history and tags; a shallow clone (fetch-depth: 1) makes it think nothing was released before.
- A release job without permission to push tags fails with 403 at the very end, after the version was calculated.

**Standard or tool:** Tool (semantic-release) and Conventional Commits. Open source; similar tools include release-please from Google.

### Manual tags or date versions (Manual tag)

A person picks the version, writes the release notes and pushes a Git tag. Some teams use the date as the version, such as 2026.12.1.

**Why it exists:** Many apps are never installed by anyone else, so a version number is just a label. A tag per deploy, or a date, is enough to know what is running.

**Analogy:** Writing the date on a jar of jam instead of numbering every batch.

**As a choice:** A person tags releases, or the date is the version.

Pros:
- No tooling
- Fine for internal apps

Cons:
- Easy to forget
- No signal for breaking changes
- Notes depend on someone writing them

**Best for:** Internal web apps and services that nobody installs as a dependency.

**Gotchas:**
- Manual steps get skipped when people are busy, and nobody knows which version is in production.
- Tagging a commit that did not pass CI releases untested code. Only tag commits on main that are green.
- Date versions do not signal breaking changes, so they suit apps, not libraries other people depend on.

**Standard or tool:** Practice (Git tags, CalVer). Calendar Versioning (calver.org) is a documented convention; Git tags are built in.

### Semantic Versioning (SemVer)

Version numbers in three parts, MAJOR.MINOR.PATCH. Breaking changes raise the first number, new features the second, fixes the third.

**Why it exists:** People who depend on your package need to know whether an upgrade is safe. The number itself tells them: 2.4.1 to 2.5.0 should be safe, 3.0.0 might break their code.

**Analogy:** A traffic light for upgrades: patch is green, minor is green with care, major is stop and read.

**Gotchas:**
- Before 1.0.0 the rules are loose: any minor bump may break things.
- A breaking change released as a minor version breaks every user on a caret range at their next install.
- Removing support for an old runtime (such as an old Node version) is a breaking change too.

**Standard or tool:** Semantic Versioning 2.0.0 (semver.org). A widely used specification; npm, Cargo and many package managers interpret ranges by it.

### Changelog and release notes (Changelog)

A running list of what changed in each version, written for the people who use your software rather than for the people who wrote it.

**Why it exists:** Users and support teams need to know what changed, especially breaking changes and how to upgrade. Commit logs are too noisy for that.

**Analogy:** The "what's new" leaflet in the box, not the factory's production log.

**Gotchas:**
- Generated changelogs full of "chore: bump deps" get ignored. Group entries and hide internal changes.
- A breaking change needs an upgrade note, not just a line saying it changed.
- Release notes that ship after the release leave support guessing for a day.

**Standard or tool:** Keep a Changelog 1.1.0 (keepachangelog.com). A popular convention for sections such as Added, Changed and Fixed; not a formal standard.

### Artifact registry (Registry)

A storage service for built packages and container images, each with a version and a unique fingerprint. Deploys pull from here, never from a laptop.

**Why it exists:** Deployments need one trusted place that holds every released version, so any environment can run exactly what was tested and you can roll back to any earlier version.

**Analogy:** A warehouse where every finished product sits on a numbered shelf, ready to ship again.

**Gotchas:**
- Mutable tags such as latest can point to a different image tomorrow. Turn on tag immutability and deploy by digest.
- Pull failures ("manifest unknown", or 403 from the registry) stop a deploy midway. Check the image exists before you start rolling.
- Old images pile up and cost money. Add lifecycle rules, but keep enough versions to roll back.

**Standard or tool:** OCI Distribution spec; services (Amazon ECR, GitHub Container Registry, Google Artifact Registry, npm). Container registries share the OCI Distribution API; package registries such as npm and PyPI have their own.

### Signing, SBOM and provenance (Sign + SBOM)

Each artifact gets a signature, a list of everything inside it (an SBOM) and a record of how and where it was built. Deploys can refuse anything unsigned.

**Why it exists:** Attackers increasingly target build pipelines and registries instead of apps. A signature and build record prove the image came from your CI, unchanged.

**Analogy:** A tamper-evident seal and an ingredients list on a food package.

**Gotchas:**
- Signing without verifying at deploy time protects nothing. Enforce it with an admission policy or a deploy check.
- An SBOM generated from the source can differ from what is in the image. Generate it from the built artifact.
- Keyless signing needs the id-token: write permission; without it the step fails with "Unable to get ACTIONS_ID_TOKEN_REQUEST_URL env variable".

**Standard or tool:** SLSA, Sigstore (cosign), SPDX and CycloneDX SBOMs, in-toto attestations. Open standards from the OpenSSF and Linux Foundation communities; registries store signatures beside images.
