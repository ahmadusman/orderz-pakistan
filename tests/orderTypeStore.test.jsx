// @vitest-environment jsdom
//
// The shared order-type selection: ONE value for the Menu and the Cart,
// persisted for the session, written by the menu selector and read back by
// every other screen.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import React from 'react';

import {
  getOrderType, setOrderType, setOrderTypeValue, orderTypeValue, subscribeOrderType,
  configureOrderType,
} from '@/lib/orderTypeStore';
import OrderTypeSelector from '@/components/menu/OrderTypeSelector';

const pillBackground = (label) => screen.getByRole('button', { name: label }).style.background;

// Testing Library only auto-unmounts when globals are enabled; without this the
// next test finds two copies of every pill.
afterEach(cleanup);

describe('shared order-type store', () => {
  beforeEach(() => {
    sessionStorage.clear();
    configureOrderType();
    setOrderType({ mode: 'pickup', scheduled: false });
  });

  it('defaults to pickup', () => {
    expect(getOrderType()).toEqual({ mode: 'pickup', scheduled: false, slot: null });
    expect(orderTypeValue()).toBe('pickup');
  });

  it('stores delivery and clears any scheduled flag', () => {
    setOrderTypeValue('delivery');
    expect(getOrderType()).toEqual({ mode: 'delivery', scheduled: false, slot: null });
    expect(orderTypeValue()).toBe('delivery');
  });

  it('schedule keeps the underlying mode but reads as "schedule"', () => {
    setOrderTypeValue('delivery');
    setOrderTypeValue('schedule');
    expect(getOrderType()).toEqual({ mode: 'delivery', scheduled: true, slot: null });
    expect(orderTypeValue()).toBe('schedule');
  });

  it('persists the selection for the session', () => {
    setOrderTypeValue('schedule');
    expect(JSON.parse(sessionStorage.getItem('of:order-type')))
      .toEqual({ mode: 'pickup', scheduled: true, slot: null });
  });

  it('clamps a selection to the modes the restaurant offers', () => {
    setOrderTypeValue('delivery');
    configureOrderType({ allowedModes: ['pickup'] });
    expect(orderTypeValue()).toBe('pickup');

    // A disabled mode can never be selected.
    expect(setOrderTypeValue('delivery')).toBe(false);
    expect(orderTypeValue()).toBe('pickup');
  });

  it('applies Schedule with the next bookable slot', () => {
    const slot = '2026-12-02T18:30:00.000Z';
    configureOrderType({ allowedModes: ['pickup', 'delivery'], scheduleEnabled: true, nextSlot: () => slot });
    expect(setOrderTypeValue('schedule')).toBe(true);
    expect(getOrderType()).toEqual({ mode: 'pickup', scheduled: true, slot });
  });

  it('keeps the previous selection when nothing is bookable', () => {
    configureOrderType({ allowedModes: ['pickup', 'delivery'], scheduleEnabled: true, nextSlot: () => null });
    setOrderTypeValue('delivery');

    expect(setOrderTypeValue('schedule')).toBe(false);
    expect(orderTypeValue()).toBe('delivery');
    expect(getOrderType().slot).toBeNull();
  });

  it('refuses Schedule when the restaurant has scheduling turned off', () => {
    configureOrderType({ allowedModes: ['pickup', 'delivery'], scheduleEnabled: false, nextSlot: () => '2026-12-02T18:30:00.000Z' });
    expect(setOrderTypeValue('schedule')).toBe(false);
    expect(orderTypeValue()).toBe('pickup');
  });

  it('notifies subscribers on change only', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOrderType(listener);

    setOrderTypeValue('pickup'); // already selected → no event
    expect(listener).not.toHaveBeenCalled();

    setOrderTypeValue('delivery');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    setOrderTypeValue('pickup');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('OrderTypeSelector (the Menu screen control)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    configureOrderType();
    setOrderType({ mode: 'pickup', scheduled: false });
  });

  const renderSelector = () => render(
    <OrderTypeSelector orderTypes={['pickup', 'delivery']} scheduleEnabled />,
  );

  it('tapping a choice updates the shared selection', () => {
    renderSelector();

    fireEvent.click(screen.getByRole('button', { name: 'Delivery' }));
    expect(orderTypeValue()).toBe('delivery');

    fireEvent.click(screen.getByRole('button', { name: 'Schedule' }));
    expect(orderTypeValue()).toBe('schedule');

    fireEvent.click(screen.getByRole('button', { name: 'Pickup' }));
    expect(orderTypeValue()).toBe('pickup');
  });

  it('shows a selection made elsewhere (the Cart) without re-tapping', () => {
    renderSelector();

    const pickupActive = pillBackground('Pickup');
    expect(pillBackground('Delivery')).not.toBe(pickupActive);

    // What the Cart's own Delivery button does, from the other screen.
    act(() => setOrderTypeValue('delivery'));

    // The menu pill flips on its own — both screens read the same store.
    expect(pillBackground('Delivery')).toBe(pickupActive);
    expect(pillBackground('Pickup')).not.toBe(pickupActive);
  });
});