import React, { useEffect, useMemo, useState } from 'react';
import {
  Anchor,
  Backpack,
  BookOpen,
  Bug,
  Camera,
  ChevronDown,
  ChevronRight,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
  Skull,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ABILITY_CATALOG,
  ABSORBED_ABILITY_INFO,
  BESTIARY_CATALOG,
  DEFAULT_KEY_BINDINGS,
  DIFFICULTY_MODIFIERS,
  ITEM_CATALOG,
  SKILL_TREE_NODES,
} from '../game/constants';
import {
  AWAKENING_LEVER_GATE_COL,
  CRYPT_GATE_COL,
  CRYPT_PUZZLE_GATE_COL,
  ROOM_ZONES,
  SAINT_ARENA_GATE_COL,
  SANCTUM_EAST_GATE_COL,
  SANCTUM_GATE_COL,
  SECRET_BARK_WALL_COL,
  SHORTCUT_GATE_COL,
  SHRINE_LOCATIONS,
  VILLAGE_OFFSET_X,
  WORLD_HEIGHT_TILES,
  WORLD_WIDTH_TILES,
} from '../game/levelData';
import {
  canUnlockSkill,
  computeEffectiveStats,
  formatKeyLabel,
  getMainObjective,
  getResolveTitle,
} from '../game/rules';
import type {
  ActionKey,
  DifficultyMode,
  EnemyType,
  GameSettings,
  HudSnapshot,
  SaveDataV1,
  SkillNodeId,
} from '../game/types';

export type MenuTab =
  | 'inventory'
  | 'skills'
  | 'abilities'
  | 'bestiary'
  | 'map'
  | 'quests'
  | 'settings';

export type DebugTeleportZone =
  | 'awakening'
  | 'training'
  | 'courtyard'
  | 'shrine'
  | 'outskirts'
  | 'captain'
  | 'crypt'
  | 'warden'
  | 'boss'
  | 'threshold'
  | 'forest_trail'
  | 'moonpool'
  | 'mire'
  | 'thicket'
  | 'saint'
  | 'anchor_grotto'
  | 'canopy';

interface GameMenuModalProps {
  mode: 'paused' | 'menu' | 'title_settings';
  activeTab: MenuTab;
  onChangeTab: (tab: MenuTab) => void;
  save: SaveDataV1;
  hud: HudSnapshot | null;
  debugInvincible: boolean;
  onResume: () => void;
  onRestartAtShrine: () => void;
  onReturnTitle: () => void;
  onEquipItem: (itemId: string) => void;
  onUnlockSkill: (nodeId: SkillNodeId) => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onToggleSkipTutorial?: (skip: boolean) => void;
  onSkipTutorialNow?: () => void;
  onEnterPhotoMode: () => void;
  onDebugTeleport: (zone: DebugTeleportZone) => void;
  onDebugSpawnEnemy: (type: EnemyType) => void;
  onDebugGrantSouls: () => void;
  onToggleDebugInvincible: () => void;
}

const ACTION_LABELS: { key: ActionKey; label: string }[] = [
  { key: 'left', label: 'Move Left' },
  { key: 'right', label: 'Move Right' },
  { key: 'jump', label: 'Jump' },
  { key: 'crouch', label: 'Crouch' },
  { key: 'dash', label: 'Dash / Hold Sprint' },
  { key: 'lightAttack', label: 'Light Attack' },
  { key: 'heavyAttack', label: 'Heavy Attack' },
  { key: 'parry', label: 'Parry / Hold Guard' },
  { key: 'ranged', label: 'Spirit Bolt (Spirit)' },
  { key: 'grapple', label: 'Spirit Grapple (Spirit)' },
  { key: 'antidote', label: 'Antidote / Spare' },
  { key: 'ultimate', label: 'Celestial Judgement (Wrath)' },
  { key: 'heal', label: 'Heal Flask' },
  { key: 'interact', label: 'Interact' },
];

const WorldMapZonesLayer = React.memo(({ discoveredKey }: { discoveredKey: string }) => {
  const knownSet = new Set(discoveredKey ? discoveredKey.split(',') : []);
  return (
    <>
      {ROOM_ZONES.map((r) => {
        const known = knownSet.has(r.id);
        const isTunnel = r.id === 'underground_tunnel';
        return (
          <rect
            key={r.id}
            x={r.x1}
            y={isTunnel ? 24 : 2}
            width={r.x2 - r.x1 - 0.6}
            height={isTunnel ? 8 : 20}
            fill={known ? r.ambientHue : '#0d0e13'}
            stroke={known ? '#57534e' : '#27272a'}
            strokeWidth="0.6"
          />
        );
      })}
      <rect x="0" y="22" width={WORLD_WIDTH_TILES} height="2" fill="#3f3f46" opacity="0.85" />
      <rect x="35" y="12" width="15" height="2" fill="#57534e" />
      <rect x={VILLAGE_OFFSET_X + 41} y="9" width="11" height="2" fill="#57534e" />
    </>
  );
});

export const GameMenuModal: React.FC<GameMenuModalProps> = ({
  mode,
  activeTab,
  onChangeTab,
  save,
  hud,
  debugInvincible,
  onResume,
  onRestartAtShrine,
  onReturnTitle,
  onEquipItem,
  onUnlockSkill,
  onUpdateSettings,
  onToggleSkipTutorial,
  onSkipTutorialNow,
  onEnterPhotoMode,
  onDebugTeleport,
  onDebugSpawnEnemy,
  onDebugGrantSouls,
  onToggleDebugInvincible,
}) => {
  const [rebindingKey, setRebindingKey] = useState<ActionKey | null>(null);
  const [bestiaryFilter, setBestiaryFilter] = useState<'all' | 'Opening Chapter' | 'Whispering Forest'>('all');
  const [selectedBestiaryId, setSelectedBestiaryId] = useState<string>('hollow');
  const [debugOpen, setDebugOpen] = useState(false);
  const [confirmAbandonTitle, setConfirmAbandonTitle] = useState(false);
  const isCombatLockedOut = Boolean(hud?.isCombatLockedOut);

  const stats = useMemo(
    () =>
      computeEffectiveStats(
        save.character.origin,
        save.attributes,
        save.skills,
        save.equippedWeaponId,
        save.equippedArmorId,
        save.equippedRelicId,
        save.upgrades,
        save.absorbedAbilities
      ),
    [
      save.character.origin,
      save.attributes,
      save.skills,
      save.equippedWeaponId,
      save.equippedArmorId,
      save.equippedRelicId,
      save.upgrades,
      save.absorbedAbilities,
    ]
  );

  const resolveInfo = useMemo(() => getResolveTitle(save.resolve), [save.resolve]);

  const tabs: { id: MenuTab; label: string; icon: React.ReactNode }[] = useMemo(
    () =>
      mode === 'title_settings'
        ? [{ id: 'settings', label: 'Settings', icon: <Settings className="h-3.5 w-3.5" /> }]
        : [
            { id: 'inventory', label: 'Inventory', icon: <Backpack className="h-3.5 w-3.5" /> },
            { id: 'skills', label: 'Skill Tree', icon: <Sparkles className="h-3.5 w-3.5" /> },
            { id: 'abilities', label: 'Abilities', icon: <Anchor className="h-3.5 w-3.5" /> },
            { id: 'bestiary', label: 'Bestiary', icon: <Skull className="h-3.5 w-3.5" /> },
            { id: 'map', label: 'World Map', icon: <MapIcon className="h-3.5 w-3.5" /> },
            { id: 'quests', label: 'Quests & Lore', icon: <BookOpen className="h-3.5 w-3.5" /> },
            { id: 'settings', label: 'Settings', icon: <Settings className="h-3.5 w-3.5" /> },
          ],
    [mode]
  );

  // Menu Input Safety: capture Q/E and 1-7 navigation cleanly without leaking to gameplay
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (rebindingKey !== null) return;
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mode === 'title_settings') {
        if (ev.code === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          onResume();
        }
        return;
      }

      if (ev.code === 'KeyQ' || ev.code === 'KeyE') {
        ev.preventDefault();
        ev.stopPropagation();
        const curIdx = tabs.findIndex((t) => t.id === activeTab);
        const dir = ev.code === 'KeyE' ? 1 : -1;
        const nextIdx = (curIdx + dir + tabs.length) % tabs.length;
        onChangeTab(tabs[nextIdx].id);
        return;
      }

      if (ev.code.startsWith('Digit')) {
        const num = Number(ev.code.slice(5));
        if (num >= 1 && num <= tabs.length) {
          ev.preventDefault();
          ev.stopPropagation();
          onChangeTab(tabs[num - 1].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeTab, mode, onChangeTab, onResume, rebindingKey, tabs]);

  const handleBindKey = (action: ActionKey) => {
    setRebindingKey(action);
    const listener = (ev: KeyboardEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      window.removeEventListener('keydown', listener, true);
      setRebindingKey(null);
      if (ev.code === 'Escape') return;
      onUpdateSettings({
        keyBindings: {
          ...save.settings.keyBindings,
          [action]: ev.code,
        },
      });
    };
    window.addEventListener('keydown', listener, true);
  };

  const unlockedEquip = useMemo(
    () =>
      save.unlockedItemIds
        .map((id) => ITEM_CATALOG[id])
        .filter((it) => it && it.category !== 'lore'),
    [save.unlockedItemIds]
  );

  const unlockedLore = useMemo(
    () =>
      save.unlockedItemIds
        .map((id) => ITEM_CATALOG[id])
        .filter((it) => it && it.category === 'lore'),
    [save.unlockedItemIds]
  );

  const totalLoreCount = useMemo(
    () => Object.values(ITEM_CATALOG).filter((it) => it.category === 'lore').length,
    []
  );

  const visibleAbilities = useMemo(
    () =>
      ABILITY_CATALOG.filter((ab) => {
        if (ab.unlockRequirement === 'grapple') return save.hasSpiritGrapple;
        if (ab.unlockRequirement === 'antidote') {
          return (
            save.miraAntidoteUnlocked ||
            save.antidoteCharges > 0 ||
            save.villageNorthGateOpen ||
            save.bestiarySeen.includes('sporecaster')
          );
        }
        return true;
      }),
    [save.antidoteCharges, save.bestiarySeen, save.hasSpiritGrapple, save.miraAntidoteUnlocked, save.villageNorthGateOpen]
  );

  const filteredBestiary = useMemo(
    () =>
      BESTIARY_CATALOG.filter(
        (entry) => bestiaryFilter === 'all' || entry.region === bestiaryFilter
      ),
    [bestiaryFilter]
  );

  const activeBestiaryEntry =
    filteredBestiary.find((b) => b.id === selectedBestiaryId) ?? filteredBestiary[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#08090d]/90 p-2 sm:p-4 md:p-7"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'title_settings' ? 'Settings' : 'Pause and Codex'}
    >
      <div className="flex h-full max-h-[720px] w-full max-w-6xl flex-col border-y sm:border border-stone-800 bg-[#0d0f14] shadow-2xl overflow-hidden">
        {/* Top Navigation Rail */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800/90 px-4 sm:px-6 py-3 bg-[#0a0c10]">
          <div className="flex flex-wrap items-center gap-1">
            {tabs.map((t, idx) => {
              const needsVisit =
                save.tutorialStep === 'open_menus' &&
                (t.id === 'inventory' || t.id === 'skills' || t.id === 'map' || t.id === 'quests') &&
                !save.tutorialMenusVisited[t.id];
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'border-amber-400 text-amber-200'
                      : needsVisit
                      ? 'border-amber-500/70 text-amber-200 hover:text-white'
                      : 'border-transparent text-stone-400 hover:text-stone-100'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {mode !== 'title_settings' && (
                    <span className="hidden lg:inline text-[0.65rem] font-mono-nums text-stone-400">
                      {idx + 1}
                    </span>
                  )}
                  {needsVisit && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-4">
            {mode !== 'title_settings' && (
              <span className="hidden sm:inline font-mono-nums text-xs font-semibold text-amber-300">
                {save.ashShards} Shards · Lv.{save.level}
              </span>
            )}
            <button
              type="button"
              aria-label="Close Menu"
              onClick={onResume}
              className="flex h-8 w-8 items-center justify-center border border-stone-800 text-stone-300 hover:border-amber-500 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Split Body: Slim Pause Quick-Actions Rail + Active Codex View */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          {mode !== 'title_settings' && (
            <aside className="flex md:w-56 shrink-0 flex-row md:flex-col justify-between gap-3 border-b md:border-b-0 md:border-r border-stone-800/90 bg-[#0a0c10]/60 px-4 py-3 md:py-5 overflow-x-auto">
              <div className="flex md:flex-col items-center md:items-stretch gap-3 min-w-0">
                <div className="hidden md:block pb-3 border-b border-stone-800/80">
                  <div className="font-display text-base font-bold text-stone-100 truncate">
                    {save.character.name}
                  </div>
                  <div className="text-[0.7rem] text-stone-400 truncate">
                    {hud?.zoneName ?? 'Ashen Village'}
                  </div>
                  <div className="mt-2.5 space-y-1 text-xs font-mono-nums">
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">HP</span>
                      <span>
                        {hud?.hp ?? stats.maxHp}/{stats.maxHp}
                      </span>
                    </div>
                    <div
                      className="flex justify-between text-stone-200"
                      title={`${resolveInfo.label} (${save.resolve}/100)`}
                    >
                      <span className="text-stone-400">Resolve</span>
                      <span
                        className={
                          resolveInfo.tone === 'mercy'
                            ? 'text-sky-300'
                            : resolveInfo.tone === 'ash'
                            ? 'text-red-300'
                            : 'text-amber-300'
                        }
                      >
                        {save.resolve}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onResume}
                  className="flex items-center justify-center md:justify-start gap-2 border-l-2 border-amber-400 bg-amber-950/35 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-900/45 cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span>Resume [Esc]</span>
                </button>

                <button
                  type="button"
                  disabled={isCombatLockedOut}
                  data-testid="pause-photo-mode"
                  title={
                    isCombatLockedOut
                      ? 'Unavailable during boss fights or Spirit Realm sequences'
                      : 'Freeze action and hide HUD for screenshots'
                  }
                  onClick={onEnterPhotoMode}
                  className={`flex items-center justify-center md:justify-start gap-2 px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    isCombatLockedOut
                      ? 'text-stone-500 cursor-not-allowed'
                      : 'text-stone-200 hover:text-amber-200 cursor-pointer'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                  <span>Photo Mode</span>
                </button>

                <button
                  type="button"
                  disabled={isCombatLockedOut}
                  data-testid="pause-respawn-shrine"
                  title={
                    isCombatLockedOut
                      ? 'Disabled during boss fights or Spirit Realm sequences'
                      : 'Drops carried Ash Shards on nearest safe ground and restores HP & flasks at your last Save Shrine'
                  }
                  onClick={onRestartAtShrine}
                  className={`flex items-center justify-center md:justify-start gap-2 px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                    isCombatLockedOut
                      ? 'text-stone-500 cursor-not-allowed'
                      : 'text-stone-200 hover:text-amber-200 cursor-pointer'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                  <span>Respawn at Shrine</span>
                </button>

                <button
                  type="button"
                  data-testid="pause-return-title"
                  onClick={() => {
                    if (isCombatLockedOut) {
                      setConfirmAbandonTitle(true);
                    } else {
                      onReturnTitle();
                    }
                  }}
                  className="flex items-center justify-center md:justify-start gap-2 px-3 py-1.5 text-xs font-medium text-stone-300 hover:text-stone-100 cursor-pointer whitespace-nowrap"
                >
                  <span>Return to Title</span>
                </button>

                {confirmAbandonTitle && (
                  <div
                    data-testid="abandon-fight-confirm"
                    className="border-l-2 border-red-500 bg-red-950/35 p-2.5 text-xs space-y-2"
                  >
                    <p className="text-stone-200 leading-relaxed">
                      Abandon active encounter? You will wake at your last Save Shrine on Continue, and carried Ash Shards stay where they fell.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="confirm-abandon-title"
                        onClick={() => {
                          setConfirmAbandonTitle(false);
                          onReturnTitle();
                        }}
                        className="border border-red-500/80 bg-red-800/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        Abandon
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAbandonTitle(false)}
                        className="border border-stone-700 px-2.5 py-1 text-xs text-stone-200 hover:text-white cursor-pointer"
                      >
                        Stay
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="hidden md:block pt-3 border-t border-stone-800/80 text-[0.7rem] text-stone-400">
                Q / E or 1–7 to switch tabs
              </div>
            </aside>
          )}

          {/* Active Codex Panel */}
          <div className="flex-1 overflow-y-auto p-5 md:p-6">
            {activeTab === 'inventory' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-5">
                  <div className="border-l-2 border-amber-500/70 pl-4 space-y-2 text-xs font-mono-nums">
                    <h3 className="font-display text-sm font-bold text-stone-100 mb-2">
                      Combat Attributes
                    </h3>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Max Vitality</span>
                      <span>{stats.maxHp}</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Attack Power</span>
                      <span>{stats.baseDamage}</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Critical Chance</span>
                      <span>{Math.round(stats.critChance * 100)}%</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Defense</span>
                      <span>{stats.defense}</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Parry Window</span>
                      <span>{Math.round(stats.parryWindow * 1000)}ms</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Healing Flasks</span>
                      <span>
                        {stats.maxFlasks} ({stats.flaskHealAmount} HP)
                      </span>
                    </div>
                    {stats.poisonResist > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Poison Resist</span>
                        <span>{Math.round(stats.poisonResist * 100)}%</span>
                      </div>
                    )}
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Wrath Power</span>
                      <span>{Math.round(stats.ultimateMultiplier * 100)}%</span>
                    </div>
                    <div className="flex justify-between text-stone-200">
                      <span className="text-stone-400">Spirit Bolt Mult</span>
                      <span>{Math.round(stats.rangedBonusMult * 100)}%</span>
                    </div>
                    <div className="flex justify-between border-t border-stone-800/80 pt-2">
                      <span className="text-stone-400">Resolve</span>
                      <span
                        className={
                          resolveInfo.tone === 'mercy'
                            ? 'text-sky-300'
                            : resolveInfo.tone === 'ash'
                            ? 'text-red-300'
                            : 'text-amber-300'
                        }
                      >
                        {resolveInfo.label} ({save.resolve})
                      </span>
                    </div>
                    <p className="pt-1 text-xs font-sans text-stone-300 leading-relaxed">
                      Spirit and Wrath are two independent resources with separate regeneration and spend rules.
                    </p>
                  </div>

                  {save.absorbedAbilities.length > 0 && (
                    <div className="border-l-2 border-red-500/70 pl-4 space-y-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-red-300">
                        Absorbed Embers
                      </h4>
                      {save.absorbedAbilities.map((abId) => (
                        <div key={abId} className="text-xs">
                          <div className="font-semibold text-stone-100">
                            {ABSORBED_ABILITY_INFO[abId].name}
                          </div>
                          <div className="text-stone-400">
                            {ABSORBED_ABILITY_INFO[abId].description}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-8 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">
                    Arms, Vestments &amp; Relics
                  </h3>
                  <div className="divide-y divide-stone-800/80">
                    {unlockedEquip.map((item) => {
                      const equipped =
                        save.equippedWeaponId === item.id ||
                        save.equippedArmorId === item.id ||
                        save.equippedRelicId === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`flex flex-wrap items-center justify-between gap-3 py-3 pl-3 ${
                            equipped ? 'border-l-2 border-amber-400 bg-amber-950/15' : 'border-l-2 border-transparent'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-stone-100">
                                {item.name}
                              </span>
                              <span className="text-[0.65rem] uppercase tracking-wider text-amber-400">
                                {item.category}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-stone-400">{item.description}</p>
                            <div className="mt-1 text-[0.7rem] font-mono-nums text-stone-300">
                              {item.attackBonus ? `+${item.attackBonus} ATK ` : ''}
                              {item.defenseBonus ? `+${item.defenseBonus} DEF ` : ''}
                              {item.maxHpBonus ? `+${item.maxHpBonus} HP ` : ''}
                              {item.staminaRegenBonus ? `+${item.staminaRegenBonus} STM/s` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => onEquipItem(item.id)}
                            className={`px-3.5 py-1.5 text-xs font-semibold ${
                              equipped
                                ? 'text-amber-300 cursor-default'
                                : 'border border-amber-600/80 bg-amber-800/80 text-stone-50 hover:bg-amber-700 cursor-pointer'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'skills' && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-stone-800/80 mb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-stone-100">
                      Ashen Skill Tree
                    </h3>
                    <p className="text-xs text-stone-400">
                      Channel Ash Shards into steel, mobility, and ember arts.
                    </p>
                  </div>
                  <span className="font-mono-nums text-sm font-semibold text-amber-300">
                    {save.ashShards} Ash Shards
                  </span>
                </div>

                <div className="divide-y divide-stone-800/80">
                  {SKILL_TREE_NODES.map((node) => {
                    const rank = save.skills[node.id] ?? 0;
                    const check = canUnlockSkill(node.id, save.skills, save.ashShards);
                    return (
                      <div
                        key={node.id}
                        className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5">
                            <h4 className="font-display text-sm font-bold text-stone-100">
                              {node.name}
                            </h4>
                            <span className="text-[0.7rem] uppercase tracking-wider text-amber-400">
                              {node.category}
                            </span>
                            <span className="font-mono-nums text-xs text-stone-300">
                              Rank {rank}/{node.maxRank}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-stone-300">{node.summary}</p>
                          <p className="mt-0.5 text-[0.7rem] text-emerald-300">
                            {node.effectPerRank}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={!check.ok}
                          onClick={() => onUnlockSkill(node.id)}
                          className={`min-w-[145px] border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            check.cost === null
                              ? 'border-emerald-700/60 text-emerald-300 cursor-default'
                              : check.ok
                              ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                              : 'border-stone-800 text-stone-500 cursor-not-allowed'
                          }`}
                        >
                          {check.cost === null ? 'Mastered' : `Upgrade (${check.cost})`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'abilities' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-800/80">
                  <div>
                    <h3 className="font-display text-lg font-bold text-stone-100">
                      Abilities &amp; Live Keybinds
                    </h3>
                    <p className="text-xs text-stone-300">
                      Spirit and Wrath are two independent resources with separate regeneration and spend rules.
                    </p>
                  </div>
                  {!save.hasSpiritGrapple && (
                    <span className="text-xs text-stone-400">
                      Resolve The Rootbound Saint to awaken Spirit Grapple.
                    </span>
                  )}
                </div>

                <div className="divide-y divide-stone-800/80">
                  {visibleAbilities.map((ab) => {
                    const keyLabel = ab.actionKey
                      ? formatKeyLabel(save.settings.keyBindings[ab.actionKey])
                      : ab.staticBindLabel ?? 'Auto';
                    return (
                      <div
                        key={ab.id}
                        data-testid={`ability-card-${ab.id}`}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2.5">
                            <h4 className="font-display text-sm font-bold text-stone-100">
                              {ab.name}
                            </h4>
                            <span className="font-mono-nums text-xs font-semibold text-amber-300">
                              [{keyLabel}]
                            </span>
                            <span className="font-mono-nums text-[0.7rem] text-teal-300">
                              · {ab.costLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-stone-300">{ab.summary}</p>
                        </div>
                        <div className="text-[0.7rem] text-stone-400 sm:text-right shrink-0">
                          {ab.scalingNote}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'bestiary' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-800/80">
                  <div>
                    <h3 className="font-display text-lg font-bold text-stone-100">
                      Guardian&apos;s Bestiary
                    </h3>
                    <p className="text-xs text-stone-400">
                      Sight foes to log them; defeat or spare them to uncover tactics.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs">
                    {(['all', 'Opening Chapter', 'Whispering Forest'] as const).map((region) => (
                      <button
                        key={region}
                        type="button"
                        onClick={() => setBestiaryFilter(region)}
                        className={`border-b-2 px-3 py-1 cursor-pointer ${
                          bestiaryFilter === region
                            ? 'border-amber-400 text-amber-200 font-semibold'
                            : 'border-transparent text-stone-400 hover:text-stone-100'
                        }`}
                      >
                        {region === 'all' ? 'All' : region}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Clean Master-Detail Bestiary Split */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  <div className="md:col-span-5 divide-y divide-stone-800/60 max-h-[430px] overflow-y-auto pr-1">
                    {filteredBestiary.map((entry) => {
                      const defeated = save.bestiaryDefeated.includes(entry.id);
                      const seen = defeated || save.bestiarySeen.includes(entry.id);
                      const active = activeBestiaryEntry?.id === entry.id;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          data-testid={`bestiary-card-${entry.id}`}
                          onClick={() => setSelectedBestiaryId(entry.id)}
                          className={`w-full flex items-center justify-between py-2.5 px-2 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-l-2 border-amber-400 bg-amber-950/20 text-stone-100'
                              : 'border-l-2 border-transparent text-stone-300 hover:text-white'
                          }`}
                        >
                          <span className="font-display font-semibold">
                            {seen ? entry.name : '???'}
                          </span>
                          <span className="text-[0.7rem] text-stone-400">
                            {defeated ? entry.tier : seen ? 'Sighted' : entry.region}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="md:col-span-7 border-l border-stone-800/80 pl-5">
                    {activeBestiaryEntry && (() => {
                      const defeated = save.bestiaryDefeated.includes(activeBestiaryEntry.id);
                      const seen = defeated || save.bestiarySeen.includes(activeBestiaryEntry.id);
                      const count = save.bestiaryKills[activeBestiaryEntry.id] ?? 0;
                      if (!seen) {
                        return (
                          <div className="space-y-2 py-4">
                            <div className="font-display text-lg font-bold text-stone-300">
                              Unencountered Foe
                            </div>
                            <p className="text-xs text-stone-400">
                              Explore {activeBestiaryEntry.region} to encounter and record this creature.
                            </p>
                          </div>
                        );
                      }
                      if (!defeated) {
                        return (
                          <div className="space-y-2 py-2">
                            <div className="font-display text-xl font-bold text-stone-100">
                              {activeBestiaryEntry.name}
                            </div>
                            <div className="text-xs text-amber-300">
                              {activeBestiaryEntry.region} · {activeBestiaryEntry.tier}
                            </div>
                            <p className="pt-2 text-xs text-stone-300 italic">
                              Sighted — defeat or spare this foe once to reveal weaknesses, counterplay, and lore.
                            </p>
                          </div>
                        );
                      }
                      return (
                        <div className="space-y-3 py-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-800/80 pb-2">
                            <h4 className="font-display text-xl font-bold text-amber-200">
                              {activeBestiaryEntry.name}
                            </h4>
                            <span className="font-mono-nums text-xs text-stone-300">
                              {activeBestiaryEntry.tier} · {activeBestiaryEntry.hpEstimate} · Resolved {count}×
                            </span>
                          </div>
                          <div className="text-xs text-teal-300">
                            <span className="font-semibold text-stone-200">Weaknesses: </span>
                            {activeBestiaryEntry.weaknesses}
                          </div>
                          <p className="text-xs leading-relaxed text-stone-200">
                            <span className="font-semibold text-stone-100">Counterplay: </span>
                            {activeBestiaryEntry.counterplay}
                          </p>
                          <p className="border-t border-stone-800/80 pt-3 text-xs leading-relaxed text-stone-400">
                            {activeBestiaryEntry.lore}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'map' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-stone-100">
                      Ashen Realm: World Map
                    </h3>
                    <p className="text-xs text-stone-400">
                      {save.discoveredRooms.length} / {ROOM_ZONES.length} Sub-zones Discovered
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-stone-300">
                    <span className="text-sky-300">● Guardian / Remnant</span>
                    <span className="text-amber-300">● Save Shrine</span>
                    <span className="text-red-400">● Boss</span>
                  </div>
                </div>

                <div className="border-y border-stone-800 bg-[#08090d] py-3 px-2">
                  <svg
                    viewBox={`0 0 ${WORLD_WIDTH_TILES} ${WORLD_HEIGHT_TILES}`}
                    className="w-full h-44"
                  >
                    <WorldMapZonesLayer discoveredKey={save.discoveredRooms.join(',')} />
                    {!save.awakeningGateOpen && (
                      <rect x={AWAKENING_LEVER_GATE_COL} y="16" width="2.2" height="6" fill="#b45309" />
                    )}
                    {!save.shortcutOpen && (
                      <rect x={SHORTCUT_GATE_COL} y="16" width="2.2" height="6" fill="#b45309" />
                    )}
                    {!save.hasCryptKey && (
                      <rect x={CRYPT_GATE_COL} y="16" width="2.6" height="7" fill="#d97706" />
                    )}
                    {!save.cryptPuzzleSolved && (
                      <rect x={CRYPT_PUZZLE_GATE_COL} y="16" width="2.6" height="7" fill="#38bdf8" />
                    )}
                    {!save.sanctumGateOpen && (
                      <rect x={SANCTUM_GATE_COL} y="17" width="3" height="7" fill="#dc2626" />
                    )}
                    {!save.villageNorthGateOpen && (
                      <rect x={SANCTUM_EAST_GATE_COL} y="17" width="3" height="7" fill="#f59e0b" />
                    )}
                    {!save.secretBarkBroken && (
                      <rect x={SECRET_BARK_WALL_COL} y="16" width="2.6" height="6" fill="#92400e" />
                    )}
                    {!save.hasSpiritGrapple && (
                      <rect x={SAINT_ARENA_GATE_COL} y="15" width="3" height="8" fill="#10b981" />
                    )}

                    {SHRINE_LOCATIONS.map((sh) => (
                      <circle
                        key={sh.id}
                        cx={Math.round(sh.x / 32)}
                        cy={Math.round(sh.y / 32)}
                        r="3.8"
                        fill={save.discoveredShrines.includes(sh.id) ? '#fbbf24' : '#78716c'}
                      >
                        <title>{sh.name}</title>
                      </circle>
                    ))}
                    {save.droppedShards && (
                      <circle
                        cx={Math.round(save.droppedShards.x / 32)}
                        cy={Math.round(save.droppedShards.y / 32)}
                        r="4"
                        fill="#7dd3fc"
                      />
                    )}
                    {!save.defeatedBosses.includes('captain_miniboss') && (
                      <circle cx="450" cy="21" r="3.4" fill="#f97316" />
                    )}
                    {!save.defeatedBosses.includes('warden_miniboss') && (
                      <circle cx="558" cy="22" r="3.6" fill="#f97316" />
                    )}
                    {!save.defeatedBosses.includes('boss_vaelkor') && (
                      <circle cx="602" cy="22" r="4.2" fill="#ef4444" />
                    )}
                    {!save.defeatedBosses.includes('boss_root_saint') && (
                      <circle cx="901" cy="21" r="4.2" fill="#10b981" />
                    )}
                    {hud && <circle cx={hud.playerX} cy={hud.playerY} r="4.8" fill="#38bdf8" />}
                  </svg>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 gap-y-1.5 text-[0.7rem]">
                  {ROOM_ZONES.map((r) => {
                    const known = save.discoveredRooms.includes(r.id);
                    const isHere = hud?.roomId === r.id;
                    return (
                      <div
                        key={r.id}
                        title={known ? `${r.name} (Tiles ${r.x1}..${r.x2})` : 'Unexplored sub-zone'}
                        className={`truncate border-l-2 pl-2 py-0.5 ${
                          isHere
                            ? 'border-sky-400 text-sky-200 font-semibold'
                            : known
                            ? 'border-stone-700 text-stone-300'
                            : 'border-stone-800 text-stone-400'
                        }`}
                      >
                        {known ? r.name.replace('The Awakening: ', '') : 'Unexplored Region'}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'quests' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="border-l-2 border-amber-400 pl-3.5 py-1">
                    <div className="text-[0.7rem] font-semibold uppercase tracking-wider text-amber-300">
                      Current Main Objective
                    </div>
                    <p className="mt-1 text-sm text-stone-100">{getMainObjective(save)}</p>
                  </div>

                  {/* Resolve Guide Section */}
                  <div
                    data-testid="resolve-guide-card"
                    className="border-l-2 border-sky-400 pl-3.5 py-1 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                        Resolve &amp; Judgment Guide
                      </h4>
                      <span className="font-mono-nums text-xs font-semibold text-sky-200">
                        {resolveInfo.label} ({save.resolve}/100)
                      </span>
                    </div>
                    {save.resolveGuideUnlocked || save.bossOutcomes.captain !== undefined ? (
                      <div className="space-y-1.5 text-xs leading-relaxed text-stone-300">
                        <p>
                          <strong className="text-sky-300">Spare (+Resolve):</strong> Preserves fallen guardians, earns NPC trust, protective relics, and radiant outcomes.
                        </p>
                        <p>
                          <strong className="text-amber-300">Defeat (0 Resolve):</strong> Ends the fight cleanly by steel without claiming their ember.
                        </p>
                        <p>
                          <strong className="text-red-300">Absorb (-Resolve):</strong> Consumes their essence for raw combat power, darkening dialogue and fates.
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-stone-400">
                        Full details unlock when you judge a fallen guardian at the brink of defeat.
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-stone-800/80 space-y-2 text-xs">
                    <h3 className="text-[0.7rem] font-semibold uppercase tracking-wider text-stone-400">
                      Exploration &amp; Forest Aid
                    </h3>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Missing Villagers Rescued</span>
                      <span className="font-mono-nums text-amber-300">
                        {save.rescuedVillagers.length}/2
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Beacon Braziers Kindled</span>
                      <span className="font-mono-nums text-amber-300">
                        {save.litBraziers.length}/3
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Village Well Secret Wall</span>
                      <span className="text-stone-300">
                        {save.tunnelWallBroken ? 'Opened' : 'Unfound'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Ruined Chapel Spirit Trial</span>
                      <span className="text-stone-300">
                        {save.chapelTrialCleared ? 'Cleared (+Resolve)' : 'Available'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Wren&apos;s Blighted Glowcaps</span>
                      <span className="font-mono-nums text-teal-300">
                        {save.wrenQuestStage === 'complete'
                          ? 'Complete'
                          : `${save.collectedGlowcaps.length}/3`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Veyra&apos;s Silent Forest Totems</span>
                      <span className="font-mono-nums text-emerald-300">
                        {save.veyraQuestStage === 'complete'
                          ? 'Complete'
                          : `${save.cleansedTotems.length}/3`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-300">Heart-Root Fate</span>
                      <span className="text-amber-300 capitalize">
                        {save.heartRootChoice === 'none' ? 'Unresolved' : save.heartRootChoice}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t md:border-t-0 md:border-l border-stone-800/80 pt-4 md:pt-0 md:pl-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Recovered Lore Scrolls ({unlockedLore.length}/{totalLoreCount})
                  </h3>
                  {unlockedLore.length === 0 ? (
                    <p className="text-xs text-stone-400">
                      No lore scrolls recovered yet. Explore rooftops, tunnels, crypts, and forest glades to uncover the history of the Ashen Decay.
                    </p>
                  ) : (
                    <div className="divide-y divide-stone-800/70">
                      {unlockedLore.map((scroll) => (
                        <div key={scroll.id} className="py-3">
                          <h4 className="text-sm font-semibold text-amber-200">{scroll.name}</h4>
                          <p className="mt-1 text-xs leading-relaxed text-stone-300">
                            {scroll.loreText}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                      Difficulty, Audio &amp; HUD
                    </h3>

                    <div>
                      <label
                        htmlFor="difficulty-select"
                        className="block text-xs font-medium text-stone-300 mb-1"
                      >
                        Difficulty
                      </label>
                      <select
                        id="difficulty-select"
                        value={save.settings.difficulty}
                        onChange={(e) =>
                          onUpdateSettings({ difficulty: e.target.value as DifficultyMode })
                        }
                        className="w-full border-b border-stone-700 bg-[#0a0c10] px-3 py-2 text-xs text-stone-100"
                      >
                        {Object.entries(DIFFICULTY_MODIFIERS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <p className="mt-1 text-[0.7rem] text-stone-400">
                        {DIFFICULTY_MODIFIERS[save.settings.difficulty].description}
                      </p>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-stone-300 mb-1">
                        <span>Master Volume</span>
                        <span className="font-mono-nums">
                          {Math.round(save.settings.masterVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={save.settings.masterVolume}
                        onChange={(e) =>
                          onUpdateSettings({ masterVolume: parseFloat(e.target.value) })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-xs text-stone-300 mb-1">
                        <span>UI Scale / Text Size</span>
                        <span className="font-mono-nums">
                          {Math.round((save.settings.uiScale ?? 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        data-testid="setting-ui-scale"
                        min={0.85}
                        max={1.25}
                        step={0.05}
                        value={save.settings.uiScale ?? 1}
                        onChange={(e) =>
                          onUpdateSettings({ uiScale: parseFloat(e.target.value) })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div className="divide-y divide-stone-800/60 text-xs text-stone-200">
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span>Minimal HUD Auto-Fade</span>
                        <input
                          type="checkbox"
                          data-testid="setting-minimal-hud-fade"
                          checked={save.settings.minimalHudFade}
                          onChange={(e) =>
                            onUpdateSettings({ minimalHudFade: e.target.checked })
                          }
                          className="accent-amber-500"
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span>Screen Shake</span>
                        <input
                          type="checkbox"
                          checked={save.settings.screenShake}
                          onChange={(e) => onUpdateSettings({ screenShake: e.target.checked })}
                          className="accent-amber-500"
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span>Hitstop Freeze Frames</span>
                        <input
                          type="checkbox"
                          checked={save.settings.hitstopEnabled}
                          onChange={(e) => onUpdateSettings({ hitstopEnabled: e.target.checked })}
                          className="accent-amber-500"
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span>Floating Damage Numbers</span>
                        <input
                          type="checkbox"
                          checked={save.settings.damageNumbers}
                          onChange={(e) => onUpdateSettings({ damageNumbers: e.target.checked })}
                          className="accent-amber-500"
                        />
                      </label>
                      <label className="flex items-center justify-between py-2 cursor-pointer">
                        <span>Soft Lock-On for Spirit Bolts</span>
                        <input
                          type="checkbox"
                          checked={save.settings.autoLockOn}
                          onChange={(e) => onUpdateSettings({ autoLockOn: e.target.checked })}
                          className="accent-amber-500"
                        />
                      </label>
                      <label
                        className={`flex items-center justify-between py-2 ${
                          save.tutorialCompletedOnce
                            ? 'cursor-pointer text-stone-200'
                            : 'cursor-not-allowed text-stone-500'
                        }`}
                      >
                        <span>
                          {save.tutorialCompletedOnce
                            ? 'Skip Awakening Tutorial'
                            : 'Skip Tutorial (Complete Awakening once)'}
                        </span>
                        <input
                          type="checkbox"
                          disabled={!save.tutorialCompletedOnce}
                          checked={save.tutorialCompletedOnce && save.skipTutorialPreferred}
                          onChange={(e) => onToggleSkipTutorial?.(e.target.checked)}
                          className="accent-amber-500 disabled:opacity-40"
                        />
                      </label>
                      {mode !== 'title_settings' &&
                        !save.tutorialCompleted &&
                        (save.tutorialCompletedOnce || save.settings.debugMode) && (
                          <div className="py-2">
                            <button
                              type="button"
                              onClick={onSkipTutorialNow}
                              className="w-full border border-amber-600/70 bg-amber-950/40 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                            >
                              Skip Active Tutorial &rarr; Enter Ashen Village
                            </button>
                          </div>
                        )}
                      <label className="flex items-center justify-between py-2 cursor-pointer text-amber-300">
                        <span>Enable Debug Mode</span>
                        <input
                          type="checkbox"
                          checked={save.settings.debugMode}
                          onChange={(e) => onUpdateSettings({ debugMode: e.target.checked })}
                          className="accent-amber-500"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Keybindings */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                        Key Bindings
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ keyBindings: { ...DEFAULT_KEY_BINDINGS } })
                        }
                        className="text-[0.7rem] text-amber-400 hover:underline cursor-pointer"
                      >
                        Reset Defaults
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 divide-y sm:divide-y-0 divide-stone-800/60">
                      {ACTION_LABELS.map((item) => {
                        const code = save.settings.keyBindings[item.key];
                        const listening = rebindingKey === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleBindKey(item.key)}
                            className="flex items-center justify-between border-b border-stone-800/70 py-2 text-xs hover:text-amber-200 cursor-pointer"
                          >
                            <span className="text-stone-300">{item.label}</span>
                            <span className="font-mono-nums text-amber-300">
                              {listening ? 'Press key...' : formatKeyLabel(code)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Collapsible Developer Debug Tools */}
                {save.settings.debugMode && mode !== 'title_settings' && (
                  <div className="border-t border-sky-800/60 pt-4">
                    <button
                      type="button"
                      onClick={() => setDebugOpen((v) => !v)}
                      className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300 hover:text-sky-200 cursor-pointer"
                    >
                      {debugOpen ? (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      )}
                      <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Developer / Debug Teleports</span>
                    </button>

                    {debugOpen && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={onToggleDebugInvincible}
                          className={`border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                            debugInvincible
                              ? 'border-sky-400 bg-sky-800 text-white'
                              : 'border-stone-700 text-stone-300'
                          }`}
                        >
                          {debugInvincible ? 'Invincibility: ON' : 'Invincibility: OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={onDebugGrantSouls}
                          className="border border-stone-700 px-3 py-1.5 text-xs text-amber-300 hover:border-amber-500 cursor-pointer"
                        >
                          +500 Shards &amp; Full Heal
                        </button>
                        <button type="button" onClick={() => onDebugTeleport('awakening')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Awakening</button>
                        <button type="button" onClick={() => onDebugTeleport('training')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Training Grounds</button>
                        <button type="button" onClick={() => onDebugTeleport('courtyard')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Village Courtyard</button>
                        <button type="button" onClick={() => onDebugTeleport('shrine')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Village Square</button>
                        <button type="button" onClick={() => onDebugTeleport('outskirts')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Outskirts</button>
                        <button type="button" onClick={() => onDebugTeleport('captain')} className="border border-stone-700 px-3 py-1.5 text-xs text-orange-300 hover:border-orange-500 cursor-pointer">TP: Ashbound Captain</button>
                        <button type="button" onClick={() => onDebugTeleport('crypt')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Warden&apos;s Crypt</button>
                        <button type="button" onClick={() => onDebugTeleport('warden')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer">TP: Crypt Warden</button>
                        <button type="button" onClick={() => onDebugTeleport('boss')} className="border border-stone-700 px-3 py-1.5 text-xs text-red-300 hover:border-red-500 cursor-pointer">TP: Vaelkor Sanctum</button>
                        <button type="button" onClick={() => onDebugTeleport('threshold')} className="border border-stone-700 px-3 py-1.5 text-xs text-teal-200 hover:border-teal-500 cursor-pointer">TP: Sanctum Threshold</button>
                        <button type="button" onClick={() => onDebugTeleport('forest_trail')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">TP: Forest Trail</button>
                        <button type="button" onClick={() => onDebugTeleport('moonpool')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">TP: Moonpool Hollow</button>
                        <button type="button" onClick={() => onDebugTeleport('mire')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">TP: Blighted Mire</button>
                        <button type="button" onClick={() => onDebugTeleport('thicket')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">TP: Sunless Thicket</button>
                        <button type="button" onClick={() => onDebugTeleport('saint')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-200 hover:border-emerald-400 cursor-pointer">TP: Rootbound Saint</button>
                        <button type="button" onClick={() => onDebugTeleport('anchor_grotto')} className="border border-stone-700 px-3 py-1.5 text-xs text-teal-300 hover:border-teal-400 cursor-pointer">TP: Anchor Grotto</button>
                        <button type="button" onClick={() => onDebugTeleport('canopy')} className="border border-stone-700 px-3 py-1.5 text-xs text-teal-300 hover:border-teal-400 cursor-pointer">TP: Canopy Ascent</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('hollow')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer">Spawn Hollow</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('ambusher')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer">Spawn Stalker</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('shieldbearer')} className="border border-stone-700 px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer">Spawn Sentinel</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('thorn_sentinel')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">Spawn Thorn Sentinel</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('sporecaster')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">Spawn Sporecaster</button>
                        <button type="button" onClick={() => onDebugSpawnEnemy('vine_wraith')} className="border border-stone-700 px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer">Spawn Vine Wraith</button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
