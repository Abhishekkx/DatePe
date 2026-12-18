/** Reads the "taken on" date a camera writes into a JPEG. Returns null for anything else. */
export function readTakenDate(buffer: ArrayBuffer): Date | null {
  try {
    const view = new DataView(buffer);
    if (view.getUint16(0) !== 0xffd8) return null;

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset);
      const size = view.getUint16(offset + 2);
      const isExif = marker === 0xffe1 && view.getUint32(offset + 4) === 0x45786966; // "Exif"
      if (isExif) return readTiff(view, offset + 10);
      if (marker === 0xffda || (marker & 0xff00) !== 0xff00) return null;
      offset += 2 + size;
    }
  } catch {
    // A cut-off or broken header reads past the end. No date is a normal answer.
  }
  return null;
}

function readTiff(view: DataView, start: number): Date | null {
  const little = view.getUint16(start) === 0x4949;
  const find = (directory: number, tag: number): number | null => {
    const count = view.getUint16(directory, little);
    for (let i = 0; i < count; i++) {
      const entry = directory + 2 + i * 12;
      if (view.getUint16(entry, little) === tag) return view.getUint32(entry + 8, little);
    }
    return null;
  };

  const details = find(start + view.getUint32(start + 4, little), 0x8769);
  if (details === null) return null;
  const text = find(start + details, 0x9003); // DateTimeOriginal
  if (text === null) return null;

  let value = "";
  for (let i = 0; i < 19; i++) value += String.fromCharCode(view.getUint8(start + text + i));
  const match = /^(\d{4}):(\d\d):(\d\d)/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) || date.getFullYear() < 1990 ? null : date;
}
