# Ideas

Planned, not started.

## A text's name only when someone chose it

A text sent without a name gets its first words as one, from the server or, in an
encrypted box, from the client (`defaultTextName`). That repeats the text, so the
app already hides it.

- **Change:** a text has a `name` only if sent with `Text-Name` or renamed.
  Renaming it to nothing removes the name. Files keep theirs.
- **Breaks:** opening a plain text by its automatic name.
- **Also changes:** the protocol, `k.mjs`, backups and the items already stored.
  `ksync` is still to be checked.

## A thumbnail with each image

Today an image is sent with a blur of some 25 bytes (`thumbhash`), shown until it
loads. The image itself is downloaded whole, once it comes near the screen. One
over 10 MB is not, and its card has only the blur and the name.

- **Change:** the browser makes a thumbnail and sends it with the image, sealed in
  an encrypted box.
- **Without one:** images from `curl` and older clients load as they do today.
- **To decide:** where it is stored and how it counts toward the limits. It has to
  be deleted with its image, and never be shown for limited reads.
- **Worth it** only if boxes are slow on a phone. It also changes the protocol.

## A public list of views

A page where anyone finds the views that people chose to publish, such as
a collection of links or photos. Today a view only opens for who has its link.

| Address                       | What it would be                                                       |
| ----------------------------- | ---------------------------------------------------------------------- |
| `/.views`                     | the page: each view's title, how many items it has and when it changed |
| `/.views.json?after=<cursor>` | the same as JSON, a page at a time                                     |
| `POST <ns>.publish`           | puts a view in the list, with a title. With `?off`, takes it out       |

- **Only by choice:** making a view does not publish it. _Share this box_ would have
  a _Publish_ row for each view.
- **What shows:** the view, for reading only. Never the box's name, unless the title
  says it.
- **What comes next:** the active view gets each new item, so those would be public
  too. The app has to say so, and offer to publish a frozen view instead.
- **Taking it out:** the link still works for who saved it.
- **Order:** the last to change first. The cursor is the date and the token of the
  last one shown, so that pages do not repeat when views change.
- **Empty views** leave the list, as their items expire.
- **The admin** can take any view out. A setting turns the list on, off by default,
  and another limits how many views it has.

To decide:

- **Encrypted boxes:** the link has the view's key, so publishing it gives the key to
  the server, which could then read the view's items. Either the app warns about
  it, or only plain boxes can publish.
- **Plain boxes have no owner:** whoever knows the name can publish the box, or take
  it out.
- **Abuse:** a public list attracts spam and illegal files. Someone has to look at
  what is published, before or after.
- **Several servers:** each hub knows only its own views, so the router has to join
  the lists, as it does with `/.stats.json`.
- **Search engines:** whether they may list the page.
