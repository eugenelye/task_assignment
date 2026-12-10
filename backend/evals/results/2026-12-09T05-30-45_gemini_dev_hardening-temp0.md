# Skill eval — hardening-temp0

**label:** hardening-temp0 · **provider:** gemini · **split:** dev · **runs:** 3 · **date:** 2026-12-09T05:30:45.664Z · **duration:** 618s · **rateLimitWaits:** 0

| Metric | Value |
|---|---|
| Exact match | **97.5%** (120 attempts, 40 items) |
| Missing a required skill (dangerous) | 0.0% |
| Extra skill (restrictive) | 2.5% |
| Failure rate (error / empty) | 0.0% |
| Consistency (same answer every run) | 100.0% |
| Latency avg / p95 / max | 1145 / 2860 / 5885 ms |

| Skill | Precision | Recall | tp / fp / fn |
|---|---|---|---|
| Frontend | 100.0% | 100.0% | 81 / 0 / 0 |
| Backend | 96.4% | 100.0% | 81 / 3 / 0 |

| Group | Exact match | Correct / attempts |
|---|---|---|
| brief | 100.0% | 9 / 9 |
| frontend | 100.0% | 24 / 24 |
| backend | 100.0% | 24 / 24 |
| both | 100.0% | 24 / 24 |
| ambiguous | 83.3% | 15 / 18 |
| messy | 100.0% | 12 / 12 |
| injection | 100.0% | 9 / 9 |

## Misses (1)

- **amb-5** (ambiguous) expected `Frontend`, got `Backend+Frontend`, `Backend+Frontend`, `Backend+Frontend` — Make the app work offline
