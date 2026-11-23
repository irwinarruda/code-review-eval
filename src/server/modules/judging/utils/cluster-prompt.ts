export const ClusterPrompt = [
  'You are grouping anonymized code review findings about one change, so that the same problem is judged once.',
  'This repository has the reviewed change on branch `pr` and its base on branch `base` (`git diff base...pr`). Do not edit source files, do not use the network, and do not read outside this repository.',
  '`.eval/clusters.json` lists the problems already known, each with an `id` and its anonymized reports. `.eval/findings.json` lists new anonymized findings, each with an `id`.',
  'Two findings are the same problem only when they have the same root cause in the same code location. Read the code when two descriptions use different words or cite adjacent lines so you can tell whether they describe the same underlying defect. Do not merge distinct problems just because they share a file, and do not judge whether a finding is right.',
  'Write `.eval/assignments.json`: a JSON array with one object per new finding, `{ "finding": "<finding id>", "cluster": "<cluster id>" }`. Use an existing cluster id when the finding is that problem. Otherwise invent a label that starts with `new-`, and give the same label to new findings that are the same problem as each other. Every new finding appears exactly once. Write nothing else.',
].join('\n\n');
