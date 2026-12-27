// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { formatBytes } from "../../client/shared/format.js";
import { Problem } from "../sources/source";

/** The longest side of a photo made smaller, tried in turn until it fits. */
const SIDES = [2560, 1920, 1280, 960];
const QUALITY = 0.82;

export const base64Of = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(new Problem("This file could not be read.", true));
    reader.readAsDataURL(file);
  });

const drawn = (image: ImageBitmap, side: number) =>
  new Promise<Blob | null>((resolve) => {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) return resolve(null);
    // A JPEG has no transparency.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(resolve, "image/jpeg", QUALITY);
  });

/**
 * The file as it is when it fits. `through` a connector little does: a larger photo is made smaller.
 * Rejects with a Problem.
 */
export const fitting = async (file: File, limit: number, through: boolean): Promise<File> => {
  if (file.size <= limit) return file;
  if (through && file.type.startsWith("image/")) {
    const image = await createImageBitmap(file).catch(() => null);
    for (const side of image ? SIDES : []) {
      const smaller = await drawn(image as ImageBitmap, side);
      if (smaller && smaller.size <= limit) {
        return new File([smaller], `${file.name.replace(/\.[^.]*$/, "")}.jpg`, {
          type: "image/jpeg",
        });
      }
    }
  }
  const larger = `${file.name} is larger than ${formatBytes(limit)}`;
  throw new Problem(
    through
      ? `${larger}, the most that goes through the connector. Send it on the site.`
      : `${larger}, the most this box takes.`,
    true,
  );
};
