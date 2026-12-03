/**
 * Playwright equivalents for Cypress YAML editor commands:
 * - getYamlEditorValue  (Cypress: `getYamlEditorValue`)
 * - setYamlEditorValue  (Cypress: `setYamlEditorValue`)
 * - scrollYamlEditorTo  (Cypress: `scrollYamlEditorTo`)
 */

import type { Page } from '@playwright/test';

// Minimal CodeMirror 5 host: the element carries a CodeMirror instance.
interface CmHost extends Element {
  CodeMirror?: {
    getValue(): string;
    setValue(v: string): void;
  };
}

// Minimal CodeMirror 6 view type — only the members we actually call.
interface Cm6View {
  state: { doc: { toString(): string; length: number } };
  dispatch(spec: unknown): void;
  constructor: {
    scrollIntoView(
      pos: number,
      options?: { y?: string | number }
    ): { type: symbol };
  };
}

// Non-standard CodeMirror attributes living on .cm-content elements.
interface CmContent extends HTMLElement {
  cmTile?: { root?: { view?: Cm6View } };
  cmView?: { rootView?: { view?: Cm6View } };
}

const editorSelector = '.CodeMirror, .cm-editor';

/**
 * Read the full YAML from the editor.
 */
export async function getYamlEditorValue(page: Page): Promise<string> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((sel: string) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) return host.CodeMirror.getValue();
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    return view.state.doc.toString();
  }, editorSelector);
}

/**
 * Replace the full YAML content in the editor.
 */
export async function setYamlEditorValue(
  page: Page,
  value: string,
): Promise<void> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((arg: Array<string | undefined>) => {
    const el = document.querySelector(arg[0]!);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) { host.CodeMirror.setValue(arg[1]!); return; }
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: arg[1]! },
    });
  }, [editorSelector, value]);
}

/**
 * Scroll the editor viewport so that *text* is visible.
 * CodeMirror 5 does not need this (no virtual scrolling).
 */
export async function scrollYamlEditorTo(
  page: Page,
  text: string,
): Promise<void> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((arg: Array<string | undefined>) => {
    const el = document.querySelector(arg[0]!);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) return;
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    const pos = view.state.doc.toString().indexOf(arg[1]!);
    view.dispatch({
      effects: view.constructor.scrollIntoView(Math.max(pos, 0), {
        y: 'center',
      }),
    });
  }, [editorSelector, text]);
}