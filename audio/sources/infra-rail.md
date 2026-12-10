# Infrastructure: Cross-cutting

> Audio id: `infra-rail`. Save the NotebookLM audio as `audio/infra-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on services every layer uses: permissions, secrets, encryption, logs and AI.

## Cross-cutting

Services every layer uses: permissions, secrets, encryption, logs and AI.

### AWS IAM (IAM)

The permission system for AWS. It decides which person or program may call which AWS service, using roles and policies that list allowed actions on specific resources.

**Why it exists:** Without it, any code could read any database or bucket. IAM lets each piece of your app hold only the permissions it needs, with no long-lived passwords: containers and functions assume a role and get short-lived credentials.

**Analogy:** Key cards for a building: each role opens only the doors its job requires, and the guard logs every swipe.

**Gotchas:**
- AccessDenied (HTTP 403) from a service almost always means a missing allow, an explicit deny, or a boundary or service control policy. An explicit deny always wins.
- ECS has two roles: the execution role (the platform pulls the image and writes logs) and the task role (your code's permissions). Mixing them up is the classic cause of AccessDenied in the app.
- Lambda uses an execution role for its own AWS calls. Granting the function access in a resource's policy is a separate path.
- Wildcards such as Action: * or Resource: * are easy to write and hard to take back. Start narrow and widen from the error messages and IAM Access Analyzer.
- Policy changes can take a few seconds to apply, so a call right after a change may briefly still fail.

**On Google Cloud:** Cloud IAM (service accounts). GCP grants roles on a resource hierarchy to service accounts; AWS attaches policy documents to roles, and a role can be assumed by many services.

### AWS Secrets Manager (Secrets)

A locked store for passwords and API keys that your code fetches when it starts. It can also change a database password on a schedule and update the database to match.

**Why it exists:** Passwords written in code or environment files leak and never change. Secrets Manager keeps them encrypted, controls access with IAM, logs every read, and rotates them automatically, so a leaked password stops working.

**Analogy:** A bank safe-deposit room: you sign in at the desk each time you want your box, and the bank can swap the lock for you.

**Gotchas:**
- Fetching a secret on every request is slow and costs money per API call, and you can hit throttling (ThrottlingException). Fetch at startup and cache in memory with a refresh, or use the AWS caching client.
- After rotation, long-lived connections still use the old password until they reconnect. Make your app re-fetch the secret and retry when authentication fails.
- AccessDeniedException can mean you lack secretsmanager:GetSecretValue, or lack kms:Decrypt on the KMS key that encrypts the secret.
- Systems Manager Parameter Store is the cheaper choice for plain configuration, and its standard parameters cost nothing. Use Secrets Manager when you need rotation or cross-account sharing.
- Never log a secret value or put it into a CloudFormation parameter in plain text.

**On Google Cloud:** Secret Manager. Close equivalent; GCP rotation is notification-driven (you supply the function), while AWS provides managed rotation functions for common databases.

### AWS Key Management Service (KMS) (KMS)

A service that holds encryption keys and does the encrypting and decrypting for you, so the key itself never leaves AWS. Other services use it to protect your stored data.

**Why it exists:** Encrypting data is easy; guarding the keys is hard. KMS keeps keys in managed hardware, enforces who may use them through key policies and IAM, and logs each use. S3, databases, secrets and queues plug in with a setting.

**Analogy:** A notary who stamps and unseals documents on request. You never take the stamp home, and there is a record of every use.

**Gotchas:**
- Envelope encryption: KMS makes a data key, your service encrypts the data locally with it, and KMS encrypts the data key. Only a small payload goes to KMS, which is why it is fast enough.
- KMS has request quotas per Region, shared across your account for a key type. High volumes return ThrottlingException. Cache data keys, or on S3 turn on Bucket Keys, which cut KMS calls by a large factor.
- Access needs both sides: the key policy must allow the principal (possibly via IAM), and IAM must allow it too. Missing either gives AccessDeniedException.
- A disabled key or one scheduled for deletion makes everything encrypted with it unreadable (KMSInvalidStateException). Deletion has a waiting period of 7 to 30 days for a reason.
- Each customer managed key has a monthly fee plus per-request charges.

**On Google Cloud:** Cloud KMS. Same idea; both support customer-managed keys, and both services' storage products integrate with a per-resource key setting.

### Amazon CloudWatch (CloudWatch)

The place where your app and AWS services send logs and numbers (metrics) so you can search them, chart them and get alerted when something goes wrong.

**Why it exists:** You cannot fix what you cannot see. CloudWatch collects logs, metrics, alarms and dashboards from nearly every AWS service. Traces (X-Ray, CloudWatch Application Signals) show where time goes inside one request across services.

**Analogy:** The dashboard and black-box recorder of a plane: gauges now, a log of what happened, and a warning light when a number leaves its safe range.

**Gotchas:**
- Log groups keep data forever by default. Set a retention period, or storage costs grow silently.
- Logs are billed per GB ingested, so verbose debug logging in production is expensive. Custom metrics are billed per metric, and high-cardinality dimensions such as user ID create thousands of them.
- An alarm in INSUFFICIENT_DATA state is not healthy. Decide with TreatMissingData whether silence means ok or a problem.
- Use OpenTelemetry (the AWS Distro for OpenTelemetry, ADOT) for tracing so your instrumentation is not tied to one vendor. Lambda and ECS can send traces to X-Ray or Application Signals through it. The X-Ray SDKs and daemon are in maintenance mode (end of support February 2027).
- AWS metrics arrive at one-minute resolution or coarser by default, so a brief spike may be invisible until you enable finer metrics.

**On Google Cloud:** Cloud Monitoring, Cloud Logging and Cloud Trace. GCP splits the three jobs across three products; CloudWatch bundles metrics, logs and alarms in one service and uses X-Ray or Application Signals for traces.

### Amazon Bedrock (Bedrock)

A managed way to call large AI models, such as Anthropic Claude, Amazon Nova and Meta Llama, over an API. You send text and get a reply, with no model servers to run.

**Why it exists:** Running foundation models needs expensive GPUs and expertise. Bedrock offers many models behind one AWS API, secured with IAM and billed per use. Guardrails filter inputs and outputs, and Knowledge Bases add your own documents to answers.

**Analogy:** A switchboard to many expert consultants: you dial one number, pick who to talk to, and pay per call instead of hiring them.

**Gotchas:**
- ThrottlingException (HTTP 429) means you exceeded the model's requests or tokens per minute quota. Quotas are per model and per Region, so retry with exponential backoff and jitter, request a quota increase, or use a cross-Region inference profile.
- ModelTimeoutException and slow replies are normal for long outputs. Set client timeouts above your expected generation time, and stream when users are waiting.
- AccessDeniedException can mean your IAM role lacks bedrock:InvokeModel for that model or inference profile, or (for Anthropic models) the account has not yet submitted the one-time use-case form. Other serverless models are enabled by default.
- Pricing is per input and output token, so large prompts and long outputs add up. Set maxTokens and watch usage in CloudWatch.
- Model ids and availability differ by Region and change over time; do not hard-code one without a plan to update it.

**On Google Cloud:** Vertex AI (Model Garden and Gemini API). Vertex AI hosts Gemini and partner models behind Google Cloud APIs; Bedrock is the AWS counterpart with a different model catalog.

### AWS Certificate Manager (ACM)

Issues and renews public TLS certificates for free and attaches them to CloudFront, load balancers and API Gateway, so you never handle a private key or a renewal date by hand.

**Why it exists:** Expired or mishandled certificates cause outages and leaks. ACM proves domain ownership through a DNS record, renews before expiry as long as that record stays, and deploys the certificate to the services that use it. AWS Private CA covers internal certificates.

**Analogy:** A passport office that renews your passport automatically and posts it straight to every border you cross.

**Gotchas:**
- Certificates for CloudFront must be in us-east-1. A certificate in your app's Region works for its ALB but does not appear in CloudFront's list.
- Renewal depends on the DNS validation record. Delete the CNAME and renewal silently fails; the certificate then expires and visitors see NET::ERR_CERT_DATE_INVALID.
- Watch the DaysToExpiry metric in CloudWatch, especially for certificates you imported yourself, which ACM never renews.
- Public ACM certificates for CloudFront, ALB and API Gateway cost nothing; AWS Private CA for internal certificates is billed monthly per CA.

**On Google Cloud:** Certificate Manager (Google-managed certificates). Google-managed certificates renew automatically for load balancers; Certificate Authority Service covers private CAs.
