# 2027

Three pages, three paintings, one light. Plain HTML, CSS and JavaScript with no build step.

| Page | File | Painting |
| --- | --- | --- |
| about | `index.html` | Turner, *Ulysses Deriding Polyphemus* |
| about / now | `now/index.html` | the same, closer to the sun |
| writing | `writing/index.html` | Mesdag, *Zonsondergang* |
| work | `work/index.html` | Turner, *Keelmen Heaving in Coals by Moonlight* |

To run it locally: `python3 -m http.server`, then open http://localhost:8000.

**Editing text.** Change what is inside `<article>` in each HTML file.

**Light.** `js/light.js` draws the paintings. `PAINTINGS` at the top holds each light source (`sun`), where it should sit on screen (`at`) and its colour (`glow`). `TRAVEL` is the length of a transition in milliseconds.

**Font.** `fonts/` holds the NoLoopK build of [Fantasque Sans Mono](https://github.com/belluzj/fantasque-sans) 1.8.0, which is stylistic set 1 built in.

**Text.** The painting is never blurred. The shader shifts only the paint touching the letters, and only where its tone would swallow them. `tone` and `halo` in `PAINTINGS` set how much and how far, for each painting.

**Beam.** It follows the cursor. The block that starts "Light thrown from the source" in `js/light.js` sets how wide it opens and how it dims with distance.

**Links.** The X, LinkedIn and Substack icons are in the `<footer>` of each HTML file. Their marks come from [Simple Icons](https://simpleicons.org) (CC0).
