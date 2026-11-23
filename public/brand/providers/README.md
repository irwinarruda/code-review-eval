# Provider logos

The marks of the companies and tools whose models the benchmark runs. Each belongs to its owner and is used only to name that product.

| File | Shown for | Drawn as |
| --- | --- | --- |
| `claude.svg` | Claude models | its own color |
| `gemini.svg` | Gemini models | its own colors |
| `openai.svg` | GPT models | the text color of the theme |
| `opencode.svg` | every model that runs through opencode | the text color of the theme |

The files are the static SVGs of [lobe-icons](https://github.com/lobehub/lobe-icons) (`@lobehub/icons-static-svg`, MIT). `src/client/shared/components/ProviderLogo.tsx` is the only place that uses them, and `src/client/shared/utils/Contestant.ts` decides which one a contestant gets. Do not recolor or redraw them.
