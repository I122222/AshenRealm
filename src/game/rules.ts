import {
  BANNER_DURATIONS,
  COMBAT,
  DEFAULT_ATTRIBUTES,
  DEFAULT_CHARACTER,
  DEFAULT_KEY_BINDINGS,
  DEFAULT_SETTINGS,
  DEFAULT_SKILLS,
  DEFAULT_TUTORIAL_MENUS,
  DEFAULT_UPGRADES,
  DIFFICULTY_MODIFIERS,
  ITEM_CATALOG,
  PHYSICS,
  SKILL_TREE_NODES,
  TUTORIAL_STEP_ORDER,
  VENDOR_COSTS,
} from './constants';
import type {
  AbsorbedAbilityId,
  BossOutcome,
  CharacterOrigin,
  ComputedStats,
  DifficultyMode,
  DroppedShardsState,
  EnemyType,
  HeartRootChoice,
  PlayerAttributes,
  ProfileMeta,
  QteKind,
  Rect,
  SaveDataV1,
  SkillNodeId,
  SkillRanks,
  StatusEffectState,
  TileMapData,
  TutorialMenusVisited,
  TutorialStepId,
  UpgradeLevels,
} from './types';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function formatKeyLabel(code: string | undefined): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'ArrowLeft') return 'Left';
  if (code === 'ArrowRight') return 'Right';
  if (code === 'ArrowUp') return 'Up';
  if (code === 'ArrowDown') return 'Down';
  return code;
}

export function getOriginBonus(origin: CharacterOrigin): {
  hpBonus: number;
  staminaBonus: number;
  damageBonus: number;
  critBonus: number;
  label: string;
  tagline: string;
} {
  switch (origin) {
    case 'vanguard':
      return {
        hpBonus: 25,
        staminaBonus: 10,
        damageBonus: 2,
        critBonus: 0.02,
        label: 'Oathbound Vanguard',
        tagline: 'Stalwart guardian of the gate. Higher vitality and steady poise.',
      };
    case 'shadowblade':
      return {
        hpBonus: 0,
        staminaBonus: 25,
        damageBonus: 4,
        critBonus: 0.1,
        label: 'Duskblade Stalker',
        tagline: 'Swift scout of the mist. High stamina and lethal critical strikes.',
      };
    case 'ashcaster':
      return {
        hpBonus: 10,
        staminaBonus: 20,
        damageBonus: 5,
        critBonus: 0.05,
        label: 'Cinder Scholar',
        tagline: 'Keeper of ember runes. Stronger spirit bolts and arcane edge.',
      };
  }
}

export function getLevelUpCost(currentLevel: number): number {
  return Math.round(60 + Math.max(0, currentLevel - 1) * 45);
}

export function getSkillUpgradeCost(nodeId: SkillNodeId, currentRank: number): number | null {
  const def = SKILL_TREE_NODES.find((n) => n.id === nodeId);
  if (!def || currentRank >= def.maxRank) return null;
  return def.baseCost + currentRank * def.costStep;
}

export function canUnlockSkill(
  nodeId: SkillNodeId,
  ranks: SkillRanks,
  ashShards: number
): { ok: boolean; cost: number | null; reason?: string } {
  const rank = ranks[nodeId] ?? 0;
  const cost = getSkillUpgradeCost(nodeId, rank);
  if (cost === null) return { ok: false, cost: null, reason: 'Max rank reached' };
  if (ashShards < cost) return { ok: false, cost, reason: 'Not enough Ash Shards' };
  return { ok: true, cost };
}

export function computeEffectiveStats(
  origin: CharacterOrigin,
  attributes: PlayerAttributes,
  skills: SkillRanks,
  equippedWeaponId: string,
  equippedArmorId: string,
  equippedRelicId: string | null,
  upgrades: UpgradeLevels = DEFAULT_UPGRADES,
  absorbedAbilities: AbsorbedAbilityId[] = []
): ComputedStats {
  const originBonus = getOriginBonus(origin);
  const weapon = ITEM_CATALOG[equippedWeaponId] ?? ITEM_CATALOG.ashen_blade;
  const armor = ITEM_CATALOG[equippedArmorId] ?? ITEM_CATALOG.guardian_cloak;
  const relic = equippedRelicId ? ITEM_CATALOG[equippedRelicId] : undefined;

  const hasWardenBulwark = absorbedAbilities.includes('warden_bulwark');
  const hasCaptainCleave = absorbedAbilities.includes('captain_cleave');
  const hasVaelkorNova = absorbedAbilities.includes('vaelkor_nova');
  const hasSaintRoots = absorbedAbilities.includes('saint_roots');

  const maxHp =
    110 +
    originBonus.hpBonus +
    (attributes.vitality - 1) * 18 +
    (armor.maxHpBonus ?? 0) +
    (relic?.maxHpBonus ?? 0) +
    upgrades.armorTemper * 12 +
    (hasWardenBulwark ? 30 : 0) +
    (hasSaintRoots ? 25 : 0);

  const maxStamina = 90 + originBonus.staminaBonus + (attributes.endurance - 1) * 14;
  const staminaRegen =
    COMBAT.baseStaminaRegen +
    skills.fleet_step * 10 +
    (attributes.endurance - 1) * 3 +
    (relic?.staminaRegenBonus ?? 0);

  const rawBaseDamage =
    18 +
    originBonus.damageBonus +
    (attributes.strength - 1) * 4 +
    (weapon.attackBonus ?? 0) +
    (relic?.attackBonus ?? 0) +
    upgrades.weaponTemper * 5;
  const baseDamage = Math.round(
    rawBaseDamage *
      (1 + skills.keen_edge * 0.14 + (hasCaptainCleave ? 0.18 : 0) + (hasSaintRoots ? 0.1 : 0))
  );

  const critChance = clamp(
    0.08 + originBonus.critBonus + skills.keen_edge * 0.05 + (weapon.critBonus ?? 0),
    0,
    0.75
  );
  const critMultiplier = 1.65;
  const defense =
    (armor.defenseBonus ?? 0) +
    (relic?.defenseBonus ?? 0) +
    upgrades.armorTemper * 3 +
    Math.floor((attributes.vitality - 1) * 0.8) +
    (hasWardenBulwark ? 5 : 0);

  const dashCooldown = Math.max(
    0.28,
    PHYSICS.baseDashCooldown * Math.pow(0.88, skills.fleet_step)
  );
  const parryWindow = COMBAT.baseParryWindow + skills.iron_parry * 0.055;
  const maxFlasks = 3 + skills.ember_flask + upgrades.flaskCapacity;
  const flaskHealAmount = 52 + skills.ember_flask * 15 + upgrades.flaskPotency * 14;
  const burnDuration = skills.cinder_brand > 0 ? 1.5 + skills.cinder_brand * 1.5 : 0;
  const ultimateMultiplier =
    1 +
    skills.celestial_wrath * 0.22 +
    (hasVaelkorNova ? 0.35 : 0) +
    (relic?.ultimateBonus ?? 0);

  const poisonResist = clamp(
    (skills.mire_ward ?? 0) * 0.18 +
      (armor.poisonResist ?? 0) +
      (relic?.poisonResist ?? 0) +
      (hasSaintRoots ? 0.18 : 0),
    0,
    0.78
  );
  const grappleReach = COMBAT.baseGrappleReach + (skills.spirit_tether ?? 0) * 45;
  const grappleCooldown = Math.max(
    0.45,
    COMBAT.baseGrappleCooldown * Math.pow(0.84, skills.spirit_tether ?? 0)
  );
  const riposteBonus = 1 + (skills.thistle_riposte ?? 0) * 0.18;
  const rangedBonusMult = 1 + (skills.verdant_focus ?? 0) * 0.14;

  return {
    maxHp,
    maxStamina,
    staminaRegen,
    baseDamage,
    critChance,
    critMultiplier,
    defense,
    dashCooldown,
    parryWindow,
    maxFlasks,
    flaskHealAmount,
    burnDuration,
    ultimateMultiplier,
    poisonResist,
    grappleReach,
    grappleCooldown,
    riposteBonus,
    rangedBonusMult,
  };
}

export function calculateAttackDamage(params: {
  baseDamage: number;
  attackMultiplier: number;
  critRoll: number; // 0..1 deterministic or rng
  critChance: number;
  critMultiplier: number;
  targetDefense?: number;
  targetStunned?: boolean;
  difficulty?: DifficultyMode;
  isPlayerAttacking?: boolean;
}): { damage: number; isCrit: boolean } {
  const isCrit = params.critRoll < params.critChance;
  let dmg = params.baseDamage * params.attackMultiplier;
  if (isCrit) {
    dmg *= params.critMultiplier;
  }
  if (params.targetStunned) {
    dmg *= 1.45;
  }
  if (!params.isPlayerAttacking && params.difficulty) {
    dmg *= DIFFICULTY_MODIFIERS[params.difficulty].enemyDamage;
  }
  const def = params.targetDefense ?? 0;
  const finalDamage = Math.max(1, Math.round(dmg - def * 0.6));
  return { damage: finalDamage, isCrit };
}

export function checkParrySuccess(
  parryActiveTimer: number,
  parryWindow: number,
  attackIsParryable: boolean
): boolean {
  if (!attackIsParryable) return false;
  return parryActiveTimer > 0 && parryActiveTimer <= parryWindow;
}

export function applyPoisonExposure(
  currentBuildup: number,
  alreadyPoisoned: boolean,
  rawExposure: number,
  poisonResist: number
): { buildup: number; poisoned: boolean; justTriggered: boolean } {
  if (alreadyPoisoned) {
    return { buildup: 100, poisoned: true, justTriggered: false };
  }
  const scaledGain = rawExposure * (1 - clamp(poisonResist, 0, 0.78));
  const nextBuildup = clamp(currentBuildup + scaledGain, 0, 100);
  if (nextBuildup >= 100) {
    return { buildup: 100, poisoned: true, justTriggered: true };
  }
  return { buildup: nextBuildup, poisoned: false, justTriggered: false };
}

export function getEffectiveFlaskHeal(baseHeal: number, isPoisoned: boolean): number {
  return isPoisoned ? Math.max(1, Math.round(baseHeal * 0.6)) : baseHeal;
}

export function applyShieldImpact(
  currentCracks: number,
  poiseHits: number,
  isHeavyOrParry: boolean,
  firstCrackHintAlreadyShown: boolean
): {
  shieldCracks: number;
  poiseHits: number;
  justCracked: boolean;
  showFirstCrackHint: boolean;
  triggeredStagger: boolean;
} {
  if (!isHeavyOrParry) {
    return {
      shieldCracks: currentCracks,
      poiseHits,
      justCracked: false,
      showFirstCrackHint: false,
      triggeredStagger: false,
    };
  }
  const nextCracks = Math.min(3, currentCracks + 1);
  const nextPoise = poiseHits + 1;
  const triggeredStagger = nextCracks >= 2 && nextPoise >= 2;
  return {
    shieldCracks: triggeredStagger ? 3 : nextCracks,
    poiseHits: triggeredStagger ? 0 : nextPoise,
    justCracked: nextCracks > currentCracks,
    showFirstCrackHint: !firstCrackHintAlreadyShown && nextCracks >= 1,
    triggeredStagger,
  };
}

export function isLowHpMercyThreshold(hp: number, maxHp: number): boolean {
  return maxHp > 0 && hp > 0 && hp <= maxHp * 0.15;
}

export interface GrappleCandidate {
  id: string;
  x: number;
  y: number;
  kind: 'anchor' | 'switch' | 'enemy';
  label: string;
}

export function selectBestGrappleTarget(
  originX: number,
  originY: number,
  facing: 1 | -1,
  reach: number,
  candidates: GrappleCandidate[]
): GrappleCandidate | null {
  let best: GrappleCandidate | null = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    const dx = c.x - originX;
    const dy = c.y - originY;
    const dist = Math.hypot(dx, dy);
    if (dist > reach || dist < 18) continue;
    const wrongDirPenalty = Math.sign(dx) !== 0 && Math.sign(dx) !== facing ? 130 : 0;
    const kindBonus = c.kind === 'anchor' || c.kind === 'switch' ? -35 : 0;
    const score = dist + wrongDirPenalty + kindBonus;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

export function tickStatusEffects(
  effects: StatusEffectState[],
  dt: number
): { nextEffects: StatusEffectState[]; damageDealt: number } {
  let damageDealt = 0;
  const nextEffects: StatusEffectState[] = [];

  for (const eff of effects) {
    const remaining = eff.remaining - dt;
    if (remaining <= 0) continue;

    let tickTimer = eff.tickTimer + dt;
    const interval = eff.type === 'burn' ? 0.5 : 0.75;
    while (tickTimer >= interval) {
      tickTimer -= interval;
      if (eff.type === 'burn' || eff.type === 'poison' || eff.type === 'curse') {
        damageDealt += Math.max(1, Math.round(eff.potency));
      }
    }
    nextEffects.push({ ...eff, remaining, tickTimer });
  }

  return { nextEffects, damageDealt };
}

export function isSolidTile(tile: number): boolean {
  return tile === 1 || tile === 3 || tile === 5;
}

export function isOneWayTile(tile: number): boolean {
  return tile === 2;
}

export function isHazardTile(tile: number): boolean {
  return tile === 4 || tile === 8;
}

export function isPoisonTile(tile: number): boolean {
  return tile === 6;
}

export function isWaterTile(tile: number): boolean {
  return tile === 7;
}

export function getTileAt(map: TileMapData, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    return 1; // solid world boundary
  }
  return map.tiles[ty * map.width + tx] ?? 0;
}

export function resolveTileCollision(
  map: TileMapData,
  rect: Rect,
  vx: number,
  vy: number,
  dt: number,
  dropThroughPlatforms = false,
  shortcutOpen = false,
  shortcutCol = -1,
  extraOpenCols: number[] = []
): {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  onWallLeft: boolean;
  onWallRight: boolean;
  hitCeiling: boolean;
  touchedHazard: boolean;
  touchedPoison: boolean;
  inWater: boolean;
} {
  const ts = map.tileSize;
  let x = rect.x + vx * dt;
  let y = rect.y;
  let nextVx = vx;
  let nextVy = vy;
  let onWallLeft = false;
  let onWallRight = false;
  let grounded = false;
  let hitCeiling = false;
  let touchedHazard = false;
  let touchedPoison = false;
  let inWater = false;

  const sampleTile = (tx: number, ty: number) => {
    const raw = getTileAt(map, tx, ty);
    if (raw === 3 && shortcutOpen && tx === shortcutCol && ty >= 14 && ty <= 21) {
      return 0;
    }
    if (raw === 3 && extraOpenCols.includes(tx) && ty >= 14 && ty <= 23) {
      return 0;
    }
    return raw;
  };

  // Horizontal pass
  const topTile = Math.floor((y + 2) / ts);
  const bottomTile = Math.floor((y + rect.h - 2) / ts);
  if (vx > 0) {
    const rightTile = Math.floor((x + rect.w) / ts);
    for (let ty = topTile; ty <= bottomTile; ty++) {
      const tile = sampleTile(rightTile, ty);
      if (isHazardTile(tile)) touchedHazard = true;
      if (isSolidTile(tile)) {
        x = rightTile * ts - rect.w;
        nextVx = 0;
        onWallRight = true;
        break;
      }
    }
  } else if (vx < 0) {
    const leftTile = Math.floor(x / ts);
    for (let ty = topTile; ty <= bottomTile; ty++) {
      const tile = sampleTile(leftTile, ty);
      if (isHazardTile(tile)) touchedHazard = true;
      if (isSolidTile(tile)) {
        x = (leftTile + 1) * ts;
        nextVx = 0;
        onWallLeft = true;
        break;
      }
    }
  }

  // Also detect adjacent wall even when vx === 0 for wall-slide feel
  if (!onWallLeft) {
    const leftProbe = Math.floor((x - 1.5) / ts);
    for (let ty = topTile; ty <= bottomTile; ty++) {
      if (isSolidTile(sampleTile(leftProbe, ty))) {
        onWallLeft = true;
        break;
      }
    }
  }
  if (!onWallRight) {
    const rightProbe = Math.floor((x + rect.w + 1.5) / ts);
    for (let ty = topTile; ty <= bottomTile; ty++) {
      if (isSolidTile(sampleTile(rightProbe, ty))) {
        onWallRight = true;
        break;
      }
    }
  }

  // Vertical pass
  const prevBottom = rect.y + rect.h;
  y = rect.y + vy * dt;
  const leftTileV = Math.floor((x + 3) / ts);
  const rightTileV = Math.floor((x + rect.w - 3) / ts);

  if (vy >= 0) {
    const footTile = Math.floor((y + rect.h) / ts);
    for (let tx = leftTileV; tx <= rightTileV; tx++) {
      const tile = sampleTile(tx, footTile);
      if (isHazardTile(tile)) {
        touchedHazard = true;
      }
      if (isPoisonTile(tile)) touchedPoison = true;
      if (isWaterTile(tile)) inWater = true;
      if (isSolidTile(tile)) {
        y = footTile * ts - rect.h;
        nextVy = 0;
        grounded = true;
        break;
      }
      if (isOneWayTile(tile) && !dropThroughPlatforms) {
        const platformTop = footTile * ts;
        if (prevBottom <= platformTop + 6) {
          y = platformTop - rect.h;
          nextVy = 0;
          grounded = true;
          break;
        }
      }
    }
  } else if (vy < 0) {
    const headTile = Math.floor(y / ts);
    for (let tx = leftTileV; tx <= rightTileV; tx++) {
      const tile = sampleTile(tx, headTile);
      if (isSolidTile(tile)) {
        y = (headTile + 1) * ts;
        nextVy = 0;
        hitCeiling = true;
        break;
      }
    }
  }

  // Hazard / poison / water overlap probe
  const centerTx = Math.floor((x + rect.w * 0.5) / ts);
  const footProbeTy = Math.floor((y + rect.h - 2) / ts);
  const centerTile = sampleTile(centerTx, footProbeTy);
  if (isHazardTile(centerTile)) touchedHazard = true;
  if (isPoisonTile(centerTile)) touchedPoison = true;
  if (isWaterTile(centerTile)) inWater = true;

  return {
    x,
    y,
    vx: nextVx,
    vy: nextVy,
    grounded,
    onWallLeft,
    onWallRight,
    hitCeiling,
    touchedHazard,
    touchedPoison,
    inWater,
  };
}

export function getMainObjective(save: SaveDataV1): string {
  if (!save.tutorialCompleted) {
    return 'Complete The Awakening to reach Ashen Village';
  }
  switch (save.mainStage) {
    case 'meet_elder':
      return "Meet Elder Oren inside Elder's Hall in Ashen Village";
    case 'find_crypt_key':
      return 'Traverse Ashen Outskirts & defeat the Ashbound Captain for the Crypt Key';
    case 'enter_crypt':
      return "Unlock and enter the Warden's Crypt east of Ashen Graveyard";
    case 'defeat_warden':
      return 'Defeat the Crypt Warden to reclaim the Village Seal';
    case 'return_elder':
      return 'Return to Elder Oren in Ashen Village with the Village Seal';
    case 'village_choice':
      return 'Speak with Elder Oren to decide how Ashen Village prepares for Vaelkor';
    case 'enter_sanctum':
      return 'Pass the opened Sanctum Gate and defeat Vaelkor';
    case 'return_village_forest':
      return 'Cross the Sanctum Threshold back to Elder Oren in Ashen Village';
    case 'enter_forest':
      return 'Check Herbalist Mira for Antidotes and enter the North Gate into Whispering Forest';
    case 'confront_saint':
      return 'Explore Whispering Forest and confront The Rootbound Saint in Heart-Root Arena';
    case 'anchor_grotto':
      return `Use Spirit Grapple [${formatKeyLabel(save.settings.keyBindings.grapple)}] through Anchor Grotto to open the Canopy Shortcut`;
    case 'complete':
      return 'Whispering Forest Cleared · Revisit Ashen Village with Spirit Grapple or await Deeper Realms';
  }
}

export function getResolveTitle(resolve: number): {
  label: string;
  tone: 'mercy' | 'balanced' | 'ash';
} {
  if (resolve >= 70) return { label: 'Merciful Light', tone: 'mercy' };
  if (resolve >= 35) return { label: 'Steadfast Sentinel', tone: 'balanced' };
  return { label: 'Ashen Usurper', tone: 'ash' };
}

export function recordBestiarySighting(save: SaveDataV1, type: EnemyType): boolean {
  if (type === 'dummy' || type === 'construct' || type === 'target') return false;
  if (!save.bestiarySeen.includes(type)) {
    save.bestiarySeen.push(type);
    return true;
  }
  return false;
}

export function recordBestiaryResolution(save: SaveDataV1, type: EnemyType): boolean {
  if (type === 'dummy' || type === 'construct' || type === 'target') return false;
  recordBestiarySighting(save, type);
  const firstComplete = !save.bestiaryDefeated.includes(type);
  if (firstComplete) {
    save.bestiaryDefeated.push(type);
  }
  save.bestiaryKills[type] = (save.bestiaryKills[type] ?? 0) + 1;
  return firstComplete;
}

export function getBestiaryStage(save: SaveDataV1, type: EnemyType): 'unknown' | 'seen' | 'complete' {
  if (save.bestiaryDefeated.includes(type)) return 'complete';
  if (save.bestiarySeen.includes(type)) return 'seen';
  return 'unknown';
}

export function calculateDeathAshShardDrop(
  currentShards: number,
  existingDrop: DroppedShardsState | null,
  x: number,
  y: number,
  roomId: string
): { nextAshShards: number; droppedShards: DroppedShardsState | null } {
  if (currentShards > 0) {
    return {
      nextAshShards: 0,
      droppedShards: { amount: currentShards, x, y, roomId },
    };
  }
  return {
    nextAshShards: 0,
    droppedShards: existingDrop,
  };
}

export function recoverDroppedAshShards(
  currentShards: number,
  droppedShards: DroppedShardsState | null
): { ashShards: number; droppedShards: null; recoveredAmount: number } {
  if (!droppedShards) {
    return { ashShards: currentShards, droppedShards: null, recoveredAmount: 0 };
  }
  return {
    ashShards: currentShards + droppedShards.amount,
    droppedShards: null,
    recoveredAmount: droppedShards.amount,
  };
}

export function applyBossMercyOutcome(
  bossKey: 'captain' | 'warden' | 'vaelkor' | 'saint',
  outcome: BossOutcome
): {
  resolveDelta: number;
  bonusShards: number;
  absorbedAbility: AbsorbedAbilityId | null;
  unlockedItems: string[];
  heartRootChoice?: HeartRootChoice;
} {
  if (bossKey === 'captain') {
    if (outcome === 'spared') {
      return {
        resolveDelta: 15,
        bonusShards: 120,
        absorbedAbility: null,
        unlockedItems: ['captains_signet', 'lore_market'],
      };
    }
    if (outcome === 'absorbed') {
      return {
        resolveDelta: -18,
        bonusShards: 90,
        absorbedAbility: 'captain_cleave',
        unlockedItems: ['lore_market'],
      };
    }
    return {
      resolveDelta: 0,
      bonusShards: 220,
      absorbedAbility: null,
      unlockedItems: ['lore_market'],
    };
  }

  if (bossKey === 'warden') {
    if (outcome === 'spared') {
      return {
        resolveDelta: 15,
        bonusShards: 180,
        absorbedAbility: null,
        unlockedItems: ['cinder_edge', 'warden_plate', 'lore_herald'],
      };
    }
    if (outcome === 'absorbed') {
      return {
        resolveDelta: -20,
        bonusShards: 140,
        absorbedAbility: 'warden_bulwark',
        unlockedItems: ['cinder_edge', 'warden_plate', 'lore_herald'],
      };
    }
    return {
      resolveDelta: 0,
      bonusShards: 320,
      absorbedAbility: null,
      unlockedItems: ['cinder_edge', 'warden_plate', 'lore_herald'],
    };
  }

  if (bossKey === 'saint') {
    if (outcome === 'spared') {
      return {
        resolveDelta: 18,
        bonusShards: 320,
        absorbedAbility: null,
        unlockedItems: ['cleansed_sap_core'],
        heartRootChoice: 'purified',
      };
    }
    if (outcome === 'absorbed') {
      return {
        resolveDelta: -22,
        bonusShards: 260,
        absorbedAbility: 'saint_roots',
        unlockedItems: ['heart_root_sigil'],
        heartRootChoice: 'claimed',
      };
    }
    return {
      resolveDelta: 0,
      bonusShards: 520,
      absorbedAbility: null,
      unlockedItems: [],
      heartRootChoice: 'severed',
    };
  }

  // Vaelkor
  if (outcome === 'spared') {
    return {
      resolveDelta: 18,
      bonusShards: 400,
      absorbedAbility: null,
      unlockedItems: ['celestial_shard_blade'],
    };
  }
  if (outcome === 'absorbed') {
    return {
      resolveDelta: -25,
      bonusShards: 300,
      absorbedAbility: 'vaelkor_nova',
      unlockedItems: ['celestial_shard_blade'],
    };
  }
  return {
    resolveDelta: 0,
    bonusShards: 600,
    absorbedAbility: null,
    unlockedItems: ['celestial_shard_blade'],
  };
}

export function evaluateQteSuccess(
  kind: QteKind,
  progress: number,
  sweetSpotStart: number,
  sweetSpotEnd: number,
  inputMatched: boolean
): boolean {
  if (!inputMatched) return false;
  if (kind === 'timing') {
    return progress >= sweetSpotStart && progress <= sweetSpotEnd;
  }
  if (kind === 'mash' || kind === 'hold') {
    return progress >= 0.95;
  }
  return true;
}

export function getVendorUpgradeCost(
  kind: 'weaponTemper' | 'armorTemper' | 'flaskPotency' | 'flaskCapacity',
  currentLevel: number,
  hasVillageSeal: boolean
): { cost: number | null; lockedBySeal: boolean } {
  const table = VENDOR_COSTS[kind];
  if (currentLevel >= table.length) {
    return { cost: null, lockedBySeal: false };
  }
  const tier2Gate = kind === 'flaskCapacity' ? 1 : 2;
  if (currentLevel >= tier2Gate && !hasVillageSeal) {
    return { cost: table[currentLevel], lockedBySeal: true };
  }
  return { cost: table[currentLevel], lockedBySeal: false };
}

export function computeVictoryEnding(save: SaveDataV1): {
  endingId: 'merciful_dawn' | 'guardian_balance' | 'ashen_usurper';
  endingTitle: string;
  endingSummary: string;
} {
  const vOutcome = save.bossOutcomes.vaelkor ?? 'defeated';
  if (vOutcome === 'spared' && save.resolve >= 55) {
    return {
      endingId: 'merciful_dawn',
      endingTitle: 'Dawn of Forgiven Ash',
      endingSummary:
        'You stayed your blade and rekindled Vaelkor’s humanity. Guided by your high Resolve, the eastern Sanctum gate unseals toward Ashen Village’s North Gate and Whispering Forest.',
    };
  }
  if (vOutcome === 'absorbed' || save.resolve < 35) {
    return {
      endingId: 'ashen_usurper',
      endingTitle: 'Crown of the Ashen Usurper',
      endingSummary:
        'You consumed the shattered ember within Vaelkor’s chest. Beyond the Sanctum Threshold lies the northern passage into Whispering Forest.',
    };
  }
  return {
    endingId: 'guardian_balance',
    endingTitle: 'Vow of the Sentinel',
    endingSummary:
      'You felled Vaelkor in honorable combat and claimed the Dawnbreaker Fragment. The eastern Sanctum path now loops back to Ashen Village and Whispering Forest.',
  };
}

export function isTutorialStepAtOrPast(
  current: TutorialStepId,
  target: TutorialStepId
): boolean {
  return TUTORIAL_STEP_ORDER.indexOf(current) >= TUTORIAL_STEP_ORDER.indexOf(target);
}

export function getNextTutorialStep(current: TutorialStepId): TutorialStepId {
  const idx = TUTORIAL_STEP_ORDER.indexOf(current);
  if (idx < 0 || idx >= TUTORIAL_STEP_ORDER.length - 1) return 'complete';
  return TUTORIAL_STEP_ORDER[idx + 1];
}

export function areAllTutorialMenusVisited(menus: TutorialMenusVisited): boolean {
  return menus.inventory && menus.skills && menus.map && menus.quests && menus.pause;
}

export function countTutorialMenusVisited(menus: TutorialMenusVisited): number {
  return (
    (menus.inventory ? 1 : 0) +
    (menus.skills ? 1 : 0) +
    (menus.map ? 1 : 0) +
    (menus.quests ? 1 : 0) +
    (menus.pause ? 1 : 0)
  );
}

export function parseProfileMeta(raw: string | null): ProfileMeta {
  if (!raw) {
    return { tutorialCompletedOnce: false, skipTutorialPreferred: false };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ProfileMeta>;
    return {
      tutorialCompletedOnce: Boolean(parsed.tutorialCompletedOnce),
      skipTutorialPreferred: Boolean(parsed.tutorialCompletedOnce && parsed.skipTutorialPreferred),
    };
  } catch {
    return { tutorialCompletedOnce: false, skipTutorialPreferred: false };
  }
}

export function serializeProfileMeta(meta: ProfileMeta): string {
  return JSON.stringify(meta);
}

export function createFreshSaveData(
  character = DEFAULT_CHARACTER,
  meta: ProfileMeta = { tutorialCompletedOnce: false, skipTutorialPreferred: false }
): SaveDataV1 {
  const skipNow = meta.tutorialCompletedOnce && meta.skipTutorialPreferred;
  return {
    version: 1,
    character: { ...character },
    attributes: { ...DEFAULT_ATTRIBUTES },
    skills: { ...DEFAULT_SKILLS },
    ashShards: 0,
    droppedShards: null,
    level: 1,
    resolve: 50,
    mainStage: 'meet_elder',
    hasCryptKey: false,
    hasVillageSeal: false,
    sanctumGateOpen: false,
    villageChoice: 'none',
    cryptRunesLit: [],
    cryptPuzzleSolved: false,
    tunnelWallBroken: false,
    rescuedVillagers: [],
    litBraziers: [],
    chapelTrialCleared: false,
    upgrades: { ...DEFAULT_UPGRADES },
    tonicCharges: 0,
    antidoteCharges: 0,
    absorbedAbilities: [],
    bossOutcomes: {},
    sparedEnemyCount: 0,
    discoveredShrines: skipNow ? ['awakening_shrine_prop', 'village_shrine'] : [],
    unlockedItemIds: ['ashen_blade', 'guardian_cloak'],
    equippedWeaponId: 'ashen_blade',
    equippedArmorId: 'guardian_cloak',
    equippedRelicId: null,
    discoveredRooms: skipNow ? ['training_grounds', 'courtyard'] : ['awakening_shrine'],
    defeatedBosses: [],
    shortcutOpen: false,
    awakeningGateOpen: skipNow,
    villageNorthGateOpen: false,
    forestShortcutOpen: false,
    hasSpiritGrapple: false,
    heartRootChoice: 'none',
    sanctumPreludeSeen: false,
    heartRootDrillSeen: false,
    guardBreakHintSeen: false,
    poisonHintSeen: false,
    grappleHintSeen: false,
    resolveGuideUnlocked: false,
    anchorGrottoCleared: false,
    secretBarkBroken: false,
    elderOrenForestSceneSeen: false,
    elderOrenCaptainReactionSeen: false,
    miraAntidoteUnlocked: false,
    miraForestWarned: false,
    wrenQuestStage: 'none',
    collectedGlowcaps: [],
    veyraQuestStage: 'none',
    cleansedTotems: [],
    bestiarySeen: [],
    bestiaryDefeated: [],
    bestiaryKills: {},
    spokenToOren: false,
    spokenToOrenTutorial: skipNow,
    tutorialCompletedOnce: meta.tutorialCompletedOnce,
    tutorialCompleted: skipNow,
    tutorialStep: skipNow ? 'complete' : 'intro',
    tutorialMenusVisited: { ...DEFAULT_TUTORIAL_MENUS },
    skipTutorialPreferred: meta.skipTutorialPreferred,
    settings: {
      ...DEFAULT_SETTINGS,
      keyBindings: { ...DEFAULT_KEY_BINDINGS },
    },
    lastShrineId: skipNow ? 'village_shrine' : 'awakening_shrine_prop',
  };
}

export function serializeSaveData(data: SaveDataV1): string {
  return JSON.stringify(data);
}

export function parseSaveData(raw: string | null): SaveDataV1 | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveDataV1>;
    if (!parsed || parsed.version !== 1) return null;
    const base = createFreshSaveData();
    const tutorialStep =
      parsed.tutorialStep && TUTORIAL_STEP_ORDER.includes(parsed.tutorialStep)
        ? parsed.tutorialStep
        : base.tutorialStep;
    const migratedShards =
      typeof parsed.ashShards === 'number'
        ? parsed.ashShards
        : typeof parsed.souls === 'number'
        ? parsed.souls
        : 0;

    const defeatedBosses = Array.isArray(parsed.defeatedBosses) ? parsed.defeatedBosses : [];
    const bossOutcomes = { ...base.bossOutcomes, ...(parsed.bossOutcomes ?? {}) };
    const vaelkorDefeated = Boolean(
      defeatedBosses.includes('boss_vaelkor') || bossOutcomes.vaelkor
    );
    const resolveGuideUnlocked = Boolean(
      parsed.resolveGuideUnlocked || bossOutcomes.captain || bossOutcomes.warden || bossOutcomes.vaelkor
    );

    let mainStage = parsed.mainStage ?? base.mainStage;
    if (vaelkorDefeated && mainStage === 'complete' && !parsed.anchorGrottoCleared) {
      mainStage = 'return_village_forest';
    }

    return {
      ...base,
      ...parsed,
      mainStage,
      ashShards: migratedShards,
      character: { ...base.character, ...(parsed.character ?? {}) },
      attributes: { ...base.attributes, ...(parsed.attributes ?? {}) },
      skills: { ...base.skills, ...(parsed.skills ?? {}) },
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
      bossOutcomes,
      tutorialStep,
      tutorialMenusVisited: {
        ...base.tutorialMenusVisited,
        ...(parsed.tutorialMenusVisited ?? {}),
      },
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
        uiScale: clampUiScale(parsed.settings?.uiScale),
        keyBindings: {
          ...base.settings.keyBindings,
          ...(parsed.settings?.keyBindings ?? {}),
        },
      },
      unlockedItemIds: Array.isArray(parsed.unlockedItemIds)
        ? parsed.unlockedItemIds
        : base.unlockedItemIds,
      discoveredRooms: Array.isArray(parsed.discoveredRooms)
        ? parsed.discoveredRooms
        : base.discoveredRooms,
      defeatedBosses,
      cryptRunesLit: Array.isArray(parsed.cryptRunesLit) ? parsed.cryptRunesLit : [],
      rescuedVillagers: Array.isArray(parsed.rescuedVillagers) ? parsed.rescuedVillagers : [],
      litBraziers: Array.isArray(parsed.litBraziers) ? parsed.litBraziers : [],
      absorbedAbilities: Array.isArray(parsed.absorbedAbilities) ? parsed.absorbedAbilities : [],
      discoveredShrines: Array.isArray(parsed.discoveredShrines) ? parsed.discoveredShrines : [],
      collectedGlowcaps: Array.isArray(parsed.collectedGlowcaps) ? parsed.collectedGlowcaps : [],
      cleansedTotems: Array.isArray(parsed.cleansedTotems) ? parsed.cleansedTotems : [],
      bestiarySeen: Array.isArray(parsed.bestiarySeen) ? parsed.bestiarySeen : [],
      bestiaryDefeated: Array.isArray(parsed.bestiaryDefeated) ? parsed.bestiaryDefeated : [],
      bestiaryKills:
        parsed.bestiaryKills && typeof parsed.bestiaryKills === 'object'
          ? { ...parsed.bestiaryKills }
          : {},
      villageNorthGateOpen: vaelkorDefeated ? true : Boolean(parsed.villageNorthGateOpen),
      sanctumPreludeSeen: vaelkorDefeated ? true : Boolean(parsed.sanctumPreludeSeen),
      miraAntidoteUnlocked: vaelkorDefeated ? true : Boolean(parsed.miraAntidoteUnlocked),
      poisonHintSeen: Boolean(parsed.poisonHintSeen),
      grappleHintSeen: Boolean(parsed.grappleHintSeen),
      resolveGuideUnlocked,
    };
  } catch {
    return null;
  }
}

export type BannerDurationKind =
  | 'boss'
  | 'milestone'
  | 'outcome'
  | 'outcome_extended'
  | 'toast'
  | 'teaching_hint';

export function getBannerDuration(kind: BannerDurationKind): number {
  switch (kind) {
    case 'boss':
      return BANNER_DURATIONS.tier1Boss;
    case 'milestone':
      return BANNER_DURATIONS.tier1Milestone;
    case 'outcome':
      return BANNER_DURATIONS.tier2Outcome;
    case 'outcome_extended':
      return BANNER_DURATIONS.tier2OutcomeExtended;
    case 'teaching_hint':
      return BANNER_DURATIONS.tier3TeachingHint;
    case 'toast':
    default:
      return BANNER_DURATIONS.tier3Toast;
  }
}

export interface HudVisibilityState {
  vitalityDimmed: boolean;
  staminaVisible: boolean;
  objectiveMode: 'full' | 'settled' | 'hidden';
  minimapDimmed: boolean;
  resolveExpanded: boolean;
  grappleVisible: boolean;
  poisonVisible: boolean;
  remnantVisible: boolean;
}

export function computeHudVisibilityState(params: {
  minimalHudFade: boolean;
  hp: number;
  maxHp: number;
  staminaActiveTimer: number;
  hasBoss: boolean;
  spiritRealmActive: boolean;
  objectiveHighlightTimer: number;
  resolveExpandedTimer: number;
  hasGrappleTarget: boolean;
  grappleCooldown: number;
  hasPoison: boolean;
  hasDroppedShards: boolean;
}): HudVisibilityState {
  const autoFade = params.minimalHudFade;
  return {
    vitalityDimmed:
      autoFade &&
      !params.hasBoss &&
      !params.spiritRealmActive &&
      params.hp >= params.maxHp &&
      params.staminaActiveTimer <= 0,
    staminaVisible: !autoFade || params.staminaActiveTimer > 0 || params.hasBoss,
    objectiveMode: !autoFade
      ? 'full'
      : params.hasBoss || params.spiritRealmActive
      ? 'hidden'
      : params.objectiveHighlightTimer > 0
      ? 'full'
      : 'settled',
    minimapDimmed: autoFade && (params.hasBoss || params.spiritRealmActive),
    resolveExpanded: params.resolveExpandedTimer > 0,
    grappleVisible: !autoFade || params.hasGrappleTarget || params.grappleCooldown > 0,
    poisonVisible: params.hasPoison,
    remnantVisible: params.hasDroppedShards,
  };
}

export function clampUiScale(raw: number | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1.0;
  return Math.round(clamp(raw, 0.85, 1.25) * 20) / 20;
}

export const BOSS_ARENA_TILE_BOUNDS: readonly { minCol: number; maxCol: number }[] = [
  { minCol: 434, maxCol: 463 }, // Ashbound Captain arena
  { minCol: 534, maxCol: 573 }, // Crypt Warden boss sanctum
  { minCol: 574, maxCol: 617 }, // Vaelkor Ashen Sanctum
  { minCol: 878, maxCol: 917 }, // Rootbound Saint Heart-Root Arena
];

export function isColInsideBossArena(col: number): boolean {
  return BOSS_ARENA_TILE_BOUNDS.some((b) => col >= b.minCol && col <= b.maxCol);
}

export function findSafeRespawnShardPosition(
  map: TileMapData,
  originX: number,
  originY: number,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number } {
  const ts = map.tileSize;
  const startCol = clamp(Math.floor(originX / ts), 1, map.width - 2);
  const startRow = clamp(Math.floor(originY / ts), 2, map.height - 2);

  const isSafeStandTile = (tx: number, ty: number): boolean => {
    if (tx <= 0 || tx >= map.width - 1 || ty < 2 || ty >= map.height - 1) return false;
    if (isColInsideBossArena(tx)) return false;

    const ground = getTileAt(map, tx, ty);
    if (!isSolidTile(ground) && !isOneWayTile(ground)) return false;

    const bodyLower = getTileAt(map, tx, ty - 1);
    const bodyUpper = getTileAt(map, tx, ty - 2);
    if (isSolidTile(bodyLower) || isSolidTile(bodyUpper)) return false;
    if (
      isHazardTile(ground) ||
      isPoisonTile(ground) ||
      isHazardTile(bodyLower) ||
      isPoisonTile(bodyLower) ||
      isHazardTile(bodyUpper) ||
      isPoisonTile(bodyUpper)
    ) {
      return false;
    }
    return true;
  };

  let bestCol = -1;
  let bestRow = -1;
  let bestScore = Infinity;

  const maxRadius = Math.max(startCol, map.width - startCol);
  for (let dx = 0; dx <= maxRadius; dx++) {
    if (dx * 10 >= bestScore) break;
    const cols = dx === 0 ? [startCol] : [startCol - dx, startCol + dx];
    for (const tx of cols) {
      if (tx <= 0 || tx >= map.width - 1 || isColInsideBossArena(tx)) continue;
      for (let ty = 2; ty < map.height - 1; ty++) {
        if (!isSafeStandTile(tx, ty)) continue;
        const score = dx * 10 + Math.abs(ty - startRow) * 2;
        if (score < bestScore) {
          bestScore = score;
          bestCol = tx;
          bestRow = ty;
        }
      }
    }
  }

  if (bestCol >= 0 && bestRow >= 0) {
    return {
      x: (bestCol + 0.5) * ts,
      y: bestRow * ts,
    };
  }

  return { x: fallbackX, y: fallbackY };
}



