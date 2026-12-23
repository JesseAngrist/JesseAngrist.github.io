# 2027

Three pages, three paintings, one light. Plain HTML, CSS and JavaScript with no build step.

| Page | File | Painting |
| --- | --- | --- |
| about | `index.html` | Turner, *Ulysses Deriding Polyphemus* |
| about / now | `now/index.html` | the same, closer to the sun |
| writing | `writing/index.html` | Mesdag, *Zonsondergang* |
| work | `work/index.html` | Sedukhin, *Symphony to the Sixth Blast Furnace* |

To run it locally: `python3 -m http.server`, then open http://localhost:8000.

**Editing text.** Change what is inside `<article>` in each HTML file.

**Light.** `js/light.js` draws the paintings. `PAINTINGS` at the top holds each light source (`sun`), where it should sit on screen (`at`) and its colour (`glow`). `TRAVEL` is the length of a transition in milliseconds.

**Font.** `fonts/` holds the NoLoopK build of [Fantasque Sans Mono](https://github.com/belluzj/fantasque-sans) 1.8.0, which is stylistic set 1 built in.

**Zonsondergang A/B.** The writing page has a temporary control that switches between `sonzondergang.jpg` (A) and `sonzondergang-cool.jpg` (B). To finish: delete the `<fieldset>` in `writing/index.html` and set the default `version` in `js/light.js`. To make B stronger or weaker: `python3 tools/cool_sonzondergang.py paintings/sonzondergang.jpg paintings/sonzondergang-cool.jpg 0.75`.
