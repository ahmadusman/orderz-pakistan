// Helpers that return literal Tailwind grid class strings for the menu product grid.
// Classes are written as full literal strings so Tailwind's purge keeps them.
// columns: 1 | 2 | 3 (defaults to 2 when missing/invalid)

// Mobile/app menu — the "Products Per Line" choice is a mobile-surface
// setting, so the chosen column count is honoured on phones too (it was
// previously forced to 1 column below the sm breakpoint, hiding the user's
// choice). Larger screens are unchanged (2 stays 2, 3 stays 3).
export const menuGridClass = (columns) => {
  const c = Number(columns);
  if (c === 1) return 'grid-cols-1';
  if (c === 3) return 'grid-cols-3';
  return 'grid-cols-2';
};

// md-based responsive (used by WebMenu which has a side panel at xl)
export const menuGridClassMd = (columns) => {
  const c = Number(columns);
  if (c === 1) return 'grid-cols-1';
  if (c === 3) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
  return 'grid-cols-1 md:grid-cols-2';
};

// mobile-frame (fixed columns, no responsive breakpoints)
export const menuGridClassMobile = (columns) => {
  const c = Number(columns);
  if (c === 1) return 'grid-cols-1';
  if (c === 3) return 'grid-cols-3';
  return 'grid-cols-2';
};

// Web (desktop) product grid — supports 2–6 columns. Written as full literal
// class strings so Tailwind's purge keeps them. Defaults reproduce the old
// menuGridClassMd behaviour (2 → md:grid-cols-2, 3 → lg:grid-cols-3).
export const menuGridClassWeb = (columns) => {
  const c = Number(columns);
  if (c === 1) return 'grid-cols-1';
  if (c === 2) return 'grid-cols-1 md:grid-cols-2';
  if (c === 3) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
  if (c === 4) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';
  if (c === 5) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5';
  if (c === 6) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6';
  return 'grid-cols-1 md:grid-cols-2';
};

// Max content width for the web menu. 'standard' reproduces the old max-w-6xl.
export const webMaxWidthClass = (w) => {
  if (w === 'narrow') return 'max-w-5xl';
  if (w === 'wide') return 'max-w-7xl';
  if (w === 'full') return 'max-w-full';
  return 'max-w-6xl';
};