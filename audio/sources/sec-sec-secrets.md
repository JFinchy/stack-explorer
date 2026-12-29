# Security: Secrets management

> Audio id: `sec-sec-secrets`. Save the NotebookLM audio as `audio/sec-sec-secrets.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on how applications get passwords and API keys without keeping them: storage, identity, temporary credentials and delivery.

## Secrets management

How applications get passwords and API keys without keeping them: storage, identity, temporary credentials and delivery.

### Kubernetes Secrets (K8s Secret)

A Kubernetes object that hands passwords to containers as variables or files. Its values are only encoded, not encrypted.

**Why it exists:** It keeps credentials out of images and manifests, which is a first step.

**Analogy:** Writing a PIN in a foreign alphabet: it looks hidden until someone who knows the alphabet reads it.

**Gotchas:**
- Anyone allowed to read the object can decode it: limit that with RBAC, or you hand out 403s too late.
- Stored unencrypted in etcd unless encryption at rest is enabled.
- Changing it does not change the password in the database.

**Standard or tool:** Kubernetes Secret. Turn on encryption at rest and restrict get/list.

### HashiCorp Vault (Vault)

A service that keeps secrets in one place, checks who is asking, hands out only what they are allowed, and records each request.

**Why it exists:** Copies of the same password scattered across apps cannot be tracked or changed safely.

**Analogy:** A hotel front desk issuing room keys that stop working at checkout.

**Gotchas:**
- If Vault is down, apps cannot fetch or renew: run it highly available and test restores.
- A small team may only need its cloud's secrets manager and workload identity.
- Source-available since 2023 (Business Source License); OpenBao is the open-source fork.

**Standard or tool:** Vault / OpenBao HTTP API. Cloud alternatives: AWS Secrets Manager, Google Secret Manager, Azure Key Vault.

### Sealed until unsealed (Unsealing)

After a restart Vault holds only encrypted data and refuses work until its key is restored by people or a cloud key service.

**Why it exists:** Stealing the disk or a snapshot yields nothing readable.

**Analogy:** A safe that needs two of three key holders each morning.

**Gotchas:**
- A restarted, still-sealed server answers 503 until it is unsealed.
- With auto-unseal, losing the KMS key means losing the data.

**Standard or tool:** Shamir's Secret Sharing, KMS, HSM. Unsealing does not grant anyone access to secrets.

### Workload identity login (Identity login)

An app proves who it is with an identity the platform already gave it, and gets back a short-lived token.

**Why it exists:** Otherwise you need a secret to fetch your secrets.

**Analogy:** Getting into the building with your staff badge, not a password someone emailed you.

**Gotchas:**
- A role that matches any service account or namespace lets the wrong pod in.
- An expired token gets 403: clients must renew or log in again.

**Standard or tool:** Auth methods. Each role names exactly which identities may use it.

### Path policies

Rules that say which paths a token may read, write or list. Anything not allowed is refused.

**Why it exists:** Each app should reach its own secrets and nothing else.

**Analogy:** A key card programmed for your floor only.

**Gotchas:**
- No matching policy means 403: deny is the default.
- Wildcards such as secret/* quietly give an app everyone's secrets.

**Standard or tool:** Vault policies (HCL). The app needs no right to change roles or database settings.

### Static secrets (Static)

Values that already exist, such as a third-party API key, stored safely and fetched when needed.

**Why it exists:** Some credentials are issued by someone else and cannot be generated on demand.

**Analogy:** Keeping the spare key in a lockbox instead of under the mat.

**Gotchas:**
- Changing or deleting it here does not revoke it at the provider: rotate there too.
- Version 1 overwrites; version 2 keeps history you can restore.

**Standard or tool:** KV secrets engine. Static database roles can also rotate a password on a schedule.

### Dynamic secrets (Dynamic)

Vault creates a new database user for each request, with limited rights and an expiry, instead of sharing one password.

**Why it exists:** A leaked credential stops working soon, and the database log shows which app it was.

**Analogy:** A visitor pass printed for today, with your name on it.

**Gotchas:**
- Apps must cope with credentials changing: a pool holding old ones fails with authentication errors.
- Vault holds a privileged database login to create users: guard it and rotate it.

**Standard or tool:** Database secrets engine. Queries go straight to the database, not through Vault.

### Leases, renewal, revocation (Leases)

Every generated credential has a time limit. It can be renewed up to a maximum, or cancelled early.

**Why it exists:** Access that ends by itself does not depend on someone remembering to remove it.

**Analogy:** A library loan: renew a few times, then it must come back.

**Gotchas:**
- Renewal stops at the maximum lifetime; then the app must ask for new credentials.
- Revocation can fail if the database is unreachable: watch for leases stuck past expiry.

**Standard or tool:** Vault leases. Set TTLs as short as the app can handle.

### Getting secrets to apps (Delivery)

How the value reaches your program: your code asks, a helper writes it to a file, or an operator copies it into Kubernetes.

**Why it exists:** Most apps should not need Vault code of their own.

**Analogy:** Post to your door, a parcel locker, or collecting it at the counter.

**Gotchas:**
- Environment variables never update in a running container: restart it.
- Updated files still need the app to reload them.
- With the CSI driver, a pod will not start if it cannot fetch its secrets.

**Standard or tool:** Vault Agent, Vault Secrets Operator, Secrets Store CSI Driver. Synced Kubernetes Secrets need the same protection as any other.
