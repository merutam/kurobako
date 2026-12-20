// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/**
 * The browser's own input: drag and drop work without a script. As a zone, it
 * lies unseen over a "Drop files here" area, so a drop anywhere on it lands
 * in the input; what was picked shows in the page's own list.
 */
export const FileField = ({
  id,
  name,
  labelledBy,
  describedBy,
  accept,
  multiple = false,
  zone = false,
}: {
  id: string;
  name?: string;
  labelledBy: string;
  describedBy: string;
  accept?: string;
  multiple?: boolean;
  zone?: boolean;
}) => {
  const input = (
    <input
      id={id}
      class="file-drop"
      name={name}
      type="file"
      multiple={multiple}
      accept={accept}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      required
    />
  );
  return zone ? (
    <div class="drop-zone">
      {input}
      <span class="drop-zone-text" aria-hidden="true">
        Drop files here, or <span class="drop-zone-choose">choose</span>
      </span>
    </div>
  ) : (
    input
  );
};
