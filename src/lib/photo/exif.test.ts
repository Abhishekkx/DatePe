import { expect, it } from "vitest";
import { readTakenDate } from "./exif";

function jpegWithDate(text: string, little: boolean) {
  const view = new DataView(new ArrayBuffer(100));
  view.setUint16(0, 0xffd8);
  view.setUint16(2, 0xffe1);
  view.setUint16(4, 90);
  view.setUint32(6, 0x45786966);
  const t = 12;
  view.setUint16(t, little ? 0x4949 : 0x4d4d);
  view.setUint32(t + 4, 8, little);
  const entry = (dir: number, tag: number, value: number) => {
    view.setUint16(t + dir, 1, little);
    view.setUint16(t + dir + 2, tag, little);
    view.setUint32(t + dir + 10, value, little);
  };
  entry(8, 0x8769, 26);
  entry(26, 0x9003, 44);
  [...text].forEach((c, i) => view.setUint8(t + 44 + i, c.charCodeAt(0)));
  return view.buffer;
}

it.each([true, false])("reads the camera date (little endian: %s)", (little) => {
  expect(readTakenDate(jpegWithDate("2021:03:09 10:11:12", little))?.getFullYear()).toBe(2021);
});

it("returns null for files without a usable date", () => {
  expect(readTakenDate(new ArrayBuffer(0))).toBeNull();
  expect(readTakenDate(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]).buffer)).toBeNull();
  expect(readTakenDate(jpegWithDate("0000:00:00 00:00:00", true))).toBeNull();
  expect(readTakenDate(jpegWithDate("2021:03:09 10:11:12", true).slice(0, 40))).toBeNull();
});
