# The look, and what moves

[← Features and UI behaviour](../features.md)

**The window is cards over a light.** The sidebar and the work area are two rounded cards with a gap
between them; behind them is one painted layer (`app/layout/AmbientLight.tsx`) that shifts when the
tab in front changes. The sidebar lets a little of it through. The card that holds rows does not: text
is read there all day, and a sticky header has rows passing under it. There is no backdrop blur
anywhere — it is the one effect here that would be paid for on every frame that scrolls.

Radii, the light, the accent's gradient, and every duration and easing are tokens in
`shared/theme/tokens.css`; the classes that use them are in `index.css`. A component names a class and
holds no number of its own.

## What moves

| What | How |
|---|---|
| The window opening | The command bar, the sidebar and the work area arrive from their own edges, once. |
| The tab in front, a chosen segment, a dialog's or a result's tabs | One shape slides to the new choice (`shared/ui/ActiveMarker.tsx`). It reads the choice off `aria-selected` or `aria-pressed`, so what is announced and what is drawn cannot disagree. |
| A dialog | Grows out of the control that was pressed and shrinks back into it (`shared/ui/pressOrigin.ts`); one that nobody pressed for comes up in the middle. |
| A menu, a popover | Grows out of the corner it is hung from. |
| The tree | The highlight follows the pointer; a folder's rows come in and the rows under it slide down. |
| A grid | [Three things](../grid.md#what-moves-in-it), and never the scrolling. |
| A statement running | A light goes round the edge of the tab, beside the [busy strip](script.md) rather than instead of it. |
| The theme | The new one opens as a circle from whatever was pressed (`shared/theme/revealTheme.ts`). |

## The rules

- **Nothing waits for a movement.** A selection, a focus or a tab has already changed when its
  movement starts, so a reader who types or presses again is never early.
- **Nothing moves in a window nobody is using**, apart from what says a statement is running.
- **What leaves is quicker than what arrives.**
- **Only `transform`, `translate`, `scale` and `opacity` are animated**, which the compositor does
  without laying out or painting the page again. The two exceptions are a marker's width and the colour
  of a cell that has just been saved.
- A row of a virtual list is *placed* by an inline `transform`, so anything that moves one uses
  `translate` instead. An animation of `transform` there would throw every row to the top of the list.
- **A dialog on its way out draws what it last held** (`Dialog`), because most call sites have dropped
  what it was about by then.

## Turning it off

**Options → General → Animations** is `System`, `On` or `Off`. `System` follows the operating system's
own setting, and Windows asks for reduced motion on behalf of everybody who turned its animation
effects off — so `On` is how a reader has them here alone. `applyMotion` writes the answer to
`data-motion` on the root element, which is the one thing the stylesheet and `isMoving` read; nothing
else may ask `prefers-reduced-motion`. Off, every duration is multiplied by nought. What says *work is
going on* [never stands still](../frontend.md) either way.
