import { spawn } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const findPlaywrightChromium = () => {
  const root = path.join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
  if (!existsSync(root)) return null;
  const versions = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("chromium-"))
    .map((entry) => entry.name)
    .sort()
    .reverse();
  for (const version of versions) {
    const executable = path.join(root, version, "chrome-win64/chrome.exe");
    if (existsSync(executable)) return executable;
  }
  return null;
};

const findChromeExecutable = () => {
  const playwrightChromium = process.platform === "win32" ? findPlaywrightChromium() : null;
  const candidates = process.platform === "win32"
    ? [
        process.env.CHROME_BIN,
        playwrightChromium,
        path.join(process.env.PROGRAMFILES ?? "", "Google/Chrome/Application/chrome.exe"),
        path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Google/Chrome/Application/chrome.exe"),
        path.join(process.env.LOCALAPPDATA ?? "", "Google/Chrome/Application/chrome.exe"),
        path.join(process.env["PROGRAMFILES(X86)"] ?? "", "Microsoft/Edge/Application/msedge.exe"),
        path.join(process.env.PROGRAMFILES ?? "", "Microsoft/Edge/Application/msedge.exe"),
      ]
    : process.platform === "darwin"
      ? [process.env.CHROME_BIN, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
      : [
          process.env.CHROME_BIN,
          "/usr/bin/google-chrome",
          "/usr/bin/google-chrome-stable",
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
        ];
  const executable = candidates.find((candidate) => candidate && existsSync(candidate));
  if (!executable) throw new Error("Chrome for Testing or Chromium executable was not found.");
  return executable;
};

export function chromeArguments(fixture, platform = process.platform, ci = process.env.CI) {
  const { extensionDir, temporaryDir, viewerUrl } = fixture;
  return [
    "--headless=new",
    ...(platform === "darwin" ? ["--use-mock-keychain"] : []),
    ...(platform === "linux" && ci === "true" ? ["--no-sandbox"] : []),
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-allow-origins=*",
    "--remote-debugging-port=0",
    "--window-size=800,600",
    "--window-position=-32000,-32000",
    `--disable-extensions-except=${extensionDir}`,
    `--load-extension=${extensionDir}`,
    `--user-data-dir=${path.join(temporaryDir, "chrome-profile")}`,
    viewerUrl,
  ];
}

function waitForDebuggerUrl(chrome) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => {
      reject(new Error(`Chrome DevTools endpoint timed out.\n${output}`));
    }, 15_000);
    const onExit = code => {
      clearTimeout(timeout);
      reject(new Error(`Chrome exited before DevTools started (code ${code}).\n${output}`));
    };
    const onData = (chunk) => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)\s/);
      if (!match) return;
      chrome.stderr.off("data", onData);
      chrome.off("exit", onExit);
      clearTimeout(timeout);
      resolve(match[1]);
    };
    chrome.stderr.setEncoding("utf8");
    chrome.stderr.on("data", onData);
    chrome.once("error", error => {
      clearTimeout(timeout);
      reject(error);
    });
    chrome.once("exit", onExit);
  });
}

async function stopChrome(chrome) {
  if (!chrome.pid || chrome.exitCode !== null || chrome.signalCode !== null) return;
  const exited = new Promise(resolve => chrome.once("exit", resolve));
  const forceStop = setTimeout(() => chrome.kill("SIGKILL"), 2_000);
  try {
    chrome.kill();
    await exited;
  } finally {
    clearTimeout(forceStop);
  }
}

export async function withChrome(fixture, check) {
  const args = chromeArguments(fixture);
  const chrome = spawn(findChromeExecutable(), args, {
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  try {
    const debuggerUrl = await waitForDebuggerUrl(chrome);
    return await check(debuggerUrl);
  } finally {
    await stopChrome(chrome);
  }
}
