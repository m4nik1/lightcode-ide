import { expect, test } from "vitest";
import { relativeTime } from "./relativeTime";

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

test.each([
  [-5_000, "now"],
  [0, "now"],
  [minute - 1, "now"],
  [minute, "1m"],
  [hour - 1, "59m"],
  [hour, "1h"],
  [day - 1, "23h"],
  [day, "1d"],
  [7 * day, "1w"],
  [364 * day, "52w"],
  [365 * day, "1y"],
])("%i ms ago reads %s", (elapsed, label) => {
  const now = 1_800_000_000_000;
  expect(relativeTime(now - elapsed, now)).toBe(label);
});
