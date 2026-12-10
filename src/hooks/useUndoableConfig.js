import { useState, useEffect, useRef, useCallback } from 'react';

// Undo/redo history for the Design Studio draft config.
//
// Three states are modelled in the Design Studio:
//   published  — what customers see (written by Publish only)
//   saved      — the vendor's last saved design (== published right after a save)
//   draft      — the in-progress config rendered in the live preview (this hook)
//
// This hook owns `config` (the draft) and a capped (25) history stack.
// - Plain setConfig(updater) changes are debounced (350ms) so one slider drag
//   collapses into a single "Edit" entry.
// - commit(updater, label) pushes immediately with a descriptive label, used for
//   big actions (template apply, colour preset, restore).
// - resetTo(config) replaces the draft and clears history (load + revert).
// - startPreview / applyPreview / cancelPreview implement non-destructive
//   template previewing: preview changes are NOT pushed to history; Apply pushes
//   the pre-preview state once; Cancel restores the pre-preview state exactly.
const HISTORY_LIMIT = 25;
const DEBOUNCE_MS = 350;

export function useUndoableConfig(initial) {
  const [config, setConfigState] = useState(initial);
  const pastRef = useRef([]);      // [{ config: stringified, label }]
  const futureRef = useRef([]);    // [{ config: stringified, label }]
  const prevRef = useRef(JSON.stringify(initial));
  const prePreviewRef = useRef(null); // stringified draft state before previewing
  const skipRef = useRef(true);    // suppress auto-track for undo/redo/reset/preview
  const timerRef = useRef(null);
  const [, setTick] = useState(0);
  const [previewing, setPreviewing] = useState(null); // { name } or null

  const force = useCallback(() => setTick((v) => v + 1), []);

  // Debounced auto-tracking for plain setConfig changes.
  useEffect(() => {
    if (skipRef.current) { skipRef.current = false; prevRef.current = JSON.stringify(config); return; }
    const cur = JSON.stringify(config);
    if (cur === prevRef.current) return;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      pastRef.current = [...pastRef.current, { config: prevRef.current, label: 'Edit' }].slice(-HISTORY_LIMIT);
      futureRef.current = [];
      prevRef.current = cur;
      force();
    }, DEBOUNCE_MS);
    return () => clearTimeout(timerRef.current);
  }, [config, force]);

  const setConfig = useCallback((updater) => setConfigState(updater), []);

  const commit = useCallback((updater, label) => {
    clearTimeout(timerRef.current);
    const prevStr = prevRef.current;
    const prevObj = JSON.parse(prevStr);
    const next = typeof updater === 'function' ? updater(prevObj) : updater;
    pastRef.current = [...pastRef.current, { config: prevStr, label: label || 'Edit' }].slice(-HISTORY_LIMIT);
    futureRef.current = [];
    skipRef.current = true;
    setConfigState(next);
    prevRef.current = JSON.stringify(next);
    force();
  }, [force]);

  const resetTo = useCallback((newConfig) => {
    clearTimeout(timerRef.current);
    skipRef.current = true;
    setConfigState(newConfig);
    prevRef.current = JSON.stringify(newConfig);
    pastRef.current = [];
    futureRef.current = [];
    prePreviewRef.current = null;
    setPreviewing(null);
    force();
  }, [force]);

  const clearHistory = useCallback(() => {
    clearTimeout(timerRef.current);
    pastRef.current = [];
    futureRef.current = [];
    force();
  }, [force]);

  const undo = useCallback(() => {
    if (pastRef.current.length === 0) return;
    clearTimeout(timerRef.current);
    const entry = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, { config: prevRef.current, label: entry.label }].slice(-HISTORY_LIMIT);
    skipRef.current = true;
    setConfigState(JSON.parse(entry.config));
    prevRef.current = entry.config;
    force();
  }, [force]);

  const redo = useCallback(() => {
    if (futureRef.current.length === 0) return;
    clearTimeout(timerRef.current);
    const entry = futureRef.current[futureRef.current.length - 1];
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, { config: prevRef.current, label: entry.label }].slice(-HISTORY_LIMIT);
    skipRef.current = true;
    setConfigState(JSON.parse(entry.config));
    prevRef.current = entry.config;
    force();
  }, [force]);

  // --- Non-destructive template preview ---
  const startPreview = useCallback((templateConfig, name) => {
    clearTimeout(timerRef.current);
    // Keep the original pre-preview state across consecutive previews.
    if (!prePreviewRef.current) prePreviewRef.current = prevRef.current;
    skipRef.current = true;
    setConfigState(templateConfig);
    prevRef.current = JSON.stringify(templateConfig);
    setPreviewing({ name });
  }, []);

  const applyPreview = useCallback(() => {
    if (!prePreviewRef.current) { setPreviewing(null); return; }
    const original = prePreviewRef.current;
    pastRef.current = [...pastRef.current, { config: original, label: `Apply ${previewing?.name || 'template'} template` }].slice(-HISTORY_LIMIT);
    futureRef.current = [];
    prePreviewRef.current = null;
    setPreviewing(null);
    force();
  }, [previewing, force]);

  // Apply an arbitrary template config as the working draft. If a preview is
  // active, the pre-preview state is what undo returns to (not the previewed one).
  const applyTemplate = useCallback((templateConfig, name) => {
    clearTimeout(timerRef.current);
    const original = prePreviewRef.current || prevRef.current;
    pastRef.current = [...pastRef.current, { config: original, label: `Apply ${name} template` }].slice(-HISTORY_LIMIT);
    futureRef.current = [];
    skipRef.current = true;
    setConfigState(templateConfig);
    prevRef.current = JSON.stringify(templateConfig);
    prePreviewRef.current = null;
    setPreviewing(null);
    force();
  }, [force]);

  const cancelPreview = useCallback(() => {
    if (!prePreviewRef.current) { setPreviewing(null); return; }
    clearTimeout(timerRef.current);
    skipRef.current = true;
    setConfigState(JSON.parse(prePreviewRef.current));
    prevRef.current = prePreviewRef.current;
    prePreviewRef.current = null;
    setPreviewing(null);
    force();
  }, [force]);

  const canUndo = pastRef.current.length > 0;
  const canRedo = futureRef.current.length > 0;
  const undoLabel = canUndo ? pastRef.current[pastRef.current.length - 1].label : '';
  const redoLabel = canRedo ? futureRef.current[futureRef.current.length - 1].label : '';

  return {
    config, setConfig, commit, resetTo, clearHistory,
    undo, redo, canUndo, canRedo, undoLabel, redoLabel,
    previewing, startPreview, applyPreview, cancelPreview, applyTemplate,
  };
}