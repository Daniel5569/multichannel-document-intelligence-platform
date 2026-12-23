# Multichannel Document Intelligence Platform

Send the text of an insurance claim and get back its key facts, such as claim number, date and amount, saved in order in a database.

![Web page with a sample claim, the five fields found in it and the processing steps](docs/screenshot.png)

*The web page is a static preview with a sample claim. Human review is marked as planned: it is not built yet.*

This is a portfolio demonstration with invented data. There is no online demo.

## How it works

1. A program sends the text of a claim to the API and gets an immediate "accepted" reply.
2. The document waits in a queue, and a Python service picks it up.
3. The service finds five labelled fields: claim number, policy number, claimant, loss date and claim amount.
4. It saves the values and where each one was found in the text.
5. If a field is missing, the document is marked `needs_review`.

## Try it

```bash
cp .env.example .env
docker compose up --build
```

Then, in a second terminal:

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

Read the result at `http://localhost:3000/api/documents/<documentId>`.

## Built with

Next.js, TypeScript, Python, FastAPI, Redis Streams, PostgreSQL and Docker Compose.

## What works and what doesn't

- Works: reading the five fields from plain text, saving them with their position, marking incomplete claims, setting aside unreadable queue messages.
- No AI model, no OCR, and no PDF or image reading. Fields are found with fixed text patterns, so the labels must match.
- Only insurance claims. Contracts and invoices are not supported.
- No connection to email or portals. "Multichannel" is only a label on each request.
- No screen or API for a person to correct the results yet.
- The web page is a static walkthrough: its button does not call the API.

More: [technical details](docs/DETAILS.md).
