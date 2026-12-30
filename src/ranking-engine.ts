export type PerformanceMetrics = Record<'oneW' | 'oneM' | 'threeM' | 'sixM' | 'oneY', number | null>;
import type { DailyBar, StageResult } from "./stage-engine.ts";

export type RankingInputRow = {
  symbol: string;
  name: string;
  category: string;
  exchange: string;
  quote: { close: number | null; changePct: number | null; volume: number | null; averageVolume30d: number | null; marketCap: number | null };
  performance: PerformanceMetrics;
  result: StageResult;
  source: string;
  freshness: string;
};

export type RankingLane = "established" | "emerging" | "watch";
export type LiveLocationState = "intraday_reclaim" | "above_50d" | "below_50d" | "unavailable";
export type PeerTrend = "leading" | "improving" | "neutral" | "weakening" | "unavailable";

export type RankedETF = {
  symbol: string;
  name: string;
  category: string;
  exchange: string;
  price: number | null;
  dailyChange: number | null;
  performance: PerformanceMetrics;
  stage: StageResult["dailyState"];
  stageLabel: string;
  liveState: LiveLocationState;
  liveStateLabel: string;
  liveAbove50: boolean | null;
  liveVs50Pct: number | null;
  setupLabel: string;
  freshness: string;
  structureScore: number;
  performanceScore: number;
  improvementScore: number;
  accelerationScore: number;
  locationScore: number;
  establishedScore: number;
  emergingScore: number;
  score: number;
  lane: RankingLane;
  laneRank: number;
  accelerationPct: number | null;
  performanceConfirmed: boolean;
  locationLabel: string;
  flags: string[];
  reason: string;
  chart: StageResult["daily"];
  weekly: StageResult["weekly"];
  supportContext: StageResult["daily"]["supportContext"];
  higherLowPrice: number | null;
  extension10Atr: number | null;
  resistanceDistanceAtr: number | null;
  upDayStreak: number;
  peerRank1W: number | null;
  peerRank4W: number | null;
  peerRank13W: number | null;
  peerRankDelta: number | null;
  peerTrend: PeerTrend;
};

export type RankingPayload = {
  observedAt: string;
  asOf: string | null;
  source: string;
  universe: string;
  policyVersion: string;
  errors: string[];
  rows: RankedETF[];
  counts: { established: number; emerging: number; watch: number };
};


export const RANKING_POLICY_VERSION = "relative-leadership-v1";

const finite = (value: number | null | undefined): value is number => typeof value === "number" && Number.isFinite(value);
const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));

// Sort each column once. Percentiles use the midpoint of ties, while a
// competition rank is one plus the number of observations strictly above.
export function distribution(values: Array<number | null>) {
  const sorted = values.filter(finite).sort((a, b) => a - b);
  const points = new Map<number, { percentile: number; rank: number }>();
  for (let i = 0; i < sorted.length;) {
    let end = i + 1;
    while (end < sorted.length && sorted[end] === sorted[i]) end++;
    const midpoint = (i + end - 1) / 2;
    points.set(sorted[i], {
      percentile: sorted.length === 1 ? 50 : midpoint / (sorted.length - 1) * 100,
      rank: sorted.length - end + 1,
    });
    i = end;
  }
  return values.map(value => finite(value) ? points.get(value)! : null);
}

function weightedPercentile(columns: ReturnType<typeof distribution>[], weights: number[], index: number) {
  let score = 0;
  let weight = 0;
  for (let field = 0; field < columns.length; field++) {
    const point = columns[field][index];
    if (!point) continue;
    score += point.percentile * weights[field];
    weight += weights[field];
  }
  return weight ? score / weight : 0;
}

function relativeScore(result: StageResult) {
  const value = (trend: string) => ({ constructive: 100, improving: 78, neutral: 50, weakening: 32, countertrend: 15, unavailable: 0 }[trend] ?? 0);
  return (value(result.weekly.ratioBroadTrend) + value(result.weekly.ratioGrowthTrend)) / 2;
}

function structureScore(result: StageResult) {
  const stageBase = ({ uptrend: 82, early_uptrend: 72, emerging_rotation: 62, basing: 46, early_downtrend: 28, downtrend: 12 }[result.dailyState] ?? 0);
  const stack = result.daily.emaAligned ? 12 : result.daily.emaUpsloping ? 7 : 0;
  const reclaim = result.daily.crossing50 ? 7 : 0;
  const base = result.daily.baseDetected || result.daily.rangeCompression ? 4 : 0;
  return clamp(stageBase + stack + reclaim + base + relativeScore(result) * 0.05);
}

function improvementScore(result: StageResult) {
  let score = ({ emerging_rotation: 82, early_uptrend: 74, basing: 52, uptrend: 55, early_downtrend: 25, downtrend: 10 }[result.dailyState] ?? 0);
  if (result.daily.crossing50) score += 10;
  if (result.daily.higherLow) score += 6;
  if (result.daily.rangeCompression || result.daily.baseDetected) score += 5;
  if (result.weekly.ratioBroadTrend === "improving" || result.weekly.ratioBroadTrend === "constructive") score += 4;
  if (result.weekly.ratioGrowthTrend === "improving" || result.weekly.ratioGrowthTrend === "constructive") score += 4;
  return clamp(score);
}

function locationScore(result: StageResult) {
  const extension = result.daily.extensionPct;
  if (!finite(extension)) return 35;
  if (extension < -10) return 30;
  if (extension < -3) return 58;
  if (extension <= 10) return 92;
  if (extension <= 18) return 76;
  if (extension <= 28) return 55;
  return 28;
}

function locationLabel(result: StageResult) {
  const extension = result.daily.extensionPct;
  if (!finite(extension)) return "Location unavailable";
  if (extension < -3) return "Below 21EMA / repair";
  if (extension <= 10) return "Near 21EMA";
  if (extension <= 18) return "Constructive extension";
  if (extension <= 28) return "Extended";
  return "Chase risk";
}

function peerTrend(rank1W: number | null, rank4W: number | null, rank13W: number | null, total: number) : PeerTrend {
  if (!rank1W || !rank4W || !rank13W || total < 2) return "unavailable";
  const improving = rank1W + 2 <= rank4W;
  const weakening = rank1W >= rank4W + 2;
  const topQuartile = rank1W <= Math.max(2, Math.ceil(total * 0.25));
  const established = rank13W <= Math.max(2, Math.ceil(total * 0.4)) && rank4W <= Math.max(2, Math.ceil(total * 0.4));
  if (established && topQuartile) return "leading";
  if (improving) return "improving";
  if (weakening) return "weakening";
  return "neutral";
}

function acceleration(performance: PerformanceMetrics) {
  if (!finite(performance.oneM) || !finite(performance.threeM)) return null;
  // The 21-session window overlaps the trailing 63-session window.
  return performance.oneM - performance.threeM / 3;
}

function performanceConfirmed(performance: PerformanceMetrics, score: number, accelerationPct: number | null) {
  return score >= 35 && (performance.oneW !== null && performance.oneW > -1 || performance.oneM !== null && performance.oneM > -2 || finite(accelerationPct) && accelerationPct > -1);
}

function isDeteriorating(result: StageResult) {
  // A theme can trend upward while lagging both benchmarks.
  return ["downtrend", "early_downtrend"].includes(result.dailyState);
}

function liveLocation(result: StageResult, quoteClose: number | null): { state: LiveLocationState; label: string; above50: boolean | null; vs50Pct: number | null } {
  const ema50 = result.daily.ema50;
  if (!finite(quoteClose) || !finite(ema50) || ema50 === 0) {
    return { state: "unavailable", label: "Live 50D unavailable", above50: null, vs50Pct: null };
  }
  const vs50Pct = ((quoteClose - ema50) / ema50) * 100;
  const above50 = quoteClose >= ema50;
  const completedDowntrend = ["early_downtrend", "downtrend"].includes(result.dailyState);
  if (above50 && completedDowntrend) return { state: "intraday_reclaim", label: "Intraday reclaim", above50, vs50Pct };
  if (above50) return { state: "above_50d", label: "Above 50D", above50, vs50Pct };
  return { state: "below_50d", label: "Below 50D", above50, vs50Pct };
}

function flags(result: StageResult, performance: PerformanceMetrics, accelerationPct: number | null) {
  const values: string[] = [];
  if (result.daily.crossing50) values.push("50D reclaim / cross");
  if (result.daily.higherLow) values.push("higher low");
  if (result.daily.rangeCompression || result.daily.baseDetected) values.push("compression / base");
  if (result.weekly.ratioBroadTrend === "improving" || result.weekly.ratioGrowthTrend === "improving") values.push("relative strength improving");
  if (finite(accelerationPct) && accelerationPct > 2) values.push("1M pace accelerating");
  if (finite(performance.oneM) && performance.oneM < 0) values.push("1M return negative");
  if (finite(result.daily.extensionPct) && result.daily.extensionPct > 18) values.push("extended location");
  if (result.daily.supportContext === "10EMA" || result.daily.supportContext === "21EMA") values.push(`${result.daily.supportContext} higher low`);
  if (finite(result.daily.resistanceDistanceAtr) && result.daily.resistanceDistanceAtr >= -0.25 && result.daily.resistanceDistanceAtr <= 0.75) values.push("near prior resistance");
  if (result.daily.upDayStreak >= 3) values.push(`${result.daily.upDayStreak}-day up run`);
  if (["countertrend", "weakening"].includes(result.weekly.ratioBroadTrend) && ["countertrend", "weakening"].includes(result.weekly.ratioGrowthTrend)) values.push("relative strength lagging");
  return values;
}

export function rankEtfs(rows: RankingInputRow[], observedAt = new Date().toISOString(), errors: string[] = []): RankingPayload {
  const accelerations = rows.map(row => acceleration(row.performance));
  const horizons = ["oneW", "oneM", "threeM", "sixM", "oneY"] as const;
  const columns = horizons.map(key => distribution(rows.map(row => row.performance[key])));
  const accelerationScores = distribution(accelerations).map(point => point?.percentile ?? 0);
  const weights = [0.10, 0.25, 0.25, 0.25, 0.15];
  const performanceScores = rows.map((_, index) => weightedPercentile(columns, weights, index));
  const intermediate = rows.map((row, index) => {
    const structure = structureScore(row.result);
    const improvement = improvementScore(row.result);
    const location = locationScore(row.result);
    const relative = relativeScore(row.result);
    const accelerationPct = accelerations[index];
    const perf = performanceScores[index];
    const established = clamp(structure * 0.45 + perf * 0.4 + relative * 0.15);
    const emerging = clamp(improvement * 0.35 + accelerationScores[index] * 0.3 + location * 0.2 + perf * 0.15);
    const confirmed = performanceConfirmed(row.performance, perf, accelerationPct);
    const peerRank1W = columns[0][index]?.rank ?? null;
    const peerRank4W = columns[1][index]?.rank ?? null;
    const peerRank13W = columns[2][index]?.rank ?? null;
    const peerRankDelta = peerRank1W !== null && peerRank4W !== null ? peerRank4W - peerRank1W : null;
    const peerState = peerTrend(peerRank1W, peerRank4W, peerRank13W, rows.length);
    const deteriorating = isDeteriorating(row.result);
    const establishedState = ["uptrend", "early_uptrend"].includes(row.result.dailyState);
    const lane: RankingLane = !deteriorating && establishedState && structure >= 55 && perf >= 55 ? "established" : !deteriorating && improvement >= 55 && confirmed && emerging >= 48 ? "emerging" : "watch";
    const score = lane === "established" ? established : lane === "emerging" ? emerging : Math.max(established, emerging);
    const locationText = locationLabel(row.result);
    const live = liveLocation(row.result, row.quote.close);
    const relativeCaution = ["countertrend", "weakening"].includes(row.result.weekly.ratioBroadTrend) && ["countertrend", "weakening"].includes(row.result.weekly.ratioGrowthTrend);
    const laneReason = lane === "established"
      ? relativeCaution
        ? "Established leader. Absolute trend and gains qualify, but relative strength versus the two benchmarks is lagging."
        : "Established leader. Multi-period performance is supported by constructive structure."
      : lane === "emerging"
        ? "Emerging rotation. The structure is improving and has at least modest return confirmation."
        : deteriorating
          ? "Watch. The absolute trend is deteriorating, so relative gains are not enough for a leader label."
          : !confirmed
            ? "Watch. Structure is interesting, but return confirmation is not sufficient yet."
            : "Watch. Structure or multi-period performance is not strong enough for a leader label.";
    return {
      symbol: row.symbol,
      name: row.name,
      category: row.category,
      exchange: row.exchange,
      price: row.quote.close,
      dailyChange: row.quote.changePct,
      performance: row.performance,
      stage: row.result.dailyState,
      stageLabel: row.result.dailyStateLabel,
      liveState: live.state,
      liveStateLabel: live.label,
      liveAbove50: live.above50,
      liveVs50Pct: live.vs50Pct,
      setupLabel: row.result.setupLabel,
      freshness: row.freshness,
      structureScore: Math.round(structure),
      performanceScore: Math.round(perf),
      improvementScore: Math.round(improvement),
      accelerationScore: Math.round(accelerationScores[index]),
      locationScore: Math.round(location),
      establishedScore: Math.round(established),
      emergingScore: Math.round(emerging),
      score: Math.round(score),
      lane,
      laneRank: 0,
      accelerationPct,
      performanceConfirmed: confirmed,
      locationLabel: locationText,
      flags: flags(row.result, row.performance, accelerationPct),
      reason: laneReason,
      chart: row.result.daily,
      weekly: row.result.weekly,
      supportContext: row.result.daily.supportContext,
      higherLowPrice: row.result.daily.higherLowPrice ?? null,
      extension10Atr: row.result.daily.extension10Atr ?? row.result.daily.extensionAtr ?? null,
      resistanceDistanceAtr: row.result.daily.resistanceDistanceAtr ?? null,
      upDayStreak: row.result.daily.upDayStreak ?? 0,
      peerRank1W,
      peerRank4W,
      peerRank13W,
      peerRankDelta,
      peerTrend: peerState,
    } satisfies RankedETF;
  });
  const ranked = [...intermediate].sort((a, b) => b.score - a.score || b.performanceScore - a.performanceScore || a.symbol.localeCompare(b.symbol));
  const counters: Record<RankingLane, number> = { established: 0, emerging: 0, watch: 0 };
  for (const row of ranked) { counters[row.lane] += 1; row.laneRank = counters[row.lane]; }
  const asOf = rows.map((row) => row.result.asOf).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  return {
    observedAt,
    asOf,
    source: "Synthetic OHLCV",
    universe: "Synthetic themes",
    policyVersion: RANKING_POLICY_VERSION,
    errors,
    rows: ranked,
    counts: { established: counters.established, emerging: counters.emerging, watch: counters.watch },
  };
}

export type { DailyBar };
