# Ideas

Planned for later, not started. Both change the protocol, so they also need
`src/sdk/k.mjs`, `/k/protocol` and the other clients to follow, and a look at
whether `PROTOCOL_VERSION` (`src/domain/routing.ts`) goes up.

## Store a text's name only when someone chose it

Today a text sent without a name gets one made from its first words
(`defaultTextName`): from the server in a plain namespace, from the client in
an encrypted one. It repeats the text, so the list already hides it and shows
only chosen names.

- `name` would be there only when set with `X-Text-Name` or by renaming.
  Renaming to nothing would remove it. Files keep their required name.
- Breaks: opening a plain text by its automatic name (`/<ns>/<name>`).
- Also to adapt: `k.mjs`, which fills in the title before encrypting; backups;
  `ksync`, still to be checked; and items already stored with an automatic
  name.

## Send a thumbnail with each image

A box has only the original files to show, which is a lot to download on a
phone. Photos are fetched as they come near the screen, over the blur they were
sent with (`thumbhash`), but each one whole.

- The browser would make the thumbnail when sending and send it along, sealed
  like the image in an encrypted namespace, where the server cannot make one.
- Images from `curl` and older clients would have none: the box falls back to
  the whole file.
- To decide: where it is stored, how it counts toward the limits, and that it
  is deleted with its image and never shown for a limited read.
- Worth it only if boxes prove slow on a phone.
