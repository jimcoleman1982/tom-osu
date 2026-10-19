# The Family of Genesis

An interactive, zoomable family tree of the Book of Genesis: 245 people across 25 generations, from Adam and Eve to the grandsons of Jacob.

- **Move around:** drag the board, or scroll (Shift + scroll moves sideways). Arrow keys work too.
- **Zoom:** pinch, Ctrl/⌘ + scroll, the + / − buttons, or `+` / `-` keys. **Whole tree** (or `0`) fits everything on screen.
- **Read a story:** click any name card to open a short biography; click it again (or press Esc) to close it. Chips inside the card jump to parents, spouses, children and siblings.
- **Find someone:** type in the search box (`/` focuses it).
- **Share a person:** opening a card updates the URL (for example `#joseph`), so the link opens straight to them.

Women who married into another branch (Milcah, Rebekah, Leah, Rachel, Basemath) appear beside their husband and as a dashed card in their father's family; click the dashed card to jump, and the dashed gold curves show the link.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page shell |
| `css/style.css` | Styles (light and dark themes) |
| `js/app.js` | Tree layout, rendering, pan/zoom, search |
| `data/people.js` | Every person: relationships, lifespan, title, name meaning, references and biography |

No build step and no dependencies; open `index.html` directly or deploy the folder to any static host. `netlify.toml` publishes the repository root on Netlify.

## Editing the data

Each entry in `data/people.js` looks like this:

```js
{"id": "isaac", "name": "Isaac", "sex": "m", "father": "abraham", "mother": "sarah", "years": 180, "line": true,
 "title": "...", "meaning": "...", "refs": "Genesis 21–35", "bio": ["paragraph", "paragraph"]}
```

`spouseOf` places a wife beside her husband; if she also has a `father`, she is shown as a dashed link card in her father's family. The layout is computed automatically.
