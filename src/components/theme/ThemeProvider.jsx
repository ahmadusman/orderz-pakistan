import React, { createContext, useContext, useMemo } from 'react';
import { buildTokens } from './buildTokens';
import { readableOn } from './themeUtils';

const ThemeContext = createContext(null);

// ThemeProvider writes every design token to `--of-*` custom properties on a
// single wrapper. Components inside must read those properties (via var()) and
// never hardcode a colour, radius, font, shadow, or font-size.
//
// `config` is a design-config object (preset or live). `as` lets the wrapper be
// a <section> / <main> etc. when the demo needs a different element.
export function ThemeProvider({ config, children, className = '', as: Tag = 'div', ...rest }) {
  const tokens = useMemo(() => buildTokens(config), [config]);

  const value = useMemo(
    () => ({ config, tokens, readableOn }),
    [config, tokens],
  );

  return (
    <ThemeContext.Provider value={value}>
      <Tag
        className={`of-theme ${className}`.trim()}
        data-of-theme={config?.theme || 'light'}
        style={tokens}
        {...rest}
      >
        {children}
      </Tag>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside a <ThemeProvider>');
  }
  return ctx;
}

export { readableOn } from './themeUtils';