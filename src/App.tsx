import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CharacterCreator } from './components/CharacterCreator';
import { DialogueModal } from './components/DialogueModal';
import { GameHud } from './components/GameHud';
import { GameMenuModal, type MenuTab } from './components/GameMenuModal';
import { OutcomeModal } from './components/OutcomeModal';
import { ShrineModal } from './components/ShrineModal';
import { TitleScreen } from './components/TitleScreen';
import { VendorModal } from './components/VendorModal';
import { DEFAULT_CHARACTER } from './game/constants';
import { AshenEngine } from './game/engine';
import { computeEffectiveStats } from './game/rules';
import type {
  CharacterConfig,
  DialoguePayload,
  HudMeterSnapshot,
  HudSnapshot,
  RunSummaryStats,
  SaveDataV1,
  ScreenMode,
} from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<AshenEngine | null>(null);

  const [screen, setScreen] = useState<ScreenMode>('title');
  const [menuTab, setMenuTab] = useState<MenuTab>('inventory');
  const [titleSettingsOpen, setTitleSettingsOpen] = useState(false);
  const [vendorMode, setVendorMode] = useState<'blacksmith' | 'herbalist' | null>(null);
  const [photoMode, setPhotoMode] = useState(false);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [save, setSave] = useState<SaveDataV1 | null>(null);
  const [dialogue, setDialogue] = useState<DialoguePayload | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummaryStats | null>(null);
  const [hasSave, setHasSave] = useState(false);
  const [debugInvincible, setDebugInvincible] = useState(false);
  const meterListenersRef = useRef<Set<(meters: HudMeterSnapshot) => void>>(new Set());
  const subscribeMeters = useCallback((listener: (meters: HudMeterSnapshot) => void) => {
    meterListenersRef.current.add(listener);
    return () => {
      meterListenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    const engine = new AshenEngine({
      onScreenChange: (next) => {
        setScreen(next);
        if (next === 'playing') {
          setTitleSettingsOpen(false);
          setVendorMode(null);
        }
      },
      onHudChange: (snapshot) => setHud(snapshot),
      onMeterTick: (meters) => {
        meterListenersRef.current.forEach((fn) => fn(meters));
      },
      onDialogue: (payload) => setDialogue(payload),
      onRunSummary: (summary) => setRunSummary(summary),
      onSaveChanged: (updated) => {
        setSave(updated);
        setHasSave(true);
      },
      onOpenMenuTab: (tab) => {
        setMenuTab(tab);
        if (tab === 'inventory' || tab === 'map') {
          engine.recordMenuVisited(tab);
        }
        engine.setScreen('menu');
      },
      onOpenVendor: (vendor) => {
        setVendorMode(vendor);
        engine.setScreen('vendor');
      },
      onPhotoModeChange: (active) => setPhotoMode(active),
    });
    engineRef.current = engine;
    setSave(engine.getSaveSnapshot());
    setHasSave(engine.hasExistingSave());

    if (canvasRef.current) {
      engine.mount(canvasRef.current);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewGame(engine.getSaveSnapshot().character);
    }

    return () => {
      engine.unmount();
      engineRef.current = null;
    };
  }, []);

  const currentSave = save;
  const stats = useMemo(
    () =>
      currentSave
        ? computeEffectiveStats(
            currentSave.character.origin,
            currentSave.attributes,
            currentSave.skills,
            currentSave.equippedWeaponId,
            currentSave.equippedArmorId,
            currentSave.equippedRelicId,
            currentSave.upgrades,
            currentSave.absorbedAbilities
          )
        : null,
    [currentSave]
  );

  const uiScale = currentSave?.settings.uiScale ?? 1.0;

  useEffect(() => {
    document.documentElement.style.setProperty('--ui-scale', String(uiScale));
  }, [uiScale]);

  const handleStartOrContinue = () => {
    const eng = engineRef.current;
    if (!eng) return;
    if (eng.hasExistingSave()) eng.continueGame();
    else eng.startNewGame(DEFAULT_CHARACTER);
  };

  const handleCreateConfirm = (character: CharacterConfig) => {
    engineRef.current?.startNewGame(character);
  };

  const recordTabIfTrackable = (tab: MenuTab) => {
    if (tab === 'inventory' || tab === 'skills' || tab === 'map' || tab === 'quests') {
      engineRef.current?.recordMenuVisited(tab);
    }
  };

  const handleOpenMenu = (tab: MenuTab) => {
    setMenuTab(tab);
    recordTabIfTrackable(tab);
    engineRef.current?.setScreen('menu');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0c10]">
      {/* Isolated Canvas Mount */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        onMouseDown={(e) => engineRef.current?.triggerCanvasClick(e.button)}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full outline-none"
      />

      {/* Title Screen */}
      {screen === 'title' && !titleSettingsOpen && (
        <TitleScreen
          hasSave={hasSave}
          tutorialCompletedOnce={Boolean(currentSave?.tutorialCompletedOnce)}
          skipTutorialPreferred={Boolean(currentSave?.skipTutorialPreferred)}
          onToggleSkipTutorial={(skip) => engineRef.current?.setSkipTutorialPreferred(skip)}
          onStartOrContinue={handleStartOrContinue}
          onOpenCreator={() => engineRef.current?.setScreen('character')}
          onOpenSettings={() => {
            setMenuTab('settings');
            setTitleSettingsOpen(true);
          }}
        />
      )}

      {/* Title Settings Modal */}
      {screen === 'title' && titleSettingsOpen && currentSave && (
        <GameMenuModal
          mode="title_settings"
          activeTab="settings"
          onChangeTab={setMenuTab}
          save={currentSave}
          hud={hud}
          debugInvincible={debugInvincible}
          onResume={() => setTitleSettingsOpen(false)}
          onRestartAtShrine={() => {}}
          onReturnTitle={() => setTitleSettingsOpen(false)}
          onEquipItem={(id) => engineRef.current?.equipItem(id)}
          onUnlockSkill={(id) => engineRef.current?.unlockSkillNode(id)}
          onUpdateSettings={(p) => engineRef.current?.updateSettings(p)}
          onToggleSkipTutorial={(skip) => engineRef.current?.setSkipTutorialPreferred(skip)}
          onEnterPhotoMode={() => {}}
          onDebugTeleport={() => {}}
          onDebugSpawnEnemy={() => {}}
          onDebugGrantSouls={() => {}}
          onToggleDebugInvincible={() => {}}
        />
      )}

      {/* Character Creation */}
      {screen === 'character' && (
        <CharacterCreator
          initial={currentSave?.character ?? DEFAULT_CHARACTER}
          onConfirm={handleCreateConfirm}
          onCancel={() => engineRef.current?.setScreen('title')}
        />
      )}

      {/* Playing HUD */}
      {screen === 'playing' && hud && currentSave && (
        <GameHud
          hud={hud}
          subscribeMeters={subscribeMeters}
          muted={currentSave.settings.muted}
          photoMode={photoMode}
          onExitPhotoMode={() => engineRef.current?.setPhotoMode(false)}
          onToggleMute={() =>
            engineRef.current?.updateSettings({ muted: !currentSave.settings.muted })
          }
          onOpenPause={() => engineRef.current?.setScreen('paused')}
          onOpenMenu={handleOpenMenu}
          onVirtualAction={(action, down) => engineRef.current?.setVirtualAction(action, down)}
          onQteAction={(kind, choiceId) => engineRef.current?.submitQteAction(kind, choiceId)}
          onMercyChoice={(outcome) => engineRef.current?.resolveBossMercyChoice(outcome)}
          onSpareNearby={() => engineRef.current?.spareNearbyWeakenedEnemy()}
          onUseTonic={() => engineRef.current?.useAshTonic()}
          onUseAntidote={() => engineRef.current?.useAntidote()}
        />
      )}

      {/* Save Shrine Modal */}
      {screen === 'shrine' && currentSave && stats && (
        <ShrineModal
          save={currentSave}
          stats={stats}
          onLevelUp={(attr) => engineRef.current?.levelUpAttribute(attr)}
          onFastTravel={(shrineId) => engineRef.current?.fastTravelToShrine(shrineId)}
          onOpenSkillTree={() => {
            setMenuTab('skills');
            engineRef.current?.recordMenuVisited('skills');
            engineRef.current?.setScreen('menu');
          }}
          onLeave={() => engineRef.current?.setScreen('playing')}
        />
      )}

      {/* Blacksmith / Herbalist Vendor Modal */}
      {screen === 'vendor' && vendorMode && currentSave && (
        <VendorModal
          vendor={vendorMode}
          save={currentSave}
          onPurchase={(action) => engineRef.current?.purchaseVendorAction(action)}
          onClose={() => {
            setVendorMode(null);
            engineRef.current?.setScreen('playing');
          }}
        />
      )}

      {/* Pause & Full Menu Drawer */}
      {(screen === 'paused' || screen === 'menu') && currentSave && (
        <GameMenuModal
          mode={screen}
          activeTab={menuTab}
          onChangeTab={(tab) => {
            setMenuTab(tab);
            recordTabIfTrackable(tab);
            if (screen === 'paused') engineRef.current?.setScreen('menu');
          }}
          save={currentSave}
          hud={hud}
          debugInvincible={debugInvincible}
          onResume={() => engineRef.current?.setScreen('playing')}
          onRestartAtShrine={() => engineRef.current?.respawnAtShrineFromPause()}
          onReturnTitle={() => engineRef.current?.abandonToTitle()}
          onEquipItem={(id) => engineRef.current?.equipItem(id)}
          onUnlockSkill={(id) => engineRef.current?.unlockSkillNode(id)}
          onUpdateSettings={(p) => engineRef.current?.updateSettings(p)}
          onToggleSkipTutorial={(skip) => engineRef.current?.setSkipTutorialPreferred(skip)}
          onSkipTutorialNow={() => engineRef.current?.skipTutorialNow()}
          onEnterPhotoMode={() => {
            engineRef.current?.setPhotoMode(true);
          }}
          onDebugTeleport={(z) => engineRef.current?.debugTeleport(z)}
          onDebugSpawnEnemy={(t) => engineRef.current?.debugSpawnEnemy(t)}
          onDebugGrantSouls={() => engineRef.current?.debugGrantSouls(500)}
          onToggleDebugInvincible={() => {
            const next = engineRef.current?.toggleDebugInvincible() ?? false;
            setDebugInvincible(next);
          }}
        />
      )}

      {/* NPC & Lore Scroll Dialogue */}
      {screen === 'dialogue' && dialogue && (
        <DialogueModal
          dialogue={dialogue}
          onAction={(actionId) => engineRef.current?.handleDialogueAction(actionId)}
        />
      )}

      {/* Victory / Game Over Modal */}
      {(screen === 'victory' || screen === 'gameover') && runSummary && (
        <OutcomeModal
          summary={runSummary}
          onContinueToForest={() => engineRef.current?.continueFromVaelkorVictory()}
          onPrimary={() => {
            if (runSummary.outcome === 'victory') {
              engineRef.current?.startNewGame(currentSave?.character ?? DEFAULT_CHARACTER);
            } else {
              engineRef.current?.respawnAtShrine();
            }
          }}
          onTitle={() => engineRef.current?.setScreen('title')}
        />
      )}
    </div>
  );
}
