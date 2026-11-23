# Code review eval brand

Every brand asset of Code review eval. They are generated in [irwin-ui](https://github.com/irwinarruda/irwin-ui/blob/main/BRAND.md), which documents the lettering and its spacing, and copied here: use them as they are, and never redraw, recolor or edit them. The `o` of `code` is a magnifying lens with its handle at 60°, like the letters. The lens is always Barro's brick, `#B64D3F`.

`favicon.ico`, the slate tile at 16, 32 and 48 px, is the one exception: it stays at the root of `public/`, because browsers ask for `/favicon.ico` by default.

`providers/` holds the logos of the model companies, which are not ours. Its own README covers them.

| File                                          | What it is                                                          | Where it is used                                               |
| --------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| `logo-dark.svg`                               | The `>code review eval` wordmark with light letters                 | A dark background                                              |
| `logo-light.svg`                              | The wordmark with dark letters                                      | A light background                                             |
| `logo.svg`                                    | The wordmark with mid-gray letters                                  | A place that cannot pick dark or light                         |
| `mark-dark.svg`, `mark-light.svg`, `mark.svg` | The `>o` mark on a transparent background, in the same three colors | A place that puts the mark on its own background               |
| `icon.svg`                                    | The `>o` mark, white chevron and brick lens, on a slate tile        | The SVG favicon, and the project icon in T3 Code (`t3.json`)   |
| `apple-touch-icon.png`                        | The tile at 180 px, square, because iOS rounds the corners itself   | The apple-touch icon, on iPhone and iPad home screens          |
| `icon-512.png`                                | The tile at 512 px                                                  | An app icon that needs a large PNG                             |
