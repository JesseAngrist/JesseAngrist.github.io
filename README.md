# 2027

A painting behind every page, and one light. GitHub Pages turns the markdown files into pages by itself, so there is nothing to build.

## Editing the text

Each page is one markdown file. Edit it on GitHub or on your computer, and the page follows once the change is pushed.

| Page | File |
| --- | --- |
| about | `about.md` |
| now | `now.md` |
| writing | `writing.md` |
| work | `work.md` |
| talismans | `talismans.md` |
| contact | `contact.md` |

The lines between the two `---` marks are settings. Everything under them is the page.

```
---
title: Writing
nav: 2
painting: sonzondergang
---

## [Title of a piece](https://example.com)
A line on what it argues, and the date.
```

A line that starts with `##` makes a bold entry, with a link or without. Paragraphs, links, lists, quotes and images work as usual in markdown. To link to another page of the site, use `../work/`, or `work/` from the about page. If a title has a colon in it, put it in quotes.

## The talismans page

In `talismans.md`, each `##` line is a shelf and each `###` line is something on it. The part between the stars is the author, and anything under the line is your commentary, which opens when the title is clicked. The link and the commentary are both optional. Add as many shelves as you like.

```
## Books

### [Title](https://example.com) *Author*
Your commentary, in as many paragraphs as you like.
```

The paintings that take turns behind the page are the `paintings` line at the top of the file, in order. To let an entry bring its painting up, link it to the painting's name: `### [Juan de Pareja](#juan-de-pareja) *Diego Velázquez*`. The entry for the painting on show is always the selected one.

## Adding a page

Add a markdown file, such as `reading.md`, with these settings. It appears in the top bar, and its address is `/reading/`.

- `title`: the heading, and the name in the top bar. Add `label` for a different name in the bar.
- `nav`: where it goes in the bar, counting from the left. `2.5` goes between 2 and 3. Leave it out to keep a page off the bar.
- `under: about`: shows the page smaller, as part of the page to its left.
- `painting`: `ulysses`, `sonzondergang`, `keelmen`, `thanatopsis` or `juan-de-pareja`.
- `paintings: [thanatopsis, juan-de-pareja]`: several that take turns, instead of `painting`.
- `shelves: true`: turns `##` and `###` lines into shelves, as on the talismans page.
- `zoom`: how close to stand to the painting, such as `1.45`.

## How it works

To run it locally, install [Jekyll](https://jekyllrb.com/docs/) and run `jekyll serve`. `_layouts/page.html` is the frame around every page.

**Top bar.** It is the edge of a compass. You face the page you are on, and the rest lie around the horizon in the order `nav` gives them, joined end to end. `js/nav.js` spaces them out and turns the card, which can also be dragged. `PULL` and `DAMP` set how it swings.

**Paintings.** The labels shown under them are in `_data/paintings.yml`. A new painting needs a label there, an entry in `PAINTINGS` in `js/light.js`, and a background and `--sun` colour in `css/site.css`. The CSS also sets which side the words sit on and whether they are dark or light (`--ink`, matching `dark` in `PAINTINGS`).

**Light.** `js/light.js` draws the paintings. `PAINTINGS` at the top holds each light source (`sun`), where it should sit on screen (`at`) and its colour (`glow`). `TRAVEL` is the length of a transition in milliseconds. `STAY` is how long each painting stays when a page has several. They stop changing once a visitor picks one, while an entry on another shelf is open, and for visitors who ask for reduced motion. `beam: false` is for a painting with no light of its own, so no beam follows the cursor.

**Font.** `fonts/` holds the NoLoopK build of [Fantasque Sans Mono](https://github.com/belluzj/fantasque-sans) 1.8.0, which is stylistic set 1 built in.

**Text.** The painting is never blurred. The shader shifts only the paint touching the letters, and only where its tone would swallow them. `tone` and `halo` in `PAINTINGS` set how much and how far, for each painting.

**Beam.** It follows the cursor. The block that starts "Light thrown from the source" in `js/light.js` sets how wide it opens and how it dims with distance.
