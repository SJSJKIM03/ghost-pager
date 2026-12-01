# Assets and credits

Everything in this repository is either made for this project or used under a permissive
license. Nothing is a third-party trademark: the pager in the UI and the icons are original
drawings, not a real brand's device.

| Asset | Where | Source | License |
|---|---|---|---|
| DSEG7 Classic Bold, DSEG14 Classic Bold (7- and 14-segment LCD fonts) | `app/public/fonts/*.woff2` | [DSEG](https://github.com/keshikan/DSEG) v0.46 by keshikan | SIL Open Font License 1.1 — full text in `app/public/fonts/DSEG-LICENSE.txt` |
| App icons (pixel ghost on a pager) | `app/public/icons/` | drawn for this project as SVG, rasterized with ImageMagick | MIT (this repository) |
| Pager beeps ("삐삐삐") | generated at runtime | synthesized with the Web Audio API (three ~2.8 kHz square-wave chirps) | MIT (this repository) |
| Codebook data (pager number codes) | `shared/codebook/codebook.json` | researched from the sources listed in [`LORE_SOURCES.md`](LORE_SOURCES.md); meanings are paraphrased, every entry links its sources | data: MIT (this repository); quoted facts belong to their sources |

## Demo video

| Asset | Source | License |
|---|---|---|
| App footage | recorded from the running app with Playwright (`recordVideo`) | MIT (this repository) |
| Narration | generated with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) text-to-speech via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | model and voices: Apache-2.0; kokoro-onnx: MIT |
| Beeps | synthesized in Python (NumPy square waves, same three-chirp schedule as the app); no music, no ambience | MIT (this repository) |
| Slides | HTML/CSS made for this project, rendered with Playwright; app icon and DSEG fonts as above | MIT (this repository); DSEG: OFL 1.1 |
| Caption and slide fonts | DejaVu Sans / DejaVu Sans Mono; Noto Sans CJK KR for Korean | DejaVu: Bitstream Vera license (permissive); Noto: SIL Open Font License 1.1 |

No music, stock footage or third-party images are used.
