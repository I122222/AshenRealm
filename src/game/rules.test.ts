import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBossMercyOutcome,
  applyPoisonExposure,
  applyShieldImpact,
  areAllTutorialMenusVisited,
  calculateAttackDamage,
  calculateDeathAshShardDrop,
  canUnlockSkill,
  checkParrySuccess,
  clampUiScale,
  computeEffectiveStats,
  computeHudVisibilityState,
  computeVictoryEnding,
  createFreshSaveData,
  evaluateQteSuccess,
  findSafeRespawnShardPosition,
  getBannerDuration,
  getEffectiveFlaskHeal,
  getLevelUpCost,
  getNextTutorialStep,
  getResolveTitle,
  getVendorUpgradeCost,
  isColInsideBossArena,
  parseProfileMeta,
  parseSaveData,
  recordBestiaryResolution,
  recordBestiarySighting,
  recoverDroppedAshShards,
  resolveTileCollision,
  serializeSaveData,
} from './rules';
import {
  ABILITY_CATALOG,
  BANNER_DURATIONS,
  DEFAULT_ATTRIBUTES,
  DEFAULT_SETTINGS,
  DEFAULT_SKILLS,
} from './constants';
import { buildAshenVillageMap } from './levelData';
import type { TileMapData } from './types';

test('banner durations enforce tier hierarchy, 1.6s routine toasts, and 3s teaching hints', () => {
  assert.equal(getBannerDuration('boss'), BANNER_DURATIONS.tier1Boss);
  assert.equal(getBannerDuration('milestone'), BANNER_DURATIONS.tier1Milestone);
  assert.equal(getBannerDuration('outcome'), BANNER_DURATIONS.tier2Outcome);
  assert.equal(getBannerDuration('outcome_extended'), BANNER_DURATIONS.tier2OutcomeExtended);
  assert.equal(getBannerDuration('toast'), 1.6);
  assert.equal(getBannerDuration('teaching_hint'), 3.0);
  assert.equal(BANNER_DURATIONS.resolveExpanded, 3.0);
  assert.equal(BANNER_DURATIONS.objectiveZoneHighlight, 10.0);
});

test('computeHudVisibilityState respects contextual auto-fade, 50% boss minimap dim flag, and minimalHudFade toggle', () => {
  const idle = computeHudVisibilityState({
    minimalHudFade: true,
    hp: 120,
    maxHp: 120,
    staminaActiveTimer: 0,
    hasBoss: false,
    spiritRealmActive: false,
    objectiveHighlightTimer: 0,
    resolveExpandedTimer: 0,
    hasGrappleTarget: false,
    grappleCooldown: 0,
    hasPoison: false,
    hasDroppedShards: false,
  });
  assert.equal(idle.vitalityDimmed, true);
  assert.equal(idle.staminaVisible, false);
  assert.equal(idle.objectiveMode, 'settled');
  assert.equal(idle.minimapDimmed, false);
  assert.equal(idle.resolveExpanded, false);
  assert.equal(idle.grappleVisible, false);

  const bossCombat = computeHudVisibilityState({
    minimalHudFade: true,
    hp: 120,
    maxHp: 120,
    staminaActiveTimer: 0,
    hasBoss: true,
    spiritRealmActive: false,
    objectiveHighlightTimer: 4,
    resolveExpandedTimer: 0,
    hasGrappleTarget: false,
    grappleCooldown: 0,
    hasPoison: false,
    hasDroppedShards: false,
  });
  assert.equal(bossCombat.vitalityDimmed, false);
  assert.equal(bossCombat.staminaVisible, true);
  assert.equal(bossCombat.objectiveMode, 'hidden');
  assert.equal(bossCombat.minimapDimmed, true);

  const newZoneResolveShift = computeHudVisibilityState({
    minimalHudFade: true,
    hp: 90,
    maxHp: 120,
    staminaActiveTimer: 0.8,
    hasBoss: false,
    spiritRealmActive: false,
    objectiveHighlightTimer: 9.5,
    resolveExpandedTimer: 2.5,
    hasGrappleTarget: true,
    grappleCooldown: 0,
    hasPoison: true,
    hasDroppedShards: true,
  });
  assert.equal(newZoneResolveShift.vitalityDimmed, false);
  assert.equal(newZoneResolveShift.staminaVisible, true);
  assert.equal(newZoneResolveShift.objectiveMode, 'full');
  assert.equal(newZoneResolveShift.minimapDimmed, false);
  assert.equal(newZoneResolveShift.resolveExpanded, true);
  assert.equal(newZoneResolveShift.grappleVisible, true);
  assert.equal(newZoneResolveShift.poisonVisible, true);
  assert.equal(newZoneResolveShift.remnantVisible, true);

  const fadeDisabled = computeHudVisibilityState({
    minimalHudFade: false,
    hp: 120,
    maxHp: 120,
    staminaActiveTimer: 0,
    hasBoss: true,
    spiritRealmActive: true,
    objectiveHighlightTimer: 0,
    resolveExpandedTimer: 0,
    hasGrappleTarget: false,
    grappleCooldown: 0,
    hasPoison: false,
    hasDroppedShards: false,
  });
  assert.equal(fadeDisabled.vitalityDimmed, false);
  assert.equal(fadeDisabled.staminaVisible, true);
  assert.equal(fadeDisabled.objectiveMode, 'full');
  assert.equal(fadeDisabled.minimapDimmed, false);
  assert.equal(fadeDisabled.grappleVisible, true);
});

test('save serialization persists minimalHudFade, uiScale clamping, and one-time teaching hint flags', () => {
  const save = createFreshSaveData();
  assert.equal(save.settings.minimalHudFade, true);
  assert.equal(save.settings.uiScale, 1.0);
  assert.equal(save.poisonHintSeen, false);
  assert.equal(save.grappleHintSeen, false);
  assert.equal(save.guardBreakHintSeen, false);

  save.settings.minimalHudFade = false;
  save.settings.uiScale = 1.15;
  save.poisonHintSeen = true;
  save.grappleHintSeen = true;
  save.guardBreakHintSeen = true;

  const restored = parseSaveData(serializeSaveData(save));
  assert.ok(restored);
  assert.equal(restored.settings.minimalHudFade, false);
  assert.equal(restored.settings.uiScale, 1.15);
  assert.equal(restored.poisonHintSeen, true);
  assert.equal(restored.grappleHintSeen, true);
  assert.equal(restored.guardBreakHintSeen, true);

  assert.equal(clampUiScale(undefined), 1.0);
  assert.equal(clampUiScale(0.5), 0.85);
  assert.equal(clampUiScale(1.8), 1.25);
  assert.equal(clampUiScale(1.12), 1.1);
  assert.equal(DEFAULT_SETTINGS.uiScale, 1.0);
});

test('skipTutorialPreferred skips Awakening movement only and leaves Section 16 contextual teaching beats active', () => {
  const meta = parseProfileMeta(JSON.stringify({ tutorialCompletedOnce: true, skipTutorialPreferred: true }));
  const save = createFreshSaveData(undefined, meta);

  assert.equal(save.tutorialCompleted, true);
  assert.equal(save.tutorialStep, 'complete');
  assert.equal(save.awakeningGateOpen, true);
  assert.equal(save.lastShrineId, 'village_shrine');

  // Section 16 contextual teaching beats always start armed
  assert.equal(save.sanctumPreludeSeen, false);
  assert.equal(save.heartRootDrillSeen, false);
  assert.equal(save.guardBreakHintSeen, false);
  assert.equal(save.poisonHintSeen, false);
  assert.equal(save.grappleHintSeen, false);
});

test('findSafeRespawnShardPosition never drops shards inside boss arenas, hazards, poison, or pits', () => {
  const { map } = buildAshenVillageMap();

  // Captain arena (cols 434..463) -> relocates outside arena onto solid safe ground
  const captainOriginX = 450 * map.tileSize;
  const captainDrop = findSafeRespawnShardPosition(map, captainOriginX, 20 * map.tileSize, 180 * map.tileSize, 20 * map.tileSize);
  const captainCol = Math.floor(captainDrop.x / map.tileSize);
  assert.equal(isColInsideBossArena(captainCol), false);

  // Vaelkor Sanctum arena (cols 574..617)
  const vaelkorDrop = findSafeRespawnShardPosition(map, 600 * map.tileSize, 20 * map.tileSize, 180 * map.tileSize, 20 * map.tileSize);
  const vaelkorCol = Math.floor(vaelkorDrop.x / map.tileSize);
  assert.equal(isColInsideBossArena(vaelkorCol), false);

  // Rootbound Saint arena (cols 878..917)
  const saintDrop = findSafeRespawnShardPosition(map, 900 * map.tileSize, 20 * map.tileSize, 675 * map.tileSize, 20 * map.tileSize);
  const saintCol = Math.floor(saintDrop.x / map.tileSize);
  assert.equal(isColInsideBossArena(saintCol), false);

  // Synthetic map with pit and poison/spikes around origin forces placement on safe tile
  const w = 12;
  const h = 8;
  const tiles = new Array(w * h).fill(0);
  for (let x = 0; x < w; x++) {
    tiles[7 * w + x] = 1; // bedrock
  }
  tiles[6 * w + 2] = 1; // safe ground at col 2
  tiles[6 * w + 5] = 4; // hazard at origin col 5
  tiles[6 * w + 6] = 6; // poison at col 6
  tiles[7 * w + 7] = 0; // pit at col 7
  const syntheticMap: TileMapData = { width: w, height: h, tileSize: 32, tiles };

  const safeDrop = findSafeRespawnShardPosition(syntheticMap, 5.5 * 32, 5 * 32, 2.5 * 32, 6 * 32);
  const safeCol = Math.floor(safeDrop.x / 32);
  const safeRow = Math.floor(safeDrop.y / 32);
  assert.notEqual(safeCol, 5);
  assert.notEqual(safeCol, 6);
  assert.notEqual(safeCol, 7);
  assert.equal(syntheticMap.tiles[safeRow * w + safeCol], 1);
});

test('Spirit and Wrath ability catalog entries disambiguate separate resource pools', () => {
  const spiritBolt = ABILITY_CATALOG.find((a) => a.id === 'spirit_bolt');
  const judgement = ABILITY_CATALOG.find((a) => a.id === 'celestial_wrath');
  const grapple = ABILITY_CATALOG.find((a) => a.id === 'spirit_grapple');
  assert.ok(spiritBolt?.costLabel.includes('Spirit'));
  assert.ok(judgement?.costLabel.includes('Wrath'));
  assert.ok(grapple?.costLabel.includes('Spirit'));
});

test('combat stats, damage, parry window, poison resistance, and shield impact rules behave accurately', () => {
  const baseStats = computeEffectiveStats(
    'vanguard',
    DEFAULT_ATTRIBUTES,
    DEFAULT_SKILLS,
    'ashen_blade',
    'guardian_cloak',
    null
  );
  assert.equal(baseStats.maxHp, 135);

  const dmg = calculateAttackDamage({
    baseDamage: 24,
    attackMultiplier: 1.5,
    critRoll: 0.99,
    critChance: 0.1,
    critMultiplier: 1.65,
    targetDefense: 5,
    targetStunned: true,
    isPlayerAttacking: true,
  });
  assert.equal(dmg.isCrit, false);
  assert.equal(dmg.damage, Math.round(24 * 1.5 * 1.45 - 5 * 0.6));

  assert.equal(checkParrySuccess(0.12, baseStats.parryWindow, true), true);
  assert.equal(checkParrySuccess(0.12, baseStats.parryWindow, false), false);

  const poisonHit = applyPoisonExposure(50, false, 40, 0.5);
  assert.equal(poisonHit.buildup, 70);
  assert.equal(poisonHit.poisoned, false);
  assert.equal(getEffectiveFlaskHeal(60, true), 36);

  const crack1 = applyShieldImpact(0, 0, true, false);
  assert.equal(crack1.justCracked, true);
  assert.equal(crack1.showFirstCrackHint, true);
  assert.equal(crack1.triggeredStagger, false);

  const crack2 = applyShieldImpact(crack1.shieldCracks, crack1.poiseHits, true, true);
  assert.equal(crack2.triggeredStagger, true);
});

test('mercy outcomes, resolve titles, shard drop/recovery, vendor gates, and victory endings', () => {
  assert.equal(getResolveTitle(75).label, 'Merciful Light');
  assert.equal(getResolveTitle(50).label, 'Steadfast Sentinel');
  assert.equal(getResolveTitle(20).label, 'Ashen Usurper');

  const capSpare = applyBossMercyOutcome('captain', 'spared');
  assert.equal(capSpare.resolveDelta, 15);
  assert.equal(capSpare.absorbedAbility, null);

  const drop = calculateDeathAshShardDrop(250, null, 320, 640, 'courtyard');
  assert.equal(drop.nextAshShards, 0);
  assert.equal(drop.droppedShards?.amount, 250);

  const rec = recoverDroppedAshShards(30, drop.droppedShards);
  assert.equal(rec.ashShards, 280);
  assert.equal(rec.droppedShards, null);

  const lockedTier = getVendorUpgradeCost('weaponTemper', 2, false);
  assert.equal(lockedTier.lockedBySeal, true);
  const unlockedTier = getVendorUpgradeCost('weaponTemper', 2, true);
  assert.equal(unlockedTier.lockedBySeal, false);

  assert.equal(getLevelUpCost(1), 60);
  assert.equal(canUnlockSkill('keen_edge', DEFAULT_SKILLS, 500).ok, true);

  const save = createFreshSaveData();
  save.resolve = 72;
  save.bossOutcomes.vaelkor = 'spared';
  assert.equal(computeVictoryEnding(save).endingId, 'merciful_dawn');

  assert.equal(evaluateQteSuccess('timing', 0.6, 0.45, 0.85, true), true);
  assert.equal(evaluateQteSuccess('timing', 0.2, 0.45, 0.85, true), false);

  assert.equal(getNextTutorialStep('intro'), 'move_run');
  assert.equal(
    areAllTutorialMenusVisited({
      inventory: true,
      skills: true,
      map: true,
      quests: true,
      pause: true,
    }),
    true
  );

  recordBestiarySighting(save, 'hollow');
  assert.equal(recordBestiaryResolution(save, 'hollow'), true);
});

test('tile collision resolves solid floor grounding', () => {
  const { map, playerSpawn } = buildAshenVillageMap();
  const res = resolveTileCollision(map, { x: playerSpawn.x, y: playerSpawn.y - 4, w: 28, h: 48 }, 0, 200, 0.1);
  assert.equal(res.grounded, true);
  assert.equal(res.vy, 0);
});
