import { loadEnvConfig } from "@next/env";
import { join } from "path";
import { NextResponse } from "next/server";
import { fetchSafePending } from "@/lib/safe-pending";

loadEnvConfig(process.cwd());

export const dynamic = "force-dynamic";

export async function GET() {
  const safeAddress =
    process.env.SAFE_ADDRESS ?? process.env.NEXT_PUBLIC_SAFE_ADDRESS;

  if (!safeAddress || safeAddress === "0x0000000000000000000000000000000000000000") {
    return NextResponse.json({ configured: false, pending: [] });
  }

  try {
    const pending = await fetchSafePending(safeAddress);
    return NextResponse.json({ configured: true, safeAddress, pending });
  } catch (e) {
    return NextResponse.json(
      { configured: true, safeAddress, pending: [], error: (e as Error).message },
      { status: 502 }
    );
  }
}
