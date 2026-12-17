import React from 'react';
import { Compass, Flame, Heart, Shield, Sparkles, Sword, Zap } from 'lucide-react';
import { SHRINE_LOCATIONS } from '../game/levelData';
import { getLevelUpCost } from '../game/rules';
import type { ComputedStats, SaveDataV1 } from '../game/types';

interface ShrineModalProps {
  save: SaveDataV1;
  stats: ComputedStats;
  onLevelUp: (attr: 'vitality' | 'strength' | 'endurance') => void;
  onFastTravel: (shrineId: string) => void;
  onOpenSkillTree: () => void;
  onLeave: () => void;
}

export const ShrineModal: React.FC<ShrineModalProps> = ({
  save,
  stats,
  onLevelUp,
  onFastTravel,
  onOpenSkillTree,
  onLeave,
}) => {
  const cost = getLevelUpCost(save.level);
  const canAfford = save.ashShards >= cost;
  const discoveredShrines = SHRINE_LOCATIONS.filter((s) =>
    save.discoveredShrines.includes(s.id)
  );

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#08090d]/88 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ashen Save Shrine"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto border-y sm:border border-amber-700/50 bg-[#0d0f14] p-6 md:p-8 shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-800/90 pb-4 mb-5">
          <div className="flex items-center gap-3">
            <Flame className="h-6 w-6 text-amber-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-2xl font-bold text-stone-100">
                Ashen Save Shrine
              </h2>
              <p className="text-xs text-stone-300">
                Vitality and flasks restored · Progress saved locally
              </p>
            </div>
          </div>
          <div className="text-right font-mono-nums">
            <div className="text-sm font-semibold text-amber-300">
              {save.ashShards} Ash Shards
            </div>
            <div className="text-xs text-stone-300">Level {save.level}</div>
          </div>
        </div>

        {/* Stat Summary Strip */}
        <div className="grid grid-cols-3 divide-x divide-stone-800/90 mb-6 border-y border-stone-800/80 py-3 text-xs font-mono-nums">
          <div className="pr-3">
            <div className="text-stone-400">Max Vitality</div>
            <div className="text-base font-semibold text-stone-100">{stats.maxHp} HP</div>
          </div>
          <div className="px-4">
            <div className="text-stone-400">Attack Power</div>
            <div className="text-base font-semibold text-stone-100">{stats.baseDamage} DMG</div>
          </div>
          <div className="pl-4">
            <div className="text-stone-400">Max Stamina</div>
            <div className="text-base font-semibold text-stone-100">{stats.maxStamina} STM</div>
          </div>
        </div>

        {/* Level Up Attributes */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-300">
              Channel Ash Shards to Ascend
            </h3>
            <span className="text-xs font-mono-nums text-amber-300">
              Next Level Cost: {cost} Shards
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onLevelUp('vitality')}
              className={`border-l-2 p-3 text-left transition-colors ${
                canAfford
                  ? 'border-red-400 bg-[#12151d] hover:bg-[#171b26] cursor-pointer'
                  : 'border-stone-700 bg-[#0a0c10] text-stone-400 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-100">
                  <Heart className="h-4 w-4 text-red-400" aria-hidden="true" />
                  Vitality
                </span>
                <span className="font-mono-nums text-xs text-amber-300">
                  Lv.{save.attributes.vitality}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-stone-300">+18 Max HP &amp; +Defense</p>
            </button>

            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onLevelUp('strength')}
              className={`border-l-2 p-3 text-left transition-colors ${
                canAfford
                  ? 'border-amber-400 bg-[#12151d] hover:bg-[#171b26] cursor-pointer'
                  : 'border-stone-700 bg-[#0a0c10] text-stone-400 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-100">
                  <Sword className="h-4 w-4 text-amber-400" aria-hidden="true" />
                  Strength
                </span>
                <span className="font-mono-nums text-xs text-amber-300">
                  Lv.{save.attributes.strength}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-stone-300">+4 Base Blade &amp; Bolt Damage</p>
            </button>

            <button
              type="button"
              disabled={!canAfford}
              onClick={() => onLevelUp('endurance')}
              className={`border-l-2 p-3 text-left transition-colors ${
                canAfford
                  ? 'border-emerald-400 bg-[#12151d] hover:bg-[#171b26] cursor-pointer'
                  : 'border-stone-700 bg-[#0a0c10] text-stone-400 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-100">
                  <Zap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Endurance
                </span>
                <span className="font-mono-nums text-xs text-amber-300">
                  Lv.{save.attributes.endurance}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-stone-300">+14 Max Stamina &amp; Regen</p>
            </button>
          </div>
        </div>

        {/* Fast Travel */}
        {discoveredShrines.length > 1 && (
          <div className="mb-6 border-t border-stone-800/80 pt-4">
            <div className="flex items-center gap-1.5 mb-2.5 text-xs font-semibold uppercase tracking-wider text-stone-300">
              <Compass className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Fast Travel Between Shrines</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {discoveredShrines.map((sh) => {
                const isCurrent = save.lastShrineId === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => onFastTravel(sh.id)}
                    className={`flex items-center justify-between border-l-2 px-3 py-2 text-xs font-medium ${
                      isCurrent
                        ? 'border-amber-400 bg-amber-950/25 text-amber-200 cursor-default'
                        : 'border-stone-700 bg-[#0a0c10] text-stone-200 hover:border-amber-400 cursor-pointer'
                    }`}
                  >
                    <span>{sh.name}</span>
                    <span className="text-[11px] text-stone-300">
                      {isCurrent ? 'Current' : 'Travel'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-800/90 pt-4">
          <button
            type="button"
            onClick={onOpenSkillTree}
            className="flex items-center gap-2 border border-amber-500/70 bg-amber-950/40 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Open Skill Tree</span>
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="flex items-center gap-2 border border-stone-600 bg-stone-800 px-5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-700 cursor-pointer whitespace-nowrap"
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Leave Shrine [Esc]</span>
          </button>
        </div>
      </div>
    </div>
  );
};
