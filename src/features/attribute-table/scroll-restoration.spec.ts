import { afterEach, expect, it, vi } from "vitest";
import { createScrollRestorer } from "./scroll-restoration";

function mockFrames() {
  const pending = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("window", {
    requestAnimationFrame(callback: FrameRequestCallback) {
      pending.set(++id, callback);
      return id;
    },
    cancelAnimationFrame: (frame: number) => pending.delete(frame),
  });
  return () => {
    const callbacks = [...pending.values()];
    pending.clear();
    callbacks.forEach(callback => callback(0));
    return callbacks.length;
  };
}

afterEach(() => { vi.unstubAllGlobals(); });

it.each(["immediate", "microtask"] as const)("restores on %s timing and the next two frames", async timing => {
  const nextFrame = mockFrames();
  const outer = { scrollTop: 0, scrollLeft: 0 };
  const scroll = createScrollRestorer(outer, timing);
  scroll.restore(20, 5);
  expect(outer.scrollTop).toBe(timing === "immediate" ? 20 : 0);
  await Promise.resolve();
  expect(outer).toEqual({ scrollTop: 20, scrollLeft: 5 });

  for (let frame = 0; frame < 2; frame++) {
    outer.scrollTop = outer.scrollLeft = 0;
    expect(nextFrame()).toBe(1);
    expect(outer).toEqual({ scrollTop: 20, scrollLeft: 5 });
  }
  expect(nextFrame()).toBe(0);
});

it("only cancels frames scheduled by the same interaction", async () => {
  const nextFrame = mockFrames();
  const outer = { scrollTop: 0, scrollLeft: 0 };
  const wheel = createScrollRestorer(outer, "immediate");
  const section = createScrollRestorer(outer, "microtask");
  wheel.restore(10, 0);
  section.restore(20, 0);
  await Promise.resolve();
  wheel.restore(30, 5);
  expect(nextFrame()).toBe(2);
  expect(outer).toEqual({ scrollTop: 30, scrollLeft: 5 });
  section.cancel();
  wheel.cancel();
  expect(nextFrame()).toBe(0);
});
