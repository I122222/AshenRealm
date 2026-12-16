import type {
  AbsorbedAbilityId,
  CharacterConfig,
  DifficultyMode,
  GameSettings,
  InventoryItem,
  KeyBindings,
  PlayerAttributes,
  SkillNodeDef,
  SkillRanks,
  TutorialMenusVisited,
  TutorialStepId,
  UpgradeLevels,
} from './types';

export const TILE_SIZE = 32;
export const SAVE_STORAGE_KEY = 'ashen_realm_save_v1';
export const META_STORAGE_KEY = 'ashen_realm_meta_v1';

export const DEFAULT_TUTORIAL_MENUS: TutorialMenusVisited = {
  inventory: false,
  skills: false,
  map: false,
  quests: false,
  pause: false,
};

export const TUTORIAL_STEP_ORDER: TutorialStepId[] = [
  'intro',
  'move_run',
  'jump_gap',
  'double_jump',
  'wall_jump',
  'dash_passage',
  'light_combo',
  'heavy_stone',
  'dodge_sweep',
  'parry_construct',
  'spirit_bolt',
  'heal_flask',
  'ultimate_blast',
  'lore_scroll',
  'save_shrine',
  'pull_lever',
  'talk_elder',
  'open_menus',
  'final_skirmish',
  'complete',
];

export const PHYSICS = {
  gravity: 1680,
  maxFallSpeed: 880,
  moveAccel: 2600,
  moveDecel: 2900,
  airAccel: 1850,
  airDecel: 900,
  maxRunSpeed: 285,
  sprintSpeedFactor: 1.32,
  crouchSpeedFactor: 0.45,
  jumpVelocity: -575,
  doubleJumpVelocity: -515,
  jumpCutFactor: 0.45,
  wallSlideMaxSpeed: 125,
  wallJumpVx: 320,
  wallJumpVy: -545,
  wallJumpLockTime: 0.14,
  coyoteTime: 0.11,
  jumpBufferTime: 0.12,
  dashSpeed: 640,
  dashDuration: 0.17,
  dashIframeDuration: 0.22,
  baseDashCooldown: 0.58,
  ledgeGrabTolerance: 14,
} as const;

export const COMBAT = {
  lightComboWindow: 0.55,
  lightDamageMult: [1.0, 1.12, 1.38] as const,
  lightStaminaCost: 11,
  heavyChargeThreshold: 0.38,
  heavyDamageMult: 2.25,
  heavyStaminaCost: 26,
  rangedDamageMult: 0.95,
  rangedStaminaCost: 16,
  baseParryWindow: 0.22,
  parryDuration: 0.32,
  parryCooldown: 0.45,
  parryStaminaCost: 10,
  guardDamageReduction: 0.72,
  guardStaminaHitCost: 16,
  sprintStaminaPerSec: 14,
  ultimateDamageMult: 4.2,
  staminaRegenDelay: 0.55,
  baseStaminaRegen: 38,
} as const;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  crouch: 'KeyS',
  dash: 'ShiftLeft',
  lightAttack: 'KeyJ',
  heavyAttack: 'KeyK',
  parry: 'KeyL',
  ranged: 'KeyU',
  ultimate: 'KeyQ',
  heal: 'KeyR',
  interact: 'KeyE',
};

export const DEFAULT_CHARACTER: CharacterConfig = {
  name: 'Caelen',
  origin: 'vanguard',
  cloakColor: '#b45309',
  armorTint: '#64748b',
  helmStyle: 'hood',
};

export const DEFAULT_ATTRIBUTES: PlayerAttributes = {
  vitality: 1,
  strength: 1,
  endurance: 1,
};

export const DEFAULT_SKILLS: SkillRanks = {
  keen_edge: 0,
  fleet_step: 0,
  ember_flask: 0,
  iron_parry: 0,
  cinder_brand: 0,
  celestial_wrath: 0,
};

export const DEFAULT_UPGRADES: UpgradeLevels = {
  weaponTemper: 0,
  armorTemper: 0,
  flaskPotency: 0,
  flaskCapacity: 0,
};

export const DEFAULT_SETTINGS: GameSettings = {
  difficulty: 'standard',
  masterVolume: 0.65,
  muted: false,
  screenShake: true,
  hitstopEnabled: true,
  damageNumbers: true,
  autoLockOn: true,
  debugMode: false,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
};

export const DIFFICULTY_MODIFIERS: Record<
  DifficultyMode,
  { label: string; enemyHp: number; enemyDamage: number; soulsGain: number; description: string }
> = {
  story: {
    label: 'Pilgrim (Story)',
    enemyHp: 0.72,
    enemyDamage: 0.65,
    soulsGain: 1.2,
    description: 'Forgiving combat damage for exploring lore and mastering movement.',
  },
  standard: {
    label: 'Ashen Standard',
    enemyHp: 1.0,
    enemyDamage: 1.0,
    soulsGain: 1.0,
    description: 'Intended balance of risk, parries, and stamina management.',
  },
  torment: {
    label: 'Eclipse (Hard)',
    enemyHp: 1.35,
    enemyDamage: 1.4,
    soulsGain: 1.35,
    description: 'Relentless foes and punishing boss windows for seasoned guardians.',
  },
};

export const SKILL_TREE_NODES: SkillNodeDef[] = [
  {
    id: 'keen_edge',
    name: 'Keen Edge',
    category: 'Combat',
    maxRank: 3,
    baseCost: 80,
    costStep: 70,
    summary: 'Sharpen blade strikes and raise critical strike chance.',
    effectPerRank: '+14% Attack Damage & +5% Crit Chance per rank',
  },
  {
    id: 'fleet_step',
    name: 'Ashwind Step',
    category: 'Mobility',
    maxRank: 3,
    baseCost: 75,
    costStep: 65,
    summary: 'Shorten dash recovery and boost stamina regeneration.',
    effectPerRank: '-12% Dash Cooldown & +10 Stamina/s per rank',
  },
  {
    id: 'ember_flask',
    name: 'Ember Flask',
    category: 'Survival',
    maxRank: 3,
    baseCost: 90,
    costStep: 80,
    summary: 'Condense sacred ash to carry more healing flasks.',
    effectPerRank: '+1 Max Flask & +15 Heal Power per rank',
  },
  {
    id: 'iron_parry',
    name: 'Sunsteel Parry',
    category: 'Parry',
    maxRank: 3,
    baseCost: 85,
    costStep: 75,
    summary: 'Widen perfect parry frames and empower counter-strikes.',
    effectPerRank: '+55ms Parry Window & +25% Stun Damage per rank',
  },
  {
    id: 'cinder_brand',
    name: 'Cinder Brand',
    category: 'Elemental',
    maxRank: 3,
    baseCost: 100,
    costStep: 90,
    summary: 'Imbue heavy & spirit attacks with searing ember burn.',
    effectPerRank: 'Applies Burn DoT (+1.5s duration per rank)',
  },
  {
    id: 'celestial_wrath',
    name: 'Celestial Wrath',
    category: 'Ultimate',
    maxRank: 3,
    baseCost: 110,
    costStep: 95,
    summary: 'Amplify Celestial Judgement burst radius and power.',
    effectPerRank: '+22% Ultimate Damage per rank',
  },
];

export const VENDOR_COSTS = {
  weaponTemper: [90, 160, 260] as const,
  armorTemper: [85, 150, 240] as const,
  flaskPotency: [80, 145, 220] as const,
  flaskCapacity: [130, 240] as const,
  tonicBrew: 55,
  sunforgedClaymore: 280,
  ironBastionPlate: 240,
} as const;

export const ABSORBED_ABILITY_INFO: Record<
  AbsorbedAbilityId,
  { name: string; description: string }
> = {
  captain_cleave: {
    name: 'Ashbound Cleave',
    description: 'Absorbed from the Ashbound Captain. +18% Attack Power and sharper heavy strikes.',
  },
  warden_bulwark: {
    name: "Warden's Iron Bulwark",
    description: 'Absorbed from the Crypt Warden. +5 Defense and +30 Max Vitality.',
  },
  vaelkor_nova: {
    name: "Vaelkor's Ashen Nova",
    description: 'Absorbed from Vaelkor. Empowers Celestial Wrath damage by +35%.',
  },
};

export const ITEM_CATALOG: Record<string, InventoryItem> = {
  ashen_blade: {
    id: 'ashen_blade',
    name: 'Ashen Broadsword',
    category: 'weapon',
    description: 'Weathered steel carried by fallen temple guardians.',
    attackBonus: 0,
  },
  cinder_edge: {
    id: 'cinder_edge',
    name: 'Cinder Edge',
    category: 'weapon',
    description: 'Forged in ember-ash; bites deep and sparks on heavy strikes.',
    attackBonus: 10,
    burnChance: 0.45,
  },
  sunforged_claymore: {
    id: 'sunforged_claymore',
    name: 'Sunforged Claymore',
    category: 'weapon',
    description: 'Masterwork edge tempered by Blacksmith Torin using the Village Seal anvil.',
    attackBonus: 14,
    burnChance: 0.35,
  },
  celestial_shard_blade: {
    id: 'celestial_shard_blade',
    name: 'Dawnbreaker Fragment',
    category: 'weapon',
    description: 'A recovered sliver of the Celestial Blade humming with warm light.',
    attackBonus: 18,
    burnChance: 0.75,
  },
  guardian_cloak: {
    id: 'guardian_cloak',
    name: 'Ashen Watcher Cloak',
    category: 'armor',
    description: 'Tattered mail beneath a storm-dyed mantle.',
    defenseBonus: 0,
    maxHpBonus: 0,
  },
  warden_plate: {
    id: 'warden_plate',
    name: 'Crypt Warden Mail',
    category: 'armor',
    description: 'Heavy riveted iron salvaged from the sunken crypt.',
    defenseBonus: 6,
    maxHpBonus: 25,
  },
  iron_bastion_plate: {
    id: 'iron_bastion_plate',
    name: 'Forgeguard Cuirass',
    category: 'armor',
    description: 'Reinforced Ashen steel crafted for the final push into the Sanctum.',
    defenseBonus: 9,
    maxHpBonus: 35,
  },
  sunlit_relic: {
    id: 'sunlit_relic',
    name: 'Sunlit Signet',
    category: 'relic',
    description: 'An ancient seal that steadies breath and spirit flow.',
    staminaRegenBonus: 12,
    maxHpBonus: 15,
  },
  moonstone_charm: {
    id: 'moonstone_charm',
    name: 'Wellspring Charm',
    category: 'relic',
    description: 'Hidden beneath Ashen Village. Grants crisp endurance and +20 Vitality.',
    staminaRegenBonus: 15,
    maxHpBonus: 20,
  },
  ember_talisman: {
    id: 'ember_talisman',
    name: 'Market Ember Crest',
    category: 'relic',
    description: 'Recovered from the Collapsed Market rooftops. +5 Attack & +10 Stamina/s.',
    attackBonus: 5,
    staminaRegenBonus: 10,
  },
  captains_signet: {
    id: 'captains_signet',
    name: "Captain's Oath Ring",
    category: 'relic',
    description: 'Entrusted by the spared Ashbound Captain. +4 Defense & +25 Max Vitality.',
    defenseBonus: 4,
    maxHpBonus: 25,
  },
  sanctum_relic: {
    id: 'sanctum_relic',
    name: 'Dawnspire Reliquary',
    category: 'relic',
    description: 'An heirloom sealed beneath the Ruined Chapel. +7 Attack, +15 Stamina/s & +25 HP.',
    attackBonus: 7,
    staminaRegenBonus: 15,
    maxHpBonus: 25,
  },
  lore_awakening: {
    id: 'lore_awakening',
    name: 'Scroll: Embers of the Shrine',
    category: 'lore',
    description: 'Ancient vellum preserved beside the Awakening Shrine.',
    loreText:
      'Long before the Ashen Decay reached the village, fallen guardians rose from these celestial stones to rekindle the blade.',
  },
  lore_decay: {
    id: 'lore_decay',
    name: 'Scroll: The Ashen Decay',
    category: 'lore',
    description: 'Faded parchment found near the Courtyard.',
    loreText:
      'When the Celestial Blade shattered atop the Cloudspire, gray ash fell like winter snow. Those who breathed it forgot their names, yet kept walking.',
  },
  lore_belltower: {
    id: 'lore_belltower',
    name: 'Scroll: Watchers of the Gate',
    category: 'lore',
    description: 'Tucked high inside the Ruined Belltower.',
    loreText:
      'Oren sealed the Sanctum doors with iron chains, praying the Herald would sleep. Instead, the ash crept upward through the stones.',
  },
  lore_tunnel: {
    id: 'lore_tunnel',
    name: 'Scroll: Smuggler Tunnel Ledger',
    category: 'lore',
    description: 'Damp ink ledger found in the Village Well passage.',
    loreText:
      'During the first ashfall, villagers dug beneath Elder’s Hall toward the Ruined Chapel so families could slip past the barricades.',
  },
  lore_market: {
    id: 'lore_market',
    name: 'Scroll: Last Market Bell',
    category: 'lore',
    description: 'Pinned beneath a shattered stall in the Collapsed Market.',
    loreText:
      'Captain Serik ordered the evacuation bells rung when embers rained onto the roofs. He stayed behind at the Graveyard gate until the curse claimed his shield.',
  },
  lore_herald: {
    id: 'lore_herald',
    name: 'Scroll: Oath of Vaelkor',
    category: 'lore',
    description: 'Carved vellum recovered after confronting the Crypt Warden.',
    loreText:
      'Vaelkor was first among the Dawn Knights. He took the largest ember into his chest to spare the village—and became its jailer.',
  },
};

export const CLOAK_SWATCHES = [
  { name: 'Ember Ochre', hex: '#b45309' },
  { name: 'Crimson Ash', hex: '#991b1b' },
  { name: 'Abyssal Teal', hex: '#0f766e' },
  { name: 'Iron Violet', hex: '#5b21b6' },
  { name: 'Bone Ivory', hex: '#a8a29e' },
] as const;

export const ARMOR_SWATCHES = [
  { name: 'Tempered Slate', hex: '#64748b' },
  { name: 'Obsidian Steel', hex: '#334155' },
  { name: 'Burnished Bronze', hex: '#92400e' },
  { name: 'Silver Dawn', hex: '#94a3b8' },
] as const;
