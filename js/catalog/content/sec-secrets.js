/* Security tab: secrets management and HashiCorp Vault. Written from scratch;
   topics follow newsletter.systemdesign.one issue #211. */
(function (C) {
  "use strict";

  function add(id, o) {
    var n = {
      id: id, tab: "security", layer: "sec-secrets", kind: o.kind || "pattern",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.std[0], note: o.std[1] },
      inPath: false, pathNote: "secrets management"
    };
    var x = {}; x[id] = n; C.addNodes(x);
  }

  add("sec-k8s-secret", { name: "Kubernetes Secrets", short: "K8s Secret", icon: "☸️",
    plain: "A Kubernetes object that hands passwords to containers as variables or files. Its values are only encoded, not encrypted.",
    why: "It keeps credentials out of images and manifests, which is a first step.",
    like: "Writing a PIN in a foreign alphabet: it looks hidden until someone who knows the alphabet reads it.",
    to: ["sec-delivery"],
    title: "Encoded is not encrypted", lang: "yaml", code: "apiVersion: v1\nkind: Secret\nmetadata: { name: db }\ndata:\n  password: RVhBTVBMRQ==   # base64 of EXAMPLE",
    gotchas: ["Anyone allowed to read the object can decode it: limit that with RBAC, or you hand out 403s too late.", "Stored unencrypted in etcd unless encryption at rest is enabled.", "Changing it does not change the password in the database."],
    std: ["Kubernetes Secret", "Turn on encryption at rest and restrict get/list."] });

  add("sec-vault", { kind: "component", name: "HashiCorp Vault", short: "Vault", icon: "🏦",
    plain: "A service that keeps secrets in one place, checks who is asking, hands out only what they are allowed, and records each request.",
    why: "Copies of the same password scattered across apps cannot be tracked or changed safely.",
    like: "A hotel front desk issuing room keys that stop working at checkout.",
    from: ["sec-auth-method"], to: ["sec-policy", "secrets-manager"],
    title: "Everything is a path", code: "secret/data/shop/stripe     a stored value (KV engine)\ndatabase/creds/backend      a new database login on request\nauth/kubernetes/login       where a pod proves who it is",
    gotchas: ["If Vault is down, apps cannot fetch or renew: run it highly available and test restores.", "A small team may only need its cloud's secrets manager and workload identity.", "Source-available since 2023 (Business Source License); OpenBao is the open-source fork."],
    std: ["Vault / OpenBao HTTP API", "Cloud alternatives: AWS Secrets Manager, Google Secret Manager, Azure Key Vault."] });

  add("sec-unseal", { name: "Sealed until unsealed", short: "Unsealing", icon: "🔓",
    plain: "After a restart Vault holds only encrypted data and refuses work until its key is restored by people or a cloud key service.",
    why: "Stealing the disk or a snapshot yields nothing readable.",
    like: "A safe that needs two of three key holders each morning.",
    to: ["sec-vault", "kms"],
    title: "Two ways to open it", code: "manual   the key is split into shares (Shamir);\n         e.g. any 3 of 5 operators unseal\nauto     a cloud KMS or hardware module unseals it",
    gotchas: ["A restarted, still-sealed server answers 503 until it is unsealed.", "With auto-unseal, losing the KMS key means losing the data."],
    std: ["Shamir's Secret Sharing, KMS, HSM", "Unsealing does not grant anyone access to secrets."] });

  add("sec-auth-method", { name: "Workload identity login", short: "Identity login", icon: "🪪",
    plain: "An app proves who it is with an identity the platform already gave it, and gets back a short-lived token.",
    why: "Otherwise you need a secret to fetch your secrets.",
    like: "Getting into the building with your staff badge, not a password someone emailed you.",
    from: ["pod-identity", "iam"], to: ["sec-vault"],
    title: "Login methods", code: "Kubernetes   the pod's service account token\nAWS          the workload's IAM identity\nAppRole      role id + secret id, for other machines",
    gotchas: ["A role that matches any service account or namespace lets the wrong pod in.", "An expired token gets 403: clients must renew or log in again."],
    std: ["Auth methods", "Each role names exactly which identities may use it."] });

  add("sec-policy", { name: "Path policies", icon: "📜",
    plain: "Rules that say which paths a token may read, write or list. Anything not allowed is refused.",
    why: "Each app should reach its own secrets and nothing else.",
    like: "A key card programmed for your floor only.",
    from: ["sec-vault"], to: ["sec-static", "sec-dynamic", "least-privilege"],
    title: "Read one path, nothing else", lang: "hcl", code: "path \"database/creds/backend\" {\n  capabilities = [\"read\"]\n}",
    gotchas: ["No matching policy means 403: deny is the default.", "Wildcards such as secret/* quietly give an app everyone's secrets."],
    std: ["Vault policies (HCL)", "The app needs no right to change roles or database settings."] });

  add("sec-static", { name: "Static secrets", short: "Static", icon: "🗝️",
    plain: "Values that already exist, such as a third-party API key, stored safely and fetched when needed.",
    why: "Some credentials are issued by someone else and cannot be generated on demand.",
    like: "Keeping the spare key in a lockbox instead of under the mat.",
    from: ["sec-policy"], to: ["sec-delivery"],
    title: "Key-value engine, version 2", code: "vault kv put  secret/shop/stripe key=EXAMPLE\nvault kv get  secret/shop/stripe\nvault kv get -version=1 secret/shop/stripe",
    gotchas: ["Changing or deleting it here does not revoke it at the provider: rotate there too.", "Version 1 overwrites; version 2 keeps history you can restore."],
    std: ["KV secrets engine", "Static database roles can also rotate a password on a schedule."] });

  add("sec-dynamic", { name: "Dynamic secrets", short: "Dynamic", icon: "⏳",
    plain: "Vault creates a new database user for each request, with limited rights and an expiry, instead of sharing one password.",
    why: "A leaked credential stops working soon, and the database log shows which app it was.",
    like: "A visitor pass printed for today, with your name on it.",
    from: ["sec-policy"], to: ["sec-lease", "aurora-postgres"],
    title: "A role that creates users", lang: "sql", code: "CREATE ROLE \"{{name}}\" LOGIN PASSWORD '{{password}}'\n  VALID UNTIL '{{expiration}}';\nGRANT SELECT ON orders TO \"{{name}}\";",
    gotchas: ["Apps must cope with credentials changing: a pool holding old ones fails with authentication errors.", "Vault holds a privileged database login to create users: guard it and rotate it."],
    std: ["Database secrets engine", "Queries go straight to the database, not through Vault."] });

  add("sec-lease", { name: "Leases, renewal, revocation", short: "Leases", icon: "📆",
    plain: "Every generated credential has a time limit. It can be renewed up to a maximum, or cancelled early.",
    why: "Access that ends by itself does not depend on someone remembering to remove it.",
    like: "A library loan: renew a few times, then it must come back.",
    from: ["sec-dynamic"], to: ["sec-delivery"],
    title: "Commands", code: "vault lease renew  database/creds/backend/EXAMPLE\nvault lease revoke database/creds/backend/EXAMPLE\n\nrotation   = replace a credential\nrevocation = end one",
    gotchas: ["Renewal stops at the maximum lifetime; then the app must ask for new credentials.", "Revocation can fail if the database is unreachable: watch for leases stuck past expiry."],
    std: ["Vault leases", "Set TTLs as short as the app can handle."] });

  add("sec-delivery", { name: "Getting secrets to apps", short: "Delivery", icon: "📮",
    plain: "How the value reaches your program: your code asks, a helper writes it to a file, or an operator copies it into Kubernetes.",
    why: "Most apps should not need Vault code of their own.",
    like: "Post to your door, a parcel locker, or collecting it at the counter.",
    from: ["sec-static", "sec-lease", "sec-k8s-secret"], to: ["sec-vault"],
    title: "Choose a route", code: "API / SDK            your code logs in, fetches, renews\nVault Agent          sidecar renders files and renews\nSecrets Operator     syncs into Kubernetes Secrets\nCSI driver           mounts files at pod start",
    gotchas: ["Environment variables never update in a running container: restart it.", "Updated files still need the app to reload them.", "With the CSI driver, a pod will not start if it cannot fetch its secrets."],
    std: ["Vault Agent, Vault Secrets Operator, Secrets Store CSI Driver", "Synced Kubernetes Secrets need the same protection as any other."] });
})(window.CATALOG);
