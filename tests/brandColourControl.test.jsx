// @vitest-environment jsdom
//
// Design Studio → Layout → Classic design: the brand colour control and the
// palette generator. Both drive the app's ONE primary brand colour, so these
// tests go through the real components a vendor clicks.

import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

afterEach(cleanup);
beforeEach(() => vi.clearAllMocks());

const llm = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/api/base44Client', () => ({
  base44: { integrations: { Core: { InvokeLLM: llm.invoke } } },
}));

import BrandColorControl from '@/components/design/sections/BrandColorControl';
import AiPaletteGenerator from '@/components/design/sections/AiPaletteGenerator';

describe('BrandColorControl', () => {
  it('writes the app primary colour when a preset is clicked', () => {
    const onChange = vi.fn();
    render(<BrandColorControl value="#2e6be6" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('Saffron #e2a200'));
    expect(onChange).toHaveBeenCalledWith('#e2a200');
  });

  it('shows the derived shade and contrast text, never asking for them', () => {
    render(<BrandColorControl value="#e2a200" onChange={() => {}} />);
    // Shade of #e2a200 and the auto-picked text colour from the shared derive.
    expect(screen.getByText('shade #b07e00')).toBeTruthy();
    expect(screen.getByText(/text on brand: #ffffff/)).toBeTruthy();
  });

  it('normalises what the vendor types and refuses a non-hex value', () => {
    const onChange = vi.fn();
    render(<BrandColorControl value="#2e6be6" onChange={onChange} />);
    const field = screen.getByLabelText('Brand colour hex');

    fireEvent.change(field, { target: { value: '#F2681F' } });
    expect(onChange).toHaveBeenLastCalledWith('#f2681f');

    onChange.mockClear();
    fireEvent.change(field, { target: { value: 'pinkish' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/enter a hex colour/i)).toBeTruthy();
  });
});

describe('AiPaletteGenerator', () => {
  const vendor = { id: 'v1', vendor_logo_url: '', vendor_store_name: 'Golden Dragon' };

  it('pre-seeds the description from the vendor cuisine so generate works in one tap', () => {
    render(<AiPaletteGenerator vendor={vendor} config={{}} onPreview={() => {}} onApply={() => {}} />);
    expect(screen.getByPlaceholderText(/modern Chinese restaurant/i).value).toMatch(/^modern .* restaurant$/);
  });

  it('discards invalid hexes from the model and previews a tapped swatch', async () => {
    llm.invoke.mockResolvedValue({
      palette: [
        { name: 'Saffron', hex: '#E2A200' },
        { name: 'Broken', hex: 'not-a-colour' },
        { name: 'Saffron again', hex: '#e2a200' },
        { name: 'Chilli', hex: 'E23744' },
      ],
    });
    const onPreview = vi.fn();
    render(<AiPaletteGenerator vendor={vendor} config={{}} onPreview={onPreview} onApply={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /generate palette/i }));
    await screen.findByText('Saffron');

    // Invalid + duplicate entries dropped: two usable candidates only.
    expect(screen.queryByText('Broken')).toBeNull();
    expect(screen.getAllByText(/saffron/i).filter((n) => n.tagName === 'SPAN')).toHaveLength(1);

    fireEvent.click(screen.getByText('Saffron').closest('button'));
    expect(onPreview).toHaveBeenCalledWith('#e2a200', 'Saffron palette');
  });

  it('applies the selected candidate to the brand colour', async () => {
    llm.invoke.mockResolvedValue({ palette: [{ name: 'Basil', hex: '#1F8A4C' }] });
    const onApply = vi.fn();
    render(<AiPaletteGenerator vendor={vendor} config={{}} onPreview={() => {}} onApply={onApply} />);
    fireEvent.click(screen.getByRole('button', { name: /generate palette/i }));
    await screen.findByText('Basil');
    fireEvent.click(screen.getByText('Basil').closest('button'));
    fireEvent.click(screen.getByRole('button', { name: /^apply$/i }));
    expect(onApply).toHaveBeenCalledWith('#1f8a4c', 'Basil');
  });

  it('shows a friendly retry when the model call fails', async () => {
    llm.invoke.mockRejectedValue(new Error('boom'));
    render(<AiPaletteGenerator vendor={vendor} config={{}} onPreview={() => {}} onApply={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /generate palette/i }));
    await screen.findByText(/could not build a palette/i);
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });

  it('keeps the logo mode open only when a logo exists', () => {
    const { rerender } = render(<AiPaletteGenerator vendor={vendor} config={{}} />);
    expect(screen.getByRole('button', { name: /from logo/i }).disabled).toBe(true);
    rerender(<AiPaletteGenerator vendor={{ ...vendor, vendor_logo_url: 'https://img/logo.png' }} config={{}} />);
    expect(screen.getByRole('button', { name: /from logo/i }).disabled).toBe(false);
  });
});