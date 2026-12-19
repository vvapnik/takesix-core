# takesix format 1.3

A takesix document describes a diagram as a tree of **blocks**. One screen
shows one level of the tree, and **a level never holds more than 6 blocks**.
Opening a block shows its children, again at most 6, or, for a block with
text instead of children, that text. **Links** connect blocks of one level.

The format is plain JSON. A machine-readable definition lives in
[`schema/takesix-1.3.schema.json`](schema/takesix-1.3.schema.json). Some rules
cannot be expressed in JSON Schema (unique ids, link endpoints, journey step
targets, blocks that overlap); those are
listed below and checked by `validateDocument()` in `@takesix/core`.

## Example

```json
{
  "$schema": "https://takesix.vapnik.de/schema/takesix-1.3.schema.json",
  "takesix": "1.1",
  "title": "Online shop",
  "blocks": [
    { "id": "web", "at": "A1:C1", "icon": "🖥", "title": "Web app", "description": "React SPA" },
    {
      "id": "api",
      "at": "D1:F1",
      "title": "API",
      "description": "Public HTTP API",
      "children": [
        { "id": "auth", "at": "A1:B1", "title": "Auth" },
        { "id": "orders", "at": "C1:F1", "title": "Orders", "details": "Handles **checkout** and refunds." }
      ]
    },
    { "id": "db", "at": "A2:F2", "title": "Database" }
  ],
  "links": [
    { "id": "l1", "from": "web", "to": "api", "label": "REST" },
    { "id": "l2", "from": "api", "to": "db", "label": "SQL" }
  ]
}
```

## Document

| Field | Type | Required | Meaning |
|---|---|---|---|
| `takesix` | string | yes | Format version, `"1.3"`. |
| `title` | string | yes | Non-empty. |
| `blocks` | Block[] | yes | Top level, at most 6. |
| `links` | Link[] | | All links of the document. |
| `journeys` | Journey[] | | Guided tours, see [Journeys](#journeys). |
| `description` | string | | |
| `meta` | object | | Extension data, see below. |
| `$schema` | string | | Schema URL for editors. |

## Block

| Field | Type | Required | Meaning |
|---|---|---|---|
| `id` | string | yes | Non-empty, unique across the whole document. |
| `title` | string | yes | Non-empty. Shown on the card. |
| `at` | string | yes | Place on the level's grid: `"B3"` or `"A1:C2"`, see [Grid](#grid). |
| `description` | string | | Short plain text shown on the card and in the header of the opened block. |
| `details` | string | | Long Markdown text the block opens into. Never together with `children`. |
| `icon` | string | | An emoji, a single character, or an inline SVG drawing (`"<svg viewBox=…>…</svg>"`). The SVG is shown as an image: no scripts, no external files. |
| `figure` | string | | A drawing that fills the card: one inline SVG, see [Figures](#figures). Since 1.3. |
| `shape` | string | | Flowchart symbol, see [Flowcharts](#flowcharts). Defaults to `"process"`, a plain card. |
| `tone` | string | | Colour by meaning, or a colour of your own; see [Tone](#tone). Defaults to `"neutral"`. Since 1.1. |
| `children` | Block[] | | At most 6. Never together with `details`. |
| `meta` | object | | Extension data. |

**A block opens into blocks or into text.** A block with `children` opens
into a screen of child blocks; a block with `details` opens into a screen
that reads its text, with the block's `title` and `description` on top. A
block has one or the other (or neither), never both: text about a whole
level would compete with the blocks below it. Where such text seems needed:

- drop text that only introduces the children: the header and the cards
  already say it;
- put a one-line introduction into `description`;
- move real content into a child block of its own, named for what it says
  (e.g. "Constraints"), with the text in its `details`, or into the `details`
  of the children it is about;
- when the children are small, remove them and fold what they say into the
  block's `details`.

`details` is a small Markdown subset: headings, paragraphs, `-` and `1.`
lists, `code`, **bold**, *italic*, fenced code and `https` links.

### Videos and pictures

A line of `details` that holds only `![caption](url)` shows a video, a
picture or a video player across the width of the text, with the caption
under it. The document holds the link, never the file. What it shows depends
on the URL:

| URL | Shows |
|---|---|
| a path ending in `.mp4`, `.m4v`, `.webm`, `.ogv` or `.mov` | a video with player controls |
| a path ending in `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif` or `.svg` | a picture |
| a YouTube, Vimeo or Loom video page | that site's player (YouTube without cookies) |
| `data:video/…;base64,…` or `data:image/…;base64,…` | the video or picture inside the URL |

The path is either an `https:` URL or **relative to the document**: a path
like `./media/demo.mp4` loads from the folder of the `.takesix.json` file, so
a diagram and its media travel together in a repository or a docs folder. A
path with spaces goes in angle brackets: `![Demo](<media/my demo.mp4>)`.
Other schemes (`http:`, `javascript:`, `file:`…) show nothing. A line inside
other text or inside a code block stays text.

```markdown
Assembly takes four minutes:

![Assembly, top view](./media/assembly.mp4)
```

Readers show a line whose media cannot load as a short note with a link
instead of an empty player. `takesix build` copies relative media next to
the HTML page it writes, or puts them into it with `--inline-media`.

### Figures

`figure` is a drawing in place of the card's text: a device, a floor plan, a
screen, a small chart, a map. It is one inline SVG,
`"<svg viewBox='0 0 320 180'>…</svg>"`, and fills a block of any size,
keeping its proportions (`icon` stays the small mark beside a title; a block
may have both, and then the icon shows where the block's title does: in the
caption and in the header of the opened block).

- The card shows the drawing with one line under it: the block's `title`,
  as much of its `description` as fits, and what the block opens into. A
  block one column wide or one row tall shows the drawing alone, its title
  and description in the tooltip.
- The block opens like any other, into its `children` or `details`.
- A block with a `figure` is drawn as a plain card, also when it has a
  `shape`.

The SVG is shown as an image, so it is strict XML and holds everything it
shows. A `figure` is an error when it:

- is not one `<svg>` element with a `viewBox` of four numbers (`xmlns` may
  be left out);
- is not well-formed XML: a tag left open, an attribute without quotes, a
  bare `&` or an HTML entity such as `&nbsp;`. An image with such a mistake
  shows nothing;
- has `<script>`, an event handler (`onclick`, `onload`…) or an address
  outside the drawing: `href`, `url(…)` and `@import` may point only to
  `#ids` inside it and to `data:` pictures;
- is longer than 16,384 characters.

`currentColor` is black in an image. For a drawing that follows the viewer's
light and dark theme use a `<style>` with `@media (prefers-color-scheme: dark)`
inside it, or colours that read on both.

**Ids are permanent.** Links, comments and collaborative editing refer to
blocks by id, so tools must never rename or reuse an id. Any non-empty string
works; short readable slugs (`"orders-db"`) are easiest to hand-edit.

## Link

| Field | Type | Required | Meaning |
|---|---|---|---|
| `from` | string | yes | Id of a block. |
| `to` | string | yes | Id of another block. |
| `id` | string | | Unique among links. Editors always set it. |
| `label` | string | | Short text drawn on the arrow. |
| `description` | string | | Longer explanation. |
| `direction` | `"forward"` \| `"both"` \| `"none"` | | Defaults to `"forward"` (from → to). |
| `style` | `"solid"` \| `"dashed"` \| `"dotted"` | | How the line is drawn. Defaults to `"solid"`. |
| `meta` | object | | Extension data. |

### How links appear on screen

A link is drawn on the screen of a level when both its blocks are on that
level, children of the same parent. Several links between the same two blocks
merge into one arrow, and opposite one-way links into a two-way arrow; the
arrow keeps the links' style when they all share it and is solid otherwise.

A link between blocks of different levels is never drawn. It is allowed in
files (validators warn about it) but editors do not create such links: link
the blocks that contain the two ends, on the level they share. Pointing from
a block to something deeper will be the job of links to a block (planned).

## Grid

Every level is laid out on its own grid of **6 columns and 6 rows**. Columns
are named `A`–`F` left to right, rows `1`–`6` top to bottom, like a
spreadsheet. Each block says which cells it covers with `at`:

- one cell: `"B3"`;
- a rectangle, top-left and bottom-right corners included: `"A1:C2"`
  (three columns wide, two rows tall).

Blocks of one level must not overlap; cells nobody covers stay empty. The grid
is the only way to place blocks: the order of the `blocks` and `children`
arrays means nothing. Text versions, screen readers and keyboard navigation
read a level row by row, left to right, by the top-left cell of each block;
editors keep the arrays in that order so files read the same way.

```
     A    B    C    D    E    F
1  [ web          ][ api          ]     web  "A1:C1"   api "D1:F1"
2  [ db                           ]     db   "A2:F2"
```

Common shapes: a list is six full-width rows (`"A1:F1"` … `"A6:F6"`), tiles
are three blocks per row (`"A1:B1"`, `"C1:D1"`, `"E1:F1"`), and a main block
with helpers is one tall block beside a column of small ones (`"A1:D3"`,
`"E1:F1"`, `"E2:F2"`, `"E3:F3"`).

Viewers keep all 6 columns and all 6 rows at equal size, so a block's width
and height are always the share of the screen it asks for, and blocks stay
where they are placed: a level can sit in the middle of the screen. An empty
row or column is a deliberate gap. On narrow screens viewers may make rows
as tall as their content and shrink empty columns and rows.

Arrows are drawn straight between blocks that share a row or a column, and
from side to side between blocks that share neither (a branch of a tree), so
place linked blocks next to each other. A straight arrow with a block in its
way goes around it: below the blocks between two blocks of a row, beside the
blocks between two blocks of a column (the way back of a loop), on the side
with fewer blocks; viewers keep room for it beside the outer columns. Small
blocks with empty cells between them leave room for branching arrows and their
labels. `lintLayout()` in `@takesix/core`
warns when an arrow runs through a third block or two arrows cross.

## Validation rules

Errors (the document is rejected):

- missing required field (including `at`), wrong type, empty `id` or `title`;
- `at` that is not a cell or range of the 6×6 grid, or whose second corner
  comes before the first (`"C2:A1"`);
- two blocks of one level covering the same cell;
- a block with both `children` and `details`;
- more than 6 blocks on one level;
- duplicate block id, duplicate link id, duplicate journey id;
- link endpoint or journey step `in`/`at` that is not a block id;
- journey step with both `in` and `at`; `duration` that is not a positive
  number;
- link from a block to itself;
- `direction`, `style`, `shape` or `tone` that is not a string;
- `figure` that cannot be shown (see [Figures](#figures));
- version with a major number other than `1`.

Warnings (the document is accepted):

- unknown field (likely a typo; use `meta` for extension data);
- unknown `direction`, `style`, `shape` or `tone` value, e.g. one added in a later
  1.x, or a `tone` colour that is not `#RGB` or `#RRGGBB`: readers draw it
  as the default (`forward`, `solid`, `process`, `neutral`) and editors keep
  the original value;
- link between blocks of different levels: it is never drawn (see above);
- a media line in `details` that shows nothing: a URL that is not `https:`,
  relative or a `data:` video or picture, or one that is neither a video, a
  picture nor a video site (see [Videos and pictures](#videos-and-pictures));
- flowchart advice (see [Flowcharts](#flowcharts)): a `decision` without 2–3
  exits on its level, or with an exit that has no `label`; more than one
  start on a level (a `terminator` no link leads into).

The JSON Schema is stricter than `validateDocument()` about unknown fields
and unknown `direction`, `style`, `shape` and `tone` values: it rejects them, which
helps catch typos when a document is generated. Readers should rely on
`validateDocument()`, not on the schema, to decide whether to open a document.

## Flowcharts

Blocks of an algorithm take the symbol of what they do with `shape`, and the
arrows between them show the order. The symbols follow ISO 5807:1985, known
in Russia as ГОСТ 19.701-90 and in Germany close to DIN 66001:1983, but only
the most common ones, with the deviations listed below; takesix does not
claim conformance. The table was drawn up from ГОСТ 19.701-90 and open
descriptions of the other two.

| `shape` | Drawn as | ISO 5807 | ГОСТ 19.701-90 | DIN 66001 | Use for |
|---|---|---|---|---|---|
| `process` (default) | rectangle | Process | Процесс | Operation | a step that does something |
| `terminator` | rounded ends | Terminator | Терминатор | Grenzstelle | start and end |
| `decision` | diamond | Decision | Решение | Verzweigung | a condition; label each exit |
| `io` | parallelogram | Data | Данные | Ein-/Ausgabe | data in or out |
| `subprocess` | rectangle with double sides | Predefined process | Предопределённый процесс | Unterprogramm | a step described elsewhere: give it `children` |
| `loop-start` | corners cut at the top | Loop limit | Граница цикла | Schleifenbegrenzung | the beginning of a loop |
| `loop-end` | corners cut at the bottom | Loop limit | Граница цикла | Schleifenbegrenzung | the end of the same loop |

| `style` | ISO 5807 | ГОСТ 19.701-90 | Use for |
|---|---|---|---|
| `solid` (default) | Line | Линия | the flow from step to step |
| `dashed` | Dashed line | Пунктирная линия | an alternative or optional relation, a comment |
| `dotted` | — | — | anything else to set apart; a takesix extension |

Exits of a `decision` are its outgoing links, each with a `label` saying when
it is taken: `"yes"` and `"no"`, or three for a comparison. A loop is either
a `decision` with an arrow back up, or a pair of `loop-start` and `loop-end`
on one level with the body between them; name the loop and its condition in
the titles, like "Each order" … "Next order".

Deviations from ISO 5807:

- every arrow has a head, also when the flow goes down or to the right;
- a level holds at most 6 blocks: a long algorithm is split into
  `subprocess` blocks that open into their steps, not into pages joined by
  connectors;
- symbols fill their grid cells, their proportions are not the standard's;
- links between levels are not drawn, so a flow enters and leaves a
  `subprocess` on the level where it stands;
- `dotted` lines and the colour of a block (`tone`) are takesix additions.

`document`, `database` and `connector` may follow in a later minor version.

## Tone

`tone` colours a block by what it means, so a reader sees at a glance which
blocks stand out and why. Viewers turn it into a light fill and a border in
the colours of their theme, light or dark; the text keeps the theme's colours.

| `tone` | Use for |
|---|---|
| `neutral` (default) | everything else: most blocks |
| `accent` | the main point, the block to look at first |
| `success` | done, healthy, the happy path |
| `warning` | at risk, needs attention, in progress |
| `danger` | broken, an error, a dead end |

A colour of your own is a hex string, `"#RGB"` or `"#RRGGBB"` (e.g.
`"#7a5af8"`), for categories the names do not cover, like teams or domains.
Viewers derive the fill and the border from it the same way, so it stays
readable in both themes. Colour carries meaning only together with the text:
say it in the title or the description too, for readers who do not tell the
colours apart. Use few tones on one level; when every block is coloured,
none stands out.

## Journeys

A journey is a guided tour: screens of the diagram shown one after another,
like slides. A viewer moves between them the way a reader would, up to the
level two screens share and down again, so the reader keeps their bearings.
A document may hold several journeys, e.g. one for newcomers and one for
reviewers.

```json
"journeys": [
  {
    "id": "checkout",
    "title": "How an order is placed",
    "steps": [
      { "label": "The whole shop" },
      { "at": "web", "label": "The customer starts in the web app" },
      { "in": "api", "label": "The API", "duration": 8 },
      { "in": "orders", "notes": "Mention **refunds** here." }
    ]
  }
]
```

| Journey field | Type | Required | Meaning |
|---|---|---|---|
| `id` | string | yes | Non-empty, unique among the journeys. Links point at it. |
| `title` | string | yes | Non-empty. |
| `steps` | Step[] | yes | The screens, in order. May be empty while the journey is being made. |
| `description` | string | | |
| `meta` | object | | Extension data. |

| Step field | Type | Required | Meaning |
|---|---|---|---|
| `in` | string | | Id of a block: the step shows the screen inside it. |
| `at` | string | | Id of a block: the step shows its level with the block highlighted. |
| `label` | string | | Short caption shown with the step. |
| `duration` | number | | Seconds the step stays on screen while the journey plays; viewers pick a default (6 in `@takesix/react`). |
| `notes` | string | | Markdown to accompany the step, like speaker notes. Viewers need not show it. |
| `meta` | object | | Extension data. |

`in` and `at` mean the same as in a [screen address](#screen-addresses): a
step has at most one of them, and a step with neither shows the top level.
`in` on a block that opens into nothing reads as `at`.

## Screen addresses

A viewer can point at one screen of a diagram with a URL fragment. The
address is a block id, so it keeps working when the block moves:

| Fragment | Shows |
|---|---|
| `#in=<id>` | the screen inside the block |
| `#at=<id>` | the level the block lies on, with the block highlighted |
| none | the top level |

The id is percent-encoded. The address can share the fragment with other
keys, joined with `&`, e.g. `#takesix=<data>&in=orders`. An unknown id shows
the top level; `in` on a block that opens into nothing reads as `at`.

A step of a [journey](#journeys) is addressed with `#journey=<id>&step=<n>`,
`n` counting from 1. It can come with `in` or `at`: then the reader has
looked around during the journey, and that screen is shown, with the journey
still at step `n`. Alone, it shows the step's screen. An unknown journey is
ignored; a step number out of range shows the nearest step.

## Extension data

Put tool-specific data in `meta` on the document, a block, a link, a journey
or a step. Tools
must keep `meta` they do not understand. Prefix keys with your tool name to
avoid clashes, e.g. `{ "meta": { "confluence.pageId": "123" } }`.

## Versioning

`takesix` is `"<major>.<minor>"`. A minor release only adds optional fields
and new values of `direction`, `style`, `shape` and `tone`, so a 1.0 reader can
open a 1.x document (it will warn about the new fields and values).

| Version | Adds |
|---|---|
| 1.3 | `figure` on blocks |
| 1.2 | `journeys` |
| 1.1 | `tone` on blocks |
| 1.0 | the first release |
A new major version means a breaking change; readers reject majors they do not
know.
