# Code review eval

Benchmark v1 · 1 changes, 17 distinct problems judged by claude-claude-opus-5-5-xhigh, agy-gemini-4-neon-xhigh.

## Scores

Precision is the share of decided Issues (excluding `unsure` splits) the council confirmed (`fix`). Recall is the share of all confirmed problems, found by any contestant on the same change, that this contestant found. The ranges are 95% bootstrap intervals over changes, shown once there are at least two.

| Contestant | Changes | Runs | Issues | Precision | Recall | F1 | Later | Rejected | Unsure | Min/run | Tokens/run | Cost/run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| agy-gemini-4-neon-high | 1 | 1 | 12 | 100% | 88% | 93% | 0 | 0 | 5 | 13.7m | 1121.8k | $1.55 |
| agy-gemini-4-neon-xhigh | 1 | 1 | 11 | 100% | 75% | 86% | 0 | 0 | 5 | 21.1m | 2776.1k | $3.37 |
| claude-claude-opus-5-5-high | 1 | 1 | 6 | 100% | 75% | 86% | 0 | 0 | 0 | 9.4m | 8828.5k | $6.29 |
| opencode-zai-coding-plan-glm-5.3-max | 1 | 1 | 7 | 100% | 75% | 86% | 0 | 0 | 1 | 20.2m | 3543.0k | $0.00 |
| agy-gemini-4-argon-high | 1 | 1 | 7 | 100% | 63% | 77% | 0 | 0 | 2 | 14.2m | 1104.5k | $0.79 |
| claude-claude-opus-5-5-medium | 1 | 1 | 5 | 100% | 63% | 77% | 0 | 0 | 0 | 6.9m | 5428.3k | $4.42 |
| claude-claude-sonnet-5-5-high | 1 | 1 | 5 | 100% | 63% | 77% | 0 | 0 | 0 | 4.2m | 3978.2k | $1.78 |
| claude-claude-sonnet-5-5-xhigh | 1 | 1 | 5 | 100% | 63% | 77% | 0 | 0 | 0 | 15.3m | 21984.1k | $6.71 |
| agy-gemini-4-neon-medium | 1 | 1 | 4 | 100% | 50% | 67% | 0 | 0 | 0 | 7.8m | 480.2k | $0.74 |
| claude-claude-opus-5-5-xhigh | 1 | 1 | 4 | 100% | 50% | 67% | 0 | 0 | 0 | 16.0m | 20628.9k | $12.21 |
| claude-claude-haiku-5-5-high | 1 | 1 | 8 | 67% | 50% | 57% | 1 | 1 | 2 | 8.5m | 8449.1k | $0.73 |
| opencode-zai-coding-plan-glm-5.3-flash-high | 1 | 1 | 5 | 100% | 38% | 55% | 0 | 0 | 2 | 17.8m | 1599.5k | $0.00 |
| opencode-zai-coding-plan-glm-5.3-flash-max | 1 | 1 | 5 | 100% | 38% | 55% | 0 | 0 | 2 | 20.9m | 1774.1k | $0.00 |
| claude-claude-haiku-5-5-xhigh | 1 | 1 | 5 | 75% | 38% | 50% | 0 | 0 | 1 | 13.9m | 11152.6k | $1.48 |
| claude-claude-haiku-5-5-medium | 1 | 1 | 4 | 100% | 25% | 40% | 0 | 0 | 2 | 6.5m | 4999.4k | $0.37 |
| claude-claude-sonnet-5-5-medium | 1 | 1 | 2 | 100% | 13% | 22% | 0 | 0 | 1 | 2.2m | 1375.5k | $0.90 |

## Council

All judges agreed on 59% of the problems. The table shows how often each judge said `fix`, overall and on each contestant's findings. A judge that is kinder to its own provider shows up here.

| Findings from | claude-claude-opus-5-5-xhigh | agy-gemini-4-neon-xhigh |
| --- | --- | --- |
| all contestants | 47% | 82% |
| agy-gemini-4-neon-high | 58% | 92% |
| agy-gemini-4-neon-xhigh | 55% | 91% |
| claude-claude-opus-5-5-high | 100% | 100% |
| opencode-zai-coding-plan-glm-5.3-max | 86% | 100% |
| agy-gemini-4-argon-high | 71% | 100% |
| claude-claude-opus-5-5-medium | 100% | 100% |
| claude-claude-sonnet-5-5-high | 100% | 100% |
| claude-claude-sonnet-5-5-xhigh | 100% | 100% |
| agy-gemini-4-neon-medium | 100% | 100% |
| claude-claude-opus-5-5-xhigh | 100% | 100% |
| claude-claude-haiku-5-5-high | 50% | 75% |
| opencode-zai-coding-plan-glm-5.3-flash-high | 60% | 100% |
| opencode-zai-coding-plan-glm-5.3-flash-max | 60% | 100% |
| claude-claude-haiku-5-5-xhigh | 80% | 100% |
| claude-claude-haiku-5-5-medium | 50% | 100% |
| claude-claude-sonnet-5-5-medium | 50% | 100% |

## Voided runs

- favo-cli-33 opencode-zai-coding-plan-glm-5.3-high trial 1: outside the workspace: /Users/irwinarruda/.local/share/opencode/shell/c45d981a1c6e4bd275b3789e7f8c4e282bb1a12f/sh_21045cbf00011QRaLU8LA3uGV3.out; index.md was not written
