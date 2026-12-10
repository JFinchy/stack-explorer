# Connection and protocols: HTTP versions, TCP/UDP, TLS, certificates, where TLS ends

Branch: `triggerfish`
Files changed: `js/catalog/content/protocols-tls.js` (new), `js/app/widgets-proto.js` (new), `js/catalog/structure-frontend.js`, `js/catalog/structure-infra.js`, `js/app/frontend.js`, `css/app.css`, `check.mjs`, `tests/browser-suite.js`

## What to verify

A new Frontend band, "Connection and protocols", with an HTTP version picker, a connection side trip in the animation and two widgets, plus a "Where TLS ends" picker and ACM on the Infrastructure tab. The tests check the numbers and errors. A person still needs to judge whether the bars and the handshake sequence read clearly, especially on a phone.

## Steps

1. Run `open index.html` and go to **Frontend**.
2. Under **Connection and protocols**, open **TLS / SSL (the S in HTTPS)**, **Certificates** and **HTTP basics**. Check that the explainers read well.
3. Press **Play**. After the DNS loop, a pink **connection** pulse should go from the visitor to TLS and back, labelled "TCP + TLS 1.3 handshake…". Switch **HTTP version** to HTTP/3 and HTTP/1.1, and check that the label changes and the rule note matches.
4. In **Round trips before the first byte**, try TLS 1.2, **Return visit**, and drag the round-trip time. HTTP/3 should always be shortest, and HTTP/1.1 should need several more round trips for the extra files.
5. In **TLS handshake, step by step**, press **Next step** to the end. Then pick each option under **Break it** and press **Show all**. Each should stop at the failing step, marked red, with the browser error and a fix.
6. Go to **Infrastructure**. In **Load balancing and API entry**, switch **Where TLS ends** to **Edge only**. Check the warning, and that the CloudFront label says plain HTTP. Then try **End to end** with **NLB**.
7. Repeat steps 4–5 at a phone width (about 390 px).

## Pass criteria

The handshake sequence alternates sides clearly. Bars and labels don't overflow at 390 px. Every failure shows a real browser error string and says there is no HTTP status. The Infrastructure warning appears only for Edge only with CloudFront on.
