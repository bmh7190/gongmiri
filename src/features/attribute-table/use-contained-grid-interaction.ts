import { useEffect, useRef } from "react";
import type { DataGridHandle } from "react-data-grid";

const getWheelPixels = (event: WheelEvent, grid: HTMLDivElement) => {
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
    ? 34
    : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
      ? grid.clientHeight
      : 1;
  let left = event.deltaX * unit;
  let top = event.deltaY * unit;
  if (event.shiftKey && left === 0) {
    left = top;
    top = 0;
  }
  return { left, top };
};

export const useContainedGridInteraction = () => {
  const gridRef = useRef<DataGridHandle>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const grid = gridRef.current?.element;
    const outer = grid?.closest<HTMLElement>(".react-app");
    if (!grid || !outer) return;

    let wheelRestoreFrame = 0;
    const restoreOuterAfterWheel = (top: number, left: number) => {
      const restore = () => {
        outer.scrollTop = top;
        outer.scrollLeft = left;
      };
      window.cancelAnimationFrame(wheelRestoreFrame);
      restore();
      wheelRestoreFrame = window.requestAnimationFrame(() => {
        restore();
        wheelRestoreFrame = window.requestAnimationFrame(restore);
      });
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const outerTop = outer.scrollTop;
      const outerLeft = outer.scrollLeft;
      const { left, top } = getWheelPixels(event, grid);
      grid.scrollLeft += left;
      grid.scrollTop += top;
      restoreOuterAfterWheel(outerTop, outerLeft);
    };

    grid.addEventListener("wheel", handleWheel, { capture: true, passive: false });
    return () => {
      window.cancelAnimationFrame(wheelRestoreFrame);
      grid.removeEventListener("wheel", handleWheel, true);
    };
  }, []);

  useEffect(() => {
    const section = sectionRef.current;
    const outer = section?.closest<HTMLElement>(".react-app");
    if (!section || !outer) return;

    let restoreFrame = 0;
    const preserveOuterScroll = () => {
      const top = outer.scrollTop;
      const left = outer.scrollLeft;
      const restore = () => {
        outer.scrollTop = top;
        outer.scrollLeft = left;
      };
      window.cancelAnimationFrame(restoreFrame);
      queueMicrotask(restore);
      restoreFrame = window.requestAnimationFrame(() => {
        restore();
        restoreFrame = window.requestAnimationFrame(restore);
      });
    };

    section.addEventListener("pointerdown", preserveOuterScroll, true);
    section.addEventListener("mousedown", preserveOuterScroll, true);
    section.addEventListener("click", preserveOuterScroll, true);
    section.addEventListener("change", preserveOuterScroll, true);
    return () => {
      window.cancelAnimationFrame(restoreFrame);
      section.removeEventListener("pointerdown", preserveOuterScroll, true);
      section.removeEventListener("mousedown", preserveOuterScroll, true);
      section.removeEventListener("click", preserveOuterScroll, true);
      section.removeEventListener("change", preserveOuterScroll, true);
    };
  }, []);

  return { gridRef, sectionRef };
};
