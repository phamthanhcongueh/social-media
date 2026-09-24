export interface Config {
  id: string;
  configName: string;
  creatorsCategory: string;
  analysisInstruction: string;
  newConceptsInstruction: string;
}

export type Platform = "instagram" | "tiktok" | "facebook";

// "competitor" = tracked to copy their viral content (the original use).
// "koc" = your own Key Opinion Consumer / partnered creator, tracked to measure
// their reach and engagement over time.
export type CreatorType = "competitor" | "koc";

export interface Creator {
  id: string;
  username: string;
  platform: Platform;
  category: string;
  profilePicUrl: string;
  followers: number;
  reelsCount30d: number;
  avgViews30d: number;
  lastScrapedAt: string;
  type: CreatorType;
}

// One point-in-time capture of a creator's headline stats, appended on every
// stats scrape so the KOC page can chart growth (CSV overwrites the live row,
// but snapshots are append-only history).
export interface KocSnapshot {
  id: string;
  creatorId: string;
  username: string;
  platform: Platform;
  date: string; // ISO timestamp
  followers: number;
  reelsCount30d: number;
  avgViews30d: number;
}

export interface Video {
  id: string;
  link: string;
  thumbnail: string;
  creator: string;
  views: number;
  likes: number;
  comments: number;
  analysis: string;
  newConcepts: string;
  datePosted: string;
  dateAdded: string;
  configName: string;
  starred: boolean;
}

export interface PipelineParams {
  configName: string;
  maxVideos: number;
  topK: number;
  nDays: number;
}

export interface ActiveTask {
  id: string;
  creator: string;
  step: string;
  views?: number;
}

export interface PipelineProgress {
  status: "idle" | "running" | "completed" | "error";
  phase: "scraping" | "analyzing" | "done";
  activeTasks: ActiveTask[];
  creatorsCompleted: number;
  creatorsTotal: number;
  creatorsScraped: number;
  videosAnalyzed: number;
  videosTotal: number;
  errors: string[];
  log: string[];
}
