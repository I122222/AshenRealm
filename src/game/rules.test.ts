import {
  computeHudVisibilityState,
  getBannerDuration,
} from './rules';
import { BANNER_DURATIONS } from './constants';

test('banner durations enforce tier hierarchy and 3s teaching hints', () => {
  assert.equal(getBannerDuration('boss'), BANNER_DURATIONS.tier1Boss);
  assert.equal(getBannerDuration('milestone'), BANNER_DURATIONS.tier1Milestone);
  assert.equal(getBannerDuration('outcome'), BANNER_DURATIONS.tier2Outcome);
  assert.equal(getBannerDuration('outcome_extended'), BANNER_DURATIONS.tier2OutcomeExtended);
  assert.equal(getBannerDuration('toast'), 1.6);
  assert.equal(getBannerDuration('teaching_hint'), 3.0);
  assert.equal(BANNER_DURATIONS.resolveExpanded, 3.0);
  assert.equal(BANNER_DURATIONS.objectiveZoneHighlight, 10.0);
});

test('computeHudVisibilityState respects contextual auto-fade and minimalHudFade toggle', () => {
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
  assert.equal(idle.resolveExpanded, false);
  assert.equal(idle.grappleVisible, false);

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
  assert.equal(newZoneResolveShift.resolveExpanded, true);
  assert.equal(newZoneResolveShift.grappleVisible, true);
  assert.equal(newZoneResolveShift.poisonVisible, true);
  assert.equal(newZoneResolveShift.remnantVisible, true);

  const fadeDisabled = computeHudVisibilityState({
    minimalHudFade: false,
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
  assert.equal(fadeDisabled.vitalityDimmed, false);
  assert.equal(fadeDisabled.staminaVisible, true);
  assert.equal(fadeDisabled.objectiveMode, 'full');
  assert.equal(fadeDisabled.minimapDimmed, false);
  assert.equal(fadeDisabled.grappleVisible, true);
});

test('save serialization persists minimalHudFade and one-time teaching hint flags', () => {
  const save = createFreshSaveData();
  assert.equal(save.settings.minimalHudFade, true);
  assert.equal(save.poisonHintSeen, false);
  assert.equal(save.grappleHintSeen, false);

  save.settings.minimalHudFade = false;
  save.poisonHintSeen = true;
  save.grappleHintSeen = true;

  const restored = parseSaveData(serializeSaveData(save));
  assert.ok(restored);
  assert.equal(restored.settings.minimalHudFade, false);
  assert.equal(restored.poisonHintSeen, true);
  assert.equal(restored.grappleHintSeen, true);
});
