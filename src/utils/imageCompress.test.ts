import { describe, expect, it } from 'vitest';
import { fitWithin, renameExt, MAX_DIMENSION } from './imageCompress';

describe('fitWithin', () => {
  it('keeps small images as they are', () => expect(fitWithin(1280, 720)).toEqual({ width: 1280, height: 720 }));
  it('scales the longest side down to the max and keeps the ratio', () => {
    expect(fitWithin(3840, 2160)).toEqual({ width: MAX_DIMENSION, height: 1080 });
    expect(fitWithin(1000, 4000)).toEqual({ width: 480, height: MAX_DIMENSION });
  });
  it('never returns zero', () => expect(fitWithin(10000, 1)).toEqual({ width: MAX_DIMENSION, height: 1 }));
});

describe('renameExt', () => {
  it('swaps the extension', () => expect(renameExt('screenshot-20261211-150531.png', 'webp')).toBe('screenshot-20261211-150531.webp'));
  it('adds one when missing', () => expect(renameExt('image', 'jpg')).toBe('image.jpg'));
  it('only replaces the last extension', () => expect(renameExt('report.v2.final.PNG', 'webp')).toBe('report.v2.final.webp'));
});
