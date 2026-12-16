export function createScrollRestorer(
  outer: Pick<HTMLElement, "scrollTop" | "scrollLeft">,
  timing: "immediate" | "microtask",
) {
  let frame = 0;
  const cancel = () => window.cancelAnimationFrame(frame);

  function restore(top: number, left: number) {
    const applyPosition = () => {
      outer.scrollTop = top;
      outer.scrollLeft = left;
    };
    cancel();
    if (timing === "immediate") applyPosition();
    else queueMicrotask(applyPosition);

    // Grid focus and layout can scroll the parent again over the next two frames.
    frame = window.requestAnimationFrame(() => {
      applyPosition();
      frame = window.requestAnimationFrame(applyPosition);
    });
  }

  return { restore, cancel };
}
