import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  Anchor,
  Backpack,
  Camera,
  Compass,
  Flame,
  FlaskConical,
  Heart,
  Info,
  Map as MapIcon,
  Pause,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  AWAKENING_LEVER_GATE_COL,
  CRYPT_GATE_COL,
  CRYPT_PUZZLE_GATE_COL,
  ROOM_ZONES,
  SAINT_ARENA_GATE_COL,
  SANCTUM_EAST_GATE_COL,
  SANCTUM_GATE_COL,
  SHORTCUT_GATE_COL,
  WORLD_HEIGHT_TILES,
  WORLD_WIDTH_TILES,
} from '../game/levelData';
import {
  computeHudVisibilityState,
  formatKeyLabel,
  getResolveTitle,
} from '../game/rules';
import type { ActionKey, BossOutcome, HudMeterSnapshot, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  subscribeMeters?: (listener: (meters: HudMeterSnapshot) => void) => () => void;
  muted: boolean;
  photoMode: boolean;
  onExitPhotoMode: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenMenu: (tab: 'inventory' | 'skills' | 'map' | 'abilities' | 'bestiary') => void;
  onVirtualAction: (action: ActionKey, down: boolean) => void;
  onQteAction: (
    kindAction: 'hit' | 'left' | 'right' | 'dash' | 'choice',
    choiceId?: string
  ) => void;
  onMercyChoice: (outcome: BossOutcome) => void;
  onSpareNearby: () => void;
  onUseTonic: () => void;
  onUseAntidote: () => void;
}

const TAPER_CLIP = 'polygon(0 0, 100% 0, calc(100% - 7px) 100%, 0 100%)';

interface TaperedBarProps {
  ratio: number;
  ghostRatio?: number;
  heightClass: string;
  fillClass: string;
  ghostClass?: string;
  trackClass?: string;
  fillRef?: React.Ref<HTMLDivElement>;
  ghostRef?: React.Ref<HTMLDivElement>;
}

const TaperedBar: React.FC<TaperedBarProps> = ({
  ratio,
  ghostRatio,
  heightClass,
  fillClass,
  ghostClass = 'bg-amber-200/70',
  trackClass = 'bg-[#090a0f]/85',
  fillRef,
  ghostRef,
}) => {
  const clamped = Math.max(0, Math.min(1, ratio));
  const clampedGhost =
    ghostRatio !== undefined ? Math.max(clamped, Math.min(1, ghostRatio)) : undefined;

  return (
    <div
      className={`relative w-full overflow-hidden ${heightClass} ${trackClass}`}
      style={{ clipPath: TAPER_CLIP }}
    >
      {clampedGhost !== undefined && (
        <div
          ref={ghostRef}
          className={`absolute inset-0 origin-left transition-transform duration-150 will-change-transform ${ghostClass}`}
          style={{ transform: `scaleX(${clampedGhost})` }}
        />
      )}
      <div
        ref={fillRef}
        className={`absolute inset-0 origin-left will-change-transform ${fillClass}`}
        style={{ transform: `scaleX(${clamped})` }}
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/15" />
    </div>
  );
};

const HudMinimapRooms = React.memo(({ discoveredKey }: { discoveredKey: string }) => {
  const knownSet = new Set(discoveredKey ? discoveredKey.split(',') : []);
  return (
    <>
      {ROOM_ZONES.map((r) => {
        const isTunnel = r.id === 'underground_tunnel';
        return (
          <rect
            key={r.id}
            x={r.x1}
            y={isTunnel ? 24 : 0}
            width={r.x2 - r.x1}
            height={isTunnel ? 9 : 22}
            fill={knownSet.has(r.id) ? r.ambientHue : '#0b0c12'}
            opacity="0.72"
          />
        );
      })}
      <rect x="0" y="22" width={WORLD_WIDTH_TILES} height="2" fill="#27272a" />
      <rect x={AWAKENING_LEVER_GATE_COL} y="16" width="2" height="6" fill="#92400e" />
    </>
  );
});

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  subscribeMeters,
  muted,
  photoMode,
  onExitPhotoMode,
  onToggleMute,
  onOpenPause,
  onOpenMenu,
  onVirtualAction,
  onQteAction,
  onMercyChoice,
  onSpareNearby,
  onUseTonic,
  onUseAntidote,
}) => {
  const hpFillRef = useRef<HTMLDivElement>(null);
  const hpGhostRef = useRef<HTMLDivElement>(null);
  const hpTextRef = useRef<HTMLSpanElement>(null);
  const stamFillRef = useRef<HTMLDivElement>(null);
  const stamTextRef = useRef<HTMLSpanElement>(null);
  const wrathFillRef = useRef<HTMLDivElement>(null);
  const wrathTextRef = useRef<HTMLSpanElement>(null);
  const poisonFillRef = useRef<HTMLDivElement>(null);
  const poisonTextRef = useRef<HTMLSpanElement>(null);
  const bossMobileFillRef = useRef<HTMLDivElement>(null);
  const bossMobileTextRef = useRef<HTMLSpanElement>(null);
  const bossDesktopFillRef = useRef<HTMLDivElement>(null);
  const bossDesktopTextRef = useRef<HTMLSpanElement>(null);
  const spiritFillRef = useRef<HTMLDivElement>(null);
  const spiritTextRef = useRef<HTMLSpanElement>(null);
  const qteTimeFillRef = useRef<HTMLDivElement>(null);
  const qteTimeTextRef = useRef<HTMLSpanElement>(null);
  const qteCursorRef = useRef<HTMLDivElement>(null);
  const qteMashFillRef = useRef<HTMLDivElement>(null);
  const qteHoldFillRef = useRef<HTMLDivElement>(null);

  const ultKey = formatKeyLabel(hud.keyBindings.ultimate);
  const antKey = formatKeyLabel(hud.keyBindings.antidote);
  const hasAntidotes = hud.antidoteCharges > 0;

  useEffect(() => {
    if (!subscribeMeters) return;
    return subscribeMeters((m) => {
      const hpR = Math.max(0, Math.min(1, m.hp / Math.max(1, m.maxHp)));
      const ghostR = Math.max(hpR, Math.min(1, m.ghostHp / Math.max(1, m.maxHp)));
      if (hpFillRef.current) hpFillRef.current.style.transform = `scaleX(${hpR})`;
      if (hpGhostRef.current) hpGhostRef.current.style.transform = `scaleX(${ghostR})`;
      if (hpTextRef.current) hpTextRef.current.textContent = `${m.hp}/${m.maxHp}`;

      const stamR = Math.max(0, Math.min(1, m.stamina / Math.max(1, m.maxStamina)));
      if (stamFillRef.current) stamFillRef.current.style.transform = `scaleX(${stamR})`;
      if (stamTextRef.current) stamTextRef.current.textContent = String(m.stamina);

      const ultR = Math.max(0, Math.min(1, m.ultimate / 100));
      const ultP = Math.round(ultR * 100);
      if (wrathFillRef.current) wrathFillRef.current.style.transform = `scaleX(${ultR})`;
      if (wrathTextRef.current) {
        wrathTextRef.current.textContent =
          ultP >= 100 ? `WRATH READY [${ultKey}]` : `WRATH ${ultP}%`;
      }

      if (poisonFillRef.current) {
        const pR = m.isPoisoned ? 1 : Math.max(0, Math.min(1, m.poisonBuildup / 100));
        poisonFillRef.current.style.transform = `scaleX(${pR})`;
      }
      if (poisonTextRef.current) {
        poisonTextRef.current.textContent = m.isPoisoned
          ? hasAntidotes
            ? `[${antKey}] Cure`
            : 'Seek Shrine'
          : `${Math.round(Math.max(0, Math.min(1, m.poisonBuildup / 100)) * 100)}%`;
      }

      if (m.bossHp !== null && m.bossMaxHp !== null) {
        const bR = Math.max(0, Math.min(1, m.bossHp / Math.max(1, m.bossMaxHp)));
        if (bossMobileFillRef.current) bossMobileFillRef.current.style.transform = `scaleX(${bR})`;
        if (bossMobileTextRef.current) bossMobileTextRef.current.textContent = `${m.bossHp}/${m.bossMaxHp}`;
        if (bossDesktopFillRef.current) bossDesktopFillRef.current.style.transform = `scaleX(${bR})`;
        if (bossDesktopTextRef.current) bossDesktopTextRef.current.textContent = `${m.bossHp} / ${m.bossMaxHp}`;
      }

      if (m.spiritSoulHp !== null && m.spiritSoulMaxHp !== null && m.spiritTimeRemaining !== null) {
        const sR = Math.max(0, Math.min(1, m.spiritSoulHp / Math.max(1, m.spiritSoulMaxHp)));
        if (spiritFillRef.current) spiritFillRef.current.style.transform = `scaleX(${sR})`;
        if (spiritTextRef.current) {
          spiritTextRef.current.textContent = `${m.spiritTimeRemaining.toFixed(1)}s · Soul ${m.spiritSoulHp}/${m.spiritSoulMaxHp}`;
        }
      }

      if (m.qteTimeLeftRatio !== null) {
        if (qteTimeFillRef.current) qteTimeFillRef.current.style.transform = `scaleX(${m.qteTimeLeftRatio})`;
        if (qteTimeTextRef.current) qteTimeTextRef.current.textContent = `${Math.round(m.qteTimeLeftRatio * 100)}%`;
      }
      if (m.qteProgress !== null) {
        if (qteCursorRef.current) qteCursorRef.current.style.left = `${m.qteProgress * 100}%`;
        if (qteMashFillRef.current) qteMashFillRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, m.qteProgress))})`;
        if (qteHoldFillRef.current) qteHoldFillRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, m.qteProgress))})`;
      }
    });
  }, [subscribeMeters, ultKey, antKey, hasAntidotes]);

  if (photoMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-center pb-6">
        <button
          type="button"
          onClick={onExitPhotoMode}
          className="pointer-events-auto flex items-center gap-2 border-b border-amber-400/70 bg-[#0b0c10]/85 px-5 py-2 text-xs font-medium text-stone-100 hover:text-amber-300 cursor-pointer transition-opacity duration-150"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span>Exit Photo Mode</span>
        </button>
      </div>
    );
  }

  const hpRatio = Math.max(0, Math.min(1, hud.hp / Math.max(1, hud.maxHp)));
  const ghostRatio = Math.max(hpRatio, Math.min(1, hud.ghostHp / Math.max(1, hud.maxHp)));
  const stamRatio = Math.max(0, Math.min(1, hud.stamina / Math.max(1, hud.maxStamina)));
  const ultRatio = Math.max(0, Math.min(1, hud.ultimate / 100));
  const ultPct = Math.round(ultRatio * 100);
  const poisonRatio = Math.max(0, Math.min(1, hud.poisonBuildup / 100));
  const resolveInfo = getResolveTitle(hud.resolve);

  const vis = computeHudVisibilityState({
    minimalHudFade: hud.minimalHudFade,
    hp: hud.hp,
    maxHp: hud.maxHp,
    staminaActiveTimer: hud.staminaActiveTimer,
    hasBoss: Boolean(hud.boss),
    spiritRealmActive: Boolean(hud.spiritRealm?.active),
    objectiveHighlightTimer: hud.objectiveHighlightTimer,
    resolveExpandedTimer: hud.resolveExpandedTimer,
    hasGrappleTarget: Boolean(hud.grappleTargetLabel),
    grappleCooldown: hud.grappleCooldown,
    hasPoison: hud.poisonBuildup > 0 || hud.isPoisoned,
    hasDroppedShards: Boolean(hud.droppedShards),
  });

  const healKey = formatKeyLabel(hud.keyBindings.heal);
  const grappleKey = formatKeyLabel(hud.keyBindings.grapple);
  const leftKey = formatKeyLabel(hud.keyBindings.left);
  const rightKey = formatKeyLabel(hud.keyBindings.right);
  const dashKey = formatKeyLabel(hud.keyBindings.dash);
  const lightKey = formatKeyLabel(hud.keyBindings.lightAttack);
  const interactKey = formatKeyLabel(hud.keyBindings.interact);

  // Strict Non-Overlapping Banner Priority: Tier 1 > Tier 2 > Tier 3
  const showTier1 = Boolean(hud.bossBanner);
  const showTier2 = !showTier1 && Boolean(hud.outcomeScene);
  const showTier3 = !showTier1 && !showTier2 && Boolean(hud.toastMessage);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col p-3 sm:p-4 md:p-5">
      {/* TOP BAR: Sleek Souls-like Bars | Contextual Objective | Minimalist Map & Controls */}
      <div className="shrink-0 flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-2 sm:gap-4">
          {/* Top-Left: Borderless Souls-like Tapered Bars & Contextual Status Strip */}
          <div className="flex flex-col gap-1.5 min-w-[175px] sm:min-w-[260px] max-w-[300px]">
            <div
              className={`rounded-sm bg-gradient-to-r from-[#0b0c10]/80 via-[#0b0c10]/45 to-transparent pr-4 pl-1.5 py-1 transition-opacity duration-200 ${
                vis.vitalityDimmed ? 'opacity-75' : 'opacity-100'
              }`}
            >
              {/* Vitality Line */}
              <div className="flex items-center justify-between text-[0.7rem] mb-0.5 hud-stroke">
                <span className="flex items-center gap-1.5 font-semibold tracking-wider text-stone-100">
                  <Heart className="h-3 w-3 text-red-400" aria-hidden="true" />
                  <span>VITALITY</span>
                </span>
                <span ref={hpTextRef} className="font-mono-nums text-stone-100 font-semibold">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <TaperedBar
                ratio={hpRatio}
                ghostRatio={ghostRatio}
                fillRef={hpFillRef}
                ghostRef={hpGhostRef}
                heightClass="h-2.5"
                fillClass="bg-gradient-to-r from-red-700 to-red-500"
              />

              {/* Stamina Hairline (Fades smoothly when idle at 100%) */}
              <div
                className={`mt-1.5 ${
                  vis.staminaVisible
                    ? 'opacity-100 transition-opacity duration-0'
                    : 'opacity-0 transition-opacity duration-200'
                }`}
              >
                <div className="flex items-center justify-between text-[0.65rem] text-stone-100 mb-0.5 hud-stroke">
                  <span className="flex items-center gap-1 font-medium tracking-wider">
                    {hud.isGuarding ? (
                      <Shield className="h-2.5 w-2.5 text-sky-300" aria-hidden="true" />
                    ) : (
                      <Zap className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                    )}
                    <span>
                      STAMINA{hud.isGuarding ? ' · GUARD' : hud.isSprinting ? ' · SPRINT' : ''}
                    </span>
                  </span>
                  <span ref={stamTextRef} className="font-mono-nums">{hud.stamina}</span>
                </div>
                <TaperedBar
                  ratio={stamRatio}
                  fillRef={stamFillRef}
                  heightClass="h-1.5"
                  fillClass="bg-gradient-to-r from-emerald-600 to-emerald-400"
                />
              </div>

              {/* Celestial Wrath Hairline (Independent from Spirit) */}
              <div
                className="mt-1.5 flex items-center gap-2.5 pointer-events-auto"
                title={`Celestial Wrath (${ultPct}%) — Charged by melee hits, parries & Celestial Wells. Does not decay. Cast Celestial Judgement [${ultKey}] at 100%. Separate from Spirit.`}
              >
                <div className="flex-1">
                  <TaperedBar
                    ratio={ultRatio}
                    fillRef={wrathFillRef}
                    heightClass="h-1"
                    fillClass={ultPct >= 100 ? 'bg-amber-400' : 'bg-amber-600'}
                  />
                </div>
                <span
                  className={`flex items-center gap-1 text-[0.65rem] font-mono-nums hud-stroke whitespace-nowrap ${
                    ultPct >= 100 ? 'font-bold text-amber-300' : 'text-stone-100'
                  }`}
                >
                  <Flame
                    className={`h-3 w-3 ${ultPct >= 100 ? 'text-amber-300' : 'text-amber-500'}`}
                    aria-hidden="true"
                  />
                  <span ref={wrathTextRef}>
                    {ultPct >= 100 ? `WRATH READY [${ultKey}]` : `WRATH ${ultPct}%`}
                  </span>
                </span>
              </div>
            </div>

            {/* Inline Quick Slots & Shards (Zero Box Borders) */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1.5 text-xs hud-stroke">
              <div
                className="flex items-center gap-1"
                aria-label={`Healing Flasks ${hud.flasks} of ${hud.maxFlasks}`}
              >
                {Array.from({ length: hud.maxFlasks }).map((_, idx) => {
                  const full = idx < hud.flasks;
                  return (
                    <svg key={idx} viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                      <path
                        d="M9 3h6v3l3 5v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8l3-5V3z"
                        fill={full ? '#d97706' : '#18181b'}
                        stroke={full ? '#fde68a' : '#71717a'}
                        strokeWidth="1.8"
                      />
                      {full && <path d="M8 13h8v5H8z" fill="#fbbf24" />}
                    </svg>
                  );
                })}
                <span className="text-[0.65rem] text-stone-200 font-mono-nums">[{healKey}]</span>
              </div>

              {hud.tonicCharges > 0 && (
                <button
                  type="button"
                  onClick={onUseTonic}
                  className="pointer-events-auto flex items-center gap-1 text-[0.7rem] font-semibold text-sky-200 hover:text-sky-100 cursor-pointer"
                  title="Use Ash Tonic [V]"
                >
                  <Sparkles className="h-3 w-3 text-sky-300" aria-hidden="true" />
                  <span>×{hud.tonicCharges} [V]</span>
                </button>
              )}

              {hud.antidoteCharges > 0 && (
                <button
                  type="button"
                  onClick={onUseAntidote}
                  data-testid="hud-antidote-btn"
                  className={`pointer-events-auto flex items-center gap-1 text-[0.7rem] font-semibold cursor-pointer ${
                    hud.isPoisoned || hud.poisonBuildup > 0
                      ? 'text-emerald-200 underline decoration-emerald-400 underline-offset-4'
                      : 'text-emerald-300 hover:text-emerald-100'
                  }`}
                  title={`Drink Antidote Draught [${antKey}] — Purges Poison & Buildup`}
                >
                  <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>×{hud.antidoteCharges} [{antKey}]</span>
                </button>
              )}

              <span data-testid="hud-shards" className="font-mono-nums text-amber-200 font-semibold">
                {hud.ashShards} Shards
              </span>
              <span className="font-mono-nums text-[0.7rem] text-stone-200">Lv.{hud.level}</span>
            </div>

            {/* Contextual Poison Meter */}
            {vis.poisonVisible && (
              <div
                data-testid="poison-meter"
                className="pl-1.5 pr-4 py-1 bg-gradient-to-r from-[#091811]/85 to-transparent"
              >
                <div className="flex items-center justify-between text-[0.7rem] font-semibold text-emerald-200 mb-0.5 hud-stroke">
                  <span className="flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 text-lime-300" aria-hidden="true" />
                    <span>{hud.isPoisoned ? 'POISONED (Healing -40%)' : 'POISON BUILDUP'}</span>
                  </span>
                  <span ref={poisonTextRef} className="font-mono-nums">
                    {hud.isPoisoned
                      ? hud.antidoteCharges > 0
                        ? `[${antKey}] Cure`
                        : 'Seek Shrine'
                      : `${Math.round(poisonRatio * 100)}%`}
                  </span>
                </div>
                <TaperedBar
                  ratio={hud.isPoisoned ? 1 : poisonRatio}
                  fillRef={poisonFillRef}
                  heightClass="h-1.5"
                  fillClass={hud.isPoisoned ? 'bg-lime-400' : 'bg-emerald-400'}
                />
              </div>
            )}

            {/* Contextual Secondary Row: Resolve (Collapsed icon unless changed for 3s) + Grapple + Remnant */}
            <div className="flex flex-wrap items-center gap-3 px-1.5 pt-0.5 text-[0.7rem] hud-stroke">
              <div
                data-testid="hud-resolve-badge"
                title={`Resolve ${hud.resolve}/100 (${resolveInfo.label}) — Shapes NPC trust, endings & rewards. Spare foes to raise; Absorb to darken.`}
                className={`pointer-events-auto inline-flex items-center gap-1.5 transition-all duration-200 ${
                  vis.resolveExpanded ? 'text-sky-100 font-semibold' : 'text-stone-200'
                }`}
              >
                <Sparkles
                  className={`h-3.5 w-3.5 ${
                    resolveInfo.tone === 'mercy'
                      ? 'text-sky-300'
                      : resolveInfo.tone === 'ash'
                      ? 'text-red-400'
                      : 'text-amber-300'
                  }`}
                  aria-hidden="true"
                />
                {vis.resolveExpanded ? (
                  <span className="font-mono-nums">
                    Resolve: {hud.resolve} · {resolveInfo.label}
                    {hud.lastResolveDelta !== 0
                      ? ` (${hud.lastResolveDelta > 0 ? '+' : ''}${hud.lastResolveDelta})`
                      : ''}
                  </span>
                ) : (
                  <span className="sr-only">Resolve {hud.resolve}</span>
                )}
              </div>

              {hud.hasSpiritGrapple && vis.grappleVisible && (
                <div
                  data-testid="hud-grapple-badge"
                  className="inline-flex items-center gap-1 font-semibold text-teal-200"
                >
                  <Anchor className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                  <span>
                    {hud.grappleCooldown > 0
                      ? `Grapple ${hud.grappleCooldown.toFixed(1)}s`
                      : hud.grappleTargetLabel
                      ? `${hud.grappleTargetLabel} [${grappleKey}]`
                      : `Spirit Grapple [${grappleKey}]`}
                  </span>
                </div>
              )}

              {vis.remnantVisible && hud.droppedShards && (
                <span className="inline-flex items-center gap-1 font-medium text-sky-200">
                  <Compass className="h-3 w-3 text-sky-300" aria-hidden="true" />
                  <span>Remnant: {hud.droppedShards.amount} Shards</span>
                </span>
              )}

              {hud.invincible && (
                <span className="inline-flex items-center gap-1 font-semibold text-sky-200">
                  <Shield className="h-3 w-3 text-sky-300" aria-hidden="true" />
                  <span>Invincible</span>
                </span>
              )}
            </div>
          </div>

          {/* Top-Center: Borderless Single-Line Objective (10s full opacity on new zone, then 75%; hidden in boss/spirit fights) */}
          <div
            className={`hidden md:flex flex-col items-center max-w-md pt-1 transition-opacity duration-200 ${
              vis.objectiveMode === 'hidden'
                ? 'opacity-0'
                : vis.objectiveMode === 'settled'
                ? 'opacity-70'
                : 'opacity-100'
            }`}
          >
            <div data-testid="main-objective" className="text-center hud-stroke">
              <span className="inline-flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-[0.2em] text-amber-300 mr-2">
                <Compass className="h-3 w-3" aria-hidden="true" />
                <span>Objective</span>
              </span>
              <span className="text-xs font-medium text-stone-100">{hud.mainObjective}</span>
            </div>
          </div>

          {/* Top-Right: Discreet Utility Buttons + Minimalist Zone Projection */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open Inventory and Skills"
                title="Codex & Inventory [Tab]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenMenu('inventory');
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-sm bg-[#0b0c10]/65 text-stone-100 hover:text-amber-300 transition-opacity duration-150 cursor-pointer ${
                  hud.tutorialStep === 'open_menus' &&
                  (!hud.tutorialMenusVisited.inventory ||
                    !hud.tutorialMenusVisited.skills ||
                    !hud.tutorialMenusVisited.quests)
                    ? 'ring-2 ring-amber-400 text-amber-300 opacity-100'
                    : hud.minimalHudFade
                    ? 'opacity-80 hover:opacity-100'
                    : 'opacity-100'
                }`}
              >
                <Backpack className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Open World Map"
                title="World Map [M]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenMenu('map');
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-sm bg-[#0b0c10]/65 text-stone-100 hover:text-amber-300 transition-opacity duration-150 cursor-pointer ${
                  hud.tutorialStep === 'open_menus' && !hud.tutorialMenusVisited.map
                    ? 'ring-2 ring-amber-400 text-amber-300 opacity-100'
                    : hud.minimalHudFade
                    ? 'opacity-80 hover:opacity-100'
                    : 'opacity-100'
                }`}
              >
                <MapIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
                title="Toggle Audio"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-sm bg-[#0b0c10]/65 text-stone-100 hover:text-amber-300 transition-opacity duration-150 cursor-pointer ${
                  hud.minimalHudFade ? 'opacity-80 hover:opacity-100' : 'opacity-100'
                }`}
              >
                {muted ? (
                  <VolumeX className="h-4 w-4 text-red-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause Game"
                title="Pause & Codex [Esc]"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onOpenPause();
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-sm bg-[#0b0c10]/65 text-stone-100 hover:text-amber-300 transition-opacity duration-150 cursor-pointer ${
                  hud.tutorialStep === 'open_menus' && !hud.tutorialMenusVisited.pause
                    ? 'ring-2 ring-amber-400 text-amber-300 opacity-100'
                    : hud.minimalHudFade
                    ? 'opacity-80 hover:opacity-100'
                    : 'opacity-100'
                }`}
              >
                <Pause className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Minimalist Hairline Zone Projection */}
            <div
              data-testid="hud-minimap"
              className={`hidden sm:block bg-gradient-to-l from-[#0b0c10]/75 to-transparent pl-3 pr-1 py-1 transition-opacity duration-200 ${
                vis.minimapDimmed ? 'opacity-50' : 'opacity-100'
              }`}
            >
              <div className="flex items-center justify-between text-[0.65rem] text-stone-100 mb-0.5 gap-3 hud-stroke">
                <span className="truncate max-w-[190px] font-medium">{hud.zoneName}</span>
                <span className="font-mono-nums text-stone-200">
                  {hud.playerX},{hud.playerY}
                </span>
              </div>
              <svg
                viewBox={`0 0 ${WORLD_WIDTH_TILES} ${WORLD_HEIGHT_TILES}`}
                className="h-9 w-56 bg-[#07080c]/80 border-b border-stone-700/70"
              >
                <HudMinimapRooms discoveredKey={hud.discoveredRooms.join(',')} />
                {!hud.shortcutOpen && (
                  <rect x={SHORTCUT_GATE_COL} y="16" width="2" height="6" fill="#92400e" />
                )}
                {!hud.hasCryptKey && (
                  <rect x={CRYPT_GATE_COL} y="16" width="2.5" height="7" fill="#d97706" />
                )}
                {!hud.cryptPuzzleSolved && (
                  <rect x={CRYPT_PUZZLE_GATE_COL} y="16" width="2.5" height="7" fill="#38bdf8" />
                )}
                {!hud.sanctumGateOpen && (
                  <rect x={SANCTUM_GATE_COL} y="17" width="3" height="7" fill="#ef4444" />
                )}
                {!hud.villageNorthGateOpen && (
                  <rect x={SANCTUM_EAST_GATE_COL} y="17" width="3" height="7" fill="#f59e0b" />
                )}
                {!hud.hasSpiritGrapple && (
                  <rect x={SAINT_ARENA_GATE_COL} y="15" width="3" height="8" fill="#10b981" />
                )}
                {hud.minimapEntities.map((m, i) => {
                  if (m.kind === 'player') {
                    return <circle key={i} cx={m.x} cy={m.y} r="5.5" fill="#38bdf8" />;
                  }
                  if (m.kind === 'remnant') {
                    return <circle key={i} cx={m.x} cy={m.y} r="4.5" fill="#7dd3fc" />;
                  }
                  if (m.kind === 'shrine') {
                    return (
                      <rect key={i} x={m.x - 2.5} y={m.y - 4} width="5" height="6" fill="#fbbf24" />
                    );
                  }
                  if (m.kind === 'boss') {
                    return <circle key={i} cx={m.x} cy={m.y} r="4.2" fill="#ef4444" />;
                  }
                  return <circle key={i} cx={m.x} cy={m.y} r="2.2" fill="#f97316" opacity="0.8" />;
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Mobile Objective Strip */}
        <div
          className={`flex md:hidden justify-center transition-opacity duration-200 ${
            vis.objectiveMode === 'hidden'
              ? 'opacity-0'
              : vis.objectiveMode === 'settled'
              ? 'opacity-75'
              : 'opacity-100'
          }`}
        >
          <div
            data-testid="main-objective-mobile"
            className="text-center text-[0.7rem] text-stone-100 truncate max-w-full hud-stroke"
          >
            <span className="font-semibold text-amber-300 mr-1.5 uppercase tracking-wider">
              Objective:
            </span>
            <span>{hud.mainObjective}</span>
          </div>
        </div>
        {/* Touch / Mobile Top Boss Vitality Bar (moves clear of mobile thumb controls) */}
        {hud.boss && (
          <div
            data-testid="boss-bar-mobile"
            className="md:hidden w-full max-w-sm mx-auto px-2 pt-0.5"
          >
            <div className="flex items-center justify-between text-[0.7rem] mb-0.5 hud-stroke">
              <span className="font-display text-xs font-bold tracking-wider text-stone-100 truncate">
                {hud.boss.name}
                {hud.boss.phase >= 2 ? ` · Ph.${hud.boss.phase === 3 ? 'III' : 'II'}` : ''}
              </span>
              <span ref={bossMobileTextRef} className="font-mono-nums text-stone-100">
                {hud.boss.hp}/{hud.boss.maxHp}
              </span>
            </div>
            <TaperedBar
              ratio={hud.boss.hp / Math.max(1, hud.boss.maxHp)}
              fillRef={bossMobileFillRef}
              heightClass="h-2"
              fillClass="bg-gradient-to-r from-red-700 via-red-600 to-amber-600"
            />
          </div>
        )}
      </div>

      {/* UPPER-CENTER BANNER BAND: Strict Non-Overlapping Tiers Above Active Combat */}
      <div className="shrink-0 mt-2 sm:mt-4 flex flex-col items-center justify-start gap-2.5">
        {/* Tier 1: Theatrical Crest (Boss Intro / Major Zone / Unlock) */}
        {showTier1 && hud.bossBanner && (
          <div
            data-testid="tier1-banner"
            className="w-full max-w-2xl bg-gradient-to-r from-transparent via-[#0b0c10]/90 to-transparent py-3 px-6 text-center"
          >
            <div className="flex items-center justify-center gap-3 mb-1">
              <span
                className={`h-px w-14 ${
                  hud.bossBanner.kind === 'zone' ? 'bg-teal-400/70' : 'bg-amber-400/70'
                }`}
              />
              {hud.bossBanner.kind === 'zone' ? (
                <Compass className="h-4 w-4 text-teal-300" aria-hidden="true" />
              ) : (
                <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
              )}
              <span
                className={`h-px w-14 ${
                  hud.bossBanner.kind === 'zone' ? 'bg-teal-400/70' : 'bg-amber-400/70'
                }`}
              />
            </div>
            <h2
              className={`font-display text-2xl sm:text-3xl md:text-4xl font-bold tracking-[0.12em] hud-stroke ${
                hud.bossBanner.kind === 'zone' ? 'text-teal-100' : 'text-amber-100'
              }`}
            >
              {hud.bossBanner.name}
            </h2>
            <p
              className={`mt-1 text-xs uppercase tracking-[0.26em] font-semibold hud-stroke ${
                hud.bossBanner.kind === 'zone' ? 'text-teal-300' : 'text-amber-300'
              }`}
            >
              {hud.bossBanner.subtitle}
            </p>
          </div>
        )}

        {/* Tier 2: Outcome / Choice Echo (Resolve shifts, Mercy outcomes, Seals) */}
        {showTier2 && hud.outcomeScene && (
          <div
            data-testid="outcome-scene-banner"
            className={`max-w-xl bg-[#0b0c10]/88 border-l-4 px-6 py-3 text-left shadow-xl ${
              hud.outcomeScene.tone === 'mercy'
                ? 'border-sky-400 text-sky-100'
                : hud.outcomeScene.tone === 'absorb'
                ? 'border-red-500 text-red-100'
                : hud.outcomeScene.tone === 'grapple'
                ? 'border-teal-400 text-teal-100'
                : 'border-amber-400 text-amber-100'
            }`}
          >
            <div className="flex items-center gap-2 font-display text-base font-bold tracking-wider">
              {hud.outcomeScene.tone === 'mercy' ? (
                <Sparkles className="h-4 w-4 text-sky-300 shrink-0" aria-hidden="true" />
              ) : hud.outcomeScene.tone === 'absorb' ? (
                <Flame className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
              ) : hud.outcomeScene.tone === 'grapple' ? (
                <Anchor className="h-4 w-4 text-teal-300 shrink-0" aria-hidden="true" />
              ) : (
                <Shield className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>{hud.outcomeScene.title}</span>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-stone-200">{hud.outcomeScene.line}</p>
          </div>
        )}

        {/* Tier 3: Crisp Action Toast (1.6s routine / 3.0s first-time teaching hints) */}
        {showTier3 && hud.toastMessage && (
          <div
            data-testid="tier3-toast"
            className="bg-gradient-to-r from-transparent via-[#0b0c10]/85 to-transparent px-8 py-2 text-center"
          >
            <div className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-stone-100 hud-stroke">
              {hud.toastIsHint ? (
                <Info className="h-4 w-4 text-teal-300 shrink-0" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span>{hud.toastMessage}</span>
            </div>
            <div
              className={`mx-auto mt-1 h-px w-48 ${
                hud.toastIsHint
                  ? 'bg-gradient-to-r from-transparent via-teal-400/80 to-transparent'
                  : 'bg-gradient-to-r from-transparent via-amber-400/70 to-transparent'
              }`}
            />
          </div>
        )}

        {/* Spirit Realm Soul Integrity Meter */}
        {hud.spiritRealm?.active && (
          <div
            data-testid="spirit-realm-hud"
            className="w-full max-w-md bg-[#0b0c10]/90 border-t border-b border-sky-500/60 px-5 py-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="flex items-center gap-1.5 font-display font-bold text-sky-200">
                <Heart className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                {hud.spiritRealm.title}
              </span>
              <span ref={spiritTextRef} className="font-mono-nums text-amber-300">
                {hud.spiritRealm.timeRemaining.toFixed(1)}s · Soul {hud.spiritRealm.soulHp}/
                {hud.spiritRealm.soulMaxHp}
              </span>
            </div>
            <TaperedBar
              ratio={hud.spiritRealm.soulHp / Math.max(1, hud.spiritRealm.soulMaxHp)}
              fillRef={spiritFillRef}
              heightClass="h-2"
              fillClass="bg-sky-400"
            />
            <p className="mt-1 text-center text-[0.7rem] text-stone-200">
              {hud.spiritRealm.subtitle
                ? `${hud.spiritRealm.subtitle} · Move with WASD / Arrows · Phase-Dash [${dashKey}]`
                : `Move with WASD / Arrows · Phase-Dash [${dashKey}] to weave past embers`}
            </p>
          </div>
        )}
      </div>

      {/* CENTER PLAYFIELD SPACER & INTERACTIVE QTE / MERCY OVERLAYS */}
      <div className="flex-1 flex flex-col items-center justify-center">

        {/* Active QTE Panel */}
        {hud.activeQte && (
          <div
            data-testid="qte-overlay"
            className="pointer-events-auto w-full max-w-md border-t-2 border-b border-amber-500/80 bg-[#0b0c10]/94 p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-display font-bold uppercase tracking-wider text-amber-300">
                {hud.activeQte.title}
              </span>
              <span ref={qteTimeTextRef} className="font-mono-nums text-stone-200">
                {Math.round(hud.activeQte.timeLeftRatio * 100)}%
              </span>
            </div>
            <p className="text-xs text-stone-200 mb-3">{hud.activeQte.prompt}</p>

            <div className="mb-3">
              <TaperedBar
                ratio={hud.activeQte.timeLeftRatio}
                fillRef={qteTimeFillRef}
                heightClass="h-1.5"
                fillClass="bg-red-500"
              />
            </div>

            {hud.activeQte.kind === 'timing' && (
              <div className="space-y-2.5">
                <div className="relative h-5 w-full bg-stone-900 overflow-hidden border-y border-stone-700">
                  <div
                    className="absolute inset-y-0 bg-emerald-500/45 border-x border-emerald-400"
                    style={{
                      left: `${(hud.activeQte.sweetSpotStart ?? 0.45) * 100}%`,
                      width: `${
                        ((hud.activeQte.sweetSpotEnd ?? 0.85) -
                          (hud.activeQte.sweetSpotStart ?? 0.45)) *
                        100
                      }%`,
                    }}
                  />
                  <div
                    ref={qteCursorRef}
                    className="absolute inset-y-0 w-1.5 bg-amber-300"
                    style={{ left: `${hud.activeQte.progress * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onQteAction('hit')}
                  className="w-full border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
                >
                  Strike Now [{lightKey} / Space]
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'dodge' && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onQteAction('left')}
                  className="border border-stone-700 bg-stone-900 py-2 text-xs font-semibold text-stone-100 hover:border-amber-500 cursor-pointer"
                >
                  ← Left [{leftKey}]
                </button>
                <button
                  type="button"
                  onClick={() => onQteAction('dash')}
                  className="border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
                >
                  Dash [{dashKey}]
                </button>
                <button
                  type="button"
                  onClick={() => onQteAction('right')}
                  className="border border-stone-700 bg-stone-900 py-2 text-xs font-semibold text-stone-100 hover:border-amber-500 cursor-pointer"
                >
                  Right [{rightKey}] →
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'mash' && (
              <div className="space-y-2.5">
                <TaperedBar
                  ratio={hud.activeQte.progress}
                  fillRef={qteMashFillRef}
                  heightClass="h-3.5"
                  fillClass="bg-amber-400"
                />
                <button
                  type="button"
                  onClick={() => onQteAction('hit')}
                  className="w-full border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
                >
                  Break Free! [Mash {lightKey} or {interactKey}]
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'hold' && (
              <div className="space-y-2.5">
                <TaperedBar
                  ratio={hud.activeQte.progress}
                  fillRef={qteHoldFillRef}
                  heightClass="h-3.5"
                  fillClass="bg-sky-400"
                />
                <button
                  type="button"
                  onPointerDown={() => onVirtualAction('interact', true)}
                  onPointerUp={() => onVirtualAction('interact', false)}
                  onPointerLeave={() => onVirtualAction('interact', false)}
                  className="w-full border border-sky-500 bg-sky-800 py-2 text-xs font-bold text-stone-50 hover:bg-sky-700 cursor-pointer"
                >
                  Hold to Brace [Hold {interactKey} / {dashKey}]
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'choice' && hud.activeQte.choices && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {hud.activeQte.choices.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onQteAction('choice', c.id)}
                    className="border border-amber-500/80 bg-[#171a24] py-2 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Boss & Practice Dummy Kneeling Mercy Choice Overlay */}
        {hud.mercyChoice && (
          <div
            data-testid="mercy-choice-overlay"
            className="pointer-events-auto w-full max-w-2xl border-y-2 border-amber-500/80 bg-[#0b0c10]/94 p-5 shadow-2xl"
          >
            <div className="text-center mb-4">
              <div className="text-[0.7rem] font-semibold uppercase tracking-[0.22em] text-amber-300">
                {hud.mercyChoice.title}
              </div>
              <h3 className="font-display text-xl font-bold text-stone-100 mt-1">
                {hud.mercyChoice.name} Kneels Before You
              </h3>
              {hud.mercyChoice.isPractice && (
                <p className="mt-1 text-[0.7rem] text-sky-300">
                  Training Yard Practice · Demonstrates Spare, Defeat &amp; Absorb without changing Resolve or Save
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => onMercyChoice('spared')}
                className="border-l-2 border-sky-400 bg-sky-950/45 p-3 text-left hover:bg-sky-900/55 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hud.mercyChoice.spareLabel ?? '[1] Spare'}</span>
                </div>
                <p className="mt-1.5 text-[0.7rem] leading-relaxed text-stone-200">
                  {hud.mercyChoice.spareSummary}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onMercyChoice('defeated')}
                className="border-l-2 border-amber-400 bg-amber-950/35 p-3 text-left hover:bg-amber-900/45 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hud.mercyChoice.defeatLabel ?? '[2] Defeat'}</span>
                </div>
                <p className="mt-1.5 text-[0.7rem] leading-relaxed text-stone-200">
                  {hud.mercyChoice.defeatSummary}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onMercyChoice('absorbed')}
                className="border-l-2 border-red-500 bg-red-950/40 p-3 text-left hover:bg-red-900/50 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-200">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hud.mercyChoice.absorbLabel ?? '[3] Absorb Ember'}</span>
                </div>
                <p className="mt-1.5 text-[0.7rem] leading-relaxed text-stone-200">
                  {hud.mercyChoice.absorbSummary}
                </p>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM BAND: Single-Slot Prompts, Boss Souls Bar, Touch Controls */}
      <div className="shrink-0 flex flex-col items-center gap-2">
        {(hud.interactPrompt || hud.sparePrompt) && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            {hud.interactPrompt && (
              <button
                type="button"
                onClick={() => {
                  onVirtualAction('interact', true);
                  window.setTimeout(() => onVirtualAction('interact', false), 80);
                }}
                className="pointer-events-auto border-b border-amber-400/80 bg-[#0b0c10]/85 px-4 py-1.5 text-xs font-semibold tracking-wide text-amber-100 hover:text-amber-300 cursor-pointer"
              >
                {hud.interactPrompt}
              </button>
            )}
            {hud.sparePrompt && (
              <button
                type="button"
                onClick={onSpareNearby}
                className="pointer-events-auto flex items-center gap-1.5 border-b border-sky-400/80 bg-[#0b0c10]/85 px-4 py-1.5 text-xs font-semibold tracking-wide text-sky-100 hover:text-sky-300 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                <span>{hud.sparePrompt}</span>
              </button>
            )}
          </div>
        )}

        {hud.cinematicCaption && (
          <div className="bg-gradient-to-r from-transparent via-[#0b0c10]/85 to-transparent px-8 py-1.5 text-center text-sm font-display tracking-wide text-amber-100 hud-stroke">
            {hud.cinematicCaption}
          </div>
        )}

        {hud.tutorialHint && !hud.cinematicCaption && !hud.boss && (
          <div
            data-testid="tutorial-hint"
            className="bg-gradient-to-r from-transparent via-[#0b0c10]/80 to-transparent px-6 py-1 text-center text-xs font-medium text-stone-100 hud-stroke"
          >
            {hud.tutorialHint}
          </div>
        )}

        {/* Souls-like Bottom-Center Boss Vitality Bar (Desktop; shrinks to 40% on coarse-pointer touch tablets) */}
        {hud.boss && (
          <div
            data-testid="boss-bar-desktop"
            className="hidden md:block w-full max-w-[56%] [@media(pointer:coarse)]:max-w-[40%] px-2 pb-1"
          >
            <div className="flex items-center justify-between text-xs mb-1 hud-stroke">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-wider text-stone-100">
                  {hud.boss.name}
                </span>
                {hud.boss.phase >= 2 && (
                  <span className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-amber-300">
                    <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                    <span>Phase {hud.boss.phase === 3 ? 'III' : 'II'}</span>
                  </span>
                )}
                {hud.boss.stunned && (
                  <span className="inline-flex items-center gap-1 text-[0.7rem] font-semibold text-sky-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{hud.boss.sparable ? 'Kneeling' : 'Staggered'}</span>
                  </span>
                )}
              </div>
              <span ref={bossDesktopTextRef} className="font-mono-nums text-stone-100">
                {hud.boss.hp} / {hud.boss.maxHp}
              </span>
            </div>
            <TaperedBar
              ratio={hud.boss.hp / Math.max(1, hud.boss.maxHp)}
              fillRef={bossDesktopFillRef}
              heightClass="h-2.5"
              fillClass="bg-gradient-to-r from-red-700 via-red-600 to-amber-600"
            />
          </div>
        )}

        {/* Mobile Touch Controls (>= 44px touch targets) */}
        <div className="flex w-full items-center justify-between md:hidden pointer-events-auto pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Move Left"
              onTouchStart={() => onVirtualAction('left', true)}
              onTouchEnd={() => onVirtualAction('left', false)}
              className="h-11 min-w-[44px] rounded-sm bg-[#0b0c10]/80 border-b border-stone-600 text-xs font-bold text-stone-100"
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Move Right"
              onTouchStart={() => onVirtualAction('right', true)}
              onTouchEnd={() => onVirtualAction('right', false)}
              className="h-11 min-w-[44px] rounded-sm bg-[#0b0c10]/80 border-b border-stone-600 text-xs font-bold text-stone-100"
            >
              →
            </button>
            <button
              type="button"
              aria-label="Interact"
              onClick={() => onVirtualAction('interact', true)}
              className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-amber-500 text-xs font-semibold text-amber-200"
            >
              Use
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {hud.hasSpiritGrapple && (
              <button
                type="button"
                aria-label="Spirit Grapple"
                onTouchStart={() => onVirtualAction('grapple', true)}
                onTouchEnd={() => onVirtualAction('grapple', false)}
                onClick={() => {
                  onVirtualAction('grapple', true);
                  window.setTimeout(() => onVirtualAction('grapple', false), 60);
                }}
                className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-teal-400 text-xs font-semibold text-teal-200"
              >
                {grappleKey}
              </button>
            )}
            {hud.antidoteCharges > 0 && (hud.isPoisoned || hud.poisonBuildup > 0) && (
              <button
                type="button"
                aria-label="Use Antidote"
                onClick={onUseAntidote}
                className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-emerald-400 text-xs font-semibold text-emerald-200"
              >
                Cure
              </button>
            )}
            <button
              type="button"
              aria-label="Jump"
              onTouchStart={() => onVirtualAction('jump', true)}
              onTouchEnd={() => onVirtualAction('jump', false)}
              className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-stone-600 text-xs font-semibold text-stone-100"
            >
              Jump
            </button>
            <button
              type="button"
              aria-label="Dash"
              onTouchStart={() => onVirtualAction('dash', true)}
              onTouchEnd={() => onVirtualAction('dash', false)}
              className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-stone-600 text-xs font-semibold text-stone-100"
            >
              Dash
            </button>
            <button
              type="button"
              aria-label="Attack"
              onTouchStart={() => onVirtualAction('lightAttack', true)}
              onTouchEnd={() => onVirtualAction('lightAttack', false)}
              className="h-11 min-w-[44px] px-2.5 rounded-sm bg-amber-900/80 border-b border-amber-400 text-xs font-semibold text-amber-100"
            >
              Hit
            </button>
            <button
              type="button"
              aria-label="Parry"
              onTouchStart={() => onVirtualAction('parry', true)}
              onTouchEnd={() => onVirtualAction('parry', false)}
              className="h-11 min-w-[44px] px-2.5 rounded-sm bg-[#0b0c10]/80 border-b border-sky-400 text-xs font-semibold text-sky-200"
            >
              Parry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
