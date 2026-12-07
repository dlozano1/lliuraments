---
name: project-design
description: Visual and interaction design rules for the pages of this app (structure, styles, tables, states, density, controls, accessibility, mobile layout). Use it when writing or changing any HTML or CSS in webs/.
---

# Page design rules

The pages must look like a finished product, not a prototype.

## Structure

- Semantic HTML: a `header` with the app name in an `h1`, a `main`, one `section` with its own `h2` per block, and a `footer`.
- The `html` element carries `lang="ca"`.
- The `head` contains `meta charset`, `meta viewport` and a descriptive `title`.

## Styles

- All styles live in `webs/styles.css`. No `style` attributes in the HTML and no styles set from JavaScript.
- Colors, spacing and radii are defined once as CSS custom properties on `:root`.
- One font family only: the system font stack, with a base font size of 16px or more.
- Content is centered with a max width of 1280px. Each block is a card: white background, soft border, rounded corners, on a light-gray page background.

## Tables

- Header cells use `th` with `scope="col"`; the name of each row is a `th` with `scope="row"`.
- Rows are separated by a thin line; cells have enough padding.
- Every data cell carries a `data-label` attribute with its column title, used on mobile.

## States

- States are shown as badges: label text plus a soft background color — green for Lliurat (done), amber for Tard (late), gray for Pendent (pending).
- Color is never the only cue: the text is always present.

## Density (from 700px wide up)

- The main table is the centerpiece of the page and must be compact.
- Each row has a single line of content and is no taller than 56px.
- Inside a cell, the state and the date sit side by side, never stacked; the date is small text.
- Actions (Edit, Delete) are small text-only buttons with no background and no border. In a student row they sit next to the name, on the same line.
- A practice header is narrow: the column has a max width of 200px (`max-width`), the title may wrap onto two lines (`white-space: normal`), and below it, on one line of small text, come the date, the days and the actions.
- The student-name column is no wider than 280px.
- With three practices plus the summary columns, the whole table fits in a 1280px window without horizontal scrolling.
- The first column stays fixed (`position: sticky`) when the table scrolls horizontally.

## Page order

- The table comes first; the forms for adding entries come last, at the bottom.

## Controls

- Everything clickable is a `button` element with visible text.
- Every form field has its own `label`.
- Delete buttons are visually distinct from the other buttons.
- Every action gives visible feedback: the table updates, and on failure a clear message appears.

## Accessibility

- AA text contrast.
- Visible focus on interactive elements.
- Nothing depends on the mouse alone.

## Mobile (below 700px wide)

- Inside a `@media (max-width: 699px)` query, and with CSS only (no HTML changes), the main table stops being a grid and becomes one card per student.
- `table`, `tbody`, `tr` and `td` become `display: block`.
- Each `tbody` row is a card: border, radius, margin.
- The name cell takes the full width at the top of the card, with the full name readable (never truncated or hidden) and its actions below or beside it; it is not sticky here.
- Each data cell is one line of the card: on the left, the column title, taken from `data-label` with `::before` and `content: attr(data-label)`; on the right, the cell content.
- The label takes at least half the line width and is never broken mid-word (no `word-break: break-all`).
- The table header is still visible: each practice `th` is a block with the title, the date and the actions stacked vertically, before the cards. The other header `th` elements (the corner one and the summary columns) are hidden; on mobile only the practice headers show.
- The footer row shows as one more card.
- The page never scrolls horizontally at any width from 360px up: no element is wider than the viewport.

## Responsive

- The page must look right from 360px wide up to desktop.

## Messages

- While data loads, when loading or saving fails, and when a list is empty, the page shows a clear message in Catalan.
