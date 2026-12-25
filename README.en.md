# Lantai · Four Millennia of Chinese History on One Timeline

[![CI](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml/badge.svg)](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/Code-MIT-blue)](LICENSE)
[![Content: CC BY-SA 4.0](https://img.shields.io/badge/Content-CC%20BY--SA%204.0-orange)](LICENSE-CONTENT.md)

**3,864 historical figures · 857 events · 122 thematic collections · 165 historical cities · 2070 BCE — 1949 CE**, aligned on a single zoomable, searchable timeline.
Lifelines of people sit next to wars, institutions, cities, and classical works — drag Li Bai next to the An Lushan Rebellion and history becomes a web.

> **Try it live: <https://lantai.0xenzyme.dev>**
> Pure static site, no login required. 中文说明见 [README.md](README.md)。

![Li Bai aligned with the wars and events of his time](.github/assets/timeline-tang.jpg)

## Highlights

- **Panoramic timeline canvas**: people and events share one axis with `personalActivity` event points (2,075 figures, bringing undated figures with dated deeds onto the canvas); selecting any entry drops a gold year line across everything alive at that moment, with side-by-side timeline comparison (`?compare=` deep links and multi-person search jumps). Density upgrades automatically as you zoom, and every viewport, chapter, and selection is a shareable deep link.
- **"That Year" & Comparison Desk**: jump to any BCE/CE year or reign title (570 reign titles and 16 curated year slices indexed) to see concurrent rulers, ongoing events, and living figures with exact ages; compare 2–8 figures side by side (12 curated presets) with lifespan overlaps, same-age milestones, shared events, and shortest verified paths across 10,050 relation edges and 80 cross-topic kinship links (`cross-topic-kin`), plus one-click `?compare=` timeline comparison.
- **122 thematic collections & history-vs-folklore notes**: 80 curated cohorts and 42 prominent-family clans (with a top-level Cohorts | Clans switch and regional lineage filters), `memberGroups` subsections, 6 projected travel routes, provenance labels (`roster` / `traditional` / `curated`), and 22 side-by-side "standard history vs. romance/variant" comparisons alongside timelines and works views.
- **"One City, A Thousand Years"**: 165 structured historical places (`coords` & `eraRoles` 165/165) linking ancient and modern names, chronologically aggregating each city's major events and 2,076 geo-anchored figures, each with a latitude/longitude-projected sketch map.
- **Institutions, era narratives, guided paths & intent search**: 34 institutional concepts, 32 structured 4–5-step reading paths, 1,665 works, 26 eras with narrative introductions, inline `bioLinks` cross-references across biographies, and ⌘K intent search across years, reign titles, ancient/modern places, concepts, works, and multi-person timeline compare.
- **Local-first Study & high-density share cards**: browser-local bookmarks, saved comparisons, and reading progress (`localStorage` with JSON import/export and graceful incognito fallback); export timelines as PNG / true vector SVG plus 4 high-density share cards (That Year, Comparison, Collection map, History-vs-variant).
- **Four-tier dating confidence & primary-source verification**: every life and event date preserves `exact` / `approx` / `disputed` / `unknown` provenance with notes verified against classical chronicles.

![Tang overview: hundreds of lifelines on one axis](.github/assets/timeline-overview.jpg)

![Zoom, pan and selection demo](.github/assets/timeline-demo.webm)

## Engineering notes

- **Canvas timeline engine**: [d3-zoom](https://d3js.org/d3-zoom) gestures with a custom lane layout; 4,000+ entries stay smooth across four millennia.
- **Canvas accessibility**: a DOM entity list stays in sync with the viewport for keyboard and screen-reader traversal; the primary mobile path works at 375px width with 44px touch targets.
- **Lean boot & static prerendering**: the boot path loads lean indexes (N9 boot bundle 222,238 B gzipped) and fetches details on demand; build-time prerendering outputs 11 index pages and 381 detail pages (covering 26 eras, 165 places, 34 concepts, 122 collections, and 32 guided paths) plus `sitemap.xml`.
- **Light and static**: zero server, zero database, zero external fonts or third-party scripts; `dist/` self-hosts on any static server with full CSP. Light (rice-paper) and dark archival themes share one token map.
- **Content as code**: people, events, collections, concepts, and paths live in Markdown with JSON Schema validation, chronological/relation lint gates, and CI alongside application code.

## Quick start

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev        # http://localhost:5180
npm run build      # type checks + content validation + prerendered dist/
npm test
```

## Contributing content & docs

Adding a person is one Markdown file:

```bash
npm run people:new -- <topic> <id>   # scaffolds content/<topic>/<id>.md
# fill in identity, life dates and sources, then:
npm run people:format && npm run content && npm run content:check
```

Events and collections work the same way (`events:new` / `collections:new`). Project documentation (mostly in Chinese):

- [content/README.md](content/README.md) — directory layout and build commands for people, events, collections, concepts, and paths
- [AGENTS.md](AGENTS.md) — polity attribution, primary-source verification, and date-accuracy conventions
- [Product Architecture](docs/产品形态总纲.md) · [Evolution Plan](docs/开发演进计划.md) — product design and Wave 0–5 roadmap
- [Content Plan](docs/内容规划.md) · [Collection Curation](docs/群像专题策划.md) — content expansion and collection planning

Report factual errors via Issues with checkable sources. See [SECURITY.md](SECURITY.md) for security disclosures and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community guidelines.

This is an open-collaboration visualization and does not replace professional historical research or primary sources.

## License

- Code: [MIT](LICENSE)
- Original historical copy and structured content: [CC BY-SA 4.0](LICENSE-CONTENT.md)
- Classical texts and third-party material keep their original terms
