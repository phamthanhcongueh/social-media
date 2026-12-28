import { NextResponse } from "next/server";
import { readKocSnapshots } from "@/lib/csv";

// GET /api/koc/snapshots[?creatorId=...] — append-only growth history, oldest
// first so the client can draw a sparkline directly.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const creatorId = searchParams.get("creatorId");
  let snapshots = readKocSnapshots();
  if (creatorId) snapshots = snapshots.filter((s) => s.creatorId === creatorId);
  snapshots.sort((a, b) => a.date.localeCompare(b.date));
  return NextResponse.json(snapshots);
}
