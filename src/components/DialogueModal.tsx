import React from 'react';
import type { DialoguePayload } from '../game/types';

interface DialogueModalProps {
  dialogue: DialoguePayload;
  onAction: (actionId: string) => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({ dialogue, onAction }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#08090d]/70 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={dialogue.speaker}
    >
      <div className="w-full max-w-2xl border-y border-amber-600/60 bg-[#0c0e13]/96 px-6 py-5 shadow-2xl">
        <div className="border-b border-stone-800/80 pb-2.5 mb-3.5">
          <h2 className="font-display text-lg font-bold text-amber-200">{dialogue.speaker}</h2>
          <p className="text-xs text-stone-300">{dialogue.title}</p>
        </div>

        <div className="space-y-2.5 text-sm leading-relaxed text-stone-100 mb-5">
          {dialogue.lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          {(dialogue.choices ?? [{ label: 'Continue', actionId: 'close' }]).map((ch) => (
            <button
              key={ch.actionId}
              type="button"
              onClick={() => onAction(ch.actionId)}
              className="border border-amber-500/80 bg-amber-800/85 px-5 py-2 text-xs font-semibold text-stone-50 hover:bg-amber-700 cursor-pointer whitespace-nowrap"
            >
              {ch.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
