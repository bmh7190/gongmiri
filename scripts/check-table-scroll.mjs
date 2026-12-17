import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { dispatchMouse, dispatchWheel } from "./browser/cdp.mjs";

async function checkColumnQuality(cdp) {
  const qualityPageOne = await cdp.evaluate(`(() => {
    const grid = document.querySelector('.react-columns');
    const pagination = document.querySelector('.react-columns-pagination');
    return {
      cardCount: grid?.querySelectorAll(':scope > article').length ?? 0,
      gridColumnCount: grid
        ? getComputedStyle(grid).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean).length
        : 0,
      hasPagination: Boolean(pagination),
    };
  })()`);
  assert.equal(qualityPageOne.cardCount, 9, "Column quality page should render nine cards.");
  assert.equal(qualityPageOne.gridColumnCount, 3, "Column quality cards should use three columns.");
  assert.equal(qualityPageOne.hasPagination, true, "Column quality pagination was not rendered.");
  await cdp.evaluate(`document.querySelector('.react-columns-pagination button:last-child')?.click()`);
  await delay(100);
  const qualityPageTwoCount = await cdp.evaluate(
    `document.querySelectorAll('.react-columns > article').length`,
  );
  assert.ok(
    qualityPageTwoCount > 0 && qualityPageTwoCount < 9,
    "Column quality second page should render only the remaining cards.",
  );
  await cdp.evaluate(`document.querySelector('.react-columns-pagination button:first-child')?.click()`);
  await delay(100);
}

async function prepareTable(cdp, useShortTable) {
  await cdp.evaluate("document.querySelector('#result-tab-table')?.click()");
  await delay(400);
  const initial = await cdp.evaluate(`(async () => {
    const app = document.querySelector('.react-app') || document.scrollingElement;
    const viewport = document.querySelector('.react-table__grid');
    if (!app || !viewport) {
      throw new Error('Viewer scroll containers were not found: ' + JSON.stringify({
        href: location.href,
        bodyClass: document.body.className,
        mainClasses: [...document.querySelectorAll('main')].map((element) => element.className),
      }));
    }
    app.scrollTop += viewport.getBoundingClientRect().top - 80;
    viewport.scrollTop = 400;
    viewport.scrollLeft = 275;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const viewportRect = viewport.getBoundingClientRect();
    const visibleHeaders = [...document.querySelectorAll('[role="columnheader"]')].filter((candidate) => {
      const candidateRect = candidate.getBoundingClientRect();
      return candidateRect.left >= viewportRect.left && candidateRect.right <= viewportRect.right;
    });
    const header = visibleHeaders[Math.min(2, visibleHeaders.length - 1)];
    if (!header) throw new Error('Visible column header was not found.');
    const headerRect = header.getBoundingClientRect();
    const visibleCell = [...document.querySelectorAll('[role="gridcell"]')].find((candidate) => {
      const candidateRect = candidate.getBoundingClientRect();
      return candidateRect.top >= viewportRect.top + 36
        && candidateRect.bottom <= viewportRect.bottom
        && candidateRect.left >= viewportRect.left
        && candidateRect.right <= viewportRect.right;
    });
    if (!visibleCell) throw new Error('Visible grid cell was not found.');
    const cellRect = visibleCell.getBoundingClientRect();
    return {
      target: header.textContent.trim(),
      resizeHandleCount: document.querySelectorAll('.react-table__resize-handle, .rdg-resize-handle').length,
      filterControlCount: document.querySelectorAll('.react-table__tools').length,
      boundaryX: headerRect.right - 1,
      boundaryY: headerRect.y + headerRect.height / 2,
      viewportX: viewportRect.x + viewportRect.width / 2,
      viewportY: viewportRect.y + viewportRect.height / 2,
      headerX: headerRect.x + Math.min(headerRect.width / 2, headerRect.width - 16),
      headerY: headerRect.y + headerRect.height / 2,
      cellX: cellRect.x + cellRect.width / 2,
      cellY: cellRect.y + cellRect.height / 2,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      visualWidth: window.visualViewport?.width ?? window.innerWidth,
      visualHeight: window.visualViewport?.height ?? window.innerHeight,
      rootWidth: document.documentElement.scrollWidth,
      rootHeight: document.documentElement.scrollHeight,
      rootTop: document.scrollingElement?.scrollTop ?? 0,
      appTop: app.scrollTop,
      appHeight: app.scrollHeight,
      visibleResultPanels: [...document.querySelectorAll('.react-result-panel')]
        .filter((panel) => getComputedStyle(panel).display !== 'none').length,
      viewportTop: viewport.scrollTop,
      viewportLeft: viewport.scrollLeft,
    };
  })()`);

  assert.equal(initial.resizeHandleCount, 0, "Column resize handles should not be rendered.");
  assert.equal(initial.filterControlCount, 1, "Expected one search toolbar above the grid.");
  assert.equal(initial.visibleResultPanels, 3, "The all-in-one result layout changed.");
  assert.ok(initial.appTop > 0, "Outer viewer did not reach a nested scroll position.");
  if (useShortTable) {
    assert.equal(initial.viewportTop, 0, "Short table unexpectedly became vertically scrollable.");
  } else {
    assert.ok(initial.viewportTop > 0, "Table did not reach a vertical scroll position.");
  }
  assert.ok(initial.viewportLeft > 0, "Table did not reach a horizontal scroll position.");
  return initial;
}

const readState = (cdp) => cdp.evaluate(`(() => {
  const app = document.querySelector('.react-app') || document.scrollingElement;
  const viewport = document.querySelector('.react-table__grid');
  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    visualWidth: window.visualViewport?.width ?? window.innerWidth,
    visualHeight: window.visualViewport?.height ?? window.innerHeight,
    rootWidth: document.documentElement.scrollWidth,
    rootHeight: document.documentElement.scrollHeight,
    rootTop: document.scrollingElement?.scrollTop ?? 0,
    appTop: app.scrollTop,
    appHeight: app.scrollHeight,
    viewportTop: viewport.scrollTop,
    viewportLeft: viewport.scrollLeft,
    activeRole: document.activeElement?.getAttribute('role') ?? document.activeElement?.tagName,
  };
})()`);

const assertPopupGeometry = (initial, actual, stage) => {
  assert.equal(actual.innerWidth, initial.innerWidth, `${stage}: popup width changed.`);
  assert.equal(actual.innerHeight, initial.innerHeight, `${stage}: popup height changed.`);
  assert.equal(actual.visualWidth, initial.visualWidth, `${stage}: visual viewport width changed.`);
  assert.equal(actual.visualHeight, initial.visualHeight, `${stage}: visual viewport height changed.`);
  assert.equal(actual.rootWidth, initial.rootWidth, `${stage}: root layout width changed.`);
  assert.equal(actual.rootHeight, initial.rootHeight, `${stage}: root layout height changed.`);
  assert.equal(actual.rootTop, initial.rootTop, `${stage}: root document scroll moved.`);
  assert.equal(actual.appHeight, initial.appHeight, `${stage}: outer layout height changed.`);
};

const assertScrollPosition = (initial, actual, stage) => {
  assertPopupGeometry(initial, actual, stage);
  assert.equal(actual.appTop, initial.appTop, `${stage}: outer scroll moved.`);
  assert.equal(actual.viewportTop, initial.viewportTop, `${stage}: vertical table scroll moved.`);
  assert.equal(actual.viewportLeft, initial.viewportLeft, `${stage}: horizontal table scroll moved.`);
};

const assertInteractionPosition = (actual, before, stage) => {
  assert.equal(actual.innerWidth, before.innerWidth, `${stage}: popup width changed.`);
  assert.equal(actual.innerHeight, before.innerHeight, `${stage}: popup height changed.`);
  assert.equal(actual.rootTop, before.rootTop, `${stage}: root document scroll moved.`);
  assert.equal(actual.appTop, before.appTop, `${stage}: outer scroll moved.`);
  assert.equal(actual.viewportTop, before.viewportTop, `${stage}: vertical table scroll moved.`);
  assert.equal(actual.viewportLeft, before.viewportLeft, `${stage}: horizontal table scroll moved.`);
};

const positionTarget = async (cdp, selector) => cdp.evaluate(`(async () => {
  const app = document.querySelector('.react-app') || document.scrollingElement;
  const target = document.querySelector(${JSON.stringify(selector)});
  if (!target) throw new Error('Interaction target was not found: ${selector}');
  const initialRect = target.getBoundingClientRect();
  app.scrollTop += initialRect.top - 100;
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  const rect = target.getBoundingClientRect();
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
})()`);

async function clickAt(cdp, x, y) {
  await dispatchMouse(cdp, "mouseMoved", x, y, 0);
  await dispatchMouse(cdp, "mousePressed", x, y, 1, 1);
  await dispatchMouse(cdp, "mouseReleased", x, y, 0, 1);
}

async function clickAndCheckPosition(cdp, selector, stage) {
  const { x, y } = await positionTarget(cdp, selector);
  const before = await readState(cdp);
  await clickAt(cdp, x, y);
  await delay(100);
  const after = await readState(cdp);
  assertInteractionPosition(after, before, stage);
  return after;
}

async function checkWheelScroll(cdp, initial, useShortTable) {
  const trackpadStates = [];
  for (let index = 0; index < 12; index += 1) {
    await dispatchWheel(cdp, initial.viewportX, initial.viewportY, 0, 24);
    await delay(16);
    trackpadStates.push({ stage: `wheel-${index + 1}`, ...(await readState(cdp)) });
  }
  for (const state of trackpadStates) {
    assertPopupGeometry(initial, state, state.stage);
    assert.equal(state.appTop, initial.appTop, `${state.stage}: outer scroll moved during table scrolling.`);
  }
  if (useShortTable) {
    assert.equal(
      trackpadStates.at(-1).viewportTop,
      initial.viewportTop,
      "Short table unexpectedly scrolled vertically.",
    );
  } else {
    assert.ok(
      trackpadStates.at(-1).viewportTop > initial.viewportTop,
      "Trackpad-like wheel input did not scroll the data grid.",
    );
  }
  const boundaryStates = [];
  await cdp.evaluate(`(() => {
    const app = document.querySelector('.react-app') || document.scrollingElement;
    const viewport = document.querySelector('.react-table__grid');
    app.scrollTop = ${initial.appTop};
    viewport.scrollTop = 0;
  })()`);
  await dispatchWheel(cdp, initial.viewportX, initial.viewportY, 0, -240);
  await delay(50);
  boundaryStates.push({ stage: "top-overscroll", ...(await readState(cdp)) });
  assertPopupGeometry(initial, boundaryStates[0], "top-overscroll");
  assert.equal(boundaryStates[0].appTop, initial.appTop, "Top overscroll moved the outer viewer.");
  assert.equal(boundaryStates[0].viewportTop, 0, "Top overscroll moved the grid past its boundary.");
  await cdp.evaluate(`(() => {
    const app = document.querySelector('.react-app') || document.scrollingElement;
    const viewport = document.querySelector('.react-table__grid');
    app.scrollTop = ${initial.appTop};
    viewport.scrollTop = viewport.scrollHeight;
  })()`);
  const bottomBefore = await readState(cdp);
  await dispatchWheel(cdp, initial.viewportX, initial.viewportY, 0, 240);
  await delay(50);
  boundaryStates.push({ stage: "bottom-overscroll", ...(await readState(cdp)) });
  assertPopupGeometry(initial, boundaryStates[1], "bottom-overscroll");
  assert.equal(boundaryStates[1].appTop, initial.appTop, "Bottom overscroll moved the outer viewer.");
  assert.equal(
    boundaryStates[1].viewportTop,
    bottomBefore.viewportTop,
    "Bottom overscroll moved the grid past its boundary.",
  );
  await cdp.evaluate(`(async () => {
    const app = document.querySelector('.react-app') || document.scrollingElement;
    const viewport = document.querySelector('.react-table__grid');
    app.scrollTop = ${initial.appTop};
    viewport.scrollTop = ${initial.viewportTop};
    await new Promise(requestAnimationFrame);
  })()`);
  return { trackpadStates, boundaryStates };
}

async function checkGridInteractions(cdp, initial) {
  await cdp.evaluate(`(() => {
    const nativeScrollIntoView = Element.prototype.scrollIntoView;
    window.__gongmiriScrollIntoViewCalls = [];
    Element.prototype.scrollIntoView = function (...args) {
      const app = document.querySelector('.react-app') || document.scrollingElement;
      const viewport = document.querySelector('.react-table__grid');
      const before = { appTop: app.scrollTop, viewportTop: viewport.scrollTop };
      nativeScrollIntoView.apply(this, args);
      window.__gongmiriScrollIntoViewCalls.push({
        role: this.getAttribute?.('role') ?? this.tagName,
        before,
        afterNativeCall: { appTop: app.scrollTop, viewportTop: viewport.scrollTop },
      });
    };
  })()`);
  const interactionStates = [];
  for (let index = 0; index < 2; index += 1) {
    await clickAt(cdp, initial.headerX, initial.headerY);
    await delay(50);
  }
  await delay(100);
  interactionStates.push({ stage: "sort-column", ...(await readState(cdp)) });
  await cdp.evaluate(`(() => {
    const app = document.querySelector('.react-app') || document.scrollingElement;
    const viewport = document.querySelector('.react-table__grid');
    app.scrollTop = ${initial.appTop};
    viewport.scrollTop = ${initial.viewportTop};
  })()`);
  for (let index = 0; index < 2; index += 1) {
    await clickAt(cdp, initial.cellX, initial.cellY);
    await delay(50);
  }
  await delay(100);
  interactionStates.push({ stage: "select-cell", ...(await readState(cdp)) });
  const checkbox = await cdp.evaluate(`(() => {
    const grid = document.querySelector(".react-table__grid").getBoundingClientRect();
    const check = [...document.querySelectorAll(".react-table__check input")].find(input => {
      const rect = input.getBoundingClientRect();
      return rect.top > grid.top + 36 && rect.bottom < grid.bottom;
    });
    const rect = check.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })()`);
  for (const expected of [1, 0]) {
    await clickAt(cdp, checkbox.x, checkbox.y);
    await delay(100);
    assert.equal(await cdp.evaluate("document.querySelectorAll('.react-table__check input:checked').length"), expected);
    interactionStates.push({ stage: "check-row-" + expected, ...(await readState(cdp)) });
  }
  const scrollIntoViewCalls = await cdp.evaluate("window.__gongmiriScrollIntoViewCalls");
  assert.equal(
    scrollIntoViewCalls.length,
    0,
    "Grid interactions escaped to the document-level scrollIntoView API.",
  );
  for (const state of interactionStates) {
    assertScrollPosition(initial, state, state.stage);
  }
  console.log(JSON.stringify({ interactionStates, scrollIntoViewCalls }, null, 2));

  await dispatchMouse(cdp, "mouseMoved", initial.boundaryX, initial.boundaryY, 0);
  const hovered = await readState(cdp);
  assertScrollPosition(initial, hovered, "column boundary hover");
  return { interactionStates, scrollIntoViewCalls, hovered };
}

async function checkTableMenus(cdp) {
  const exportUi = await cdp.evaluate(`(() => ({
    selectionCheckboxCount: document.querySelectorAll('.react-table__grid input[type="checkbox"]').length,
    hasSelectionCount: Boolean(document.querySelector('.react-table__selection-count')),
  }))()`);
  assert.ok(exportUi.selectionCheckboxCount > 0, "Rows should have export checkboxes.");
  assert.equal(exportUi.hasSelectionCount, false, "Rows should start unchecked.");

  const exportDialogOpened = await clickAndCheckPosition(cdp, ".react-table__export-button", "open export dialog");
  const exportDialogState = await cdp.evaluate(`(() => ({
    dialogOpen: Boolean(document.querySelector('.react-export-dialog[open]')),
    scopeSelectCount: document.querySelectorAll('.react-export-dialog__setting select').length,
    selectedOptionCount: document.querySelectorAll('.react-export-dialog option[value="selected"]').length,
  }))()`);
  assert.equal(exportDialogState.dialogOpen, true, "Export dialog did not open.");
  assert.equal(exportDialogState.scopeSelectCount, 1, "CSV should offer export scope.");
  assert.equal(exportDialogState.selectedOptionCount, 1, "Missing checked rows option.");
  await cdp.evaluate(`document.querySelector('.react-export-dialog__close')?.click()`);
  await delay(100);

  const columnMenuOpened = await clickAndCheckPosition(cdp, ".react-table__column-manager > summary", "column menu open");
  const showAllClicked = await clickAndCheckPosition(cdp, ".react-table__column-menu button", "column menu action");
  return { exportUi, exportDialogOpened, exportDialogState, columnMenuOpened, showAllClicked };
}

export async function checkTableScroll(cdp, { extensionId, viewerUrl }, { useActionPopup, useShortTable }) {
  await checkColumnQuality(cdp);
  const initial = await prepareTable(cdp, useShortTable);
  const scroll = await checkWheelScroll(cdp, initial, useShortTable);
  const interactions = await checkGridInteractions(cdp, initial);
  const menus = await checkTableMenus(cdp);

  console.log(JSON.stringify({
    environment: {
      extensionId,
      protocol: new URL(viewerUrl).protocol,
      surface: useActionPopup ? "action-popup" : "extension-tab",
      rowScenario: useShortTable ? "short-table" : "scrollable-table",
      viewType: await cdp.evaluate(`chrome.extension.getViews({ type: "popup" }).includes(window)
        ? "popup"
        : "tab"`),
    },
    initial,
    ...scroll,
    ...interactions,
    ...menus,
  }, null, 2));
  console.log("Popup table scroll regression check passed.");
}
