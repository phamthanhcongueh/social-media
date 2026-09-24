"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  RefreshCw,
  Loader2,
  TrendingUp,
  TrendingDown,
  ExternalLink,
  Star,
} from "lucide-react";
import type { Creator, KocSnapshot, Platform } from "@/lib/types";

function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toString();
}

const PLATFORMS: { value: Platform; label: string; badge: string }[] = [
  { value: "instagram", label: "Instagram", badge: "bg-pink-500/15 text-pink-300 border-pink-500/20" },
  { value: "tiktok", label: "TikTok", badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/20" },
  { value: "facebook", label: "Facebook", badge: "bg-blue-500/15 text-blue-300 border-blue-500/20" },
];

function platformMeta(p: Platform) {
  return PLATFORMS.find((x) => x.value === p) ?? PLATFORMS[0];
}

function displayHandle(c: Creator): string {
  if (c.platform === "facebook") {
    try {
      const seg = new URL(c.username).pathname.split("/").filter(Boolean)[0];
      return seg || c.username;
    } catch {
      return c.username;
    }
  }
  return `@${c.username}`;
}

function profileUrl(c: Creator): string {
  if (c.platform === "tiktok") return `https://www.tiktok.com/@${c.username}`;
  if (c.platform === "facebook")
    return c.username.startsWith("http") ? c.username : `https://www.facebook.com/${c.username}`;
  return `https://www.instagram.com/${c.username}/`;
}

// Tiny dependency-free sparkline over a numeric series.
function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  if (values.length < 2) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const w = 96;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 2) + 1;
    const y = h - 1 - ((v - min) / span) * (h - 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const rising = values[values.length - 1] >= values[0];
  return (
    <svg width={w} height={h} className={className} aria-hidden="true">
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={rising ? "#22c55e" : "#ef4444"}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DeltaBadge({ delta }: { delta: number }) {
  if (!delta) return <span className="text-xs text-muted-foreground">·</span>;
  const up = delta > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs ${up ? "text-green-500" : "text-red-500"}`}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {up ? "+" : ""}
      {formatNumber(delta)}
    </span>
  );
}

type KocRow = {
  creator: Creator;
  snapshots: KocSnapshot[];
  followerDelta: number;
  viewsDelta: number;
  viewsPerFollower: number;
};

export default function KocPage() {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [snapshots, setSnapshots] = useState<KocSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState<Record<string, boolean>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ username: "", platform: "instagram" as Platform, category: "koc" });
  const [adding, setAdding] = useState(false);
  const [promoteId, setPromoteId] = useState<string>("");

  async function load() {
    setLoading(true);
    try {
      const [c, s] = await Promise.all([
        fetch("/api/creators").then((r) => r.json()),
        fetch("/api/koc/snapshots").then((r) => r.json()),
      ]);
      setCreators(Array.isArray(c) ? c : []);
      setSnapshots(Array.isArray(s) ? s : []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const rows: KocRow[] = useMemo(() => {
    const byCreator = new Map<string, KocSnapshot[]>();
    for (const s of snapshots) {
      const arr = byCreator.get(s.creatorId) ?? [];
      arr.push(s);
      byCreator.set(s.creatorId, arr);
    }
    return creators
      .filter((c) => c.type === "koc")
      .map((creator) => {
        const snaps = (byCreator.get(creator.id) ?? []).slice().sort((a, b) => a.date.localeCompare(b.date));
        const first = snaps[0];
        const last = snaps[snaps.length - 1];
        return {
          creator,
          snapshots: snaps,
          followerDelta: first && last ? last.followers - first.followers : 0,
          viewsDelta: first && last ? last.avgViews30d - first.avgViews30d : 0,
          viewsPerFollower: creator.followers > 0 ? creator.avgViews30d / creator.followers : 0,
        };
      })
      .sort((a, b) => b.creator.avgViews30d - a.creator.avgViews30d);
  }, [creators, snapshots]);

  const competitors = creators.filter((c) => c.type !== "koc");

  async function addKoc() {
    if (!form.username.trim()) return;
    setAdding(true);
    try {
      await fetch("/api/creators", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, type: "koc" }),
      });
      setDialogOpen(false);
      setForm({ username: "", platform: "instagram", category: "koc" });
      await load();
    } finally {
      setAdding(false);
    }
  }

  async function promote() {
    if (!promoteId) return;
    await fetch(`/api/creators/${promoteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "koc" }),
    });
    setPromoteId("");
    await load();
  }

  async function refresh(creatorId: string) {
    setRefreshing((r) => ({ ...r, [creatorId]: true }));
    try {
      await fetch("/api/koc/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creatorId }),
      });
      await load();
    } finally {
      setRefreshing((r) => ({ ...r, [creatorId]: false }));
    }
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Star className="h-6 w-6 text-yellow-400" /> KOC Tracking
          </h1>
          <p className="text-sm text-muted-foreground">
            Track your KOCs&apos; reach &amp; engagement over time. Refresh pulls fresh stats and records a growth snapshot.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {competitors.length > 0 ? (
            <div className="flex items-center gap-2">
              <Select value={promoteId} onValueChange={setPromoteId}>
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Mark existing creator as KOC…" />
                </SelectTrigger>
                <SelectContent>
                  {competitors.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {displayHandle(c)} · {platformMeta(c.platform).label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant="secondary" onClick={promote} disabled={!promoteId}>
                Mark as KOC
              </Button>
            </div>
          ) : null}
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-1 h-4 w-4" /> Add KOC
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add a KOC</DialogTitle>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Platform</Label>
                  <Select
                    value={form.platform}
                    onValueChange={(v) => setForm((f) => ({ ...f, platform: v as Platform }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLATFORMS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>
                    {form.platform === "facebook" ? "Facebook Page URL" : "Username (no @)"}
                  </Label>
                  <Input
                    value={form.username}
                    onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                    placeholder={form.platform === "facebook" ? "https://www.facebook.com/Page/" : "e.g. brand.koc"}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Category / tag</Label>
                  <Input
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    placeholder="e.g. koc, skincare-q3"
                  />
                </div>
                <Button onClick={addKoc} disabled={adding || !form.username.trim()} className="w-full">
                  {adding ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
                  Add &amp; scrape stats
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No KOCs yet. Add one above, or mark an existing creator as a KOC.
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">KOC</th>
                <th className="p-3">Platform</th>
                <th className="p-3 text-right">Followers</th>
                <th className="p-3 text-right">Avg views (30d)</th>
                <th className="p-3 text-right">Reels (30d)</th>
                <th className="p-3 text-right">Views / follower</th>
                <th className="p-3">Follower trend</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const c = row.creator;
                const pm = platformMeta(c.platform);
                return (
                  <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="p-3 text-muted-foreground">{i + 1}</td>
                    <td className="p-3">
                      <a
                        href={profileUrl(c)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium hover:underline"
                      >
                        {displayHandle(c)}
                        <ExternalLink className="h-3 w-3 opacity-50" />
                      </a>
                      {c.lastScrapedAt ? (
                        <div className="text-xs text-muted-foreground">
                          {new Date(c.lastScrapedAt).toLocaleDateString()}
                        </div>
                      ) : null}
                    </td>
                    <td className="p-3">
                      <Badge variant="outline" className={pm.badge}>
                        {pm.label}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      <div>{formatNumber(c.followers)}</div>
                      <DeltaBadge delta={row.followerDelta} />
                    </td>
                    <td className="p-3 text-right">
                      <div>{formatNumber(c.avgViews30d)}</div>
                      <DeltaBadge delta={row.viewsDelta} />
                    </td>
                    <td className="p-3 text-right">{c.reelsCount30d}</td>
                    <td className="p-3 text-right">
                      {row.viewsPerFollower ? `${row.viewsPerFollower.toFixed(2)}x` : "—"}
                    </td>
                    <td className="p-3">
                      <Sparkline values={row.snapshots.map((s) => s.followers)} />
                    </td>
                    <td className="p-3 text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => refresh(c.id)}
                        disabled={refreshing[c.id]}
                        title="Re-scrape stats + record a snapshot"
                      >
                        {refreshing[c.id] ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Facebook exposes views only (no follower count). &quot;Views / follower&quot; is a reach-efficiency
        proxy; per-post engagement &amp; campaign attribution land in the next phase.{" "}
        <Link href="/creators" className="underline">
          Manage all creators
        </Link>
      </p>
    </div>
  );
}
