# Code review eval

Benchmark v1 · 1 changes, 23 distinct problems judged by claude-claude-opus-5-5-xhigh, agy-gemini-4-neon-xhigh.

## Scores

Precision is the share of every Issue a contestant raised that the council confirmed (`fix`): disputed, later, rejected and repeated Issues all count against it. Disputed means the council reached no verdict, which on a two-judge council is any split. Recall is the share of all confirmed problems, found by any contestant on the same change, that this contestant found. The ranges are 95% bootstrap intervals over changes, shown once there are at least two.

| Contestant | Changes | Runs | Issues | Confirmed | Precision | Recall | F1 | Later | Rejected | Disputed | Min/run | Tokens/run | Cost/run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| claude-claude-fable-5-2-xhigh | 1 | 1 | 6 | 6 | 100% | 67% | 80% | 0 | 0 | 0 | 24.9m | 21257.2k | $27.23 |
| claude-claude-opus-5-5-high | 1 | 1 | 6 | 6 | 100% | 67% | 80% | 0 | 0 | 0 | 9.4m | 8828.5k | $6.29 |
| opencode-zai-coding-plan-glm-5.3-max | 1 | 1 | 7 | 6 | 86% | 67% | 75% | 0 | 0 | 1 | 20.2m | 3543.0k | $0.00 |
| codex-gpt-6.2-sol-medium | 1 | 1 | 10 | 7 | 70% | 78% | 74% | 1 | 0 | 1 | 4.9m | 2894.1k | $0.65 |
| claude-claude-fable-5-2-high | 1 | 1 | 5 | 5 | 100% | 56% | 71% | 0 | 0 | 0 | 16.3m | 11119.7k | $17.33 |
| claude-claude-opus-5-5-medium | 1 | 1 | 5 | 5 | 100% | 56% | 71% | 0 | 0 | 0 | 6.9m | 5428.3k | $4.42 |
| claude-claude-sonnet-5-5-high | 1 | 1 | 5 | 5 | 100% | 56% | 71% | 0 | 0 | 0 | 4.2m | 3978.2k | $1.78 |
| claude-claude-sonnet-5-5-xhigh | 1 | 1 | 5 | 5 | 100% | 56% | 71% | 0 | 0 | 0 | 15.3m | 21984.1k | $6.71 |
| opencode-zai-coding-plan-glm-5.4-max | 1 | 1 | 5 | 5 | 100% | 56% | 71% | 0 | 0 | 0 | 30.9m | 4057.3k | $0.00 |
| codex-gpt-6.2-sol-low | 1 | 1 | 8 | 6 | 75% | 67% | 71% | 0 | 0 | 1 | 2.9m | 1161.1k | $0.34 |
| agy-gemini-4-neon-high | 1 | 1 | 12 | 7 | 58% | 78% | 67% | 0 | 0 | 5 | 13.7m | 1121.8k | $1.55 |
| codex-gpt-6.2-sol-high | 1 | 1 | 12 | 7 | 58% | 78% | 67% | 1 | 0 | 3 | 6.9m | 2715.3k | $0.76 |
| codex-gpt-6.2-sol-xhigh | 1 | 1 | 9 | 6 | 67% | 67% | 67% | 0 | 0 | 2 | 7.5m | 4466.3k | $1.00 |
| agy-gemini-4-argon-high | 1 | 1 | 7 | 5 | 71% | 56% | 63% | 0 | 0 | 2 | 14.2m | 1104.5k | $0.79 |
| agy-gemini-4-neon-medium | 1 | 1 | 4 | 4 | 100% | 44% | 62% | 0 | 0 | 0 | 7.8m | 480.2k | $0.74 |
| claude-claude-opus-5-5-xhigh | 1 | 1 | 4 | 4 | 100% | 44% | 62% | 0 | 0 | 0 | 16.0m | 20628.9k | $12.21 |
| codex-gpt-6.2-astra-high | 1 | 1 | 14 | 7 | 50% | 78% | 61% | 2 | 0 | 4 | 4.9m | 2799.1k | $2.51 |
| agy-gemini-4-neon-xhigh | 1 | 1 | 11 | 6 | 55% | 67% | 60% | 0 | 0 | 5 | 21.1m | 2776.1k | $3.37 |
| claude-claude-haiku-5-5-high | 1 | 1 | 8 | 4 | 50% | 44% | 47% | 1 | 1 | 2 | 8.5m | 8449.1k | $0.73 |
| claude-claude-haiku-5-5-xhigh | 1 | 1 | 5 | 3 | 60% | 33% | 43% | 0 | 0 | 1 | 13.9m | 11152.6k | $1.48 |
| opencode-zai-coding-plan-glm-5.3-flash-high | 1 | 1 | 5 | 3 | 60% | 33% | 43% | 0 | 0 | 2 | 17.8m | 1599.5k | $0.00 |
| opencode-zai-coding-plan-glm-5.3-flash-max | 1 | 1 | 5 | 3 | 60% | 33% | 43% | 0 | 0 | 2 | 20.9m | 1774.1k | $0.00 |
| claude-claude-haiku-5-5-medium | 1 | 1 | 4 | 2 | 50% | 22% | 31% | 0 | 0 | 2 | 6.5m | 4999.4k | $0.37 |
| claude-claude-sonnet-5-5-medium | 1 | 1 | 2 | 1 | 50% | 11% | 18% | 0 | 0 | 1 | 2.2m | 1375.5k | $0.90 |

## Council

All judges agreed on 61% of the problems. The table shows how often each judge said `fix`, overall and on each contestant's findings. A judge that is kinder to its own provider shows up here.

| Findings from | claude-claude-opus-5-5-xhigh | agy-gemini-4-neon-xhigh |
| --- | --- | --- |
| all contestants | 39% | 74% |
| claude-claude-fable-5-2-xhigh | 100% | 100% |
| claude-claude-opus-5-5-high | 100% | 100% |
| opencode-zai-coding-plan-glm-5.3-max | 86% | 100% |
| codex-gpt-6.2-sol-medium | 80% | 90% |
| claude-claude-fable-5-2-high | 100% | 100% |
| claude-claude-opus-5-5-medium | 100% | 100% |
| claude-claude-sonnet-5-5-high | 100% | 100% |
| claude-claude-sonnet-5-5-xhigh | 100% | 100% |
| opencode-zai-coding-plan-glm-5.4-max | 100% | 100% |
| codex-gpt-6.2-sol-low | 88% | 100% |
| agy-gemini-4-neon-high | 58% | 92% |
| codex-gpt-6.2-sol-high | 67% | 83% |
| codex-gpt-6.2-sol-xhigh | 78% | 100% |
| agy-gemini-4-argon-high | 71% | 100% |
| agy-gemini-4-neon-medium | 100% | 100% |
| claude-claude-opus-5-5-xhigh | 100% | 100% |
| codex-gpt-6.2-astra-high | 57% | 86% |
| agy-gemini-4-neon-xhigh | 55% | 91% |
| claude-claude-haiku-5-5-high | 50% | 75% |
| claude-claude-haiku-5-5-xhigh | 80% | 100% |
| opencode-zai-coding-plan-glm-5.3-flash-high | 60% | 100% |
| opencode-zai-coding-plan-glm-5.3-flash-max | 60% | 100% |
| claude-claude-haiku-5-5-medium | 50% | 100% |
| claude-claude-sonnet-5-5-medium | 50% | 100% |

## Voided runs

None.
