export type DailyBar = {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type WeeklyBar = DailyBar & { volume: number };

export type StageName = "stage1" | "stage2" | "stage3" | "stage4";
export type SetupState =
  | "emerging_pop"
  | "pullback_pending"
  | "higher_low_armed"
  | "confirmed_stage_2"
  | "extended_do_not_chase"
  | "countertrend_rally"
  | "topping"
  | "declining"
  | "failed_setup";

export type RatioTrend = "constructive" | "improving" | "weakening" | "countertrend" | "neutral" | "unavailable";

export type StageResult = {
  stage: StageName;
  stageSubstage: "4A" | "4B" | null;
  stageLabel: string;
  dailyState: "basing" | "emerging_rotation" | "early_uptrend" | "uptrend" | "early_downtrend" | "downtrend";
  dailyStateLabel: string;
  trendPhase: "basing" | "early_uptrend" | "uptrend" | "early_downtrend" | "downtrend";
  stageReason: string;
  setupState: SetupState;
  setupLabel: string;
  blocker: string;
  nextEvent: string;
  earlyWatch: {
    kind: "compression" | "emerging_rotation" | null;
    label: string | null;
    trigger: number | null;
    stop: number | null;
    reason: string | null;
  };
  asOf: string | null;
  weekly: {
    close: number | null;
    sma30: number | null;
    sma30SlopePct: number | null;
    ema10: number | null;
    ratioBroad: number | null;
    ratioGrowth: number | null;
    ratioBroadTrend: RatioTrend;
    ratioGrowthTrend: RatioTrend;
    ratioBroadSeries: Array<{ date: string; value: number }>;
    ratioGrowthSeries: Array<{ date: string; value: number }>;
  };
  daily: {
    ema10: number | null;
    ema21: number | null;
    ema50: number | null;
    ema10SlopePct: number | null;
    ema21SlopePct: number | null;
    ema50SlopePct: number | null;
    emaUpsloping: boolean;
    crossing50: boolean;
    sma200: number | null;
    atr14: number | null;
    extensionPct: number | null;
    extensionAtr: number | null;
    extension10Pct: number | null;
    extension10Atr: number | null;
    emaAligned: boolean;
    rangeCompression: boolean;
    baseDetected: boolean;
    breakout: boolean;
    higherLow: boolean;
    higherLowPrice: number | null;
    higherLowDistanceTo10Atr: number | null;
    higherLowDistanceTo21Atr: number | null;
    supportContext: "10EMA" | "21EMA" | "50D" | "other" | "unavailable";
    resistancePrice: number | null;
    resistanceDistanceAtr: number | null;
    upDayStreak: number;
    trigger: number | null;
    structuralStop: number | null;
    dailySeries: Array<{ date: string; close: number; ema10: number | null; ema21: number | null; ema50: number | null }>;
  };
};

const finite = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

export function sma(values: number[], period: number): Array<number | null> {
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    const slice = values.slice(index + 1 - period, index + 1);
    return slice.reduce((sum, value) => sum + value, 0) / period;
  });
}

export function ema(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = Array(values.length).fill(null);
  if (values.length < period) return result;
  const multiplier = 2 / (period + 1);
  let previous = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  result[period - 1] = previous;
  for (let index = period; index < values.length; index += 1) {
    previous = (values[index] - previous) * multiplier + previous;
    result[index] = previous;
  }
  return result;
}

export function atr(bars: DailyBar[], period = 14): Array<number | null> {
  const trueRanges = bars.map((bar, index) => {
    const previous = bars[index - 1]?.close ?? bar.close;
    return Math.max(bar.high - bar.low, Math.abs(bar.high - previous), Math.abs(bar.low - previous));
  });
  return sma(trueRanges, period);
}

function weekKey(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  const day = value.getUTCDay();
  value.setUTCDate(value.getUTCDate() - (day === 0 ? 6 : day - 1));
  return value.toISOString().slice(0, 10);
}

export function aggregateWeekly(bars: DailyBar[]): WeeklyBar[] {
  const groups = new Map<string, DailyBar[]>();
  for (const bar of bars) {
    const group = groups.get(weekKey(bar.date)) ?? [];
    group.push(bar);
    groups.set(weekKey(bar.date), group);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, group]) => ({
    date,
    open: group[0].open,
    high: Math.max(...group.map((bar) => bar.high)),
    low: Math.min(...group.map((bar) => bar.low)),
    close: group.at(-1)!.close,
    volume: group.reduce((sum, bar) => sum + bar.volume, 0),
  }));
}

function alignRatio(asset: WeeklyBar[], benchmark: WeeklyBar[]) {
  const benchmarkByDate = new Map(benchmark.map((bar) => [bar.date, bar.close]));
  return asset
    .filter((bar) => finite(benchmarkByDate.get(bar.date)))
    .map((bar) => ({ date: bar.date, value: bar.close / benchmarkByDate.get(bar.date)! }));
}

function ratioTrend(series: Array<{ date: string; value: number }>): RatioTrend {
  if (series.length < 32) return "unavailable";
  const values = series.map((item) => item.value);
  const average10 = sma(values, 10).at(-1);
  const average30 = sma(values, 30).at(-1);
  const priorAverage30 = sma(values, 30).at(-5);
  const latest = values.at(-1)!;
  if (!finite(average10) || !finite(average30) || !finite(priorAverage30)) return "unavailable";
  const average = values.reduce((sum, value) => sum + Math.abs(value), 0) / values.length;
  const range = Math.max(...values) - Math.min(...values);
  if (average > 0 && range / average < 0.0005) return "neutral";
  const rising = average30 > priorAverage30;
  if (latest > average10 && average10 > average30 && rising) return "constructive";
  if (latest > average30 && rising) return "improving";
  if (latest < average30 && !rising) return "countertrend";
  return "weakening";
}

function pct(value: number | null) {
  return finite(value) ? `${value.toFixed(1)}%` : "unavailable";
}

function setupLabel(state: SetupState) {
  return {
    emerging_pop: "Emerging pop · wait for reset",
    pullback_pending: "Pullback pending",
    higher_low_armed: "Higher low armed",
    confirmed_stage_2: "Stage 2 confirmed",
    extended_do_not_chase: "Extended · do not chase",
    countertrend_rally: "Countertrend rally",
    topping: "Topping risk",
    declining: "Declining",
    failed_setup: "Failed setup",
  }[state];
}

function slope(values: Array<number | null>, lookback: number) {
  const latest = values.at(-1);
  const prior = values.at(-(lookback + 1));
  return finite(latest) && finite(prior) && prior !== 0 ? ((latest - prior) / prior) * 100 : null;
}

function crossedAbove(fast: Array<number | null>, slow: Array<number | null>, lookback: number) {
  const start = Math.max(1, fast.length - lookback);
  for (let index = start; index < fast.length; index += 1) {
    const priorFast = fast[index - 1]; const priorSlow = slow[index - 1];
    const currentFast = fast[index]; const currentSlow = slow[index];
    if (finite(priorFast) && finite(priorSlow) && finite(currentFast) && finite(currentSlow) && priorFast <= priorSlow && currentFast > currentSlow) return true;
  }
  return false;
}

function crossedBelow(fast: Array<number | null>, slow: Array<number | null>, lookback: number) {
  const start = Math.max(1, fast.length - lookback);
  for (let index = start; index < fast.length; index += 1) {
    const priorFast = fast[index - 1]; const priorSlow = slow[index - 1];
    const currentFast = fast[index]; const currentSlow = slow[index];
    if (finite(priorFast) && finite(priorSlow) && finite(currentFast) && finite(currentSlow) && priorFast >= priorSlow && currentFast < currentSlow) return true;
  }
  return false;
}

export function calculateStage(
  bars: DailyBar[],
  broadBars: DailyBar[],
  growthBars: DailyBar[],
): StageResult {
  const weekly = aggregateWeekly(bars);
  const broadWeekly = aggregateWeekly(broadBars);
  const growthWeekly = aggregateWeekly(growthBars);
  const closes = weekly.map((bar) => bar.close);
  const weeklySma30 = sma(closes, 30);
  const weeklyEma10Series = ema(closes, 10);
  const latestClose = closes.at(-1) ?? null;
  const sma30 = weeklySma30.at(-1) ?? null;
  const sma30SlopePct = slope(weeklySma30, 4);
  const weeklyEma10 = weeklyEma10Series.at(-1) ?? null;
  const ratioBroadSeries = alignRatio(weekly, broadWeekly);
  const ratioGrowthSeries = alignRatio(weekly, growthWeekly);
  const ratioBroad = ratioBroadSeries.at(-1)?.value ?? null;
  const ratioGrowth = ratioGrowthSeries.at(-1)?.value ?? null;
  const ratioBroadTrend = ratioTrend(ratioBroadSeries);
  const ratioGrowthTrend = ratioTrend(ratioGrowthSeries);
  const dailyCloses = bars.map((bar) => bar.close);
  const dailyEma10Series = ema(dailyCloses, 10);
  const dailyEma21Series = ema(dailyCloses, 21);
  const dailyEma10 = dailyEma10Series.at(-1) ?? null;
  const dailyEma21 = dailyEma21Series.at(-1) ?? null;
  const dailyEma50Series = ema(dailyCloses, 50);
  const dailyEma50 = dailyEma50Series.at(-1) ?? null;
  const dailySma200Series = sma(dailyCloses, 200);
  const dailySma200 = dailySma200Series.at(-1) ?? null;
  const dailyAtr14 = atr(bars, 14).at(-1) ?? null;
  const latestBar = bars.at(-1);
  const previousBars = bars.slice(0, -1);
  const recentHigh = previousBars.slice(-20).length ? Math.max(...previousBars.slice(-20).map((bar) => bar.high)) : null;
  const breakout = finite(latestBar?.close) && finite(recentHigh) && latestBar.close > recentHigh;
  const averageVolume = bars.slice(-21, -1).reduce((sum, bar) => sum + bar.volume, 0) / Math.max(bars.slice(-21, -1).length, 1);
  const volumeBreakout = finite(latestBar?.volume) && latestBar.volume >= averageVolume * 1.15;
  const ranges = bars.slice(-22).map((bar) => bar.high - bar.low);
  const recentRange = ranges.slice(-10).reduce((sum, value) => sum + value, 0) / 10;
  const priorRange = ranges.slice(0, 10).reduce((sum, value) => sum + value, 0) / 10;
  const rangeCompression = priorRange > 0 && recentRange < priorRange * 0.85;
  const baseWindow = weekly.slice(-8);
  const baseRangePct = baseWindow.length >= 8 && baseWindow[0].close > 0 ? ((Math.max(...baseWindow.map((bar) => bar.high)) - Math.min(...baseWindow.map((bar) => bar.low))) / baseWindow[0].close) * 100 : null;
  const baseDetected = finite(baseRangePct) && baseRangePct < 22 && Math.abs(sma30SlopePct ?? 99) < 1.5;
  const ema10SlopePct = slope(dailyEma10Series, 5);
  const ema21SlopePct = slope(dailyEma21Series, 5);
  const ema50SlopePct = slope(dailyEma50Series, 10);
  const emaUpsloping = finite(ema10SlopePct) && finite(ema21SlopePct) && ema10SlopePct > 0 && ema21SlopePct > 0;
  const emaAligned = finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && dailyEma10 > dailyEma21 && dailyEma21 > dailyEma50 && (ema50SlopePct ?? 0) > 0;
  const recentUpCross = crossedAbove(dailyEma10Series, dailyEma50Series, 30) || crossedAbove(dailyEma21Series, dailyEma50Series, 30);
  const recentDownCross = crossedBelow(dailyEma10Series, dailyEma50Series, 30) || crossedBelow(dailyEma21Series, dailyEma50Series, 30);
  const priceCrossed50 = crossedAbove(dailyCloses, dailyEma50Series, 30);
  const crossing50 = recentUpCross || priceCrossed50;
  const recentFastUpCross = crossedAbove(dailyEma10Series, dailyEma21Series, 30);
  const recentFastDownCross = crossedBelow(dailyEma10Series, dailyEma21Series, 30);
  const dailyUptrend = finite(latestClose) && finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && latestClose > dailyEma10 && dailyEma10 > dailyEma21 && dailyEma21 > dailyEma50 && emaUpsloping && (ema50SlopePct ?? 0) > 0.1;
  const earlyUptrend = finite(latestClose) && finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && latestClose > dailyEma50 && dailyEma10 > dailyEma21 && emaUpsloping && (ema50SlopePct ?? 0) > -0.5;
  const dailyDowntrend = finite(latestClose) && finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && latestClose < dailyEma10 && dailyEma10 < dailyEma21 && dailyEma21 < dailyEma50 && (ema10SlopePct ?? 0) < 0 && (ema21SlopePct ?? 0) < 0 && (ema50SlopePct ?? 0) < -0.1;
  const earlyDowntrend = finite(latestClose) && finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && latestClose < dailyEma50 && dailyEma10 < dailyEma21 && (ema10SlopePct ?? 0) < 0 && (ema21SlopePct ?? 0) < 0 && (ema50SlopePct ?? 0) < 0.5 && (recentDownCross || recentFastDownCross);
  // The map's visible regime is deliberately daily and broad: mixed stacks,
  // flat averages, and 50/200MA transitions are all basing/flat rather than
  // pretending to be a precise weekly entry state.
  const stage: StageName = (dailyUptrend || earlyUptrend) ? "stage2" : (dailyDowntrend || earlyDowntrend) ? "stage4" : "stage1";
  // A strong daily reclaim can be a transition out of a base even while the
  // slow 30-week average is still flattening. Do not call that topping.
  const extensionPct = finite(latestClose) && finite(dailyEma21) && dailyEma21 !== 0 ? ((latestClose - dailyEma21) / dailyEma21) * 100 : null;
  const extensionAtr = finite(latestClose) && finite(dailyEma21) && finite(dailyAtr14) && dailyAtr14 > 0 ? (latestClose - dailyEma21) / dailyAtr14 : null;
  const extension10Pct = finite(latestClose) && finite(dailyEma10) && dailyEma10 !== 0 ? ((latestClose - dailyEma10) / dailyEma10) * 100 : null;
  const extension10Atr = finite(latestClose) && finite(dailyEma10) && finite(dailyAtr14) && dailyAtr14 > 0 ? (latestClose - dailyEma10) / dailyAtr14 : null;
  const emaSpreadPct = finite(dailyEma10) && finite(dailyEma21) && finite(latestClose) && latestClose > 0 ? Math.abs(dailyEma10 - dailyEma21) / latestClose * 100 : null;
  const near50Ema = finite(latestClose) && finite(dailyEma50) && dailyEma50 > 0 && Math.abs((latestClose - dailyEma50) / dailyEma50) <= 0.05;
  const recentBreakoutIndex = bars.findLastIndex((bar, index) => index >= 20 && bar.close > Math.max(...bars.slice(index - 20, index).map((item) => item.high)));
  const postBreakout = recentBreakoutIndex >= 0 ? bars.slice(recentBreakoutIndex + 1) : [];
  const breakoutLow = recentBreakoutIndex >= 0 ? bars[recentBreakoutIndex].low : null;
  const pullbackLow = postBreakout.length ? Math.min(...postBreakout.map((bar) => bar.low)) : null;
  const higherLow = finite(breakoutLow) && finite(pullbackLow) && pullbackLow > breakoutLow && postBreakout.length >= 2;
  const higherLowDistanceTo10Atr = higherLow && finite(pullbackLow) && finite(dailyEma10) && finite(dailyAtr14) && dailyAtr14 > 0 ? Math.abs(pullbackLow - dailyEma10) / dailyAtr14 : null;
  const higherLowDistanceTo21Atr = higherLow && finite(pullbackLow) && finite(dailyEma21) && finite(dailyAtr14) && dailyAtr14 > 0 ? Math.abs(pullbackLow - dailyEma21) / dailyAtr14 : null;
  const near10Support = finite(higherLowDistanceTo10Atr) && higherLowDistanceTo10Atr <= 0.75;
  const near21Support = finite(higherLowDistanceTo21Atr) && higherLowDistanceTo21Atr <= 0.75;
  const higherLowDistanceTo50Atr = higherLow && finite(pullbackLow) && finite(dailyEma50) && finite(dailyAtr14) && dailyAtr14 > 0 ? Math.abs(pullbackLow - dailyEma50) / dailyAtr14 : null;
  const supportContext: StageResult["daily"]["supportContext"] = !higherLow ? "unavailable" : near10Support ? "10EMA" : near21Support ? "21EMA" : finite(higherLowDistanceTo50Atr) && higherLowDistanceTo50Atr <= 1 ? "50D" : "other";
  const resistancePrice = recentHigh;
  const resistanceDistanceAtr = finite(latestClose) && finite(resistancePrice) && finite(dailyAtr14) && dailyAtr14 > 0 ? (resistancePrice - latestClose) / dailyAtr14 : null;
  let upDayStreak = 0;
  for (let index = bars.length - 1; index > 0 && bars[index].close > bars[index - 1].close; index -= 1) upDayStreak += 1;
  const higherLowCandle = higherLow ? postBreakout.at(-1) : null;
  const trigger = higherLowCandle?.high ?? (breakout ? latestBar?.high ?? null : null);
  const structuralStop = higherLow && finite(pullbackLow) && finite(dailyAtr14) ? pullbackLow - dailyAtr14 * 0.1 : null;
  const tooExtended = (extensionPct ?? 0) > 5 || (extensionAtr ?? 0) > 2;
  const transitionBreakout = breakout && (rangeCompression || volumeBreakout || baseDetected);
  const transitionReclaim = stage === "stage4" && emaAligned && finite(latestClose) && finite(dailyEma21) && latestClose > dailyEma21;
  const emergingRotation = !dailyUptrend && !earlyUptrend && emaUpsloping && finite(latestClose) && finite(dailyEma10) && finite(dailyEma21) && finite(dailyEma50) && (
    crossing50 ||
    recentFastUpCross ||
    (latestClose > dailyEma50 && dailyEma10 > dailyEma21) ||
    transitionBreakout ||
    transitionReclaim
  );
  const stageSubstage = stage === "stage4" ? (transitionReclaim ? "4B" : "4A") as "4A" | "4B" : null;
  const trendPhase = dailyUptrend ? "uptrend" : earlyUptrend ? "early_uptrend" : dailyDowntrend ? "downtrend" : earlyDowntrend ? "early_downtrend" : "basing";
  const dailyState = dailyUptrend ? "uptrend" : earlyUptrend ? "early_uptrend" : emergingRotation ? "emerging_rotation" : dailyDowntrend ? "downtrend" : earlyDowntrend ? "early_downtrend" : "basing";
  const dailyStateLabel = { basing: "Basing / flat", emerging_rotation: "Emerging rotation", early_uptrend: "Early uptrend", uptrend: "Uptrend", early_downtrend: "Early downtrend", downtrend: "Downtrend" }[dailyState];
  const visibleStageLabel = dailyStateLabel;
  const compressionWatch = stage === "stage2" && near50Ema && finite(emaSpreadPct) && emaSpreadPct <= 2.5 && (rangeCompression || emaSpreadPct <= 1.5);
  const emergingRotationWatch = (stage === "stage1" || stage === "stage4") && (emergingRotation || transitionBreakout || transitionReclaim || (emaAligned && rangeCompression));
  const earlyWatch = compressionWatch
    ? { kind: "compression" as const, label: "Compression watch", trigger: recentHigh, stop: finite(dailyEma50) && finite(dailyAtr14) ? dailyEma50 - dailyAtr14 * 0.5 : null, reason: "10/21EMA compressed near the 50EMA; alert on a tight-range or prior-high break." }
    : emergingRotationWatch
      ? { kind: "emerging_rotation" as const, label: "Emerging rotation", trigger: recentHigh, stop: finite(dailyEma21) && finite(dailyAtr14) ? dailyEma21 - dailyAtr14 * 0.5 : null, reason: `10/21EMA are upsloping${crossing50 ? " with a recent 50D cross/reclaim" : ""}; alert on a 50D reclaim, hold and higher low.` }
      : { kind: null, label: null, trigger: null, stop: null, reason: null };
  let setupState: SetupState;
  let blocker: string;
  let nextEvent: string;
  if ((transitionBreakout || transitionReclaim) && stage === "stage4") {
    setupState = "emerging_pop"; blocker = transitionBreakout ? "Daily breakout is emerging from a base, but price has not reclaimed the falling 30-week average." : "Shorter moving averages have reclaimed, but the falling 30-week average has not."; nextEvent = "Wait for a daily higher low, then require a reclaim of the 30-week average.";
  } else if (stage === "stage4") {
    setupState = "declining"; blocker = "Price is below a falling 30-week average with weak moving-average structure."; nextEvent = "Wait for a Stage 1 base, flattening 30-week average and reclaim.";
  } else if (stage === "stage3") {
    setupState = "topping"; blocker = "Price is above a flattening 30-week average; trend is no longer clearly advancing."; nextEvent = "Require a fresh base and a renewed rising 30-week average.";
  } else if (tooExtended) {
    setupState = "extended_do_not_chase"; blocker = `Price is ${pct(extensionPct)} above EMA21 (${finite(extensionAtr) ? extensionAtr.toFixed(1) : "—"} ATR).`; nextEvent = "Wait for a controlled pullback and higher low.";
  } else if (stage === "stage2" && higherLow && emaAligned && finite(trigger)) {
    setupState = "higher_low_armed"; blocker = "None — trigger is defined above the higher-low candle."; nextEvent = `Break ${trigger.toFixed(2)} with the structural stop below ${structuralStop?.toFixed(2) ?? "the pullback low"}.`;
  } else if (transitionBreakout) {
    setupState = "emerging_pop"; blocker = "Breakout detected, but a daily higher low is not confirmed."; nextEvent = "Wait for the first orderly pullback and higher low.";
  } else if (stage === "stage2" || (rangeCompression && emaAligned)) {
    setupState = "pullback_pending"; blocker = "Trend is constructive, but no confirmed higher-low trigger exists."; nextEvent = "Wait for a pullback toward 10/21EMA or 50EMA.";
  } else if (stage === "stage1") {
    setupState = "pullback_pending"; blocker = baseDetected ? "Stage 1 base is forming; Stage 2 confirmation is not complete." : "Price is not yet in a sufficiently tight base for a clean Stage 2 transition."; nextEvent = "Wait for contraction, a weekly breakout and a rising 30-week average.";
  } else {
    setupState = "failed_setup"; blocker = "No valid wedge, alignment or higher-low sequence is present."; nextEvent = "Return to the watchlist until structure improves.";
  }
  return {
    stage,
    stageSubstage,
    stageLabel: visibleStageLabel,
    dailyState,
    dailyStateLabel,
    trendPhase,
    stageReason: `Daily ${dailyStateLabel.toLowerCase()}: 10EMA slope ${pct(ema10SlopePct)}, 21EMA slope ${pct(ema21SlopePct)}, 50D slope ${pct(ema50SlopePct)}${crossing50 ? "; recent upside 50D cross/reclaim" : recentDownCross ? "; recent downside 50D cross" : ""}. 30W slope is ${pct(sma30SlopePct)} context.`,
    setupState,
    setupLabel: setupLabel(setupState),
    blocker,
    nextEvent,
    earlyWatch,
    asOf: latestBar?.date ?? null,
    weekly: {
      close: latestClose,
      sma30,
      sma30SlopePct,
      ema10: weeklyEma10,
      ratioBroad,
      ratioGrowth,
      ratioBroadTrend,
      ratioGrowthTrend,
      ratioBroadSeries: ratioBroadSeries.slice(-26),
      ratioGrowthSeries: ratioGrowthSeries.slice(-26),
    },
    daily: {
      ema10: dailyEma10,
      ema21: dailyEma21,
      ema50: dailyEma50,
      ema10SlopePct,
      ema21SlopePct,
      ema50SlopePct,
      emaUpsloping,
      crossing50,
      sma200: dailySma200,
      atr14: dailyAtr14,
      extensionPct,
      extensionAtr,
      extension10Pct,
      extension10Atr,
      emaAligned,
      rangeCompression,
      baseDetected,
      breakout: breakout && volumeBreakout,
      higherLow,
      higherLowPrice: higherLow ? pullbackLow : null,
      higherLowDistanceTo10Atr,
      higherLowDistanceTo21Atr,
      supportContext,
      resistancePrice,
      resistanceDistanceAtr,
      upDayStreak,
      trigger,
      structuralStop,
      dailySeries: bars.slice(-90).map((bar, index) => {
        const offset = Math.max(0, bars.length - 90);
        return { date: bar.date, close: bar.close, ema10: dailyEma10Series[offset + index] ?? null, ema21: dailyEma21Series[offset + index] ?? null, ema50: dailyEma50Series[offset + index] ?? null };
      }),
    },
  };
}
