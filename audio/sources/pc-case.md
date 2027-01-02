# Computers: 1. Open the case

> Audio id: `pc-case`. Save the NotebookLM audio as `audio/pc-case.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on before anything can think, something has to hold the parts, feed them power, keep them cool and wake them up.

## 1. Open the case

Before anything can think, something has to hold the parts, feed them power, keep them cool and wake them up.

### Motherboard

The large circuit board everything plugs into. Thin copper tracks carry signals between the processor, memory, storage and ports.

**Why it exists:** Parts made by different companies need one agreed set of sockets and wires to talk through.

**Analogy:** The roads and junctions of a town: no one lives there, but nothing moves without it.

**Gotchas:**
- A part that does not match the socket or memory type (DDR4 and DDR5, for example) will not fit or start.
- Laptops and phones solder most of these parts on, and many put processor, graphics and memory in one package, so you cannot upgrade them later.

**Standard or tool:** PCI Express, USB, DDR. Public standards are why parts from different makers work together.

### Power supply and battery (Power)

Turns wall power into the small, steady voltages that chips need. A battery does the same job when you unplug.

**Why it exists:** The wall gives high, alternating voltage. Chips run on about one volt, and a wobble can flip a bit.

**Analogy:** A water treatment plant: takes what the river gives and delivers clean, even pressure to each tap.

**Gotchas:**
- A supply that is too weak causes sudden restarts under load, which look like software crashes.
- Nearly all the power a computer uses ends up as heat, so more power always means more cooling.

**Standard or tool:** Watts = volts x amps. The same limit, power and heat, decides how large a data center can be.

### Cooling

Metal, fans or liquid that pull heat off the chips and push it out of the case.

**Why it exists:** A processor makes a lot of heat in an area the size of a stamp. Without cooling it would overheat within seconds.

**Analogy:** Blowing on hot soup: you move the warm air away so more heat can leave.

**Gotchas:**
- A laptop that is fast for a minute and then slow is usually throttling, not broken.
- Dust blocks airflow, so an old machine often gets faster after a clean.

**Standard or tool:** Thermal throttling. Check the temperature before you blame the software.

### Firmware and startup (Firmware)

A small program stored on the board that runs first. It checks the parts, then finds the operating system and starts it.

**Why it exists:** Memory is empty at power on, so something permanent has to know how to load everything else.

**Analogy:** The person who unlocks the shop, turns on the lights and lets the staff in.

**Gotchas:**
- "No bootable device" means the firmware works but cannot find an operating system on any drive.
- Firmware runs below the operating system, so malware there survives a reinstall. Install its updates.

**Standard or tool:** UEFI (older machines: BIOS). Cloud virtual machines go through the same steps, with pretend hardware.
