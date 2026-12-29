# Start here: 2. Sharing a network

> Audio id: `st-network`. Save the NotebookLM audio as `audio/st-network.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on one computer is useful. Computers that can send bytes to each other are far more useful, once they agree on rules.

## 2. Sharing a network

One computer is useful. Computers that can send bytes to each other are far more useful, once they agree on rules.

### Network card and IP address (IP address)

Hardware that sends bytes by cable or radio, and a number that says where on the network a computer is.

**Why it exists:** To send something you need a way out and a destination.

**Analogy:** A postbox and a street address.

**Gotchas:**
- Home and office addresses are private; a router translates them, so outsiders cannot call in.
- A connection timeout often means a firewall silently dropped the packets.

**Standard or tool:** Network boundary on the Infrastructure tab. VPCs, subnets and firewalls are this idea with walls.

### Names (DNS) (DNS)

Turns a name people can remember, like example.com, into the IP address computers use.

**Why it exists:** Addresses change and are hard to remember; names stay.

**Analogy:** The contacts list on your phone.

**Gotchas:**
- Changes take time to spread because answers are cached for their TTL.
- NXDOMAIN means the name does not exist.

**Standard or tool:** Route 53 on the Infrastructure tab. Watch the white DNS pulse there.

### Protocols: TCP, TLS, HTTP (Protocols)

Agreed rules for talking. One makes sure all the bytes arrive in order, one keeps them secret, one says what is being asked.

**Why it exists:** Networks lose and reorder packets, and strangers can listen.

**Analogy:** A phone call: dial, confirm who it is, then speak a shared language.

**Gotchas:**
- A certificate error means the identity check failed: do not click past it.
- HTTP status tells whose fault it is: 4xx the request, 5xx the server.

**Standard or tool:** Connection and protocols on the Frontend tab. Step through the TLS handshake there.
