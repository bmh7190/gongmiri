import { describe, expect, it } from "vitest";
import { formatFileSize } from "./format";

describe("localized formatting", () => {
  it("formats file sizes with a compact unit", () => {
    expect(formatFileSize(78_951_145, "en")).toBe("75.3 MB");
    expect(formatFileSize(0, "ko")).toBe("0 B");
  });
});
