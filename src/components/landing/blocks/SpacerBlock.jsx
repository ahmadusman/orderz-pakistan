import React from 'react';

// `spacer` block — vertical breathing room between sections.
const SIZE_CLASS = {
  xs: 'h-4',
  sm: 'h-8',
  md: 'h-16',
  lg: 'h-24',
  xl: 'h-32',
};

export default function SpacerBlock({ data = {} }) {
  const { size = 'md' } = data;
  return <div aria-hidden="true" className={SIZE_CLASS[size] || SIZE_CLASS.md} />;
}