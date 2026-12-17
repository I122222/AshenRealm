import React, { useState } from 'react';
import {
  Anchor,
  Backpack,
  BookOpen,
  Bug,
  Camera,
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
  { key: 'ranged', label: 'Spirit Bolt' },
  { key: 'grapple', label: 'Spirit Grapple' },
  { key: 'antidote', label: 'Antidote / Spare' },
  { key: 'ultimate', label: 'Ultimate' },
  { key: 'heal', label: 'Heal Flask' },
  { key: 'interact', label: 'Interact' },
];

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
  const stats = computeEffectiveStats(
    save.character.origin,
    save.attributes,
    save.skills,
    save.equippedWeaponId,
    save.equippedArmorId,
    save.equippedRelicId,
    save.upgrades,
    save.absorbedAbilities
  );
  const resolveInfo = getResolveTitle(save.resolve);

  // Focused Pause Card
  if (mode === 'paused') {
    return (
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0c10]/82 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
      >
        <div className="w-full max-w-md rounded border border-stone-700/80 bg-[#12141c] p-6 shadow-2xl">
          <h2 className="font-display text-2xl font-bold tracking-wider text-stone-100 text-center">
            Paused
          </h2>
          <p className="mt-1 text-center text-xs text-stone-400">
            {save.character.name} · Level {save.level} · {hud?.zoneName ?? 'Ashen Village'}
          </p>

          <div className="my-5 grid grid-cols-3 gap-2 rounded border border-stone-800 bg-[#0d0f15] p-3 text-center font-mono-nums text-xs">
            <div>
              <div className="text-stone-400">HP</div>
              <div className="font-semibold text-stone-100">
                {hud?.hp ?? stats.maxHp}/{stats.maxHp}
              </div>
            </div>
            <div>
              <div className="text-stone-400">Ash Shards</div>
              <div className="font-semibold text-amber-300">{save.ashShards}</div>
            </div>
            <div title={`${resolveInfo.label} (${save.resolve}/100) — Affects dialogue, rewards & endings`}>
              <div className="text-stone-400">Resolve</div>
              <div className="font-semibold text-sky-300">{save.resolve}</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="flex items-center justify-center gap-2 rounded border border-amber-500/80 bg-amber-700 py-2.5 text-sm font-semibold text-stone-50 hover:bg-amber-600 cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Resume</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onChangeTab('inventory')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-amber-600/60 cursor-pointer"
              >
                Inventory &amp; Skills
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('abilities')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-teal-500/70 cursor-pointer"
              >
                Abilities
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('bestiary')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-amber-600/60 cursor-pointer"
              >
                Bestiary
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('map')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-amber-600/60 cursor-pointer"
              >
                World Map
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('quests')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-sky-500/70 cursor-pointer"
              >
                Quests &amp; Resolve
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('settings')}
                className="rounded border border-stone-700 bg-[#171a24] py-2.5 text-xs font-medium text-stone-200 hover:border-amber-600/60 cursor-pointer"
              >
                Settings &amp; Debug
              </button>
            </div>

            <button
              type="button"
              onClick={onEnterPhotoMode}
              className="flex items-center justify-center gap-1.5 rounded border border-stone-700 bg-[#171a24] py-2 text-xs font-medium text-stone-200 hover:border-stone-500 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Photo Mode</span>
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onRestartAtShrine}
                className="flex items-center justify-center gap-1.5 rounded border border-stone-800 bg-[#0d0f15] py-2 text-xs font-medium text-stone-300 hover:border-stone-600 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Respawn at Shrine</span>
              </button>

              <button
                type="button"
                onClick={onReturnTitle}
                className="rounded border border-stone-800 bg-[#0d0f15] py-2 text-xs font-medium text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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

  const tabs: { id: MenuTab; label: string; icon: React.ReactNode }[] =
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
        ];

  const unlockedEquip = save.unlockedItemIds
    .map((id) => ITEM_CATALOG[id])
    .filter((it) => it && it.category !== 'lore');
  const unlockedLore = save.unlockedItemIds
    .map((id) => ITEM_CATALOG[id])
    .filter((it) => it && it.category === 'lore');
  const totalLoreCount = Object.values(ITEM_CATALOG).filter((it) => it.category === 'lore').length;
  const visibleAbilities = ABILITY_CATALOG.filter((ab) => {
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
  });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0c10]/88 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Character and World Menu"
    >
      <div className="flex h-full max-h-[700px] w-full max-w-5xl flex-col rounded border border-stone-700/80 bg-[#12141c] shadow-2xl overflow-hidden">
        {/* Header & Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 px-5 py-3.5 bg-[#0e1017]">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((t) => {
              const needsVisit =
                save.tutorialStep === 'open_menus' &&
                (t.id === 'inventory' || t.id === 'skills' || t.id === 'map' || t.id === 'quests') &&
                !save.tutorialMenusVisited[t.id];
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTab(t.id)}
                  className={`flex items-center gap-1.5 rounded px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-amber-700 text-stone-50'
                      : needsVisit
                      ? 'border border-amber-500/70 bg-amber-950/30 text-amber-200 hover:bg-amber-900/40'
                      : 'text-stone-400 hover:bg-stone-800 hover:text-stone-100'
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {needsVisit && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-4">
            <span className="font-mono-nums text-xs font-semibold text-amber-300">
              {save.ashShards} Ash Shards · Lv.{save.level}
            </span>
            <button
              type="button"
              aria-label="Close Menu"
              onClick={onResume}
              className="flex h-8 w-8 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-500 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6">
          {activeTab === 'inventory' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-4 space-y-4">
                <div className="rounded border border-stone-800 bg-[#0d0f15] p-4">
                  <h3 className="font-display text-base font-bold text-stone-100 mb-3">
                    {save.character.name}
                  </h3>
                  <div className="space-y-2 text-xs font-mono-nums">
                    <div className="flex justify-between text-stone-300">
                      <span>Max Health</span>
                      <span>{stats.maxHp}</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Attack Power</span>
                      <span>{stats.baseDamage}</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Critical Chance</span>
                      <span>{Math.round(stats.critChance * 100)}%</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Defense</span>
                      <span>{stats.defense}</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Parry Window</span>
                      <span>{Math.round(stats.parryWindow * 1000)}ms</span>
                    </div>
                    <div className="flex justify-between text-stone-300">
                      <span>Healing Flasks</span>
                      <span>
                        {stats.maxFlasks} ({stats.flaskHealAmount} HP)
                      </span>
                    </div>
                    {stats.poisonResist > 0 && (
                      <div
                        className="flex justify-between text-emerald-300"
                        title="Slows Blighted Mire Poison buildup & reduces spore damage"
                      >
                        <span>Poison Resistance</span>
                        <span>{Math.round(stats.poisonResist * 100)}%</span>
                      </div>
                    )}
                    <div
                      className="flex justify-between border-t border-stone-800 pt-2 text-stone-200"
                      title="Resolve shifts toward Mercy when sparing bosses/foes, or Ash when absorbing them."
                    >
                      <span>Resolve</span>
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
                  </div>
                </div>

                {save.absorbedAbilities.length > 0 && (
                  <div className="rounded border border-red-900/60 bg-red-950/20 p-4 space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-red-300">
                      Absorbed Boss Embers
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

              <div className="md:col-span-8 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Weapons, Armor &amp; Relics
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {unlockedEquip.map((item) => {
                    const equipped =
                      save.equippedWeaponId === item.id ||
                      save.equippedArmorId === item.id ||
                      save.equippedRelicId === item.id;
                    return (
                      <div
                        key={item.id}
                        title={`${item.name} — ${item.description}`}
                        className={`rounded border p-3.5 flex flex-col justify-between gap-3 ${
                          equipped
                            ? 'border-amber-500/80 bg-amber-950/20'
                            : 'border-stone-800 bg-[#0d0f15]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-stone-100">
                              {item.name}
                            </span>
                            <span className="text-[11px] uppercase text-amber-400">
                              {item.category}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-stone-400">{item.description}</p>
                        </div>

                        <div className="flex items-center justify-between border-t border-stone-800/80 pt-2">
                          <span className="text-[11px] font-mono-nums text-stone-300">
                            {item.attackBonus ? `+${item.attackBonus} ATK ` : ''}
                            {item.defenseBonus ? `+${item.defenseBonus} DEF ` : ''}
                            {item.maxHpBonus ? `+${item.maxHpBonus} HP ` : ''}
                            {item.staminaRegenBonus ? `+${item.staminaRegenBonus} STM/s` : ''}
                          </span>
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => onEquipItem(item.id)}
                            className={`rounded px-3 py-1 text-xs font-semibold ${
                              equipped
                                ? 'bg-stone-800 text-amber-300 cursor-default'
                                : 'bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'skills' && (
            <div>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-stone-100">
                    Ashen Skill Tree
                  </h3>
                  <p className="text-xs text-stone-400">
                    Channel collected Ash Shards into blade mastery, mobility, and ember arts.
                  </p>
                </div>
                <span className="font-mono-nums text-sm font-semibold text-amber-300">
                  Available: {save.ashShards} Ash Shards
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {SKILL_TREE_NODES.map((node) => {
                  const rank = save.skills[node.id] ?? 0;
                  const check = canUnlockSkill(node.id, save.skills, save.ashShards);
                  return (
                    <div
                      key={node.id}
                      title={`${node.name}: ${node.effectPerRank} (Max Rank ${node.maxRank})`}
                      className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-amber-400 font-medium">
                            {node.category}
                          </span>
                          <span className="font-mono-nums text-xs text-stone-300">
                            Rank {rank} / {node.maxRank}
                          </span>
                        </div>
                        <h4 className="font-display text-base font-bold text-stone-100 mt-1">
                          {node.name}
                        </h4>
                        <p className="mt-1 text-xs text-stone-400">{node.summary}</p>
                        <p className="mt-2 text-[11px] text-emerald-400">{node.effectPerRank}</p>
                      </div>

                      <button
                        type="button"
                        disabled={!check.ok}
                        onClick={() => onUnlockSkill(node.id)}
                        className={`w-full rounded border py-2 text-xs font-semibold transition-colors ${
                          check.cost === null
                            ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                            : check.ok
                            ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                            : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                        }`}
                      >
                        {check.cost === null ? 'Mastered' : `Upgrade (${check.cost} Shards)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'abilities' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-bold text-stone-100">
                    Unlocked Abilities &amp; Keybinds
                  </h3>
                  <p className="text-xs text-stone-400">
                    All keybinds reflect your live Key Bindings settings.
                  </p>
                </div>
                {!save.hasSpiritGrapple && (
                  <span className="text-xs text-stone-400">
                    Defeat or resolve The Rootbound Saint to unlock Spirit Grapple.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {visibleAbilities.map((ab) => {
                  const keyLabel = ab.actionKey
                    ? formatKeyLabel(save.settings.keyBindings[ab.actionKey])
                    : ab.staticBindLabel ?? 'Auto';
                  return (
                    <div
                      key={ab.id}
                      data-testid={`ability-card-${ab.id}`}
                      className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-display text-sm font-bold text-stone-100">
                            {ab.name}
                          </h4>
                          <span className="rounded border border-amber-600/60 bg-amber-950/50 px-2 py-0.5 font-mono-nums text-[11px] font-semibold text-amber-200">
                            [{keyLabel}]
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] font-mono-nums text-teal-300">
                          {ab.costLabel}
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-stone-300">{ab.summary}</p>
                      </div>
                      <div className="border-t border-stone-800/80 pt-2 text-[11px] text-stone-400">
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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-stone-100">
                    Guardian&apos;s Bestiary
                  </h3>
                  <p className="text-xs text-stone-400">
                    Entries unlock automatically upon sighting foes and reveal tactics once defeated or resolved.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  {(['all', 'Opening Chapter', 'Whispering Forest'] as const).map((region) => (
                    <button
                      key={region}
                      type="button"
                      onClick={() => setBestiaryFilter(region)}
                      className={`rounded border px-3 py-1.5 cursor-pointer ${
                        bestiaryFilter === region
                          ? 'border-amber-500 bg-amber-700 text-stone-50 font-semibold'
                          : 'border-stone-700 bg-[#0d0f15] text-stone-300 hover:border-stone-500'
                      }`}
                    >
                      {region === 'all' ? 'All Regions' : region}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {BESTIARY_CATALOG.filter(
                  (entry) => bestiaryFilter === 'all' || entry.region === bestiaryFilter
                ).map((entry) => {
                  const defeated = save.bestiaryDefeated.includes(entry.id);
                  const seen = defeated || save.bestiarySeen.includes(entry.id);
                  const count = save.bestiaryKills[entry.id] ?? 0;

                  if (!seen) {
                    return (
                      <div
                        key={entry.id}
                        data-testid={`bestiary-card-${entry.id}`}
                        className="rounded border border-stone-900 bg-[#0a0b10] p-4 flex flex-col justify-between gap-2 opacity-75"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold text-stone-500">
                            ???
                          </span>
                          <span className="text-[11px] text-stone-600">{entry.region}</span>
                        </div>
                        <p className="text-xs text-stone-600">
                          Encounter this foe in {entry.region} to reveal its name.
                        </p>
                      </div>
                    );
                  }

                  if (!defeated) {
                    return (
                      <div
                        key={entry.id}
                        data-testid={`bestiary-card-${entry.id}`}
                        className="rounded border border-stone-800 bg-[#0d0f15] p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <h4 className="font-display text-sm font-bold text-stone-200">
                            {entry.name}
                          </h4>
                          <span className="text-[11px] text-amber-400">
                            {entry.region} · {entry.tier}
                          </span>
                        </div>
                        <p className="text-xs text-stone-400 italic">
                          Sighted — defeat or resolve this foe once to uncover weaknesses, counterplay, and lore.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={entry.id}
                      data-testid={`bestiary-card-${entry.id}`}
                      className="rounded border border-stone-700/80 bg-[#0d0f15] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-bold text-amber-200">
                          {entry.name}
                        </h4>
                        <span className="font-mono-nums text-[11px] text-stone-400">
                          {entry.tier} · {entry.hpEstimate} · Resolved {count}×
                        </span>
                      </div>
                      <div className="text-[11px] text-teal-300">
                        <span className="font-semibold text-stone-300">Weaknesses: </span>
                        {entry.weaknesses}
                      </div>
                      <p className="text-xs text-stone-300">
                        <span className="font-semibold text-stone-200">Counterplay: </span>
                        {entry.counterplay}
                      </p>
                      <p className="border-t border-stone-800/80 pt-2 text-[11px] leading-relaxed text-stone-400">
                        {entry.lore}
                      </p>
                    </div>
                  );
                })}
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
                <div className="flex flex-wrap items-center gap-4 text-xs text-stone-400">
                  <span className="text-sky-300">Blue: Guardian / Remnant</span>
                  <span className="text-amber-300">Gold: Save Shrine</span>
                  <span className="text-red-400">Red: Boss</span>
                </div>
              </div>

              <div className="rounded border border-stone-800 bg-[#08090d] p-4">
                <svg
                  viewBox={`0 0 ${WORLD_WIDTH_TILES} ${WORLD_HEIGHT_TILES}`}
                  className="w-full h-44"
                >
                  {ROOM_ZONES.map((r) => {
                    const known = save.discoveredRooms.includes(r.id);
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
                  {/* Terrain baseline */}
                  <rect x="0" y="22" width={WORLD_WIDTH_TILES} height="2" fill="#3f3f46" opacity="0.85" />
                  <rect x="35" y="12" width="15" height="2" fill="#57534e" />
                  <rect x={VILLAGE_OFFSET_X + 41} y="9" width="11" height="2" fill="#57534e" />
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

                  {/* Shrine markers */}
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
                  {/* Dropped Remnant */}
                  {save.droppedShards && (
                    <circle
                      cx={Math.round(save.droppedShards.x / 32)}
                      cy={Math.round(save.droppedShards.y / 32)}
                      r="4"
                      fill="#7dd3fc"
                    />
                  )}
                  {/* Boss Markers */}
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
                  {/* Player marker */}
                  {hud && <circle cx={hud.playerX} cy={hud.playerY} r="4.8" fill="#38bdf8" />}
                </svg>

                {/* Zone Discovery Chips */}
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 text-[11px]">
                  {ROOM_ZONES.map((r) => {
                    const known = save.discoveredRooms.includes(r.id);
                    const isHere = hud?.roomId === r.id;
                    return (
                      <div
                        key={r.id}
                        title={known ? `${r.name} (Tiles ${r.x1}..${r.x2})` : 'Unexplored sub-zone'}
                        className={`truncate rounded border px-2 py-1 ${
                          isHere
                            ? 'border-sky-500/80 bg-sky-950/40 text-sky-200 font-semibold'
                            : known
                            ? 'border-stone-800 bg-[#12141c] text-stone-300'
                            : 'border-stone-900 bg-[#0b0c12] text-stone-600'
                        }`}
                      >
                        {known ? r.name.replace('The Awakening: ', '') : 'Unexplored Region'}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'quests' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Main Objective &amp; Chapter Progress
                </h3>
                <div className="rounded border border-amber-700/60 bg-amber-950/20 p-4 space-y-1.5">
                  <div className="flex justify-between text-sm font-semibold text-amber-200">
                    <span>Current Main Objective</span>
                    <span className="text-xs text-amber-400">Active</span>
                  </div>
                  <p className="text-xs text-stone-200">{getMainObjective(save)}</p>
                </div>

                {/* Resolve Guide Card (Unlocked on Ashbound Captain resolution / mercy practice) */}
                <div
                  data-testid="resolve-guide-card"
                  className="rounded border border-sky-800/60 bg-sky-950/20 p-4 space-y-2"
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
                    <div className="space-y-1.5 text-[11px] leading-relaxed text-stone-300">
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

                <h3 className="pt-1 text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Optional Exploration &amp; Forest Aid
                </h3>
                <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-stone-300">Missing Villagers Rescued (Outskirts)</span>
                    <span className="font-mono-nums text-amber-300">
                      {save.rescuedVillagers.length} / 2
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-300">Beacon Braziers Kindled</span>
                    <span className="font-mono-nums text-amber-300">
                      {save.litBraziers.length} / 3
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-300">Village Well Secret Wall</span>
                    <span className="font-mono-nums text-stone-300">
                      {save.tunnelWallBroken ? 'Opened' : 'Unfound'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-300">Ruined Chapel Spirit Trial</span>
                    <span className="font-mono-nums text-stone-300">
                      {save.chapelTrialCleared ? 'Cleared (+Resolve)' : 'Available'}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-stone-800 pt-2">
                    <span className="text-stone-300">Wren&apos;s Blighted Glowcaps</span>
                    <span className="font-mono-nums text-teal-300">
                      {save.wrenQuestStage === 'complete'
                        ? 'Complete'
                        : `${save.collectedGlowcaps.length} / 3`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-300">Veyra&apos;s Silent Forest Totems</span>
                    <span className="font-mono-nums text-emerald-300">
                      {save.veyraQuestStage === 'complete'
                        ? 'Complete'
                        : `${save.cleansedTotems.length} / 3`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-300">Heart-Root Fate</span>
                    <span className="font-mono-nums text-amber-300 capitalize">
                      {save.heartRootChoice === 'none' ? 'Unresolved' : save.heartRootChoice}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Recovered Lore Scrolls ({unlockedLore.length}/{totalLoreCount})
                </h3>
                {unlockedLore.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No lore scrolls recovered yet. Explore rooftops, tunnels, crypts, and forest glades to uncover the history of the Ashen Decay.
                  </p>
                ) : (
                  unlockedLore.map((scroll) => (
                    <div
                      key={scroll.id}
                      className="rounded border border-stone-800 bg-[#0d0f15] p-4"
                    >
                      <h4 className="text-sm font-semibold text-amber-200">{scroll.name}</h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-stone-300">
                        {scroll.loreText}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Difficulty & Audio & Accessibility */}
                <div className="space-y-4 rounded border border-stone-800 bg-[#0d0f15] p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Difficulty &amp; Feel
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
                      className="w-full rounded border border-stone-700 bg-[#12141c] px-3 py-2 text-xs text-stone-100"
                    >
                      {Object.entries(DIFFICULTY_MODIFIERS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-stone-400">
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

                  <div className="space-y-2 text-xs text-stone-200">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Screen Shake</span>
                      <input
                        type="checkbox"
                        checked={save.settings.screenShake}
                        onChange={(e) => onUpdateSettings({ screenShake: e.target.checked })}
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Hitstop Freeze Frames</span>
                      <input
                        type="checkbox"
                        checked={save.settings.hitstopEnabled}
                        onChange={(e) => onUpdateSettings({ hitstopEnabled: e.target.checked })}
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Floating Damage Numbers</span>
                      <input
                        type="checkbox"
                        checked={save.settings.damageNumbers}
                        onChange={(e) => onUpdateSettings({ damageNumbers: e.target.checked })}
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Soft Lock-On for Spirit Bolts</span>
                      <input
                        type="checkbox"
                        checked={save.settings.autoLockOn}
                        onChange={(e) => onUpdateSettings({ autoLockOn: e.target.checked })}
                        className="accent-amber-500"
                      />
                    </label>
                    <label
                      className={`flex items-center justify-between border-t border-stone-800 pt-2 ${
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
                        <button
                          type="button"
                          onClick={onSkipTutorialNow}
                          className="w-full rounded border border-amber-600/70 bg-amber-950/40 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 cursor-pointer"
                        >
                          Skip Active Tutorial &rarr; Enter Ashen Village
                        </button>
                      )}
                    <label className="flex items-center justify-between border-t border-stone-800 pt-2 cursor-pointer text-amber-300">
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
                <div className="rounded border border-stone-800 bg-[#0d0f15] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                      Key Bindings
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ keyBindings: { ...DEFAULT_KEY_BINDINGS } })
                      }
                      className="text-[11px] text-amber-400 hover:underline cursor-pointer"
                    >
                      Reset Defaults
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {ACTION_LABELS.map((item) => {
                      const code = save.settings.keyBindings[item.key];
                      const listening = rebindingKey === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleBindKey(item.key)}
                          className="flex items-center justify-between rounded border border-stone-800 bg-[#12141c] px-2.5 py-1.5 text-xs hover:border-amber-600 cursor-pointer"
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

              {/* Debug Tools (only visible when explicitly toggled in Settings) */}
              {save.settings.debugMode && mode !== 'title_settings' && (
                <div className="rounded border border-sky-700/60 bg-sky-950/20 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                    <Bug className="h-4 w-4" aria-hidden="true" />
                    <span>Developer Debug Tools</span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onToggleDebugInvincible}
                      className={`rounded border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                        debugInvincible
                          ? 'border-sky-400 bg-sky-800 text-white'
                          : 'border-stone-700 bg-[#0d0f15] text-stone-300'
                      }`}
                    >
                      {debugInvincible ? 'Invincibility: ON' : 'Invincibility: OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={onDebugGrantSouls}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-amber-300 hover:border-amber-500 cursor-pointer"
                    >
                      +500 Shards &amp; Full Heal
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('awakening')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Awakening
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('training')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Training Grounds
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('courtyard')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Village Courtyard
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('shrine')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Village Square
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('outskirts')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Outskirts
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('captain')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-orange-300 hover:border-orange-500 cursor-pointer"
                    >
                      TP: Ashbound Captain
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('crypt')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Warden&apos;s Crypt
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('warden')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-sky-500 cursor-pointer"
                    >
                      TP: Crypt Warden
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('boss')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-red-300 hover:border-red-500 cursor-pointer"
                    >
                      TP: Vaelkor Sanctum
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('threshold')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-teal-200 hover:border-teal-500 cursor-pointer"
                    >
                      TP: Sanctum Threshold
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('forest_trail')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      TP: Forest Trail
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('moonpool')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      TP: Moonpool Hollow
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('mire')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      TP: Blighted Mire
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('thicket')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      TP: Sunless Thicket
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('saint')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-200 hover:border-emerald-400 cursor-pointer"
                    >
                      TP: Rootbound Saint
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('anchor_grotto')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-400 cursor-pointer"
                    >
                      TP: Anchor Grotto
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugTeleport('canopy')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-teal-300 hover:border-teal-400 cursor-pointer"
                    >
                      TP: Canopy Ascent
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('hollow')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer"
                    >
                      Spawn Hollow
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('ambusher')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer"
                    >
                      Spawn Stalker
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('shieldbearer')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-stone-200 hover:border-amber-500 cursor-pointer"
                    >
                      Spawn Sentinel
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('thorn_sentinel')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      Spawn Thorn Sentinel
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('sporecaster')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      Spawn Sporecaster
                    </button>
                    <button
                      type="button"
                      onClick={() => onDebugSpawnEnemy('vine_wraith')}
                      className="rounded border border-stone-700 bg-[#0d0f15] px-3 py-1.5 text-xs text-emerald-300 hover:border-emerald-500 cursor-pointer"
                    >
                      Spawn Vine Wraith
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
