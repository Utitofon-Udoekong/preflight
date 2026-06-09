import { readFile, readdir } from "fs/promises";
import { join } from "path";
import { NextResponse } from "next/server";
import { keccak256, toBytes } from "viem";

export const dynamic = "force-dynamic";

function payloadHash(payload: Record<string, unknown>): string {
  return keccak256(toBytes(JSON.stringify(payload)));
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ hash: string }> }
) {
  const { hash } = await params;
  const dir = join(process.cwd(), "reasoning");
  const direct = join(dir, `${hash}.json`);

  try {
    const raw = await readFile(direct, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    try {
      const files = await readdir(dir);
      for (const file of files) {
        if (!file.endsWith(".json") || file === "baseline.json") continue;
        const content = JSON.parse(
          await readFile(join(dir, file), "utf-8")
        ) as Record<string, unknown>;
        if (payloadHash(content) === hash) {
          return NextResponse.json(content);
        }
      }
    } catch {
      /* fall through */
    }
    return NextResponse.json({ error: "Reasoning not found" }, { status: 404 });
  }
}
