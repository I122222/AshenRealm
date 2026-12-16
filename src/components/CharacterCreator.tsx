import React, { useState } from 'react';
import { ArrowLeft, Shield, Sword } from 'lucide-react';
import { ARMOR_SWATCHES, CLOAK_SWATCHES, DEFAULT_CHARACTER } from '../game/constants';
import { getOriginBonus } from '../game/rules';
import type { CharacterConfig, CharacterOrigin, HelmStyle } from '../game/types';

interface CharacterCreatorProps {
  initial: CharacterConfig;
  onConfirm: (config: CharacterConfig) => void;
  onCancel: () => void;
}

const ORIGINS: CharacterOrigin[] = ['vanguard', 'shadowblade', 'ashcaster'];
const HELMS: { id: HelmStyle; label: string }[] = [
  { id: 'hood', label: 'Watcher Hood' },
  { id: 'horned', label: 'Horned Crest' },
  { id: 'crown', label: 'Ashen Crown' },
];

export const CharacterCreator: React.FC<CharacterCreatorProps> = ({
  initial,
  onConfirm,
  onCancel,
}) => {
  const [config, setConfig] = useState<CharacterConfig>({
    ...DEFAULT_CHARACTER,
    ...initial,
  });
  const [error, setError] = useState<string | null>(null);

  const originInfo = getOriginBonus(config.origin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = config.name.trim();
    if (trimmed.length < 2) {
      setError('Enter a guardian name of at least 2 characters.');
      return;
    }
    setError(null);
    onConfirm({ ...config, name: trimmed });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0c10]/95 p-4 md:p-8 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Warrior Creation"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-4xl rounded border border-stone-700/70 bg-[#12141c] p-6 md:p-8 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-stone-800 pb-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-stone-100">
              Forge Your Guardian
            </h2>
            <p className="text-sm text-stone-400">
              Shape the fallen sentinel awakening in Ashen Village.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-2 rounded border border-stone-700 bg-stone-900/80 px-4 py-2 text-xs font-medium text-stone-300 hover:border-stone-500 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Live SVG Character Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-between rounded border border-stone-800 bg-[#0d0f15] p-6">
            <div className="text-center">
              <span className="text-xs uppercase tracking-widest text-amber-500 font-semibold">
                {originInfo.label}
              </span>
              <h3 className="font-display text-xl text-stone-100 mt-1">
                {config.name.trim() || 'Unnamed Guardian'}
              </h3>
            </div>

            <svg viewBox="0 0 160 180" className="my-4 h-48 w-44" aria-hidden="true">
              {/* Ambient rune circle behind warrior */}
              <circle
                cx="80"
                cy="102"
                r="58"
                fill="none"
                stroke={config.cloakColor}
                strokeWidth="1.5"
                strokeDasharray="6 6"
                opacity="0.45"
              />
              {/* Trailing Cloak */}
              <path
                d="M72 68 L36 146 L68 140 L84 72 Z"
                fill={config.cloakColor}
                opacity="0.92"
              />
              {/* Legs */}
              <rect x="68" y="114" width="10" height="36" fill="#1e293b" />
              <rect x="84" y="114" width="10" height="36" fill="#1e293b" />
              {/* Armor Torso */}
              <rect x="64" y="68" width="34" height="48" rx="2" fill={config.armorTint} />
              {/* Cloak Mantle */}
              <rect x="60" y="64" width="42" height="14" rx="2" fill={config.cloakColor} />
              {/* Head */}
              <rect x="68" y="42" width="26" height="24" rx="2" fill="#1e293b" />
              <rect x="83" y="50" width="9" height="4" fill="#fbbf24" />
              {/* Helm Style */}
              {config.helmStyle === 'hood' && (
                <path d="M64 66 L66 37 L96 40 L78 58 Z" fill={config.cloakColor} />
              )}
              {config.helmStyle === 'horned' && (
                <>
                  <rect x="65" y="28" width="6" height="16" fill="#cbd5e1" />
                  <rect x="90" y="28" width="6" height="16" fill="#cbd5e1" />
                </>
              )}
              {config.helmStyle === 'crown' && (
                <path
                  d="M67 42 L67 30 L74 36 L81 26 L88 36 L95 30 L95 42 Z"
                  fill="#f59e0b"
                />
              )}
              {/* Broadsword */}
              <rect x="94" y="88" width="42" height="5" fill="#e2e8f0" />
              <rect x="91" y="83" width="6" height="15" fill="#b45309" />
            </svg>

            <div className="w-full border-t border-stone-800 pt-3 text-xs text-stone-400 flex items-center justify-between font-mono-nums">
              <span>HP +{originInfo.hpBonus}</span>
              <span>Stamina +{originInfo.staminaBonus}</span>
              <span>ATK +{originInfo.damageBonus}</span>
            </div>
          </div>

          {/* Customization Controls */}
          <div className="md:col-span-7 flex flex-col gap-5">
            <div>
              <label
                htmlFor="guardian-name"
                className="block text-xs font-semibold uppercase tracking-wider text-stone-400 mb-1.5"
              >
                Guardian Name
              </label>
              <input
                id="guardian-name"
                type="text"
                maxLength={18}
                value={config.name}
                onChange={(e) => {
                  setConfig({ ...config, name: e.target.value });
                  if (error) setError(null);
                }}
                className="w-full rounded border border-stone-700 bg-[#0b0c10] px-3.5 py-2.5 text-sm text-stone-100 focus:border-amber-500 focus:outline-none"
                placeholder="Enter warrior name..."
              />
              {error && <p className="mt-1.5 text-xs text-red-400">{error}</p>}
            </div>

            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
                Origin Oath
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ORIGINS.map((orig) => {
                  const info = getOriginBonus(orig);
                  const active = config.origin === orig;
                  return (
                    <button
                      key={orig}
                      type="button"
                      onClick={() => setConfig({ ...config, origin: orig })}
                      className={`rounded border p-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-500 bg-amber-950/30 text-stone-100'
                          : 'border-stone-800 bg-[#0d0f15] text-stone-400 hover:border-stone-600'
                      }`}
                    >
                      <div className="text-xs font-semibold text-stone-100">{info.label}</div>
                      <div className="mt-1 text-[11px] leading-snug text-stone-400">
                        {info.tagline}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
                  Cloak Dye
                </span>
                <div className="flex flex-wrap gap-2">
                  {CLOAK_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={`Cloak ${sw.name}`}
                      onClick={() => setConfig({ ...config, cloakColor: sw.hex })}
                      className={`h-8 w-8 rounded border-2 transition-transform cursor-pointer ${
                        config.cloakColor === sw.hex
                          ? 'border-amber-400 scale-110'
                          : 'border-stone-700'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
                  Armor Finish
                </span>
                <div className="flex flex-wrap gap-2">
                  {ARMOR_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      aria-label={`Armor ${sw.name}`}
                      onClick={() => setConfig({ ...config, armorTint: sw.hex })}
                      className={`h-8 w-8 rounded border-2 transition-transform cursor-pointer ${
                        config.armorTint === sw.hex
                          ? 'border-amber-400 scale-110'
                          : 'border-stone-700'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
                Helm Silhouette
              </span>
              <div className="flex flex-wrap gap-2">
                {HELMS.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setConfig({ ...config, helmStyle: h.id })}
                    className={`flex items-center gap-1.5 rounded border px-3.5 py-2 text-xs font-medium cursor-pointer ${
                      config.helmStyle === h.id
                        ? 'border-amber-500 bg-amber-950/35 text-amber-200'
                        : 'border-stone-800 bg-[#0d0f15] text-stone-300 hover:border-stone-600'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{h.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-auto pt-3 flex justify-end">
              <button
                type="submit"
                data-start="true"
                className="flex items-center gap-2.5 rounded border border-amber-500/80 bg-amber-700 px-7 py-3 text-sm font-semibold tracking-wider text-stone-50 hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
              >
                <Sword className="h-4 w-4" aria-hidden="true" />
                <span>Enter the Realm</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
