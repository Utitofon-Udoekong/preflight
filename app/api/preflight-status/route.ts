import { readFile } from "fs/promises";
import { join } from "path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const statusPath = join(process.cwd(), "preflight_status.json");
  try {
    const raw = await readFile(statusPath, "utf-8");
    const data = JSON.parse(raw);
    return NextResponse.json({
      hasRun: data.hasRun === true,
      terminal: data.terminal ?? [],
      evaluations: data.evaluations ?? [],
      evaluatedIds: data.evaluatedIds ?? [],
      updatedAt: data.updatedAt ?? null,
      baseline: data.baseline ?? null,
    });
  } catch {
    return NextResponse.json({
      hasRun: false,
      terminal: [],
      evaluations: [],
      evaluatedIds: [],
      updatedAt: null,
    });
  }
}
