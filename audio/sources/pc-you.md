# Computers: 2. You and the machine

> Audio id: `pc-you`. Save the NotebookLM audio as `audio/pc-you.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on you press something, a program reacts, and the screen changes. The operating system sits in the middle of all three.

## 2. You and the machine

You press something, a program reacts, and the screen changes. The operating system sits in the middle of all three.

### Keyboard, mouse, touch (Input)

Devices that turn a movement of your hand into numbers the computer can react to.

**Why it exists:** The computer needs to know what you want, and when.

**Analogy:** A doorbell: it interrupts whatever is going on inside and says someone is here.

**Gotchas:**
- The keyboard sends key positions, not letters. That is why the wrong layout setting types the wrong characters.
- If one app freezes but the pointer still moves, the operating system is fine and only that app is stuck.

**Standard or tool:** Interrupts. Hardware taps the processor on the shoulder so it does not have to keep checking.

### Screen

A grid of millions of tiny lights. Each has a red, green and blue part, and the whole grid is redrawn many times a second.

**Why it exists:** People take in pictures far faster than numbers.

**Analogy:** A stadium crowd holding coloured cards, all changing on a signal.

**Gotchas:**
- Miss the 16.7 ms deadline and the old picture is shown again, which you see as stutter.
- More pixels or a faster refresh rate means more work for the graphics chip every second.

**Standard or tool:** Resolution and refresh rate. The Frontend tab shows how a browser spends those 16.7 ms.

### Ports and peripherals (Ports)

Sockets for everything outside the case: displays, drives, cameras, chargers.

**Why it exists:** One agreed plug lets thousands of devices work with any computer.

**Analogy:** A wall socket: the wall does not care whether you plug in a lamp or a kettle.

**Gotchas:**
- Two USB-C cables can look identical and differ 80 times in speed, or carry no video at all.
- An unknown USB stick can pretend to be a keyboard and type commands. Do not plug in ones you find.

**Standard or tool:** USB, HDMI, DisplayPort, Thunderbolt. Drivers teach the operating system to speak to each kind of device.

### Operating system (OS)

The program that runs all the others. It shares out the processor and memory, and it is the only one allowed to touch the hardware directly.

**Why it exists:** Without it, each app would need to know every device, and one bad app could overwrite the rest.

**Analogy:** Air traffic control: many planes, few runways, and nobody lands without permission.

**Gotchas:**
- "Segmentation fault" means a program touched memory that is not its own, so the system stopped it.
- Hundreds of programs seem to run at once, but each core runs one thing at a time and switches many times a second.

**Standard or tool:** Kernel, process, system call. Windows, macOS, Linux, iOS and Android all follow this pattern.
