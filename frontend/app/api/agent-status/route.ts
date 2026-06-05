import { readFile } from "fs/promises";
import { join } from "path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const statusPath = join(process.cwd(), "..", "agent_status.json");
  try {
    const raw = await readFile(statusPath, "utf-8");
    return NextResponse.json(JSON.parse(raw));
  } catch {
    return NextResponse.json({
      terminal: [
        {
          time: new Date().toISOString().slice(11, 19),
          message: "No agent_status.json yet — run npm run runner:once from repo root",
        },
      ],
      updatedAt: null,
    });
  }
}
