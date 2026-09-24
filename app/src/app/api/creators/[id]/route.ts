import { NextResponse } from "next/server";
import { readCreators, writeCreators } from "@/lib/csv";
import type { Creator } from "@/lib/types";

// PATCH /api/creators/:id — currently only toggles the creator `type`
// (competitor <-> koc). Kept narrow on purpose: reclassifying a creator must
// never touch their scraped stats or history.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const type: Creator["type"] | undefined =
    body.type === "koc" ? "koc" : body.type === "competitor" ? "competitor" : undefined;
  if (!type) {
    return NextResponse.json({ error: "type must be 'koc' or 'competitor'" }, { status: 400 });
  }

  const creators = readCreators();
  const idx = creators.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "creator not found" }, { status: 404 });
  }
  creators[idx] = { ...creators[idx], type };
  writeCreators(creators);
  return NextResponse.json(creators[idx]);
}
