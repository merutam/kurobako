# Design

Paper and ink, round buttons without outlines, Zen Maru Gothic. The look comes
from mado and yami. Only the color of each kind of item is Kurobako's own. Every
value is in `src/web/app/tokens.css`.

## Where things go

| | Phone | Desktop |
| --- | --- | --- |
| actions | at the foot, by the thumb | in the left column |
| newest item | at the foot | at the top |
| top of the page | nothing to press | nothing to press |

- A panel's way out is at the left of its foot, and its main action at the right.
- On a phone on its side, the keyboard leaves little room: a panel to type in
  starts at the top, with the field first.
- What only some boxes have goes together in the menu, after the rest of the box
  and before *Theme*.

## Look

| What | Rule |
| --- | --- |
| type | the `--t-*` sizes. A page's name has 30 px |
| weight | 500 for text, 700 for titles, buttons and small labels |
| main action | one on a screen, in `--acc` |
| other actions | a soft fill, or a row with an icon |
| deleting | red, and asks again |
| size to tap | 48 px, or 40 px beside something else |
| focus | shown only to who uses the keyboard |

## Behavior

- An item shows itself, not its name: a text its words, a photo the photo.
- Each file sent is an item.
- Tapping a text copies it. A link in it opens from the item's window, or with
  Ctrl and a click.
- Holding an item selects it. While items are selected, the actions are for them.
- A send goes on after its window closes, and a bar shows how far it is.
- Beside a mouse, a button shows its key: `W` writes, `F` picks files, `O` opens
  another box. Single letters do nothing while one types or a window is open.
- An error is a page for a person and JSON for a program, with the same words.
