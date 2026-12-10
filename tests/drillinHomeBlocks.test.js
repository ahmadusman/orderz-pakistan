import { describe, it, expect } from 'vitest';
import {
  DRILLIN_BLOCK_IDS,
  DEFAULT_DRILLIN_HOME_BLOCKS,
  resolveDrillinHomeBlocks,
  computePopularItemIds,
} from '../base44/shared/drillinHomeBlocks';

describe('resolveDrillinHomeBlocks', () => {
  it('returns the default order and enablement for vendors with no config', () => {
    const blocks = resolveDrillinHomeBlocks({});
    expect(blocks.map((b) => b.block)).toEqual(DEFAULT_DRILLIN_HOME_BLOCKS.map((b) => b.block));
    const on = blocks.filter((b) => b.enabled).map((b) => b.block);
    // Today's home minus the auto-generated strips: banners, menu CTA,
    // offers, rewards and the location row stay on.
    expect(on).toEqual(['banners', 'menu_cta', 'offers', 'rewards', 'hours_location']);
    // "Popular Items" (the old featured strip) and "What's New" must be OFF.
    const off = blocks.filter((b) => !b.enabled).map((b) => b.block);
    expect(off).toEqual(['featured', 'popular', 'whats_new', 'about']);
  });

  it('honours a vendor-saved order and enables', () => {
    const blocks = resolveDrillinHomeBlocks({
      drillin_home_blocks: [
        { block: 'menu_cta', enabled: true },
        { block: 'banners', enabled: false },
        { block: 'offers', enabled: true },
      ],
    });
    expect(blocks.slice(0, 3)).toEqual([
      { block: 'menu_cta', enabled: true },
      { block: 'banners', enabled: false },
      { block: 'offers', enabled: true },
    ]);
  });

  it('drops unknown blocks, malformed entries and duplicates', () => {
    const blocks = resolveDrillinHomeBlocks({
      drillin_home_blocks: [
        { block: 'banners', enabled: true },
        { block: 'not_a_block', enabled: true },
        null,
        { block: 'banners', enabled: false },
        'offers',
      ],
    });
    expect(blocks[0]).toEqual({ block: 'banners', enabled: true });
    expect(blocks.filter((b) => b.block === 'banners')).toHaveLength(1);
    expect(blocks.some((b) => b.block === 'not_a_block')).toBe(false);
  });

  it('appends blocks the stored config predates, at the end', () => {
    const blocks = resolveDrillinHomeBlocks({ drillin_home_blocks: [{ block: 'rewards', enabled: true }] });
    expect(blocks[0]).toEqual({ block: 'rewards', enabled: true });
    // Every registered block id is present exactly once.
    expect(blocks.length).toBe(DRILLIN_BLOCK_IDS.length);
    expect(new Set(blocks.map((b) => b.block)).size).toBe(blocks.length);
  });
});

describe('computePopularItemIds', () => {
  it('ranks by summed quantity across non-cancelled orders', () => {
    const orders = [
      { status: 'confirmed', items: [{ menu_item_id: 'a', quantity: 1 }, { menu_item_id: 'b', quantity: 3 }] },
      { status: 'cancelled', items: [{ menu_item_id: 'c', quantity: 50 }] },
      { status: 'delivered', items: [{ menu_item_id: 'b', quantity: 1 }, { menu_item_id: 'c', quantity: 2 }] },
    ];
    expect(computePopularItemIds(orders, 2)).toEqual(['b', 'c']);
  });

  it('handles empty or malformed input', () => {
    expect(computePopularItemIds([])).toEqual([]);
    expect(computePopularItemIds(undefined)).toEqual([]);
  });
});