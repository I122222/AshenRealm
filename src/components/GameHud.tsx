import React from 'react';
import {
  Anchor,
  Backpack,
  Camera,
  FlaskConical,
  Heart,
  Map as MapIcon,
  Pause,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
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
import { formatKeyLabel, getResolveTitle } from '../game/rules';
import type { ActionKey, BossOutcome, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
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

export const GameHud: React.FC<GameHudProps> = ({
  hud,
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
  if (photoMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex items-end justify-center pb-6">
        <button
          type="button"
          onClick={onExitPhotoMode}
          className="pointer-events-auto flex items-center gap-2 rounded border border-stone-600 bg-[#0d0f15]/90 px-4 py-2 text-xs font-medium text-stone-200 hover:border-amber-500 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <span>Exit Photo Mode</span>
        </button>
      </div>
    );
  }

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / Math.max(1, hud.maxHp)) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / Math.max(1, hud.maxStamina)) * 100));
  const ultPct = Math.max(0, Math.min(100, hud.ultimate));
  const poisonPct = Math.max(0, Math.min(100, hud.poisonBuildup));
  const resolveInfo = getResolveTitle(hud.resolve);
  const healKey = formatKeyLabel(hud.keyBindings.heal);
  const ultKey = formatKeyLabel(hud.keyBindings.ultimate);
  const antKey = formatKeyLabel(hud.keyBindings.antidote);
  const grappleKey = formatKeyLabel(hud.keyBindings.grapple);
  const leftKey = formatKeyLabel(hud.keyBindings.left);
  const rightKey = formatKeyLabel(hud.keyBindings.right);
  const dashKey = formatKeyLabel(hud.keyBindings.dash);
  const lightKey = formatKeyLabel(hud.keyBindings.lightAttack);
  const interactKey = formatKeyLabel(hud.keyBindings.interact);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4 md:p-5">
      {/* Top Band: Left Vitality Cluster + Center Single Objective + Right Minimap & Controls */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Health, Stamina, Ultimate, Flask Vials, Ash Shards, Poison, Grapple & Resolve */}
        <div className="flex flex-col gap-1.5 min-w-[205px] sm:min-w-[245px] max-w-[300px]">
          <div className="rounded border border-stone-700/60 bg-[#0d0f15]/90 px-3 py-2.5 shadow-lg">
            {/* HP Bar with Ghost Trail */}
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-semibold tracking-wider text-stone-300">VITALITY</span>
              <span className="font-mono-nums text-stone-200 font-semibold">
                {hud.hp} / {hud.maxHp}
              </span>
            </div>
            <div className="relative h-3 w-full overflow-hidden rounded-sm bg-stone-900 border border-stone-800">
              <div
                className="absolute inset-y-0 left-0 bg-amber-300/60 transition-[width] duration-150"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-red-600"
                style={{ width: `${hpPct}%` }}
              />
            </div>

            {/* Stamina Bar */}
            <div className="mt-2 flex items-center justify-between text-[11px] text-stone-400 mb-0.5">
              <span>
                STAMINA
                {hud.isGuarding ? ' · GUARD' : hud.isSprinting ? ' · SPRINT' : ''}
              </span>
              <span className="font-mono-nums">{hud.stamina}</span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-sm bg-stone-900 border border-stone-800">
              <div
                className="absolute inset-y-0 left-0 bg-emerald-500"
                style={{ width: `${stamPct}%` }}
              />
            </div>

            {/* Ultimate Bar */}
            <div className="mt-2 flex items-center justify-between text-[11px] mb-0.5">
              <span className={ultPct >= 100 ? 'font-semibold text-amber-300' : 'text-stone-400'}>
                {ultPct >= 100 ? `CELESTIAL WRATH [${ultKey}]` : 'CELESTIAL WRATH'}
              </span>
              <span className="font-mono-nums text-amber-300">{ultPct}%</span>
            </div>
            <div className="relative h-1.5 w-full overflow-hidden rounded-sm bg-stone-900 border border-stone-800">
              <div
                className="absolute inset-y-0 left-0 bg-amber-500"
                style={{ width: `${ultPct}%` }}
              />
            </div>
          </div>

          {/* Flask Sockets, Antidote, Tonic & Ash Shards Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-stone-700/60 bg-[#0d0f15]/90 px-3 py-1.5 shadow">
            <div
              className="flex items-center gap-1"
              aria-label={`Healing Flasks ${hud.flasks} of ${hud.maxFlasks}`}
            >
              {Array.from({ length: hud.maxFlasks }).map((_, idx) => {
                const full = idx < hud.flasks;
                return (
                  <svg key={idx} viewBox="0 0 24 24" className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true">
                    <path
                      d="M9 3h6v3l3 5v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8l3-5V3z"
                      fill={full ? '#d97706' : '#18181b'}
                      stroke={full ? '#fde68a' : '#52525b'}
                      strokeWidth="1.8"
                    />
                    {full && <path d="M8 13h8v5H8z" fill="#fbbf24" />}
                  </svg>
                );
              })}
              <span className="ml-0.5 text-[10px] text-stone-400 font-mono-nums">[{healKey}]</span>
              {hud.tonicCharges > 0 && (
                <button
                  type="button"
                  onClick={onUseTonic}
                  className="pointer-events-auto ml-1 rounded border border-sky-700/70 bg-sky-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:border-sky-400 cursor-pointer"
                  title="Use Ash Tonic [V]"
                >
                  Tonic ×{hud.tonicCharges} [V]
                </button>
              )}
              {hud.antidoteCharges > 0 && (
                <button
                  type="button"
                  onClick={onUseAntidote}
                  data-testid="hud-antidote-btn"
                  className={`pointer-events-auto ml-1 flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                    hud.isPoisoned || hud.poisonBuildup > 0
                      ? 'border-emerald-400 bg-emerald-950/90 text-emerald-100 ring-1 ring-emerald-400/75'
                      : 'border-emerald-800/70 bg-emerald-950/50 text-emerald-300 hover:border-emerald-500'
                  }`}
                  title={`Drink Antidote Draught [${antKey}] — Purges Poison & Buildup`}
                >
                  <FlaskConical className="h-3 w-3" aria-hidden="true" />
                  <span>×{hud.antidoteCharges} [{antKey}]</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-mono-nums">
              <span data-testid="hud-shards" className="text-amber-300 font-semibold">
                {hud.ashShards} Shards
              </span>
              <span className="text-stone-400">Lv.{hud.level}</span>
            </div>
          </div>

          {/* Poison Buildup / Active Poison Warning */}
          {(hud.poisonBuildup > 0 || hud.isPoisoned) && (
            <div
              data-testid="poison-meter"
              className={`rounded border px-2.5 py-1.5 text-[11px] shadow ${
                hud.isPoisoned
                  ? 'border-emerald-500/80 bg-emerald-950/90 text-emerald-200'
                  : 'border-emerald-800/70 bg-[#0d1512]/90 text-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1 font-semibold">
                <span>{hud.isPoisoned ? 'POISONED (Healing -40%)' : 'POISON BUILDUP'}</span>
                <span className="font-mono-nums">
                  {hud.isPoisoned
                    ? hud.antidoteCharges > 0
                      ? `[${antKey}] Cure`
                      : 'Seek Shrine'
                    : `${Math.round(poisonPct)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-stone-900">
                <div
                  className={hud.isPoisoned ? 'h-full bg-lime-400' : 'h-full bg-emerald-500'}
                  style={{ width: `${hud.isPoisoned ? 100 : poisonPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Compact Spirit Grapple Indicator (Unlocked after Rootbound Saint) */}
          {hud.hasSpiritGrapple && (
            <div
              data-testid="hud-grapple-badge"
              className={`rounded border px-2.5 py-1 text-[11px] flex items-center justify-between shadow ${
                hud.grappleTargetLabel
                  ? 'border-teal-400/80 bg-teal-950/85 text-teal-100'
                  : 'border-stone-700/70 bg-[#0d0f15]/90 text-stone-300'
              }`}
            >
              <span className="flex items-center gap-1.5 font-medium truncate">
                <Anchor className="h-3.5 w-3.5 text-teal-300 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {hud.grappleTargetLabel ? hud.grappleTargetLabel : 'Spirit Grapple'}
                </span>
              </span>
              <span className="font-mono-nums text-[10px] font-semibold text-teal-300 shrink-0 ml-2">
                {hud.grappleCooldown > 0 ? `${hud.grappleCooldown.toFixed(1)}s` : `[${grappleKey}]`}
              </span>
            </div>
          )}

          {/* Compact Resolve Indicator (Collapsed unless expanded for 3s upon change) */}
          <div
            data-testid="hud-resolve-badge"
            title={`Resolve ${hud.resolve}/100 (${resolveInfo.label}) — Shapes NPC trust, endings & rewards. Spare foes to raise; Absorb to darken.`}
            className={`pointer-events-auto rounded border px-2.5 py-1 text-[11px] flex items-center justify-between transition-all ${
              hud.resolveExpandedTimer > 0
                ? 'border-sky-500/80 bg-sky-950/90 text-sky-100 shadow-lg'
                : 'border-stone-800/80 bg-[#0d0f15]/85 text-stone-300'
            }`}
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Sparkles
                className={`h-3 w-3 ${
                  resolveInfo.tone === 'mercy'
                    ? 'text-sky-300'
                    : resolveInfo.tone === 'ash'
                    ? 'text-red-400'
                    : 'text-amber-300'
                }`}
                aria-hidden="true"
              />
              <span>
                {hud.resolveExpandedTimer > 0
                  ? `Resolve: ${hud.resolve} · ${resolveInfo.label}`
                  : 'Resolve'}
              </span>
            </span>
            <span className="font-mono-nums font-semibold">
              {hud.resolve}
              {hud.resolveExpandedTimer > 0 && hud.lastResolveDelta !== 0
                ? ` (${hud.lastResolveDelta > 0 ? '+' : ''}${hud.lastResolveDelta})`
                : ''}
            </span>
          </div>

          {hud.droppedShards && (
            <div className="rounded border border-sky-700/60 bg-sky-950/80 px-2.5 py-1 text-[11px] font-medium text-sky-200">
              Lost Remnant: {hud.droppedShards.amount} Shards
            </div>
          )}

          {hud.invincible && (
            <div className="rounded border border-sky-600/60 bg-sky-950/80 px-2.5 py-1 text-[11px] font-semibold text-sky-200">
              Debug Invincibility Active
            </div>
          )}
        </div>

        {/* Top-Center: ONE Clear Main Objective (Tablet / Desktop) */}
        <div className="hidden md:flex flex-col items-center max-w-md pt-0.5">
          <div
            data-testid="main-objective"
            className="rounded border border-stone-700/70 bg-[#0d0f15]/90 px-4 py-1.5 text-center shadow-lg"
          >
            <span className="text-[10px] font-semibold uppercase tracking-widest text-amber-400 mr-1.5">
              Objective:
            </span>
            <span className="text-xs font-medium text-stone-200">{hud.mainObjective}</span>
          </div>
        </div>

        {/* Top-Right: Minimap + Compact Square Controls */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Open Inventory and Skills"
              title="Inventory & Skills [Tab]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMenu('inventory');
              }}
              className={`flex h-9 w-9 items-center justify-center rounded border bg-[#0d0f15]/90 text-stone-200 hover:border-amber-500 hover:text-amber-300 cursor-pointer ${
                hud.tutorialStep === 'open_menus' &&
                (!hud.tutorialMenusVisited.inventory ||
                  !hud.tutorialMenusVisited.skills ||
                  !hud.tutorialMenusVisited.quests)
                  ? 'border-amber-400 ring-2 ring-amber-400/50 animate-pulse text-amber-300'
                  : 'border-stone-700/80'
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
              className={`flex h-9 w-9 items-center justify-center rounded border bg-[#0d0f15]/90 text-stone-200 hover:border-amber-500 hover:text-amber-300 cursor-pointer ${
                hud.tutorialStep === 'open_menus' && !hud.tutorialMenusVisited.map
                  ? 'border-amber-400 ring-2 ring-amber-400/50 animate-pulse text-amber-300'
                  : 'border-stone-700/80'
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
              className="flex h-9 w-9 items-center justify-center rounded border border-stone-700/80 bg-[#0d0f15]/90 text-stone-200 hover:border-amber-500 hover:text-amber-300 cursor-pointer"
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
              title="Pause [Esc]"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenPause();
              }}
              className={`flex h-9 w-9 items-center justify-center rounded border bg-[#0d0f15]/90 text-stone-200 hover:border-amber-500 hover:text-amber-300 cursor-pointer ${
                hud.tutorialStep === 'open_menus' && !hud.tutorialMenusVisited.pause
                  ? 'border-amber-400 ring-2 ring-amber-400/50 animate-pulse text-amber-300'
                  : 'border-stone-700/80'
              }`}
            >
              <Pause className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Minimap Projection */}
          <div className="hidden sm:block rounded border border-stone-700/70 bg-[#0d0f15]/90 p-2 shadow-lg">
            <div className="flex items-center justify-between text-[10px] text-stone-400 mb-1 gap-3">
              <span className="truncate max-w-[205px] font-medium text-stone-300">
                {hud.zoneName}
              </span>
              <span className="font-mono-nums">
                {hud.playerX},{hud.playerY}
              </span>
            </div>
            <svg
              viewBox={`0 0 ${WORLD_WIDTH_TILES} ${WORLD_HEIGHT_TILES}`}
              className="h-10 w-60 bg-[#07080c] rounded-sm border border-stone-800"
            >
              {ROOM_ZONES.map((r) => {
                const isTunnel = r.id === 'underground_tunnel';
                return (
                  <rect
                    key={r.id}
                    x={r.x1}
                    y={isTunnel ? 24 : 0}
                    width={r.x2 - r.x1}
                    height={isTunnel ? 9 : 22}
                    fill={hud.discoveredRooms.includes(r.id) ? r.ambientHue : '#0b0c12'}
                    opacity="0.78"
                  />
                );
              })}
              <rect x="0" y="22" width={WORLD_WIDTH_TILES} height="2" fill="#27272a" />
              <rect x={AWAKENING_LEVER_GATE_COL} y="16" width="2" height="6" fill="#92400e" />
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
                    <rect
                      key={i}
                      x={m.x - 2.5}
                      y={m.y - 4}
                      width="5"
                      height="6"
                      fill="#fbbf24"
                    />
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

        {/* Compact single-line Main Objective on smaller mobile viewports */}
        <div className="flex md:hidden justify-center">
          <div
            data-testid="main-objective-mobile"
            className="rounded border border-stone-700/70 bg-[#0d0f15]/90 px-3 py-1 text-center text-[11px] text-stone-200 truncate max-w-full"
          >
            <span className="font-semibold text-amber-400 mr-1.5">Objective:</span>
            <span>{hud.mainObjective}</span>
          </div>
        </div>
      </div>

      {/* Center Overlays: Spirit Realm Soul Integrity, Boss Intro Banner, Toast, QTE, Mercy Choice */}
      <div className="flex flex-col items-center justify-center gap-3">
        {hud.spiritRealm?.active && (
          <div
            data-testid="spirit-realm-hud"
            className="w-full max-w-md rounded border border-sky-600/80 bg-[#0d0f15]/95 px-4 py-2.5 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="flex items-center gap-1.5 font-display font-bold text-sky-300">
                <Heart className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                {hud.spiritRealm.title}
              </span>
              <span className="font-mono-nums text-amber-300">
                {hud.spiritRealm.timeRemaining.toFixed(1)}s · Soul {hud.spiritRealm.soulHp}/
                {hud.spiritRealm.soulMaxHp}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-sm bg-stone-900 border border-stone-800">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(
                      100,
                      (hud.spiritRealm.soulHp / Math.max(1, hud.spiritRealm.soulMaxHp)) * 100
                    )
                  )}%`,
                }}
              />
            </div>
            <p className="mt-1 text-center text-[11px] text-stone-400">
              {hud.spiritRealm.subtitle
                ? `${hud.spiritRealm.subtitle} · Move with WASD / Arrows · Phase-Dash [${dashKey}]`
                : `Move with WASD / Arrows · Phase-Dash [${dashKey}] to weave past embers`}
            </p>
          </div>
        )}

        {hud.outcomeScene && (
          <div
            data-testid="outcome-scene-banner"
            className={`rounded border px-7 py-3 text-center shadow-2xl max-w-lg ${
              hud.outcomeScene.tone === 'mercy'
                ? 'border-sky-500/70 bg-sky-950/92 text-sky-100'
                : hud.outcomeScene.tone === 'absorb'
                ? 'border-red-600/70 bg-red-950/92 text-red-100'
                : hud.outcomeScene.tone === 'grapple'
                ? 'border-teal-500/80 bg-teal-950/92 text-teal-100'
                : 'border-amber-600/70 bg-[#12141c]/95 text-amber-100'
            }`}
          >
            <div className="font-display text-sm font-bold tracking-wider uppercase">
              {hud.outcomeScene.title}
            </div>
            <p className="mt-1 text-xs text-stone-200">{hud.outcomeScene.line}</p>
          </div>
        )}

        {hud.bossBanner && (
          <div className="rounded border border-amber-700/60 bg-[#0d0f15]/95 px-10 py-4 text-center shadow-2xl">
            <h2 className="font-display text-2xl md:text-3xl font-bold tracking-widest text-amber-200">
              {hud.bossBanner.name}
            </h2>
            <p className="mt-1 text-xs uppercase tracking-[0.25em] text-amber-500">
              {hud.bossBanner.subtitle}
            </p>
          </div>
        )}

        {hud.toastMessage && (
          <div className="rounded border border-amber-600/50 bg-[#0d0f15]/92 px-5 py-2 text-xs font-medium tracking-wide text-amber-200 shadow-lg">
            {hud.toastMessage}
          </div>
        )}

        {/* Active QTE Panel */}
        {hud.activeQte && (
          <div
            data-testid="qte-overlay"
            className="pointer-events-auto w-full max-w-md rounded border-2 border-amber-500/80 bg-[#0d0f15]/96 p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-display font-bold uppercase tracking-wider text-amber-300">
                {hud.activeQte.title}
              </span>
              <span className="font-mono-nums text-stone-400">
                {Math.round(hud.activeQte.timeLeftRatio * 100)}%
              </span>
            </div>
            <p className="text-xs text-stone-200 mb-3">{hud.activeQte.prompt}</p>

            {/* Countdown strip */}
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-stone-900 mb-3">
              <div
                className="h-full bg-red-500"
                style={{ width: `${hud.activeQte.timeLeftRatio * 100}%` }}
              />
            </div>

            {hud.activeQte.kind === 'timing' && (
              <div className="space-y-2.5">
                <div className="relative h-5 w-full rounded border border-stone-700 bg-stone-900 overflow-hidden">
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
                    className="absolute inset-y-0 w-1.5 bg-amber-300"
                    style={{ left: `${hud.activeQte.progress * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onQteAction('hit')}
                  className="w-full rounded border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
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
                  className="rounded border border-stone-700 bg-stone-900 py-2 text-xs font-semibold text-stone-100 hover:border-amber-500 cursor-pointer"
                >
                  ← Left [{leftKey}]
                </button>
                <button
                  type="button"
                  onClick={() => onQteAction('dash')}
                  className="rounded border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
                >
                  Dash [{dashKey}]
                </button>
                <button
                  type="button"
                  onClick={() => onQteAction('right')}
                  className="rounded border border-stone-700 bg-stone-900 py-2 text-xs font-semibold text-stone-100 hover:border-amber-500 cursor-pointer"
                >
                  Right [{rightKey}] →
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'mash' && (
              <div className="space-y-2.5">
                <div className="h-4 w-full rounded border border-stone-700 bg-stone-900 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-75"
                    style={{ width: `${hud.activeQte.progress * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onQteAction('hit')}
                  className="w-full rounded border border-amber-500 bg-amber-700 py-2 text-xs font-bold text-stone-50 hover:bg-amber-600 cursor-pointer"
                >
                  Break Free! [Mash {lightKey} or {interactKey}]
                </button>
              </div>
            )}

            {hud.activeQte.kind === 'hold' && (
              <div className="space-y-2.5">
                <div className="h-4 w-full rounded border border-stone-700 bg-stone-900 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-[width] duration-75"
                    style={{ width: `${hud.activeQte.progress * 100}%` }}
                  />
                </div>
                <button
                  type="button"
                  onPointerDown={() => onVirtualAction('interact', true)}
                  onPointerUp={() => onVirtualAction('interact', false)}
                  onPointerLeave={() => onVirtualAction('interact', false)}
                  className="w-full rounded border border-sky-500 bg-sky-800 py-2 text-xs font-bold text-stone-50 hover:bg-sky-700 cursor-pointer"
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
                    className="rounded border border-amber-500/80 bg-[#171a24] py-2 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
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
            className="pointer-events-auto w-full max-w-2xl rounded border-2 border-amber-500/80 bg-[#0d0f15]/96 p-5 shadow-2xl"
          >
            <div className="text-center mb-4">
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-400">
                {hud.mercyChoice.title}
              </div>
              <h3 className="font-display text-xl font-bold text-stone-100 mt-1">
                {hud.mercyChoice.name} Kneels Before You
              </h3>
              {hud.mercyChoice.isPractice && (
                <p className="mt-1 text-[11px] text-sky-300">
                  Training Yard Practice · Demonstrates Spare, Defeat &amp; Absorb without changing Resolve or Save
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => onMercyChoice('spared')}
                className="rounded border border-sky-600/80 bg-sky-950/50 p-3 text-left hover:border-sky-400 hover:bg-sky-900/60 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hud.mercyChoice.spareLabel ?? '[1] Spare'}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-300">
                  {hud.mercyChoice.spareSummary}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onMercyChoice('defeated')}
                className="rounded border border-amber-600/80 bg-amber-950/40 p-3 text-left hover:border-amber-400 hover:bg-amber-900/50 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{hud.mercyChoice.defeatLabel ?? '[2] Defeat'}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-300">
                  {hud.mercyChoice.defeatSummary}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onMercyChoice('absorbed')}
                className="rounded border border-red-600/80 bg-red-950/45 p-3 text-left hover:border-red-400 hover:bg-red-900/55 cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-red-200">
                  <span>{hud.mercyChoice.absorbLabel ?? '[3] Absorb Ember'}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-300">
                  {hud.mercyChoice.absorbSummary}
                </p>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Row: Prompts, Tutorial Hint, Boss Health Bar, Mobile Controls */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hud.interactPrompt && (
            <button
              type="button"
              onClick={() => {
                onVirtualAction('interact', true);
                window.setTimeout(() => onVirtualAction('interact', false), 80);
              }}
              className="pointer-events-auto rounded border border-amber-500/70 bg-[#0d0f15]/95 px-4 py-1.5 text-xs font-semibold tracking-wide text-amber-200 shadow hover:border-amber-300 cursor-pointer"
            >
              {hud.interactPrompt}
            </button>
          )}
          {hud.sparePrompt && (
            <button
              type="button"
              onClick={onSpareNearby}
              className="pointer-events-auto rounded border border-sky-500/80 bg-sky-950/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-sky-200 shadow hover:border-sky-300 cursor-pointer"
            >
              {hud.sparePrompt}
            </button>
          )}
        </div>

        {hud.cinematicCaption && (
          <div className="rounded border border-amber-700/60 bg-[#0d0f15]/92 px-6 py-2 text-center text-sm font-display tracking-wide text-amber-200 shadow-xl">
            {hud.cinematicCaption}
          </div>
        )}

        {hud.tutorialHint && !hud.cinematicCaption && !hud.boss && (
          <div
            data-testid="tutorial-hint"
            className="rounded border border-stone-700/70 bg-[#0d0f15]/92 px-4 py-1.5 text-xs font-medium text-amber-100/95 shadow"
          >
            {hud.tutorialHint}
          </div>
        )}

        {hud.boss && (
          <div className="w-full max-w-2xl rounded border border-stone-700/80 bg-[#0d0f15]/95 px-4 py-2.5 shadow-2xl">
            <div className="flex items-center justify-between text-xs mb-1">
              <div className="flex items-center gap-2">
                <span className="font-display font-bold tracking-wider text-stone-100">
                  {hud.boss.name}
                </span>
                {hud.boss.phase >= 2 && (
                  <span className="text-[11px] font-semibold text-red-400">
                    · Phase {hud.boss.phase === 3 ? 'III' : 'II'}
                  </span>
                )}
                {hud.boss.stunned && (
                  <span className="text-[11px] font-semibold text-sky-400">
                    · {hud.boss.sparable ? 'Kneeling' : 'Staggered'}
                  </span>
                )}
              </div>
              <span className="font-mono-nums text-stone-300">
                {hud.boss.hp} / {hud.boss.maxHp}
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-sm bg-stone-900 border border-stone-800">
              <div
                className="h-full bg-red-600 transition-[width] duration-75"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Mobile Touch Controls */}
        <div className="flex w-full items-center justify-between md:hidden pointer-events-auto pt-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Move Left"
              onTouchStart={() => onVirtualAction('left', true)}
              onTouchEnd={() => onVirtualAction('left', false)}
              className="h-10 w-10 rounded border border-stone-700 bg-[#12141c]/90 text-xs font-bold text-stone-200"
            >
              ←
            </button>
            <button
              type="button"
              aria-label="Move Right"
              onTouchStart={() => onVirtualAction('right', true)}
              onTouchEnd={() => onVirtualAction('right', false)}
              className="h-10 w-10 rounded border border-stone-700 bg-[#12141c]/90 text-xs font-bold text-stone-200"
            >
              →
            </button>
            <button
              type="button"
              aria-label="Interact"
              onClick={() => onVirtualAction('interact', true)}
              className="h-10 px-2.5 rounded border border-amber-700 bg-[#12141c]/90 text-xs font-semibold text-amber-300"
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
                className="h-10 px-2 rounded border border-teal-600 bg-teal-950/85 text-xs font-semibold text-teal-200"
              >
                {grappleKey}
              </button>
            )}
            {hud.antidoteCharges > 0 && (hud.isPoisoned || hud.poisonBuildup > 0) && (
              <button
                type="button"
                aria-label="Use Antidote"
                onClick={onUseAntidote}
                className="h-10 px-2 rounded border border-emerald-500 bg-emerald-950/85 text-xs font-semibold text-emerald-200"
              >
                Cure
              </button>
            )}
            <button
              type="button"
              aria-label="Jump"
              onTouchStart={() => onVirtualAction('jump', true)}
              onTouchEnd={() => onVirtualAction('jump', false)}
              className="h-10 px-2.5 rounded border border-stone-700 bg-[#12141c]/90 text-xs font-semibold text-stone-200"
            >
              Jump
            </button>
            <button
              type="button"
              aria-label="Dash"
              onTouchStart={() => onVirtualAction('dash', true)}
              onTouchEnd={() => onVirtualAction('dash', false)}
              className="h-10 px-2.5 rounded border border-stone-700 bg-[#12141c]/90 text-xs font-semibold text-stone-200"
            >
              Dash
            </button>
            <button
              type="button"
              aria-label="Attack"
              onTouchStart={() => onVirtualAction('lightAttack', true)}
              onTouchEnd={() => onVirtualAction('lightAttack', false)}
              className="h-10 px-2.5 rounded border border-amber-600 bg-amber-900/80 text-xs font-semibold text-amber-100"
            >
              Hit
            </button>
            <button
              type="button"
              aria-label="Parry"
              onTouchStart={() => onVirtualAction('parry', true)}
              onTouchEnd={() => onVirtualAction('parry', false)}
              className="h-10 px-2.5 rounded border border-sky-700 bg-[#12141c]/90 text-xs font-semibold text-sky-300"
            >
              Parry
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
