import {expect} from '@playwright/test';
import type {Locator, Page} from '@playwright/test';

export async function expectClearOf(overlay: Locator, controls: Locator, soft = false): Promise<void> {
  const box = await overlay.boundingBox();
  expect(box).not.toBeNull();
  const collisions = await controls.evaluateAll((nodes, rect) => nodes.flatMap(node => {
    const bounds = node.getBoundingClientRect();
    const overlaps = bounds.width > 0 && bounds.height > 0 &&
      bounds.left < rect!.x + rect!.width && bounds.right > rect!.x &&
      bounds.top < rect!.y + rect!.height && bounds.bottom > rect!.y;
    return overlaps ? [node.id || node.className] : [];
  }), box);
  expect.configure({soft})(collisions).toEqual([]);
}

export const hudControls = (page: Page) => page.locator(
  '#game-status > button:visible, #turn-tracker:visible, .map-camera-controls:visible, ' +
  '#battle-action-rail:visible, #placement-pool:visible, #resume-turn-button:visible',
);

export async function expectPaintedLabel(button: Locator, label: string, soft = false): Promise<void> {
  const assert = expect.configure({soft});
  await assert(button).toHaveText(label);
  const width = await button.evaluate(node => {
    const caption = node.querySelector('.card-icon-caption') ?? node;
    const text = [...caption.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent?.trim());
    if (!text) return 0;
    const range = document.createRange();
    range.selectNodeContents(text);
    return range.getBoundingClientRect().width;
  });
  assert(width).toBeGreaterThan(15);
}
