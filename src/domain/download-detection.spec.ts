import { describe, expect, it } from "vitest";
import { fileNameFromPath, isZipDownloadCandidate } from "./download-detection";

describe("download detection", () => {
  it("accepts ZIP filenames and strips local paths without exposing them", () => {
    expect(isZipDownloadCandidate("C:\\Downloads\\sample.ZIP")).toBe(true);
    expect(isZipDownloadCandidate("report.pdf", "https://example.test/data.zip?token=hidden"))
      .toBe(true);
    expect(isZipDownloadCandidate("report.pdf")).toBe(false);
    expect(fileNameFromPath("C:\\Downloads\\sample.zip")).toBe("sample.zip");
  });
});
