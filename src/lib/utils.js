import { clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs) {
  return twMerge(clsx(inputs))
} 


// Guarded for node (SSR / tests) — in a browser this is identical.
export const isIframe = typeof window !== 'undefined' && window.self !== window.top;