# System design: Design file upload and storage

> Audio id: `sd-file-upload`. Save the NotebookLM audio as `audio/sd-file-upload.m4a` (or .mp3 / .wav).
>
> Suggested NotebookLM prompt: Explain this to a curious developer who is new to the topic. Plain English, concrete examples, one analogy per idea. Say why each piece exists and what goes wrong without it. No sales talk, no product comparisons beyond what the source says. About 8–12 minutes. Focus on walk through this design question: requirements, the rough numbers, the architecture flow step by step, the trade-offs and where it breaks.

## Design file upload and storage

Let users upload files from a few kilobytes up to several gigabytes, check them for malware, process them (such as thumbnails), and serve them back securely.

### Requirements
Functional:
- Upload files up to 5 GB, resuming after a dropped connection
- Scan every file for malware before it is shared
- Generate thumbnails or previews after upload
- Download through short-lived, access-controlled links
- List a user's files and their status

Non-functional:
- Large uploads never pass through your application servers
- Files are durable: 11 nines of durability
- A file is not downloadable until it passes the scan
- Retries and duplicate events do not create duplicate records

### Back-of-envelope (illustrative)
- 2 million uploads per day
- Average file 5 MB
- 1 KB of metadata per file
- Keep files indefinitely
- 1 GB file uploaded in 16 MiB parts

- Uploads per second: 2M ÷ 86,400 s → ≈ 23 uploads/s
- Ingest bandwidth: 2M × 5 MB ÷ 86,400 s × 8 bits → ≈ 115 MB/s ≈ 0.93 Gbit/s, carried by S3, not your servers
- Storage per year: 2M × 5 MB × 365 → ≈ 3.65 PB
- Metadata per year: 2M × 365 × 1 KB → ≈ 730 GB
- Parts for a 1 GB file: 1,024 MiB ÷ 16 MiB → 64 parts (S3 allows up to 10,000)

### Recommended stack
- Request from: Web browser (single-page app)
- Real-time pattern: Short polling
- Identity provider: Amazon Cognito
- Load balancer / API entry: Amazon API Gateway
- Middle layer: Direct to service (no middle layer)
- Compute: AWS Lambda
- Architecture style: Microservices
- State: Stateless services
- Messaging: Amazon EventBridge
- Cache: No cache
- Database: Amazon DynamoDB
- Connection pooling: No connection pooler
- High availability: Multi-AZ (active-passive)

The API only hands out presigned S3 URLs and records metadata, so a small Lambda behind API Gateway is enough and large bytes go straight from the browser to S3. S3 emits an event for each new object and EventBridge routes it to scan and thumbnail functions, so processing scales on its own and you can add consumers without changing the uploader. DynamoDB holds one record per file with a status field, and CloudFront serves finished files.

### Architecture flow: Upload a file
1. Browser → API + Lambda: POST /uploads with name, size and type
2. API + Lambda → File records: Create a file record: status pending
3. API + Lambda → Browser: A presigned PUT URL, valid for 5 minutes
4. Browser → S3 bucket: Upload straight to S3, in parts if the file is large; your servers never carry the bytes
5. S3 bucket → EventBridge: Object Created event
6. EventBridge → Virus scan: Scan for malware
7. EventBridge → Thumbnailer: Make thumbnails for images
8. Virus scan → File records: Status: clean (or quarantined)

### Architecture flow: Download a file
1. Browser → API + Lambda: GET /files/123
2. API + Lambda → File records: Check the caller may read this file
3. API + Lambda → Browser: A signed CloudFront URL that expires
4. Browser → CloudFront: Download through the CDN
5. CloudFront → S3 bucket: On a cache miss, fetch from the private bucket (origin access control)

### Building blocks used
- **Presigned direct-to-S3 uploads:** The client uploads directly to S3 with a time-limited signed URL, so gigabytes never touch your API or its timeouts.
- **Idempotency keys:** S3 events can arrive more than once; keying processing on bucket, key and version makes the second run a no-op.
- **Backpressure:** A burst of uploads queues scan jobs instead of overwhelming the scanner, and the file stays 'pending' until its turn.
- **Rate limiting:** Cap upload URLs per user and total bytes per day so one account cannot fill your storage bill.

### Key trade-offs
- **Multipart upload vs Single PUT.** Pick Multipart upload: For files over about 100 MB or on unreliable networks: parts upload in parallel and a failed part retries alone. Pick Single PUT: For small files, where one request is simpler and faster.
- **Scan before making available vs Scan after, then quarantine.** Pick Scan before making available: When serving an infected file is unacceptable: upload to a quarantine bucket, copy to the clean bucket after the scan passes. Pick Scan after, then quarantine: Only for low-risk internal files where speed matters more than a short exposure window.
- **Upload through your API vs Presigned direct to S3.** Pick Upload through your API: Only when you must transform or validate the bytes inline and files are small. Pick Presigned direct to S3: Almost always: no bandwidth cost on your servers, no request timeout limits, and S3 handles retries.

### Where it breaks
- **Orphaned and incomplete uploads.** Abandoned multipart uploads keep their parts, and you pay for them; a record can exist with no object, or the reverse. Handle it: Add an S3 lifecycle rule to abort incomplete multipart uploads after a few days, and a reconciliation job that compares metadata with the bucket.
- **Malicious or oversized files.** A user can upload malware, a decompression bomb, or a file claiming to be an image. Handle it: Enforce size and content-type in the presigned policy, scan in an isolated environment with CPU and time limits, and check real file signatures, not just extensions.

### Scaling ladder
- **About 1K users:** Presigned PUT URLs from one Lambda; One bucket, one table
- **About 1M users:** Multipart uploads with resume for large files; S3 events through EventBridge to scan and thumbnail workers; CloudFront with signed URLs for downloads
- **About 100M users:** Separate quarantine and clean buckets with per-tenant prefixes; S3 Intelligent-Tiering or lifecycle rules to move cold files to cheaper storage; Deduplication by content hash and per-account quotas
