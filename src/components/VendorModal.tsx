import React from 'react';
import { FlaskConical, Flame, Hammer, HeartPulse, Lock, Shield, Sparkles, Sword, X } from 'lucide-react';
import { VENDOR_COSTS } from '../game/constants';
import { formatKeyLabel, getVendorUpgradeCost } from '../game/rules';
import type { SaveDataV1 } from '../game/types';

interface VendorModalProps {
  vendor: 'blacksmith' | 'herbalist';
  save: SaveDataV1;
  onPurchase: (
    action:
      | 'weaponTemper'
      | 'armorTemper'
      | 'flaskPotency'
      | 'flaskCapacity'
      | 'tonicBrew'
      | 'antidoteDraught'
      | 'buySunforged'
      | 'buyForgeguard'
  ) => void;
  onClose: () => void;
}

export const VendorModal: React.FC<VendorModalProps> = ({
  vendor,
  save,
  onPurchase,
  onClose,
}) => {
  const isBlacksmith = vendor === 'blacksmith';
  const lowResolve = save.resolve < 30;

  const weaponCheck = getVendorUpgradeCost(
    'weaponTemper',
    save.upgrades.weaponTemper,
    save.hasVillageSeal
  );
  const armorCheck = getVendorUpgradeCost(
    'armorTemper',
    save.upgrades.armorTemper,
    save.hasVillageSeal
  );
  const potencyCheck = getVendorUpgradeCost(
    'flaskPotency',
    save.upgrades.flaskPotency,
    save.hasVillageSeal
  );
  const capCheck = getVendorUpgradeCost(
    'flaskCapacity',
    save.upgrades.flaskCapacity,
    save.hasVillageSeal
  );

  const hasSunforged = save.unlockedItemIds.includes('sunforged_claymore');
  const hasForgeguard = save.unlockedItemIds.includes('iron_bastion_plate');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b0c10]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isBlacksmith ? 'Blacksmith Torin Forge' : 'Herbalist Mira Apothecary'}
    >
      <div className="w-full max-w-2xl rounded border border-amber-700/60 bg-[#12141c] p-6 md:p-7 shadow-2xl">
        <div className="flex items-start justify-between border-b border-stone-800 pb-4 mb-5">
          <div className="flex items-center gap-3">
            {isBlacksmith ? (
              <Hammer className="h-6 w-6 text-amber-400" aria-hidden="true" />
            ) : (
              <HeartPulse className="h-6 w-6 text-emerald-400" aria-hidden="true" />
            )}
            <div>
              <h2 className="font-display text-xl md:text-2xl font-bold text-stone-100">
                {isBlacksmith ? 'Blacksmith Torin' : 'Herbalist Mira'}
              </h2>
              <p className="text-xs text-stone-400">
                {isBlacksmith
                  ? save.hasVillageSeal
                    ? '“The Village Seal turns the old bellows hot again. Masterwork steel is open to you.”'
                    : '“Bring Ash Shards and I will temper your steel. Recover the Village Seal for masterwork arms.”'
                  : save.miraForestWarned || save.villageNorthGateOpen
                  ? '“The northern pines breathe rot now. Never step into the Blighted Mire without Antidote Draughts.”'
                  : lowResolve
                  ? '“The ash clings cold around your aura… take these draughts, guardian, and tread carefully.”'
                  : save.hasVillageSeal
                  ? '“With the Village Seal returned, I can distill stronger ember draughts for the Sanctum.”'
                  : '“I gather pale moss from the village square. Let me mend your flasks and brew Ash Tonics.”'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-nums text-xs font-semibold text-amber-300">
              {save.ashShards} Ash Shards
            </span>
            <button
              type="button"
              aria-label="Close Vendor"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded border border-stone-700 bg-stone-900 text-stone-300 hover:border-amber-500 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {isBlacksmith ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Weapon Temper */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <Sword className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      Temper Weapon
                    </span>
                    <span className="font-mono-nums text-amber-300">
                      Tier {save.upgrades.weaponTemper}/3
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    +5 Base Attack Power per tier across all equipped blades.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    weaponCheck.cost === null ||
                    weaponCheck.lockedBySeal ||
                    save.ashShards < weaponCheck.cost
                  }
                  onClick={() => onPurchase('weaponTemper')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    weaponCheck.cost === null
                      ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                      : weaponCheck.lockedBySeal
                      ? 'border-stone-800 bg-stone-900 text-stone-400 cursor-not-allowed'
                      : save.ashShards >= weaponCheck.cost
                      ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {weaponCheck.cost === null
                    ? 'Max Tempered'
                    : weaponCheck.lockedBySeal
                    ? 'Requires Village Seal'
                    : `Temper (${weaponCheck.cost} Ash Shards)`}
                </button>
              </div>

              {/* Armor Temper */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <Shield className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      Reinforce Armor
                    </span>
                    <span className="font-mono-nums text-amber-300">
                      Tier {save.upgrades.armorTemper}/3
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    +12 Max Vitality and +3 Defense per tier.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    armorCheck.cost === null ||
                    armorCheck.lockedBySeal ||
                    save.ashShards < armorCheck.cost
                  }
                  onClick={() => onPurchase('armorTemper')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    armorCheck.cost === null
                      ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                      : armorCheck.lockedBySeal
                      ? 'border-stone-800 bg-stone-900 text-stone-400 cursor-not-allowed'
                      : save.ashShards >= armorCheck.cost
                      ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {armorCheck.cost === null
                    ? 'Max Reinforced'
                    : armorCheck.lockedBySeal
                    ? 'Requires Village Seal'
                    : `Reinforce (${armorCheck.cost} Ash Shards)`}
                </button>
              </div>
            </div>

            {/* Masterwork Village Seal Stock */}
            <div className="border-t border-stone-800 pt-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                  Village Seal Masterworks
                </h3>
                {!save.hasVillageSeal && (
                  <span className="flex items-center gap-1 text-[11px] text-amber-400">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Unlocks after reclaiming Village Seal
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded border border-stone-800 bg-[#0d0f15] p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="text-sm font-semibold text-stone-100">Sunforged Claymore</div>
                    <p className="text-xs text-stone-400 mt-0.5">
                      +14 Attack Power &amp; ember spark on heavy strikes.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      !save.hasVillageSeal ||
                      hasSunforged ||
                      save.ashShards < VENDOR_COSTS.sunforgedClaymore
                    }
                    onClick={() => onPurchase('buySunforged')}
                    className={`w-full rounded border py-1.5 text-xs font-semibold ${
                      hasSunforged
                        ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                        : save.hasVillageSeal && save.ashShards >= VENDOR_COSTS.sunforgedClaymore
                        ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                        : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {hasSunforged
                      ? 'Forged & Unlocked'
                      : `Forge (${VENDOR_COSTS.sunforgedClaymore} Ash Shards)`}
                  </button>
                </div>

                <div className="rounded border border-stone-800 bg-[#0d0f15] p-3.5 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="text-sm font-semibold text-stone-100">Forgeguard Cuirass</div>
                    <p className="text-xs text-stone-400 mt-0.5">
                      +9 Defense &amp; +35 Max Vitality against Vaelkor.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={
                      !save.hasVillageSeal ||
                      hasForgeguard ||
                      save.ashShards < VENDOR_COSTS.ironBastionPlate
                    }
                    onClick={() => onPurchase('buyForgeguard')}
                    className={`w-full rounded border py-1.5 text-xs font-semibold ${
                      hasForgeguard
                        ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                        : save.hasVillageSeal && save.ashShards >= VENDOR_COSTS.ironBastionPlate
                        ? 'border-amber-500/80 bg-amber-700 text-stone-50 hover:bg-amber-600 cursor-pointer'
                        : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                    }`}
                  >
                    {hasForgeguard
                      ? 'Forged & Unlocked'
                      : `Forge (${VENDOR_COSTS.ironBastionPlate} Ash Shards)`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Flask Potency */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      Flask Potency
                    </span>
                    <span className="font-mono-nums text-emerald-300">
                      Lv.{save.upgrades.flaskPotency}/3
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    +14 HP restored per Healing Flask charge.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    potencyCheck.cost === null ||
                    potencyCheck.lockedBySeal ||
                    save.ashShards < potencyCheck.cost
                  }
                  onClick={() => onPurchase('flaskPotency')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    potencyCheck.cost === null
                      ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                      : potencyCheck.lockedBySeal
                      ? 'border-stone-800 bg-stone-900 text-stone-400 cursor-not-allowed'
                      : save.ashShards >= potencyCheck.cost
                      ? 'border-emerald-600 bg-emerald-700 text-stone-50 hover:bg-emerald-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {potencyCheck.cost === null
                    ? 'Max Potency'
                    : potencyCheck.lockedBySeal
                    ? 'Requires Village Seal'
                    : `Distill (${potencyCheck.cost} Shards)`}
                </button>
              </div>

              {/* Extra Flask Capacity */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      Extra Flasks
                    </span>
                    <span className="font-mono-nums text-emerald-300">
                      +{save.upgrades.flaskCapacity}/2
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    Carry +1 additional Healing Flask charge between shrines.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    capCheck.cost === null ||
                    capCheck.lockedBySeal ||
                    save.ashShards < capCheck.cost
                  }
                  onClick={() => onPurchase('flaskCapacity')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    capCheck.cost === null
                      ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                      : capCheck.lockedBySeal
                      ? 'border-stone-800 bg-stone-900 text-stone-400 cursor-not-allowed'
                      : save.ashShards >= capCheck.cost
                      ? 'border-emerald-600 bg-emerald-700 text-stone-50 hover:bg-emerald-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {capCheck.cost === null
                    ? 'Max Satchel'
                    : capCheck.lockedBySeal
                    ? 'Requires Village Seal'
                    : `Expand (${capCheck.cost} Shards)`}
                </button>
              </div>

              {/* Ash Tonic Brew */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <HeartPulse className="h-4 w-4 text-sky-400" aria-hidden="true" />
                      Ash Tonic [V]
                    </span>
                    <span className="font-mono-nums text-sky-300">{save.tonicCharges}/3</span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    Instant +45 HP, full Stamina &amp; cures Burn/Curse.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    save.tonicCharges >= 3 || save.ashShards < VENDOR_COSTS.tonicBrew
                  }
                  onClick={() => onPurchase('tonicBrew')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    save.tonicCharges >= 3
                      ? 'border-sky-700/50 bg-sky-950/30 text-sky-300 cursor-default'
                      : save.ashShards >= VENDOR_COSTS.tonicBrew
                      ? 'border-sky-600 bg-sky-700 text-stone-50 hover:bg-sky-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {save.tonicCharges >= 3
                    ? 'Belt Full (3/3)'
                    : `Brew (${VENDOR_COSTS.tonicBrew} Shards)`}
                </button>
              </div>

              {/* Antidote Draught */}
              <div className="rounded border border-stone-800 bg-[#0d0f15] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-semibold text-stone-100">
                      <FlaskConical className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                      Antidote Draught [{formatKeyLabel(save.settings.keyBindings.antidote)}]
                    </span>
                    <span className="font-mono-nums text-emerald-300">{save.antidoteCharges}/4</span>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-400">
                    Purges Poison &amp; resets Mire spore buildup immediately.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={
                    save.antidoteCharges >= 4 || save.ashShards < VENDOR_COSTS.antidoteDraught
                  }
                  onClick={() => onPurchase('antidoteDraught')}
                  className={`w-full rounded border py-2 text-xs font-semibold ${
                    save.antidoteCharges >= 4
                      ? 'border-emerald-700/50 bg-emerald-950/30 text-emerald-300 cursor-default'
                      : save.ashShards >= VENDOR_COSTS.antidoteDraught
                      ? 'border-emerald-600 bg-emerald-700 text-stone-50 hover:bg-emerald-600 cursor-pointer'
                      : 'border-stone-800 bg-stone-900 text-stone-500 cursor-not-allowed'
                  }`}
                >
                  {save.antidoteCharges >= 4
                    ? 'Satchel Full (4/4)'
                    : `Distill Antidote (${VENDOR_COSTS.antidoteDraught} Shards)`}
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end border-t border-stone-800 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-stone-600 bg-stone-800 px-5 py-2 text-xs font-semibold text-stone-100 hover:bg-stone-700 cursor-pointer"
          >
            Return to Village
          </button>
        </div>
      </div>
    </div>
  );
};
