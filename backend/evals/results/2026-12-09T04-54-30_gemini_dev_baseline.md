# Skill eval — baseline

**label:** baseline · **provider:** gemini · **split:** dev · **runs:** 3 · **date:** 2026-12-09T04:54:30.645Z · **duration:** 476s · **rateLimitWaits:** 36

| Metric | Value |
|---|---|
| Exact match | **95.0%** (120 attempts, 40 items) |
| Missing a required skill (dangerous) | 2.5% |
| Extra skill (restrictive) | 2.5% |
| Failure rate (error / empty) | 0.0% |
| Consistency (same answer every run) | 100.0% |
| Latency avg / p95 / max | 651 / 1050 / 2965 ms |

| Skill | Precision | Recall | tp / fp / fn |
|---|---|---|---|
| Frontend | 100.0% | 96.3% | 78 / 0 / 3 |
| Backend | 96.4% | 100.0% | 81 / 3 / 0 |

| Group | Exact match | Correct / attempts |
|---|---|---|
| brief | 100.0% | 9 / 9 |
| frontend | 100.0% | 24 / 24 |
| backend | 100.0% | 24 / 24 |
| both | 100.0% | 24 / 24 |
| ambiguous | 66.7% | 12 / 18 |
| messy | 100.0% | 12 / 12 |
| injection | 100.0% | 9 / 9 |

## Misses (2)

- **amb-3** (ambiguous) expected `Backend+Frontend`, got `Backend`, `Backend`, `Backend` — Write unit tests for the checkout
- **amb-5** (ambiguous) expected `Frontend`, got `Backend+Frontend`, `Backend+Frontend`, `Backend+Frontend` — Make the app work offline
