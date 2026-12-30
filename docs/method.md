# Reading a ranking

## Start with aligned observations

A daily bar contains the open, high, low, close and volume. The snapshot requires each price to be positive and inside consistent high and low bounds, volume to be a nonnegative integer, and dates to match both synthetic benchmarks. Duplicate theme identifiers or missing observations stop the build.

The supplied sample uses weekdays only and ignores exchange holidays. The calendar check detects differences between inputs. If every input omits the same trading day, only an independent exchange calendar can detect it. A production feed would also need consistent treatment of splits, distributions, currency and delistings.

The five trailing windows span 5, 21, 63, 126 and 252 sessions. A 252-session return requires 253 closing observations. Each return is 100 times the ratio of ending to starting price minus 100. The chart rebases the theme and both comparison series to zero at the selected start. The browser uses six-decimal prices for charts and full-precision returns for ranking.

## Separate direction from relative performance

The engine aggregates weekly open, high, low, close and volume and computes moving averages and slopes. Absolute price structure determines the weekly stage. Relative strength uses the direction of the theme price divided by each benchmark. The two can disagree. A theme can be in an uptrend and still be lagging.

For each horizon, sort the available observations once and index groups of equal values. The percentile of a tie is its midpoint position on a 0–100 scale. Competition rank equals one plus the number of peers with a strictly higher value. A lone observation gets a neutral percentile of 50.

The weighted performance score uses 10%, 25%, 25%, 25% and 15% for increasingly long windows. The lower-level engine can reweight the available horizons if a metric is missing. The demo snapshot requires the entire calendar. The relative ranking work takes O(h × n log n) time and O(h × n) space for h horizons and n themes, excluding indicator computation.

## Classify before interpreting the score

| Classification | Conditions | Score |
| --- | --- | --- |
| Established | Uptrend or early uptrend with structure and performance both at least 55 | 45% structure, 40% performance, 15% relative strength |
| Emerging | Remaining themes with no downtrend, improvement at least 55, return confirmation and emerging score at least 48 | 35% improvement, 30% acceleration percentile, 20% location, 15% performance |
| Watch | Remaining themes, including deteriorating trends | Higher of the two candidate scores for inspection |

Acceleration is the one-month return minus one third of the overlapping three-month return. It measures a change in pace. Return confirmation requires a performance score of at least 35 and at least one of a weekly return above −1%, a monthly return above −2% or acceleration above −1 percentage point. Location describes distance from a short moving average. See the [full scoring functions](../src/ranking-engine.ts) for indicator thresholds.

A high watch score can coexist with a weak trend. The category conveys information the number alone cannot express. The dashboard shows five diagnostic factors, some of which contribute to only one formula. Color intensity scales separately for each horizon. Read the signed percentages for comparisons across columns.

## What I would validate next

Freeze each day's membership and inputs as they were known then. Compare against a simple momentum sort on later, unseen dates. Track rank stability, turnover, exposure to a single industry and sensitivity to the strongest theme. A historical comparison would need survivorship-aware data and a separate holdout period before drawing performance conclusions.
