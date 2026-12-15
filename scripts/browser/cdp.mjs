import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

class CdpConnection {
  constructor(webSocket) {
    this.webSocket = webSocket;
    this.nextId = 1;
    this.pending = new Map();
    webSocket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      clearTimeout(pending.timeout);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    });
    const rejectPending = (reason) => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timeout);
        pending.reject(reason);
      }
      this.pending.clear();
    };
    webSocket.addEventListener("close", (event) => {
      rejectPending(new Error(`Chrome DevTools connection closed (${event.code}: ${event.reason || "no reason"}).`));
    });
    webSocket.addEventListener("error", () => {
      rejectPending(new Error("Chrome DevTools connection failed."));
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Chrome DevTools command timed out: ${method}`));
      }, 15_000);
      this.pending.set(id, { resolve, reject, timeout });
      this.webSocket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const response = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? "Browser evaluation failed.");
    }
    return response.result.value;
  }

  close() {
    this.webSocket.close();
  }
}

export async function connectPage(target) {
  const webSocket = new WebSocket(target.webSocketDebuggerUrl);
  try {
    await new Promise((resolve, reject) => {
      webSocket.addEventListener("open", resolve, { once: true });
      webSocket.addEventListener("error", () => reject(new Error("Could not connect to Chrome DevTools.")), { once: true });
    });
    const cdp = new CdpConnection(webSocket);
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");
    await cdp.send("Page.enable");
    return cdp;
  } catch (error) {
    webSocket.close();
    throw error;
  }
}

export const waitFor = async (check, label, timeout = 15_000) => {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeout) {
    try {
      if (await check()) return;
    } catch (error) {
      lastError = error;
    }
    await delay(100);
  }
  throw new Error(
    `${label} timed out.${lastError instanceof Error ? ` Last error: ${lastError.message}` : ""}`,
  );
};

export async function waitForTarget(debuggerUrl, matches, label) {
  const { port } = new URL(debuggerUrl);
  let target;
  await waitFor(async () => {
    const response = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await response.json();
    target = targets.find(matches);
    return Boolean(target?.webSocketDebuggerUrl);
  }, label);
  return target;
}

export async function setFileInput(cdp, fixturePath) {
  const documentResult = await cdp.send("DOM.getDocument", { depth: 1 });
  const inputResult = await cdp.send("DOM.querySelector", {
    nodeId: documentResult.root.nodeId,
    selector: 'input[type="file"]',
  });
  assert.ok(inputResult.nodeId, "Viewer file input was not found.");
  await cdp.send("DOM.setFileInputFiles", {
    nodeId: inputResult.nodeId,
    files: [fixturePath],
  });
}

export const dispatchMouse = (cdp, type, x, y, buttons, clickCount = 0) => cdp.send(
  "Input.dispatchMouseEvent",
  {
    type,
    x,
    y,
    button: type === "mousePressed" || type === "mouseReleased" ? "left" : "none",
    buttons,
    clickCount,
    pointerType: "mouse",
  },
);

export const dispatchWheel = (cdp, x, y, deltaX, deltaY) => cdp.send(
  "Input.dispatchMouseEvent",
  {
    type: "mouseWheel",
    x,
    y,
    deltaX,
    deltaY,
    pointerType: "mouse",
  },
);
