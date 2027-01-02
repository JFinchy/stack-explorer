# Computers: 4. Onto your own network

> Audio id: `pc-home`. Save the NotebookLM audio as `audio/pc-home.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on bytes leave the box as radio waves or electrical pulses, and the first stop is usually a small box in the hallway.

## 4. Onto your own network

Bytes leave the box as radio waves or electrical pulses, and the first stop is usually a small box in the hallway.

**Interactive widget: What a packet looks like, and who reads which part.** Each layer adds its own label around the one inside, like envelopes in envelopes. Choose a device to see which labels it reads.

### Network card

The part that turns bytes into electrical, light or radio signals, and turns arriving signals back into bytes.

**Why it exists:** Inside the box, bytes travel on copper tracks. Outside, they need a signal that survives distance and noise.

**Analogy:** A translator at the border who speaks "computer" on one side and "cable" on the other.

**Gotchas:**
- An address starting 169.254 means the computer asked for an address and no router answered.
- Damaged data is detected by a checksum and dropped without a message. Something higher up has to send it again.

**Standard or tool:** Ethernet and Wi-Fi. The card writes arriving data straight into memory (DMA), then interrupts the processor.

### MAC address and IP address (Two addresses)

A MAC address names a network card and is used only on the local network. An IP address says where a computer is, and works across the world.

**Why it exists:** Names that never change are useless for finding a route. Addresses that follow location are useful for it, so you need both.

**Analogy:** Your name and your postal address: one is who you are, the other is where to deliver.

**Gotchas:**
- Two devices with the same IP address on one network both drop in and out.
- Phones invent a new MAC address per Wi-Fi network for privacy, which breaks lists of allowed devices.

**Standard or tool:** DHCP hands out the IP address. Your router runs a DHCP server, so you rarely set an address by hand.

### Wi-Fi and cables (Wi-Fi)

The first hop. Wi-Fi sends bits as patterns in radio waves. A network cable sends them as electrical pulses.

**Why it exists:** People move around and do not want to be tied to a wall. Machines that stay put do better with a cable.

**Analogy:** Talking in a shared room compared with a private phone line.

**Gotchas:**
- Everyone on a channel takes turns, so a neighbour's network can slow yours with full signal bars.
- Strong Wi-Fi with no internet is common: the bars only describe the link to your router.

**Standard or tool:** IEEE 802.11 (Wi-Fi), 802.3 (Ethernet). WPA2 and WPA3 encrypt the radio part only; HTTPS protects the whole journey.

### Network switch (Switch)

A box with many sockets that passes data between devices on the same local network, sending it only to the one that needs it.

**Why it exists:** A cable joins two devices. An office or data center has to join hundreds.

**Analogy:** A mail room that learns which desk belongs to whom.

**Gotchas:**
- Plugging a switch into itself makes messages circle forever and takes the network down, unless it can detect loops.
- A switch moves data inside one network. Reaching another network takes a router.

**Standard or tool:** Layer 2 switching, VLANs. The box from your provider is usually a router, a switch and a Wi-Fi point in one.

### Home router (Router)

The box that joins your home network to your provider's. It looks at each packet's destination and decides where to send it next.

**Why it exists:** Your network and the internet are separate networks. Something has to belong to both.

**Analogy:** The front desk of a building: internal mail stays inside, the rest goes to the post.

**Gotchas:**
- Restarting it clears its memory of open connections, which is why that fixes so many things.
- "Destination host unreachable" comes from a router or your own machine, not from the site you wanted.

**Standard or tool:** Default gateway. traceroute shows the routers on the way by sending packets with a low TTL.

### Sharing one address (NAT) (NAT)

All devices in your home share one public address. The router swaps in its own address on the way out and remembers who asked.

**Why it exists:** IPv4 has about 4.3 billion addresses, fewer than the number of devices in the world.

**Analogy:** An office with one phone number: reception remembers who placed the call and puts the reply through.

**Gotchas:**
- Nobody outside can start a connection to your laptop, because the notebook has no line for it. Hosting at home needs port forwarding.
- Entries expire when idle, which cuts quiet connections. Apps send small keep-alive messages to prevent it.

**Standard or tool:** NAT and IPv6. IPv6 has enough addresses for every device, so it does not need this trick. AWS NAT Gateway is the same idea.
