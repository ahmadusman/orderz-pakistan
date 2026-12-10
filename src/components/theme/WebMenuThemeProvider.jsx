import React, { createContext, useContext, useMemo } from 'react';
import { buildWebMenuTokens } from './buildWebMenuTokens';
import { readableOn } from './themeUtils';

// WebMenuThemeProvider writes every theme token to `--of-*` custom properties
// on a single wrapper (class `of-theme`, which owns the prefers-reduced-motion
// scale via index.css). Components inside read those properties via var() and
// never hardcode a colour, radius, font, shadow, or font-size.
//
// This is the foundation provider for the tokenized web menu. The live web
// menu still uses the legacy ThemeProvider/buildTokens and is untouched.
//
// `theme` is a resolved theme object (see themeRegistry.resolveTheme).
const WebMenuThemeContext = createContext(null);

export function WebMenuThemeProvider({ theme, children, className = '', as: Tag = 'div', ...rest }) {
  const tokens = useMemo(() => buildWebMenuTokens(theme), [theme]);
  const value = useMemo(() => ({ theme, tokens, readableOn }), [theme, tokens]);

  return (
    <WebMenuThemeContext.Provider value={value}>
      <Tag
        className={`of-theme ${className}`.trim()}
        style={tokens}
        data-of-theme={theme?.page_bg ? (readableOn(theme.page_bg) === '#ffffff' ? 'dark' : 'light') : 'light'}
        {...rest}
      >
        {children}
      </Tag>
    </WebMenuThemeContext.Provider>
  );
}

export function useWebMenuTheme() {
  const ctx = useContext(WebMenuThemeContext);
  if (!ctx) throw new Error('useWebMenuTheme must be used inside <WebMenuThemeProvider>');
  return ctx;
}

export { readableOn } from './themeUtils';