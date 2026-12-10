import React from 'react';
import { Card } from './card';

/**
 * Optimized Card Component that only re-renders when props change
 */
export const OptimizedCard = React.memo(({ children, ...props }) => {
  return <Card {...props}>{children}</Card>;
});

OptimizedCard.displayName = 'OptimizedCard';