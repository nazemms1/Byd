import { describe, expect, test } from "vitest";
import { decodeSupported, PIDS, type PidCommand } from "./pids";

describe("معادلات القراءات", () => {
  test.each<[PidCommand, number[], number]>([
    ["010C", [0x1a, 0xf8], 1726],
    ["010C", [0, 0], 0],
    ["010D", [0x3c], 60],
    ["0105", [0x00], -40],
    ["0105", [0x7b], 83],
    ["0142", [0x37, 0xdc], 14.3],
    ["015B", [0xff], 100],
    ["015B", [0x80], 50.196],
    ["012F", [0x33], 20],
    ["015E", [0x00, 0x50], 4],
    ["015E", [0x01, 0x0a], 13.3],
    ["0104", [0xff], 100],
    ["010F", [0x46], 30],
    ["0111", [0x33], 20],
    ["011F", [0x01, 0x00], 256],
    ["0121", [0x00, 0x0a], 10],
    ["0130", [0x34], 52],
    ["0131", [0x08, 0x5c], 2140],
    ["0146", [0x43], 27],
    ["015C", [0x84], 92],
    ["01A6", [0x00, 0x02, 0xd0, 0xb4], 18450],
  ])("%s %j = %d", (cmd, bytes, expected) => {
    expect(PIDS[cmd].decode(bytes)).toBeCloseTo(expected, 3);
  });
});

test("decodeSupported يفك المثال المرجعي BE1FA813", () => {
  const pids = decodeSupported(0x00, [0xbe, 0x1f, 0xa8, 0x13]);
  expect(pids.map((p) => p.toString(16))).toEqual(
    "1 3 4 5 6 7 c d e f 10 11 13 15 1c 1f 20".split(" "),
  );
});

test("decodeSupported يزيح الأرقام حسب المجموعة", () => {
  expect(decodeSupported(0x40, [0x40, 0, 0, 0])).toEqual([0x42]);
});
