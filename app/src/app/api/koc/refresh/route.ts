import { NextResponse } from "next/server";
import { v4 as uuid } from "uuid";
import { readCreators, writeCreators, appendKocSnapshot } from "@/lib/csv";
import { scrapeCreatorStats } from "@/lib/apify";

// POST /api/koc/refresh { creatorId } — re-scrape one creator's headline stats,
// update the live row, and append a snapshot so growth is charted over time.
// Each call costs Apify credits, so this is user-triggered (not a poller).
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const creatorId: string = body.creatorId || "";
  if (!creatorId) {
    return NextResponse.json({ error: "creatorId is required" }, { status: 400 });
  }

  const creators = readCreators();
  const idx = creators.findIndex((c) => c.id === creatorId);
  if (idx === -1) {
    return NextResponse.json({ error: "creator not found" }, { status: 404 });
  }
  const creator = creators[idx];

  try {
    const stats = await scrapeCreatorStats({
      username: creator.username,
      platform: creator.platform,
    });
    const now = new Date().toISOString();
    creators[idx] = {
      ...creator,
      profilePicUrl: stats.profilePicUrl || creator.profilePicUrl,
      followers: stats.followers,
      reelsCount30d: stats.reelsCount30d,
      avgViews30d: stats.avgViews30d,
      lastScrapedAt: now,
    };
    writeCreators(creators);
    appendKocSnapshot({
      id: uuid(),
      creatorId: creator.id,
      username: creator.username,
      platform: creator.platform,
      date: now,
      followers: stats.followers,
      reelsCount30d: stats.reelsCount30d,
      avgViews30d: stats.avgViews30d,
    });
    return NextResponse.json(creators[idx]);
  } catch (err) {
    console.error(`KOC refresh failed for @${creator.username}:`, err);
    return NextResponse.json({ error: "scrape failed" }, { status: 502 });
  }
}
