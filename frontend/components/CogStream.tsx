"use client";

export interface TerminalLine {
  time: string;
  message: string;
}

export function CogStream({ lines }: { lines: TerminalLine[] }) {
  return (
    <section className="panel" style={{ minHeight: 320 }}>
      <h2 style={{ marginBottom: "0.75rem", fontSize: "1.1rem" }}>CogStream</h2>
      <p className="muted" style={{ marginBottom: "1rem", fontSize: "0.85rem" }}>
        Live agent reasoning feed
      </p>
      <div
        className="mono"
        style={{
          maxHeight: 280,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: "0.35rem",
        }}
      >
        {lines.length === 0 ? (
          <span className="muted">Waiting for runner cycle…</span>
        ) : (
          lines.map((line, i) => (
            <div key={`${line.time}-${i}`} style={{ animation: "fadeIn 0.3s ease" }}>
              <span style={{ color: "var(--accent-mantle)" }}>[{line.time}]</span> {line.message}
            </div>
          ))
        )}
      </div>
    </section>
  );
}
