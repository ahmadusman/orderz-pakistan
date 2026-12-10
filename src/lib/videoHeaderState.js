// Shared video-header load status between the Design Studio settings panel
// (VideoHeaderSection) and the live preview (MenuMobilePreview).
// status: 'idle' | 'loading' | 'ready' | 'error'
import { useSyncExternalStore } from 'react';

let state = { status: 'idle', preparing: false };
const listeners = new Set();

function emit() { for (const l of listeners) l(state); }

export function setVideoPreparing(preparing) {
  state = { status: preparing ? 'loading' : state.status, preparing };
  emit();
}

export function setVideoLoading() {
  state = { status: 'loading', preparing: false };
  emit();
}

export function reportVideoReady() {
  if (state.status === 'ready') return;
  state = { status: 'ready', preparing: false };
  emit();
}

export function reportVideoError() {
  if (state.status === 'error') return;
  state = { status: 'error', preparing: false };
  emit();
}

export function resetVideoStatus() {
  state = { status: 'idle', preparing: false };
  emit();
}

function subscribe(cb) { listeners.add(cb); return () => listeners.delete(cb); }
function getSnapshot() { return state; }

export function useVideoHeaderStatus() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}