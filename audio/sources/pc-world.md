# Computers: 5. Out to the rest of the world

> Audio id: `pc-world`. Save the NotebookLM audio as `audio/pc-world.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the internet is thousands of separate networks that agreed to pass each other's packets along, mostly through glass.

## 5. Out to the rest of the world

The internet is thousands of separate networks that agreed to pass each other's packets along, mostly through glass.

**Interactive widget: Distance or bandwidth: what are you waiting for?.** A new secure connection needs three round trips before the first byte of a page arrives. Change the choices and see which bar shrinks.

### Internet provider (ISP) (Provider)

The company that connects your home or phone to everyone else. Your packets reach its building first, then go wherever they need to.

**Why it exists:** Nobody can run a cable to every website, so you pay one company that is already connected to the others.

**Analogy:** The local road that leads to the motorway.

**Gotchas:**
- Advertised speeds are in megabits. Divide by 8 for megabytes: 100 Mbit/s downloads 12.5 MB a second.
- Your provider can see which servers you contact, even though HTTPS hides what you say to them.

**Standard or tool:** The last mile. Usually the slowest and least reliable part of the whole route.

### Name lookup (DNS) (DNS)

Turns a name such as example.com into the number computers use to reach it. It happens before anything else can.

**Why it exists:** People remember names. Routers only understand addresses.

**Analogy:** Looking up a contact by name so the phone can dial the number.

**Gotchas:**
- NXDOMAIN means the name does not exist. SERVFAIL means the lookup itself broke.
- After a change, old answers live on until their TTL runs out.

**Standard or tool:** Resolvers and name servers. The Infrastructure tab follows this lookup through Route 53.

### Internet backbone (Backbone)

Very fast routers, owned by many companies, that pass packets from network to network until one is next door to the destination.

**Why it exists:** No single company owns the internet. Networks tell each other which addresses they can reach, and packets follow those promises.

**Analogy:** A relay of couriers: each one knows only who to hand the parcel to next.

**Gotchas:**
- Packets in one download can take different routes and arrive out of order. TCP puts them back in order.
- A wrong BGP announcement can make a healthy site vanish: in October 2021 Facebook removed its own routes and was unreachable for about six hours.

**Standard or tool:** BGP and internet exchange points. BGP is how networks announce "you can reach these addresses through me".

### Fibre and undersea cables (Fibre)

Hair-thin glass threads that carry bits as flashes of light. Cables on the sea floor carry almost all traffic between continents.

**Why it exists:** Light in glass goes far before fading, and one thread can carry many colours of light at once.

**Analogy:** Signalling with a torch, billions of times a second, down a very long glass pipe.

**Gotchas:**
- No amount of money buys a shorter round trip on the same route. You have to move the data closer, which is what a CDN does.
- Anchors and fishing gear cut cables many times a year. Traffic takes another route and gets slower.

**Standard or tool:** Submarine cable maps (TeleGeography). Satellites carry a small share; low-orbit ones can help where there is no fibre.

### The server at the other end (Server)

Another computer with the same parts as yours: processor, memory, storage, network card. It has no screen and waits for requests.

**Why it exists:** Someone has to be awake and reachable when you ask.

**Analogy:** A shop that never closes, with no shop window.

**Gotchas:**
- "Connection refused" means the machine answered but nothing is listening. A timeout means no answer at all.
- A cloud server is usually a slice of one of these, shared with other customers.

**Standard or tool:** Infrastructure tab. It picks up here: what happens once a request reaches the other side.
