# Lantai · Four Millennia of Chinese History on One Timeline

[![CI](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml/badge.svg)](https://github.com/0xenzyme/lantai/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/Code-MIT-blue)](LICENSE)
[![Content: CC BY-SA 4.0](https://img.shields.io/badge/Content-CC%20BY--SA%204.0-orange)](LICENSE-CONTENT.md)

**3,706 historical figures · 804 events · 106 thematic collections · 149 historical cities · 2070 BCE — 1949 CE**, aligned on a single zoomable, searchable timeline.
Lifelines of people sit next to wars, institutions, cities, and classical works — drag Li Bai next to the An Lushan Rebellion and history becomes a web.

> **Try it live: <https://lantai.0xenzyme.dev>**
> Pure static site, no login required. 中文说明见 [README.md](README.md)。

![Li Bai aligned with the wars and events of his time](.github/assets/timeline-tang.jpg)

## Highlights

- **Panoramic timeline canvas**: people and events share one axis; selecting any entry drops a gold year line across everything alive at that moment. Density upgrades automatically as you zoom, and every viewport, chapter, and selection is a shareable deep link.
- **"That Year" & Comparison Desk**: jump to any BCE/CE year or reign title (570 reign titles indexed) to see concurrent rulers, ongoing events, and living figures with exact ages; compare 2–8 figures side by side with lifespan overlaps, same-age milestones, shared events, and shortest verified relation paths.
- **106 thematic collections & history-vs-folklore notes**: curated cohorts across politics, 32 prominent-family clans, warfare, literature, and travel routes, labeled by provenance (`roster` / `traditional` / `curated`), with side-by-side "standard history vs. romance/variant" comparisons, timelines, and works views.
- **"One City, A Thousand Years"**: 149 structured historical places linking ancient and modern names, chronologically aggregating each city's major events and notable figures, each with a latitude/longitude-projected sketch map.
- **Institutions, guided paths & intent search**: 29 institutional concepts, 21 structured reading paths, 1,500 works, and 9,242 verified relation edges, surfaced via ⌘K intent search across years, reign titles, ancient/modern places, concepts, and people.
- **Local-first Study & high-density share cards**: browser-local bookmarks, saved comparisons, and reading progress (`localStorage` with JSON import/export and graceful incognito fallback); export timelines as PNG / true vector SVG plus 4 high-density share cards (That Year, Comparison, Collection map, History-vs-variant).
- **Four-tier dating confidence & primary-source verification**: every life and event date preserves `exact` / `approx` / `disputed` / `unknown` provenance with notes verified against classical chronicles.

![Tang overview: hundreds of lifelines on one axis](.github/assets/timeline-overview.jpg)

![Zoom, pan and selection demo](.github/assets/timeline-demo.webm)

## Engineering notes

- **Canvas timeline engine**: [d3-zoom](https://d3js.org/d3-zoom) gestures with a custom lane layout; 4,000+ entries stay smooth across four millennia.
- **Canvas accessibility**: a DOM entity list stays in sync with the viewport for keyboard and screen-reader traversal; the primary mobile path works at 375px width with 44px touch targets.
- **Lean boot & static prerendering**: the boot path loads lean indexes and fetches details on demand; build-time prerendering outputs all index pages, 26 eras, 149 places, 29 concepts, 106 collections, 21 guided paths, and `sitemap.xml`.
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
