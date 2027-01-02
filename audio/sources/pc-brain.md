# Computers: 3. Thinking and remembering

> Audio id: `pc-brain`. Save the NotebookLM audio as `audio/pc-brain.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on the processor is so fast that most of the design around it exists to stop it waiting for data.

## 3. Thinking and remembering

The processor is so fast that most of the design around it exists to stop it waiting for data.

**Interactive widget: Be the processor: fetch, decode, execute.** A five-line program that adds two numbers. Step through it and watch what moves between memory and the processor.

**Interactive widget: How far away is the data?.** Typical times to fetch something from each place. Switch to human time to feel the gaps: one nanosecond becomes one second.

### Processor (CPU) (CPU)

The chip that follows instructions one after another: fetch the next one, work out what it means, do it. It repeats this billions of times a second.

**Why it exists:** A machine that follows a list can do any job you can write down, without being rebuilt.

**Analogy:** A cook following a recipe card at impossible speed, who never wonders why.

**Gotchas:**
- More GHz does not always mean faster: how much gets done per tick matters as much.
- At 4 GHz one tick is a quarter of a nanosecond. Light moves about 7 cm in that time.
- 100% CPU on one core with the rest idle means the program cannot split its work.

**Standard or tool:** Instruction sets: x86-64, Arm, RISC-V. A program built for one does not run on another without translation.

### Cores and threads (Cores)

A modern chip holds several complete processors called cores. Each can work on something different at the same moment.

**Why it exists:** Around 2005, chips could not go much faster without overheating, so makers added more of them instead.

**Analogy:** More cooks in the kitchen: great for many dishes, no help for boiling one egg.

**Gotchas:**
- Two threads changing the same value at once can lose an update (a race condition).
- Threads waiting for each other forever is a deadlock: the app hangs with no error and no CPU use.

**Standard or tool:** Amdahl's law. The same arithmetic applies to servers, and to people on a project.

### Processor cache (CPU cache)

A few megabytes of very fast memory inside the processor. It keeps copies of what was used recently.

**Why it exists:** Main memory takes around 100 nanoseconds to answer. The processor could have done hundreds of steps in that time.

**Analogy:** The spices on the counter rather than in the cellar.

**Gotchas:**
- Data travels in blocks of 64 bytes (128 on some chips), so using neighbouring data is almost free.
- A cache miss is silent: no error, just a program that is mysteriously slow.

**Standard or tool:** L1, L2, L3. Same idea as a browser cache, a CDN or Valkey: keep a copy near whoever asks.

### Memory (RAM) (Memory)

The working space for everything that is open right now. Every byte has a numbered address, and any address can be reached equally fast.

**Why it exists:** Drives are too slow to work from directly, and processor cache is too small to hold whole programs.

**Analogy:** Your desk: bigger is better, and it gets cleared every night.

**Gotchas:**
- When memory fills up, the system moves parts to the drive (swapping) and everything slows down.
- On Linux the kernel may kill a process to free memory. In containers this shows as OOMKilled, exit code 137.
- Unsaved work lives only here, so a power cut loses it.

**Standard or tool:** DRAM. Each bit is a tiny electric charge that leaks, so it is refreshed many times a second.

### Storage (SSD, hard disk) (Storage)

Where files and programs stay when the power is off. An SSD keeps them as trapped electric charge. A hard disk keeps them as magnetism on a spinning plate.

**Why it exists:** Memory forgets everything at power off, and costs far more per gigabyte.

**Analogy:** The filing cabinet beside the desk: roomy and permanent, with a walk to reach it.

**Gotchas:**
- "Saved" can mean handed to the operating system, not yet on the drive. Databases call fsync to be sure.
- ENOSPC (no space left on device) breaks programs in odd ways, because many assume writing always works.
- Every drive eventually fails. One copy is not a backup.

**Standard or tool:** NVMe, SATA, file systems. The file system is the index that turns a file name into places on the drive.

### Graphics processor (GPU) (GPU)

A chip with thousands of small calculators that all do the same step at once, each on a different piece of data.

**Why it exists:** A screen has millions of pixels that all need similar maths. Doing them one by one is too slow.

**Analogy:** A thousand people each colouring one square, rather than one great painter.

**Gotchas:**
- Copying data to a separate graphics card takes time, so a small job can be slower on it.
- "Out of memory" here means the card's own memory, not your computer's RAM.
- Neural networks are mostly large grids of multiply-and-add, which is why AI runs on these.

**Standard or tool:** CUDA, Metal, Vulkan, WebGPU. An NPU is a smaller relative built only for running neural networks on little power.
