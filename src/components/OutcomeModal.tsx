import React from 'react';
import { ArrowRight, RotateCcw, Skull, Trophy } from 'lucide-react';
import type { RunSummaryStats } from '../game/types';

interface OutcomeModalProps {
  summary: RunSummaryStats;
  onPrimary: () => void;
  onContinueToForest?: () => void;
  onTitle: () => void;
}

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  summary,
  onPrimary,
  onContinueToForest,
  onTitle,
}) => {
  const isVictory = summary.outcome === 'victory';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#08090d]/90 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isVictory ? 'Victory Summary' : 'Defeat Summary'}
    >
      <div className="w-full max-w-lg border-y sm:border border-stone-800 bg-[#0d0f14] p-7 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center border-b border-amber-600/60">
          {isVictory ? (
            <Trophy className="h-6 w-6 text-amber-400" aria-hidden="true" />
          ) : (
            <Skull className="h-6 w-6 text-red-400" aria-hidden="true" />
          )}
        </div>

        <h2
          className={`font-display text-2xl font-bold tracking-wider ${
            isVictory ? 'text-amber-200' : 'text-red-300'
          }`}
        >
          {isVictory ? summary.endingTitle ?? 'Herald of Ash Vanquished' : 'You Fell to the Ash'}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-stone-300">
          {isVictory
            ? summary.endingSummary ??
              'You recovered the Dawnbreaker Fragment from Vaelkor in the Ashen Sanctum.'
            : `Fallen in ${summary.zoneReached}${
                summary.bossName && summary.bossHpRemainingPct !== undefined
                  ? ` · ${summary.bossName} at ${summary.bossHpRemainingPct}% HP`
                  : ''
              }`}
        </p>

        {!isVictory && summary.droppedShardsAmount && summary.droppedShardsAmount > 0 && (
          <div className="mt-3 border-l-2 border-sky-400 bg-sky-950/30 px-3 py-2 text-left text-xs text-sky-200">
            {summary.droppedShardsAmount} Ash Shards remain at{' '}
            {summary.droppedShardsZone ?? summary.zoneReached} — return to reclaim them.
          </div>
        )}

        <div className="my-6 grid grid-cols-2 sm:grid-cols-4 divide-x divide-stone-800/80 border-y border-stone-800/80 py-3.5 font-mono-nums">
          <div>
            <div className="text-[11px] text-stone-400">Clear Time</div>
            <div className="text-base font-semibold text-stone-100">{summary.clearTimeSec}s</div>
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Parries</div>
            <div className="text-base font-semibold text-sky-300">{summary.parriesLanded}</div>
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Spared</div>
            <div className="text-base font-semibold text-emerald-300">{summary.sparedCount}</div>
          </div>
          <div>
            <div className="text-[11px] text-stone-400">Resolve</div>
            <div className="text-base font-semibold text-amber-300">{summary.resolve}</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
          {isVictory && onContinueToForest && (
            <button
              type="button"
              data-start="true"
              onClick={onContinueToForest}
              className="flex w-full sm:w-auto items-center justify-center gap-2 border border-emerald-500/80 bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-stone-50 hover:bg-emerald-600 cursor-pointer whitespace-nowrap"
            >
              <span>Continue to Whispering Forest</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            data-start={!isVictory ? 'true' : undefined}
            onClick={onPrimary}
            className={`flex w-full sm:w-auto items-center justify-center gap-2 border px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap ${
              isVictory
                ? 'border-amber-600/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70'
                : 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600'
            }`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>{isVictory ? 'New Run' : 'Respawn at Shrine'}</span>
          </button>

          <button
            type="button"
            onClick={onTitle}
            className="w-full sm:w-auto border border-stone-700 bg-stone-900 px-5 py-2.5 text-sm font-medium text-stone-200 hover:border-stone-500 hover:text-white cursor-pointer whitespace-nowrap"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
};
