# Third-party notices

## Vidbucks

https://github.com/eynalliomer/vidbucks

Some checks in `apps/render/quality.mjs`, part of the phrase lists in `scripts/words.mjs`, some guidance in `setup/claude/agents/` and the style directions in `setup/explainer/extra-styles.json` are adapted from Vidbucks.

```
MIT License

Copyright (c) 2026 The Vidbucks Authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Lemo-Opuscar

https://github.com/lemomo-ai/lemo-opuscar

The names, categories and uses of most styles in `setup/explainer/extra-styles.json` come from its MIT licensed catalogue. Its CC BY-NC style documents are not used.

```
MIT License

Copyright (c) 2026 Lemomo (LemoLab), https://github.com/lemomo-ai/lemo-opuscar

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial
portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE
USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## Pro 3D Animator

https://github.com/matinsizen/ai-3d-animator-skill

`person.js`, `car.js`, `robot.js` and `cat.js` in `setup/three/models/` are adapted from its example models.

```
MIT License

Copyright (c) 2026 matinsizen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## motionforge and Motion Skills

https://github.com/aykutucesai/motionforge (MIT, Copyright (c) 2026 motionforge contributors) and https://github.com/iart-ai/motion-skills (MIT, Copyright (c) 2026 iart.ai)

The idea of measuring reading time (`scripts/readingTime.mjs`) and several rules in `setup/guides/motion.md` come from them. The code and the text are our own; nothing of theirs is included.

## shadcn/ui

https://github.com/shadcn-ui/ui

The components in `apps/web/src/components/ui/` come from it and are adjusted to the look of the office.

```
MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Typefaces of the Instagram posts

Installed as npm packages by `npm run setup` (`@fontsource-variable/...`), each under the SIL Open Font License 1.1: Onest, Bricolage Grotesque, Archivo and Fraunces. The licence is in each package's `LICENSE` file.

## Typefaces of the office screen

Installed as npm packages by `npm run setup` (`@fontsource-variable/...` and `@fontsource/...`), each under the SIL Open Font License 1.1: Onest, Inter, Manrope, Figtree, Montserrat, Poppins, Outfit, DM Sans, Plus Jakarta Sans, Open Sans, Oxanium, Libre Baskerville, Source Serif 4, Geist Mono, JetBrains Mono, Fira Code, Roboto Mono, Source Code Pro, Space Mono and IBM Plex Mono. The licence is in each package's `LICENSE` file.

## Themes of the office screen

The eighteen ready themes in `apps/web/src/themes.ts` (Amber Minimal, Bubblegum, Caffeine, Candyland, Claude, Cyberpunk, Darkmatter, Doom 64, Elegant Luxury, Neo Brutalism, Northern Lights, Ocean Breeze, Retro Arcade, Soft Pop, Solar Dusk, Starry Night, Supabase and Twitter) come from [tweakcn](https://github.com/jnsahaj/tweakcn), Apache License 2.0; the licence is in `licenses/tweakcn.txt`. Changed: the colours are written as hex, and `looks.ts` fits them to this screen and moves text and surfaces apart where they would be hard to read. The names are those of the themes there; the companies and games they recall have no part in them.

## Transitions

Installed as npm packages by `npm run setup`: [gl-transitions](https://github.com/gl-transitions/gl-transitions) and `@gl-transitions/remotion`, MIT License. Each transition names its author and licence (`npm run transitions -- info <name>`): `InvertedPageCurl` (Hewlett-Packard) is under the BSD 3-Clause License, `StereoViewer` (Ted Schundler) under the BSD 2-Clause License. Remotion's own transitions come with `@remotion/transitions` under the Remotion License.

## flow-mcp

https://github.com/GTAI-1/flow-mcp

`apps/flow` is flow-mcp (commit 58487db, 2026-12-17) with changes of our own, described in `apps/flow/README.md`.

```
ISC License

Copyright (c) 2026 GTAI-1

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

## Simple Icons

https://github.com/simple-icons/simple-icons

The logos of the platforms in `apps/web/src/ui/PlatformLogo.tsx` are from Simple Icons, released under CC0 1.0. The marks belong to their owners; showing them does not mean that they endorse FrameCrew.

## whisper.cpp

The narration check downloads [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT, Copyright (c) The ggml authors) and a speech model converted from [OpenAI Whisper](https://github.com/openai/whisper) (MIT, Copyright (c) OpenAI) when the user asks for it. Neither is part of this repository.
