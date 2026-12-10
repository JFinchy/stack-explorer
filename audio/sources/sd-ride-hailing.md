# System design: Design ride-hailing and location

> Audio id: `sd-ride-hailing`. Save the NotebookLM audio as `audio/sd-ride-hailing.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design ride-hailing and location

Track drivers' live locations, match a rider with a nearby available driver, and show the driver's position on the rider's map during the trip.

### Requirements
Functional:
- Drivers send their location every few seconds
- A rider requests a ride and is matched with a nearby available driver
- The rider sees the driver's live position on a map
- Track trip state: requested, matched, picked up, completed
- Estimate the arrival time and fare

Non-functional:
- Matching completes in under 5 seconds
- Location writes sustain hundreds of thousands per second
- A driver is never matched to two riders at once
- Losing one location update is fine; losing a trip state change is not

### Back-of-envelope (illustrative)
- 1 million drivers online at peak
- A location update every 4 seconds, 100 bytes each
- 5 million rides per day, peak 5× the average
- 100,000 active trips at peak, each pushing a position to the rider every 4 seconds

- Location writes per second: 1M drivers ÷ 4 s → 250,000 updates/s
- Location bandwidth: 250,000 × 100 B → ≈ 25 MB/s inbound
- Live position store: 1M drivers × 50 B (latest only) → ≈ 50 MB; only the latest point is needed for matching
- Rides per second: 5M ÷ 86,400 s × 5 peak → ≈ 290 ride requests/s at peak
- Pushes to riders: 100,000 trips ÷ 4 s → 25,000 pushes/s

### Recommended stack
- Request from: Mobile app (iOS / Android)
- Real-time pattern: Server-Sent Events
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Backend for Frontend (BFF)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateful services
- Messaging: Amazon Kinesis Data Streams
- Cache: ElastiCache (Valkey / Redis OSS)
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

Driver locations are hot, short-lived data, so the latest position per driver goes into ElastiCache for Valkey with geospatial commands (or cell-keyed sets using geohash or H3), and each update is also written to a Kinesis stream for trip history and analytics. Riders get one-way position updates over SSE, a simple fit for server-to-client pushes through an ALB with a heartbeat. Fargate runs matching and trip services, and DynamoDB stores trips with conditional writes so a driver cannot be assigned twice.

### Architecture flow: Drivers report location
1. Driver app → Mobile BFF: GPS position every 4 seconds
2. Mobile BFF → Location service: Forward the ping
3. Location service → Geo index: Update the driver's position in the geo index (GEOADD)
4. Location service → Kinesis pings: Stream pings for trip history and surge pricing

### Architecture flow: Request a ride
1. Rider app → Mobile BFF: Request a ride, with an idempotency key
2. Mobile BFF → Matching: Find a driver
3. Matching → Geo index: Nearest available drivers within 2 km
4. Matching → Driver app: Offer the trip to one driver at a time, 15-second timeout
5. Matching → Trip service: Accepted: start the trip saga
6. Trip service → Trips table: Write the trip record
7. Trip service → Rider app: Server-sent events: your driver is on the way

### Building blocks used
- **Sharding and partitioning:** Drivers are partitioned by geographic cell (geohash or H3), so a nearby search reads one or a few cells and load spreads by city.
- **Hot keys:** A stadium letting out or an airport concentrates demand in one cell; hot cells are split into finer cells or served by more replicas.
- **Backpressure:** Location streams are bursty; Kinesis buffers history writes so slow analytics never slows matching.
- **Saga:** A trip spans matching, driver acceptance, dispatch and payment; compensating steps release the driver and cancel charges if one step fails.
- **Idempotency keys:** A rider who taps 'request' twice on bad signal must get one trip, not two.
- **Geospatial indexing (geohash, S2, H3):** Driver positions become geohash or H3 cells, so "drivers within 2 km" reads a handful of cells instead of scanning every driver.

### Key trade-offs
- **Geohash vs H3 hexagons.** Pick Geohash: When you want simple string prefixes that work in any key-value store. Pick H3 hexagons: When equal-distance neighbors matter: hexagon cells have uniform neighbor distance and avoid geohash's edge effects.
- **SSE to riders vs WebSocket.** Pick SSE to riders: When updates flow only server to rider, as with the driver pin; SSE reconnects automatically and is simple to operate. Pick WebSocket: For drivers' apps that need low-latency two-way messages such as accept and decline.
- **Update location every second vs Every 4–5 seconds.** Pick Update location every second: Only in the final approach to pickup, where smooth movement matters. Pick Every 4–5 seconds: Normally: it cuts write load 4× or more, and the client animates between points.

### Where it breaks
- **Location write storm.** Hundreds of thousands of updates per second can overwhelm a database that stores every point. Handle it: Keep only the latest position in memory for matching, batch the history into Kinesis and S3, and send updates less often when a driver is idle or stationary.
- **Double assignment.** Two ride requests can pick the same nearby driver at the same moment. Handle it: Claim the driver with a conditional write (set status to 'offered' only if currently 'available') and retry the next candidate on failure.

### Scaling ladder
- **About 1K users:** One service and one database with a latitude/longitude index; Polling for position is fine
- **About 1M users:** Valkey geospatial index for live drivers; SSE for rider updates, Kinesis for location history; Matching service claims drivers with conditional writes
- **About 100M users:** Per-city shards of the location index, each with replicas; Regional deployments so each city's traffic stays local; Batching, delta compression and adaptive update rates to control mobile data and write volume
