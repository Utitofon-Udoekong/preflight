import { readFile } from "fs/promises";
import { join } from "path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const baselinePath = join(process.cwd(), "reasoning", "baseline.json");
  const statusPath = join(process.cwd(), "preflight_status.json");

  try {
    const raw = await readFile(baselinePath, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    try {
      const status = JSON.parse(await readFile(statusPath, "utf-8"));
      if (status.baseline) return NextResponse.json(status.baseline);
    } catch {
      /* fall through */
    }
    return NextResponse.json({
      source: "none",
      historyCount: 0,
      medianTransferUsd: 0,
      monthlySpendUsd: 0,
      transfersLast24h: 0,
      computedAt: null,
    });
  }
}
