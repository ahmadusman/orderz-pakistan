// Banner size helper. Returns literal Tailwind class strings for banner heights.
// banner.banner_size: 'short' | 'medium' | 'tall' | 'square' (default 'medium')

export const BANNER_SIZES = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'tall', label: 'Tall' },
  { value: 'square', label: 'Square' },
];

// height: responsive classes for the live customer menu
// mobile: classes for the fixed 375px mobile preview frame
const SIZE_MAP = {
  short: { height: 'h-24 md:h-28', mobile: 'h-24' },
  medium: { height: 'h-36 md:h-44', mobile: 'h-36' },
  tall: { height: 'h-52 md:h-64', mobile: 'h-52' },
  square: { height: 'aspect-square', mobile: 'aspect-square' },
};

export const getBannerSize = (banner) => {
  const key = (banner && banner.banner_size) || 'medium';
  return SIZE_MAP[key] || SIZE_MAP.medium;
};