/* Content: clients, edge and DNS, identity and auth. */
(function (C) {
  "use strict";
  var CLIENTS = ["client-mobile", "client-spa", "client-partner"];
  var IDPS = ["auth0", "cognito", "okta", "roll-your-own-auth"];
  C.addNodes({
    "client-mobile": {
      id: "client-mobile", tab: "infra", layer: "clients", kind: "component",
      name: "Mobile app (iOS / Android)", short: "Mobile app", icon: "📱",
      plainEnglish: "A native app on a phone that calls your API over the internet. It signs the user in once, keeps the tokens it receives, and attaches them to every request.",
      whyItExists: "Most users reach your product from a phone. A mobile app cannot keep a secret, because anyone can unpack the app, so it uses the OAuth 2.0 authorization code flow with PKCE instead of an embedded client secret.",
      analogy: "A hotel key card: you check in once at the desk, then the card opens your door without showing ID again, until it expires.",
      connects: { from: [], to: ["route53", "shield"].concat(IDPS) },
      config: {
        format: "code", lang: "text", title: "Sign-in with authorization code + PKCE (what the app does)",
        value: "1. Generate a random code_verifier; send its SHA-256 hash as code_challenge.\n2. Open the system browser at https://auth.example.com/authorize\n     ?response_type=code&client_id=<app-client-id>\n     &redirect_uri=com.example.app://callback\n     &scope=openid%20profile%20offline_access\n     &code_challenge=<hash>&code_challenge_method=S256\n3. The user signs in; the browser returns to the app with ?code=<one-time-code>.\n4. POST the code and the original code_verifier to /oauth/token.\n5. Store the refresh token in the Keychain (iOS) or Keystore (Android)."
      },
      gotchas: [
        "A 401 Unauthorized on an API call usually means the access token expired (often after 5 to 60 minutes). Use the refresh token to get a new one, and retry once.",
        "Never embed a client secret or API key in the app binary. Anyone can extract it, so mobile apps are public clients and rely on PKCE.",
        "Store tokens in the Keychain or Keystore, not in plain preferences or files that can be read from a backup or a rooted device.",
        "Use the system browser (ASWebAuthenticationSession or Custom Tabs) for sign-in, not an embedded web view, so the app never sees the password."
      ],
      gcp: { name: "Firebase Authentication SDK / Google Identity", note: "The client flow is the same OAuth 2.0 + PKCE; on Google Cloud the SDK usually comes from Firebase, which wraps token storage and refresh for you." }
    },

    "client-spa": {
      id: "client-spa", tab: "infra", layer: "clients", kind: "component",
      name: "Web browser (single-page app)", short: "Browser SPA", icon: "🌐",
      plainEnglish: "A web page whose JavaScript loads once and then calls your API in the background. The browser decides which requests to other sites are allowed (CORS) and whether cookies or tokens go along.",
      whyItExists: "A single-page app runs entirely in the user's browser, so it is a public client: it cannot hold a secret. The browser also enforces rules (CORS, cookie scopes) that your API and edge must be set up to satisfy.",
      analogy: "A customer who walks into your shop and asks the staff questions directly, while a security guard (the browser) checks which other shops they are allowed to talk to.",
      connects: { from: [], to: ["route53", "shield"].concat(IDPS) },
      config: {
        format: "json", title: "CORS response headers the API must send",
        value: {
          "Access-Control-Allow-Origin": "https://app.example.com",
          "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
          "Access-Control-Allow-Headers": "Authorization, Content-Type",
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Max-Age": "600"
        }
      },
      gotchas: [
        "A CORS failure shows in the browser console, not as a server error: the request may have succeeded, but the browser hides the response. A preflight OPTIONS request that returns 403 or 404 is a common cause.",
        "Access-Control-Allow-Origin: * cannot be combined with credentials (cookies). Name the exact origin instead.",
        "Tokens kept in localStorage can be stolen by any injected script (XSS). An HttpOnly, Secure, SameSite cookie cannot be read by JavaScript, but then you must defend against CSRF.",
        "A 401 Unauthorized after a while means the access token expired. Silent refresh needs either a refresh token (rotated) or a backend that holds the session."
      ],
      gcp: { name: "Browser client with Firebase Auth or Identity-Aware Proxy", note: "The browser rules (CORS, cookies) are identical; only the sign-in service and the edge that serves your static files change." }
    },

    "client-partner": {
      id: "client-partner", tab: "infra", layer: "clients", kind: "component",
      name: "Partner / third-party server", short: "Partner", icon: "🏢",
      plainEnglish: "Another company's server that calls your API with no person involved. It proves who it is with its own credentials instead of a user sign-in.",
      whyItExists: "Integrations such as billing, logistics or reporting are machine-to-machine. There is no user to redirect to a login page, so the caller authenticates as itself, usually with the OAuth 2.0 client credentials grant, mutual TLS or an API key.",
      analogy: "A delivery company with its own building pass: the guard checks the pass, not any one driver's face.",
      connects: { from: [], to: ["route53", "shield"].concat(IDPS) },
      config: {
        format: "code", lang: "bash", title: "Partner fetches a token, then calls the API",
        value: "# 1. Get an access token (no user involved)\ncurl -s https://auth.example.com/oauth/token \\\n  -d grant_type=client_credentials \\\n  -d client_id=<client-id> -d client_secret=<client-secret> \\\n  -d audience=api.example.com\n\n# 2. Call the API with it\ncurl -s https://api.example.com/v1/orders \\\n  -H \"Authorization: Bearer <access-token>\""
      },
      gotchas: [
        "401 Unauthorized means the token is missing, expired or has the wrong audience. 403 Forbidden means the token is valid but its scopes do not allow the call.",
        "Cache the access token until shortly before it expires. Requesting a new one per call wastes time and can hit the identity provider's rate limits (429).",
        "Keep the client secret on the partner's server only, and rotate it. A leaked secret lets anyone act as that partner.",
        "Partners behind a firewall often need a fixed IP to allow-list. An ALB's addresses change, so give them a DNS name or put an NLB (fixed IPs) in front."
      ],
      gcp: { name: "Service accounts with OAuth / ID tokens", note: "Google Cloud callers usually use service-account identities and short-lived tokens; AWS partners outside your account use client credentials, mTLS or API keys." }
    },

    shield: {
      id: "shield", tab: "infra", layer: "edge", kind: "component",
      name: "AWS Shield", short: "Shield", icon: "🛡️",
      plainEnglish: "Protection against floods of junk traffic meant to knock your site offline (DDoS attacks). It works on raw network packets and connections, before any web request is read.",
      whyItExists: "A volumetric attack can overwhelm a site with sheer traffic, whatever your code does. Shield Standard is on automatically and free for CloudFront, Route 53, Elastic Load Balancing and Global Accelerator, and absorbs common network and transport layer (L3/L4) attacks. Shield Advanced is a paid subscription with a response team and cost protection.",
      analogy: "A crowd barrier outside a stadium that stops a stampede at the gates. It does not check anyone's ticket; that is the WAF's job.",
      connects: { from: CLIENTS.concat(["route53"]), to: ["waf", "cloudfront", "alb", "nlb"] },
      config: {
        format: "yaml", title: "Shield Advanced protection for a resource (CloudFormation excerpt)",
        value: {
          CloudFrontProtection: {
            Type: "AWS::Shield::Protection",
            Properties: {
              Name: "web-distribution",
              ResourceArn: "arn:aws:cloudfront::123456789012:distribution/EEXAMPLE"
            }
          },
          Note: "Shield Standard needs no configuration. This resource needs a Shield Advanced subscription."
        }
      },
      gotchas: [
        "Shield does not read HTTP requests. SQL injection, scripts and bots that look like normal traffic pass straight through; use AWS WAF for those.",
        "Shield Advanced is a paid subscription with a long minimum term, so decide deliberately before enabling it, and note that it protects only the resources you register.",
        "A request flood that Shield does not absorb at the application layer can still show up as 503 Service Unavailable or 504 Gateway Timeout when your origin runs out of capacity.",
        "Shield Standard protects the AWS front door only. An origin that is publicly reachable by its own address can be attacked directly, so restrict it to CloudFront."
      ],
      gcp: { name: "Cloud Armor (DDoS protection)", note: "Google Cloud Armor bundles network DDoS defense and WAF rules in one product; on AWS, Shield (DDoS) and WAF (request rules) are separate services." },
      resources: ["AWS::Shield::Protection", "AWS::Shield::ProtectionGroup"]
    },

    waf: {
      id: "waf", tab: "infra", layer: "edge", kind: "component", optional: true,
      name: "AWS WAF", short: "WAF", icon: "🧱",
      plainEnglish: "A filter that reads each incoming web request and blocks the ones that look malicious, such as SQL injection or a flood from one IP address. It checks requests only, never your responses.",
      whyItExists: "Application attacks look like ordinary HTTP, so network-level protection cannot see them. A web ACL applies ordered rules: AWS managed rule groups (SQL injection, cross-site scripting, known bad inputs, bot control), your own rules, and rate-based rules that cap requests per IP. Rules like these can miss an attack made of normal-looking requests that only shows as a pattern over time; Cloudflare's Autonomous WAF (a closed beta announced in December 2026) watches traffic over time and recommends rules for a person to approve: https://blog.cloudflare.com/autonomous-waf/",
      analogy: "A bouncer who reads each guest's request at the door and turns away anyone asking for something suspicious.",
      connects: { from: ["shield"].concat(CLIENTS), to: ["cloudfront", "alb", "api-gateway"] },
      config: {
        format: "yaml", title: "Web ACL with a managed rule group and a rate limit (CloudFormation excerpt)",
        value: {
          WebAcl: {
            Type: "AWS::WAFv2::WebACL",
            Properties: {
              Scope: "CLOUDFRONT",
              DefaultAction: { Allow: {} },
              VisibilityConfig: { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: "web-acl" },
              Rules: [
                { Name: "CommonRules", Priority: 0, OverrideAction: { None: {} },
                  Statement: { ManagedRuleGroupStatement: { VendorName: "AWS", Name: "AWSManagedRulesCommonRuleSet" } },
                  VisibilityConfig: { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: "common" } },
                { Name: "RateLimitPerIp", Priority: 1, Action: { Block: {} },
                  Statement: { RateBasedStatement: { Limit: 2000, AggregateKeyType: "IP" } },
                  VisibilityConfig: { SampledRequestsEnabled: true, CloudWatchMetricsEnabled: true, MetricName: "rate" } }
              ]
            }
          }
        }
      },
      gotchas: [
        "A blocked request gets 403 Forbidden by default. A custom response can return another code such as 429 Too Many Requests for rate limits.",
        "Run new rules in Count mode first and read the sampled requests. Managed rules can block legitimate traffic (false positives), for example large JSON bodies.",
        "A web ACL attaches to CloudFront, ALB, API Gateway REST APIs, AppSync GraphQL APIs, Cognito user pools, App Runner, Verified Access, Amplify Hosting and Bedrock AgentCore Gateway. It cannot attach to a Network Load Balancer or an API Gateway HTTP API.",
        "A CloudFront web ACL must be created with scope CLOUDFRONT in us-east-1; a regional one (ALB, API Gateway) lives in the same Region as the resource.",
        "WAF inspects requests only. It does not scan responses and cannot stop a vulnerability in your code, only make common attacks harder."
      ],
      gcp: { name: "Cloud Armor security policies", note: "Cloud Armor rules attach to Google's external load balancers and include preconfigured WAF rules; AWS WAF attaches to several services but not to a Network Load Balancer." },
      resources: ["AWS::WAFv2::WebACL", "AWS::WAFv2::WebACLAssociation", "AWS::WAFv2::RuleGroup", "AWS::WAFv2::IPSet"],
    },

    cloudfront: {
      id: "cloudfront", tab: "infra", layer: "edge", kind: "component", optional: true,
      name: "Amazon CloudFront", short: "CloudFront", icon: "🌍",
      plainEnglish: "A content delivery network: a worldwide set of servers that keep copies of your responses close to users. A request that finds a copy is answered there, without reaching your servers.",
      whyItExists: "Distance adds latency and every request that reaches your Region costs capacity. CloudFront keeps copies of responses near users, keyed by path and any headers or query strings you choose. It also keeps warm connections to your origin, handles HTTPS close to the user, and is where WAF and Shield attach. Origin Shield adds a central caching layer that reduces origin load.",
      analogy: "Local branch libraries that stock popular books, so most readers never travel to the central archive.",
      connects: { from: ["waf", "shield", "route53"].concat(CLIENTS), to: ["alb", "nlb", "api-gateway", "s3"] },
      config: {
        format: "yaml", title: "Distribution with an ALB origin and a cache policy (CloudFormation excerpt)",
        value: {
          Distribution: {
            Type: "AWS::CloudFront::Distribution",
            Properties: {
              DistributionConfig: {
                Enabled: true,
                Aliases: ["app.example.com"],
                ViewerCertificate: { AcmCertificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE", SslSupportMethod: "sni-only" },
                WebACLId: "arn:aws:wafv2:us-east-1:123456789012:global/webacl/web-acl/EXAMPLE",
                Origins: [{ Id: "alb", DomainName: "my-alb-1234567890.us-east-1.elb.amazonaws.com",
                  CustomOriginConfig: { OriginProtocolPolicy: "https-only", OriginReadTimeout: 30 } }],
                DefaultCacheBehavior: { TargetOriginId: "alb", ViewerProtocolPolicy: "redirect-to-https",
                  CachePolicyId: "<cache-policy-id>" }
              }
            }
          }
        }
      },
      gotchas: [
        "A cache hit adds the response header X-Cache: Hit from cloudfront. If you see Miss from cloudfront every time, the cache key probably includes a header or cookie that changes per request.",
        "502 Bad Gateway means CloudFront could not connect to the origin or complete the TLS handshake (for example an expired or mismatched certificate). 504 Gateway Timeout means the origin did not answer within the origin response timeout (30 s by default).",
        "304 Not Modified is a normal answer to a conditional request: the browser's copy is still valid and no body is sent.",
        "Forwarding all cookies or headers to the origin lowers the hit ratio. Put only what the origin needs in the cache key.",
        "Changes to cached content take effect after the TTL, or after an invalidation. Versioned file names avoid needing invalidations."
      ],
      gcp: { name: "Cloud CDN", note: "Cloud CDN is a feature of Google's global external Application Load Balancer; CloudFront is a standalone distribution that you point at one or more origins." },
      resources: ["AWS::CloudFront::Distribution", "AWS::CloudFront::CachePolicy", "AWS::CloudFront::OriginRequestPolicy", "AWS::CloudFront::OriginAccessControl"]
    },

    route53: {
      id: "route53", tab: "infra", layer: "edge", kind: "component", inPath: false, pathNote: "DNS lookup before the request",
      name: "Amazon Route 53", short: "Route 53", icon: "🧭",
      plainEnglish: "A phone book for the internet: it turns a name like app.example.com into the address of the server to contact. It answers the lookup and never sees the web request that follows.",
      whyItExists: "Your phone or browser first asks a recursive resolver (your ISP, 8.8.8.8, or the operating system) for the name. The resolver asks Route 53's authoritative name servers, which hold your records, and caches the answer for the record's TTL. Then the client sends its HTTP request straight to the address it got. Route 53 can also pick the answer by health, latency or weight.",
      analogy: "Directory enquiries: you ask for a name, get a number, and then you call that number yourself. The directory is not on the call.",
      connects: { from: CLIENTS, to: ["cloudfront", "alb", "nlb", "api-gateway"] },
      config: {
        format: "yaml", title: "Alias record to CloudFront and a health check (CloudFormation excerpt)",
        value: {
          AppRecord: {
            Type: "AWS::Route53::RecordSet",
            Properties: {
              HostedZoneName: "example.com.",
              Name: "app.example.com.",
              Type: "A",
              AliasTarget: { DNSName: "d111111abcdef8.cloudfront.net", HostedZoneId: "Z2FDTNDATAQYW2" }
            }
          },
          ApiHealthCheck: {
            Type: "AWS::Route53::HealthCheck",
            Properties: { HealthCheckConfig: { Type: "HTTPS", FullyQualifiedDomainName: "api.example.com", ResourcePath: "/health", RequestInterval: 30, FailureThreshold: 3 } }
          }
        }
      },
      gotchas: [
        "NXDOMAIN means the name does not exist: a typo, a missing record or a delegation problem. SERVFAIL means the resolver could not get a valid answer, for example a broken DNSSEC setup or unreachable name servers.",
        "A short TTL lets clients move to a new address quickly during failover, but means more queries, and resolvers and apps sometimes keep an answer longer than the TTL. The animation uses 15 s to keep the demo short; alias records to CloudFront or a load balancer use the target's fixed TTL (60 s for a load balancer), and you choose the TTL only on ordinary records.",
        "Alias records point at AWS resources (CloudFront, ALB, API Gateway, S3 website endpoints) and work at the zone apex, where a CNAME is not allowed. Alias queries to AWS resources are free.",
        "Failover routing only reacts to health check results. A health check path that is too shallow (always 200) will not notice a broken database."
      ],
      gcp: { name: "Cloud DNS", note: "Both are authoritative DNS; Route 53 adds health-checked routing policies (latency, weighted, failover) and alias records built in, which on Google Cloud come from load balancer setup." },
      resources: ["AWS::Route53::HostedZone", "AWS::Route53::RecordSet", "AWS::Route53::HealthCheck"],
    },

    auth0: {
      id: "auth0", tab: "infra", layer: "auth", kind: "component", inPath: false, pathNote: "issues tokens at sign-in, not on every request",
      name: "Auth0 (by Okta)", short: "Auth0", icon: "🔐",
      plainEnglish: "A hosted login service for the customers of your app. It handles sign-up, passwords, social logins and multi-factor prompts, and hands your app a signed token.",
      whyItExists: "Building login safely is slow and risky. Auth0 provides a hosted login page, many social and enterprise connections, and Actions (small scripts that run during login to add claims or block users). Auth0 has been part of Okta since 2021.",
      analogy: "A professional security desk you hire for your building, instead of training your own guards.",
      connects: { from: CLIENTS, to: ["jwt", "user-token-auth", "service-auth"] },
      config: {
        format: "code", lang: "js", title: "An Auth0 Action that adds a claim to the access token",
        value: "exports.onExecutePostLogin = async (event, api) => {\n  const ns = \"https://api.example.com/\";\n  api.accessToken.setCustomClaim(ns + \"roles\", event.authorization?.roles ?? []);\n};"
      },
      gotchas: [
        "A 401 from your API after login usually means the audience (API identifier) was not requested, so Auth0 issued an opaque or wrong-audience token. Check the audience parameter.",
        "Use namespaced claim names (such as https://api.example.com/roles) to avoid collisions. Plain names are allowed, except on access tokens for Auth0's own APIs, where they are silently dropped.",
        "Pricing is by monthly active users, and features such as enterprise connections or MFA sit in higher plans. Cost grows with success, so model it early.",
        "Login depends on a third party: if Auth0 is unreachable, new sign-ins fail, though already issued tokens still work until they expire."
      ],
      gcp: { name: "Identity Platform (or Auth0 on Google Cloud)", note: "Auth0 is cloud-neutral and works the same on either cloud; Google's native option is Identity Platform / Firebase Authentication." },
      option: {
        summary: "Hosted customer identity from Okta, with strong developer tooling.",
        pros: ["Very good docs, SDKs and Actions", "Many social and enterprise logins built in", "Cloud-neutral, so not tied to AWS"],
        cons: ["Priced per monthly active user, which grows quickly", "Third-party dependency for every sign-in", "Some features only in higher plans"],
        bestFor: "Customer-facing apps where developer speed and flexible login options matter more than cost per user."
      }
    },

    cognito: {
      id: "cognito", tab: "infra", layer: "auth", kind: "component", inPath: false, pathNote: "issues tokens at sign-in, not on every request",
      name: "Amazon Cognito", short: "Cognito", icon: "🪪",
      plainEnglish: "AWS's login service for app users. A user pool handles sign-up and sign-in and issues JWTs, and an identity pool trades a login for temporary AWS credentials.",
      whyItExists: "If your stack is already on AWS, Cognito plugs in directly: API Gateway can check its tokens with a JWT or Cognito authorizer, and an ALB can run the sign-in itself with authenticate-cognito. User pools come in feature tiers (Lite, Essentials, Plus) with a hosted UI (managed login) and a per-user price.",
      analogy: "The membership desk of the AWS building: it issues passes the AWS doors already know how to read.",
      connects: { from: CLIENTS, to: ["jwt", "user-token-auth", "api-gateway", "alb", "iam"] },
      config: {
        format: "yaml", title: "User pool and app client (CloudFormation excerpt)",
        value: {
          UserPool: {
            Type: "AWS::Cognito::UserPool",
            Properties: {
              UserPoolName: "example-users",
              UsernameAttributes: ["email"],
              MfaConfiguration: "OPTIONAL",
              Policies: { PasswordPolicy: { MinimumLength: 12 } }
            }
          },
          AppClient: {
            Type: "AWS::Cognito::UserPoolClient",
            Properties: {
              UserPoolId: "!Ref UserPool",
              GenerateSecret: false,
              AllowedOAuthFlowsUserPoolClient: true,
              AllowedOAuthFlows: ["code"],
              AllowedOAuthScopes: ["openid", "email"],
              CallbackURLs: ["https://app.example.com/callback"],
              SupportedIdentityProviders: ["COGNITO"]
            }
          }
        }
      },
      gotchas: [
        "User pools and identity pools are different things. A user pool authenticates people and returns JWTs. An identity pool exchanges a token for temporary AWS credentials (for example to upload straight to S3).",
        "API Gateway returns 401 Unauthorized when the token is expired or from the wrong pool, and 403 Forbidden when a scope check fails. Prefer access tokens for APIs: they carry scopes. A REST API Cognito authorizer accepts an ID token only when no scopes are configured.",
        "A user pool's sign-in attributes (such as email as the username) cannot be changed after the pool is created, so decide at the start.",
        "Customizing the hosted login page and token claims is more limited than in Auth0, and the lowest tier does not include every feature, so check which tier you need."
      ],
      gcp: { name: "Identity Platform / Firebase Authentication", note: "Cognito user pools map to Identity Platform for sign-in; identity pools (AWS credentials) map to Workload Identity Federation and service accounts." },
      resources: ["AWS::Cognito::UserPool", "AWS::Cognito::UserPoolClient", "AWS::Cognito::UserPoolDomain", "AWS::Cognito::IdentityPool"],
      option: {
        summary: "AWS-native sign-in service issuing JWTs, with optional AWS credentials via identity pools.",
        pros: ["Direct integration with API Gateway and ALB", "10,000 free monthly active users on Lite and Essentials (none on Plus)", "No extra vendor if you are already on AWS"],
        cons: ["Less flexible login customization", "Some settings cannot change after creation", "Feature tiers (Lite, Essentials, Plus) add planning work"],
        bestFor: "AWS-centered apps that want managed sign-in with the least glue."
      },
    },

    okta: {
      id: "okta", tab: "infra", layer: "auth", kind: "component", inPath: false, pathNote: "issues tokens at sign-in, not on every request",
      name: "Okta Workforce Identity", short: "Okta", icon: "🏛️",
      plainEnglish: "A single sign-on service for a company's employees and partners. People sign in once and then open many internal and business apps without logging in again.",
      whyItExists: "Companies need one place to control who can reach which app, to turn off a leaver's access everywhere at once, and to sign in with company credentials. Okta speaks SAML and OIDC to your apps, syncs users from sources like Active Directory, and handles lifecycle (join, move, leave) through SCIM.",
      analogy: "The staff badge office: one badge opens every internal door, and when someone leaves, one revocation closes them all.",
      connects: { from: CLIENTS, to: ["jwt", "user-token-auth", "iam"] },
      config: {
        format: "yaml", title: "Typical OIDC app settings registered in Okta (illustrative)",
        value: {
          application: "Orders admin",
          signInMethod: "OIDC - Web Application",
          grantTypes: ["authorization_code"],
          redirectUris: ["https://admin.example.com/callback"],
          issuer: "https://example.okta.com/oauth2/default",
          assignedGroups: ["engineering", "support"]
        }
      },
      gotchas: [
        "SAML sign-ins fail with a generic error when the assertion's audience, ACS URL or clock time does not match. Check the metadata on both sides and keep server clocks in sync.",
        "OIDC apps return 401 Unauthorized from your API when the token issuer does not match the authorization server you configured (the org server and a custom server issue different tokens).",
        "Workforce Identity is for employees and B2B. Large consumer user bases are usually better served by a customer identity product, which is priced for that.",
        "Disabling a user in Okta stops new sign-ins, but tokens already issued stay valid until they expire."
      ],
      gcp: { name: "Cloud Identity / Google Workspace SSO", note: "Google Cloud ties workforce SSO to Cloud Identity; Okta is cloud-neutral, and federates into AWS IAM Identity Center or Google Cloud with SAML or OIDC." },
      option: {
        summary: "Workforce SSO with SAML/OIDC and automated user lifecycle.",
        pros: ["Central access control across many apps", "SAML and OIDC with a large app catalog", "Automated onboarding and offboarding (SCIM)"],
        cons: ["Priced per user, aimed at organizations", "Not designed for millions of consumers", "Another vendor to depend on for sign-in"],
        bestFor: "Internal tools and B2B apps where employees or partner staff sign in with company accounts."
      }
    },

    "roll-your-own-auth": {
      id: "roll-your-own-auth", tab: "infra", layer: "auth", kind: "component", inPath: false, pathNote: "issues tokens at sign-in, not on every request",
      name: "Roll-your-own auth", short: "Own auth", icon: "🛠️",
      plainEnglish: "A login service you write and run yourself. You store the passwords (as salted hashes), create sessions or sign tokens, and handle resets and multi-factor codes.",
      whyItExists: "It gives full control over data, user experience and cost, and avoids a vendor. In return you own everything: hashing with argon2 or bcrypt, session or JWT signing, signing-key rotation, MFA, rate limiting against password guessing, and secure account recovery.",
      analogy: "Making your own door locks. You can, and it may suit you, but one design flaw is a burglary.",
      connects: { from: CLIENTS, to: ["jwt", "user-token-auth", "kms", "secrets-manager"] },
      config: {
        format: "code", lang: "js", title: "Password check and token issue (Node.js sketch, not production-ready)",
        value: "import argon2 from \"argon2\";\nimport { SignJWT } from \"jose\";\n\nasync function login(email, password) {\n  const user = await db.users.findByEmail(email);\n  // Verify against a dummy hash when the user is missing, to keep timing similar.\n  const ok = await argon2.verify(user?.passwordHash ?? DUMMY_HASH, password);\n  if (!user || !ok) throw new HttpError(401, \"Invalid credentials\");\n  return new SignJWT({ scope: \"read:orders\" })\n    .setProtectedHeader({ alg: \"RS256\", kid: currentKeyId })\n    .setIssuer(\"https://auth.example.com/\").setSubject(user.id)\n    .setAudience(\"api.example.com\").setExpirationTime(\"15m\")\n    .sign(privateKey); // private key kept in KMS or Secrets Manager\n}"
      },
      gotchas: [
        "Never store passwords in plain text or with a fast hash such as SHA-256. Use argon2id or bcrypt with a per-user salt and a tuned cost.",
        "Without rate limiting and lockout you are open to credential stuffing: return 429 Too Many Requests, and keep error messages identical for wrong user and wrong password.",
        "Signing keys need rotation. Publish public keys at a JWKS endpoint with key ids (kid) so you can add a new key before retiring the old one.",
        "Account recovery (reset email links, MFA reset) is the usual weak point attackers go after, and it is easy to underestimate.",
        "Compliance, breach response and audits become your job. A single bug can expose every user."
      ],
      gcp: { name: "Self-managed on Cloud Run / GKE (or Identity Platform)", note: "The risks are identical on any cloud; the difference is only where you store signing keys, in Cloud KMS rather than AWS KMS." },
      option: {
        summary: "Your own login service, with full control and full responsibility.",
        pros: ["No per-user fees or vendor lock-in", "Full control of data and login flow", "Can fit unusual requirements"],
        cons: ["You own every security detail and incident", "MFA, recovery and rotation take real ongoing work", "Slower to build than a managed service", "Hard to match the audit trail vendors provide"],
        bestFor: "Teams with security expertise and requirements that no managed provider meets."
      }
    },

    jwt: {
      id: "jwt", tab: "infra", layer: "auth", kind: "pattern",
      name: "JSON Web Token (JWT)", short: "JWT", icon: "🎟️",
      plainEnglish: "A small signed piece of text that says who the caller is and what they may do. Any server holding the issuer's public key can check it without calling the login service.",
      whyItExists: "Asking the login service on every request would make it a bottleneck. A JWT carries its claims and a signature, so each service verifies it locally and statelessly. The trade-off is that a token stays valid until it expires.",
      analogy: "A concert wristband with a tamper-proof seal: staff check the seal and the date, without phoning the box office.",
      connects: { from: IDPS.concat(["user-token-auth"]), to: ["api-gateway", "alb", "graphql-gateway", "bff", "lambda"] },
      config: {
        format: "yaml", title: "API Gateway JWT authorizer checking issuer and audience (CloudFormation excerpt)",
        value: {
          JwtAuthorizer: {
            Type: "AWS::ApiGatewayV2::Authorizer",
            Properties: {
              ApiId: "!Ref HttpApi", AuthorizerType: "JWT", Name: "jwt",
              IdentitySource: ["$request.header.Authorization"],
              JwtConfiguration: { Issuer: "https://auth.example.com/", Audience: ["api.example.com"] }
            }
          }
        }
      },
      gotchas: [
        "Return 401 Unauthorized when the token is expired, malformed or fails verification, and 403 Forbidden when it is valid but lacks the needed scope.",
        "Never accept alg: none, and pin the algorithms you allow. A library that trusts the token's own alg header can be tricked into skipping or confusing the signature check.",
        "Always validate iss (issuer), aud (audience) and exp (expiry), not just the signature. A valid token for another API is still the wrong token.",
        "Revoking a JWT before it expires is hard because nobody asks the issuer. Keep access tokens short-lived (minutes) and use refresh tokens that can be revoked.",
        "The payload is readable by anyone who holds the token. Do not put secrets or private data in it."
      ],
      gcp: { name: "Google-signed ID tokens / Firebase Auth tokens (JWT)", note: "JWT is an open standard and works the same; Google Cloud services such as API Gateway and Cloud Run check JWTs the same way, using the issuer's JWKS." },
      extras: {
        token: {
          header: { alg: "RS256", typ: "JWT", kid: "example-key-1" },
          payload: { iss: "https://auth.example.com/", sub: "user_123", aud: "api.example.com", exp: 1767225600, iat: 1767222000, scope: "read:orders" },
          signature: "fake-signature-not-valid"
        },
        notes: {
          header: "Says how the token was signed (alg) and which key to use (kid); it is only base64url encoded, not encrypted.",
          payload: "Holds the claims such as who (sub), who issued it (iss), who it is for (aud) and when it expires (exp); it is only base64url encoded, so anyone can read it.",
          signature: "Proves the header and payload were not changed; the API verifies it with the issuer's public key from its JWKS endpoint."
        }
      }
    },

    "user-token-auth": {
      id: "user-token-auth", tab: "infra", layer: "auth", kind: "pattern",
      name: "User-to-service auth (OAuth 2.0 / OIDC)", short: "User tokens", icon: "👤",
      plainEnglish: "How an app proves which signed-in person is calling your API. The person signs in with the identity provider, and the app sends the resulting access token with each request.",
      whyItExists: "Your API should not handle passwords. OpenID Connect (OIDC) adds identity on top of OAuth 2.0. After sign-in (the authorization code flow with PKCE) the app gets two tokens: an ID token that says who the user is, and an access token that says what the app may do. The app sends the access token in the Authorization: Bearer header.",
      analogy: "You show ID once at the front desk, get a visitor badge, and then each office checks the badge, not your ID.",
      connects: { from: CLIENTS.concat(IDPS), to: ["jwt", "api-gateway", "alb", "bff", "graphql-gateway"] },
      config: {
        format: "yaml", title: "Flow summary (authorization code + PKCE)",
        value: {
          steps: [
            "App redirects the user to the identity provider with a code_challenge",
            "User signs in; provider redirects back with a one-time code",
            "App exchanges code + code_verifier for tokens at the token endpoint",
            "App calls the API with Authorization: Bearer <access-token>",
            "API verifies the JWT (issuer, audience, expiry, scope)"
          ],
          idToken: "for the app: who signed in",
          accessToken: "for the API: what the app may do",
          refreshToken: "for the app: get a new access token without signing in"
        }
      },
      gotchas: [
        "Do not send the ID token to your API as if it were an access token. APIs check the access token's audience and scope.",
        "401 Unauthorized means no valid token (missing, expired, bad signature). 403 Forbidden means the token is valid but not allowed to do this.",
        "Do not use the implicit flow or put tokens in URLs for new apps. Use authorization code with PKCE, including for single-page apps.",
        "Check the redirect URI exactly. A loose match lets an attacker capture the authorization code."
      ],
      gcp: { name: "Google Identity / OAuth 2.0 and OIDC", note: "The flow is the same standard; Google Cloud API Gateway and Identity-Aware Proxy validate the tokens, where AWS uses API Gateway authorizers or an ALB." },
      extras: {
        examples: [
          {
            title: "API request with an access token", format: "code", lang: "http",
            value: "GET /v1/orders HTTP/1.1\nHost: api.example.com\nAuthorization: Bearer <access-token>\nAccept: application/json"
          },
          {
            title: "Express middleware that verifies the token (jose)", format: "code", lang: "js",
            value: "import { createRemoteJWKSet, jwtVerify } from \"jose\";\n\nconst jwks = createRemoteJWKSet(new URL(\"https://auth.example.com/.well-known/jwks.json\"));\n\nexport async function requireAuth(req, res, next) {\n  const token = req.headers.authorization?.replace(/^Bearer /, \"\");\n  if (!token) return res.status(401).json({ error: \"missing token\" });\n  try {\n    const { payload } = await jwtVerify(token, jwks, {\n      issuer: \"https://auth.example.com/\",\n      audience: \"api.example.com\",\n      algorithms: [\"RS256\"],\n    });\n    req.user = payload;\n    next();\n  } catch {\n    res.status(401).json({ error: \"invalid or expired token\" });\n  }\n}"
          }
        ]
      }
    },

    "service-auth": {
      id: "service-auth", tab: "infra", layer: "auth", kind: "pattern",
      name: "Service-to-service auth", short: "Service auth", icon: "🤝",
      plainEnglish: "How one server proves its identity to another when no person is involved. It usually swaps an ID and secret for a token (OAuth client credentials), shows a certificate on both ends (mutual TLS), or signs the request with AWS keys (IAM SigV4).",
      whyItExists: "Services and partners call each other without a user to sign in. Each method trades convenience for control: client credentials fits any HTTP API, mutual TLS proves identity at the connection level with certificates, and SigV4 lets AWS check callers against IAM policies.",
      analogy: "Two companies exchanging authorized-signatory letters, a shared passcode, or checking each other's company stamps.",
      connects: { from: ["client-partner"], to: ["api-gateway", "alb", "nlb", "iam", "secrets-manager"] },
      config: {
        format: "yaml", title: "Choosing a method", 
        value: {
          clientCredentials: "OAuth token from your identity provider; works for any HTTP API and external partners",
          mutualTls: "Both sides present certificates during the TLS handshake; strong, but you manage certificates",
          iamSigV4: "Caller signs the request with AWS credentials; API Gateway or a Lambda URL checks IAM",
          apiKey: "A simple shared secret; identifies a caller and meters usage but is weak proof of identity"
        }
      },
      gotchas: [
        "SigV4 requests fail with 403 Forbidden (signature mismatch or missing permission) when the clock is off by more than about 5 minutes, the Region or service name in the signature is wrong, or the IAM policy lacks the action.",
        "With mutual TLS the failure happens before HTTP: a missing or untrusted client certificate shows as a TLS handshake error, not a status code.",
        "Client secrets and private keys belong in Secrets Manager or the platform's identity, never in source code. Prefer short-lived credentials such as IAM roles where both sides are in AWS.",
        "API keys are for usage plans and identification, not strong authentication. Pair them with another method for sensitive APIs."
      ],
      gcp: { name: "Service accounts, ID tokens and mTLS (Cloud Run IAM, Traffic Director)", note: "On Google Cloud service-to-service calls typically use service-account ID tokens checked by IAM; on AWS you choose between IAM SigV4 inside AWS and client credentials or mTLS across accounts." },
      extras: {
        examples: [
          {
            title: "Client credentials: request a token", format: "code", lang: "bash",
            value: "curl -s https://auth.example.com/oauth/token \\\n  -d grant_type=client_credentials \\\n  -d client_id=<client-id> \\\n  -d client_secret=<client-secret> \\\n  -d scope=read:orders"
          },
          {
            title: "Mutual TLS: API Gateway custom domain truststore (CloudFormation excerpt)", format: "code", lang: "yaml",
            value: "DomainName:\n  Type: AWS::ApiGatewayV2::DomainName\n  Properties:\n    DomainName: api.example.com\n    DomainNameConfigurations:\n      - CertificateArn: arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE\n    MutualTlsAuthentication:\n      TruststoreUri: s3://example-truststore/partners.pem"
          },
          {
            title: "IAM SigV4: policy allowing a caller to invoke one API", format: "code", lang: "json",
            value: "{\n  \"Version\": \"2012-10-17\",\n  \"Statement\": [{\n    \"Effect\": \"Allow\",\n    \"Action\": \"execute-api:Invoke\",\n    \"Resource\": \"arn:aws:execute-api:us-east-1:123456789012:a1b2c3d4e5/prod/GET/orders\"\n  }]\n}"
          }
        ]
      }
    }
  });
})(window.CATALOG);
