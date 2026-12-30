import assert from "node:assert/strict";
import test from "node:test";
import { rankEtfs } from "../src/ranking-engine.ts";

function structure(state, { aligned = false, crossing50 = false, ratio = "improving", supportContext = "unavailable", higherLowPrice = null, extension10Atr = 0.4, resistanceDistanceAtr = 3 } = {}) {
  return {
    dailyState: state,
    dailyStateLabel: state.replaceAll("_", " "),
    setupLabel: "Test setup",
    stage: state === "downtrend" ? "stage4" : "stage2",
    daily: { emaAligned: aligned, emaUpsloping: aligned || crossing50, crossing50, higherLow: crossing50, higherLowPrice, supportContext, extension10Atr, resistanceDistanceAtr, upDayStreak: 1, rangeCompression: crossing50, baseDetected: crossing50, ema50: 100, extensionPct: 5, dailySeries: [] },
    weekly: { ratioBroadTrend: ratio, ratioGrowthTrend: ratio },
  };
}

function row(symbol, performance, result) {
  return {
    symbol, name: `${symbol} ETF`, category: "Test", exchange: "SIM",
    quote: { close: 100, changePct: 1, volume: 1, averageVolume30d: 1, marketCap: 1 },
    performance, result, source: "test", freshness: "fresh",
  };
}

test("emerging ranking requires return confirmation, not structure alone", () => {
  const payload = rankEtfs([
    row("ROTATE", { oneW: 2, oneM: 8, threeM: 10, sixM: 16, ytd: 20, oneY: 25 }, structure("emerging_rotation", { crossing50: true })),
    row("PRETTY", { oneW: -4, oneM: -8, threeM: -20, sixM: -30, ytd: -35, oneY: -40 }, structure("emerging_rotation", { crossing50: true })),
    row("LEADER", { oneW: 1, oneM: 4, threeM: 14, sixM: 28, ytd: 32, oneY: 48 }, structure("uptrend", { aligned: true, ratio: "constructive" })),
  ]);
  const rotate = payload.rows.find((item) => item.symbol === "ROTATE");
  const pretty = payload.rows.find((item) => item.symbol === "PRETTY");
  assert.equal(rotate?.lane, "emerging");
  assert.equal(rotate?.performanceConfirmed, true);
  assert.equal(pretty?.lane, "watch");
  assert.equal(pretty?.performanceConfirmed, false);
});

test("established lane requires an advancing trend state and multi-period gains", () => {
  const payload = rankEtfs([
    row("MATURE", { oneW: 3, oneM: 10, threeM: 25, sixM: 40, ytd: 45, oneY: 70 }, structure("uptrend", { aligned: true, ratio: "constructive" })),
    row("WEAK", { oneW: -2, oneM: -4, threeM: -8, sixM: -12, ytd: -14, oneY: -16 }, structure("downtrend", { ratio: "countertrend" })),
  ]);
  assert.equal(payload.rows.find((item) => item.symbol === "MATURE")?.lane, "established");
  assert.equal(payload.rows.find((item) => item.symbol === "WEAK")?.lane, "watch");
});

test("relative weakness is a caution flag, not a veto on an absolute uptrend", () => {
  const payload = rankEtfs([
    row("ROTATION", { oneW: 3, oneM: 12, threeM: 24, sixM: 38, ytd: 45, oneY: 75 }, structure("uptrend", { aligned: true, ratio: "countertrend" })),
    row("BENCH", { oneW: -1, oneM: -2, threeM: -4, sixM: -6, ytd: -8, oneY: -10 }, structure("basing", { ratio: "neutral" })),
  ]);
  const rotation = payload.rows.find((item) => item.symbol === "ROTATION");
  assert.equal(rotation?.lane, "established");
  assert.match(rotation?.reason ?? "", /relative strength.*lagging/i);
  assert.ok(rotation?.flags.includes("relative strength lagging"));
});

test("exposes an intraday reclaim when the live quote is above 50D but the completed bar is still early downtrend", () => {
  const candidate = row("DEMO", { oneW: 7, oneM: 6, threeM: -11, sixM: 2, ytd: -23, oneY: -41 }, structure("early_downtrend", { ratio: "countertrend" }));
  candidate.quote.close = 105;
  const item = rankEtfs([candidate]).rows[0];
  assert.equal(item.stage, "early_downtrend");
  assert.equal(item.liveState, "intraday_reclaim");
  assert.equal(item.liveAbove50, true);
  assert.equal(Math.round(item.liveVs50Pct ?? 0), 5);
});

import { distribution } from '../src/ranking-engine.ts'
test('ties use midpoint percentiles and competition ranks, ignoring absent data', () => {
  assert.deepEqual(distribution([4, null, 9, 4, 1]), [
    {percentile: 50, rank: 2}, null, {percentile: 100, rank: 1},
    {percentile: 50, rank: 2}, {percentile: 0, rank: 4}
  ])
  assert.deepEqual(distribution([null, 3]), [null, {percentile: 50,rank: 1}])
})
test('column index agrees with a direct comparison on nonunique values', () => {
  const values = Array.from({length: 173}, (_, i) => i%7 ? (i*i)%29 : null)
  const actual = distribution(values)
  const known = values.filter(v => v !== null)
  for (const [i,v] of values.entries()) {
    if (v === null) { assert.equal(actual[i], null); continue }
    const lower = known.filter(x => x < v).length
    const higher = known.filter(x => x > v).length
    const mid = (lower + known.length - 1 - higher) / 2
    assert.equal(actual[i].rank, higher + 1)
    assert.equal(actual[i].percentile, mid / (known.length - 1) * 100)
  }
})
