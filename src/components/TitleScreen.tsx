import React from 'react';
import { SlidersHorizontal, Sword, UserPlus } from 'lucide-react';
import titleBgImg from '../assets/images/title_bg_1796225265714.jpg';

interface TitleScreenProps {
  hasSave: boolean;
  tutorialCompletedOnce: boolean;
  skipTutorialPreferred: boolean;
  onToggleSkipTutorial: (skip: boolean) => void;
  onStartOrContinue: () => void;
  onOpenCreator: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  tutorialCompletedOnce,
  skipTutorialPreferred,
  onToggleSkipTutorial,
  onStartOrContinue,
  onOpenCreator,
  onOpenSettings,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex flex-col justify-between overflow-hidden bg-[#0b0c10]"
      role="main"
      aria-label="Ashen Realm Title Screen"
    >
      {/* Illustrated Key-Art Backdrop with calm left negative space */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={titleBgImg}
          alt="Ruined stone temple village shrouded in mist and glowing amber runes"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-90"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(9,10,14,0.92) 0%, rgba(9,10,14,0.68) 42%, rgba(9,10,14,0.22) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,10,14,0.35) 0%, rgba(9,10,14,0) 40%, rgba(9,10,14,0.85) 100%)',
          }}
        />
      </div>

      {/* Top spacer */}
      <div className="relative z-10 h-10" />

      {/* Left-third negative space composition: Custom SVG Crest + Title + <= 3 Actions */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-8 md:px-14">
        <div className="max-w-lg">
          {/* Bespoke Inline SVG Title Emblem */}
          <svg
            viewBox="0 0 420 128"
            className="w-full max-w-[400px] h-auto mb-5"
            aria-label="Ashen Realm"
          >
            {/* Sword & Broken Sun Crest */}
            <g transform="translate(24, 14)">
              <circle
                cx="26"
                cy="48"
                r="22"
                fill="none"
                stroke="#d97706"
                strokeWidth="2"
                strokeDasharray="10 5"
                opacity="0.85"
              />
              <path
                d="M26 6 L31 58 L26 86 L21 58 Z"
                fill="#e7dec8"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <path d="M12 58 L40 58 L36 63 L16 63 Z" fill="#b45309" />
              <circle cx="26" cy="48" r="4" fill="#fbbf24" />
            </g>

            {/* Title Typography Lockup */}
            <text
              x="90"
              y="60"
              fill="#f5efe2"
              fontFamily="Cinzel, Georgia, serif"
              fontSize="40"
              fontWeight="700"
              letterSpacing="4"
            >
              ASHEN
            </text>
            <text
              x="92"
              y="98"
              fill="#d97706"
              fontFamily="Cinzel, Georgia, serif"
              fontSize="32"
              fontWeight="600"
              letterSpacing="9"
            >
              REALM
            </text>
            <line x1="92" y1="69" x2="365" y2="69" stroke="#78350f" strokeWidth="1.5" />
          </svg>

          <p className="mb-8 max-w-md text-base leading-relaxed text-stone-300">
            Awaken inside the ruined celestial shrine. Master steel, parry, and ember to break the
            Herald&apos;s curse.
          </p>

          {/* Primary Menu Actions (<= 3) */}
          <div className="flex flex-col items-start gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onStartOrContinue}
              className="group flex min-w-[240px] items-center justify-center gap-3 rounded border border-amber-500/70 bg-amber-700 px-7 py-3.5 text-sm font-semibold tracking-wider text-stone-50 shadow-lg transition-colors hover:bg-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer whitespace-nowrap"
            >
              <Sword className="h-4 w-4 text-amber-100" aria-hidden="true" />
              <span>{hasSave ? 'Continue Journey' : 'Begin Journey'}</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenCreator}
                className="flex items-center gap-2 rounded border border-stone-600/70 bg-[#14161e]/90 px-5 py-2.5 text-sm font-medium text-stone-200 transition-colors hover:border-amber-600/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <span>Create Warrior</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className="flex items-center gap-2 rounded border border-stone-700/70 bg-[#14161e]/90 px-5 py-2.5 text-sm font-medium text-stone-300 transition-colors hover:border-stone-500 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-4 w-4 text-stone-400" aria-hidden="true" />
                <span>Settings</span>
              </button>
            </div>

            <label
              className={`mt-1 flex items-center gap-2 text-xs ${
                tutorialCompletedOnce
                  ? 'text-stone-200 cursor-pointer hover:text-amber-200'
                  : 'text-stone-400 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                data-testid="title-skip-tutorial"
                disabled={!tutorialCompletedOnce}
                checked={tutorialCompletedOnce && skipTutorialPreferred}
                onChange={(e) => onToggleSkipTutorial(e.target.checked)}
                className="accent-amber-500 disabled:opacity-60"
              />
              <span>
                {tutorialCompletedOnce
                  ? 'Skip Awakening Tutorial (contextual beats remain active)'
                  : 'Skip Awakening Tutorial (Complete Awakening once to unlock)'}
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* Bottom single-line borderless control hint */}
      <div className="relative z-10 px-8 pb-6 md:px-14">
        <p className="text-xs tracking-wide text-stone-300 hud-stroke">
          A / D Move · Space Jump · Shift Dash · J Light · K Heavy · L Parry · U Spirit Bolt · R Heal · Esc Pause
        </p>
      </div>
    </div>
  );
};
