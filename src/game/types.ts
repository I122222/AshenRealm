export type ScreenMode =
  | 'title'
  | 'character'
  | 'playing'
  | 'paused'
  | 'shrine'
  | 'vendor'
  | 'menu'
  | 'dialogue'
  | 'victory'
  | 'gameover';

export type BodyDatasetState = 'title' | 'playing' | 'paused' | 'gameover';

export type CharacterOrigin = 'vanguard' | 'shadowblade' | 'ashcaster';
export type HelmStyle = 'hood' | 'horned' | 'crown';
export type DifficultyMode = 'story' | 'standard' | 'torment';

export interface CharacterConfig {
  name: string;
  origin: CharacterOrigin;
  cloakColor: string;
  armorTint: string;
  helmStyle: HelmStyle;
}

export type SkillNodeId =
  | 'keen_edge'
  | 'fleet_step'
  | 'ember_flask'
  | 'iron_parry'
  | 'cinder_brand'
  | 'celestial_wrath'
  | 'mire_ward'
  | 'spirit_tether'
  | 'thistle_riposte'
  | 'verdant_focus';

export type SkillRanks = Record<SkillNodeId, number>;

export interface SkillNodeDef {
  id: SkillNodeId;
  name: string;
  category: 'Combat' | 'Mobility' | 'Survival' | 'Parry' | 'Elemental' | 'Ultimate';
  maxRank: number;
  baseCost: number;
  costStep: number;
  summary: string;
  effectPerRank: string;
}

export type ActionKey =
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'dash'
  | 'lightAttack'
  | 'heavyAttack'
  | 'parry'
  | 'ranged'
  | 'ultimate'
  | 'heal'
  | 'interact'
  | 'grapple'
  | 'antidote';

export type KeyBindings = Record<ActionKey, string>;

export interface GameSettings {
  difficulty: DifficultyMode;
  masterVolume: number;
  muted: boolean;
  screenShake: boolean;
  hitstopEnabled: boolean;
  damageNumbers: boolean;
  autoLockOn: boolean;
  debugMode: boolean;
  minimalHudFade: boolean;
  uiScale: number;
  keyBindings: KeyBindings;
}

export type ItemCategory = 'weapon' | 'armor' | 'relic' | 'lore';

export interface InventoryItem {
  id: string;
  name: string;
  category: ItemCategory;
  description: string;
  loreText?: string;
  attackBonus?: number;
  defenseBonus?: number;
  maxHpBonus?: number;
  staminaRegenBonus?: number;
  critBonus?: number;
  poisonResist?: number;
  ultimateBonus?: number;
  burnChance?: number;
}

export interface QuestEntry {
  id: string;
  title: string;
  giver: string;
  description: string;
  completed: boolean;
  progressText: string;
}

export type StatusEffectType = 'burn' | 'frost' | 'poison' | 'curse';

export interface StatusEffectState {
  type: StatusEffectType;
  remaining: number;
  tickTimer: number;
  potency: number;
}

export type EnemyType =
  | 'hollow'
  | 'archer'
  | 'shieldbearer'
  | 'ambusher'
  | 'elite'
  | 'captain'
  | 'warden'
  | 'boss'
  | 'dummy'
  | 'construct'
  | 'target'
  | 'forest_stalker'
  | 'thorn_sentinel'
  | 'sporecaster'
  | 'vine_wraith'
  | 'root_horror'
  | 'root_saint';

export type MainChapterStage =
  | 'meet_elder'
  | 'find_crypt_key'
  | 'enter_crypt'
  | 'defeat_warden'
  | 'return_elder'
  | 'village_choice'
  | 'enter_sanctum'
  | 'return_village_forest'
  | 'enter_forest'
  | 'confront_saint'
  | 'anchor_grotto'
  | 'complete';

export type BossOutcome = 'spared' | 'defeated' | 'absorbed';
export type VillageReturnChoice = 'none' | 'evacuate' | 'relic';
export type HeartRootChoice = 'none' | 'purified' | 'severed' | 'claimed';
export type AbsorbedAbilityId = 'captain_cleave' | 'warden_bulwark' | 'vaelkor_nova' | 'saint_roots';

export interface BestiaryEntryDef {
  id: EnemyType;
  name: string;
  region: 'Opening Chapter' | 'Whispering Forest';
  tier: 'Common' | 'Skirmisher' | 'Elite' | 'Boss';
  hpEstimate: string;
  weaknesses: string;
  counterplay: string;
  lore: string;
}

export interface AbilityRefDef {
  id: string;
  name: string;
  actionKey?: ActionKey;
  staticBindLabel?: string;
  costLabel: string;
  summary: string;
  scalingNote: string;
  unlockRequirement?: 'always' | 'grapple' | 'antidote';
}

export interface DroppedShardsState {
  amount: number;
  x: number;
  y: number;
  roomId: string;
}

export interface UpgradeLevels {
  weaponTemper: number; // 0..3 (tier 3 unlocked after Village Seal)
  armorTemper: number; // 0..3
  flaskPotency: number; // 0..3
  flaskCapacity: number; // 0..2
}

export type TutorialStepId =
  | 'intro'
  | 'move_run'
  | 'jump_gap'
  | 'double_jump'
  | 'wall_jump'
  | 'dash_passage'
  | 'light_combo'
  | 'heavy_stone'
  | 'dodge_sweep'
  | 'parry_construct'
  | 'spirit_bolt'
  | 'heal_flask'
  | 'ultimate_blast'
  | 'lore_scroll'
  | 'save_shrine'
  | 'pull_lever'
  | 'talk_elder'
  | 'open_menus'
  | 'final_skirmish'
  | 'complete';

export interface TutorialMenusVisited {
  inventory: boolean;
  skills: boolean;
  map: boolean;
  quests: boolean;
  pause: boolean;
}

export interface ProfileMeta {
  tutorialCompletedOnce: boolean;
  skipTutorialPreferred: boolean;
}

export type EnemyAIState =
  | 'idle'
  | 'patrol'
  | 'ambush_wait'
  | 'chase'
  | 'retreat'
  | 'windup'
  | 'attack'
  | 'recover'
  | 'stunned'
  | 'kneeling'
  | 'spared'
  | 'dead';

export interface PlayerAttributes {
  vitality: number;
  strength: number;
  endurance: number;
}

export interface ComputedStats {
  maxHp: number;
  maxStamina: number;
  staminaRegen: number;
  baseDamage: number;
  critChance: number;
  critMultiplier: number;
  defense: number;
  dashCooldown: number;
  parryWindow: number;
  maxFlasks: number;
  flaskHealAmount: number;
  burnDuration: number;
  ultimateMultiplier: number;
  poisonResist: number;
  grappleReach: number;
  grappleCooldown: number;
  riposteBonus: number;
  rangedBonusMult: number;
}

export interface SaveDataV1 {
  version: 1;
  character: CharacterConfig;
  attributes: PlayerAttributes;
  skills: SkillRanks;
  ashShards: number;
  souls?: number; // legacy read compatibility
  droppedShards: DroppedShardsState | null;
  level: number;
  resolve: number; // 0..100 Undertale-inspired mercy/resolve alignment
  mainStage: MainChapterStage;
  hasCryptKey: boolean;
  hasVillageSeal: boolean;
  sanctumGateOpen: boolean;
  villageChoice: VillageReturnChoice;
  cryptRunesLit: string[];
  cryptPuzzleSolved: boolean;
  tunnelWallBroken: boolean;
  rescuedVillagers: string[];
  litBraziers: string[];
  chapelTrialCleared: boolean;
  upgrades: UpgradeLevels;
  tonicCharges: number;
  antidoteCharges: number;
  absorbedAbilities: AbsorbedAbilityId[];
  bossOutcomes: {
    captain?: BossOutcome;
    warden?: BossOutcome;
    vaelkor?: BossOutcome;
    saint?: BossOutcome;
  };
  sparedEnemyCount: number;
  discoveredShrines: string[];
  unlockedItemIds: string[];
  equippedWeaponId: string;
  equippedArmorId: string;
  equippedRelicId: string | null;
  discoveredRooms: string[];
  defeatedBosses: string[];
  shortcutOpen: boolean;
  awakeningGateOpen: boolean;
  villageNorthGateOpen: boolean;
  forestShortcutOpen: boolean;
  hasSpiritGrapple: boolean;
  heartRootChoice: HeartRootChoice;
  sanctumPreludeSeen: boolean;
  heartRootDrillSeen: boolean;
  guardBreakHintSeen: boolean;
  poisonHintSeen?: boolean;
  grappleHintSeen?: boolean;
  resolveGuideUnlocked: boolean;
  anchorGrottoCleared: boolean;
  secretBarkBroken: boolean;
  elderOrenForestSceneSeen: boolean;
  elderOrenCaptainReactionSeen: boolean;
  miraAntidoteUnlocked: boolean;
  miraForestWarned: boolean;
  wrenQuestStage: 'none' | 'active' | 'complete';
  collectedGlowcaps: string[];
  veyraQuestStage: 'none' | 'active' | 'complete';
  cleansedTotems: string[];
  bestiarySeen: string[];
  bestiaryDefeated: string[];
  bestiaryKills: Record<string, number>;
  spokenToOren: boolean;
  spokenToOrenTutorial: boolean;
  tutorialCompletedOnce: boolean;
  tutorialCompleted: boolean;
  tutorialStep: TutorialStepId;
  tutorialMenusVisited: TutorialMenusVisited;
  skipTutorialPreferred: boolean;
  settings: GameSettings;
  lastShrineId: string;
}

export interface MinimapEntity {
  x: number;
  y: number;
  kind: 'player' | 'enemy' | 'boss' | 'shrine' | 'npc' | 'loot' | 'remnant';
}

export interface BossHudInfo {
  id: string;
  name: string;
  subtitle: string;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  stunned: boolean;
  sparable: boolean;
}

export type QteKind = 'timing' | 'dodge' | 'mash' | 'hold' | 'choice';

export interface QteHudInfo {
  id: string;
  kind: QteKind;
  title: string;
  prompt: string;
  progress: number; // 0..1 (cursor position for timing, hold/mash fill, countdown for dodge)
  sweetSpotStart?: number; // 0..1
  sweetSpotEnd?: number; // 0..1
  timeLeftRatio: number; // 0..1
  requiredDirection?: 'left' | 'right' | 'dash';
  choices?: { id: string; label: string }[];
}

export interface SpiritRealmHudInfo {
  active: boolean;
  context: 'vaelkor_p3' | 'chapel_trial' | 'sanctum_prelude' | 'heart_root_drill';
  title: string;
  subtitle?: string;
  soulHp: number;
  soulMaxHp: number;
  timeRemaining: number;
  duration: number;
}

export interface MercyChoiceHudInfo {
  enemyId: string;
  name: string;
  title: string;
  spareLabel?: string;
  defeatLabel?: string;
  absorbLabel?: string;
  spareSummary: string;
  defeatSummary: string;
  absorbSummary: string;
  isPractice?: boolean;
}

export interface OutcomeSceneBanner {
  title: string;
  line: string;
  tone: 'mercy' | 'defeat' | 'absorb' | 'grapple';
}

export interface DialoguePayload {
  speaker: string;
  title: string;
  lines: string[];
  choices?: { label: string; actionId: string }[];
}

export interface RunSummaryStats {
  outcome: 'victory' | 'gameover';
  endingId?: 'merciful_dawn' | 'guardian_balance' | 'ashen_usurper';
  endingTitle?: string;
  endingSummary?: string;
  clearTimeSec: number;
  ashShards: number;
  droppedShardsAmount?: number;
  droppedShardsZone?: string;
  resolve: number;
  enemiesSlain: number;
  sparedCount: number;
  parriesLanded: number;
  damageTaken: number;
  bossName?: string;
  bossHpRemainingPct?: number;
  zoneReached: string;
}

export interface HudMeterSnapshot {
  hp: number;
  maxHp: number;
  ghostHp: number;
  stamina: number;
  maxStamina: number;
  ultimate: number;
  poisonBuildup: number;
  isPoisoned: boolean;
  bossHp: number | null;
  bossMaxHp: number | null;
  spiritSoulHp: number | null;
  spiritSoulMaxHp: number | null;
  spiritTimeRemaining: number | null;
  qteProgress: number | null;
  qteTimeLeftRatio: number | null;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  ghostHp: number;
  stamina: number;
  maxStamina: number;
  ultimate: number;
  flasks: number;
  maxFlasks: number;
  tonicCharges: number;
  antidoteCharges: number;
  poisonBuildup: number; // 0..100
  isPoisoned: boolean;
  ashShards: number;
  droppedShards: DroppedShardsState | null;
  level: number;
  resolve: number;
  resolveExpandedTimer: number; // > 0 expands Resolve badge for 3s on change
  lastResolveDelta: number;
  resolveGuideUnlocked: boolean;
  hasSpiritGrapple: boolean;
  grappleCooldown: number;
  grappleMaxCooldown: number;
  grappleTargetLabel: string | null;
  keyBindings: KeyBindings;
  mainObjective: string;
  zoneName: string;
  roomId: string;
  playerX: number;
  playerY: number;
  invincible: boolean;
  isGuarding: boolean;
  isSprinting: boolean;
  activeStatuses: StatusEffectType[];
  interactPrompt: string | null;
  sparePrompt: string | null;
  tutorialHint: string | null;
  tutorialStep: TutorialStepId;
  tutorialCompleted: boolean;
  tutorialCompletedOnce: boolean;
  tutorialMenusVisited: TutorialMenusVisited;
  cinematicCaption: string | null;
  outcomeScene: OutcomeSceneBanner | null;
  boss: BossHudInfo | null;
  bossBanner: { name: string; subtitle: string; kind?: 'boss' | 'zone' | 'unlock' } | null;
  toastMessage: string | null;
  toastIsHint: boolean;
  minimalHudFade: boolean;
  uiScale: number;
  isCombatLockedOut: boolean;
  objectiveHighlightTimer: number;
  staminaActiveTimer: number;
  activeQte: QteHudInfo | null;
  spiritRealm: SpiritRealmHudInfo | null;
  mercyChoice: MercyChoiceHudInfo | null;
  discoveredRooms: string[];
  minimapEntities: MinimapEntity[];
  parriesLanded: number;
  enemiesSlain: number;
  damageTaken: number;
  clearTimeSec: number;
  equippedWeaponName: string;
  shortcutOpen: boolean;
  hasCryptKey: boolean;
  hasVillageSeal: boolean;
  cryptPuzzleSolved: boolean;
  sanctumGateOpen: boolean;
  villageNorthGateOpen: boolean;
  forestShortcutOpen: boolean;
  wardenDefeated: boolean;
  bossDefeated: boolean;
  saintDefeated: boolean;
  heartRootChoice: HeartRootChoice;
}

export interface TileMapData {
  width: number;
  height: number;
  tileSize: number;
  tiles: number[]; // 0=empty, 1=stone solid, 2=one-way timber, 3=ash brick wall, 4=ember hazard, 5=forest mossy solid, 6=poison mire, 7=shallow water, 8=thorn hazard
}

export interface RoomZone {
  id: string;
  name: string;
  x1: number; // tile coords
  y1: number;
  x2: number;
  y2: number;
  ambientHue: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
