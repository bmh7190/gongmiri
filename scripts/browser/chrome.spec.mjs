import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import path from "node:path";
import { PassThrough } from "node:stream";
import { expect, it, vi } from "vitest";
import { chromeArguments, withChrome } from "./chrome.mjs";

vi.mock("node:child_process", () => ({ spawn: vi.fn() }));

const fixture = {
  extensionDir: path.resolve("dist"),
  temporaryDir: path.resolve("temporary test directory"),
  viewerUrl: "chrome-extension://example/extension/viewer.html",
};

it.each([
  ["darwin", "false", true, false],
  ["darwin", "true", true, false],
  ["win32", "true", false, false],
  ["linux", "false", false, false],
  ["linux", "true", false, true],
])("preserves Chrome options on %s with CI=%s", (platform, ci, mockKeychain, noSandbox) => {
  const args = chromeArguments(fixture, platform, ci);
  expect(args.includes("--use-mock-keychain")).toBe(mockKeychain);
  expect(args.includes("--no-sandbox")).toBe(noSandbox);
  expect(args.filter(arg => arg.startsWith("--user-data-dir="))).toEqual([
    `--user-data-dir=${path.join(fixture.temporaryDir, "chrome-profile")}`,
  ]);
  expect(args).toContain(`--load-extension=${fixture.extensionDir}`);
  expect(args).toContain(`--disable-extensions-except=${fixture.extensionDir}`);
  expect(args.at(-1)).toBe(fixture.viewerUrl);
});

it("stops the test browser and preserves the original error when a check fails", async () => {
  const chrome = Object.assign(new EventEmitter(), {
    pid: 1,
    exitCode: null,
    signalCode: null,
    stderr: new PassThrough(),
    kill: vi.fn(() => chrome.emit("exit", 0)),
  });
  spawn.mockReturnValueOnce(chrome);
  vi.stubEnv("CHROME_BIN", process.execPath);
  const failure = new Error("Failed browser assertion");
  try {
    const result = withChrome(fixture, async () => { throw failure; });
    chrome.stderr.write("DevTools listening on ws://127.0.0.1:1234/test\n");
    await expect(result).rejects.toBe(failure);
    expect(spawn.mock.calls[0][1]).toEqual(chromeArguments(fixture, process.platform, process.env.CI));
    expect(chrome.kill).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllEnvs();
  }
});
