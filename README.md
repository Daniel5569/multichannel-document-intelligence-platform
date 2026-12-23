# Multichannel Document Intelligence Platform

[![CI](https://github.com/Daniel5569/multichannel-document-intelligence-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/Daniel5569/multichannel-document-intelligence-platform/actions/workflows/ci.yml)

![Screenshot](docs/screenshot.png)

![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)
![Node](https://img.shields.io/badge/node-%E2%89%A520-blue.svg)
![Python](https://img.shields.io/badge/python-%E2%89%A53.11-blue.svg)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Daniel5569/multichannel-document-intelligence-platform&root-directory=apps/web)

Portfolio case study of an asynchronous document pipeline: admission API, Redis Streams queue, Python worker, and a normalized PostgreSQL model.

> **What it reads today:** the plain text of insurance claims, five labelled fields (claim number, policy number, claimant, loss date, claim amount), extracted with regular expressions. **No AI model, no OCR, and no PDF or image parsing is included.** Contracts and invoices are not supported: any profile other than `claims` is rejected by the worker. All data is invented.

## Where the pattern could apply

Only the first row has a working extraction profile, and only for plain text. The others would need new profiles and a real text-extraction step.

| Vertical | Document types | Why this matters |
|----------|---------------|-----------------|
| **InsurTech** | Claims (plain text, implemented) | Asynchronous ingestion, review status before payout decisions |
| **LegalTech** (not implemented) | Contracts, NDAs, agreements from email and portals | Typed extraction evidence, immutable review events, 3NF relational model |
| **FinTech / Lending** (not implemented) | Invoices, bank statements, KYC documents | Bursty async ingestion, schema drift handling, audit trail for compliance |
| **Enterprise back-office** (not implemented) | Mixed document queues from email, APIs, and portals | Dead-letter recovery, XCLAIM, multi-channel normalisation into one schema |

## Business Problem

Document pipelines fail in production when extraction is treated as a single synchronous API endpoint. The real pipeline is messier: documents arrive in bursts over email and portals, field names drift across vendors, extraction fails intermittently, and a human needs to validate before the data is trusted downstream.

This system models the full pipeline: async ingestion → Redis Stream dispatch → typed extraction evidence → 3NF relational normalization. Human validation events exist as a database table; there is no API that writes them yet. Malformed messages are dead-lettered, failed extractions are marked `failed`, and stale messages are XCLAIM-recovered.

The system uses a bicephalous architecture:

- **Next.js / TypeScript** owns ingestion admission, API validation, relational metadata, and Redis Stream dispatch.
- **FastAPI / Python** owns the extraction worker (regular expressions), field mapping, and relational normalization. An OCR or vision step would plug in here; none is included.
- **Redis Streams** decouple gateway latency from document extraction.
- **PostgreSQL** stores the canonical 3NF model, extraction evidence, and a table for human validation events.
- **Docker Compose** runs the stack locally with internal service isolation.

## Why This Exists

Document pipelines fail in production when teams treat extraction as a single synchronous upload endpoint. Real workflows have bursty PDFs, late-arriving email attachments, inconsistent field names, schema drift, and human validation loops. The hard problem is not just OCR. It is turning unreliable unstructured evidence into relational data that finance, insurance, or legal teams can trust.

This case study shows one part of the answer: ingestion, extraction, and normalization split into independently observable stages. Extraction itself is deliberately simple.

## Demo

The web page is a static walkthrough: its buttons change what is on screen and do not call the API. The real flow runs through `POST /api/documents` (see Quick Start): submit the text of a claim, receive `202 Accepted`, and the worker stores the normalized claim and its evidence.

## Architecture

```mermaid
flowchart LR
  Client[API Client] --> Gateway[Next.js Ingestion Gateway]
  Gateway --> Validator[Request Validator]
  Gateway --> PG[(PostgreSQL 3NF Model)]
  Gateway --> Redis[(Redis Stream)]
  Redis --> Engine[Python Extraction Engine]
  Engine --> Extractor[Regex Extractor, claims only]
  Extractor --> Mapper[Field Mapping]
  Mapper --> PG
  Mapper -. not implemented .-> Reviewer[Human Review API]
```

## Runtime Boundaries

```text
apps/web
  Next.js API gateway, document admission, Redis stream producer, relational status APIs

services/engine
  FastAPI internal service, Redis stream consumer group, extraction and 3NF mapping runtime

packages/shared
  Cross-runtime JSON contracts for ingestion payloads

infra
  PostgreSQL schema, sample extraction profiles, and Docker bootstrap assets
```

The gateway never blocks on extraction. It validates and stores metadata, writes an ingestion run, appends one Redis Stream event, and returns `202 Accepted`. Python workers consume the stream and update the relational model asynchronously.

## Asynchronous Flow

```text
1. A channel submits POST /api/documents with document metadata and text payload.
2. Node validates the payload, computes a SHA-256 content hash, and stores source metadata.
3. Node creates a document version and queued ingestion run in PostgreSQL.
4. Node appends a Redis Stream entry and returns 202 Accepted.
5. Python consumes the stream through XREADGROUP; stale pending messages are reclaimed with XCLAIM.
6. The extractor finds five labelled claim fields with regular expressions and stores their position in the text.
7. The mapper normalizes them into claim number, policy number, claimant, loss date, and amount.
8. Python persists extracted entities and canonical claim rows in PostgreSQL.
9. Incomplete claims get the status `needs_review`. The review API is not implemented.
10. The API exposes run status, evidence, and normalized relational data.
```

## Relational Model

The schema is intentionally normalized:

- `document_sources` separates channel identity from document records.
- `documents` stores stable document identity and lifecycle status.
- `document_versions` stores immutable payload versions and content hashes.
- `ingestion_runs` stores each extraction attempt independently.
- `extracted_entities` stores typed evidence spans linked to a run.
- `canonical_claims` stores normalized business facts linked to documents.
- `validation_events` is ready to store reviewer decisions without mutating evidence history; nothing writes to it yet.

This avoids a flat "JSON blob table" while still preserving raw extraction evidence for audit and reprocessing.

## Performance Characteristics

These are local reference characteristics and test guardrails, not hosted production SLOs.

| Path | Methodology | Reference Result | Guardrail |
| --- | --- | --- | --- |
| Ingestion admission | Vitest validates payload, computes hash, mocks storage, and verifies Redis Stream append | local admission is bounded by Postgres insert plus Redis `XADD` | no synchronous Python call |
| Queue decoupling | Integration test uses real Postgres and Redis service containers | one queued run creates one stream entry | `202 Accepted` before extraction |
| Mapping correctness | Pytest maps deterministic evidence into canonical claim fields | required claim fields are normalized or marked missing | no silent partial success |
| Worker failure handling | Pytest injects malformed payloads, extraction failures, and stale pending messages | invalid jobs are dead-lettered, failed jobs are marked, stale work is XCLAIM-recovered | no unhandled promise/task loss |

## Design Decisions & Trade-Offs

| Decision | Benefit | Cost |
| --- | --- | --- |
| Redis Streams over HTTP callbacks | Stable cross-runtime async contract with consumer groups and XCLAIM recovery | Requires stream lag monitoring |
| PostgreSQL 3NF model over schemaless storage | Strong integrity and recruiter-visible data modeling | More schema design upfront |
| Python extraction engine | OCR/NLP libraries can be added later behind a clean worker boundary | Two-runtime deployment complexity |
| Regular expressions instead of OCR or a model | Runs with no paid API key, same output every time | Reads only text with the expected labels |
| Evidence-first validation events | Auditable review trail | More joins for UI queries |

## Prerequisites

- Node.js `>=20` (`.nvmrc` is included)
- Python `>=3.11`, developed with `3.12` (`.python-version` is included)
- Docker Engine `>=24`
- Docker Compose v2
- GitHub CLI `gh` for publication automation

Dependency note: the web app is temporarily pinned to `next@16.3.0-canary.43` / `eslint-config-next@16.3.0-canary.43`. On 2026-06-12, the latest stable `16.2.9` still triggers the nested PostCSS audit advisory, while this canary keeps `npm audit --audit-level=moderate` clean. Move back to stable as soon as the patched stable dependency path ships.

## Quick Start

```bash
cp .env.example .env
docker compose up --build
```

Gateway:

```text
http://localhost:3000
```

Only the Next.js gateway exposes a host port. PostgreSQL, Redis, and the Python engine are reachable only inside the Docker internal network.

Submit a document:

```bash
curl -X POST http://localhost:3000/api/documents \
  -H "content-type: application/json" \
  -d '{
    "channel": "email",
    "externalRef": "claim-email-1042",
    "filename": "claim-packet.txt",
    "mimeType": "text/plain",
    "contentByteSize": 117,
    "contentText": "Claim Number: CLM-2026-1042\nPolicy Number: POL-88A\nClaimant: Ada Morgan\nLoss Date: 2026-05-17\nClaim Amount: $12840.50",
    "extractionProfile": "claims"
  }'
```

## Testing

Whole-repo check:

```bash
npm run check
```

Node gateway:

```bash
cd apps/web
npm ci
npm test
npm run build
npm run audit
```

Python engine:

```bash
cd services/engine
python -m pip install -e ".[dev]"
python -m pytest
python -m ruff check .
python -m black --check .
```

GitHub Actions runs unit tests, a Postgres/Redis integration test, audit, and the Next.js production build.

## Production Safety

Local `.env` files are ignored; commit only `.env.example`. The gateway and engine allow `change-me-in-production` defaults only when `APP_ENV=development` or `ALLOW_INSECURE_DEV_DEFAULTS=1` is set. In production runtime, missing Redis configuration or default database credentials fail closed.

The public ingestion boundary validates allowed mime types, optional byte size, and optional SHA-256 checksum before enqueueing. Unsupported extraction profiles fail closed in the worker.

## What Is Real Vs Demo

- Real: async admission API, normalized PostgreSQL records, Redis Streams with dead-letter/XCLAIM recovery, deterministic regex extraction of five claim fields, and a `needs_review` status.
- Not included: AI models, OCR, PDF and image parsing, file storage, email or portal connectors, reviewer APIs, dashboards. The `channel` field is only a label on the request; `application/pdf` and image types are accepted as metadata, but the text must be sent already extracted.

## Known Limitations / Roadmap

- There is no OCR adapter; production would plug in Textract, Azure Document Intelligence, Tesseract, or a multimodal model.
- Document upload uses text payloads in the public demo to keep the repository dependency-light; the architecture boundary supports object storage uploads.
- Stream retry, XCLAIM pending recovery, and dead-letter behavior are implemented; production should add lag dashboards and alerting.
- Human validation APIs are represented at the schema level; a richer reviewer UI would be the next product layer.

## Context

This is an infrastructure demo. It shows asynchronous queueing, typed extraction evidence, normalized relational modeling, worker failure handling, and CI-backed reproducibility in one inspectable monorepo.
## Architecture Decisions FAQ

**Q: Why async extraction via Redis Streams instead of a synchronous call per request?**

The regex extraction in this repo is fast. The queue is there for what would replace it: OCR or a model call can take many seconds. A synchronous handler would hold the HTTP connection open, block the Next.js serverless slot, and produce timeout errors for any document over a few pages. Redis Streams decouple intake from processing: the gateway returns a job ID immediately, the Python worker processes at its own pace, and the client polls for completion. This also makes retry and dead-letter handling explicit rather than hidden inside a try/catch.

**Q: Why PostgreSQL with normalized 3NF tables instead of a document store like MongoDB?**

Extracted fields are typed and relational — a claim belongs to one document and one ingestion run, and each extracted field belongs to one run. Storing that as JSONB blobs makes queries such as "claims with a missing amount" expensive and fragile. Normalized tables make those queries trivial SQL and let the schema enforce that a claim cannot exist without a parent document. MongoDB would simplify the write path at the cost of every read that crosses entity boundaries.

**Q: What happens to a document if the extraction worker crashes mid-process?**

The Redis Streams consumer group keeps the message in a pending-entries list (PEL) until it is explicitly acknowledged. A crashed worker never sends the ACK, so the message reappears after the visibility timeout and is picked up by the next available worker instance. The document row in PostgreSQL remains in `extracting` status — the new worker overwrites the fields rather than creating a duplicate. This is why idempotent writes matter: the same extraction result applied twice produces the same row state.

**Q: Why split Python for extraction and Node.js for the gateway?**

Next.js API routes handle HTTP, validation, and the React frontend in one deployment unit — that is what they are optimized for. Python has the mature OCR and model libraries that a real extractor would need; none of them is used here today. The split adds one network hop but keeps each process doing what its runtime is best at.

**Q: What channels does multichannel cover in practice?**

The current implementation accepts text through one HTTP endpoint. It does not parse PDFs. The architecture is designed so that adding an email ingestor (IMAP + attachment stripping), a Slack webhook receiver, or an S3 event trigger requires only a new intake route that publishes to the same Redis Stream — the extraction worker does not change. The word multichannel describes this extension point, not a claim that all channels are already implemented.

**Q: Why CI-test extraction outputs instead of only testing the API surface?**

An API test that checks HTTP 200 and a job ID proves routing works, not that the extraction logic is correct. The Python tests in this repo run the extractor and the mapper on sample claims and assert that specific fields have the expected values. This catches pattern changes and dependency updates that silently change what is extracted.
