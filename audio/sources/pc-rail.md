# Computers: Keep in mind

> Audio id: `pc-rail`. Save the NotebookLM audio as `audio/pc-rail.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on two ideas that explain most slow computers and slow networks.

## Keep in mind

Two ideas that explain most slow computers and slow networks.

### Latency is not bandwidth (Two speeds)

Latency is how long until the first drop arrives. Bandwidth is how much flows once it does. They are improved in different ways.

**Why it exists:** "Slow" can mean either one, and fixing the wrong one changes nothing.

**Analogy:** A long hose: the tap size sets the flow, the length sets the wait.

**Gotchas:**
- Upgrading from 100 to 1000 Mbit/s barely changes how quickly most web pages open.
- A truck full of hard drives has enormous bandwidth and terrible latency.

**Standard or tool:** Round-trip time (RTT). ping measures it. A speed test mostly measures bandwidth.

### Networks are built in layers (Net layers)

Each layer does one job and trusts the one below. Wi-Fi moves bits to the next box, IP finds the way, TCP makes sure it all arrives, HTTP says what you want.

**Why it exists:** You can swap Wi-Fi for a cable without rewriting a single website.

**Analogy:** You write a letter, the envelope carries the address, and the van does not care what is inside.

**Gotchas:**
- Debug from the bottom up: link, address, name, connection, then the app.
- "Layer 4" and "layer 7" load balancers are named after this list: transport and application.

**Standard or tool:** TCP/IP model and OSI model. OSI has seven layers. Real networks use roughly these five.
