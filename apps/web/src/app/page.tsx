"use client";

import { useMemo, useState } from "react";

const sampleText = `Claim Number: CLM-2026-1042
Policy Number: POL-88A
Claimant: Ada Morgan
Loss Date: 2026-05-17
Claim Amount: $12,840.50`;

// Same patterns as services/engine/document_engine/extractor.py
const fields: [string, RegExp][] = [
  ["Claim number", /\bClaim\s*(?:Number|No\.?)\s*:\s*([A-Z0-9-]+)/i],
  ["Policy number", /\bPolicy\s*(?:Number|No\.?)\s*:\s*([A-Z0-9-]+)/i],
  ["Claimant", /\bClaimant\s*:\s*([A-Za-z][A-Za-z .'-]{1,100})/i],
  ["Loss date", /\bLoss\s*Date\s*:\s*(\d{4}-\d{2}-\d{2})/i],
  ["Claim amount", /\bClaim\s*Amount\s*:\s*\$?\s*([0-9,]+(?:\.[0-9]{2})?)/i]
];

const steps = [
  { step: "Step 1", status: "queued", detail: "Request checked, text saved, 202 returned" },
  { step: "Step 2", status: "processing", detail: "document-engine takes the job from the Redis Stream" },
  { step: "Step 3", status: "fields saved", detail: "Each value is stored with its position in the text" },
  { step: "Step 4", status: "completed", detail: "Or needs_review when a field is missing" }
];

export default function Home() {
  const [profile, setProfile] = useState("claims");
  const [status, setStatus] = useState<"queued" | "completed" | "needs_review" | "failed">("queued");
  const [content, setContent] = useState(sampleText);

  const entities = useMemo(
    () =>
      fields.map(([label, pattern]) => [
        label,
        profile === "claims" ? (content.match(pattern)?.[1]?.trim() ?? "missing") : "not read"
      ]),
    [content, profile]
  );

  function previewStatus() {
    if (profile !== "claims") {
      setStatus("failed");
      return;
    }
    setStatus(entities.some(([, value]) => value === "missing") ? "needs_review" : "completed");
  }

  return (
    <main className="appShell">
      <section className="topbar" aria-label="Workspace summary">
        <div>
          <p className="eyebrow">Text extraction demo, fixed rules, no AI</p>
          <h1>Multichannel Document Intelligence Platform</h1>
          <p className="subtitle">
            Send the text of an insurance claim, queue the job, and save five fields with their position in
            the text. This page is a static preview: it does not call the API.
          </p>
        </div>
      </section>

      <section className="metricsGrid" aria-label="Pipeline metrics">
        <Metric label="Ingestion status" value="queued" detail="202 response before extraction" />
        <Metric label="Input read today" value="plain text" detail="PDF, PNG and JPEG files are not read" />
        <Metric label="Pending reclaim" value="60 s" detail="XCLAIM stale-message recovery" />
        <Metric label="Dead-letter stream" value="on" detail="Unreadable queue messages are set aside" />
      </section>

      <section className="workArea">
        <form className="panel formGrid" onSubmit={(event) => event.preventDefault()}>
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Ingestion</p>
              <h2>Document boundary</h2>
            </div>
            <span className={`statePill ${status}`}>{status}</span>
          </div>

          <label className="field">
            <span className="fieldLabel">Extraction profile</span>
            <select value={profile} onChange={(event) => setProfile(event.target.value)}>
              <option value="claims">claims</option>
              <option value="unsupported">unsupported profile</option>
            </select>
          </label>

          <label className="field">
            <span className="fieldLabel">Text body (plain text)</span>
            <textarea value={content} onChange={(event) => setContent(event.target.value)} />
          </label>

          <button className="primaryButton" onClick={previewStatus} type="button">
            Preview final status
          </button>
        </form>

        <section className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Extraction evidence</p>
              <h2>Fields found in the text</h2>
            </div>
            <span className={`statePill ${profile === "claims" ? "completed" : "failed"}`}>
              {profile === "claims" ? "profile supported" : "blocked"}
            </span>
          </div>

          <div className="entityGrid">
            {entities.map(([label, value]) => (
              <article className="entityTile" key={label}>
                <strong>{value}</strong>
                <span className="fieldLabel">{label}</span>
              </article>
            ))}
          </div>
        </section>

        <aside className="panel">
          <div className="panelHeader">
            <div>
              <p className="eyebrow">Processing</p>
              <h2>Document status</h2>
            </div>
          </div>

          <div className="timeline">
            {steps.map((item) => (
              <article className="timelineItem" key={item.step}>
                <span>{item.step}</span>
                <strong>{item.status}</strong>
                <small>{item.detail}</small>
              </article>
            ))}
            <article className="timelineItem">
              <span>Planned</span>
              <strong>Human review</strong>
              <small>Not built yet: no screen or API to correct the fields</small>
            </article>
          </div>
        </aside>
      </section>
    </main>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <article className="metricCard">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}
