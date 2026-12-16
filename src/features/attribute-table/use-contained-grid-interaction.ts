import { useEffect, useRef } from "react";
import type { DataGridHandle } from "react-data-grid";
import { createScrollRestorer } from "./scroll-restoration";

const PRESERVE_SCROLL_EVENTS = ["pointerdown", "mousedown", "click", "change"] as const;

const getWheelPixels = (event: WheelEvent, grid: HTMLDivElement, rowHeight: number) => {
  let unit = 1;
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) unit = rowHeight;
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) unit = grid.clientHeight;

  let left = event.deltaX * unit;
  let top = event.deltaY * unit;
  if (event.shiftKey && left === 0) {
    left = top;
    top = 0;
  }
  return { left, top };
};

export const useContainedGridInteraction = (rowHeight: number) => {
  const gridRef = useRef<DataGridHandle>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const grid = gridRef.current?.element;
    const outer = grid?.closest<HTMLElement>(".react-app");
    if (!grid || !outer) return;

    const wheelScroll = createScrollRestorer(outer, "immediate");
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const outerTop = outer.scrollTop;
      const outerLeft = outer.scrollLeft;
      const { left, top } = getWheelPixels(event, grid, rowHeight);
      grid.scrollLeft += left;
      grid.scrollTop += top;
      wheelScroll.restore(outerTop, outerLeft);
    };

    grid.addEventListener("wheel", handleWheel, { capture: true, passive: false });
    return () => {
      wheelScroll.cancel();
      grid.removeEventListener("wheel", handleWheel, true);
    };
  }, [rowHeight]);

  useEffect(() => {
    const section = sectionRef.current;
    const outer = section?.closest<HTMLElement>(".react-app");
    if (!section || !outer) return;

    const sectionScroll = createScrollRestorer(outer, "microtask");
    const preserveOuterScroll = () => sectionScroll.restore(outer.scrollTop, outer.scrollLeft);

    for (const event of PRESERVE_SCROLL_EVENTS) {
      section.addEventListener(event, preserveOuterScroll, true);
    }
    return () => {
      sectionScroll.cancel();
      for (const event of PRESERVE_SCROLL_EVENTS) {
        section.removeEventListener(event, preserveOuterScroll, true);
      }
    };
  }, []);

  return { gridRef, sectionRef };
};
