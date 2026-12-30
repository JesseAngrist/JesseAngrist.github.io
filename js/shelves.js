// Turns a page's lists into shelves. In the markdown, each "##" is a shelf and
// each "###" is something on it. One shelf shows at a time, and an entry with
// commentary under it opens to show it. Without scripts it is all one long page.
function shelve(main) {
  const article = main.querySelector("article[data-shelves]");
  if (!article || article.querySelector("#shelves")) return;
  const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const moved = () => dispatchEvent(new Event("reflow"));   // js/light.js redraws the shading
  // Everything after a heading, up to the next one as important.
  const under = (head, stop) => {
    const found = [];
    for (let e = head.nextElementSibling; e && !e.matches(stop); e = e.nextElementSibling) found.push(e);
    return found;
  };

  const row = make("div", { id: "shelves" });
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", "Shelves");
  const shelves = [];
  const pick = (chosen) => {
    for (const { shelf, button } of shelves) {
      shelf.hidden = shelf !== chosen;
      button.setAttribute("aria-pressed", String(shelf === chosen));
    }
    moved();
  };

  for (const h2 of article.querySelectorAll(":scope > h2")) {
    const rest = under(h2, "h2");
    const shelf = make("section", { className: "shelf" });
    h2.before(shelf);
    shelf.append(h2, ...rest);
    for (const h3 of shelf.querySelectorAll(":scope > h3")) entry(h3, under(h3, "h3"));
    const button = make("button", { type: "button", textContent: h2.textContent.toLowerCase() });
    button.addEventListener("click", () => pick(shelf));
    row.append(button);
    shelves.push({ shelf, button });
  }
  if (!shelves.length) return;
  shelves[0].shelf.before(row);
  pick(shelves[0].shelf);

  function entry(h3, notes) {
    const link = h3.querySelector("a[href]");
    const hash = link?.getAttribute("href").match(/#(.+)/)?.[1];
    // A link such as #thanatopsis hangs that painting behind the page.
    const art = (document.body.dataset.art || "").split(" ").includes(hash) && hash;
    const hang = () => dispatchEvent(new CustomEvent("hang", { detail: art }));
    if (!notes.length) {
      if (art) link.addEventListener("click", (e) => { e.preventDefault(); hang(); });
      h3.classList.add("plain");
      return;
    }
    const details = make("details", {});
    details.setAttribute("name", "entry");                  // opening one closes the last
    h3.before(details);
    details.append(make("summary", {}, h3), make("div", { className: "notes" }, ...notes));
    details.addEventListener("toggle", moved);
    if (!link) return;
    // The title opens the commentary, so its link moves to an arrow beside it.
    const title = link.textContent;
    link.before(...link.childNodes);
    if (art) { link.remove(); details.addEventListener("toggle", () => details.open && hang()); return; }
    link.textContent = "↗";
    link.setAttribute("aria-label", "Go to " + title);
    link.className = "out";
    h3.append(" ", link);
  }
}
shelve(document.querySelector("main"));
