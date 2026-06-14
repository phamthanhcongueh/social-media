import type { Platform } from "./types";

/**
 * Normalized reel/video shape returned by every platform scraper.
 * `videoUrl` must be a directly fetchable media URL (for download → Gemini).
 */
export interface ScrapedReel {
  videoUrl: string;
  postUrl: string;
  views: number;
  likes: number;
  comments: number;
  username: string;
  thumbnail: string;
  timestamp: string; // ISO 8601
}

export interface CreatorStats {
  profilePicUrl: string;
  followers: number;
  reelsCount30d: number;
  avgViews30d: number;
}

/** Minimal creator info needed by the scrapers. */
export interface CreatorRef {
  username: string;
  platform: Platform;
}

const ACTORS: Record<Platform, string> = {
  instagram: "apify~instagram-scraper",
  tiktok: "clockworks~tiktok-scraper",
  facebook: "apify~facebook-reels-scraper",
};

function getToken(): string {
  const token = process.env.APIFY_API_TOKEN;
  if (!token) throw new Error("APIFY_API_TOKEN not set");
  return token;
}

/** Run an Apify actor synchronously and return its dataset items. */
async function runActor<T = Record<string, unknown>>(
  actorId: string,
  input: object
): Promise<T[]> {
  const token = getToken();
  const response = await fetch(
    `https://api.apify.com/v2/acts/${actorId}/run-sync-get-dataset-items?token=${token}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Apify ${actorId} error ${response.status}: ${text}`);
  }

  return (await response.json()) as T[];
}

function daysAgoISODate(nDays: number): string {
  return new Date(Date.now() - nDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

function pickNumber(...vals: unknown[]): number {
  for (const v of vals) {
    if (typeof v === "number" && !Number.isNaN(v)) return v;
    if (typeof v === "string") {
      const n = parseInt(v.replace(/[^0-9]/g, ""), 10);
      if (!Number.isNaN(n)) return n;
    }
  }
  return 0;
}

// ────────────────────────────────────────────────────────────
// Instagram (apify/instagram-scraper)
// ────────────────────────────────────────────────────────────

interface IgReel {
  videoUrl?: string;
  url?: string;
  videoPlayCount?: number;
  likesCount?: number;
  commentsCount?: number;
  ownerUsername?: string;
  images?: string[];
  timestamp?: string;
}

async function scrapeInstagramReels(
  username: string,
  maxVideos: number,
  nDays: number
): Promise<ScrapedReel[]> {
  const items = await runActor<IgReel>(ACTORS.instagram, {
    addParentData: false,
    directUrls: [`https://www.instagram.com/${username}/`],
    enhanceUserSearchWithFacebookPage: false,
    isUserReelFeedURL: false,
    isUserTaggedFeedURL: false,
    onlyPostsNewerThan: daysAgoISODate(nDays),
    resultsLimit: maxVideos,
    resultsType: "stories",
  });

  return items
    .filter((r) => r.videoUrl && r.timestamp)
    .map((r) => ({
      videoUrl: r.videoUrl!,
      postUrl: r.url || "",
      views: r.videoPlayCount || 0,
      likes: r.likesCount || 0,
      comments: r.commentsCount || 0,
      username: r.ownerUsername || username,
      thumbnail: r.images?.[0] || "",
      timestamp: r.timestamp!,
    }));
}

async function scrapeInstagramStats(username: string): Promise<CreatorStats> {
  const profileData = await runActor<{ profilePicUrl?: string; followersCount?: number }>(
    ACTORS.instagram,
    {
      directUrls: [`https://www.instagram.com/${username}/`],
      resultsType: "details",
      resultsLimit: 1,
    }
  );
  const profile = profileData[0] || {};

  const posts = await runActor<IgReel>(ACTORS.instagram, {
    directUrls: [`https://www.instagram.com/${username}/`],
    resultsType: "stories",
    resultsLimit: 100,
    onlyPostsNewerThan: daysAgoISODate(30),
    addParentData: false,
  });

  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = posts.filter(
    (p) => p.videoUrl && p.timestamp && new Date(p.timestamp).getTime() >= cutoff
  );
  const reelsCount30d = recent.length;
  const avgViews30d =
    reelsCount30d > 0
      ? Math.round(recent.reduce((s, r) => s + (r.videoPlayCount || 0), 0) / reelsCount30d)
      : 0;

  return {
    profilePicUrl: profile.profilePicUrl || "",
    followers: profile.followersCount || 0,
    reelsCount30d,
    avgViews30d,
  };
}

// ────────────────────────────────────────────────────────────
// TikTok (clockworks/tiktok-scraper)
// ────────────────────────────────────────────────────────────

interface TtVideo {
  webVideoUrl?: string;
  playCount?: number;
  diggCount?: number;
  commentCount?: number;
  createTimeISO?: string;
  mediaUrls?: string[];
  authorMeta?: { name?: string; fans?: number; avatar?: string };
  videoMeta?: { coverUrl?: string; downloadAddr?: string };
}

async function scrapeTikTokReels(
  username: string,
  maxVideos: number,
  nDays: number
): Promise<ScrapedReel[]> {
  const items = await runActor<TtVideo>(ACTORS.tiktok, {
    profiles: [username],
    resultsPerPage: maxVideos,
    profileSorting: "latest",
    oldestPostDateUnified: `${nDays} days`,
    shouldDownloadVideos: true, // Apify hosts the mp4 → fetchable for Gemini
    shouldDownloadCovers: true,
  });

  return items
    .map((r) => ({
      videoUrl: r.mediaUrls?.[0] || r.videoMeta?.downloadAddr || "",
      postUrl: r.webVideoUrl || "",
      views: r.playCount || 0,
      likes: r.diggCount || 0,
      comments: r.commentCount || 0,
      username: r.authorMeta?.name || username,
      thumbnail: r.videoMeta?.coverUrl || "",
      timestamp: r.createTimeISO || "",
    }))
    .filter((r) => r.videoUrl && r.timestamp);
}

async function scrapeTikTokStats(username: string): Promise<CreatorStats> {
  const items = await runActor<TtVideo>(ACTORS.tiktok, {
    profiles: [username],
    resultsPerPage: 30,
    profileSorting: "latest",
  });

  const author = items[0]?.authorMeta || {};
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = items.filter(
    (i) => i.createTimeISO && new Date(i.createTimeISO).getTime() >= cutoff
  );
  const reelsCount30d = recent.length;
  const avgViews30d =
    reelsCount30d > 0
      ? Math.round(recent.reduce((s, r) => s + (r.playCount || 0), 0) / reelsCount30d)
      : 0;

  return {
    profilePicUrl: author.avatar || "",
    followers: author.fans || 0,
    reelsCount30d,
    avgViews30d,
  };
}

// ────────────────────────────────────────────────────────────
// Facebook (apify/facebook-reels-scraper)
// Input is a full page URL (stored in creator.username).
// ────────────────────────────────────────────────────────────

interface FbReel {
  topLevelReelUrl?: string;
  shareable_url?: string;
  text?: string;
  time?: string;
  playCountRounded?: number;
  play_count_reduced?: string;
  video?: { first_frame_thumbnail?: string };
  playback_video?: {
    permalink_url?: string;
    thumbnailImage?: { uri?: string };
    image?: { uri?: string };
    videoDeliveryLegacyFields?: {
      browser_native_hd_url?: string;
      browser_native_sd_url?: string;
    };
  };
  video_owner?: { name?: string; url?: string; displayPicture?: { uri?: string } };
}

function fbVideoUrl(r: FbReel): string {
  const f = r.playback_video?.videoDeliveryLegacyFields;
  return f?.browser_native_hd_url || f?.browser_native_sd_url || "";
}

async function scrapeFacebookReels(
  pageUrl: string,
  maxVideos: number,
  nDays: number
): Promise<ScrapedReel[]> {
  const items = await runActor<FbReel>(ACTORS.facebook, {
    startUrls: [{ url: pageUrl }],
    resultsLimit: maxVideos,
    onlyPostsNewerThan: `${nDays} days`,
  });

  return items
    .map((r) => ({
      videoUrl: fbVideoUrl(r),
      postUrl: r.topLevelReelUrl || r.shareable_url || r.playback_video?.permalink_url || "",
      // Facebook reels scraper does not expose likes/comments — views only.
      views: pickNumber(r.playCountRounded, r.play_count_reduced),
      likes: 0,
      comments: 0,
      username: r.video_owner?.name || pageUrl,
      thumbnail:
        r.video?.first_frame_thumbnail ||
        r.playback_video?.thumbnailImage?.uri ||
        r.playback_video?.image?.uri ||
        "",
      timestamp: r.time || "",
    }))
    .filter((r) => r.videoUrl && r.timestamp);
}

async function scrapeFacebookStats(pageUrl: string): Promise<CreatorStats> {
  const items = await runActor<FbReel>(ACTORS.facebook, {
    startUrls: [{ url: pageUrl }],
    resultsLimit: 30,
  });

  const owner = items[0]?.video_owner || {};
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const recent = items.filter((i) => i.time && new Date(i.time).getTime() >= cutoff);
  const reelsCount30d = recent.length;
  const avgViews30d =
    reelsCount30d > 0
      ? Math.round(
          recent.reduce((s, r) => s + pickNumber(r.playCountRounded, r.play_count_reduced), 0) /
            reelsCount30d
        )
      : 0;

  return {
    // Facebook reels scraper does not expose page follower counts.
    profilePicUrl: owner.displayPicture?.uri || "",
    followers: 0,
    reelsCount30d,
    avgViews30d,
  };
}

// ────────────────────────────────────────────────────────────
// Public dispatch API
// ────────────────────────────────────────────────────────────

export async function scrapeReels(
  creator: CreatorRef,
  maxVideos: number,
  nDays: number
): Promise<ScrapedReel[]> {
  switch (creator.platform) {
    case "tiktok":
      return scrapeTikTokReels(creator.username, maxVideos, nDays);
    case "facebook":
      return scrapeFacebookReels(creator.username, maxVideos, nDays);
    case "instagram":
    default:
      return scrapeInstagramReels(creator.username, maxVideos, nDays);
  }
}

export async function scrapeCreatorStats(creator: CreatorRef): Promise<CreatorStats> {
  switch (creator.platform) {
    case "tiktok":
      return scrapeTikTokStats(creator.username);
    case "facebook":
      return scrapeFacebookStats(creator.username);
    case "instagram":
    default:
      return scrapeInstagramStats(creator.username);
  }
}
