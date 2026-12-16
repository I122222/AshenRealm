import React from 'react';
import type { DialoguePayload } from '../game/types';

interface DialogueModalProps {
  dialogue: DialoguePayload;
  onAction: (actionId: string) => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({ dialogue, onAction }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#0b0c10]/65 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={dialogue.speaker}
    >
      <div className="w-full max-w-2xl rounded border border-amber-700/60 bg-[#12141c] p-6 shadow-2xl">
        <div className="border-b border-stone-800 pb-3 mb-4">
          <h2 className="font-display text-lg font-bold text-amber-200">{dialogue.speaker}</h2>
          <p className="text-xs text-stone-400">{dialogue.title}</p>
        </div>

        <div className="space-y-3 text-sm leading-relaxed text-stone-200 mb-6">
          {dialogue.lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>

        <div className="flex justify-end gap-3">
          {(dialogue.choices ?? [{ label: 'Continue', actionId: 'close' }]).map((ch) => (
            <button
              key={ch.actionId}
              type="button"
              onClick={() => onAction(ch.actionId)}
              className="rounded border border-amber-600/80 bg-amber-800/80 px-5 py-2 text-xs font-semibold text-stone-50 hover:bg-amber-700 cursor-pointer"
            >
              {ch.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
