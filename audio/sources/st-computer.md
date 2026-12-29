# Start here: 1. From bits to a computer

> Audio id: `st-computer`. Save the NotebookLM audio as `audio/st-computer.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on it starts with someone who wants something. A computer can only help by turning that want into numbers and following instructions.

## 1. From bits to a computer

It starts with someone who wants something. A computer can only help by turning that want into numbers and following instructions.

**Interactive widget: Your words as bytes and bits.** Type something. This is what the computer actually stores and sends (UTF-8 encoding).

### A person who wants something (You)

Every system starts here: someone wants to find, send, buy, remember or make something.

**Why it exists:** Knowing the want tells you what to build and what can be skipped.

**Analogy:** Nobody wants a drill; they want the hole.

**Gotchas:**
- Picking technology before the want leads to building the wrong thing.
- "How many and how fast" changes the design more than the feature list.

**Standard or tool:** System design tab. Each question there starts from requirements like these.

### Bits and bytes (Bits)

A bit is a 0 or a 1. Eight of them make a byte. Text, photos, music and programs are all long rows of bytes.

**Why it exists:** Electronics can reliably tell two states apart, and agreed codes give those states meaning.

**Analogy:** Morse code: two signals that can spell anything once both sides know the table.

**Gotchas:**
- Reading bytes with the wrong encoding gives garbled text like "Ã©".
- Numbers have a fixed size: overflowing it wraps around or throws an error.
- 0.1 + 0.2 is not exactly 0.3 in binary floating point: store money as whole cents.

**Standard or tool:** UTF-8 and binary formats. Try the widget below this band.

### Processor (CPU) (CPU)

The part that carries out instructions: add, compare, move, jump. It does very simple steps, billions of times a second.

**Why it exists:** Any task, broken into small enough steps, can be done by one general machine.

**Analogy:** A very fast cook who follows the recipe literally.

**Gotchas:**
- A CPU at 100% makes everything queue, and requests time out.
- More cores help only if the work can be split.

**Standard or tool:** Compute on the Infrastructure tab. Cloud "vCPUs" are slices of these.

### Memory (RAM) (Memory)

Fast working space for whatever is being used right now. It empties when the power goes off.

**Why it exists:** The processor would sit idle if every number had to come from disk.

**Analogy:** Your desk: instant to reach, cleared every night.

**Gotchas:**
- Running out gets the process killed (out of memory, exit code 137 in containers).
- A memory leak grows until a restart.

**Standard or tool:** Caching on the Infrastructure tab. A cache is just keeping things in memory on purpose.

### Storage (disk) (Storage)

Where files stay when the power is off. Much bigger than memory, and much slower.

**Why it exists:** People expect what they saved to still be there tomorrow.

**Analogy:** A filing cabinet in the next room.

**Gotchas:**
- A full disk makes writes fail, often taking the database down.
- One disk is not a backup.

**Standard or tool:** S3 and databases on the Infrastructure tab. Durability comes from keeping several copies.

### Program and operating system (Program)

A program is a saved list of instructions. The operating system runs many of them at once and shares out the processor, memory and disk.

**Why it exists:** Without a referee, one program could use everything or read another's data.

**Analogy:** A building manager renting rooms and keeping tenants out of each other's.

**Gotchas:**
- "Address already in use" means another process holds that port.
- A crash loses whatever was only in memory.

**Standard or tool:** Containers on the Infrastructure tab. A container is a process with a fenced-off view of the machine.
