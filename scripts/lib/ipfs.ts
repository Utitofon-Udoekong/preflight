import { keccak256, toBytes, type Hex } from "viem";

export interface IpfsPinResult {
  cid: string;
  actionHash: Hex;
  gatewayUrl: string;
}

export async function pinDecisionToIpfs(
  decisionObject: Record<string, unknown>
): Promise<IpfsPinResult | null> {
  const json = JSON.stringify(decisionObject, null, 2);
  const jwt = process.env.IPFS_PINATA_JWT;

  if (!jwt) {
    return null;
  }

  const body = new FormData();
  body.append(
    "file",
    new Blob([json], { type: "application/json" }),
    "aegis-decision.json"
  );

  const metadata = JSON.stringify({ name: "aegis-decision" });
  body.append("pinataMetadata", metadata);

  const response = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
    method: "POST",
    headers: { Authorization: `Bearer ${jwt}` },
    body,
  });

  if (!response.ok) {
    console.warn("Pinata pin failed:", response.status, await response.text());
    return null;
  }

  const data = (await response.json()) as { IpfsHash?: string };
  const cid = data.IpfsHash;
  if (!cid) return null;

  const actionHash = keccak256(toBytes(`ipfs://${cid}`));
  return {
    cid,
    actionHash,
    gatewayUrl: `https://gateway.pinata.cloud/ipfs/${cid}`,
  };
}

export function fallbackActionHash(decisionStr: string): Hex {
  return keccak256(toBytes(decisionStr));
}
