# Start here: 3. Serving other people

> Audio id: `st-serve`. Save the NotebookLM audio as `audio/st-serve.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on put your program on a computer that stays on, let others send it requests, and remember what they tell you.

## 3. Serving other people

Put your program on a computer that stays on, let others send it requests, and remember what they tell you.

### Client (browser or app) (Client)

The program in the person's hand that asks a server for things and shows the answer.

**Why it exists:** People need a screen and buttons; the shared data lives elsewhere.

**Analogy:** The customer at a counter.

**Gotchas:**
- Users can change anything on the client: check permissions on the server.
- Offline and slow networks are normal; show a state for them.

**Standard or tool:** Frontend tab. How a page is delivered and drawn.

### Server

A program that waits for requests from many people and answers them, on a computer that stays on.

**Why it exists:** Sharing needs one place everyone can reach, with rules about who may do what.

**Analogy:** A librarian at the desk.

**Gotchas:**
- An unhandled error returns 500; a crashed server returns nothing, and a proxy shows 502.
- Keep no per-user state in memory if you want more than one server.

**Standard or tool:** Compute on the Infrastructure tab. Containers and functions are ways to run this.

### Database

A program that stores data safely and lets many users read and change it at once without corrupting it.

**Why it exists:** Plain files break when two people write together or the power fails halfway.

**Analogy:** A bank's ledger with a strict clerk.

**Gotchas:**
- Without an index a query reads every row and gets slower as data grows.
- Too many connections give errors long before the disk is full.

**Standard or tool:** Data on the Infrastructure tab. Band 5 below shows which shapes fit which wants.
