import React, { useEffect, useRef, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';
import {
  getSnapshot, subscribe, resolveConfirm, resolvePrompt,
  setPromptValue, dismissToastById,
} from '@/lib/dialogs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const TONE_CLASS = {
  danger: 'bg-red-500 hover:bg-red-600 text-white',
  warning: 'bg-amber-500 hover:bg-amber-600 text-white',
  default: 'bg-green-600 hover:bg-green-700 text-white',
};

const TOAST_ICON = {
  success: <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />,
  error: <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />,
  info: <Info className="w-4 h-4 text-slate-400 flex-shrink-0" />,
};

function ToastStack() {
  const { toasts } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const reduce = useReducedMotion();
  const dur = (d) => (reduce ? 0 : d);

  return (
    <div className="fixed z-[100] flex flex-col gap-2 left-1/2 -translate-x-1/2 top-4 sm:left-auto sm:translate-x-0 sm:bottom-4 sm:top-auto sm:right-4 w-[calc(100%-2rem)] sm:w-auto sm:max-w-sm">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: reduce ? 0 : 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: dur(0.15) } }}
            transition={{ duration: dur(0.2), ease: 'easeOut' }}
            onClick={() => dismissToastById(t.id)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border bg-background shadow-md text-sm text-foreground cursor-pointer max-w-full"
          >
            {TOAST_ICON[t.level] || TOAST_ICON.info}
            <span className="truncate">{t.message}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

function ConfirmModal() {
  const { confirmState } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const cancelRef = useRef(null);
  const reduce = useReducedMotion();
  const opts = confirmState?.opts;

  return (
    <Dialog
      open={!!confirmState}
      onOpenChange={(o) => { if (!o) resolveConfirm(false); }}
    >
      <DialogContent
        className="max-w-[440px]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{opts?.title || 'Please confirm'}</DialogTitle>
          {opts?.body ? <DialogDescription>{opts.body}</DialogDescription> : null}
        </DialogHeader>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-2">
          <Button
            ref={cancelRef}
            variant="outline"
            onClick={() => resolveConfirm(false)}
          >
            {opts?.cancelLabel || 'Cancel'}
          </Button>
          <Button
            className={TONE_CLASS[opts?.tone] || TONE_CLASS.default}
            onClick={() => resolveConfirm(true)}
          >
            {opts?.confirmLabel || 'Confirm'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PromptModal() {
  const { promptState } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const opts = promptState?.opts;
  const inputRef = useRef(null);

  return (
    <Dialog
      open={!!promptState}
      onOpenChange={(o) => { if (!o) resolvePrompt(null); }}
    >
      <DialogContent
        className="max-w-[440px]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          inputRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{opts?.title || 'Enter a value'}</DialogTitle>
          {opts?.body ? <DialogDescription>{opts.body}</DialogDescription> : null}
        </DialogHeader>
        <form
          onSubmit={(e) => { e.preventDefault(); resolvePrompt(promptState?.value ?? ''); }}
          className="mt-2"
        >
          {opts?.multiline ? (
            <textarea
              ref={inputRef}
              defaultValue={opts?.defaultValue || ''}
              placeholder={opts?.placeholder || ''}
              onChange={(e) => setPromptValue(e.target.value)}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring min-h-[80px]"
            />
          ) : (
            <Input
              ref={inputRef}
              defaultValue={opts?.defaultValue || ''}
              placeholder={opts?.placeholder || ''}
              onChange={(e) => setPromptValue(e.target.value)}
            />
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-4">
            <Button type="button" variant="outline" onClick={() => resolvePrompt(null)}>
              {opts?.cancelLabel || 'Cancel'}
            </Button>
            <Button type="submit" className={TONE_CLASS.default}>
              {opts?.confirmLabel || 'Save'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function DialogHost() {
  return (
    <>
      <ToastStack />
      <ConfirmModal />
      <PromptModal />
    </>
  );
}