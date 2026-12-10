# System design: Design video streaming

> Audio id: `sd-video-streaming`. Save the NotebookLM audio as `audio/sd-video-streaming.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design video streaming

Let creators upload videos, convert them into several qualities, and let viewers play them smoothly on any device and network.

### Requirements
Functional:
- Upload a source video
- Transcode it into multiple resolutions and bitrates
- Play with adaptive bitrate streaming (HLS or DASH)
- Browse and search video metadata
- Resume playback where the viewer stopped

Non-functional:
- Playback starts in under 2 seconds on a good connection
- Video segments are served from the edge, not your servers
- A transcoding failure retries without losing the upload
- Egress cost is the main cost; keep the cache hit ratio high

### Back-of-envelope (illustrative)
- 100,000 videos uploaded per day
- Average video 10 minutes (600 s)
- Bitrate ladder totals 8 Mbit/s across all renditions
- 1 million viewers watching at peak at an average 3 Mbit/s
- A transcoding worker runs at 2× real time

- Storage per video: 8 Mbit/s × 600 s ÷ 8 bits per byte → 600 MB across all renditions
- Daily new storage: 100,000 × 600 MB → ≈ 60 TB per day
- Transcoding capacity: 100,000 × 10 min ÷ 2 ÷ 1,440 min per day → ≈ 350 workers busy on average
- Peak egress: 1M viewers × 3 Mbit/s → ≈ 3 Tbit/s, which only a CDN can serve

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Application Load Balancer
- Middle layer: Direct to service (no middle layer)
- Compute: ECS on Fargate
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon SQS
- Cache: No cache
- Database: Aurora / RDS for PostgreSQL
- Connection pooling: Amazon RDS Proxy
- High availability: Multi-AZ (active-passive)

The video bytes never touch the app: viewers fetch HLS segments from CloudFront, which pulls from an S3 origin and caches popular segments at the edge. Uploads go to S3 by presigned URL, an S3 event puts a job on SQS, and transcoding workers (or AWS Elemental MediaConvert) turn the source into a rendition ladder. Fargate runs the metadata API, and Aurora PostgreSQL with RDS Proxy stores videos, channels and watch history in relational form, since the data is small and relational.

### Architecture flow: Upload and transcode
1. Creator → Video API: Start an upload
2. Video API → Creator: Presigned multipart URLs
3. Creator → S3: raw uploads: Upload the original in chunks
4. S3: raw uploads → SQS jobs: One transcoding job per video
5. SQS jobs → Transcoders: Workers pull jobs at their own pace
6. Transcoders → S3: renditions: 240p to 1080p renditions, cut into 4-second HLS segments, plus manifests
7. Transcoders → Catalog (Aurora): Status: ready to watch

### Architecture flow: Watch a video
1. Viewer → Video API: GET /videos/42
2. Video API → Catalog (Aurora): Title, rights and the manifest URL
3. Viewer → CloudFront: Fetch the master playlist, then segments
4. CloudFront → S3: renditions: Only cache misses reach S3; popular videos stay at the edge
5. CloudFront → Viewer: The player switches quality every few segments as bandwidth changes

### Building blocks used
- **Presigned direct-to-S3 uploads:** Source files are large; creators upload straight to S3 in parts so the API never carries video bytes.
- **Backpressure:** Uploads arrive in bursts; an SQS queue lets transcoding workers pull at their own pace and scale on queue depth.
- **Hot keys:** A viral video makes the same few segments the most requested objects; a high CDN cache hit ratio and an origin shield protect the S3 origin.
- **Idempotency keys:** A job may be delivered twice or a worker may die mid-way; writing renditions to deterministic keys makes a retry safe.

### Key trade-offs
- **Managed transcoding (MediaConvert) vs Self-run workers with FFmpeg.** Pick Managed transcoding (MediaConvert): When you want no fleet to manage and can accept per-minute pricing. Pick Self-run workers with FFmpeg: At very high volume or when you need custom encoding that a managed service lacks.
- **HLS vs DASH.** Pick HLS: When Apple devices matter: HLS plays natively there and is widely supported elsewhere. Pick DASH: When you want codec flexibility and control on non-Apple platforms; many services package both from the same segments with CMAF.
- **Pre-transcode every rendition vs Transcode on demand.** Pick Pre-transcode every rendition: For popular catalogs, where watch time repays the encoding cost. Pick Transcode on demand: For a long tail that is rarely watched; encode the top renditions first and the rest when requested.

### Where it breaks
- **Origin overload on a cold or viral video.** When a new video goes viral, many edge locations miss at once and all fetch the same segments from S3. Handle it: Turn on CloudFront Origin Shield so edge misses collapse into one request per object, and keep segment keys immutable so cache entries never need invalidating.
- **Transcoding backlog and failures.** A flood of uploads can push publish time from minutes to hours, and a worker crash wastes a long job. Handle it: Split videos into chunks encoded in parallel, retry failed chunks only, scale workers on queue age, and publish the lowest rendition first.

### Scaling ladder
- **About 1K users:** Serve a single MP4 from S3 behind CloudFront; One small database
- **About 1M users:** HLS with a three or four rendition ladder; SQS-driven transcoding workers; CloudFront in front of S3 with long cache TTLs on segments
- **About 100M users:** Chunked parallel transcoding and per-title bitrate ladders; Origin Shield, multi-CDN or Regional origins, and tiered storage for old videos; Read replicas for metadata and a separate search service
