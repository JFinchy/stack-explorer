/* Content: connection and protocols (HTTP basics, HTTP/1.1, HTTP/2, HTTP/3, TCP and UDP, TLS, certificates)
   on the Frontend tab, plus where TLS ends and AWS Certificate Manager on the Infrastructure tab. */
(function (C) {
  "use strict";
  C.addNodes({
    // ---------------- Frontend: connection and protocols ----------------
    "http-basics": {
      id: "http-basics", tab: "frontend", layer: "fe-connection", kind: "component", inPath: false, pathNote: "the language every request speaks",
      name: "HTTP requests and responses", short: "HTTP basics", icon: "📨",
      plainEnglish: "Every request is a method (GET, POST…), a path and some headers; every response is a status code, headers and a body. HTTPS is the same messages sent inside an encrypted TLS connection.",
      whyItExists: "HTTP gives browsers, servers, CDNs and proxies one shared vocabulary. Methods say what the client wants and whether repeating it is safe, status codes say what happened in a way any tool understands, and headers carry caching, cookies and security rules.",
      analogy: "A standard order form: the box you tick (GET, POST) says what you want, and the reply slip has a numbered outcome (200 done, 404 no such item, 503 come back later).",
      connects: { from: ["persona-human", "persona-seo-bot", "persona-ai-agent"], to: ["http-2", "tls-handshake", "fe-cdn", "security-headers"] },
      config: { format: "code", lang: "http", title: "One request and its response (HTTP/1.1 text form)",
        value: "GET /pricing HTTP/1.1\nHost: www.example.com\nAccept: text/html\nCookie: __Host-session=EXAMPLE\n\nHTTP/1.1 200 OK\nContent-Type: text/html; charset=utf-8\nCache-Control: public, max-age=0, s-maxage=60\nContent-Length: 18342\n\n<!doctype html>…\n\n# Status families\n# 1xx  informational (101 Switching Protocols, 103 Early Hints)\n# 2xx  success       (200 OK, 201 Created, 204 No Content)\n# 3xx  redirection   (301/308 moved for good, 302/307 for now, 304 Not Modified)\n# 4xx  your request  (400, 401 who are you?, 403 not allowed, 404, 429 slow down)\n# 5xx  the server    (500 bug, 502 bad upstream, 503 overloaded, 504 upstream timed out)\n\n# Safe: GET, HEAD (read only)   Idempotent: GET, PUT, DELETE (repeat = same result)\n# POST is neither: retrying it can create two orders unless you use an idempotency key" },
      gotchas: [
        "401 Unauthorized means \"I don't know who you are\" (sign in), while 403 Forbidden means \"I know who you are and the answer is no\". Mixing them up confuses clients that retry or redirect to login.",
        "301 and 302 let browsers change a POST into a GET on redirect; 307 and 308 keep the method and body. Use 308 for a permanent API move.",
        "502, 503 and 504 all come from a proxy or load balancer in front of your app: 502 bad answer from upstream, 503 nothing healthy or overloaded, 504 upstream too slow. Check which hop said it.",
        "Browsers and proxies retry idempotent requests on a dropped connection, but not POST. Make POST safe to repeat with an idempotency key.",
        "Send plain-HTTP visitors to HTTPS with a 301 or 308 redirect, then HSTS so the browser never tries HTTP again."
      ],
      standard: { name: "HTTP Semantics (RFC 9110), HTTP Caching (RFC 9111)", note: "RFC 9110 defines methods, status codes and headers once for every HTTP version; versions differ only in how the messages travel." }
    },
    "http-1-1": {
      id: "http-1-1", tab: "frontend", layer: "fe-connection", kind: "pattern", inPath: false, pathNote: "one request at a time per connection",
      name: "HTTP/1.1", short: "HTTP/1.1", icon: "1️⃣",
      plainEnglish: "Requests are plain text sent over TCP, one at a time per connection: the next request waits for the previous response. Browsers open about six connections per host to work around it.",
      whyItExists: "HTTP/1.1 (1997) added keep-alive connections and the Host header, which made shared hosting and CDNs possible. It is still the fallback every client and server speaks, and the version most tools, proxies and curl debug output show.",
      analogy: "Six checkout lanes, each serving one customer at a time: a slow customer holds up everyone behind them in that lane.",
      connects: { from: ["http-basics", "tcp-udp"], to: ["tls-handshake", "fe-cdn"] },
      config: { format: "code", lang: "text", title: "Why pages loaded over HTTP/1.1 look like a waterfall",
        value: "connection 1: index.html ──────► app.js ──────► img1.png ──►\nconnection 2:                    app.css ─────► img2.png ──►\n...          (up to ~6 per host, each with its own TCP + TLS handshake)\n\nold workarounds: bundling, image sprites, inlining, domain sharding (static1., static2.)\nthey hurt under HTTP/2, where one connection carries everything" },
      gotchas: [
        "Head-of-line blocking: a slow response holds its connection, so other files queue behind it. Pages with many small files feel slow on high-latency networks.",
        "Each extra connection pays its own TCP and TLS handshake, and repeated headers (cookies) are sent uncompressed on every request.",
        "Behind CloudFront or an ALB, the browser may speak HTTP/2 while the hop to your app is HTTP/1.1. That is normal; check which hop a 502 or 504 came from."
      ],
      standard: { name: "HTTP/1.1 (RFC 9112)", note: "Universally supported and still used between proxies, load balancers and origins." },
      option: {
        summary: "Text protocol, one request in flight per connection, about six connections per host.",
        pros: ["Every client, proxy and tool speaks it", "Easy to read and debug as text", "Fine for simple APIs and server-to-server calls"],
        cons: ["Head-of-line blocking per connection", "More connections and handshakes", "Uncompressed, repeated headers"],
        bestFor: "Fallback for old clients, and simple hops between a load balancer and your app."
      }
    },
    "http-2": {
      id: "http-2", tab: "frontend", layer: "fe-connection", kind: "pattern", inPath: false, pathNote: "many requests share one connection",
      name: "HTTP/2", short: "HTTP/2", icon: "2️⃣",
      plainEnglish: "The same requests and responses, sent as binary frames. Many requests travel at once over one TCP connection (multiplexing), and repeated headers are compressed.",
      whyItExists: "Pages grew to hundreds of files, and HTTP/1.1's one-at-a-time connections made them slow. HTTP/2 (2015) interleaves every request on one connection, so there is one handshake, no queueing behind a slow response, and less header overhead.",
      analogy: "One wide conveyor belt where every parcel is labelled and sorted at the other end, instead of six single-file lanes.",
      connects: { from: ["http-basics", "tcp-udp"], to: ["tls-handshake", "fe-cdn", "http-3"] },
      config: { format: "code", lang: "text", title: "What curl shows when HTTP/2 is agreed",
        value: "$ curl -sv --http2 https://www.example.com/ -o /dev/null\n* ALPN: curl offers h2,http/1.1\n* SSL connection using TLSv1.3 / TLS_AES_128_GCM_SHA256\n* ALPN: server accepted h2\n> GET / HTTP/2\n< HTTP/2 200\n\n# browsers only use HTTP/2 over TLS: the version is agreed inside the TLS handshake (ALPN)" },
      gotchas: [
        "It still runs on TCP, so one lost packet stalls every stream on the connection until it is resent (TCP head-of-line blocking). On lossy mobile networks that can be worse than six HTTP/1.1 connections.",
        "Server Push is gone: Chrome and other browsers removed it. Use preload links or 103 Early Hints instead.",
        "Domain sharding now hurts: each extra hostname means another DNS lookup and handshake, and the browser cannot share one prioritized connection.",
        "Browsers speak HTTP/2 only over TLS; with an expired certificate the page never loads, whatever the protocol."
      ],
      standard: { name: "HTTP/2 (RFC 9113), HPACK (RFC 7541)", note: "Supported by all current browsers, CDNs and AWS load balancers." },
      option: {
        summary: "Binary frames, many requests multiplexed on one TCP connection, compressed headers.",
        pros: ["One connection and handshake per origin", "No queueing behind a slow response", "Header compression"],
        cons: ["TCP packet loss stalls every stream", "Needs TLS in browsers", "Harder to read than text when debugging"],
        bestFor: "The default for websites and APIs today; universally supported."
      }
    },
    "http-3": {
      id: "http-3", tab: "frontend", layer: "fe-connection", kind: "pattern", inPath: false, pathNote: "HTTP over QUIC, on UDP",
      name: "HTTP/3 (QUIC)", short: "HTTP/3", icon: "3️⃣",
      plainEnglish: "HTTP over QUIC, a transport that runs on UDP with TLS 1.3 built in. Setting up a connection takes one round trip (zero on a return visit), and a lost packet only delays its own request.",
      whyItExists: "TCP plus TLS costs two or more round trips before the first request, and TCP stalls every stream when one packet is lost. QUIC merges transport and encryption, keeps streams independent, and survives a switch from Wi-Fi to mobile data without reconnecting.",
      analogy: "Couriers who each carry one parcel and check your ID at the door in the same visit, instead of one truck that stops when any box falls off.",
      connects: { from: ["http-2", "tcp-udp"], to: ["tls-handshake", "fe-cdn"] },
      config: { format: "code", lang: "http", title: "How a browser learns it can use HTTP/3",
        value: "# 1. first visit uses HTTP/2; the response advertises HTTP/3\nHTTP/2 200\nalt-svc: h3=\":443\"; ma=86400\n\n# 2. next connection: QUIC on UDP port 443\n#    if UDP is blocked, the browser silently stays on HTTP/2\n\n# or advertise it in DNS (HTTPS record), so even the first visit can try it:\nwww.example.com. 300 IN HTTPS 1 . alpn=\"h3,h2\"" },
      gotchas: [
        "Some company and hotel networks block UDP port 443. Browsers fall back to HTTP/2, so keep HTTP/2 enabled; never serve HTTP/3 alone.",
        "0-RTT early data can be replayed by an attacker. Servers should accept it only for safe, idempotent requests such as GET.",
        "Firewalls, load balancers and packet captures built for TCP see opaque UDP. Check that your CDN supports it (CloudFront does, as a distribution setting) and that monitoring understands it.",
        "QUIC uses more server CPU than TCP with kernel offloads, and some UDP-unfriendly networks show it as slower; measure with real-user data."
      ],
      standard: { name: "HTTP/3 (RFC 9114), QUIC (RFC 9000, RFC 9001)", note: "Supported by all major browsers and CDNs; origins often still speak HTTP/1.1 or HTTP/2 behind the CDN." },
      option: {
        summary: "HTTP over QUIC on UDP: TLS 1.3 built in, 1 round trip to connect, independent streams.",
        pros: ["Fastest connection setup (0-RTT on return)", "Lost packets stall only one stream", "Survives network changes (Wi-Fi to 5G)"],
        cons: ["UDP 443 blocked on some networks", "Must keep HTTP/2 as a fallback", "Less mature tooling and more CPU"],
        bestFor: "Mobile-heavy and global audiences on a CDN that supports it, alongside HTTP/2."
      },
      review: ["AWS load balancer support for QUIC and HTTP/3 has been changing; check current ALB, NLB and CloudFront documentation."]
    },
    "tcp-udp": {
      id: "tcp-udp", tab: "frontend", layer: "fe-connection", kind: "component", inPath: false, pathNote: "the transport underneath",
      name: "TCP and UDP", short: "TCP vs UDP", icon: "🚚",
      plainEnglish: "Two ways to move bytes between computers. TCP opens a connection with a handshake and delivers everything in order, resending what is lost. UDP just sends packets, with no handshake and no guarantees.",
      whyItExists: "Web pages need every byte in the right order, so HTTP/1.1 and HTTP/2 use TCP. DNS lookups, video calls and games prefer speed over perfection, so they use UDP. QUIC (HTTP/3) builds its own reliability on top of UDP to avoid TCP's limits.",
      analogy: "TCP is registered post with numbered parcels and receipts; UDP is dropping postcards in a letterbox.",
      connects: { from: ["persona-human", "fe-dns"], to: ["http-1-1", "http-2", "http-3", "tls-handshake"] },
      config: { format: "code", lang: "text", title: "TCP's three-way handshake, then data",
        value: "browser                          server (port 443)\n  ── SYN ─────────────────────────►\n  ◄──────────────────────── SYN-ACK      1 round trip\n  ── ACK + TLS ClientHello ───────►      data can start here\n\nUDP: no handshake. DNS (port 53) and QUIC (443/udp) send the first packet with data in it." },
      gotchas: [
        "Transport failures have no HTTP status: ECONNREFUSED (nothing listening), ECONNRESET (a firewall or server cut it), and connect timeouts (packets dropped, often a security group) show up in client logs instead.",
        "TCP delivers in order, so one lost packet holds up everything behind it until it is resent. That is the head-of-line blocking HTTP/3 avoids.",
        "Firewalls and NAT forget idle connections: long-lived TCP sockets need keep-alives, and UDP flows are dropped after seconds or minutes of silence.",
        "Each new TCP connection starts slowly (slow start) and speeds up, so reusing a warm connection is faster than opening a new one."
      ],
      standard: { name: "TCP (RFC 9293), UDP (RFC 768)", note: "Foundational internet standards, implemented by the operating system rather than the browser." }
    },
    "tls-handshake": {
      id: "tls-handshake", tab: "frontend", layer: "fe-connection", kind: "component", inPath: false, pathNote: "encrypts the connection first",
      name: "TLS / SSL (the S in HTTPS)", short: "TLS / SSL", icon: "🔐",
      plainEnglish: "Before any page data moves, browser and server agree on secret keys and the server proves it owns the name with a certificate. SSL is TLS's old name: real SSL is broken and switched off everywhere.",
      whyItExists: "Without TLS anyone on the network (café Wi-Fi, an ISP, a compromised router) can read passwords and cookies or change the page in transit. TLS gives encryption, tamper detection and proof of who you are talking to. TLS 1.3 also made the handshake one round trip.",
      analogy: "Checking a courier's ID badge against a register you trust, then agreeing a code word only the two of you know, before handing over anything private.",
      connects: { from: ["tcp-udp", "http-basics"], to: ["tls-certificates", "http-2", "http-3", "fe-cdn", "security-headers"] },
      config: { format: "code", lang: "text", title: "A TLS 1.3 handshake (what openssl shows, trimmed)",
        value: "$ openssl s_client -connect www.example.com:443 -servername www.example.com -alpn h2\nNew, TLSv1.3, Cipher is TLS_AES_128_GCM_SHA256\nServer certificate\nsubject=CN = www.example.com\nissuer=C = US, O = Example Trust Services, CN = Example Issuing CA 1\nALPN protocol: h2\nVerify return code: 0 (ok)\n\n# versions: SSL 2.0/3.0 broken; TLS 1.0/1.1 deprecated (RFC 8996); offer TLS 1.2 and 1.3 only\n# SNI (the hostname) is sent in the clear unless Encrypted Client Hello (ECH) is used" },
      gotchas: [
        "Handshake failures happen before HTTP, so there is no status code: the browser shows ERR_SSL_PROTOCOL_ERROR or ERR_SSL_VERSION_OR_CIPHER_MISMATCH, and curl shows \"SSL routines\" errors.",
        "Mixed content: an HTTPS page that loads a script over http:// has it blocked by the browser. Load everything over HTTPS.",
        "TLS usually ends at the CDN or load balancer. The next hop is a separate connection and is only encrypted if you configure it (see where TLS ends on the Infrastructure tab).",
        "The hostname (SNI) is visible on the network even though the content is encrypted, which is how firewalls filter by domain. Encrypted Client Hello hides it but is not yet universal.",
        "Old clients (very old Android, embedded devices) may only speak TLS 1.0 or 1.1; dropping those versions locks them out, which is usually the right trade."
      ],
      standard: { name: "TLS 1.3 (RFC 8446), TLS 1.2 (RFC 5246), TLS 1.0/1.1 deprecated (RFC 8996)", note: "TLS 1.3 is supported by every current browser; TLS 1.2 remains the floor for older clients." },
      extras: {
        handshake: {
          steps: [
            { from: "client", msg: "TCP connect (SYN, SYN-ACK, ACK)", detail: "A TCP connection to port 443 opens first. With HTTP/3 this step disappears: QUIC does transport and TLS together." },
            { from: "client", msg: "ClientHello", detail: "Lists TLS versions and ciphers it supports, a key share for the key exchange, the hostname it wants (SNI: www.example.com) and the protocols it speaks (ALPN: h2, http/1.1)." },
            { from: "server", msg: "ServerHello + key share", detail: "Picks TLS 1.3, a cipher and HTTP/2. Both sides now compute the same secret keys from the two key shares; everything after this is encrypted." },
            { from: "server", msg: "Certificate + CertificateVerify + Finished", detail: "Sends its certificate chain for www.example.com and a signature made with the certificate's private key, proving it holds the key and not just a copy of the certificate." },
            { from: "client", local: true, msg: "Browser checks the certificate", detail: "Is the name on it www.example.com? Does the chain lead to a root CA the device trusts? Is it inside its validity dates? Only then does the padlock appear." },
            { from: "client", msg: "Finished + GET / (encrypted)", detail: "The client confirms the handshake was not tampered with and sends the first HTTP request in the same flight: one round trip of TLS in total." },
            { from: "server", msg: "HTTP/2 200 (encrypted)", detail: "The page arrives. Later connections can resume with a session ticket and skip the certificate exchange." }
          ],
          failures: [
            { id: "expired", label: "Certificate expired", failAt: 4, error: "NET::ERR_CERT_DATE_INVALID — \"Your connection is not private\"",
              detail: "The certificate's notAfter date has passed. Every visitor sees a full-page warning; API clients fail with \"certificate has expired\".",
              fix: "Automate renewal (ACM renews on its own; ACME clients such as certbot for Let's Encrypt) and alert well before expiry." },
            { id: "wrong-name", label: "Name does not match", failAt: 4, error: "NET::ERR_CERT_COMMON_NAME_INVALID",
              detail: "The certificate covers example.com but the visitor asked for www.example.com, or a wildcard *.example.com is used for api.eu.example.com (wildcards cover one level only).",
              fix: "List every hostname in the certificate's Subject Alternative Names, or add a second certificate for the extra level." },
            { id: "missing-intermediate", label: "Intermediate certificate missing", failAt: 4, error: "curl: unable to get local issuer certificate (Chrome on desktop may still work)",
              detail: "The server sends only its own certificate, not the intermediate CA that links it to a trusted root. Some browsers fetch the missing piece themselves; curl, Java, Go, Python and many mobile apps refuse.",
              fix: "Serve the full chain (fullchain.pem, or let ACM and CloudFront do it) and test with openssl s_client or an SSL checker, not just your browser." },
            { id: "untrusted", label: "Untrusted or self-signed issuer", failAt: 4, error: "NET::ERR_CERT_AUTHORITY_INVALID",
              detail: "The chain ends at a CA the device does not trust: a self-signed test certificate, a private CA, or a company TLS-inspection proxy re-signing traffic.",
              fix: "Use a public CA for public sites; install the private CA only on managed devices; exclude pinned apps from TLS inspection." },
            { id: "old-protocol", label: "Server only speaks TLS 1.0", failAt: 2, error: "ERR_SSL_VERSION_OR_CIPHER_MISMATCH",
              detail: "The browser offers TLS 1.2 and 1.3; the server offers nothing newer than 1.0, so there is no version both accept and the handshake stops at ServerHello.",
              fix: "Enable TLS 1.2 and 1.3 (on AWS, choose a current security policy on the CloudFront distribution or load balancer listener)." }
          ]
        }
      }
    },
    "tls-certificates": {
      id: "tls-certificates", tab: "frontend", layer: "fe-connection", kind: "component", inPath: false, pathNote: "proves the site is who it says",
      name: "Certificates and certificate authorities", short: "TLS certs", icon: "📜",
      plainEnglish: "A certificate ties a hostname to a public key and is signed by a certificate authority (CA). Browsers trust a short list of root CAs, and a chain of signatures links your certificate to one of them.",
      whyItExists: "Encryption alone is useless if you might be encrypting to an impostor. CAs check that whoever asks for a certificate controls the domain (domain validation), and browsers check the signature chain. Free automated CAs such as Let's Encrypt made HTTPS the default.",
      analogy: "A passport: issued by an authority everyone recognises, it names you, has an expiry date, and is only accepted if the issuing country is on the list.",
      connects: { from: ["tls-handshake"], to: ["acm", "security-headers", "fe-cdn"] },
      config: { format: "code", lang: "text", title: "A certificate chain, leaf to root",
        value: "0  www.example.com              (leaf: names in Subject Alternative Name, valid for weeks or months)\n   signed by ↓\n1  Example Issuing CA 1          (intermediate: the server must send this too)\n   signed by ↓\n   Example Root CA               (root: already in the browser or OS trust store, never sent)\n\nGet one: AWS Certificate Manager (free for CloudFront and load balancers, renews itself),\n         Let's Encrypt via ACME (certbot, Caddy, cert-manager on Kubernetes), or a commercial CA" },
      gotchas: [
        "Expired certificates are one of the most common causes of total outages: every visitor gets NET::ERR_CERT_DATE_INVALID at once. Automate renewal and monitor expiry dates.",
        "Maximum lifetimes are shrinking: the CA/Browser Forum is cutting public certificate validity in steps from 398 days down to 47 days by 2029, so manual renewal stops being workable.",
        "A wildcard *.example.com covers www.example.com but not example.com itself or a.b.example.com. List each name you serve.",
        "Certificates used with CloudFront must be requested in ACM in us-east-1 (N. Virginia), whatever Region your app runs in.",
        "Every certificate a public CA issues is logged in public Certificate Transparency logs, so internal hostnames on public certificates become visible to anyone."
      ],
      standard: { name: "X.509 certificates (RFC 5280), ACME (RFC 8555), Certificate Transparency, CA/Browser Forum Baseline Requirements", note: "Browsers and operating systems each keep their own root store; validity limits are set by the CA/Browser Forum." },
      review: ["The CA/Browser Forum schedule for shorter certificate lifetimes (ballot SC-081) and Let's Encrypt's own lifetimes are changing; check the current maximum before quoting a number."]
    },

    // ---------------- Infrastructure: where TLS ends (picker "tls-mode") ----------------
    "tls-edge-only": {
      id: "tls-edge-only", tab: "infra", layer: "load-balancing", kind: "pattern", inPath: false, pathNote: "TLS ends at CloudFront",
      name: "TLS ends at the edge", short: "Edge only", icon: "🔓",
      plainEnglish: "CloudFront decrypts the visitor's HTTPS and talks to your load balancer over plain HTTP. The browser shows a padlock, but the second half of the trip is readable by anyone on the path.",
      whyItExists: "It is the simplest setup: one certificate, on CloudFront, and no certificate on the load balancer. It shows up in tutorials and old stacks, and it is only acceptable when the origin is not reachable over the public internet.",
      analogy: "A sealed envelope that the post office opens at the sorting office and carries the rest of the way as a postcard.",
      connects: { from: ["cloudfront"], to: ["alb", "acm"] },
      config: { format: "yaml", title: "CloudFront origin talking plain HTTP (CloudFormation excerpt, avoid)",
        value: { Distribution: { Type: "AWS::CloudFront::Distribution", Properties: { DistributionConfig: {
          ViewerCertificate: { AcmCertificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE", SslSupportMethod: "sni-only", MinimumProtocolVersion: "TLSv1.2_2021" },
          Origins: [{ Id: "alb", DomainName: "origin.example.com", CustomOriginConfig: { OriginProtocolPolicy: "http-only", HTTPPort: 80 } }] } } } } },
      gotchas: [
        "Cookies, tokens and form data cross the internet unencrypted between CloudFront and your load balancer. Anyone who can see that traffic can read or change it.",
        "If the load balancer's port 80 is open to the internet, attackers can skip CloudFront and its WAF entirely. Restrict it to CloudFront (prefix list or VPC origins).",
        "Apps that build redirect URLs from the request scheme see http:// and send visitors into redirect loops (ERR_TOO_MANY_REDIRECTS). Trust CloudFront-Forwarded-Proto or X-Forwarded-Proto."
      ],
      gcp: { name: "External Application Load Balancer with an HTTP backend", note: "Google's front end terminates TLS at the edge; traffic to backends on Google's network is encrypted automatically at the network layer, but the HTTP itself is not." },
      option: {
        summary: "One certificate on CloudFront; plain HTTP from CloudFront to the load balancer.",
        pros: ["Simplest: one certificate", "No TLS work on the load balancer", "Fine for a private VPC origin"],
        cons: ["Unencrypted across the internet", "Origin bypass risk if port 80 is open", "Fails most compliance reviews"],
        bestFor: "Prototypes, or CloudFront VPC origins where the load balancer has no public address."
      }
    },
    "tls-at-lb": {
      id: "tls-at-lb", tab: "infra", layer: "load-balancing", kind: "pattern", inPath: false, pathNote: "TLS ends at the load balancer",
      name: "TLS ends at the load balancer", short: "At the LB", icon: "🔐",
      plainEnglish: "Traffic is encrypted from the browser to CloudFront and again from CloudFront to the load balancer. The load balancer decrypts it and forwards plain HTTP to your tasks inside the private subnets.",
      whyItExists: "It encrypts everything that crosses the internet, while keeping certificates off your app servers: ACM issues and renews them for CloudFront and the ALB for free. The load balancer must decrypt anyway to route by path and attach a WAF.",
      analogy: "A sealed envelope opened only at the reception desk of your own building, then carried by hand to the right office.",
      connects: { from: ["cloudfront"], to: ["alb", "api-gateway", "acm"] },
      config: { format: "yaml", title: "HTTPS to the origin, HTTPS listener on the ALB, HTTP to targets (CloudFormation excerpts)",
        value: {
          CloudFrontOrigin: { CustomOriginConfig: { OriginProtocolPolicy: "https-only", OriginSSLProtocols: ["TLSv1.2"] } },
          HttpsListener: { Type: "AWS::ElasticLoadBalancingV2::Listener", Properties: { Protocol: "HTTPS", Port: 443, SslPolicy: "ELBSecurityPolicy-TLS13-1-2-2021-06", Certificates: [{ CertificateArn: "arn:aws:acm:us-east-1:123456789012:certificate/EXAMPLE" }] } },
          AppTargets: { Type: "AWS::ElasticLoadBalancingV2::TargetGroup", Properties: { Protocol: "HTTP", Port: 8080, TargetType: "ip" } }
        } },
      gotchas: [
        "CloudFront checks the origin's certificate: the ALB's certificate must match the origin domain name CloudFront uses, or requests fail with 502 Bad Gateway.",
        "Traffic inside the VPC is plain HTTP. That is usually accepted, but PCI DSS, HIPAA or a zero-trust policy may require re-encrypting to the app.",
        "Keep an HTTP listener on port 80 only to redirect to HTTPS (301), never to serve content."
      ],
      gcp: { name: "External Application Load Balancer with Certificate Manager", note: "Google-managed certificates renew automatically; backends can receive HTTP inside the VPC or HTTPS for re-encryption." },
      option: {
        summary: "Encrypted across the internet; the load balancer decrypts and forwards HTTP inside the VPC.",
        pros: ["Free, auto-renewing ACM certificates", "No certificates on app servers", "Load balancer can route by path and use WAF"],
        cons: ["Plain HTTP inside the VPC", "May not satisfy strict compliance", "Two certificates to keep matched (CloudFront and ALB)"],
        bestFor: "Most web apps and APIs on AWS: the common default."
      }
    },
    "tls-end-to-end": {
      id: "tls-end-to-end", tab: "infra", layer: "load-balancing", kind: "pattern", inPath: false, pathNote: "encrypted all the way to the app",
      name: "TLS all the way to the app", short: "End to end", icon: "🛡️",
      plainEnglish: "Every hop is encrypted: browser to CloudFront, CloudFront to the load balancer, and the load balancer to each task. Inside a cluster, a service mesh can add mutual TLS so services also prove who they are to each other.",
      whyItExists: "Compliance rules (PCI DSS for card data, HIPAA for health data) and zero-trust designs assume the internal network can be compromised. Encrypting the last hop, and authenticating services with mutual TLS, means a foothold in the VPC does not reveal traffic.",
      analogy: "An envelope that stays sealed until it reaches the person it is addressed to, with each courier checking the next courier's badge.",
      connects: { from: ["cloudfront", "alb", "nlb"], to: ["ecs-fargate", "eks", "acm", "service-auth"] },
      config: { format: "yaml", title: "Re-encrypt from the ALB to the tasks (CloudFormation excerpt)",
        value: { AppTargets: { Type: "AWS::ElasticLoadBalancingV2::TargetGroup", Properties: { Protocol: "HTTPS", Port: 8443, TargetType: "ip", HealthCheckProtocol: "HTTPS" } },
          Note: "Each task serves TLS on 8443 with its own certificate (often self-signed or from a private CA: the ALB does not validate target certificates). For service-to-service mTLS use a mesh (ECS Service Connect with TLS, Istio, Linkerd) or a private CA (AWS Private CA)." } },
      gotchas: [
        "Your app now holds a certificate and private key. Rotate them automatically (a mesh or AWS Private CA with cert-manager); an expired internal certificate fails health checks and the target group goes unhealthy with 502 or 503.",
        "The ALB does not verify target certificates, so re-encryption gives confidentiality but not proof of identity. Mutual TLS in a mesh adds that.",
        "With an NLB and a TCP listener, TLS passes straight through to your app (true end to end, but no HTTP routing or WAF at the load balancer).",
        "TLS on every hop costs some CPU and latency; it is usually small, but measure before and after."
      ],
      gcp: { name: "HTTPS backends and Cloud Service Mesh mTLS", note: "Load balancers can use HTTPS or HTTP/2 to backends; Cloud Service Mesh (Istio-based) adds automatic mutual TLS between services." },
      option: {
        summary: "Re-encrypt every hop, optionally with mutual TLS between services.",
        pros: ["Meets strict compliance and zero-trust rules", "A foothold in the VPC sees no plaintext", "mTLS proves service identity"],
        cons: ["Certificates on every task to rotate", "More moving parts to debug", "Some CPU and latency cost"],
        bestFor: "Payments, health and regulated data, and platforms adopting zero trust or a service mesh."
      }
    },
    acm: {
      id: "acm", tab: "infra", layer: "rail", kind: "component",
      name: "AWS Certificate Manager", short: "ACM", icon: "📜",
      plainEnglish: "Issues and renews public TLS certificates for free and attaches them to CloudFront, load balancers and API Gateway, so you never handle a private key or a renewal date by hand.",
      whyItExists: "Expired or mishandled certificates cause outages and leaks. ACM proves domain ownership through a DNS record, renews before expiry as long as that record stays, and deploys the certificate to the services that use it. AWS Private CA covers internal certificates.",
      analogy: "A passport office that renews your passport automatically and posts it straight to every border you cross.",
      connects: { from: ["tls-certificates", "tls-at-lb", "tls-edge-only", "tls-end-to-end"], to: ["cloudfront", "alb", "nlb", "api-gateway"] },
      config: { format: "yaml", title: "DNS-validated certificate (CloudFormation excerpt)",
        value: { SiteCertificate: { Type: "AWS::CertificateManager::Certificate", Properties: {
          DomainName: "example.com", SubjectAlternativeNames: ["www.example.com", "api.example.com"], ValidationMethod: "DNS",
          DomainValidationOptions: [{ DomainName: "example.com", HostedZoneId: "Z0123456789EXAMPLE" }] } } } },
      gotchas: [
        "Certificates for CloudFront must be in us-east-1. A certificate in your app's Region works for its ALB but does not appear in CloudFront's list.",
        "Renewal depends on the DNS validation record. Delete the CNAME and renewal silently fails; the certificate then expires and visitors see NET::ERR_CERT_DATE_INVALID.",
        "Watch the DaysToExpiry metric in CloudWatch, especially for certificates you imported yourself, which ACM never renews.",
        "Public ACM certificates for CloudFront, ALB and API Gateway cost nothing; AWS Private CA for internal certificates is billed monthly per CA."
      ],
      gcp: { name: "Certificate Manager (Google-managed certificates)", note: "Google-managed certificates renew automatically for load balancers; Certificate Authority Service covers private CAs." },
      resources: ["AWS::CertificateManager::Certificate"]
    }
  });
})(window.CATALOG);
