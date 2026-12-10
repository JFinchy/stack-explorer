# Infrastructure: Identity and auth

> Audio id: `infra-auth`. Save the NotebookLM audio as `audio/infra-auth.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on who is calling? An identity provider signs a token at login, and every later request carries it.

## Identity and auth

Who is calling? An identity provider signs a token at login, and every later request carries it.

**Choice on the page: Identity provider.** Options: Auth0 (by Okta), Amazon Cognito, Okta Workforce Identity, Roll-your-own auth.

**Interactive widget: JWT anatomy.** A JSON Web Token is three encoded parts joined by dots (base64url: anyone can decode it; it is not encrypted). This one is fake.

**Interactive widget: User-to-service vs service-to-service.** A person signing in and a server calling a server prove who they are in different ways.

### Auth0 (by Okta) (Auth0)

A hosted login service for the customers of your app. It handles sign-up, passwords, social logins and multi-factor prompts, and hands your app a signed token.

**Why it exists:** Building login safely is slow and risky. Auth0 provides a hosted login page, many social and enterprise connections, and Actions (small scripts that run during login to add claims or block users). Auth0 has been part of Okta since 2021.

**Analogy:** A professional security desk you hire for your building, instead of training your own guards.

**As a choice:** Hosted customer identity from Okta, with strong developer tooling.

Pros:
- Very good docs, SDKs and Actions
- Many social and enterprise logins built in
- Cloud-neutral, so not tied to AWS

Cons:
- Priced per monthly active user, which grows quickly
- Third-party dependency for every sign-in
- Some features only in higher plans

**Best for:** Customer-facing apps where developer speed and flexible login options matter more than cost per user.

**Gotchas:**
- A 401 from your API after login usually means the audience (API identifier) was not requested, so Auth0 issued an opaque or wrong-audience token. Check the audience parameter.
- Use namespaced claim names (such as https://api.example.com/roles) to avoid collisions. Plain names are allowed, except on access tokens for Auth0's own APIs, where they are silently dropped.
- Pricing is by monthly active users, and features such as enterprise connections or MFA sit in higher plans. Cost grows with success, so model it early.
- Login depends on a third party: if Auth0 is unreachable, new sign-ins fail, though already issued tokens still work until they expire.

**On Google Cloud:** Identity Platform (or Auth0 on Google Cloud). Auth0 is cloud-neutral and works the same on either cloud; Google's native option is Identity Platform / Firebase Authentication.

### Amazon Cognito (Cognito)

AWS's login service for app users. A user pool handles sign-up and sign-in and issues JWTs, and an identity pool trades a login for temporary AWS credentials.

**Why it exists:** If your stack is already on AWS, Cognito plugs in directly: API Gateway can check its tokens with a JWT or Cognito authorizer, and an ALB can run the sign-in itself with authenticate-cognito. User pools come in feature tiers (Lite, Essentials, Plus) with a hosted UI (managed login) and a per-user price.

**Analogy:** The membership desk of the AWS building: it issues passes the AWS doors already know how to read.

**As a choice:** AWS-native sign-in service issuing JWTs, with optional AWS credentials via identity pools.

Pros:
- Direct integration with API Gateway and ALB
- 10,000 free monthly active users on Lite and Essentials (none on Plus)
- No extra vendor if you are already on AWS

Cons:
- Less flexible login customization
- Some settings cannot change after creation
- Feature tiers (Lite, Essentials, Plus) add planning work

**Best for:** AWS-centered apps that want managed sign-in with the least glue.

**Gotchas:**
- User pools and identity pools are different things. A user pool authenticates people and returns JWTs. An identity pool exchanges a token for temporary AWS credentials (for example to upload straight to S3).
- API Gateway returns 401 Unauthorized when the token is expired or from the wrong pool, and 403 Forbidden when a scope check fails. Prefer access tokens for APIs: they carry scopes. A REST API Cognito authorizer accepts an ID token only when no scopes are configured.
- A user pool's sign-in attributes (such as email as the username) cannot be changed after the pool is created, so decide at the start.
- Customizing the hosted login page and token claims is more limited than in Auth0, and the lowest tier does not include every feature, so check which tier you need.

**On Google Cloud:** Identity Platform / Firebase Authentication. Cognito user pools map to Identity Platform for sign-in; identity pools (AWS credentials) map to Workload Identity Federation and service accounts.

### Okta Workforce Identity (Okta)

A single sign-on service for a company's employees and partners. People sign in once and then open many internal and business apps without logging in again.

**Why it exists:** Companies need one place to control who can reach which app, to turn off a leaver's access everywhere at once, and to sign in with company credentials. Okta speaks SAML and OIDC to your apps, syncs users from sources like Active Directory, and handles lifecycle (join, move, leave) through SCIM.

**Analogy:** The staff badge office: one badge opens every internal door, and when someone leaves, one revocation closes them all.

**As a choice:** Workforce SSO with SAML/OIDC and automated user lifecycle.

Pros:
- Central access control across many apps
- SAML and OIDC with a large app catalog
- Automated onboarding and offboarding (SCIM)

Cons:
- Priced per user, aimed at organizations
- Not designed for millions of consumers
- Another vendor to depend on for sign-in

**Best for:** Internal tools and B2B apps where employees or partner staff sign in with company accounts.

**Gotchas:**
- SAML sign-ins fail with a generic error when the assertion's audience, ACS URL or clock time does not match. Check the metadata on both sides and keep server clocks in sync.
- OIDC apps return 401 Unauthorized from your API when the token issuer does not match the authorization server you configured (the org server and a custom server issue different tokens).
- Workforce Identity is for employees and B2B. Large consumer user bases are usually better served by a customer identity product, which is priced for that.
- Disabling a user in Okta stops new sign-ins, but tokens already issued stay valid until they expire.

**On Google Cloud:** Cloud Identity / Google Workspace SSO. Google Cloud ties workforce SSO to Cloud Identity; Okta is cloud-neutral, and federates into AWS IAM Identity Center or Google Cloud with SAML or OIDC.

### Roll-your-own auth (Own auth)

A login service you write and run yourself. You store the passwords (as salted hashes), create sessions or sign tokens, and handle resets and multi-factor codes.

**Why it exists:** It gives full control over data, user experience and cost, and avoids a vendor. In return you own everything: hashing with argon2 or bcrypt, session or JWT signing, signing-key rotation, MFA, rate limiting against password guessing, and secure account recovery.

**Analogy:** Making your own door locks. You can, and it may suit you, but one design flaw is a burglary.

**As a choice:** Your own login service, with full control and full responsibility.

Pros:
- No per-user fees or vendor lock-in
- Full control of data and login flow
- Can fit unusual requirements

Cons:
- You own every security detail and incident
- MFA, recovery and rotation take real ongoing work
- Slower to build than a managed service
- Hard to match the audit trail vendors provide

**Best for:** Teams with security expertise and requirements that no managed provider meets.

**Gotchas:**
- Never store passwords in plain text or with a fast hash such as SHA-256. Use argon2id or bcrypt with a per-user salt and a tuned cost.
- Without rate limiting and lockout you are open to credential stuffing: return 429 Too Many Requests, and keep error messages identical for wrong user and wrong password.
- Signing keys need rotation. Publish public keys at a JWKS endpoint with key ids (kid) so you can add a new key before retiring the old one.
- Account recovery (reset email links, MFA reset) is the usual weak point attackers go after, and it is easy to underestimate.
- Compliance, breach response and audits become your job. A single bug can expose every user.

**On Google Cloud:** Self-managed on Cloud Run / GKE (or Identity Platform). The risks are identical on any cloud; the difference is only where you store signing keys, in Cloud KMS rather than AWS KMS.

### JSON Web Token (JWT) (JWT)

A small signed piece of text that says who the caller is and what they may do. Any server holding the issuer's public key can check it without calling the login service.

**Why it exists:** Asking the login service on every request would make it a bottleneck. A JWT carries its claims and a signature, so each service verifies it locally and statelessly. The trade-off is that a token stays valid until it expires.

**Analogy:** A concert wristband with a tamper-proof seal: staff check the seal and the date, without phoning the box office.

**Gotchas:**
- Return 401 Unauthorized when the token is expired, malformed or fails verification, and 403 Forbidden when it is valid but lacks the needed scope.
- Never accept alg: none, and pin the algorithms you allow. A library that trusts the token's own alg header can be tricked into skipping or confusing the signature check.
- Always validate iss (issuer), aud (audience) and exp (expiry), not just the signature. A valid token for another API is still the wrong token.
- Revoking a JWT before it expires is hard because nobody asks the issuer. Keep access tokens short-lived (minutes) and use refresh tokens that can be revoked.
- The payload is readable by anyone who holds the token. Do not put secrets or private data in it.

**On Google Cloud:** Google-signed ID tokens / Firebase Auth tokens (JWT). JWT is an open standard and works the same; Google Cloud services such as API Gateway and Cloud Run check JWTs the same way, using the issuer's JWKS.

### User-to-service auth (OAuth 2.0 / OIDC) (User tokens)

How an app proves which signed-in person is calling your API. The person signs in with the identity provider, and the app sends the resulting access token with each request.

**Why it exists:** Your API should not handle passwords. OpenID Connect (OIDC) adds identity on top of OAuth 2.0. After sign-in (the authorization code flow with PKCE) the app gets two tokens: an ID token that says who the user is, and an access token that says what the app may do. The app sends the access token in the Authorization: Bearer header.

**Analogy:** You show ID once at the front desk, get a visitor badge, and then each office checks the badge, not your ID.

**Gotchas:**
- Do not send the ID token to your API as if it were an access token. APIs check the access token's audience and scope.
- 401 Unauthorized means no valid token (missing, expired, bad signature). 403 Forbidden means the token is valid but not allowed to do this.
- Do not use the implicit flow or put tokens in URLs for new apps. Use authorization code with PKCE, including for single-page apps.
- Check the redirect URI exactly. A loose match lets an attacker capture the authorization code.

**On Google Cloud:** Google Identity / OAuth 2.0 and OIDC. The flow is the same standard; Google Cloud API Gateway and Identity-Aware Proxy validate the tokens, where AWS uses API Gateway authorizers or an ALB.

### Service-to-service auth (Service auth)

How one server proves its identity to another when no person is involved. It usually swaps an ID and secret for a token (OAuth client credentials), shows a certificate on both ends (mutual TLS), or signs the request with AWS keys (IAM SigV4).

**Why it exists:** Services and partners call each other without a user to sign in. Each method trades convenience for control: client credentials fits any HTTP API, mutual TLS proves identity at the connection level with certificates, and SigV4 lets AWS check callers against IAM policies.

**Analogy:** Two companies exchanging authorized-signatory letters, a shared passcode, or checking each other's company stamps.

**Gotchas:**
- SigV4 requests fail with 403 Forbidden (signature mismatch or missing permission) when the clock is off by more than about 5 minutes, the Region or service name in the signature is wrong, or the IAM policy lacks the action.
- With mutual TLS the failure happens before HTTP: a missing or untrusted client certificate shows as a TLS handshake error, not a status code.
- Client secrets and private keys belong in Secrets Manager or the platform's identity, never in source code. Prefer short-lived credentials such as IAM roles where both sides are in AWS.
- API keys are for usage plans and identification, not strong authentication. Pair them with another method for sensitive APIs.

**On Google Cloud:** Service accounts, ID tokens and mTLS (Cloud Run IAM, Traffic Director). On Google Cloud service-to-service calls typically use service-account ID tokens checked by IAM; on AWS you choose between IAM SigV4 inside AWS and client credentials or mTLS across accounts.
