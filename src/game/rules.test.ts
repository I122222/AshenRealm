import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBossMercyOutcome,
  areAllTutorialMenusVisited,
  calculateAttackDamage,
  calculateDeathAshShardDrop,
  canUnlockSkill,
  checkParrySuccess,
  computeEffectiveStats,
  computeVictoryEnding,
  countTutorialMenusVisited,
  createFreshSaveData,
  evaluateQteSuccess,
  getLevelUpCost,
  getMainObjective,
  getNextTutorialStep,
  getResolveTitle,
  getVendorUpgradeCost,
  isTutorialStepAtOrPast,
  parseProfileMeta,
  parseSaveData,
  recoverDroppedAshShards,
  resolveTileCollision,
  serializeProfileMeta,
  serializeSaveData,
  tickStatusEffects,
} from './rules';
import { DEFAULT_CHARACTER, DEFAULT_SKILLS, DEFAULT_TUTORIAL_MENUS, DEFAULT_UPGRADES } from './constants';
import type { TileMapData } from './types';

test('origin, skill tree, upgrades, and absorbed abilities scale effective stats deterministically', () => {
  const baseStats = computeEffectiveStats(
    'vanguard',
    { vitality: 1, strength: 1, endurance: 1 },
    { ...DEFAULT_SKILLS },
    'ashen_blade',
    'guardian_cloak',
    null
  );
  assert.equal(baseStats.maxHp, 135);
  assert.equal(baseStats.maxFlasks, 3);
  assert.equal(baseStats.baseDamage, 20);

  const upgradedStats = computeEffectiveStats(
    'shadowblade',
    { vitality: 3, strength: 4, endurance: 2 },
    {
      ...DEFAULT_SKILLS,
      keen_edge: 2,
      ember_flask: 2,
      iron_parry: 1,
      cinder_brand: 1,
    },
    'cinder_edge',
    'warden_plate',
    'sunlit_relic',
    { weaponTemper: 2, armorTemper: 1, flaskPotency: 1, flaskCapacity: 1 },
    ['captain_cleave', 'warden_bulwark']
  );
  assert.equal(upgradedStats.maxFlasks, 6);
  assert.equal(upgradedStats.flaskHealAmount, 96);
  assert.ok(upgradedStats.baseDamage > baseStats.baseDamage);
  assert.ok(upgradedStats.parryWindow > baseStats.parryWindow);
  assert.equal(upgradedStats.burnDuration, 3.0);
  assert.ok(upgradedStats.defense > baseStats.defense);
});

test('skill unlock validation checks Ash Shard balance and max rank', () => {
  const ranks = { ...DEFAULT_SKILLS, keen_edge: 2 };
  const affordable = canUnlockSkill('keen_edge', ranks, 300);
  assert.equal(affordable.ok, true);
  assert.equal(affordable.cost, 220);

  const broke = canUnlockSkill('keen_edge', ranks, 100);
  assert.equal(broke.ok, false);

  const maxed = canUnlockSkill('keen_edge', { ...ranks, keen_edge: 3 }, 999);
  assert.equal(maxed.ok, false);
  assert.equal(maxed.cost, null);
  assert.ok(getLevelUpCost(2) > getLevelUpCost(1));
});

test('combat damage handles critical hits, stun multiplier, and parry windows', () => {
  const normal = calculateAttackDamage({
    baseDamage: 20,
    attackMultiplier: 1.0,
    critRoll: 0.9,
    critChance: 0.1,
    critMultiplier: 1.65,
    isPlayerAttacking: true,
  });
  assert.equal(normal.isCrit, false);
  assert.equal(normal.damage, 20);

  const critStun = calculateAttackDamage({
    baseDamage: 20,
    attackMultiplier: 1.0,
    critRoll: 0.01,
    critChance: 0.1,
    critMultiplier: 1.65,
    targetStunned: true,
    isPlayerAttacking: true,
  });
  assert.equal(critStun.isCrit, true);
  assert.equal(critStun.damage, Math.round(20 * 1.65 * 1.45));

  assert.equal(checkParrySuccess(0.12, 0.22, true), true);
  assert.equal(checkParrySuccess(0.28, 0.22, true), false);
  assert.equal(checkParrySuccess(0.12, 0.22, false), false);
});

test('status effects tick burn damage and expire cleanly', () => {
  const step1 = tickStatusEffects([{ type: 'burn', remaining: 1.2, tickTimer: 0.3, potency: 5 }], 0.3);
  assert.equal(step1.damageDealt, 5);
  assert.equal(step1.nextEffects.length, 1);

  const step2 = tickStatusEffects(step1.nextEffects, 1.0);
  assert.equal(step2.nextEffects.length, 0);
});

test('tile collision resolves solid ground, walls, and one-way platforms', () => {
  const map: TileMapData = {
    width: 10,
    height: 10,
    tileSize: 32,
    tiles: new Array(100).fill(0),
  };
  for (let x = 0; x < 10; x++) map.tiles[8 * 10 + x] = 1;
  map.tiles[7 * 10 + 5] = 1;
  map.tiles[5 * 10 + 2] = 2;
  map.tiles[5 * 10 + 3] = 2;

  const landRes = resolveTileCollision(
    map,
    { x: 64, y: 8 * 32 - 44, w: 24, h: 40 },
    0,
    200,
    0.05
  );
  assert.equal(landRes.grounded, true);
  assert.equal(landRes.y, 8 * 32 - 40);
  assert.equal(landRes.vy, 0);

  const wallRes = resolveTileCollision(
    map,
    { x: 5 * 32 - 26, y: 7 * 32 - 10, w: 24, h: 40 },
    200,
    0,
    0.05
  );
  assert.equal(wallRes.onWallRight, true);
  assert.equal(wallRes.x, 5 * 32 - 24);

  const passUp = resolveTileCollision(
    map,
    { x: 70, y: 5 * 32 + 10, w: 24, h: 40 },
    0,
    -300,
    0.05
  );
  assert.equal(passUp.hitCeiling, false);
  assert.ok(passUp.y < 5 * 32 + 10);

  const landPlat = resolveTileCollision(
    map,
    { x: 70, y: 5 * 32 - 42, w: 24, h: 40 },
    0,
    200,
    0.05
  );
  assert.equal(landPlat.grounded, true);
  assert.equal(landPlat.y, 5 * 32 - 40);
});

test('save data serialization round-trips, migrates legacy souls field, and rejects malformed JSON', () => {
  const save = createFreshSaveData();
  save.ashShards = 420;
  save.level = 4;
  save.skills.keen_edge = 2;
  save.upgrades = { ...DEFAULT_UPGRADES, weaponTemper: 2 };
  const raw = serializeSaveData(save);
  const restored = parseSaveData(raw);
  assert.ok(restored);
  assert.equal(restored.ashShards, 420);
  assert.equal(restored.level, 4);
  assert.equal(restored.skills.keen_edge, 2);
  assert.equal(restored.upgrades.weaponTemper, 2);

  // Legacy migration
  const legacyRaw = JSON.stringify({ version: 1, souls: 315 });
  const legacyRestored = parseSaveData(legacyRaw);
  assert.ok(legacyRestored);
  assert.equal(legacyRestored.ashShards, 315);

  assert.equal(parseSaveData('not json'), null);
  assert.equal(parseSaveData('{"version":99}'), null);
});

test('Ash Shards drop on death and recover cleanly without losing existing drop at zero', () => {
  const firstDeath = calculateDeathAshShardDrop(340, null, 1200, 700, 'burning_homes');
  assert.equal(firstDeath.nextAshShards, 0);
  assert.deepEqual(firstDeath.droppedShards, {
    amount: 340,
    x: 1200,
    y: 700,
    roomId: 'burning_homes',
  });

  // Dying again with 0 shards preserves unrecovered remnant
  const secondDeath = calculateDeathAshShardDrop(0, firstDeath.droppedShards, 900, 700, 'courtyard');
  assert.deepEqual(secondDeath.droppedShards, firstDeath.droppedShards);

  const recovered = recoverDroppedAshShards(50, secondDeath.droppedShards);
  assert.equal(recovered.ashShards, 390);
  assert.equal(recovered.recoveredAmount, 340);
  assert.equal(recovered.droppedShards, null);
});

test('Resolve, Sparable boss outcomes, QTE evaluation, vendor gating, and endings work cleanly', () => {
  const spareCap = applyBossMercyOutcome('captain', 'spared');
  assert.ok(spareCap.resolveDelta > 0);
  assert.ok(spareCap.unlockedItems.includes('captains_signet'));

  const absorbWarden = applyBossMercyOutcome('warden', 'absorbed');
  assert.ok(absorbWarden.resolveDelta < 0);
  assert.equal(absorbWarden.absorbedAbility, 'warden_bulwark');

  assert.equal(getResolveTitle(80).tone, 'mercy');
  assert.equal(getResolveTitle(50).tone, 'balanced');
  assert.equal(getResolveTitle(20).tone, 'ash');

  assert.equal(evaluateQteSuccess('timing', 0.55, 0.42, 0.68, true), true);
  assert.equal(evaluateQteSuccess('timing', 0.2, 0.42, 0.68, true), false);
  assert.equal(evaluateQteSuccess('mash', 0.96, 0, 1, true), true);

  const lockedTier = getVendorUpgradeCost('weaponTemper', 2, false);
  assert.equal(lockedTier.lockedBySeal, true);
  const unlockedTier = getVendorUpgradeCost('weaponTemper', 2, true);
  assert.equal(unlockedTier.lockedBySeal, false);
  assert.equal(unlockedTier.cost, 260);

  const save = createFreshSaveData();
  save.tutorialCompleted = true;
  save.mainStage = 'find_crypt_key';
  assert.match(getMainObjective(save), /Ashbound Captain/i);

  save.resolve = 72;
  save.bossOutcomes.vaelkor = 'spared';
  assert.equal(computeVictoryEnding(save).endingId, 'merciful_dawn');
  save.bossOutcomes.vaelkor = 'absorbed';
  assert.equal(computeVictoryEnding(save).endingId, 'ashen_usurper');
});

test('tutorial progression helpers, menu checklist, and skip-tutorial unlock gating work cleanly', () => {
  assert.equal(isTutorialStepAtOrPast('dodge_sweep', 'light_combo'), true);
  assert.equal(isTutorialStepAtOrPast('move_run', 'wall_jump'), false);
  assert.equal(getNextTutorialStep('intro'), 'move_run');
  assert.equal(getNextTutorialStep('final_skirmish'), 'complete');

  const partial = { ...DEFAULT_TUTORIAL_MENUS, inventory: true, map: true };
  assert.equal(countTutorialMenusVisited(partial), 2);
  assert.equal(areAllTutorialMenusVisited(partial), false);

  const allVisited = { inventory: true, skills: true, map: true, quests: true, pause: true };
  assert.equal(countTutorialMenusVisited(allVisited), 5);
  assert.equal(areAllTutorialMenusVisited(allVisited), true);

  const lockedMeta = parseProfileMeta(
    serializeProfileMeta({ tutorialCompletedOnce: false, skipTutorialPreferred: true })
  );
  assert.equal(lockedMeta.skipTutorialPreferred, false);
  const freshLocked = createFreshSaveData(DEFAULT_CHARACTER, lockedMeta);
  assert.equal(freshLocked.tutorialCompleted, false);
  assert.equal(freshLocked.tutorialStep, 'intro');

  const unlockedMeta = parseProfileMeta(
    serializeProfileMeta({ tutorialCompletedOnce: true, skipTutorialPreferred: true })
  );
  assert.equal(unlockedMeta.tutorialCompletedOnce, true);
  assert.equal(unlockedMeta.skipTutorialPreferred, true);
  const freshSkipped = createFreshSaveData(DEFAULT_CHARACTER, unlockedMeta);
  assert.equal(freshSkipped.tutorialCompleted, true);
  assert.equal(freshSkipped.tutorialStep, 'complete');
  assert.equal(freshSkipped.awakeningGateOpen, true);
});

test('resolveTileCollision opens extraOpenCols gates when unlocked', () => {
  const map: TileMapData = {
    width: 12,
    height: 24,
    tileSize: 32,
    tiles: new Array(12 * 24).fill(0),
  };
  for (let x = 0; x < 12; x++) map.tiles[22 * 12 + x] = 1;
  for (let y = 14; y <= 21; y++) map.tiles[y * 12 + 6] = 3;

  const blocked = resolveTileCollision(
    map,
    { x: 6 * 32 - 26, y: 20 * 32, w: 22, h: 42 },
    200,
    0,
    0.05,
    false,
    false,
    -1,
    []
  );
  assert.equal(blocked.onWallRight, true);

  const opened = resolveTileCollision(
    map,
    { x: 6 * 32 - 26, y: 20 * 32, w: 22, h: 42 },
    200,
    0,
    0.05,
    false,
    false,
    -1,
    [6]
  );
  assert.equal(opened.onWallRight, false);
  assert.ok(opened.x > 6 * 32 - 24);

  const floorUnderGate = resolveTileCollision(
    map,
    { x: 6 * 32 + 4, y: 22 * 32 - 44, w: 22, h: 42 },
    0,
    240,
    0.05,
    false,
    false,
    -1,
    [6]
  );
  assert.equal(floorUnderGate.grounded, true);
  assert.equal(floorUnderGate.y, 22 * 32 - 42);
});

import {
  applyPoisonExposure,
  applyShieldImpact,
  formatKeyLabel,
  getBestiaryStage,
  getEffectiveFlaskHeal,
  isLowHpMercyThreshold,
  recordBestiaryResolution,
  recordBestiarySighting,
  selectBestGrappleTarget,
} from './rules';

test('poison exposure scales with poison resistance and reduces flask potency when poisoned', () => {
  const noResist = applyPoisonExposure(0, false, 60, 0);
  assert.equal(noResist.buildup, 60);
  assert.equal(noResist.poisoned, false);

  const triggered = applyPoisonExposure(noResist.buildup, false, 50, 0);
  assert.equal(triggered.buildup, 100);
  assert.equal(triggered.poisoned, true);
  assert.equal(triggered.justTriggered, true);

  const highResist = applyPoisonExposure(0, false, 60, 0.5);
  assert.equal(highResist.buildup, 30);

  assert.equal(getEffectiveFlaskHeal(100, false), 100);
  assert.equal(getEffectiveFlaskHeal(100, true), 60);
});

test('Thorn Sentinel shield crack fires hint once and escalates to stagger', () => {
  const first = applyShieldImpact(0, 0, true, false);
  assert.equal(first.shieldCracks, 1);
  assert.equal(first.showFirstCrackHint, true);
  assert.equal(first.triggeredStagger, false);

  const second = applyShieldImpact(first.shieldCracks, first.poiseHits, true, true);
  assert.equal(second.showFirstCrackHint, false);
  assert.equal(second.triggeredStagger, true);
  assert.equal(second.shieldCracks, 3);
});

test('Spirit Grapple target selection, skill scaling, and dynamic keybind labels work cleanly', () => {
  const target = selectBestGrappleTarget(100, 400, 1, 295, [
    { id: 'far', x: 500, y: 400, kind: 'anchor', label: 'Far Anchor' },
    { id: 'behind', x: 40, y: 380, kind: 'anchor', label: 'Behind Anchor' },
    { id: 'ahead', x: 240, y: 340, kind: 'anchor', label: 'Ahead Anchor' },
  ]);
  assert.equal(target?.id, 'ahead');

  const baseStats = computeEffectiveStats(
    'vanguard',
    { vitality: 1, strength: 1, endurance: 1 },
    { ...DEFAULT_SKILLS },
    'ashen_blade',
    'guardian_cloak',
    null
  );
  const tetheredStats = computeEffectiveStats(
    'vanguard',
    { vitality: 1, strength: 1, endurance: 1 },
    { ...DEFAULT_SKILLS, spirit_tether: 2, mire_ward: 2 },
    'briarthorn_sabre',
    'mossguard_mantle',
    'glowcap_charm'
  );
  assert.equal(tetheredStats.grappleReach, baseStats.grappleReach + 90);
  assert.ok(tetheredStats.grappleCooldown < baseStats.grappleCooldown);
  assert.ok(tetheredStats.poisonResist > 0.7);
  assert.equal(formatKeyLabel('KeyG'), 'G');
  assert.equal(formatKeyLabel('ShiftLeft'), 'Shift');
});

test('Bestiary staged reveal progresses sighting -> kill/resolution, and <15% Captain mercy threshold works', () => {
  const save = createFreshSaveData();
  assert.equal(getBestiaryStage(save, 'thorn_sentinel'), 'unknown');

  assert.equal(recordBestiarySighting(save, 'thorn_sentinel'), true);
  assert.equal(recordBestiarySighting(save, 'thorn_sentinel'), false);
  assert.equal(getBestiaryStage(save, 'thorn_sentinel'), 'seen');

  assert.equal(recordBestiaryResolution(save, 'thorn_sentinel'), true);
  assert.equal(getBestiaryStage(save, 'thorn_sentinel'), 'complete');
  assert.equal(save.bestiaryKills.thorn_sentinel, 1);

  assert.equal(isLowHpMercyThreshold(38, 260), true);
  assert.equal(isLowHpMercyThreshold(40, 260), false);
  assert.equal(isLowHpMercyThreshold(0, 260), false);

  const purify = applyBossMercyOutcome('saint', 'spared');
  assert.equal(purify.heartRootChoice, 'purified');
  assert.ok(purify.resolveDelta > 0);
  const claim = applyBossMercyOutcome('saint', 'absorbed');
  assert.equal(claim.heartRootChoice, 'claimed');
  assert.equal(claim.absorbedAbility, 'saint_roots');
});

test('legacy save with Vaelkor defeated migrates cleanly without gating village north gate or drill', () => {
  const legacyVaelkorRaw = JSON.stringify({
    version: 1,
    ashShards: 820,
    mainStage: 'complete',
    defeatedBosses: ['captain_miniboss', 'warden_miniboss', 'boss_vaelkor'],
    bossOutcomes: { vaelkor: 'spared' },
  });
  const migrated = parseSaveData(legacyVaelkorRaw);
  assert.ok(migrated);
  assert.equal(migrated.villageNorthGateOpen, true);
  assert.equal(migrated.sanctumPreludeSeen, true);
  assert.equal(migrated.heartRootDrillSeen, false);
  assert.equal(migrated.mainStage, 'return_village_forest');
  assert.equal(migrated.settings.keyBindings.grapple, 'KeyG');
  assert.equal(migrated.settings.keyBindings.antidote, 'KeyC');
});

