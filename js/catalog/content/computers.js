/* computers.js: nodes and pictures for the Computers tab. */
(function (C) {
  "use strict";

  function add(layer, id, o) {
    var n = {
      id: id, tab: "computers", layer: layer, kind: o.kind || "component",
      name: o.name, short: o.short || o.name, icon: o.icon,
      plainEnglish: o.plain, whyItExists: o.why, analogy: o.like,
      connects: { from: o.from || [], to: o.to || [] },
      config: { format: "code", lang: o.lang || "text", title: o.title, value: o.code },
      gotchas: o.gotchas,
      standard: { name: o.deeper[0], note: o.deeper[1] }
    };
    if (o.offpath) { n.inPath = false; n.pathNote = o.offpath; }
    var x = {}; x[id] = n; C.addNodes(x);
  }

  // ---------- 1. the case ----------
  add("pc-case", "pc-motherboard", { name: "Motherboard", icon: "🟩", offpath: "connects every part",
    plain: "The large circuit board everything plugs into. Thin copper tracks carry signals between the processor, memory, storage and ports.",
    why: "Parts made by different companies need one agreed set of sockets and wires to talk through.",
    like: "The roads and junctions of a town: no one lives there, but nothing moves without it.",
    from: ["pc-power"], to: ["pc-cpu", "pc-ram", "pc-storage"],
    title: "The main connections", code: "CPU socket     holds the processor\nDIMM slots     hold memory sticks\nPCIe lanes     fast links: graphics, SSD, network\nUSB / SATA     slower devices and older drives\nChipset        shares out the slower links",
    gotchas: ["A part that does not match the socket or memory type (DDR4 and DDR5, for example) will not fit or start.", "Laptops and phones solder most of these parts on, and many put processor, graphics and memory in one package, so you cannot upgrade them later."],
    deeper: ["PCI Express, USB, DDR", "Public standards are why parts from different makers work together."] });

  add("pc-case", "pc-power", { name: "Power supply and battery", short: "Power", icon: "🔌", offpath: "feeds every part",
    plain: "Turns wall power into the small, steady voltages that chips need. A battery does the same job when you unplug.",
    why: "The wall gives high, alternating voltage. Chips run on about one volt, and a wobble can flip a bit.",
    like: "A water treatment plant: takes what the river gives and delivers clean, even pressure to each tap.",
    to: ["pc-motherboard", "pc-cooling"],
    title: "From wall to chip", code: "wall        120 or 230 V, alternating\nsupply      12 V, steady\non board    about 1 V next to the processor\n\nRough draw: laptop 10-60 W, gaming PC 300-600 W,\none AI server several thousand W",
    gotchas: ["A supply that is too weak causes sudden restarts under load, which look like software crashes.", "Nearly all the power a computer uses ends up as heat, so more power always means more cooling."],
    deeper: ["Watts = volts x amps", "The same limit, power and heat, decides how large a data center can be."] });

  add("pc-case", "pc-cooling", { name: "Cooling", icon: "🌀", offpath: "carries heat away",
    plain: "Metal, fans or liquid that pull heat off the chips and push it out of the case.",
    why: "A processor makes a lot of heat in an area the size of a stamp. Without cooling it would overheat within seconds.",
    like: "Blowing on hot soup: you move the warm air away so more heat can leave.",
    from: ["pc-power"], to: ["pc-cpu", "pc-gpu"],
    title: "What happens as it warms up", code: "cool       full speed, short bursts above it\nwarm       fans speed up\nhot        the chip slows itself down (throttling)\ntoo hot    it switches off to protect itself",
    gotchas: ["A laptop that is fast for a minute and then slow is usually throttling, not broken.", "Dust blocks airflow, so an old machine often gets faster after a clean."],
    deeper: ["Thermal throttling", "Check the temperature before you blame the software."] });

  add("pc-case", "pc-firmware", { name: "Firmware and startup", short: "Firmware", icon: "🌅", offpath: "runs once, at power on",
    plain: "A small program stored on the board that runs first. It checks the parts, then finds the operating system and starts it.",
    why: "Memory is empty at power on, so something permanent has to know how to load everything else.",
    like: "The person who unlocks the shop, turns on the lights and lets the staff in.",
    from: ["pc-motherboard"], to: ["pc-os", "pc-storage"],
    title: "Starting up, in order", code: "1. power on: processor runs the firmware\n2. firmware tests memory and finds the drives\n3. it checks the boot loader's signature (Secure Boot)\n4. boot loader copies the OS kernel into memory\n5. kernel starts drivers, then your login screen",
    gotchas: ["\"No bootable device\" means the firmware works but cannot find an operating system on any drive.", "Firmware runs below the operating system, so malware there survives a reinstall. Install its updates."],
    deeper: ["UEFI (older machines: BIOS)", "Cloud virtual machines go through the same steps, with pretend hardware."] });

  // ---------- 2. you and the machine ----------
  add("pc-you", "pc-input", { name: "Keyboard, mouse, touch", short: "Input", icon: "⌨️",
    plain: "Devices that turn a movement of your hand into numbers the computer can react to.",
    why: "The computer needs to know what you want, and when.",
    like: "A doorbell: it interrupts whatever is going on inside and says someone is here.",
    to: ["pc-os"],
    title: "Pressing the A key", code: "1. a switch closes under the key\n2. the keyboard sends a code (key 4, not the letter A)\n3. the processor is interrupted and runs the driver\n4. the OS maps the code through your keyboard layout\n5. the focused app receives the letter \"a\"",
    gotchas: ["The keyboard sends key positions, not letters. That is why the wrong layout setting types the wrong characters.", "If one app freezes but the pointer still moves, the operating system is fine and only that app is stuck."],
    deeper: ["Interrupts", "Hardware taps the processor on the shoulder so it does not have to keep checking."] });

  add("pc-you", "pc-display", { name: "Screen", icon: "🖥️",
    plain: "A grid of millions of tiny lights. Each has a red, green and blue part, and the whole grid is redrawn many times a second.",
    why: "People take in pictures far faster than numbers.",
    like: "A stadium crowd holding coloured cards, all changing on a signal.",
    from: ["pc-gpu"],
    title: "How much data is one picture?", code: "3840 x 2160 pixels      = 8.3 million pixels\nx 3 bytes (red, green, blue) = 25 MB per picture\nx 60 pictures a second  = 1.5 GB every second\n\nTime to draw each one: 1000 / 60 = 16.7 ms",
    gotchas: ["Miss the 16.7 ms deadline and the old picture is shown again, which you see as stutter.", "More pixels or a faster refresh rate means more work for the graphics chip every second."],
    deeper: ["Resolution and refresh rate", "The Frontend tab shows how a browser spends those 16.7 ms."] });

  add("pc-you", "pc-ports", { name: "Ports and peripherals", short: "Ports", icon: "🔗", offpath: "how the rest plugs in",
    plain: "Sockets for everything outside the case: displays, drives, cameras, chargers.",
    why: "One agreed plug lets thousands of devices work with any computer.",
    like: "A wall socket: the wall does not care whether you plug in a lamp or a kettle.",
    to: ["pc-os"],
    title: "Same plug, different speeds", code: "USB 2.0            480 Mbit/s\nUSB 5 Gbps         5 Gbit/s\nUSB4 / Thunderbolt 40 Gbit/s and up\n\nUSB-C is the shape of the plug, not its speed.",
    gotchas: ["Two USB-C cables can look identical and differ 80 times in speed, or carry no video at all.", "An unknown USB stick can pretend to be a keyboard and type commands. Do not plug in ones you find."],
    deeper: ["USB, HDMI, DisplayPort, Thunderbolt", "Drivers teach the operating system to speak to each kind of device."] });

  add("pc-you", "pc-os", { name: "Operating system", short: "OS", icon: "🧑‍✈️",
    plain: "The program that runs all the others. It shares out the processor and memory, and it is the only one allowed to touch the hardware directly.",
    why: "Without it, each app would need to know every device, and one bad app could overwrite the rest.",
    like: "Air traffic control: many planes, few runways, and nobody lands without permission.",
    from: ["pc-input", "pc-firmware"], to: ["pc-cpu", "pc-ram", "pc-storage", "pc-nic"],
    title: "An app asks, the kernel does", lang: "c", code: "// each of these is a system call\nopen(\"notes.txt\")     // may I read this file?\nread(file, buffer)    // copy it into my memory\nsend(socket, data)    // put these bytes on the network\nexit(0)               // I am done, take everything back",
    gotchas: ["\"Segmentation fault\" means a program touched memory that is not its own, so the system stopped it.", "Hundreds of programs seem to run at once, but each core runs one thing at a time and switches many times a second."],
    deeper: ["Kernel, process, system call", "Windows, macOS, Linux, iOS and Android all follow this pattern."] });

  // ---------- 3. thinking and remembering ----------
  add("pc-brain", "pc-cpu", { name: "Processor (CPU)", short: "CPU", icon: "🧮",
    plain: "The chip that follows instructions one after another: fetch the next one, work out what it means, do it. It repeats this billions of times a second.",
    why: "A machine that follows a list can do any job you can write down, without being rebuilt.",
    like: "A cook following a recipe card at impossible speed, who never wonders why.",
    from: ["pc-os", "pc-cache"], to: ["pc-gpu", "pc-ram"],
    title: "One line of code, as instructions", code: "total = price + tax\n\nLOAD  A, [price]    memory -> register A\nLOAD  B, [tax]      memory -> register B\nADD   A, B          arithmetic unit adds them\nSTORE [total], A    register A -> memory",
    gotchas: ["More GHz does not always mean faster: how much gets done per tick matters as much.", "At 4 GHz one tick is a quarter of a nanosecond. Light moves about 7 cm in that time.", "100% CPU on one core with the rest idle means the program cannot split its work."],
    deeper: ["Instruction sets: x86-64, Arm, RISC-V", "A program built for one does not run on another without translation."] });

  add("pc-brain", "pc-cores", { name: "Cores and threads", short: "Cores", icon: "👯", offpath: "several processors in one",
    plain: "A modern chip holds several complete processors called cores. Each can work on something different at the same moment.",
    why: "Around 2005, chips could not go much faster without overheating, so makers added more of them instead.",
    like: "More cooks in the kitchen: great for many dishes, no help for boiling one egg.",
    to: ["pc-cpu"],
    title: "Why 8 cores is not 8 times faster", code: "Job: 10 s, of which 2 s cannot be split\n\n1 core    2 + 8     = 10 s\n4 cores   2 + 8/4   =  4 s\n8 cores   2 + 8/8   =  3 s\ninfinite  2 + 0     =  2 s   <- never below this",
    gotchas: ["Two threads changing the same value at once can lose an update (a race condition).", "Threads waiting for each other forever is a deadlock: the app hangs with no error and no CPU use."],
    deeper: ["Amdahl's law", "The same arithmetic applies to servers, and to people on a project."] });

  add("pc-brain", "pc-cache", { name: "Processor cache", short: "CPU cache", icon: "📎",
    plain: "A few megabytes of very fast memory inside the processor. It keeps copies of what was used recently.",
    why: "Main memory takes around 100 nanoseconds to answer. The processor could have done hundreds of steps in that time.",
    like: "The spices on the counter rather than in the cellar.",
    from: ["pc-ram"], to: ["pc-cpu"],
    title: "Same sum, different order", lang: "c", code: "// fast: neighbours in memory arrive together\nfor (row...) for (col...) sum += grid[row][col];\n\n// often several times slower on a big grid: each step jumps\nfor (col...) for (row...) sum += grid[row][col];",
    gotchas: ["Data travels in blocks of 64 bytes (128 on some chips), so using neighbouring data is almost free.", "A cache miss is silent: no error, just a program that is mysteriously slow."],
    deeper: ["L1, L2, L3", "Same idea as a browser cache, a CDN or Valkey: keep a copy near whoever asks."] });

  add("pc-brain", "pc-ram", { name: "Memory (RAM)", short: "Memory", icon: "📋",
    plain: "The working space for everything that is open right now. Every byte has a numbered address, and any address can be reached equally fast.",
    why: "Drives are too slow to work from directly, and processor cache is too small to hold whole programs.",
    like: "Your desk: bigger is better, and it gets cleared every night.",
    from: ["pc-storage"], to: ["pc-cache", "pc-nic"],
    title: "Numbered boxes", code: "address   contents\n1000      01001000   H\n1001      01101001   i\n1002      00100001   !\n\n16 GB = about 17 billion of these boxes",
    gotchas: ["When memory fills up, the system moves parts to the drive (swapping) and everything slows down.", "On Linux the kernel may kill a process to free memory. In containers this shows as OOMKilled, exit code 137.", "Unsaved work lives only here, so a power cut loses it."],
    deeper: ["DRAM", "Each bit is a tiny electric charge that leaks, so it is refreshed many times a second."] });

  add("pc-brain", "pc-storage", { name: "Storage (SSD, hard disk)", short: "Storage", icon: "💾",
    plain: "Where files and programs stay when the power is off. An SSD keeps them as trapped electric charge. A hard disk keeps them as magnetism on a spinning plate.",
    why: "Memory forgets everything at power off, and costs far more per gigabyte.",
    like: "The filing cabinet beside the desk: roomy and permanent, with a walk to reach it.",
    from: ["pc-firmware"], to: ["pc-ram"],
    title: "Typical drives", code: "            first byte     then reads at\nNVMe SSD    0.05-0.1 ms    3-14 GB/s\nSATA SSD    about 0.1 ms   0.5 GB/s\nHard disk   about 8 ms     0.15-0.25 GB/s",
    gotchas: ["\"Saved\" can mean handed to the operating system, not yet on the drive. Databases call fsync to be sure.", "ENOSPC (no space left on device) breaks programs in odd ways, because many assume writing always works.", "Every drive eventually fails. One copy is not a backup."],
    deeper: ["NVMe, SATA, file systems", "The file system is the index that turns a file name into places on the drive."] });

  add("pc-brain", "pc-gpu", { name: "Graphics processor (GPU)", short: "GPU", icon: "🎨",
    plain: "A chip with thousands of small calculators that all do the same step at once, each on a different piece of data.",
    why: "A screen has millions of pixels that all need similar maths. Doing them one by one is too slow.",
    like: "A thousand people each colouring one square, rather than one great painter.",
    from: ["pc-cpu"], to: ["pc-display", "llm-weights"],
    title: "CPU or GPU?", code: "CPU   a few strong cores    decisions, varied work\nGPU   thousands of small    same maths, lots of data\n\nGood for a GPU: pixels, video, physics, neural networks\nPoor for a GPU: a web server, a spreadsheet macro",
    gotchas: ["Copying data to a separate graphics card takes time, so a small job can be slower on it.", "\"Out of memory\" here means the card's own memory, not your computer's RAM.", "Neural networks are mostly large grids of multiply-and-add, which is why AI runs on these."],
    deeper: ["CUDA, Metal, Vulkan, WebGPU", "An NPU is a smaller relative built only for running neural networks on little power."] });

  // ---------- 4. your own network ----------
  add("pc-home", "pc-nic", { name: "Network card", short: "Network card", icon: "📡",
    plain: "The part that turns bytes into electrical, light or radio signals, and turns arriving signals back into bytes.",
    why: "Inside the box, bytes travel on copper tracks. Outside, they need a signal that survives distance and noise.",
    like: "A translator at the border who speaks \"computer\" on one side and \"cable\" on the other.",
    from: ["pc-ram"], to: ["pc-wifi", "pc-switch"],
    title: "Look at yours", lang: "bash", code: "# macOS                 # Linux\nifconfig en0            ip addr\n\nether 02:00:00:aa:bb:cc     <- hardware (MAC) address\ninet  192.168.1.23          <- IP address on this network",
    gotchas: ["An address starting 169.254 means the computer asked for an address and no router answered.", "Damaged data is detected by a checksum and dropped without a message. Something higher up has to send it again."],
    deeper: ["Ethernet and Wi-Fi", "The card writes arriving data straight into memory (DMA), then interrupts the processor."] });

  add("pc-home", "pc-mac", { kind: "pattern", name: "MAC address and IP address", short: "Two addresses", icon: "🏷️", offpath: "who, and where",
    plain: "A MAC address names a network card and is used only on the local network. An IP address says where a computer is, and works across the world.",
    why: "Names that never change are useless for finding a route. Addresses that follow location are useful for it, so you need both.",
    like: "Your name and your postal address: one is who you are, the other is where to deliver.",
    to: ["pc-nic", "pc-router"],
    title: "Who has this address? (ARP)", code: "laptop -> everyone:  who has 192.168.1.1?\nrouter -> laptop:    me, at 02:00:00:11:22:33\n\nThe laptop keeps the answer for a few minutes.\nIPv6 does the same job with Neighbor Discovery.",
    gotchas: ["Two devices with the same IP address on one network both drop in and out.", "Phones invent a new MAC address per Wi-Fi network for privacy, which breaks lists of allowed devices."],
    deeper: ["DHCP hands out the IP address", "Your router runs a DHCP server, so you rarely set an address by hand."] });

  add("pc-home", "pc-wifi", { name: "Wi-Fi and cables", short: "Wi-Fi", icon: "📶",
    plain: "The first hop. Wi-Fi sends bits as patterns in radio waves. A network cable sends them as electrical pulses.",
    why: "People move around and do not want to be tied to a wall. Machines that stay put do better with a cable.",
    like: "Talking in a shared room compared with a private phone line.",
    from: ["pc-nic"], to: ["pc-router"],
    title: "Picking a band", code: "2.4 GHz   reaches far, crowded, slower\n5 GHz     faster, weaker through walls\n6 GHz     fastest and least crowded, shortest reach\ncable     steady speed, nobody else on it",
    gotchas: ["Everyone on a channel takes turns, so a neighbour's network can slow yours with full signal bars.", "Strong Wi-Fi with no internet is common: the bars only describe the link to your router."],
    deeper: ["IEEE 802.11 (Wi-Fi), 802.3 (Ethernet)", "WPA2 and WPA3 encrypt the radio part only; HTTPS protects the whole journey."] });

  add("pc-home", "pc-switch", { name: "Network switch", short: "Switch", icon: "🔀", offpath: "joins wired devices",
    plain: "A box with many sockets that passes data between devices on the same local network, sending it only to the one that needs it.",
    why: "A cable joins two devices. An office or data center has to join hundreds.",
    like: "A mail room that learns which desk belongs to whom.",
    from: ["pc-nic"], to: ["pc-router"],
    title: "What it learns", code: "MAC address          socket\n02:00:00:aa:bb:cc    3\n02:00:00:11:22:33    1\nunknown              send to all, learn from the reply",
    gotchas: ["Plugging a switch into itself makes messages circle forever and takes the network down, unless it can detect loops.", "A switch moves data inside one network. Reaching another network takes a router."],
    deeper: ["Layer 2 switching, VLANs", "The box from your provider is usually a router, a switch and a Wi-Fi point in one."] });

  add("pc-home", "pc-router", { name: "Home router", short: "Router", icon: "📦",
    plain: "The box that joins your home network to your provider's. It looks at each packet's destination and decides where to send it next.",
    why: "Your network and the internet are separate networks. Something has to belong to both.",
    like: "The front desk of a building: internal mail stays inside, the rest goes to the post.",
    from: ["pc-wifi", "pc-switch"], to: ["pc-isp"],
    title: "One decision per packet", code: "destination 192.168.1.x    -> it is in the house\nanything else              -> send to the provider\n\nEach router also lowers the packet's hop counter (TTL).\nAt 0 the packet is dropped, so none can circle forever.",
    gotchas: ["Restarting it clears its memory of open connections, which is why that fixes so many things.", "\"Destination host unreachable\" comes from a router or your own machine, not from the site you wanted."],
    deeper: ["Default gateway", "traceroute shows the routers on the way by sending packets with a low TTL."] });

  add("pc-home", "pc-nat", { kind: "pattern", name: "Sharing one address (NAT)", short: "NAT", icon: "🎭", offpath: "done inside the router",
    plain: "All devices in your home share one public address. The router swaps in its own address on the way out and remembers who asked.",
    why: "IPv4 has about 4.3 billion addresses, fewer than the number of devices in the world.",
    like: "An office with one phone number: reception remembers who placed the call and puts the reply through.",
    to: ["pc-router"],
    title: "The router's notebook", code: "inside                 outside\n192.168.1.23:51000     203.0.113.7:40001\n192.168.1.40:51000     203.0.113.7:40002\n\nA reply to port 40002 goes to 192.168.1.40",
    gotchas: ["Nobody outside can start a connection to your laptop, because the notebook has no line for it. Hosting at home needs port forwarding.", "Entries expire when idle, which cuts quiet connections. Apps send small keep-alive messages to prevent it."],
    deeper: ["NAT and IPv6", "IPv6 has enough addresses for every device, so it does not need this trick. AWS NAT Gateway is the same idea."] });

  // ---------- 5. the world ----------
  add("pc-world", "pc-isp", { name: "Internet provider (ISP)", short: "Provider", icon: "🏢",
    plain: "The company that connects your home or phone to everyone else. Your packets reach its building first, then go wherever they need to.",
    why: "Nobody can run a cable to every website, so you pay one company that is already connected to the others.",
    like: "The local road that leads to the motorway.",
    from: ["pc-router"], to: ["pc-backbone", "pc-dns"],
    title: "The last stretch to your door", code: "fibre        light in glass, fast both ways\ncable TV     fast down, slower up\nDSL          old phone lines, fades with distance\nmobile       radio to a tower, then fibre\nsatellite    low orbit 25-60 ms, high orbit 600+ ms",
    gotchas: ["Advertised speeds are in megabits. Divide by 8 for megabytes: 100 Mbit/s downloads 12.5 MB a second.", "Your provider can see which servers you contact, even though HTTPS hides what you say to them."],
    deeper: ["The last mile", "Usually the slowest and least reliable part of the whole route."] });

  add("pc-world", "pc-dns", { name: "Name lookup (DNS)", short: "DNS", icon: "📖", offpath: "asked before the first packet",
    plain: "Turns a name such as example.com into the number computers use to reach it. It happens before anything else can.",
    why: "People remember names. Routers only understand addresses.",
    like: "Looking up a contact by name so the phone can dial the number.",
    from: ["pc-isp"], to: ["pc-backbone"],
    title: "Who knows the answer?", lang: "bash", code: "dig +trace example.com\n\n.             root servers: ask the .com servers\ncom.          .com servers: ask example.com's own\nexample.com.  its servers: here is the address\n\nThe answer is then remembered for its TTL.",
    gotchas: ["NXDOMAIN means the name does not exist. SERVFAIL means the lookup itself broke.", "After a change, old answers live on until their TTL runs out."],
    deeper: ["Resolvers and name servers", "The Infrastructure tab follows this lookup through Route 53."] });

  add("pc-world", "pc-backbone", { name: "Internet backbone", short: "Backbone", icon: "🕸️",
    plain: "Very fast routers, owned by many companies, that pass packets from network to network until one is next door to the destination.",
    why: "No single company owns the internet. Networks tell each other which addresses they can reach, and packets follow those promises.",
    like: "A relay of couriers: each one knows only who to hand the parcel to next.",
    from: ["pc-isp"], to: ["pc-cables", "pc-server"],
    title: "See the relay", lang: "bash", code: "traceroute example.com\n\n 1  192.168.1.1        2 ms   your router\n 2  isp-edge           9 ms   your provider\n 3  isp-core          12 ms\n 4  exchange          14 ms   networks meet here\n 5  far-network       88 ms   the jump is an ocean\n 6  example.com       89 ms",
    gotchas: ["Packets in one download can take different routes and arrive out of order. TCP puts them back in order.", "A wrong BGP announcement can make a healthy site vanish: in October 2021 Facebook removed its own routes and was unreachable for about six hours."],
    deeper: ["BGP and internet exchange points", "BGP is how networks announce \"you can reach these addresses through me\"."] });

  add("pc-world", "pc-cables", { name: "Fibre and undersea cables", short: "Fibre", icon: "🌊", offpath: "what packets travel in",
    plain: "Hair-thin glass threads that carry bits as flashes of light. Cables on the sea floor carry almost all traffic between continents.",
    why: "Light in glass goes far before fading, and one thread can carry many colours of light at once.",
    like: "Signalling with a torch, billions of times a second, down a very long glass pipe.",
    from: ["pc-backbone"], to: ["pc-server"],
    title: "A speed limit nobody can beat", code: "light in glass    about 200,000 km per second\nLondon-New York   5,570 km\none way           5,570 / 200,000 = 28 ms\nthere and back    56 ms at the very best",
    gotchas: ["No amount of money buys a shorter round trip on the same route. You have to move the data closer, which is what a CDN does.", "Anchors and fishing gear cut cables many times a year. Traffic takes another route and gets slower."],
    deeper: ["Submarine cable maps (TeleGeography)", "Satellites carry a small share; low-orbit ones can help where there is no fibre."] });

  add("pc-world", "pc-server", { name: "The server at the other end", short: "Server", icon: "🗄️",
    plain: "Another computer with the same parts as yours: processor, memory, storage, network card. It has no screen and waits for requests.",
    why: "Someone has to be awake and reachable when you ask.",
    like: "A shop that never closes, with no shop window.",
    from: ["pc-backbone"], to: ["llm-weights"],
    title: "Your laptop and a server", code: "            laptop         typical server\ncores       8-16           64-192\nmemory      16-32 GB       256 GB-1 TB or more\nnetwork     1 Gbit/s       25-100 Gbit/s\nscreen      yes            none\npower       one supply     two, in case one fails",
    gotchas: ["\"Connection refused\" means the machine answered but nothing is listening. A timeout means no answer at all.", "A cloud server is usually a slice of one of these, shared with other customers."],
    deeper: ["Infrastructure tab", "It picks up here: what happens once a request reaches the other side."] });

  // ---------- rail ----------
  add("pc-rail", "pc-bandwidth", { kind: "pattern", name: "Latency is not bandwidth", short: "Two speeds", icon: "🚰", offpath: "two kinds of speed",
    plain: "Latency is how long until the first drop arrives. Bandwidth is how much flows once it does. They are improved in different ways.",
    why: "\"Slow\" can mean either one, and fixing the wrong one changes nothing.",
    like: "A long hose: the tap size sets the flow, the length sets the wait.",
    to: ["pc-cables", "pc-storage"],
    title: "Which one hurts?", code: "many small requests   latency    move closer, ask less often\none huge download     bandwidth  bigger pipe, compress\nvideo call            latency\nfilm streaming        bandwidth",
    gotchas: ["Upgrading from 100 to 1000 Mbit/s barely changes how quickly most web pages open.", "A truck full of hard drives has enormous bandwidth and terrible latency."],
    deeper: ["Round-trip time (RTT)", "ping measures it. A speed test mostly measures bandwidth."] });

  add("pc-rail", "pc-netlayers", { kind: "pattern", name: "Networks are built in layers", short: "Net layers", icon: "🧅", offpath: "who worries about what",
    plain: "Each layer does one job and trusts the one below. Wi-Fi moves bits to the next box, IP finds the way, TCP makes sure it all arrives, HTTP says what you want.",
    why: "You can swap Wi-Fi for a cable without rewriting a single website.",
    like: "You write a letter, the envelope carries the address, and the van does not care what is inside.",
    to: ["pc-router", "pc-nic"],
    title: "The stack", code: "application   HTTP, DNS      what do you want?\nsecurity      TLS            keep it private\ntransport     TCP, UDP/QUIC  to which program, all of it?\nnetwork       IP             to which computer?\nlink          Wi-Fi, Ethernet to the next box",
    gotchas: ["Debug from the bottom up: link, address, name, connection, then the app.", "\"Layer 4\" and \"layer 7\" load balancers are named after this list: transport and application."],
    deeper: ["TCP/IP model and OSI model", "OSI has seven layers. Real networks use roughly these five."] });

  // ---------- pictures ----------
  C.addTabDiagrams({
    computers: {
      title: "Inside the box",
      summary: "Input interrupts the operating system; the processor moves data between storage, memory and cache; the graphics chip draws the result on the screen.",
      zones: [
        { label: "SOFTWARE, RUN BY THE CPU", c0: 1, r0: 0, c1: 1, r1: 0, kind: "tx" },
        { label: "HARDWARE INSIDE THE CASE", c0: 1, r0: 1, c1: 4, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "kb", label: "Keyboard", icon: "⌨️", col: 0, row: 1, role: "input", tag: "INPUT", sub: "your hands", glyph: "terminal", node: "pc-input" },
        { id: "os", label: "Operating system", icon: "🧑‍✈️", col: 1, row: 0, role: "backend", tag: "PROGRAM", sub: "decides who runs", glyph: "worker", node: "pc-os" },
        { id: "cpu", label: "Processor", icon: "🧮", col: 1, row: 1, role: "focal", tag: "CPU", sub: "follows instructions", glyph: "calc", node: "pc-cpu" },
        { id: "cache", label: "Cache", icon: "📎", col: 2, row: 1, role: "store", tag: "~1 NS", sub: "tiny and instant", glyph: "bolt", node: "pc-cache" },
        { id: "ram", label: "Memory", icon: "📋", col: 3, row: 1, role: "store", tag: "~100 NS", sub: "what is open now", glyph: "queue", node: "pc-ram" },
        { id: "disk", label: "Storage", icon: "💾", col: 4, row: 1, role: "store", tag: "~0.1 MS", sub: "kept without power", glyph: "db", node: "pc-storage" },
        { id: "nic", label: "Network card", icon: "📡", col: 3, row: 2, role: "backend", tag: "NETWORK", sub: "bytes to signals", glyph: "globe", node: "pc-nic" },
        { id: "gpu", label: "Graphics chip", icon: "🎨", col: 1, row: 2, role: "backend", tag: "GPU", sub: "millions of pixels", glyph: "image", node: "pc-gpu" },
        { id: "screen", label: "Screen", icon: "🖥️", col: 0, row: 2, role: "input", tag: "OUTPUT", sub: "redrawn 60+ times/s", glyph: "browser", node: "pc-display" }
      ],
      flows: [
        { id: "app", label: "Open an app", steps: [
          { from: "kb", to: "cpu", tag: "INTERRUPT", kind: "link", text: "Your key press interrupts the processor, which drops what it is doing and runs the operating system." },
          { from: "cpu", to: "os", tag: "WHAT NOW?", kind: "default", text: "The operating system is a program too. It works out what you meant and sets up a new process for the app." },
          { from: "disk", to: "ram", tag: "COPY", kind: "default", text: "The app is copied from storage into memory, because it is too slow to run from the drive." },
          { from: "ram", to: "cache", tag: "HOT DATA", kind: "default", text: "Whatever is being used right now is copied again, into the cache." },
          { from: "cache", to: "cpu", tag: "INSTRUCTIONS", kind: "accent", text: "The processor fetches, decodes and executes: billions of small steps each second." },
          { from: "cpu", to: "gpu", tag: "DRAW THIS", kind: "default", text: "The app describes its window, and the graphics chip works out the color of every pixel." },
          { from: "gpu", to: "screen", tag: "PIXELS", kind: "link", text: "The finished picture goes to the screen, and the window appears." }
        ] },
        { id: "type", label: "Type one letter", steps: [
          { from: "kb", to: "cpu", tag: "KEY CODE", kind: "link", text: "The keyboard sends which key it was, and the processor is interrupted." },
          { from: "cpu", to: "os", tag: "WHICH APP?", kind: "default", text: "The operating system turns the key into a letter and wakes the app you are typing in." },
          { from: "cpu", to: "cache", tag: "ADD LETTER", kind: "accent", text: "The app adds the letter to your document, in the fast cache first." },
          { from: "cache", to: "ram", tag: "WRITE BACK", kind: "default", text: "From there it goes to memory. It is not on the drive yet." },
          { from: "cpu", to: "gpu", tag: "REDRAW", kind: "default", text: "Only the part of the window that changed needs drawing again." },
          { from: "gpu", to: "screen", tag: "PIXELS", kind: "link", text: "You see the letter, usually well under a tenth of a second after you pressed the key." },
          { from: "ram", to: "disk", tag: "SAVE", kind: "async", text: "Saving copies it from memory to storage. Until then, a power cut would lose it." }
        ] },
        { id: "message", label: "A message arrives", steps: [
          { from: "nic", to: "ram", tag: "WRITE IT", kind: "default", text: "The network card writes the bytes straight into memory without bothering the processor." },
          { from: "nic", to: "cpu", tag: "INTERRUPT", kind: "accent", text: "Then it interrupts: something has arrived." },
          { from: "cpu", to: "os", tag: "WHOSE IS IT?", kind: "default", text: "The operating system checks the data, works out which app it belongs to and wakes it." },
          { from: "ram", to: "cache", tag: "READ IT", kind: "default", text: "The app reads the message, which brings it from memory into the cache." },
          { from: "cpu", to: "gpu", tag: "DRAW THIS", kind: "default", text: "It asks for a notification to be drawn." },
          { from: "gpu", to: "screen", tag: "PIXELS", kind: "link", text: "The notification appears." }
        ] }
      ]
    },
    "computers-network": {
      title: "Out to the rest of the world",
      summary: "A laptop reaches a server through a home router, an internet provider, the backbone and an undersea cable; DNS finds the address and a nearby copy can shorten the trip.",
      zones: [
        { label: "YOUR HOME", c0: 0, r0: 1, c1: 1, r1: 1, kind: "default" },
        { label: "NETWORKS OWNED BY OTHERS", c0: 2, r0: 0, c1: 3, r1: 2, kind: "default" }
      ],
      nodes: [
        { id: "laptop", label: "Your computer", icon: "💻", col: 0, row: 1, role: "input", tag: "PRIVATE", sub: "192.168.1.23", glyph: "terminal", node: "pc-nic" },
        { id: "router", label: "Home router", icon: "📦", col: 1, row: 1, role: "focal", tag: "NAT", sub: "swaps addresses", glyph: "gateway", node: "pc-router" },
        { id: "isp", label: "Your provider", icon: "🏢", col: 2, row: 1, role: "backend", tag: "ISP", sub: "first stop outside", glyph: "storefront", node: "pc-isp" },
        { id: "dns", label: "DNS resolver", icon: "📖", col: 2, row: 0, role: "external", tag: "NAMES", sub: "name to address", glyph: "scan", node: "pc-dns" },
        { id: "backbone", label: "Backbone routers", icon: "🕸️", col: 3, row: 1, role: "backend", tag: "BGP", sub: "network to network", glyph: "tree", node: "pc-backbone" },
        { id: "cable", label: "Undersea cable", icon: "🌊", col: 3, row: 2, role: "external", tag: "FIBRE", sub: "light in glass", glyph: "stream", node: "pc-cables" },
        { id: "copy", label: "Nearby copy", icon: "📍", col: 2, row: 2, role: "store", tag: "CDN", sub: "same city as you", glyph: "pin", node: "cloudfront" },
        { id: "server", label: "Server", icon: "🗄️", col: 4, row: 1, role: "backend", tag: "PUBLIC", sub: "another computer", glyph: "server", node: "pc-server" }
      ],
      flows: [
        { id: "name", label: "1. Find the address", steps: [
          { from: "laptop", to: "router", tag: "WHERE IS IT?", kind: "link", text: "You typed a name. Your computer needs a number, so it asks." },
          { from: "router", to: "isp", tag: "PASS IT ON", kind: "default", text: "Your router does not know, so it forwards the question." },
          { from: "isp", to: "dns", tag: "LOOK UP", kind: "default", text: "A resolver finds the answer, or already has it from the last person who asked." },
          { from: "dns", to: "isp", tag: "203.0.113.80", kind: "accent", text: "Back comes an address, with a time limit on how long it may be remembered." },
          { from: "isp", to: "router", tag: "ANSWER", kind: "async", text: "The answer returns the way it came." },
          { from: "router", to: "laptop", tag: "ANSWER", kind: "async", text: "Now your computer knows where to send the real request." }
        ] },
        { id: "page", label: "2. Fetch the page", steps: [
          { from: "laptop", to: "router", tag: "PACKETS", kind: "link", text: "The request is cut into packets of up to about 1,500 bytes and sent over Wi-Fi." },
          { from: "router", to: "isp", tag: "NEW SENDER", kind: "accent", text: "The router replaces your private address with its public one, and notes who asked." },
          { from: "isp", to: "backbone", tag: "HOPS", kind: "default", text: "Each router looks only at the destination and picks the next router." },
          { from: "backbone", to: "cable", tag: "AS LIGHT", kind: "default", text: "Across an ocean the bits travel as light. This is where most of the waiting happens." },
          { from: "cable", to: "server", tag: "ARRIVES", kind: "default", text: "The server puts the packets in order and reads the request." },
          { from: "server", to: "cable", tag: "REPLY", kind: "async", text: "The reply is many packets. They cross the ocean too, perhaps through a different cable." },
          { from: "cable", to: "backbone", tag: "REPLY", kind: "async", text: "Routers pass each packet on, one hop at a time." },
          { from: "backbone", to: "isp", tag: "REPLY", kind: "async", text: "Any packet that goes missing is sent again." },
          { from: "isp", to: "router", tag: "TO YOUR HOME", kind: "async", text: "The packets are addressed to your router, because that is the only address the world sees." },
          { from: "router", to: "laptop", tag: "TO YOU", kind: "accent", text: "The router checks its notes, puts your private address back and delivers them." }
        ] },
        { id: "near", label: "3. The shortcut: a nearby copy", steps: [
          { from: "laptop", to: "router", tag: "PACKETS", kind: "link", text: "Same request, but this time DNS gave you the address of a copy in your city." },
          { from: "router", to: "isp", tag: "LEAVE", kind: "default", text: "It leaves your home the same way." },
          { from: "isp", to: "copy", tag: "SHORT TRIP", kind: "accent", text: "It turns off early. A few milliseconds rather than a hundred." },
          { from: "copy", to: "server", tag: "ONLY IF NEW", kind: "async", text: "The copy asks the real server only when it does not have the page, or its copy is too old." },
          { from: "copy", to: "isp", tag: "REPLY", kind: "default", text: "Everyone in your city gets the fast answer." },
          { from: "isp", to: "router", tag: "REPLY", kind: "default", text: "It comes home the way it left." },
          { from: "router", to: "laptop", tag: "TO YOU", kind: "link", text: "The page appears, and the ocean was never crossed." }
        ] }
      ]
    }
  });
})(window.CATALOG);
