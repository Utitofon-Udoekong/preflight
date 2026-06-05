import { AGENT_CORE_ADDRESS, EXPLORER_URL } from "@/lib/agent-core";

export function VerificationStrip() {
  const github = process.env.NEXT_PUBLIC_GITHUB_URL || "https://github.com";
  const contract = AGENT_CORE_ADDRESS;

  return (
    <footer className="panel full-width" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", alignItems: "center" }}>
      <span className="badge">Mantle Sepolia</span>
      <span className="badge">ERC-8004 Identity</span>
      <span className="badge">Open source</span>
      {contract && contract !== "0x0000000000000000000000000000000000000000" ? (
        <a
          className="badge"
          href={`${EXPLORER_URL}/address/${contract}`}
          target="_blank"
          rel="noreferrer"
        >
          Verified contract ↗
        </a>
      ) : (
        <span className="badge muted">Deploy AgentCore to enable explorer link</span>
      )}
      <a className="badge" href={github} target="_blank" rel="noreferrer">
        GitHub repo ↗
      </a>
    </footer>
  );
}
