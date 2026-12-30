import React from 'react';
import { Delete, CornerDownLeft } from 'lucide-react';

export default function PinPad({ onDigit, onDelete, onSubmit, submitDisabled }) {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="grid grid-cols-3 gap-2.5 max-w-[280px] mx-auto w-full">
      {keys.map((n) => (
        <button
          key={n}
          onClick={() => onDigit(n)}
          className="h-16 rounded-xl bg-white text-gray-900 text-xl font-bold hover:bg-gray-100 active:scale-95 transition border border-gray-200 shadow-sm"
        >
          {n}
        </button>
      ))}
      <button
        onClick={onDelete}
        className="h-16 rounded-xl bg-gray-50 text-gray-500 hover:bg-gray-100 active:scale-95 transition flex items-center justify-center border border-gray-200"
      >
        <Delete className="w-5 h-5" />
      </button>
      <button
        onClick={() => onDigit('0')}
        className="h-16 rounded-xl bg-gray-800 text-white text-xl font-bold hover:bg-gray-700 active:scale-95 transition border border-gray-700"
      >
        0
      </button>
      <button
        onClick={onSubmit}
        disabled={submitDisabled}
        className="h-16 rounded-xl bg-blue-600 text-white hover:bg-blue-500 active:scale-95 disabled:opacity-40 disabled:active:scale-100 transition flex items-center justify-center"
      >
        <CornerDownLeft className="w-5 h-5" />
      </button>
    </div>
  );
}