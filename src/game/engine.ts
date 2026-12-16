import { soundEngine } from './audio';
import {
  ABSORBED_ABILITY_INFO,
  COMBAT,
  DIFFICULTY_MODIFIERS,
  ITEM_CATALOG,
  META_STORAGE_KEY,
  PHYSICS,
  SAVE_STORAGE_KEY,
  VENDOR_COSTS,
} from './constants';
import {
  AWAKENING_LEVER_GATE_COL,
  CRYPT_GATE_COL,
  CRYPT_PUZZLE_GATE_COL,
  SANCTUM_GATE_COL,
  SHORTCUT_GATE_COL,
  SHRINE_LOCATIONS,
  TUNNEL_SECRET_WALL_COL,
  VILLAGE_OFFSET_X,
  WORLD_HEIGHT_TILES,
  WORLD_WIDTH_TILES,
  buildAshenVillageMap,
  getRoomAtTile,
  type WorldProp,
} from './levelData';
import { GameRenderer } from './renderer';
import {
  applyBossMercyOutcome,
  areAllTutorialMenusVisited,
  calculateAttackDamage,
  calculateDeathAshShardDrop,
  canUnlockSkill,
  checkParrySuccess,
  clamp,
  computeEffectiveStats,
  computeVictoryEnding,
  countTutorialMenusVisited,
  createFreshSaveData,
  evaluateQteSuccess,
  getLevelUpCost,
  getMainObjective,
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
import type {
  ActiveQteSim,
  CryptTrapSim,
  EnemySim,
  FloatingNumber,
  ParticleSlot,
  PlayerSim,
  ProjectileSim,
  SpiritRealmSim,
  WorldRenderState,
} from './simTypes';
import type {
  ActionKey,
  BodyDatasetState,
  BossOutcome,
  CharacterConfig,
  ComputedStats,
  DialoguePayload,
  EnemyType,
  GameSettings,
  HudSnapshot,
  MercyChoiceHudInfo,
  MinimapEntity,
  ProfileMeta,
  RunSummaryStats,
  SaveDataV1,
  ScreenMode,
  SkillNodeId,
  TileMapData,
  TutorialStepId,
} from './types';

export interface EngineCallbacks {
  onScreenChange: (screen: ScreenMode) => void;
  onHudChange: (hud: HudSnapshot) => void;
  onDialogue: (dialogue: DialoguePayload) => void;
  onRunSummary: (summary: RunSummaryStats) => void;
  onSaveChanged: (save: SaveDataV1) => void;
  onOpenMenuTab?: (tab: 'inventory' | 'map') => void;
  onOpenVendor?: (vendor: 'blacksmith' | 'herbalist') => void;
}

export class AshenEngine {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private renderer = new GameRenderer();
  private callbacks: EngineCallbacks;

  private mounted = false;
  private rafId: number | null = null;
  private webdriverTimerId: number | null = null;
  private lastTs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private viewW = 1280;
  private viewH = 720;

  private screen: ScreenMode = 'title';
  private meta: ProfileMeta;
  private save: SaveDataV1;
  private stats: ComputedStats;
  private debugInvincible = false;

  private map: TileMapData;
  private props: WorldProp[];
  private playerSpawn: { x: number; y: number };
  private tutorialSkipSpawn: { x: number; y: number };
  private shrinePos: { x: number; y: number };
  private awakeningShrinePos: { x: number; y: number };
  private player: PlayerSim;
  private enemies: EnemySim[] = [];
  private cryptTraps: CryptTrapSim[] = [];

  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private projectiles: ProjectileSim[] = [];
  private waves: WorldRenderState['waves'] = [];
  private floatingNumbers: FloatingNumber[] = [];
  private floatCursor = 0;

  // Timing & feel
  private worldTime = 0;
  private runTime = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private timeScale = 1;
  private trauma = 0;
  private cameraX = 0;
  private cameraY = 0;
  private shakeX = 0;
  private shakeY = 0;

  // Tutorial runtime state
  private cinematicTimer = 0;
  private tutorialLightHits = 0;
  private crackedStoneBroken = false;
  private collapsingTimer = 0;
  private collapsingDoorDrop = 0;
  private sweeperTimer = 0;
  private tgSweeperTimer = 0;
  private healScorched = false;
  private heavyWasCharged = false;
  private wallContactDir: -1 | 0 | 1 = 0;
  private wallCoyoteTimer = 0;

  // Encounter / QTE / Spirit Realm / Mercy state
  private bossArenaActive = false;
  private captainArenaActive = false;
  private bossBannerTimer = 0;
  private bossBanner: { name: string; subtitle: string } | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private pendingDeathTimer = 0;
  private pendingVictoryTimer = 0;
  private activeQte: ActiveQteSim | null = null;
  private spiritRealm: SpiritRealmSim | null = null;
  private activeMercy: {
    enemyId: string;
    bossKey: 'captain' | 'warden' | 'vaelkor';
    info: MercyChoiceHudInfo;
  } | null = null;

  private parriesLanded = 0;
  private enemiesSlain = 0;
  private damageTaken = 0;
  private lastHudPushTime = 0;
  private lastHudHash = '';
  private needsStaticRender = true;

  // Input state
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  private keysJustReleased = new Set<string>();
  private virtualActionsDown = new Set<ActionKey>();
  private virtualActionsJustPressed = new Set<ActionKey>();
  private prevGamepadButtons: boolean[] = [];

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.meta =
      typeof window !== 'undefined'
        ? parseProfileMeta(window.localStorage.getItem(META_STORAGE_KEY))
        : { tutorialCompletedOnce: false, skipTutorialPreferred: false };
    const loaded =
      typeof window !== 'undefined'
        ? parseSaveData(window.localStorage.getItem(SAVE_STORAGE_KEY))
        : null;
    this.save = loaded ?? createFreshSaveData(undefined, this.meta);
    if (this.meta.tutorialCompletedOnce && !this.save.tutorialCompletedOnce) {
      this.save.tutorialCompletedOnce = true;
    }
    this.save.skipTutorialPreferred = this.meta.skipTutorialPreferred;
    this.crackedStoneBroken =
      this.save.tutorialCompleted || isTutorialStepAtOrPast(this.save.tutorialStep, 'dodge_sweep');

    this.stats = this.recomputeStats();
    soundEngine.setConfig(this.save.settings.muted, this.save.settings.masterVolume);

    const built = buildAshenVillageMap();
    this.map = built.map;
    this.props = built.props;
    this.playerSpawn = built.playerSpawn;
    this.tutorialSkipSpawn = built.tutorialSkipSpawn;
    this.shrinePos = built.shrinePos;
    this.awakeningShrinePos = built.awakeningShrinePos;
    this.initCryptTraps();

    for (let i = 0; i < 420; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        life: 0,
        maxLife: 1,
        color: '#fbbf24',
        gravity: 0,
        additive: false,
      });
    }
    for (let i = 0; i < 64; i++) {
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 5,
        damage: 10,
        life: 0,
        color: '#38bdf8',
        burnDuration: 0,
        pierce: false,
      });
    }
    for (let i = 0; i < 24; i++) {
      this.waves.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        w: 24,
        h: 36,
        damage: 15,
        life: 0,
        maxLife: 1,
        color: '#f97316',
        fromPlayer: false,
      });
    }
    for (let i = 0; i < 48; i++) {
      this.floatingNumbers.push({
        active: false,
        x: 0,
        y: 0,
        vy: -40,
        text: '',
        color: '#ffffff',
        life: 0,
        maxLife: 0.7,
        scale: 1,
      });
    }

    this.player = this.createPlayerAt(this.playerSpawn.x, this.playerSpawn.y);
    this.spawnWorldEnemies(false);
  }

  private initCryptTraps(): void {
    const ts = this.map.tileSize;
    this.cryptTraps = [
      { id: 'trap_1', kind: 'ember_jet', x: 472 * ts, y: 23 * ts, dir: 1, period: 3.1, timer: 0.5, activeFlashTimer: 0 },
      { id: 'trap_2', kind: 'wall_dart', x: 486 * ts, y: 20 * ts, dir: 1, period: 2.8, timer: 1.4, activeFlashTimer: 0 },
      { id: 'trap_3', kind: 'ember_jet', x: 499 * ts, y: 23 * ts, dir: -1, period: 3.3, timer: 2.1, activeFlashTimer: 0 },
    ];
  }

  private recomputeStats(): ComputedStats {
    return computeEffectiveStats(
      this.save.character.origin,
      this.save.attributes,
      this.save.skills,
      this.save.equippedWeaponId,
      this.save.equippedArmorId,
      this.save.equippedRelicId,
      this.save.upgrades,
      this.save.absorbedAbilities
    );
  }

  private createPlayerAt(x: number, y: number): PlayerSim {
    return {
      x,
      y,
      w: 22,
      h: 42,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      crouching: false,
      wallSlideDir: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      doubleJumpUsed: false,
      wallJumpLockTimer: 0,
      dashTimer: 0,
      dashCooldownTimer: 0,
      dashDir: 1,
      iframeTimer: 0,
      hp: this.stats.maxHp,
      maxHp: this.stats.maxHp,
      ghostHp: this.stats.maxHp,
      stamina: this.stats.maxStamina,
      maxStamina: this.stats.maxStamina,
      staminaRegenDelayTimer: 0,
      ultimate: 35,
      flasks: this.stats.maxFlasks,
      maxFlasks: this.stats.maxFlasks,
      isGuarding: false,
      isSprinting: false,
      holdParryTime: 0,
      attackTimer: 0,
      attackDuration: 0,
      attackKind: 'none',
      comboStep: 0,
      comboResetTimer: 0,
      attackHitIds: new Set<string>(),
      heavyCharging: false,
      heavyChargeTime: 0,
      parryTimer: 0,
      parryCooldownTimer: 0,
      hitFlashTimer: 0,
      healFlashTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkCycle: 0,
      capePoints: Array.from({ length: 5 }, () => ({ x, y })),
      afterimages: [],
      statuses: [],
    };
  }

  mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    const updateSize = () => {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = Math.max(320, Math.floor(rect.width));
      this.viewH = Math.max(240, Math.floor(rect.height));
      this.canvas.width = Math.floor(this.viewW * dpr);
      this.canvas.height = Math.floor(this.viewH * dpr);
      if (this.ctx) {
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      this.needsStaticRender = true;
      this.scheduleLoop();
    };

    this.mounted = true;
    updateSize();
    this.resizeObserver = new ResizeObserver(updateSize);
    this.resizeObserver.observe(canvas);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.lastTs = performance.now();
    this.scheduleLoop();
    this.syncBodyState();
  }

  unmount(): void {
    this.mounted = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.webdriverTimerId !== null) {
      clearTimeout(this.webdriverTimerId);
      this.webdriverTimerId = null;
    }
    this.resizeObserver?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    soundEngine.setMusicIntensity('silent');
  }

  private scheduleLoop(): void {
    if (!this.mounted || this.rafId !== null || this.webdriverTimerId !== null) return;
    if (this.screen !== 'playing' && !this.needsStaticRender) return;
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private handleWindowBlur = () => {
    this.clearAllInputs();
  };

  private handleVisibilityChange = () => {
    if (document.hidden) this.clearAllInputs();
  };

  clearAllInputs(): void {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.virtualActionsDown.clear();
    this.virtualActionsJustPressed.clear();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    soundEngine.unlock();

    if (this.screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (this.hasExistingSave()) this.continueGame();
        else this.startNewGame(this.save.character);
      }
      return;
    }

    // Active Mercy Choice quick keys [1], [2], [3]
    if (this.screen === 'playing' && this.activeMercy) {
      if (e.code === 'Digit1') {
        e.preventDefault();
        this.resolveBossMercyChoice('spared');
        return;
      }
      if (e.code === 'Digit2') {
        e.preventDefault();
        this.resolveBossMercyChoice('defeated');
        return;
      }
      if (e.code === 'Digit3') {
        e.preventDefault();
        this.resolveBossMercyChoice('absorbed');
        return;
      }
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.screen === 'playing' && !this.activeQte && !this.activeMercy) {
        e.preventDefault();
        this.setScreen('paused');
        return;
      } else if (
        this.screen === 'paused' ||
        this.screen === 'menu' ||
        this.screen === 'shrine' ||
        this.screen === 'vendor' ||
        this.screen === 'dialogue'
      ) {
        e.preventDefault();
        this.setScreen('playing');
        return;
      }
    }

    if (e.code === 'Tab' && (this.screen === 'playing' || this.screen === 'menu')) {
      e.preventDefault();
      if (this.screen === 'playing') this.callbacks.onOpenMenuTab?.('inventory');
      else this.setScreen('playing');
      return;
    }

    if (e.code === 'KeyM' && (this.screen === 'playing' || this.screen === 'menu')) {
      e.preventDefault();
      if (this.screen === 'playing') this.callbacks.onOpenMenuTab?.('map');
      else this.setScreen('playing');
      return;
    }

    if (this.screen === 'playing') {
      const boundCodes = Object.values(this.save.settings.keyBindings);
      if (
        boundCodes.includes(e.code) ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'Space' ||
        e.code === 'KeyC' ||
        e.code === 'KeyV'
      ) {
        e.preventDefault();
      }
    }

    if (!this.keysDown.has(e.code)) {
      this.keysJustPressed.add(e.code);
    }
    this.keysDown.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (this.keysDown.has(e.code)) {
      this.keysJustReleased.add(e.code);
    }
    this.keysDown.delete(e.code);
  };

  private isActionDown(action: ActionKey): boolean {
    if (this.virtualActionsDown.has(action)) return true;
    const code = this.save.settings.keyBindings[action];
    if (this.keysDown.has(code)) return true;
    if (action === 'left' && this.keysDown.has('ArrowLeft')) return true;
    if (action === 'right' && this.keysDown.has('ArrowRight')) return true;
    if (action === 'jump' && (this.keysDown.has('ArrowUp') || this.keysDown.has('KeyW'))) return true;
    if (action === 'crouch' && this.keysDown.has('ArrowDown')) return true;
    return false;
  }

  private isActionJustPressed(action: ActionKey): boolean {
    if (this.virtualActionsJustPressed.has(action)) return true;
    const code = this.save.settings.keyBindings[action];
    if (this.keysJustPressed.has(code)) return true;
    if (action === 'left' && this.keysJustPressed.has('ArrowLeft')) return true;
    if (action === 'right' && this.keysJustPressed.has('ArrowRight')) return true;
    if (action === 'jump' && (this.keysJustPressed.has('ArrowUp') || this.keysJustPressed.has('KeyW')))
      return true;
    if (action === 'crouch' && this.keysJustPressed.has('ArrowDown')) return true;
    return false;
  }

  private isActionJustReleased(action: ActionKey): boolean {
    const code = this.save.settings.keyBindings[action];
    if (this.keysJustReleased.has(code)) return true;
    if (action === 'jump' && (this.keysJustReleased.has('ArrowUp') || this.keysJustReleased.has('KeyW')))
      return true;
    return false;
  }

  setVirtualAction(action: ActionKey, down: boolean): void {
    soundEngine.unlock();
    if (down) {
      if (!this.virtualActionsDown.has(action)) {
        this.virtualActionsJustPressed.add(action);
      }
      this.virtualActionsDown.add(action);
    } else {
      this.virtualActionsDown.delete(action);
    }
  }

  triggerCanvasClick(button: number): void {
    if (this.screen !== 'playing' || this.activeQte || this.activeMercy || this.spiritRealm) return;
    soundEngine.unlock();
    if (button === 0) this.virtualActionsJustPressed.add('lightAttack');
    else if (button === 2) this.virtualActionsJustPressed.add('ranged');
  }

  hasExistingSave(): boolean {
    if (typeof window === 'undefined') return false;
    return parseSaveData(window.localStorage.getItem(SAVE_STORAGE_KEY)) !== null;
  }

  getSaveSnapshot(): SaveDataV1 {
    return this.save;
  }

  getScreen(): ScreenMode {
    return this.screen;
  }

  setScreen(next: ScreenMode): void {
    this.screen = next;
    this.needsStaticRender = true;
    this.clearAllInputs();
    if (next === 'playing') {
      (document.activeElement as HTMLElement | null)?.blur?.();
      this.canvas?.focus();
    } else if (next === 'paused') {
      this.recordMenuVisited('pause');
    }
    this.syncBodyState();
    this.callbacks.onScreenChange(next);
    this.pushHud(true);
    this.scheduleLoop();
  }

  recordMenuVisited(key: 'inventory' | 'skills' | 'map' | 'quests' | 'pause'): void {
    if (this.save.tutorialMenusVisited[key]) return;
    this.save.tutorialMenusVisited = {
      ...this.save.tutorialMenusVisited,
      [key]: true,
    };
    if (
      this.save.tutorialStep === 'open_menus' &&
      areAllTutorialMenusVisited(this.save.tutorialMenusVisited)
    ) {
      this.advanceTutorialTo('final_skirmish', 'Threshold Seal Broken!');
    } else {
      this.persistSave();
    }
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  setSkipTutorialPreferred(skip: boolean): void {
    if (!this.meta.tutorialCompletedOnce) return;
    this.meta = { ...this.meta, skipTutorialPreferred: skip };
    this.save.skipTutorialPreferred = skip;
    this.persistMeta();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  skipTutorialNow(): void {
    if (!this.meta.tutorialCompletedOnce && !this.save.settings.debugMode) return;
    this.save.tutorialCompleted = true;
    this.save.tutorialStep = 'complete';
    this.save.awakeningGateOpen = true;
    this.crackedStoneBroken = true;
    for (const r of ['training_grounds', 'courtyard']) {
      if (!this.save.discoveredRooms.includes(r)) this.save.discoveredRooms.push(r);
    }
    for (const s of ['awakening_shrine_prop', 'village_shrine']) {
      if (!this.save.discoveredShrines.includes(s)) this.save.discoveredShrines.push(s);
    }
    this.player.x = this.tutorialSkipSpawn.x;
    this.player.y = this.tutorialSkipSpawn.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.flasks = this.player.maxFlasks;
    this.snapCameraToPlayer();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
    this.showToast('Entered Ashen Village');
  }

  private syncBodyState(): void {
    if (typeof document === 'undefined') return;
    let bodyState: BodyDatasetState = 'playing';
    if (this.screen === 'title' || this.screen === 'character') bodyState = 'title';
    else if (
      this.screen === 'paused' ||
      this.screen === 'menu' ||
      this.screen === 'shrine' ||
      this.screen === 'vendor' ||
      this.screen === 'dialogue'
    )
      bodyState = 'paused';
    else if (this.screen === 'victory' || this.screen === 'gameover') bodyState = 'gameover';
    document.body.dataset.state = bodyState;
  }

  startNewGame(character: CharacterConfig, forceSkipTutorial = false): void {
    const preservedSettings = this.save.settings;
    const effectiveMeta: ProfileMeta = {
      ...this.meta,
      skipTutorialPreferred:
        forceSkipTutorial && this.meta.tutorialCompletedOnce
          ? true
          : this.meta.skipTutorialPreferred,
    };
    this.save = createFreshSaveData(character, effectiveMeta);
    this.save.settings = preservedSettings;
    this.stats = this.recomputeStats();

    const skipNow = this.save.tutorialCompleted;
    const spawn = skipNow ? this.tutorialSkipSpawn : this.playerSpawn;
    this.player = this.createPlayerAt(spawn.x, spawn.y);

    this.cinematicTimer = skipNow ? 2.5 : 0;
    this.tutorialLightHits = 0;
    this.crackedStoneBroken = skipNow;
    this.collapsingTimer = 0;
    this.collapsingDoorDrop = 0;
    this.sweeperTimer = 1.3;
    this.tgSweeperTimer = 0;
    this.healScorched = false;
    this.wallContactDir = 0;
    this.wallCoyoteTimer = 0;

    this.runTime = 0;
    this.parriesLanded = 0;
    this.enemiesSlain = 0;
    this.damageTaken = 0;
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.bossBanner = null;
    this.pendingDeathTimer = 0;
    this.pendingVictoryTimer = 0;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;
    this.clearPools();
    this.spawnWorldEnemies(false);
    this.snapCameraToPlayer();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
    this.showToast(skipNow ? 'Entered Ashen Village' : 'The Awakening');
  }

  continueGame(): void {
    const loaded = parseSaveData(window.localStorage.getItem(SAVE_STORAGE_KEY));
    if (loaded) this.save = loaded;
    this.stats = this.recomputeStats();
    const shrineLoc = SHRINE_LOCATIONS.find((s) => s.id === this.save.lastShrineId);
    let spawnX = this.playerSpawn.x;
    let spawnY = this.playerSpawn.y;
    if (shrineLoc && this.save.discoveredShrines.includes(shrineLoc.id)) {
      spawnX = shrineLoc.x - 12;
      spawnY = shrineLoc.y - 44;
    } else if (this.save.discoveredRooms.includes('village_square')) {
      spawnX = this.shrinePos.x - 12;
      spawnY = this.shrinePos.y - 44;
    } else if (this.save.tutorialCompleted) {
      spawnX = this.tutorialSkipSpawn.x;
      spawnY = this.tutorialSkipSpawn.y;
    } else if (
      this.save.discoveredRooms.includes('awakening_gallery') &&
      isTutorialStepAtOrPast(this.save.tutorialStep, 'pull_lever')
    ) {
      spawnX = this.awakeningShrinePos.x - 12;
      spawnY = this.awakeningShrinePos.y - 44;
    }

    this.crackedStoneBroken =
      this.save.tutorialCompleted || isTutorialStepAtOrPast(this.save.tutorialStep, 'dodge_sweep');
    this.cinematicTimer = this.save.tutorialStep === 'intro' ? 0 : 2.5;
    this.player = this.createPlayerAt(spawnX, spawnY);
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.bossBanner = null;
    this.pendingDeathTimer = 0;
    this.pendingVictoryTimer = 0;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;
    this.clearPools();
    this.spawnWorldEnemies(true);
    this.snapCameraToPlayer();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
  }

  respawnAtShrine(): void {
    this.stats = this.recomputeStats();
    const shrineLoc = SHRINE_LOCATIONS.find((s) => s.id === this.save.lastShrineId);
    let sx = this.playerSpawn.x;
    let sy = this.playerSpawn.y;
    if (shrineLoc && this.save.discoveredShrines.includes(shrineLoc.id)) {
      sx = shrineLoc.x - 12;
      sy = shrineLoc.y - 44;
    } else if (this.save.discoveredRooms.includes('village_square')) {
      sx = this.shrinePos.x - 12;
      sy = this.shrinePos.y - 44;
    } else if (this.save.tutorialCompleted) {
      sx = this.tutorialSkipSpawn.x;
      sy = this.tutorialSkipSpawn.y;
    } else if (
      this.save.lastShrineId === 'awakening_shrine_prop' &&
      isTutorialStepAtOrPast(this.save.tutorialStep, 'pull_lever')
    ) {
      sx = this.awakeningShrinePos.x - 12;
      sy = this.awakeningShrinePos.y - 44;
    }
    this.player = this.createPlayerAt(sx, sy);
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.bossBanner = null;
    this.pendingDeathTimer = 0;
    this.pendingVictoryTimer = 0;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;
    this.timeScale = 1;
    this.clearPools();
    this.spawnWorldEnemies(true);
    this.snapCameraToPlayer();
    this.setScreen('playing');
    soundEngine.playShrineRest();
    this.showToast('Restored at Shrine');
  }

  restAtShrine(shrineId = 'village_shrine'): void {
    this.stats = this.recomputeStats();
    this.save.lastShrineId = shrineId;
    if (!this.save.discoveredShrines.includes(shrineId)) {
      this.save.discoveredShrines.push(shrineId);
    }
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = this.stats.maxHp;
    this.player.ghostHp = this.stats.maxHp;
    this.player.maxStamina = this.stats.maxStamina;
    this.player.stamina = this.stats.maxStamina;
    this.player.maxFlasks = this.stats.maxFlasks;
    this.player.flasks = this.stats.maxFlasks;
    this.player.statuses = [];
    this.spawnWorldEnemies(true);
    if (shrineId === 'awakening_shrine_prop' && this.save.tutorialStep === 'save_shrine') {
      this.advanceTutorialTo('pull_lever', 'Awakening Save Shrine Kindled');
    }
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    soundEngine.playShrineRest();
    this.setScreen('shrine');
    this.pushHud(true);
  }

  fastTravelToShrine(shrineId: string): void {
    const dest = SHRINE_LOCATIONS.find((s) => s.id === shrineId);
    if (!dest || !this.save.discoveredShrines.includes(shrineId)) return;
    this.save.lastShrineId = shrineId;
    this.player.x = dest.x - 12;
    this.player.y = dest.y - 44;
    this.player.vx = 0;
    this.player.vy = 0;
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.clearPools();
    this.spawnWorldEnemies(true);
    this.snapCameraToPlayer();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    soundEngine.playShrineRest();
    this.setScreen('playing');
    this.showToast(`Fast Traveled to ${dest.name}`);
  }

  levelUpAttribute(attr: 'vitality' | 'strength' | 'endurance'): boolean {
    const cost = getLevelUpCost(this.save.level);
    if (this.save.ashShards < cost) return false;
    this.save.ashShards -= cost;
    this.save.level += 1;
    this.save.attributes[attr] += 1;
    this.stats = this.recomputeStats();
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = this.stats.maxHp;
    this.player.ghostHp = this.stats.maxHp;
    this.player.maxStamina = this.stats.maxStamina;
    this.player.stamina = this.stats.maxStamina;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    soundEngine.playHeal();
    this.pushHud(true);
    return true;
  }

  unlockSkillNode(nodeId: SkillNodeId): boolean {
    const check = canUnlockSkill(nodeId, this.save.skills, this.save.ashShards);
    if (!check.ok || check.cost === null) return false;
    this.save.ashShards -= check.cost;
    this.save.skills[nodeId] += 1;
    this.stats = this.recomputeStats();
    this.player.maxHp = this.stats.maxHp;
    this.player.maxStamina = this.stats.maxStamina;
    this.player.maxFlasks = this.stats.maxFlasks;
    this.player.flasks = this.stats.maxFlasks;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    soundEngine.playShrineRest();
    this.pushHud(true);
    return true;
  }

  purchaseVendorAction(action:
    | 'weaponTemper'
    | 'armorTemper'
    | 'flaskPotency'
    | 'flaskCapacity'
    | 'tonicBrew'
    | 'buySunforged'
    | 'buyForgeguard'
  ): boolean {
    if (action === 'weaponTemper' || action === 'armorTemper' || action === 'flaskPotency' || action === 'flaskCapacity') {
      const current = this.save.upgrades[action];
      const check = getVendorUpgradeCost(action, current, this.save.hasVillageSeal);
      if (check.cost === null || check.lockedBySeal || this.save.ashShards < check.cost) return false;
      this.save.ashShards -= check.cost;
      this.save.upgrades = { ...this.save.upgrades, [action]: current + 1 };
      this.stats = this.recomputeStats();
      this.player.maxHp = this.stats.maxHp;
      this.player.hp = this.stats.maxHp;
      this.player.maxFlasks = this.stats.maxFlasks;
      this.player.flasks = this.stats.maxFlasks;
      soundEngine.playParryClang();
    } else if (action === 'tonicBrew') {
      if (this.save.ashShards < VENDOR_COSTS.tonicBrew || this.save.tonicCharges >= 3) return false;
      this.save.ashShards -= VENDOR_COSTS.tonicBrew;
      this.save.tonicCharges += 1;
      soundEngine.playHeal();
    } else if (action === 'buySunforged') {
      if (!this.save.hasVillageSeal || this.save.unlockedItemIds.includes('sunforged_claymore') || this.save.ashShards < VENDOR_COSTS.sunforgedClaymore) return false;
      this.save.ashShards -= VENDOR_COSTS.sunforgedClaymore;
      this.save.unlockedItemIds.push('sunforged_claymore');
      this.save.equippedWeaponId = 'sunforged_claymore';
      this.stats = this.recomputeStats();
      soundEngine.playVictory();
    } else if (action === 'buyForgeguard') {
      if (!this.save.hasVillageSeal || this.save.unlockedItemIds.includes('iron_bastion_plate') || this.save.ashShards < VENDOR_COSTS.ironBastionPlate) return false;
      this.save.ashShards -= VENDOR_COSTS.ironBastionPlate;
      this.save.unlockedItemIds.push('iron_bastion_plate');
      this.save.equippedArmorId = 'iron_bastion_plate';
      this.stats = this.recomputeStats();
      this.player.maxHp = this.stats.maxHp;
      this.player.hp = this.stats.maxHp;
      soundEngine.playVictory();
    }
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
    return true;
  }

  useAshTonic(): void {
    if (this.screen !== 'playing' || this.save.tonicCharges <= 0) return;
    this.save.tonicCharges -= 1;
    const p = this.player;
    p.hp = Math.min(p.maxHp, p.hp + 45);
    p.stamina = p.maxStamina;
    p.statuses = [];
    p.healFlashTimer = 0.4;
    soundEngine.playHeal();
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 16, '#38bdf8', 150, -60);
    this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 12, 'ASH TONIC +45', '#38bdf8', 1.1);
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  equipItem(itemId: string): void {
    const item = ITEM_CATALOG[itemId];
    if (!item || !this.save.unlockedItemIds.includes(itemId)) return;
    if (item.category === 'weapon') this.save.equippedWeaponId = itemId;
    else if (item.category === 'armor') this.save.equippedArmorId = itemId;
    else if (item.category === 'relic') this.save.equippedRelicId = itemId;

    this.stats = this.recomputeStats();
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = Math.min(this.player.hp, this.player.maxHp);
    this.player.maxStamina = this.stats.maxStamina;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  updateSettings(partial: Partial<GameSettings>): void {
    this.save.settings = {
      ...this.save.settings,
      ...partial,
      keyBindings: {
        ...this.save.settings.keyBindings,
        ...(partial.keyBindings ?? {}),
      },
    };
    soundEngine.setConfig(this.save.settings.muted, this.save.settings.masterVolume);
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
  }

  handleDialogueAction(actionId: string): void {
    if (actionId === 'oren_blessing') {
      if (!this.save.spokenToOren) {
        this.save.spokenToOren = true;
        this.save.ashShards += 80;
        if (this.save.mainStage === 'meet_elder') {
          this.save.mainStage = 'find_crypt_key';
        }
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Received +80 Ash Shards · Objective Updated');
      }
      this.setScreen('playing');
    } else if (actionId === 'oren_tutorial_done') {
      this.save.spokenToOrenTutorial = true;
      if (this.save.tutorialStep === 'talk_elder') {
        if (areAllTutorialMenusVisited(this.save.tutorialMenusVisited)) {
          this.advanceTutorialTo('final_skirmish', 'Threshold Seal Broken!');
        } else {
          this.advanceTutorialTo('open_menus');
        }
      } else {
        this.persistSave();
      }
      this.callbacks.onSaveChanged({ ...this.save });
      this.setScreen('playing');
    } else if (actionId === 'close_lore_awakening') {
      if (this.save.tutorialStep === 'lore_scroll') {
        this.advanceTutorialTo('save_shrine');
      }
      this.setScreen('playing');
    } else if (actionId === 'village_evacuate') {
      this.save.villageChoice = 'evacuate';
      this.save.sanctumGateOpen = true;
      this.save.mainStage = 'enter_sanctum';
      this.save.resolve = clamp(this.save.resolve + 12, 0, 100);
      this.save.ashShards += 120;
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      soundEngine.playVictory();
      this.setScreen('playing');
      this.showToast('Villagers Evacuated (+12 Resolve) · Sanctum Gate Unsealed!');
    } else if (actionId === 'village_relic') {
      this.save.villageChoice = 'relic';
      this.save.sanctumGateOpen = true;
      this.save.mainStage = 'enter_sanctum';
      if (!this.save.unlockedItemIds.includes('sanctum_relic')) {
        this.save.unlockedItemIds.push('sanctum_relic');
      }
      this.save.equippedRelicId = 'sanctum_relic';
      this.stats = this.recomputeStats();
      this.save.ashShards += 80;
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      soundEngine.playVictory();
      this.setScreen('playing');
      this.showToast('Dawnspire Reliquary Claimed · Sanctum Gate Unsealed!');
    } else if (actionId === 'rescue_bran_kind' || actionId === 'rescue_bran_fee') {
      if (!this.save.rescuedVillagers.includes('bran')) {
        this.save.rescuedVillagers.push('bran');
        if (actionId === 'rescue_bran_kind') {
          this.save.resolve = clamp(this.save.resolve + 6, 0, 100);
          this.save.ashShards += 75;
          this.showToast('Rescued Bran (+6 Resolve, +75 Ash Shards)');
        } else {
          this.save.resolve = clamp(this.save.resolve - 5, 0, 100);
          this.save.ashShards += 140;
          this.showToast('Took Salvage Fee (-5 Resolve, +140 Ash Shards)');
        }
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
      }
      this.setScreen('playing');
    } else if (actionId === 'rescue_lyra_kind' || actionId === 'rescue_lyra_fee') {
      if (!this.save.rescuedVillagers.includes('lyra')) {
        this.save.rescuedVillagers.push('lyra');
        if (actionId === 'rescue_lyra_kind') {
          this.save.resolve = clamp(this.save.resolve + 6, 0, 100);
          this.save.ashShards += 75;
          this.showToast('Rescued Apprentice Lyra (+6 Resolve, +75 Ash Shards)');
        } else {
          this.save.resolve = clamp(this.save.resolve - 5, 0, 100);
          this.save.ashShards += 140;
          this.showToast('Claimed Market Toll (-5 Resolve, +140 Ash Shards)');
        }
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
      }
      this.setScreen('playing');
    } else if (actionId === 'chapel_trial_start') {
      this.setScreen('playing');
      this.startSpiritRealm('chapel_trial', 'Ruined Chapel: Spirit Echoes', 10);
    } else {
      this.setScreen('playing');
    }
  }

  // Interactive QTE action handler (works for both keyboard and HUD button clicks)
  submitQteAction(kindAction: 'hit' | 'left' | 'right' | 'dash' | 'choice', choiceId?: string): void {
    const q = this.activeQte;
    if (!q) return;

    if (q.kind === 'choice') {
      this.activeQte = null;
      this.timeScale = 1;
      q.onResolve(true, choiceId);
      this.pushHud(true);
      return;
    }

    if (q.kind === 'timing' && kindAction === 'hit') {
      const ok = evaluateQteSuccess('timing', q.progress, q.sweetSpotStart, q.sweetSpotEnd, true);
      this.activeQte = null;
      this.timeScale = 1;
      q.onResolve(ok);
      this.pushHud(true);
      return;
    }

    if (q.kind === 'dodge') {
      const matched =
        q.requiredDirection === 'dash'
          ? kindAction === 'dash' || kindAction === 'left' || kindAction === 'right'
          : kindAction === q.requiredDirection || kindAction === 'dash';
      if (matched) {
        this.activeQte = null;
        this.timeScale = 1;
        q.onResolve(true);
        this.pushHud(true);
      }
      return;
    }

    if (q.kind === 'mash' && kindAction === 'hit') {
      q.progress = Math.min(1, q.progress + 0.24);
      soundEngine.playSlash(1);
      if (q.progress >= 0.96) {
        this.activeQte = null;
        this.timeScale = 1;
        q.onResolve(true);
      }
      this.pushHud(true);
    }
  }

  resolveBossMercyChoice(outcome: BossOutcome): void {
    if (!this.activeMercy) return;
    const { enemyId, bossKey } = this.activeMercy;
    const enemy = this.enemies.find((e) => e.id === enemyId);
    this.activeMercy = null;
    this.timeScale = 1;

    const reward = applyBossMercyOutcome(bossKey, outcome);
    this.save.resolve = clamp(this.save.resolve + reward.resolveDelta, 0, 100);
    this.save.ashShards += reward.bonusShards;
    this.save.bossOutcomes[bossKey] = outcome;

    for (const itemId of reward.unlockedItems) {
      if (!this.save.unlockedItemIds.includes(itemId)) {
        this.save.unlockedItemIds.push(itemId);
      }
    }
    if (reward.absorbedAbility && !this.save.absorbedAbilities.includes(reward.absorbedAbility)) {
      this.save.absorbedAbilities.push(reward.absorbedAbility);
      this.stats = this.recomputeStats();
      this.player.maxHp = this.stats.maxHp;
      this.player.maxStamina = this.stats.maxStamina;
    }

    if (enemy) {
      if (outcome === 'spared') {
        enemy.aiState = 'spared';
        this.save.sparedEnemyCount += 1;
        this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 26, '#38bdf8', 180, -70);
      } else {
        enemy.aiState = 'dead';
        enemy.koTimer = 0;
        this.enemiesSlain += 1;
        this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 28, '#f97316', 240, -90);
      }
    }

    if (bossKey === 'captain') {
      this.captainArenaActive = false;
      this.save.hasCryptKey = true;
      if (!this.save.defeatedBosses.includes('captain_miniboss')) {
        this.save.defeatedBosses.push('captain_miniboss');
      }
      if (this.save.mainStage === 'meet_elder' || this.save.mainStage === 'find_crypt_key') {
        this.save.mainStage = 'enter_crypt';
      }
      soundEngine.playVictory();
      const note =
        outcome === 'spared'
          ? 'Ashbound Captain Spared (+15 Resolve) · Crypt Key & Oath Ring Obtained!'
          : outcome === 'absorbed'
          ? `Absorbed ${ABSORBED_ABILITY_INFO.captain_cleave.name} (-18 Resolve) · Crypt Key Obtained!`
          : `Ashbound Captain Defeated (+${reward.bonusShards} Ash Shards) · Crypt Key Obtained!`;
      this.showToast(note);
    } else if (bossKey === 'warden') {
      this.save.hasVillageSeal = true;
      if (!this.save.defeatedBosses.includes('warden_miniboss')) {
        this.save.defeatedBosses.push('warden_miniboss');
      }
      if (
        this.save.mainStage === 'find_crypt_key' ||
        this.save.mainStage === 'enter_crypt' ||
        this.save.mainStage === 'defeat_warden'
      ) {
        this.save.mainStage = 'return_elder';
      }
      soundEngine.playVictory();
      const note =
        outcome === 'spared'
          ? 'Crypt Warden Spared (+15 Resolve) · Village Seal Reclaimed!'
          : outcome === 'absorbed'
          ? `Absorbed ${ABSORBED_ABILITY_INFO.warden_bulwark.name} (-20 Resolve) · Village Seal Reclaimed!`
          : 'Crypt Warden Defeated · Village Seal & Cinder Edge Reclaimed!';
      this.showToast(note);
    } else if (bossKey === 'vaelkor') {
      if (!this.save.defeatedBosses.includes('boss_vaelkor')) {
        this.save.defeatedBosses.push('boss_vaelkor');
      }
      this.save.mainStage = 'complete';
      this.bossArenaActive = false;
      soundEngine.playVictory();
      this.pendingVictoryTimer = 0.8;
    }

    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  spareNearbyWeakenedEnemy(): boolean {
    const target = this.findNearbySparableEnemy();
    if (!target) return false;
    target.aiState = 'spared';
    target.vx = 0;
    this.save.resolve = clamp(this.save.resolve + 3, 0, 100);
    this.save.sparedEnemyCount += 1;
    const gain = Math.max(15, Math.round(target.soulsReward * 0.75));
    this.save.ashShards += gain;
    soundEngine.playHeal();
    this.spawnBurst(target.x + target.w * 0.5, target.y + target.h * 0.5, 18, '#38bdf8', 160, -60);
    this.spawnFloatNumber(target.x + target.w * 0.5, target.y - 16, `SPARED +${gain}`, '#38bdf8', 1.1);
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
    return true;
  }

  // Debug Mode Commands
  debugTeleport(
    zone:
      | 'awakening'
      | 'training'
      | 'courtyard'
      | 'shrine'
      | 'outskirts'
      | 'captain'
      | 'crypt'
      | 'warden'
      | 'boss'
  ): void {
    const ts = this.map.tileSize;
    const O = VILLAGE_OFFSET_X;
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;

    if (zone === 'awakening') {
      this.player.x = this.playerSpawn.x;
      this.player.y = this.playerSpawn.y;
    } else if (zone === 'training') {
      this.player.x = 131 * ts;
      this.player.y = 22 * ts - 44;
    } else if (zone === 'courtyard') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.player.x = (O + 6) * ts;
      this.player.y = 22 * ts - 44;
    } else if (zone === 'shrine') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.player.x = this.shrinePos.x - 12;
      this.player.y = this.shrinePos.y - 44;
    } else if (zone === 'outskirts') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.player.x = 298 * ts;
      this.player.y = 22 * ts - 44;
    } else if (zone === 'captain') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.player.x = 434 * ts;
      this.player.y = 23 * ts - 44;
    } else if (zone === 'crypt') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.save.hasCryptKey = true;
      this.player.x = 468 * ts;
      this.player.y = 23 * ts - 44;
    } else if (zone === 'warden') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.save.hasCryptKey = true;
      this.save.cryptPuzzleSolved = true;
      this.player.x = 537 * ts;
      this.player.y = 24 * ts - 44;
    } else if (zone === 'boss') {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.save.hasCryptKey = true;
      this.save.cryptPuzzleSolved = true;
      this.save.hasVillageSeal = true;
      this.save.sanctumGateOpen = true;
      if (!this.save.defeatedBosses.includes('warden_miniboss')) {
        this.save.defeatedBosses.push('warden_miniboss');
      }
      this.player.x = 578 * ts;
      this.player.y = 24 * ts - 44;
    }
    this.player.vx = 0;
    this.player.vy = 0;
    this.snapCameraToPlayer();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
    this.showToast(`Teleported: ${zone}`);
  }

  debugSpawnEnemy(type: EnemyType): void {
    const spawnX = clamp(this.player.x + this.player.facing * 140, 96, (WORLD_WIDTH_TILES - 5) * 32);
    const enemy = this.makeEnemy(`dbg_${type}_${Date.now()}`, type, spawnX, this.player.y - 16, spawnX - 240, spawnX + 240);
    this.enemies.push(enemy);
    this.setScreen('playing');
    this.showToast(`Spawned ${enemy.name}`);
  }

  debugGrantSouls(amount = 500): void {
    this.save.ashShards += amount;
    this.player.hp = this.player.maxHp;
    this.player.flasks = this.player.maxFlasks;
    this.player.ultimate = 100;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
    this.showToast(`+${amount} Ash Shards & Full Restore`);
  }

  toggleDebugInvincible(): boolean {
    this.debugInvincible = !this.debugInvincible;
    this.pushHud(true);
    return this.debugInvincible;
  }

  isDebugInvincible(): boolean {
    return this.debugInvincible;
  }

  private persistSave(): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(SAVE_STORAGE_KEY, serializeSaveData(this.save));
  }

  private persistMeta(): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(META_STORAGE_KEY, serializeProfileMeta(this.meta));
  }

  private advanceTutorialTo(next: TutorialStepId, toast?: string): void {
    if (this.save.tutorialCompleted) return;
    if (isTutorialStepAtOrPast(this.save.tutorialStep, next)) return;
    this.save.tutorialStep = next;
    if (next === 'complete') {
      this.save.tutorialCompleted = true;
      this.save.tutorialCompletedOnce = true;
      this.meta.tutorialCompletedOnce = true;
      this.persistMeta();
    }
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    if (toast) this.showToast(toast);
    this.pushHud(true);
  }

  private clearPools(): void {
    for (const p of this.particles) p.active = false;
    for (const pr of this.projectiles) pr.active = false;
    for (const w of this.waves) w.active = false;
    for (const f of this.floatingNumbers) f.active = false;
  }

  private spawnWorldEnemies(keepDefeatedBosses: boolean): void {
    const built = buildAshenVillageMap();
    this.enemies = [];
    const hpMult = DIFFICULTY_MODIFIERS[this.save.settings.difficulty].enemyHp;

    for (const def of built.enemySpawns) {
      if (keepDefeatedBosses) {
        if (def.type === 'captain' && this.save.defeatedBosses.includes('captain_miniboss')) continue;
        if (def.type === 'warden' && this.save.defeatedBosses.includes('warden_miniboss')) continue;
        if (def.type === 'boss' && this.save.defeatedBosses.includes('boss_vaelkor')) continue;
      }
      if (def.id === 'tut_ranged_target' && isTutorialStepAtOrPast(this.save.tutorialStep, 'heal_flask')) {
        continue;
      }
      if (def.id.startsWith('tut_ult_') && isTutorialStepAtOrPast(this.save.tutorialStep, 'lore_scroll')) {
        continue;
      }
      if (def.id.startsWith('tut_hollow_') && this.save.tutorialCompleted) {
        continue;
      }
      const enemy = this.makeEnemy(
        def.id,
        def.type,
        def.x,
        def.y,
        def.patrolMinX,
        def.patrolMaxX,
        def.customHp,
        def.customName
      );
      if (def.type !== 'dummy' && def.type !== 'construct' && def.type !== 'target') {
        enemy.maxHp = Math.round(enemy.maxHp * hpMult);
        enemy.hp = enemy.maxHp;
      }
      this.enemies.push(enemy);
    }
  }

  private makeEnemy(
    id: string,
    type: EnemyType,
    x: number,
    y: number,
    patrolMinX: number,
    patrolMaxX: number,
    customHp?: number,
    customName?: string
  ): EnemySim {
    const cfg: Record<
      EnemyType,
      { name: string; w: number; h: number; hp: number; souls: number; shielded: boolean }
    > = {
      dummy: { name: 'Training Dummy', w: 24, h: 44, hp: 240, souls: 0, shielded: false },
      construct: { name: 'Parry Construct', w: 26, h: 44, hp: 180, souls: 0, shielded: false },
      target: { name: 'Spirit Crystal', w: 24, h: 42, hp: 20, souls: 0, shielded: false },
      hollow: { name: 'Ash Hollow', w: 24, h: 38, hp: 56, souls: 35, shielded: false },
      archer: { name: 'Cinder Archer', w: 22, h: 40, hp: 46, souls: 45, shielded: false },
      shieldbearer: { name: 'Ironbound Sentinel', w: 28, h: 44, hp: 96, souls: 75, shielded: true },
      ambusher: { name: 'Cinder Stalker', w: 24, h: 38, hp: 62, souls: 55, shielded: false },
      elite: { name: 'Ashwarden Brute', w: 32, h: 48, hp: 155, souls: 125, shielded: true },
      captain: { name: 'Ashbound Captain', w: 34, h: 56, hp: 260, souls: 200, shielded: false },
      warden: { name: 'Crypt Warden', w: 40, h: 60, hp: 330, souls: 280, shielded: false },
      boss: { name: 'Vaelkor, Herald of Ash', w: 38, h: 68, hp: 640, souls: 600, shielded: false },
    };
    const c = cfg[type];
    const hp = customHp ?? c.hp;
    return {
      id,
      type,
      name: customName ?? c.name,
      x,
      y,
      w: c.w,
      h: c.h,
      vx: 0,
      vy: 0,
      facing: -1,
      grounded: false,
      hp,
      maxHp: hp,
      patrolMinX,
      patrolMaxX,
      patrolDir: 1,
      aiState: type === 'dummy' || type === 'target' ? 'idle' : type === 'ambusher' ? 'ambush_wait' : 'patrol',
      stateTimer: 0.4,
      attackCooldown: 0.5,
      attackKind: type === 'archer' ? 'shoot' : 'melee',
      parryable: true,
      hasHitPlayerThisSwing: false,
      shieldedFront: c.shielded,
      phase: 1,
      hitFlashTimer: 0,
      koTimer: 0,
      soulsReward: c.souls,
      statuses: [],
      aimAngle: Math.PI,
    };
  }

  private snapCameraToPlayer(): void {
    const anchorX = this.player.x + this.player.w * 0.5;
    const anchorY = this.player.y + 8;
    this.player.capePoints = this.player.capePoints.map(() => ({ x: anchorX, y: anchorY }));
    this.player.afterimages = [];
    const targetX = this.player.x + this.player.w * 0.5 - this.viewW * 0.5;
    const targetY = this.player.y + this.player.h * 0.5 - this.viewH * 0.54;
    const maxCamX = WORLD_WIDTH_TILES * this.map.tileSize - this.viewW;
    const maxCamY = WORLD_HEIGHT_TILES * this.map.tileSize - this.viewH;
    this.cameraX = clamp(targetX, 0, Math.max(0, maxCamX));
    this.cameraY = clamp(targetY, 0, Math.max(0, maxCamY));
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 2.8;
  }

  private loop = (ts: number) => {
    this.rafId = null;
    if (!this.mounted) return;

    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

    this.pollGamepad();

    if (this.screen === 'playing') {
      this.updateSimulation(dt);
    } else if (this.screen === 'title' || this.screen === 'character') {
      soundEngine.setMusicIntensity('silent');
    } else {
      soundEngine.setMusicIntensity('ambient');
    }

    if (this.ctx && (this.screen === 'playing' || this.needsStaticRender)) {
      this.needsStaticRender = false;
      this.renderer.render(this.ctx, this.viewW, this.viewH, {
        map: this.map,
        props: this.props,
        player: this.player,
        character: this.save.character,
        enemies: this.enemies,
        projectiles: this.projectiles,
        waves: this.waves,
        cryptTraps: this.cryptTraps,
        particles: this.particles,
        floatingNumbers: this.floatingNumbers,
        cameraX: this.cameraX,
        cameraY: this.cameraY,
        shakeX: this.shakeX,
        shakeY: this.shakeY,
        time: this.worldTime,
        shortcutOpen: this.save.shortcutOpen,
        awakeningGateOpen: this.save.awakeningGateOpen,
        tunnelWallBroken: this.save.tunnelWallBroken,
        hasCryptKey: this.save.hasCryptKey,
        cryptPuzzleSolved: this.save.cryptPuzzleSolved,
        sanctumGateOpen: this.save.sanctumGateOpen,
        cryptRunesLit: new Set(this.save.cryptRunesLit),
        litBraziers: new Set(this.save.litBraziers),
        droppedShards: this.save.droppedShards,
        collectedItemIds: new Set(this.save.unlockedItemIds),
        lockOnTargetId: this.findLockOnTarget()?.id ?? null,
        bossArenaActive: this.bossArenaActive || this.captainArenaActive,
        closedTutorialBarrierCols: this.getClosedTutorialBarriers(),
        highlightedPropId: this.getHighlightedPropId(),
        crackedStoneBroken: this.crackedStoneBroken,
        collapsingDoorDrop: this.collapsingDoorDrop,
        cinematicProgress:
          this.save.tutorialStep === 'intro' ? clamp(this.cinematicTimer / 2.0, 0, 1) : 1,
        spiritRealm: this.spiritRealm,
      });
    }

    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.virtualActionsJustPressed.clear();

    if (this.screen === 'playing' || this.needsStaticRender) {
      if (typeof navigator !== 'undefined' && navigator.webdriver) {
        this.webdriverTimerId = window.setTimeout(() => {
          this.webdriverTimerId = null;
          this.scheduleLoop();
        }, 45);
      } else {
        this.scheduleLoop();
      }
    }
  };

  private pollGamepad(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const gp = pads[0];
    if (!gp) return;

    const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
    const mapAction = (idx: number, action: ActionKey) => {
      const pressed = btn(idx);
      const prev = this.prevGamepadButtons[idx] ?? false;
      if (pressed && !prev) this.virtualActionsJustPressed.add(action);
      if (pressed) this.virtualActionsDown.add(action);
      else if (prev) this.virtualActionsDown.delete(action);
      this.prevGamepadButtons[idx] = pressed;
    };

    const ax = gp.axes[0] ?? 0;
    if (ax < -0.35 || btn(14)) this.virtualActionsDown.add('left');
    else if (!this.keysDown.has(this.save.settings.keyBindings.left)) this.virtualActionsDown.delete('left');

    if (ax > 0.35 || btn(15)) this.virtualActionsDown.add('right');
    else if (!this.keysDown.has(this.save.settings.keyBindings.right)) this.virtualActionsDown.delete('right');

    mapAction(0, 'jump');
    mapAction(1, 'dash');
    mapAction(2, 'lightAttack');
    mapAction(3, 'heavyAttack');
    mapAction(4, 'parry');
    mapAction(5, 'ranged');
    mapAction(6, 'ultimate');
    mapAction(7, 'heal');
    mapAction(12, 'interact');
  }

  private updateSimulation(dt: number): void {
    this.worldTime += dt;

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 2.1);
      const shakeMag = this.save.settings.screenShake ? this.trauma * this.trauma * 14 : 0;
      this.shakeX = (Math.random() * 2 - 1) * shakeMag;
      this.shakeY = (Math.random() * 2 - 1) * shakeMag;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }

    this.player.hitFlashTimer = Math.max(0, this.player.hitFlashTimer - dt);
    this.player.healFlashTimer = Math.max(0, this.player.healFlashTimer - dt);
    this.player.ghostHp += (this.player.hp - this.player.ghostHp) * Math.min(1, dt * 4.5);
    this.updateParticles(dt);
    this.updateFloatingNumbers(dt);

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }
    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer -= dt;
      if (this.bossBannerTimer <= 0) this.bossBanner = null;
    }

    if (this.pendingDeathTimer > 0) {
      this.pendingDeathTimer -= dt;
      if (this.pendingDeathTimer <= 0) this.triggerDefeatModal();
      return;
    }
    if (this.pendingVictoryTimer > 0) {
      this.pendingVictoryTimer -= dt;
      if (this.pendingVictoryTimer <= 0) this.triggerVictoryModal();
    }

    // Active Mercy Choice pauses simulation until chosen
    if (this.activeMercy) {
      this.pushHud(false);
      return;
    }

    // Active Cinematic QTE updates in real-time
    if (this.activeQte) {
      this.updateActiveQte(dt);
      this.pushHud(false);
      return;
    }

    // Active Spirit Realm bullet-hell sub-encounter
    if (this.spiritRealm?.active) {
      this.updateSpiritRealm(dt);
      this.pushHud(false);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= dt;
      if (this.slowMoTimer <= 0) this.timeScale = 1;
    }

    const simDt = dt * this.timeScale;
    this.runTime += simDt;

    this.updatePlayer(simDt);
    this.updateTutorialSequence(simDt);
    this.updateCryptTraps(simDt);
    this.updateEnemies(simDt);
    this.updateProjectiles(simDt);
    this.updateHazardWaves(simDt);
    this.updateCamera(dt);
    this.updateMusicState();
    this.pushHud(false);
  }

  private updateActiveQte(dt: number): void {
    const q = this.activeQte;
    if (!q) return;
    q.elapsed += dt;

    if (q.kind === 'timing') {
      q.progress = Math.min(1, q.elapsed / q.duration);
      if (this.isActionJustPressed('lightAttack') || this.isActionJustPressed('jump') || this.isActionJustPressed('parry')) {
        this.submitQteAction('hit');
        return;
      }
    } else if (q.kind === 'dodge') {
      if (this.isActionJustPressed('dash')) {
        this.submitQteAction('dash');
        return;
      }
      if (this.isActionJustPressed('left')) {
        this.submitQteAction('left');
        return;
      }
      if (this.isActionJustPressed('right')) {
        this.submitQteAction('right');
        return;
      }
    } else if (q.kind === 'mash') {
      q.progress = Math.max(0, q.progress - dt * 0.14);
      if (this.isActionJustPressed('lightAttack') || this.isActionJustPressed('interact')) {
        this.submitQteAction('hit');
        return;
      }
    } else if (q.kind === 'hold') {
      if (this.isActionDown('interact') || this.isActionDown('dash') || this.isActionDown('parry')) {
        q.progress = Math.min(1, q.progress + dt * 0.85);
        if (q.progress >= 0.98) {
          this.activeQte = null;
          this.timeScale = 1;
          q.onResolve(true);
          this.pushHud(true);
          return;
        }
      } else {
        q.progress = Math.max(0, q.progress - dt * 0.35);
      }
    }

    if (q.elapsed >= q.duration) {
      this.activeQte = null;
      this.timeScale = 1;
      q.onResolve(false);
      this.pushHud(true);
    }
  }

  private startSpiritRealm(
    context: 'vaelkor_p3' | 'chapel_trial',
    title: string,
    duration: number
  ): void {
    this.spiritRealm = {
      active: true,
      context,
      title,
      soulX: 0,
      soulY: 0.35,
      soulHp: 100,
      soulMaxHp: 100,
      iframeTimer: 0.4,
      dashCooldown: 0,
      elapsed: 0,
      duration,
      waveTimer: 0.2,
      waveIndex: 0,
      bullets: [],
    };
    soundEngine.playUltimate();
    this.pushHud(true);
  }

  private updateSpiritRealm(dt: number): void {
    const sr = this.spiritRealm;
    if (!sr) return;

    sr.elapsed += dt;
    sr.iframeTimer = Math.max(0, sr.iframeTimer - dt);
    sr.dashCooldown = Math.max(0, sr.dashCooldown - dt);

    // Move Soul Core with WASD / Arrow keys
    const mx = (this.isActionDown('right') ? 1 : 0) - (this.isActionDown('left') ? 1 : 0);
    const downKey = this.isActionDown('crouch') || this.keysDown.has('ArrowDown');
    const upKey = this.isActionDown('jump') || this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp');
    const my = (downKey ? 1 : 0) - (upKey ? 1 : 0);

    let speed = 1.25;
    if (this.isActionJustPressed('dash') && sr.dashCooldown <= 0) {
      sr.iframeTimer = 0.28;
      sr.dashCooldown = 0.7;
      speed = 3.2;
      soundEngine.playDash();
    }

    const len = Math.hypot(mx, my);
    if (len > 0) {
      sr.soulX = clamp(sr.soulX + (mx / len) * speed * dt, -0.88, 0.88);
      sr.soulY = clamp(sr.soulY + (my / len) * speed * dt, -0.88, 0.88);
    }

    // Spawn geometric Spirit Realm projectile patterns
    sr.waveTimer -= dt;
    if (sr.waveTimer <= 0) {
      sr.waveIndex += 1;
      sr.waveTimer = sr.context === 'vaelkor_p3' ? 0.65 : 0.78;
      if (sr.waveIndex % 3 === 1) {
        // Radial ember ring from center-top
        const count = 10;
        const rot = sr.waveIndex * 0.35;
        for (let i = 0; i < count; i++) {
          const ang = rot + (i / count) * Math.PI * 2;
          sr.bullets.push({
            x: 0,
            y: -0.65,
            vx: Math.cos(ang) * 0.68,
            vy: Math.sin(ang) * 0.68,
            radius: 0.045,
            color: '#f97316',
            life: 4.0,
          });
        }
      } else if (sr.waveIndex % 3 === 2) {
        // Aimed 3-fan burst toward Soul Core
        const baseAng = Math.atan2(sr.soulY - -0.85, sr.soulX - 0);
        for (const offset of [-0.28, 0, 0.28]) {
          const ang = baseAng + offset;
          sr.bullets.push({
            x: 0,
            y: -0.85,
            vx: Math.cos(ang) * 0.92,
            vy: Math.sin(ang) * 0.92,
            radius: 0.05,
            color: '#fbbf24',
            life: 3.5,
          });
        }
      } else {
        // Horizontal sweeping soul lanes
        const fromLeft = sr.waveIndex % 2 === 0;
        for (const rowY of [-0.55, 0.0, 0.55]) {
          sr.bullets.push({
            x: fromLeft ? -0.95 : 0.95,
            y: rowY + (Math.random() - 0.5) * 0.16,
            vx: fromLeft ? 0.85 : -0.85,
            vy: 0,
            radius: 0.045,
            color: '#38bdf8',
            life: 3.2,
          });
        }
      }
    }

    // Integrate bullets & check Soul Core collision
    for (let i = sr.bullets.length - 1; i >= 0; i--) {
      const b = sr.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || Math.abs(b.x) > 1.15 || Math.abs(b.y) > 1.15) {
        sr.bullets.splice(i, 1);
        continue;
      }
      if (sr.iframeTimer <= 0 && Math.hypot(b.x - sr.soulX, b.y - sr.soulY) < b.radius + 0.05) {
        sr.bullets.splice(i, 1);
        sr.soulHp = Math.max(0, sr.soulHp - 18);
        sr.iframeTimer = 0.5;
        this.trauma = 0.35;
        soundEngine.playPlayerHurt();
        if (sr.soulHp <= 0) {
          this.finishSpiritRealm(false);
          return;
        }
      }
    }

    if (sr.elapsed >= sr.duration) {
      this.finishSpiritRealm(true);
    }
  }

  private finishSpiritRealm(survived: boolean): void {
    const sr = this.spiritRealm;
    this.spiritRealm = null;
    if (!sr) return;

    if (sr.context === 'chapel_trial') {
      if (survived) {
        this.save.chapelTrialCleared = true;
        this.save.resolve = clamp(this.save.resolve + 10, 0, 100);
        this.save.ashShards += 150;
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        soundEngine.playVictory();
        this.showToast('Spirit Communion Mastered (+10 Resolve, +150 Ash Shards)');
      } else {
        this.player.hp = Math.max(15, this.player.hp - 22);
        this.showToast('Spirit Echoes Overwhelmed You · Retreat & Recover');
      }
    } else if (sr.context === 'vaelkor_p3') {
      const boss = this.enemies.find((e) => e.id === 'boss_vaelkor');
      if (survived && boss) {
        this.openBossMercyChoice(boss, 'vaelkor');
      } else if (boss) {
        this.player.hp = Math.max(12, this.player.hp - 26);
        boss.hp = Math.round(boss.maxHp * 0.36);
        boss.aiState = 'recover';
        boss.stateTimer = 0.9;
        soundEngine.playPlayerHurt();
        this.showToast('Soul Integrity Shattered! Strike Vaelkor Back Into Submission!');
      }
    }
    this.pushHud(true);
  }

  private openBossMercyChoice(enemy: EnemySim, bossKey: 'captain' | 'warden' | 'vaelkor'): void {
    enemy.hp = 1;
    enemy.aiState = 'kneeling';
    enemy.vx = 0;
    this.timeScale = 0.2;

    if (bossKey === 'captain') {
      this.activeMercy = {
        enemyId: enemy.id,
        bossKey,
        info: {
          enemyId: enemy.id,
          name: 'Ashbound Captain',
          title: 'Weakened · Former Watchman of the Gate',
          spareSummary: "+15 Resolve · Captain's Oath Ring & Crypt Key",
          defeatSummary: '+220 Ash Shards · Warrior Honor & Crypt Key',
          absorbSummary: '-18 Resolve · Gain Ashbound Cleave (+18% ATK) & Crypt Key',
        },
      };
    } else if (bossKey === 'warden') {
      this.activeMercy = {
        enemyId: enemy.id,
        bossKey,
        info: {
          enemyId: enemy.id,
          name: 'Crypt Warden',
          title: 'Weakened · Bound Jailer of the Seal',
          spareSummary: '+15 Resolve · Cinder Edge, Plate & Village Seal',
          defeatSummary: '+320 Ash Shards · Cinder Edge, Plate & Village Seal',
          absorbSummary: "-20 Resolve · Gain Warden's Bulwark (+5 DEF/+30 HP) & Village Seal",
        },
      };
    } else {
      this.activeMercy = {
        enemyId: enemy.id,
        bossKey,
        info: {
          enemyId: enemy.id,
          name: 'Vaelkor, Herald of Ash',
          title: 'Shattered Ember · Decide His Fate',
          spareSummary: '+18 Resolve · Merciful Dawn Ending & Dawnbreaker Fragment',
          defeatSummary: '+600 Ash Shards · Sentinel Vow Ending & Dawnbreaker Fragment',
          absorbSummary: "-25 Resolve · Gain Vaelkor's Nova (+35% Ult) & Usurper Ending",
        },
      };
    }
    this.pushHud(true);
  }

  private updateCryptTraps(dt: number): void {
    const px = this.player.x + this.player.w * 0.5;
    if (px < 460 * this.map.tileSize || px > 540 * this.map.tileSize) return;

    for (const trap of this.cryptTraps) {
      trap.activeFlashTimer = Math.max(0, trap.activeFlashTimer - dt);
      trap.timer += dt;
      if (trap.timer >= trap.period) {
        trap.timer = 0;
        trap.activeFlashTimer = 0.35;
        if (trap.kind === 'ember_jet') {
          this.spawnWave(trap.x - 10, trap.y - 36, trap.dir * 190, 20, 36, 16, 0.85, '#f97316', false);
        } else {
          this.spawnProjectile(false, trap.x, trap.y - 16, trap.dir * 320, 0, 5, 14, '#fbbf24', 0);
        }
        soundEngine.playTelegraph();
      }
    }
  }

  private updateTutorialSequence(dt: number): void {
    const ts = this.map.tileSize;
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const step = this.save.tutorialStep;

    if (step === 'intro') {
      this.cinematicTimer += dt;
      if (Math.random() < 0.35) {
        this.spawnParticle(
          pcx + (Math.random() - 0.5) * 34,
          p.y + p.h - 4,
          (Math.random() - 0.5) * 14,
          -36 - Math.random() * 24,
          2.2,
          0.7,
          '#fbbf24',
          -15
        );
      }
      if (
        this.cinematicTimer >= 2.0 ||
        this.isActionDown('left') ||
        this.isActionDown('right') ||
        this.isActionJustPressed('jump') ||
        this.isActionJustPressed('lightAttack')
      ) {
        this.cinematicTimer = 2.0;
        this.advanceTutorialTo('move_run');
      }
    }

    if (!this.save.tutorialCompleted && !isTutorialStepAtOrPast(step, 'light_combo')) {
      this.collapsingDoorDrop = 0.74 + Math.sin(this.worldTime * 3.8) * 0.11;
    } else {
      this.collapsingDoorDrop = 0.14;
    }

    if (pcx >= 13 * ts && pcx <= 26 * ts && p.y + p.h > 25.1 * ts) {
      const respawnX = pcx < 18.5 * ts ? 12 * ts : 18 * ts;
      p.x = respawnX;
      p.y = 22 * ts - 44;
      p.vx = 0;
      p.vy = 0;
      p.doubleJumpUsed = false;
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 10, '#94a3b8', 110, -40);
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 10, 'RETRY JUMP', '#38bdf8', 0.95);
    }

    if (!this.save.tutorialCompleted) {
      if (step === 'move_run' && pcx >= 10.5 * ts) {
        this.advanceTutorialTo('jump_gap');
      } else if (step === 'jump_gap' && pcx >= 17 * ts && p.y <= 22 * ts) {
        this.advanceTutorialTo('double_jump');
      } else if (step === 'double_jump' && pcx >= 26 * ts && p.y <= 21 * ts) {
        this.advanceTutorialTo('wall_jump');
      } else if (step === 'wall_jump' && pcx >= 35 * ts && p.y <= 13 * ts) {
        this.advanceTutorialTo('dash_passage');
      } else if (step === 'dash_passage' && pcx >= 46.5 * ts) {
        this.advanceTutorialTo('light_combo', 'Entered Proving Sanctum');
      }

      if (step === 'dodge_sweep') {
        this.sweeperTimer += dt;
        if (this.sweeperTimer >= 1.85) {
          this.sweeperTimer = 0;
          this.spawnWave(72 * ts, 22 * ts - 34, -175, 24, 34, 12, 1.25, '#ef4444', false);
          soundEngine.playTelegraph();
        }
      }

      if (step === 'heal_flask' && !this.healScorched && pcx >= 87.5 * ts) {
        this.healScorched = true;
        const targetHp = Math.max(18, Math.round(p.maxHp * 0.6));
        if (p.hp > targetHp) {
          p.hp = targetHp;
          p.hitFlashTimer = 0.16;
          soundEngine.playPlayerHurt();
          this.spawnBurst(pcx, p.y + p.h * 0.5, 14, '#ef4444', 180, -50);
          this.spawnFloatNumber(pcx, p.y - 10, 'ASH SCORCH', '#ef4444', 1.0);
        }
        if (p.flasks <= 0) p.flasks = 1;
      }

      if (pcx >= VILLAGE_OFFSET_X * ts) {
        this.advanceTutorialTo('complete', 'Ashen Village Reached');
      }
    }

    if (pcx >= 127 * ts && pcx <= 148 * ts) {
      this.tgSweeperTimer += dt;
      if (this.tgSweeperTimer >= 3.2) {
        this.tgSweeperTimer = 0;
        this.spawnWave(146 * ts, 22 * ts - 34, -165, 20, 34, 12, 1.5, '#f97316', false);
      }
    }

    for (const prop of this.props) {
      if (
        prop.kind === 'celestial_well' &&
        Math.abs(pcx - prop.x) < 44 &&
        Math.abs(p.y + p.h - prop.y) < 58
      ) {
        if (p.ultimate < 100) {
          p.ultimate = Math.min(100, p.ultimate + 45 * dt);
          if (Math.random() < 0.3) {
            this.spawnParticle(
              pcx + (Math.random() - 0.5) * 26,
              p.y + p.h,
              0,
              -55,
              2.5,
              0.55,
              '#fbbf24',
              -20
            );
          }
        }
      }
    }

    for (const e of this.enemies) {
      if (
        e.aiState !== 'dead' &&
        (e.type === 'dummy' ||
          e.id.startsWith('tg_') ||
          (e.id === 'tut_construct' && !isTutorialStepAtOrPast(step, 'spirit_bolt'))) &&
        e.hp < e.maxHp * 0.35
      ) {
        e.hp = e.maxHp;
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const stats = this.stats;

    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 16);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 16);

    p.iframeTimer = Math.max(0, p.iframeTimer - dt);
    p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
    p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
    this.wallCoyoteTimer = Math.max(0, this.wallCoyoteTimer - dt);
    p.parryCooldownTimer = Math.max(0, p.parryCooldownTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;

    // Recover Dropped Ash Shards if walking over remnant
    if (this.save.droppedShards) {
      const dx = p.x + p.w * 0.5 - this.save.droppedShards.x;
      const dy = p.y + p.h - this.save.droppedShards.y;
      if (Math.hypot(dx, dy) < 36) {
        const rec = recoverDroppedAshShards(this.save.ashShards, this.save.droppedShards);
        this.save.ashShards = rec.ashShards;
        this.save.droppedShards = null;
        soundEngine.playShrineRest();
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 22, '#fbbf24', 200, -70);
        this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, `+${rec.recoveredAmount} RECLAIMED`, '#fbbf24', 1.2);
        this.showToast(`Reclaimed ${rec.recoveredAmount} Lost Ash Shards!`);
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
      }
    }

    if (this.isActionJustPressed('interact')) {
      this.tryInteract();
    }

    // [C] Spare nearby weakened non-boss enemy, [V] Use Ash Tonic
    if (this.keysJustPressed.has('KeyC')) {
      this.spareNearbyWeakenedEnemy();
    }
    if (this.keysJustPressed.has('KeyV')) {
      this.useAshTonic();
    }

    // Healing Flask ([R])
    if (
      this.isActionJustPressed('heal') &&
      p.flasks > 0 &&
      (p.hp < p.maxHp || this.save.tutorialStep === 'heal_flask')
    ) {
      p.flasks -= 1;
      const healAmt = stats.flaskHealAmount;
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      p.healFlashTimer = 0.35;
      soundEngine.playHeal();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 16, '#34d399', 150, -60);
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 10, `+${healAmt}`, '#34d399', 1.1);
      if (this.save.tutorialStep === 'heal_flask') {
        this.advanceTutorialTo('ultimate_blast', 'Vitality Restored');
      }
    }

    const moveLeft = this.isActionDown('left');
    const moveRight = this.isActionDown('right');
    const inputDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
    p.crouching = p.grounded && this.isActionDown('crouch') && p.dashTimer <= 0;

    if (this.isActionJustPressed('jump')) {
      p.jumpBufferTimer = PHYSICS.jumpBufferTime;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Dash ([Shift]) + Hold Sprint
    if (
      this.isActionJustPressed('dash') &&
      p.dashCooldownTimer <= 0 &&
      p.dashTimer <= 0 &&
      p.stamina >= 16
    ) {
      p.stamina -= 16;
      p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay;
      p.dashDir = inputDir !== 0 ? (inputDir as 1 | -1) : p.facing;
      p.facing = p.dashDir;
      p.dashTimer = PHYSICS.dashDuration;
      p.dashCooldownTimer = stats.dashCooldown;
      p.iframeTimer = Math.max(p.iframeTimer, PHYSICS.dashIframeDuration);
      p.vy = 0;
      p.heavyCharging = false;
      p.scaleX = 1.25;
      p.scaleY = 0.8;
      soundEngine.playDash();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.6, 10, '#fbbf24', 180, 0);
    }

    // Hold Shift while moving on ground -> Sprint!
    p.isSprinting =
      p.dashTimer <= 0 &&
      p.grounded &&
      !p.crouching &&
      !p.isGuarding &&
      inputDir !== 0 &&
      this.isActionDown('dash') &&
      p.stamina > 2;
    if (p.isSprinting) {
      p.stamina = Math.max(0, p.stamina - COMBAT.sprintStaminaPerSec * dt);
      p.staminaRegenDelayTimer = 0.28;
    }

    // Parry (Tap [L]) & Block/Guard (Hold [L])
    if (
      this.isActionJustPressed('parry') &&
      p.parryCooldownTimer <= 0 &&
      p.dashTimer <= 0 &&
      p.stamina >= COMBAT.parryStaminaCost
    ) {
      p.stamina -= COMBAT.parryStaminaCost;
      p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay * 0.7;
      p.parryTimer = stats.parryWindow;
      p.parryCooldownTimer = COMBAT.parryCooldown;
      p.heavyCharging = false;
      p.holdParryTime = 0;
      soundEngine.playSlash(0);
    }
    if (this.isActionDown('parry') && p.dashTimer <= 0 && p.attackTimer <= 0 && p.stamina > 4) {
      p.holdParryTime += dt;
      p.isGuarding = p.holdParryTime >= 0.16;
    } else {
      p.holdParryTime = 0;
      p.isGuarding = false;
    }

    // Stamina regen (slower while guarding)
    if (p.staminaRegenDelayTimer > 0) {
      p.staminaRegenDelayTimer -= dt;
    } else if (!p.isSprinting) {
      const regenMult = p.isGuarding ? 0.35 : 1;
      p.stamina = Math.min(p.maxStamina, p.stamina + stats.staminaRegen * regenMult * dt);
    }

    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].alpha -= dt * 5;
      if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
    }

    if (this.isActionJustPressed('ultimate') && p.ultimate >= 100 && p.dashTimer <= 0) {
      this.performUltimate();
    }

    if (
      this.isActionJustPressed('ranged') &&
      p.attackTimer <= 0 &&
      p.dashTimer <= 0 &&
      p.stamina >= COMBAT.rangedStaminaCost
    ) {
      this.performRangedBolt();
    }

    if (this.isActionDown('heavyAttack') && p.attackTimer <= 0 && p.dashTimer <= 0) {
      if (!p.heavyCharging && p.stamina >= COMBAT.heavyStaminaCost) {
        p.heavyCharging = true;
        p.heavyChargeTime = 0;
      }
      if (p.heavyCharging) {
        p.heavyChargeTime += dt;
        if (p.heavyChargeTime >= 0.75) {
          this.performHeavyAttack(true);
        }
      }
    } else if (p.heavyCharging) {
      this.performHeavyAttack(p.heavyChargeTime >= COMBAT.heavyChargeThreshold);
    }

    if (
      this.isActionJustPressed('lightAttack') &&
      p.attackTimer <= 0 &&
      p.dashTimer <= 0 &&
      !p.heavyCharging &&
      p.stamina >= COMBAT.lightStaminaCost
    ) {
      this.performLightAttack();
    }

    if (p.attackTimer > 0) {
      p.attackTimer -= dt;
      if (p.attackKind === 'light' || p.attackKind === 'heavy') {
        const progress = 1 - p.attackTimer / Math.max(0.01, p.attackDuration);
        if (progress >= 0.15 && progress <= 0.68) {
          this.checkPlayerMeleeHits();
        }
      }
      if (p.attackTimer <= 0) {
        p.attackKind = 'none';
      }
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * PHYSICS.dashSpeed;
      p.vy = 0;
      if (Math.random() < 0.75) {
        p.afterimages.push({ x: p.x, y: p.y, facing: p.facing, alpha: 0.85 });
      }
    } else {
      if (p.wallJumpLockTimer <= 0) {
        if (inputDir !== 0) {
          p.facing = inputDir as 1 | -1;
          const accel = p.grounded ? PHYSICS.moveAccel : PHYSICS.airAccel;
          const maxSpd = p.crouching
            ? PHYSICS.maxRunSpeed * PHYSICS.crouchSpeedFactor
            : p.heavyCharging
            ? PHYSICS.maxRunSpeed * 0.45
            : p.isGuarding
            ? PHYSICS.maxRunSpeed * 0.55
            : p.isSprinting
            ? PHYSICS.maxRunSpeed * PHYSICS.sprintSpeedFactor
            : PHYSICS.maxRunSpeed;
          p.vx = clamp(p.vx + inputDir * accel * dt, -maxSpd, maxSpd);
        } else {
          const decel = p.grounded ? PHYSICS.moveDecel : PHYSICS.airDecel;
          if (Math.abs(p.vx) <= decel * dt) p.vx = 0;
          else p.vx -= Math.sign(p.vx) * decel * dt;
        }
      }

      if (p.grounded) {
        p.coyoteTimer = PHYSICS.coyoteTime;
        p.doubleJumpUsed = false;
      } else {
        p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
      }

      let jumpedThisTick = false;
      const dropThrough = p.grounded && p.crouching && p.jumpBufferTimer > 0;
      if (dropThrough) {
        p.jumpBufferTimer = 0;
        p.y += 6;
        p.grounded = false;
        p.coyoteTimer = 0;
      } else if (p.jumpBufferTimer > 0) {
        if (p.coyoteTimer > 0) {
          p.vy = PHYSICS.jumpVelocity;
          p.grounded = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          jumpedThisTick = true;
          p.scaleX = 0.84;
          p.scaleY = 1.2;
          soundEngine.playJump(false);
          this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 6, '#a8a29e', 90, -40);
        } else if (
          p.wallSlideDir !== 0 ||
          (!p.grounded && this.wallCoyoteTimer > 0 && this.wallContactDir !== 0)
        ) {
          const wDir = p.wallSlideDir !== 0 ? p.wallSlideDir : this.wallContactDir;
          p.vy = PHYSICS.wallJumpVy;
          p.vx = -wDir * PHYSICS.wallJumpVx;
          p.facing = (-wDir) as 1 | -1;
          p.wallJumpLockTimer = PHYSICS.wallJumpLockTime;
          this.wallCoyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.doubleJumpUsed = false;
          jumpedThisTick = true;
          p.scaleX = 0.85;
          p.scaleY = 1.18;
          soundEngine.playJump(true);
          this.spawnBurst(p.x + (wDir > 0 ? p.w : 0), p.y + p.h * 0.5, 8, '#cbd5e1', 120, -50);
        } else if (!p.doubleJumpUsed) {
          p.vy = PHYSICS.doubleJumpVelocity;
          p.doubleJumpUsed = true;
          p.jumpBufferTimer = 0;
          jumpedThisTick = true;
          p.scaleX = 0.86;
          p.scaleY = 1.16;
          soundEngine.playJump(true);
          this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 8, '#fbbf24', 120, 40);
        }
      }

      if (!jumpedThisTick && this.isActionJustReleased('jump') && p.vy < -180) {
        p.vy = Math.max(p.vy * PHYSICS.jumpCutFactor, -260);
      }

      p.vy = Math.min(PHYSICS.maxFallSpeed, p.vy + PHYSICS.gravity * dt);
      if (p.wallSlideDir !== 0 && p.vy > PHYSICS.wallSlideMaxSpeed) {
        p.vy = PHYSICS.wallSlideMaxSpeed;
        if (Math.random() < 0.35) {
          this.spawnParticle(
            p.x + (p.wallSlideDir > 0 ? p.w : 0),
            p.y + p.h * 0.4,
            -p.wallSlideDir * 25,
            -30,
            3,
            0.25,
            '#94a3b8',
            80
          );
        }
      }
    }

    const wasGrounded = p.grounded;
    const prevX = p.x;
    const dropFlag = p.crouching && this.isActionDown('jump');
    const extraOpenCols: number[] = [];
    if (this.save.awakeningGateOpen) extraOpenCols.push(AWAKENING_LEVER_GATE_COL);
    if (this.save.hasCryptKey) extraOpenCols.push(CRYPT_GATE_COL);
    if (this.save.cryptPuzzleSolved) extraOpenCols.push(CRYPT_PUZZLE_GATE_COL);
    if (this.save.sanctumGateOpen) extraOpenCols.push(SANCTUM_GATE_COL);

    const col = resolveTileCollision(
      this.map,
      { x: p.x, y: p.y, w: p.w, h: p.h },
      p.vx,
      p.vy,
      dt,
      dropFlag,
      this.save.shortcutOpen,
      SHORTCUT_GATE_COL,
      extraOpenCols
    );

    p.x = col.x;
    p.y = col.y;
    p.vx = col.vx;
    p.vy = col.vy;
    p.grounded = col.grounded;

    const ts = this.map.tileSize;
    // Underground tunnel secret wall bypass if broken
    if (this.save.tunnelWallBroken && p.y >= 26 * ts && col.onWallLeft && p.x <= (TUNNEL_SECRET_WALL_COL + 1) * ts) {
      // Allow moving west through broken tunnel wall
      const desiredX = prevX + p.vx * dt;
      if (desiredX < (TUNNEL_SECRET_WALL_COL + 1) * ts) {
        p.x = desiredX;
      }
    }

    // Dynamic tutorial barriers
    for (const barrierCol of this.getClosedTutorialBarriers()) {
      const bx = barrierCol * ts;
      if (p.y + p.h <= 10 * ts) continue;
      if (prevX + p.w <= bx + 4 && p.x + p.w > bx) {
        p.x = bx - p.w;
        p.vx = Math.min(0, p.vx);
      } else if (prevX >= bx + ts - 4 && p.x < bx + ts) {
        p.x = bx + ts;
        p.vx = Math.max(0, p.vx);
      } else if (p.x + p.w > bx && p.x < bx + ts) {
        if (p.x + p.w * 0.5 < bx + ts * 0.5) {
          p.x = bx - p.w;
          p.vx = Math.min(0, p.vx);
        } else {
          p.x = bx + ts;
          p.vx = Math.max(0, p.vx);
        }
      }
    }

    // Collapsing passage dash check
    if (this.collapsingDoorDrop > 0.52 && p.dashTimer <= 0 && p.y < 13 * ts) {
      const gx = 44 * ts;
      if (p.x + p.w > gx && p.x < gx + ts * 2) {
        p.x = gx - p.w;
        p.vx = 0;
        const dashKey = this.save.settings.keyBindings.dash.replace('ShiftLeft', 'Shift').replace('Key', '');
        this.spawnFloatNumber(gx, p.y - 8, `DASH [${dashKey}]`, '#fbbf24', 0.9);
      }
    }

    // Captain & Boss Arena locks
    if (this.captainArenaActive && p.x < 432 * ts) {
      p.x = 432 * ts;
      p.vx = Math.max(0, p.vx);
    }
    if (!this.save.hasCryptKey && p.x + p.w >= CRYPT_GATE_COL * ts - 4) {
      this.showToast("Warden's Crypt Locked · Defeat the Ashbound Captain for the Crypt Key");
    }
    if (!this.save.sanctumGateOpen && p.x + p.w >= SANCTUM_GATE_COL * ts - 4) {
      this.showToast('Sanctum Sealed · Return the Village Seal to Elder Oren');
    }
    if (this.bossArenaActive && p.x < (SANCTUM_GATE_COL + 1) * ts) {
      p.x = (SANCTUM_GATE_COL + 1) * ts;
      p.vx = Math.max(0, p.vx);
    }

    p.wallSlideDir = 0;
    if (p.grounded) {
      this.wallContactDir = 0;
      this.wallCoyoteTimer = 0;
    } else {
      if (p.vy > -260 && (col.onWallLeft || col.onWallRight)) {
        this.wallContactDir =
          col.onWallLeft && moveLeft
            ? -1
            : col.onWallRight && moveRight
            ? 1
            : col.onWallLeft
            ? -1
            : 1;
        this.wallCoyoteTimer = 0.12;
      }
      if (p.vy > 0) {
        if (col.onWallLeft && moveLeft) p.wallSlideDir = -1;
        else if (col.onWallRight && moveRight) p.wallSlideDir = 1;
      }
    }

    if (!wasGrounded && p.grounded) {
      p.scaleX = 1.22;
      p.scaleY = 0.78;
      soundEngine.playLand();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 5, '#78716c', 85, -25);
    }

    if (p.grounded) {
      p.walkCycle += Math.abs(p.vx) * dt;
    }

    const anchorX = p.x + p.w * 0.5 - p.facing * 6;
    const anchorY = p.y + (p.crouching ? 18 : 11);
    p.capePoints[0] = { x: anchorX, y: anchorY };
    for (let i = 1; i < p.capePoints.length; i++) {
      const prev = p.capePoints[i - 1];
      const cur = p.capePoints[i];
      const targetX = prev.x - p.facing * 5 - p.vx * 0.014;
      const targetY = prev.y + 5.5 + Math.sin(this.worldTime * 8 + i) * 1.1;
      cur.x += (targetX - cur.x) * Math.min(1, dt * 18);
      cur.y += (targetY - cur.y) * Math.min(1, dt * 18);
    }

    if (col.touchedHazard) {
      this.damagePlayer(18, p.x + p.w * 0.5, false);
    }

    const tx = Math.floor((p.x + p.w * 0.5) / ts);
    const ty = Math.floor((p.y + p.h * 0.5) / ts);
    const room = getRoomAtTile(tx, ty);
    if (!this.save.discoveredRooms.includes(room.id)) {
      this.save.discoveredRooms.push(room.id);
      this.persistSave();
      this.showToast(`Discovered: ${room.name}`);
    }

    // Trigger Captain Mini-Boss Banner
    if (
      room.id === 'ashen_graveyard' &&
      tx >= 434 &&
      !this.captainArenaActive &&
      !this.save.defeatedBosses.includes('captain_miniboss')
    ) {
      this.captainArenaActive = true;
      this.bossBanner = {
        name: 'Ashbound Captain',
        subtitle: 'Fallen Watchman of the Graveyard',
      };
      this.bossBannerTimer = 3.2;
      soundEngine.playTelegraph();
    }

    // Trigger Vaelkor Sanctum Arena
    if (
      room.id === 'sanctum' &&
      tx >= 577 &&
      !this.bossArenaActive &&
      !this.save.defeatedBosses.includes('boss_vaelkor')
    ) {
      this.bossArenaActive = true;
      this.bossBanner = {
        name: 'Vaelkor, Herald of Ash',
        subtitle: 'Keeper of the Shattered Ember',
      };
      this.bossBannerTimer = 3.6;
      soundEngine.playTelegraph();
    }
  }

  private performLightAttack(): void {
    const p = this.player;
    p.stamina -= COMBAT.lightStaminaCost;
    p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay;
    p.attackKind = 'light';
    p.attackDuration = 0.24;
    p.attackTimer = p.attackDuration;
    p.comboResetTimer = COMBAT.lightComboWindow;
    p.attackHitIds.clear();
    const nearStationary = this.enemies.some(
      (e) =>
        e.aiState !== 'dead' &&
        (e.type === 'dummy' || e.type === 'construct') &&
        Math.abs(e.x + e.w * 0.5 - (p.x + p.w * 0.5)) < 54
    );
    p.vx += p.facing * (nearStationary ? 18 : 70);
    soundEngine.playSlash(p.comboStep);
    p.comboStep = ((p.comboStep + 1) % 3) as 0 | 1 | 2;
  }

  private performHeavyAttack(fullyCharged: boolean): void {
    const p = this.player;
    p.heavyCharging = false;
    p.heavyChargeTime = 0;
    this.heavyWasCharged = fullyCharged;
    if (p.stamina < COMBAT.heavyStaminaCost) return;
    p.stamina -= COMBAT.heavyStaminaCost;
    p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay * 1.2;
    p.attackKind = 'heavy';
    p.attackDuration = 0.36;
    p.attackTimer = p.attackDuration;
    p.attackHitIds.clear();
    p.vx += p.facing * (fullyCharged ? 180 : 110);
    soundEngine.playHeavySlash();
    this.trauma = Math.min(1, this.trauma + 0.22);
  }

  private performRangedBolt(): void {
    const p = this.player;
    p.stamina -= COMBAT.rangedStaminaCost;
    p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay;
    p.attackKind = 'ranged';
    p.attackDuration = 0.18;
    p.attackTimer = 0.18;

    const ox = p.x + p.w * 0.5 + p.facing * 14;
    const oy = p.y + p.h * 0.42;
    const target = this.findLockOnTarget();
    let angle = p.facing > 0 ? 0 : Math.PI;
    if (target) {
      angle = Math.atan2(target.y + target.h * 0.45 - oy, target.x + target.w * 0.5 - ox);
    }
    const speed = 560;
    const { damage } = calculateAttackDamage({
      baseDamage: this.stats.baseDamage,
      attackMultiplier: COMBAT.rangedDamageMult,
      critRoll: Math.random(),
      critChance: this.stats.critChance,
      critMultiplier: this.stats.critMultiplier,
      isPlayerAttacking: true,
    });

    this.spawnProjectile(true, ox, oy, Math.cos(angle) * speed, Math.sin(angle) * speed, 6, damage, '#38bdf8', this.stats.burnDuration * 0.6);
    soundEngine.playSpiritBolt();
    this.spawnBurst(ox, oy, 6, '#38bdf8', 110, 0);
  }

  private performUltimate(): void {
    const p = this.player;
    p.ultimate = 0;
    p.iframeTimer = 0.8;
    p.attackKind = 'ultimate';
    p.attackDuration = 0.45;
    p.attackTimer = 0.45;
    soundEngine.playUltimate();
    this.trauma = 0.65;
    if (this.save.settings.hitstopEnabled) this.hitstopTimer = 0.06;

    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    this.spawnBurst(cx, cy, 32, '#fbbf24', 320, -80);

    this.spawnWave(cx, p.y + p.h - 40, -340, 26, 40, Math.round(this.stats.baseDamage * 2.2), 0.7, '#fbbf24', true);
    this.spawnWave(cx, p.y + p.h - 40, 340, 26, 40, Math.round(this.stats.baseDamage * 2.2), 0.7, '#fbbf24', true);

    let hitUltimateTarget = false;
    for (const enemy of this.enemies) {
      if (enemy.aiState === 'dead' || enemy.aiState === 'spared' || enemy.aiState === 'kneeling') continue;
      const dx = enemy.x + enemy.w * 0.5 - cx;
      const dy = enemy.y + enemy.h * 0.5 - cy;
      if (Math.hypot(dx, dy) <= 270) {
        if (enemy.id.startsWith('tut_ult_')) hitUltimateTarget = true;
        const res = calculateAttackDamage({
          baseDamage: this.stats.baseDamage,
          attackMultiplier: COMBAT.ultimateDamageMult * this.stats.ultimateMultiplier,
          critRoll: 0,
          critChance: 1,
          critMultiplier: 1.4,
          targetStunned: enemy.aiState === 'stunned',
          isPlayerAttacking: true,
        });
        this.damageEnemy(enemy, res.damage, true, Math.sign(dx) || p.facing, 280, true);
      }
    }
    if (this.save.tutorialStep === 'ultimate_blast' && hitUltimateTarget) {
      this.advanceTutorialTo('lore_scroll', 'Celestial Judgement Unleashed!');
    }
  }

  private checkPlayerMeleeHits(): void {
    const p = this.player;
    const isHeavy = p.attackKind === 'heavy';
    const reach = isHeavy ? 68 : 52;
    const hitX = p.facing > 0 ? p.x + p.w * 0.4 : p.x + p.w * 0.6 - reach;
    const hitY = p.y - 6;
    const hitH = p.h + 10;
    const ts = this.map.tileSize;

    // Awakening Cracked Stone Barrier
    if (!this.crackedStoneBroken && isHeavy && !p.attackHitIds.has('tut_cracked_stone')) {
      const stoneX = 65 * ts;
      const stoneY = 16 * ts;
      if (stoneX < hitX + reach && stoneX + ts > hitX && stoneY < hitY + hitH && stoneY + 6 * ts > hitY) {
        p.attackHitIds.add('tut_cracked_stone');
        if (this.heavyWasCharged) {
          this.crackedStoneBroken = true;
          soundEngine.playHit(true);
          soundEngine.playVictory();
          this.trauma = 0.55;
          this.spawnBurst(stoneX + 16, 20 * ts, 28, '#a8a29e', 260, -100);
          this.spawnFloatNumber(stoneX + 16, 18 * ts, 'SHATTERED!', '#fbbf24', 1.25);
          if (this.save.tutorialStep === 'heavy_stone') {
            this.advanceTutorialTo('dodge_sweep', 'Cracked Stone Shattered!');
          }
        } else {
          soundEngine.playParryClang();
          this.spawnBurst(stoneX + 16, 20 * ts, 10, '#94a3b8', 120, -40);
          const hk = this.save.settings.keyBindings.heavyAttack.replace('Key', '');
          this.spawnFloatNumber(stoneX + 16, 18 * ts, `HOLD [${hk}] TO CHARGE!`, '#fbbf24', 0.95);
        }
      }
    }

    // Hidden Underground Tunnel Secret Wall
    if (!this.save.tunnelWallBroken && isHeavy && !p.attackHitIds.has('tunnel_cracked_wall')) {
      const wallX = TUNNEL_SECRET_WALL_COL * ts;
      const wallY = 27 * ts;
      if (wallX < hitX + reach && wallX + ts > hitX && wallY < hitY + hitH && wallY + 4 * ts > hitY) {
        p.attackHitIds.add('tunnel_cracked_wall');
        this.save.tunnelWallBroken = true;
        // Clear tile directly in map for tunnel passage
        for (let ty = 27; ty <= 30; ty++) {
          this.map.tiles[ty * this.map.width + TUNNEL_SECRET_WALL_COL] = 0;
        }
        soundEngine.playHit(true);
        this.trauma = 0.45;
        this.spawnBurst(wallX + 16, 29 * ts, 24, '#a8a29e', 220, -60);
        this.spawnFloatNumber(wallX + 16, 27 * ts, 'SECRET PASSAGE!', '#fbbf24', 1.15);
        this.showToast('Hidden Chamber Revealed!');
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
      }
    }

    // Also allow melee strike to light nearby Crypt Seal Rune Pedestal
    if (!p.attackHitIds.has('rune_strike')) {
      for (const prop of this.props) {
        if (
          prop.kind === 'rune_pedestal' &&
          !this.save.cryptRunesLit.includes(prop.id) &&
          prop.x >= hitX - 12 &&
          prop.x <= hitX + reach + 12 &&
          prop.y >= hitY &&
          prop.y - 44 <= hitY + hitH
        ) {
          p.attackHitIds.add('rune_strike');
          this.lightCryptRune(prop.id);
          break;
        }
      }
    }

    for (const enemy of this.enemies) {
      if (enemy.aiState === 'dead' || enemy.aiState === 'spared' || enemy.aiState === 'kneeling' || p.attackHitIds.has(enemy.id)) {
        continue;
      }
      if (
        enemy.x < hitX + reach &&
        enemy.x + enemy.w > hitX &&
        enemy.y < hitY + hitH &&
        enemy.y + enemy.h > hitY
      ) {
        p.attackHitIds.add(enemy.id);

        const hittingFromFront = Math.sign(p.x - enemy.x) === enemy.facing;
        if (
          enemy.shieldedFront &&
          enemy.aiState !== 'stunned' &&
          enemy.aiState !== 'windup' &&
          hittingFromFront &&
          !isHeavy
        ) {
          soundEngine.playParryClang();
          this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.4, 8, '#94a3b8', 160, -40);
          this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 6, 'BLOCKED', '#94a3b8', 0.85);
          p.vx = -p.facing * 120;
          continue;
        }

        const mult = isHeavy ? COMBAT.heavyDamageMult : COMBAT.lightDamageMult[p.comboStep];
        const res = calculateAttackDamage({
          baseDamage: this.stats.baseDamage,
          attackMultiplier: mult,
          critRoll: Math.random(),
          critChance: this.stats.critChance,
          critMultiplier: this.stats.critMultiplier,
          targetStunned: enemy.aiState === 'stunned',
          isPlayerAttacking: true,
        });

        this.damageEnemy(enemy, res.damage, res.isCrit, p.facing, isHeavy ? 230 : 120, isHeavy);
        p.ultimate = Math.min(100, p.ultimate + (isHeavy ? 14 : 8));
      }
    }
  }

  private lightCryptRune(runeId: string): void {
    if (this.save.cryptRunesLit.includes(runeId)) return;
    this.save.cryptRunesLit.push(runeId);
    soundEngine.playShrineRest();
    const prop = this.props.find((pr) => pr.id === runeId);
    if (prop) this.spawnBurst(prop.x, prop.y - 24, 18, '#38bdf8', 180, -60);

    if (this.save.cryptRunesLit.length >= 3 && !this.save.cryptPuzzleSolved) {
      this.save.cryptPuzzleSolved = true;
      soundEngine.playVictory();
      this.trauma = 0.4;
      this.showToast('All 3 Seal Runes Kindled · Crypt Inner Gate Unbarred!');
    } else {
      this.showToast(`Crypt Seal Rune Kindled (${this.save.cryptRunesLit.length}/3)`);
    }
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
  }

  private damageEnemy(
    enemy: EnemySim,
    damage: number,
    isCrit: boolean,
    knockDir: number,
    knockForce: number,
    guardBreak: boolean
  ): void {
    enemy.hp -= damage;
    enemy.hitFlashTimer = 0.08;
    const isStationary = enemy.type === 'dummy' || enemy.type === 'target' || enemy.type === 'construct';
    enemy.vx = isStationary
      ? 0
      : knockDir * (enemy.type === 'boss' || enemy.type === 'warden' || enemy.type === 'captain' ? knockForce * 0.35 : knockForce);

    if (
      enemy.id === 'tut_dummy' &&
      this.player.attackKind === 'light' &&
      this.save.tutorialStep === 'light_combo'
    ) {
      this.tutorialLightHits += 1;
      this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 24, `${Math.min(3, this.tutorialLightHits)}/3`, '#fbbf24', 1.0);
      if (this.tutorialLightHits >= 3) {
        this.advanceTutorialTo('heavy_stone', 'Light Combo Mastered');
      }
    }

    if (guardBreak && enemy.shieldedFront && enemy.aiState !== 'stunned') {
      enemy.aiState = 'stunned';
      enemy.stateTimer = 1.4;
      this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 22, 'GUARD BREAK', '#fbbf24', 0.95);
    }

    const weapon = ITEM_CATALOG[this.save.equippedWeaponId];
    if (
      (this.stats.burnDuration > 0 || (weapon?.burnChance && Math.random() < weapon.burnChance)) &&
      enemy.aiState !== 'dead'
    ) {
      const dur = Math.max(2.0, this.stats.burnDuration);
      const existing = enemy.statuses.find((s) => s.type === 'burn');
      if (existing) existing.remaining = dur;
      else enemy.statuses.push({ type: 'burn', remaining: dur, tickTimer: 0, potency: 4 });
    }

    soundEngine.playHit(isCrit);
    this.trauma = Math.min(1, this.trauma + (isCrit || guardBreak ? 0.3 : 0.14));
    if (this.save.settings.hitstopEnabled) {
      this.hitstopTimer = isCrit || guardBreak ? 0.055 : 0.032;
    }

    this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.45, isCrit ? 18 : 10, isCrit ? '#fbbf24' : '#f97316', 200, -50);

    if (this.save.settings.damageNumbers) {
      this.spawnFloatNumber(
        enemy.x + enemy.w * 0.5,
        enemy.y - 4,
        isCrit ? `${damage}!` : `${damage}`,
        isCrit ? '#fbbf24' : '#f8fafc',
        isCrit ? 1.25 : 1.0
      );
    }

    // Captain Phase 2 + Timing QTE
    if (enemy.type === 'captain' && !enemy.triggeredPhase2 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.55) {
      enemy.triggeredPhase2 = true;
      enemy.phase = 2;
      enemy.aiState = 'stunned';
      enemy.stateTimer = 0.8;
      this.timeScale = 0.18;
      this.activeQte = {
        id: 'captain_clash_qte',
        kind: 'timing',
        title: 'Ashbound Clash!',
        prompt: 'Press [J] or [Space] inside the golden zone to parry his phase burst!',
        duration: 2.0,
        elapsed: 0,
        progress: 0,
        sweetSpotStart: 0.42,
        sweetSpotEnd: 0.72,
        onResolve: (success) => {
          if (success) {
            soundEngine.playParryClang();
            enemy.aiState = 'stunned';
            enemy.stateTimer = 1.6;
            enemy.hp = Math.max(10, enemy.hp - 28);
            this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 20, 'CLASH WON -28!', '#fbbf24', 1.25);
          } else {
            this.player.hp = Math.max(8, this.player.hp - 16);
            soundEngine.playPlayerHurt();
            this.spawnFloatNumber(this.player.x + 11, this.player.y - 12, '-16', '#ef4444', 1.1);
          }
          this.showToast('Ashbound Captain Ignites His Blade · Phase II!');
        },
      };
    }

    // Crypt Warden Phase 2 + Hold Brace QTE
    if (enemy.type === 'warden' && !enemy.triggeredPhase2 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.55) {
      enemy.triggeredPhase2 = true;
      enemy.phase = 2;
      enemy.aiState = 'stunned';
      enemy.stateTimer = 0.9;
      this.timeScale = 0.18;
      this.activeQte = {
        id: 'warden_brace_qte',
        kind: 'hold',
        title: 'Crypt Tremor!',
        prompt: 'Hold [E] or [Shift] to brace against the collapsing crypt shockwave!',
        duration: 2.3,
        elapsed: 0,
        progress: 0,
        sweetSpotStart: 0.9,
        sweetSpotEnd: 1.0,
        onResolve: (success) => {
          if (success) {
            soundEngine.playParryClang();
            enemy.aiState = 'stunned';
            enemy.stateTimer = 1.4;
            this.showToast('Shockwave Weathered · Warden Phase II!');
          } else {
            this.player.hp = Math.max(10, this.player.hp - 18);
            soundEngine.playPlayerHurt();
            this.showToast('Staggered by Crypt Tremor (-18 HP)');
          }
        },
      };
    }

    // Vaelkor Phase 2 -> Cinematic Escape QTE
    if (enemy.type === 'boss' && !enemy.triggeredPhase2 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.65) {
      enemy.triggeredPhase2 = true;
      enemy.phase = 2;
      enemy.aiState = 'stunned';
      enemy.stateTimer = 1.1;
      this.trauma = 0.6;
      soundEngine.playUltimate();
      this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 28, '#ef4444', 280, -80);
      this.timeScale = 0.15;
      this.activeQte = {
        id: 'vaelkor_escape_1',
        kind: 'dodge',
        title: 'Vaelkor Ashen Chains!',
        prompt: 'Press [Shift] or [A / D] to evade the lunging ember chain!',
        duration: 2.1,
        elapsed: 0,
        progress: 0,
        sweetSpotStart: 0,
        sweetSpotEnd: 1,
        requiredDirection: 'dash',
        onResolve: (dodged) => {
          if (!dodged) {
            this.player.hp = Math.max(12, this.player.hp - 20);
            soundEngine.playPlayerHurt();
          } else {
            soundEngine.playDash();
          }
          // Step 2 of Vaelkor QTE Escape: Mash Break!
          this.timeScale = 0.15;
          this.activeQte = {
            id: 'vaelkor_escape_2',
            kind: 'mash',
            title: 'Break the Ember Surge!',
            prompt: 'Tap [J] or [E] rapidly to shatter Vaelkor’s Ashen Ring!',
            duration: 2.4,
            elapsed: 0,
            progress: 0.15,
            sweetSpotStart: 0.95,
            sweetSpotEnd: 1.0,
            onResolve: (mashed) => {
              if (mashed) {
                soundEngine.playParryClang();
                enemy.aiState = 'stunned';
                enemy.stateTimer = 1.5;
                this.showToast('QTE Escape Succeeded · Vaelkor Staggered!');
              } else {
                this.player.hp = Math.max(10, this.player.hp - 18);
                soundEngine.playPlayerHurt();
                this.showToast('Scorched by Ashen Ring (-18 HP) · Phase II!');
              }
            },
          };
        },
      };
    }

    // Vaelkor Phase 3 -> Spirit Realm Bullet-Hell Encounter!
    if (enemy.type === 'boss' && !enemy.triggeredPhase3 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.30) {
      enemy.triggeredPhase3 = true;
      enemy.phase = 3;
      enemy.aiState = 'stunned';
      enemy.stateTimer = 1.2;
      this.startSpiritRealm('vaelkor_p3', 'Vaelkor Phase III: Spirit Realm', 12.5);
      return;
    }

    if (enemy.hp <= 0 && enemy.aiState !== 'dead' && enemy.aiState !== 'kneeling') {
      if (enemy.type === 'captain') {
        this.openBossMercyChoice(enemy, 'captain');
      } else if (enemy.type === 'warden') {
        this.openBossMercyChoice(enemy, 'warden');
      } else if (enemy.type === 'boss') {
        this.openBossMercyChoice(enemy, 'vaelkor');
      } else {
        this.killEnemy(enemy);
      }
    }
  }

  private killEnemy(enemy: EnemySim): void {
    enemy.hp = 0;
    enemy.aiState = 'dead';
    enemy.koTimer = 0;
    enemy.vx = (enemy.x - this.player.x >= 0 ? 1 : -1) * 140;
    enemy.vy = -180;
    this.enemiesSlain += 1;

    const gain = Math.round(
      enemy.soulsReward * DIFFICULTY_MODIFIERS[this.save.settings.difficulty].soulsGain
    );
    this.save.ashShards += gain;
    this.player.ultimate = Math.min(100, this.player.ultimate + 15);
    this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 24, '#fbbf24', 240, -90);
    this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 18, `+${gain} Shards`, '#fbbf24', 1.0);

    if (enemy.id === 'tut_ranged_target' && this.save.tutorialStep === 'spirit_bolt') {
      this.advanceTutorialTo('heal_flask', 'Spirit Grate Unlocked!');
    } else if (enemy.id.startsWith('tut_hollow_') && this.save.tutorialStep === 'final_skirmish') {
      const anyLeft = this.enemies.some(
        (e) => e.id.startsWith('tut_hollow_') && e.aiState !== 'dead'
      );
      if (!anyLeft) {
        this.advanceTutorialTo('complete', 'Awakening Complete · Training Grounds Ahead');
        soundEngine.playVictory();
      }
    }
  }

  private damagePlayer(rawDamage: number, sourceX: number, parryable: boolean, isGrab = false): void {
    const p = this.player;
    if (this.debugInvincible || p.iframeTimer > 0 || this.pendingDeathTimer > 0) return;

    if (!isGrab && checkParrySuccess(p.parryTimer, this.stats.parryWindow, parryable)) {
      soundEngine.playParryClang();
      this.parriesLanded += 1;
      p.ultimate = Math.min(100, p.ultimate + 22);
      p.stamina = Math.min(p.maxStamina, p.stamina + 25);
      p.iframeTimer = 0.35;
      p.parryTimer = 0;
      this.hitstopTimer = 0.07;
      this.trauma = 0.4;
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.4, 20, '#38bdf8', 240, -60);
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, 'PARRY!', '#38bdf8', 1.3);

      for (const e of this.enemies) {
        if (e.aiState !== 'dead' && e.aiState !== 'spared' && e.aiState !== 'kneeling' && Math.abs(e.x - p.x) < 110) {
          e.aiState = 'stunned';
          e.stateTimer = 1.8;
          e.vx = Math.sign(e.x - p.x) * 140;
        }
      }
      if (this.save.tutorialStep === 'parry_construct') {
        this.advanceTutorialTo('spirit_bolt', 'Parry Landed!');
      }
      return;
    }

    // Hold-Guard block (reduces non-grab damage by 72% using Stamina)
    let incomingDamage = rawDamage;
    if (!isGrab && p.isGuarding && p.stamina >= COMBAT.guardStaminaHitCost) {
      p.stamina -= COMBAT.guardStaminaHitCost;
      p.staminaRegenDelayTimer = COMBAT.staminaRegenDelay;
      incomingDamage = Math.max(2, Math.round(rawDamage * (1 - COMBAT.guardDamageReduction)));
      soundEngine.playParryClang();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 10, '#94a3b8', 140, -30);
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 12, `GUARD -${incomingDamage}`, '#cbd5e1', 0.95);
    }

    const res = calculateAttackDamage({
      baseDamage: incomingDamage,
      attackMultiplier: 1,
      critRoll: 1,
      critChance: 0,
      critMultiplier: 1,
      targetDefense: this.stats.defense,
      difficulty: this.save.settings.difficulty,
      isPlayerAttacking: false,
    });

    const safeArenaFloor =
      !this.save.tutorialCompleted && !isTutorialStepAtOrPast(this.save.tutorialStep, 'final_skirmish')
        ? 12
        : 0;
    p.hp = Math.max(safeArenaFloor, p.hp - res.damage);
    this.damageTaken += res.damage;
    p.iframeTimer = 0.72;
    p.hitFlashTimer = 0.14;
    p.heavyCharging = false;
    const pushDir = p.x + p.w * 0.5 >= sourceX ? 1 : -1;
    p.vx = pushDir * 220;
    p.vy = -210;

    soundEngine.playPlayerHurt();
    this.trauma = Math.min(1, this.trauma + 0.45);
    if (this.save.settings.hitstopEnabled) this.hitstopTimer = 0.05;
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 14, '#ef4444', 200, -60);
    if (isGrab) {
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, `GRABBED -${res.damage}!`, '#ef4444', 1.25);
    } else if (!p.isGuarding) {
      this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 10, `-${res.damage}`, '#ef4444', 1.15);
    }

    if (p.hp <= 0) {
      this.pendingDeathTimer = 0.55;
      soundEngine.playDefeat();
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    let activeAttackers = 0;
    for (const e of this.enemies) {
      if (
        e.type !== 'boss' &&
        e.type !== 'warden' &&
        e.type !== 'captain' &&
        (e.aiState === 'windup' || e.aiState === 'attack')
      ) {
        activeAttackers++;
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);

      if (e.aiState === 'spared') {
        e.koTimer += dt;
        if (e.koTimer >= 0.75) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (e.aiState === 'kneeling') {
        e.vx = 0;
        continue;
      }

      if (e.aiState !== 'dead' && e.statuses.length > 0) {
        const tick = tickStatusEffects(e.statuses, dt);
        e.statuses = tick.nextEffects;
        if (tick.damageDealt > 0) {
          e.hp -= tick.damageDealt;
          this.spawnFloatNumber(e.x + e.w * 0.5, e.y - 6, `${tick.damageDealt}`, '#fb923c', 0.85);
          if (e.hp <= 0) {
            if (e.type === 'captain') this.openBossMercyChoice(e, 'captain');
            else if (e.type === 'warden') this.openBossMercyChoice(e, 'warden');
            else if (e.type === 'boss') this.openBossMercyChoice(e, 'vaelkor');
            else this.killEnemy(e);
            continue;
          }
        }
      }

      if (e.aiState === 'dead') {
        e.koTimer += dt;
        e.vy = Math.min(PHYSICS.maxFallSpeed, e.vy + PHYSICS.gravity * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.koTimer >= 0.45) {
          this.enemies.splice(i, 1);
        }
        continue;
      }

      const ecx = e.x + e.w * 0.5;
      const ecy = e.y + e.h * 0.5;
      const dx = pcx - ecx;
      const dist = Math.hypot(dx, pcy - ecy);

      if (e.aiState === 'stunned') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.05, dt);
        if (e.stateTimer <= 0) {
          e.aiState = 'chase';
          e.attackCooldown = 0.5;
        }
      } else if (e.aiState === 'windup') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.02, dt);
        if (e.type === 'archer') {
          e.aimAngle = Math.atan2(pcy - (e.y + 16), pcx - ecx);
          e.facing = dx >= 0 ? 1 : -1;
        }
        if (e.stateTimer <= 0) {
          e.aiState = 'attack';
          e.hasHitPlayerThisSwing = false;
          this.executeEnemyAttack(e);
        }
      } else if (e.aiState === 'attack') {
        e.stateTimer -= dt;
        this.checkEnemyActiveHitbox(e);
        if (e.stateTimer <= 0) {
          e.aiState = 'recover';
          e.stateTimer = e.type === 'boss' ? (e.phase >= 2 ? 0.35 : 0.55) : 0.45;
        }
      } else if (e.aiState === 'recover') {
        e.stateTimer -= dt;
        e.vx *= Math.pow(0.05, dt);
        if (e.stateTimer <= 0) {
          e.aiState = 'chase';
        }
      } else {
        this.updateEnemyMovementPolicy(e, dx, dist, activeAttackers, () => {
          activeAttackers++;
        });
      }

      const prevEnemyX = e.x;
      e.vy = Math.min(PHYSICS.maxFallSpeed, e.vy + PHYSICS.gravity * dt);
      const col = resolveTileCollision(this.map, { x: e.x, y: e.y, w: e.w, h: e.h }, e.vx, e.vy, dt);
      e.x = col.x;
      e.y = col.y;
      e.vx = col.vx;
      e.vy = col.vy;
      e.grounded = col.grounded;

      // Prevent enemies from walking through closed tutorial rune barriers (e.g., Frail Ash Hollows before final_skirmish)
      const ts = this.map.tileSize;
      for (const barrierCol of this.getClosedTutorialBarriers()) {
        const bx = barrierCol * ts;
        if (e.y + e.h <= 10 * ts) continue;
        if (prevEnemyX + e.w <= bx + 4 && e.x + e.w > bx) {
          e.x = bx - e.w;
          e.vx = Math.min(0, e.vx);
        } else if (prevEnemyX >= bx + ts - 4 && e.x < bx + ts) {
          e.x = bx + ts;
          e.vx = Math.max(0, e.vx);
        } else if (e.x + e.w > bx && e.x < bx + ts) {
          if (e.x + e.w * 0.5 < bx + ts * 0.5) {
            e.x = bx - e.w;
            e.vx = Math.min(0, e.vx);
          } else {
            e.x = bx + ts;
            e.vx = Math.max(0, e.vx);
          }
        }
      }

      if (e.type === 'captain') {
        e.x = clamp(e.x, 433 * this.map.tileSize, 461 * this.map.tileSize);
      } else if (e.type === 'warden') {
        e.x = clamp(e.x, 540 * this.map.tileSize, 571 * this.map.tileSize);
      } else if (e.type === 'boss') {
        e.x = clamp(e.x, 576 * this.map.tileSize, 616 * this.map.tileSize);
      }
    }
  }

  private updateEnemyMovementPolicy(
    e: EnemySim,
    dx: number,
    dist: number,
    activeAttackers: number,
    claimToken: () => void
  ): void {
    if (e.type === 'dummy' || e.type === 'target') {
      e.aiState = 'idle';
      e.vx = 0;
      return;
    }

    if (e.type === 'construct') {
      e.vx = 0;
      e.facing = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) <= 76 && e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.attackKind = 'melee';
        e.parryable = true;
        e.stateTimer = 0.78;
        soundEngine.playTelegraph();
      } else {
        e.aiState = 'idle';
      }
      return;
    }

    if (e.type === 'ambusher' && e.aiState === 'ambush_wait') {
      e.vx = 0;
      if (dist < 220) {
        e.facing = dx >= 0 ? 1 : -1;
        e.aiState = 'windup';
        e.attackKind = 'lunge';
        e.parryable = true;
        e.stateTimer = 0.34;
        soundEngine.playTelegraph();
      }
      return;
    }

    const blockedTutorialHollow =
      e.id.startsWith('tut_hollow_') &&
      !this.save.tutorialCompleted &&
      !isTutorialStepAtOrPast(this.save.tutorialStep, 'final_skirmish');

    const aggroRange = e.type === 'boss' ? 920 : e.type === 'warden' || e.type === 'captain' ? 500 : 380;

    if (blockedTutorialHollow || dist > aggroRange) {
      e.aiState = 'patrol';
      const spd = e.type === 'hollow' || e.type === 'ambusher' ? 55 : 42;
      e.vx = e.patrolDir * spd;
      e.facing = e.patrolDir;
      if (e.x <= e.patrolMinX) e.patrolDir = 1;
      else if (e.x >= e.patrolMaxX) e.patrolDir = -1;
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;

    if (e.type === 'archer') {
      if (Math.abs(dx) < 150) {
        e.vx = -e.facing * 110;
      } else if (Math.abs(dx) > 310) {
        e.vx = e.facing * 95;
      } else {
        e.vx = 0;
        if (e.attackCooldown <= 0 && activeAttackers < 2) {
          claimToken();
          e.aiState = 'windup';
          e.attackKind = 'shoot';
          e.parryable = false;
          e.stateTimer = 0.62;
          soundEngine.playTelegraph();
        }
      }
    } else if (e.type === 'hollow' || e.type === 'ambusher') {
      if (Math.abs(dx) > 50) {
        e.vx = e.facing * (e.type === 'ambusher' ? 165 : 145);
      } else if (e.attackCooldown <= 0 && activeAttackers < 2) {
        claimToken();
        e.aiState = 'windup';
        e.attackKind = 'lunge';
        e.parryable = true;
        e.stateTimer = 0.36;
        soundEngine.playTelegraph();
      } else {
        e.vx = 0;
      }
    } else if (e.type === 'shieldbearer' || e.type === 'elite') {
      if (Math.abs(dx) > 60) {
        e.vx = e.facing * (e.type === 'elite' ? 92 : 78);
      } else if (e.attackCooldown <= 0 && activeAttackers < 2) {
        claimToken();
        e.aiState = 'windup';
        e.attackKind = e.type === 'elite' && Math.random() < 0.38 ? 'slam' : 'cleave';
        e.parryable = e.attackKind === 'cleave';
        e.stateTimer = 0.54;
        soundEngine.playTelegraph();
      } else {
        e.vx = 0;
      }
    } else if (e.type === 'captain') {
      if (Math.abs(dx) > 95) {
        e.vx = e.facing * (e.phase >= 2 ? 150 : 118);
      } else if (e.attackCooldown <= 0) {
        const roll = Math.random();
        e.aiState = 'windup';
        if (roll < 0.32) {
          e.attackKind = 'grab';
          e.parryable = false;
          e.stateTimer = 0.68;
          this.spawnFloatNumber(e.x + e.w * 0.5, e.y - 16, 'UNBLOCKABLE GRAB!', '#ef4444', 0.95);
        } else if (roll < 0.68) {
          e.attackKind = 'dash_slash';
          e.parryable = true;
          e.stateTimer = 0.48;
        } else {
          e.attackKind = 'cleave';
          e.parryable = true;
          e.stateTimer = 0.52;
        }
        soundEngine.playTelegraph();
      } else {
        e.vx = e.facing * 50;
      }
    } else if (e.type === 'warden') {
      if (Math.abs(dx) > 95) {
        e.vx = e.facing * (e.phase >= 2 ? 150 : 125);
      } else if (e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.attackKind = Math.random() < 0.45 ? 'slam' : 'dash_slash';
        e.parryable = e.attackKind === 'dash_slash';
        e.stateTimer = e.phase >= 2 ? 0.48 : 0.56;
        soundEngine.playTelegraph();
      } else {
        e.vx = 0;
      }
    } else if (e.type === 'boss') {
      if (!this.bossArenaActive) {
        e.vx = 0;
        return;
      }
      const moveSpeed = e.phase >= 2 ? 175 : 135;
      if (Math.abs(dx) > 130 && e.attackCooldown > 0) {
        e.vx = e.facing * moveSpeed;
      } else if (e.attackCooldown <= 0) {
        const roll = Math.random();
        e.aiState = 'windup';
        if (roll < 0.25) {
          e.attackKind = 'grab';
          e.parryable = false;
          e.stateTimer = 0.65;
          this.spawnFloatNumber(e.x + e.w * 0.5, e.y - 18, 'ASH GRAB!', '#ef4444', 1.0);
        } else if (e.phase >= 2 && roll < 0.52) {
          e.attackKind = 'plunge';
          e.parryable = false;
          e.stateTimer = 0.58;
        } else if (roll < 0.78) {
          e.attackKind = 'dash_slash';
          e.parryable = true;
          e.stateTimer = 0.48;
        } else {
          e.attackKind = 'nova';
          e.parryable = false;
          e.stateTimer = 0.62;
        }
        soundEngine.playTelegraph();
      } else {
        e.vx = e.facing * moveSpeed * 0.7;
      }
    }
  }

  private executeEnemyAttack(e: EnemySim): void {
    if (e.attackKind === 'shoot') {
      e.stateTimer = 0.25;
      e.attackCooldown = 1.65;
      const ox = e.x + e.w * 0.5;
      const oy = e.y + 16;
      const spd = 430;
      this.spawnProjectile(false, ox, oy, Math.cos(e.aimAngle) * spd, Math.sin(e.aimAngle) * spd, 5, 16, '#f87171', 0);
      soundEngine.playSlash(1);
    } else if (e.attackKind === 'lunge') {
      e.stateTimer = 0.22;
      e.attackCooldown = 1.15;
      e.vx = e.facing * 260;
      soundEngine.playSlash(0);
    } else if (e.attackKind === 'melee' || e.attackKind === 'cleave') {
      e.stateTimer = 0.24;
      e.attackCooldown = e.type === 'construct' ? 1.85 : 1.3;
      e.vx = e.type === 'construct' ? 0 : e.facing * 150;
      soundEngine.playHeavySlash();
    } else if (e.attackKind === 'grab') {
      e.stateTimer = 0.28;
      e.attackCooldown = 1.75;
      e.vx = e.facing * 320;
      soundEngine.playHeavySlash();
    } else if (e.attackKind === 'dash_slash') {
      e.stateTimer = 0.28;
      e.attackCooldown = e.type === 'boss' ? (e.phase >= 2 ? 0.9 : 1.25) : 1.35;
      e.vx = e.facing * (e.type === 'boss' ? 420 : 320);
      soundEngine.playHeavySlash();
    } else if (e.attackKind === 'slam') {
      e.stateTimer = 0.3;
      e.attackCooldown = 1.7;
      this.trauma = Math.min(1, this.trauma + 0.35);
      soundEngine.playHit(true);
      const cx = e.x + e.w * 0.5;
      const gy = e.y + e.h - 32;
      this.spawnWave(cx, gy, e.facing * 260, 22, 32, 22, 0.9, '#ef4444', false);
      if (e.phase >= 2) {
        this.spawnWave(cx, gy, -e.facing * 220, 22, 32, 18, 0.8, '#fb923c', false);
      }
      this.spawnBurst(cx, e.y + e.h, 16, '#f97316', 180, -80);
    } else if (e.attackKind === 'nova') {
      e.stateTimer = 0.32;
      e.attackCooldown = e.phase >= 2 ? 1.05 : 1.45;
      this.trauma = Math.min(1, this.trauma + 0.4);
      soundEngine.playUltimate();
      const cx = e.x + e.w * 0.5;
      const gy = e.y + e.h - 36;
      this.spawnWave(cx, gy, -290, 24, 36, 26, 1.1, '#ef4444', false);
      this.spawnWave(cx, gy, 290, 24, 36, 26, 1.1, '#ef4444', false);
      this.spawnBurst(cx, e.y + e.h * 0.5, 22, '#f97316', 250, -70);
    } else if (e.attackKind === 'plunge') {
      e.stateTimer = 0.45;
      e.attackCooldown = 1.2;
      e.vy = -480;
      e.vx = e.facing * 240;
      soundEngine.playJump(true);
      const cx = e.x + e.w * 0.5;
      this.spawnWave(cx, 24 * 32 - 36, -240, 24, 36, 24, 1.0, '#fb923c', false);
      this.spawnWave(cx, 24 * 32 - 36, 240, 24, 36, 24, 1.0, '#fb923c', false);
    }
  }

  private checkEnemyActiveHitbox(e: EnemySim): void {
    if (e.hasHitPlayerThisSwing || e.attackKind === 'shoot') return;
    const p = this.player;
    const reach =
      e.type === 'boss'
        ? 36
        : e.type === 'construct'
        ? 68
        : e.type === 'warden' || e.type === 'captain'
        ? 30
        : 18;
    const ex1 = e.x - (e.facing < 0 ? reach : 0);
    const ex2 = e.x + e.w + (e.facing > 0 ? reach : 0);
    if (p.x < ex2 && p.x + p.w > ex1 && p.y < e.y + e.h && p.y + p.h > e.y) {
      e.hasHitPlayerThisSwing = true;
      const isGrab = e.attackKind === 'grab';
      const dmg = isGrab
        ? 28
        : e.type === 'boss'
        ? 28
        : e.type === 'warden'
        ? 24
        : e.type === 'captain' || e.type === 'elite'
        ? 21
        : e.type === 'shieldbearer'
        ? 20
        : 15;
      this.damagePlayer(dmg, e.x + e.w * 0.5, e.parryable, isGrab);
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (!pr.active) continue;
      pr.life -= dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.life <= 0) {
        pr.active = false;
        continue;
      }

      const tx = Math.floor(pr.x / this.map.tileSize);
      const ty = Math.floor(pr.y / this.map.tileSize);
      const tile = this.map.tiles[ty * this.map.width + tx] ?? 1;
      if (tile === 1 || tile === 3) {
        pr.active = false;
        this.spawnBurst(pr.x, pr.y, 5, pr.color, 90, 0);
        continue;
      }

      if (pr.fromPlayer) {
        for (const e of this.enemies) {
          if (e.aiState === 'dead' || e.aiState === 'spared' || e.aiState === 'kneeling') continue;
          if (
            pr.x + pr.radius > e.x &&
            pr.x - pr.radius < e.x + e.w &&
            pr.y + pr.radius > e.y &&
            pr.y - pr.radius < e.y + e.h
          ) {
            pr.active = false;
            this.damageEnemy(e, pr.damage, false, Math.sign(pr.vx) || 1, 70, false);
            break;
          }
        }
      } else {
        if (
          pr.x + pr.radius > p.x &&
          pr.x - pr.radius < p.x + p.w &&
          pr.y + pr.radius > p.y &&
          pr.y - pr.radius < p.y + p.h
        ) {
          pr.active = false;
          this.damagePlayer(pr.damage, pr.x, true);
        }
      }
    }
  }

  private updateHazardWaves(dt: number): void {
    const p = this.player;
    for (const w of this.waves) {
      if (!w.active) continue;
      w.life -= dt;
      w.x += w.vx * dt;
      if (w.life <= 0) {
        w.active = false;
        continue;
      }
      if (!w.fromPlayer) {
        if (p.x < w.x + w.w && p.x + p.w > w.x && p.y < w.y + w.h && p.y + p.h > w.y) {
          if (p.iframeTimer > 0) {
            if (w.damage > 0) {
              w.damage = 0;
              w.active = false;
              p.ultimate = Math.min(100, p.ultimate + 12);
              this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 14, '#fbbf24', 180, -40);
              this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 14, 'EVADED!', '#fbbf24', 1.2);
              soundEngine.playDash();
              if (this.save.tutorialStep === 'dodge_sweep') {
                this.advanceTutorialTo('parry_construct', 'Clean Dodge!');
              }
            }
          } else {
            w.active = false;
            this.damagePlayer(w.damage, w.x + w.w * 0.5, false);
          }
        }
      } else {
        for (const e of this.enemies) {
          if (e.aiState === 'dead' || e.aiState === 'spared' || e.aiState === 'kneeling') continue;
          if (e.x < w.x + w.w && e.x + e.w > w.x && e.y < w.y + w.h && e.y + e.h > w.y) {
            this.damageEnemy(e, Math.round(w.damage * 0.45), false, Math.sign(w.vx) || 1, 90, false);
          }
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private updateFloatingNumbers(dt: number): void {
    for (const fn of this.floatingNumbers) {
      if (!fn.active) continue;
      fn.life -= dt;
      fn.y += fn.vy * dt;
      fn.vy *= Math.pow(0.2, dt);
      if (fn.life <= 0) fn.active = false;
    }
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    life: number,
    color: string,
    gravity = 320
  ): void {
    const slot = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % this.particles.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.size = size;
    slot.life = life;
    slot.maxLife = life;
    slot.color = color;
    slot.gravity = gravity;
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number, baseVy: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.75) * speed;
      this.spawnParticle(x, y, Math.cos(ang) * mag, Math.sin(ang) * mag + baseVy, 2.2 + Math.random() * 2.8, 0.25 + Math.random() * 0.35, color, 360);
    }
  }

  private spawnProjectile(
    fromPlayer: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    damage: number,
    color: string,
    burnDuration: number
  ): void {
    const slot = this.projectiles.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.fromPlayer = fromPlayer;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.radius = radius;
    slot.damage = damage;
    slot.life = 1.6;
    slot.color = color;
    slot.burnDuration = burnDuration;
  }

  private spawnWave(
    x: number,
    y: number,
    vx: number,
    w: number,
    h: number,
    damage: number,
    life: number,
    color: string,
    fromPlayer: boolean
  ): void {
    const slot = this.waves.find((wv) => !wv.active);
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.w = w;
    slot.h = h;
    slot.damage = damage;
    slot.life = life;
    slot.maxLife = life;
    slot.color = color;
    slot.fromPlayer = fromPlayer;
  }

  private spawnFloatNumber(x: number, y: number, text: string, color: string, scale = 1): void {
    const slot = this.floatingNumbers[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % this.floatingNumbers.length;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = -48;
    slot.text = text;
    slot.color = color;
    slot.life = 0.72;
    slot.maxLife = 0.72;
    slot.scale = scale;
  }

  private findLockOnTarget(): EnemySim | null {
    if (!this.save.settings.autoLockOn) return null;
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    let best: EnemySim | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      if (e.aiState === 'dead' || e.aiState === 'spared' || e.aiState === 'kneeling') continue;
      const dx = e.x + e.w * 0.5 - pcx;
      const dy = e.y + e.h * 0.5 - pcy;
      const d = Math.hypot(dx, dy);
      if (d > 420) continue;
      const facingPenalty = Math.sign(dx) === p.facing ? 1 : 1.75;
      const score = d * facingPenalty;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private findNearbySparableEnemy(): EnemySim | null {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    for (const e of this.enemies) {
      if (
        e.aiState === 'dead' ||
        e.aiState === 'spared' ||
        e.aiState === 'kneeling' ||
        e.type === 'dummy' ||
        e.type === 'construct' ||
        e.type === 'target' ||
        e.type === 'captain' ||
        e.type === 'warden' ||
        e.type === 'boss'
      ) {
        continue;
      }
      if (e.hp > 0 && e.hp <= e.maxHp * 0.25) {
        const dist = Math.hypot(e.x + e.w * 0.5 - pcx, e.y + e.h * 0.5 - pcy);
        if (dist <= 75) return e;
      }
    }
    return null;
  }

  private findNearbyInteractable(): { prop: WorldProp; prompt: string } | null {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pby = p.y + p.h;
    for (const prop of this.props) {
      if (prop.kind === 'torch' || prop.kind === 'arrow' || prop.kind === 'cracked_stone' || prop.kind === 'celestial_well') {
        continue;
      }
      if ((prop.kind === 'lore' || prop.kind === 'chest') && prop.itemId && this.save.unlockedItemIds.includes(prop.itemId)) {
        continue;
      }
      if (prop.id === 'shortcut_lever' && this.save.shortcutOpen) continue;
      if (prop.id === 'awakening_lever' && this.save.awakeningGateOpen) continue;
      if (prop.kind === 'brazier' && this.save.litBraziers.includes(prop.id)) continue;
      if (prop.kind === 'rune_pedestal' && this.save.cryptRunesLit.includes(prop.id)) continue;
      if (prop.id === 'npc_villager_bran' && this.save.rescuedVillagers.includes('bran')) continue;
      if (prop.id === 'npc_villager_lyra' && this.save.rescuedVillagers.includes('lyra')) continue;

      if (Math.abs(prop.x - pcx) < 52 && Math.abs(prop.y - pby) < 62) {
        const keyLabel = this.save.settings.keyBindings.interact.replace('Key', '');
        if (prop.kind === 'shrine') {
          return {
            prop,
            prompt:
              prop.id === 'awakening_shrine_prop'
                ? `[${keyLabel}] Kindle Awakening Save Shrine`
                : `[${keyLabel}] Rest at ${prop.label ?? 'Ashen Save Shrine'}`,
          };
        }
        if (prop.kind === 'npc') {
          return { prop, prompt: `[${keyLabel}] Speak with ${prop.label ?? 'Villager'}` };
        }
        if (prop.kind === 'lever') return { prop, prompt: `[${keyLabel}] Pull ${prop.label ?? 'Iron Gate Lever'}` };
        if (prop.kind === 'lore') return { prop, prompt: `[${keyLabel}] Read ${prop.label ?? 'Lore Scroll'}` };
        if (prop.kind === 'chest') return { prop, prompt: `[${keyLabel}] Open ${prop.label ?? 'Relic Coffer'}` };
        if (prop.kind === 'statue') return { prop, prompt: `[${keyLabel}] Inspect Guardian Statue` };
        if (prop.kind === 'sparring_bell') return { prop, prompt: `[${keyLabel}] Ring Training Bell (Reset Targets)` };
        if (prop.kind === 'brazier') return { prop, prompt: `[${keyLabel}] Kindle ${prop.label ?? 'Beacon Brazier'}` };
        if (prop.kind === 'rune_pedestal') return { prop, prompt: `[${keyLabel}] Attune ${prop.label ?? 'Seal Rune'}` };
        if (prop.kind === 'chapel_altar') return { prop, prompt: `[${keyLabel}] Commune at Spirit Altar` };
      }
    }
    return null;
  }

  private getClosedTutorialBarriers(): number[] {
    if (this.save.tutorialCompleted) return [];
    const step = this.save.tutorialStep;
    const cols: number[] = [];
    if (!isTutorialStepAtOrPast(step, 'heavy_stone')) cols.push(61);
    if (!this.crackedStoneBroken) cols.push(65);
    if (!isTutorialStepAtOrPast(step, 'parry_construct')) cols.push(73);
    if (!isTutorialStepAtOrPast(step, 'spirit_bolt')) cols.push(80);
    if (!isTutorialStepAtOrPast(step, 'heal_flask')) cols.push(85);
    if (!isTutorialStepAtOrPast(step, 'ultimate_blast')) cols.push(91);
    if (!isTutorialStepAtOrPast(step, 'lore_scroll')) cols.push(99);
    if (!isTutorialStepAtOrPast(step, 'final_skirmish')) cols.push(118);
    cols.push(127);
    return cols;
  }

  private getHighlightedPropId(): string | null {
    if (this.save.tutorialCompleted) return null;
    switch (this.save.tutorialStep) {
      case 'heavy_stone':
        return 'tut_cracked_stone';
      case 'ultimate_blast':
        return 'tut_celestial_well';
      case 'lore_scroll':
        return 'lore_awakening_prop';
      case 'save_shrine':
        return 'awakening_shrine_prop';
      case 'pull_lever':
        return 'awakening_lever';
      case 'talk_elder':
        return 'npc_oren_tutorial';
      default:
        return null;
    }
  }

  private getTutorialHintText(roomId: string): string | null {
    const kb = this.save.settings.keyBindings;
    const key = (code: string) =>
      code === 'Space'
        ? 'Space'
        : code === 'ShiftLeft' || code === 'ShiftRight'
        ? 'Shift'
        : code.replace('Key', '');

    if (this.save.tutorialCompleted) {
      if (roomId === 'training_grounds') {
        return `Training Grounds · Light [${key(kb.lightAttack)}] · Heavy [${key(kb.heavyAttack)}] · Dash/Sprint [${key(kb.dash)}] · Parry/Guard [${key(kb.parry)}] · Bolt [${key(kb.ranged)}] · Wrath [${key(kb.ultimate)}]`;
      }
      if (roomId === 'village_square') {
        return `Village Square · Drop down the Well [S+Space] for Hidden Tunnel · Guard by holding [${key(kb.parry)}] · Sprint by holding [${key(kb.dash)}]`;
      }
      return null;
    }

    switch (this.save.tutorialStep) {
      case 'intro':
        return null;
      case 'move_run':
        return `Move east along the ruined shrine [${key(kb.left)} / ${key(kb.right)}]`;
      case 'jump_gap':
        return `Jump cleanly across the broken bridge [${key(kb.jump)}]`;
      case 'double_jump':
        return `Press [${key(kb.jump)}] again in mid-air to Double Jump the wide chasm`;
      case 'wall_jump':
        return `Press into a stone shaft wall and press [${key(kb.jump)}] to Wall Jump upward`;
      case 'dash_passage':
        return `Dash [${key(kb.dash)}] swiftly beneath the collapsing stone passage`;
      case 'light_combo':
        return `Chain Light Attacks [${key(kb.lightAttack)}] on the Training Dummy (${Math.min(3, this.tutorialLightHits)}/3)`;
      case 'heavy_stone':
        return `Hold [${key(kb.heavyAttack)}] to charge a Heavy Attack and shatter the cracked barrier`;
      case 'dodge_sweep':
        return `Dash [${key(kb.dash)}] through the crimson sweep wave to evade without damage`;
      case 'parry_construct':
        return `Press [${key(kb.parry)}] right as the Construct flashes gold to Parry`;
      case 'spirit_bolt':
        return `Cast a Spirit Bolt [${key(kb.ranged)}] through the grate to shatter the crystal`;
      case 'heal_flask':
        return `Step forward and press [${key(kb.heal)}] to drink a Healing Flask`;
      case 'ultimate_blast':
        return `Stand in the glowing Celestial Well, then unleash Celestial Judgement [${key(kb.ultimate)}]`;
      case 'lore_scroll':
        return `Read the fallen Lore Scroll [${key(kb.interact)}]`;
      case 'save_shrine':
        return `Kindle the Awakening Save Shrine [${key(kb.interact)}]`;
      case 'pull_lever':
        return `Pull the Iron Gate Lever ahead [${key(kb.interact)}]`;
      case 'talk_elder':
        return `Speak with Elder Oren beyond the opened gate [${key(kb.interact)}]`;
      case 'open_menus': {
        const count = countTutorialMenusVisited(this.save.tutorialMenusVisited);
        return `Open Inventory [Tab], Skill Tree, Map [M], Quests & Pause [Esc] (${count}/5)`;
      }
      case 'final_skirmish':
        return `Defeat both Frail Ash Hollows to enter Training Grounds & Ashen Village`;
      default:
        return null;
    }
  }

  private tryInteract(): void {
    const found = this.findNearbyInteractable();
    if (!found) return;
    const { prop } = found;

    if (prop.kind === 'shrine') {
      this.restAtShrine(prop.id);
    } else if (prop.kind === 'sparring_bell') {
      this.player.hp = this.player.maxHp;
      this.player.stamina = this.player.maxStamina;
      this.player.flasks = this.player.maxFlasks;
      this.player.ultimate = 100;
      const built = buildAshenVillageMap();
      for (const spawn of built.enemySpawns) {
        if (!spawn.id.startsWith('tg_') && spawn.id !== 'village_dummy') continue;
        const existing = this.enemies.find((e) => e.id === spawn.id);
        if (existing) {
          existing.hp = existing.maxHp;
          existing.aiState = 'idle';
          existing.x = spawn.x;
          existing.y = spawn.y;
          existing.statuses = [];
        } else {
          this.enemies.push(this.makeEnemy(spawn.id, spawn.type, spawn.x, spawn.y, spawn.patrolMinX, spawn.patrolMaxX, spawn.customHp, spawn.customName));
        }
      }
      soundEngine.playShrineRest();
      this.spawnBurst(prop.x, prop.y - 24, 16, '#fbbf24', 180, -50);
      this.showToast('Training Post Reset · Full Vitality & Wrath');
      this.pushHud(true);
    } else if (prop.kind === 'lever') {
      if (prop.id === 'awakening_lever') {
        this.save.awakeningGateOpen = true;
        soundEngine.playParryClang();
        this.trauma = 0.25;
        if (this.save.tutorialStep === 'pull_lever') {
          this.advanceTutorialTo('talk_elder', 'Pilgrim Gate Opened!');
        } else {
          this.persistSave();
          this.showToast('Pilgrim Gate Opened!');
        }
      } else {
        this.save.shortcutOpen = true;
        this.persistSave();
        soundEngine.playParryClang();
        this.trauma = 0.25;
        this.showToast('Village Shortcut Iron Gate Opened!');
      }
    } else if (prop.kind === 'brazier') {
      if (!this.save.litBraziers.includes(prop.id)) {
        this.save.litBraziers.push(prop.id);
        this.save.resolve = clamp(this.save.resolve + 3, 0, 100);
        this.save.ashShards += 50;
        soundEngine.playShrineRest();
        this.spawnBurst(prop.x, prop.y - 28, 18, '#f97316', 180, -70);
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast(`${prop.label ?? 'Beacon Brazier'} Kindled (+3 Resolve, +50 Ash Shards)`);
      }
    } else if (prop.kind === 'rune_pedestal') {
      this.lightCryptRune(prop.id);
    } else if (prop.kind === 'chapel_altar') {
      if (this.save.chapelTrialCleared) {
        this.showToast('The Ruined Chapel Spirit Altar rests peacefully.');
        return;
      }
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Ruined Chapel Altar',
        title: 'Echoes of the Dawn',
        lines: [
          'Soft blue embers drift across the broken nave. Touching the altar draws your soul briefly into the Spirit Realm.',
          'Endure the lingering spirits for 10 seconds to earn +10 Resolve and +150 Ash Shards.',
        ],
        choices: [
          { label: 'Enter Spirit Communion', actionId: 'chapel_trial_start' },
          { label: 'Step Back', actionId: 'close' },
        ],
      });
    } else if ((prop.kind === 'lore' || prop.kind === 'chest') && prop.itemId) {
      if (!this.save.unlockedItemIds.includes(prop.itemId)) {
        this.save.unlockedItemIds.push(prop.itemId);
      }
      const item = ITEM_CATALOG[prop.itemId];
      if (item?.category === 'relic' && !this.save.equippedRelicId) {
        this.save.equippedRelicId = item.id;
        this.stats = this.recomputeStats();
      }
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      soundEngine.playShrineRest();
      if (item?.loreText) {
        this.setScreen('dialogue');
        this.callbacks.onDialogue({
          speaker: item.name,
          title: 'Recovered Lore Scroll',
          lines: [item.loreText],
          choices: [{ label: 'Keep Scroll', actionId: prop.itemId === 'lore_awakening' ? 'close_lore_awakening' : 'close' }],
        });
      } else if (item) {
        this.showToast(`Acquired: ${item.name}`);
      }
    } else if (prop.kind === 'npc') {
      this.handleNpcInteract(prop.id);
    } else if (prop.kind === 'statue') {
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Weeping Guardian Statue',
        title: 'Stone Inscription',
        lines: [
          '"Three blades once kept Ashen Village: Oren kept the hearth, the Captain kept the graveyard gate, and Vaelkor bore the ember alone."',
        ],
        choices: [{ label: 'Step Back', actionId: 'close' }],
      });
    }
  }

  private handleNpcInteract(npcId: string): void {
    if (npcId === 'npc_oren_tutorial') {
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Elder Oren',
        title: 'Watcher of the Awakening Shrine',
        lines: [
          'You stir at last, sentinel. The Ashen Decay creeps outward from the village sanctum.',
          'Before facing the road ahead, attune your Codex — inspect your Inventory, Skill Tree, World Map, Quests, and Pause menu.',
        ],
        choices: [{ label: 'I Will Prepare', actionId: 'oren_tutorial_done' }],
      });
    } else if (npcId === 'npc_blacksmith') {
      this.setScreen('vendor');
      this.callbacks.onOpenVendor?.('blacksmith');
    } else if (npcId === 'npc_herbalist') {
      this.setScreen('vendor');
      this.callbacks.onOpenVendor?.('herbalist');
    } else if (npcId === 'npc_villager_bran') {
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Bran the Carpenter',
        title: 'Burning Homes Survivor',
        lines: [
          'Thank the Dawn! Those cinder stalkers trapped me behind the burning beams.',
          'Can you help me slip back to Ashen Village Square?',
        ],
        choices: [
          { label: 'Guide Bran Safely (+6 Resolve, +75 Shards)', actionId: 'rescue_bran_kind' },
          { label: 'Demand His Salvage Stash (-5 Resolve, +140 Shards)', actionId: 'rescue_bran_fee' },
        ],
      });
    } else if (npcId === 'npc_villager_lyra') {
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Apprentice Lyra',
        title: 'Collapsed Market',
        lines: [
          'The awnings collapsed right as the archers took the roofs! Mira will be frantic looking for her herbs.',
        ],
        choices: [
          { label: 'Clear Path to Village (+6 Resolve, +75 Shards)', actionId: 'rescue_lyra_kind' },
          { label: 'Collect Escort Toll (-5 Resolve, +140 Shards)', actionId: 'rescue_lyra_fee' },
        ],
      });
    } else if (npcId === 'npc_oren') {
      this.setScreen('dialogue');
      if (this.save.hasVillageSeal && !this.save.sanctumGateOpen) {
        this.save.mainStage = 'village_choice';
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Elder's Hall · Return with the Village Seal",
          lines: [
            'You returned with the Village Seal! Already Torin and Mira have unlocked their finest forgecraft and elixirs for you.',
            'Before I unseal the Sanctum Gate to Vaelkor, one last choice remains for our village:',
          ],
          choices: [
            {
              label: 'Evacuate Villagers to the Shrine (+12 Resolve, +120 Shards, Open Gate)',
              actionId: 'village_evacuate',
            },
            {
              label: 'Search Chapel Vault for Dawnspire Reliquary (Relic +80 Shards, Open Gate)',
              actionId: 'village_relic',
            },
          ],
        });
      } else if (this.save.sanctumGateOpen) {
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Elder's Hall",
          lines: [
            this.save.resolve >= 60
              ? 'Your mercy echoes through the ash, guardian. Vaelkor waits beyond the Crypt Sanctum—if any can reach his soul, it is you.'
              : 'The Sanctum Gate stands unsealed beyond the Warden’s Crypt. End Vaelkor’s vigil and recover the Dawnbreaker Fragment.',
          ],
          choices: [{ label: 'To the Ashen Sanctum', actionId: 'close' }],
        });
      } else if (!this.save.spokenToOren) {
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Keeper of Elder's Hall",
          lines: [
            'Thank the light you made it into Ashen Village. The Crypt Warden has stolen the Village Seal and fled beyond the Outskirts.',
            'Push east through the Burning Homes, Collapsed Market, and Graveyard. Claim the Crypt Key from the Ashbound Captain, then topple the Warden.',
            'Torin at the forge and Mira at the square will bolster your steel and flasks if you bring them Ash Shards.',
          ],
          choices: [{ label: 'Accept 80 Ash Shards & Begin Hunt', actionId: 'oren_blessing' }],
        });
      } else {
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Keeper of Elder's Hall",
          lines: [
            this.save.hasCryptKey
              ? 'You hold the Crypt Key! Unlock the Warden’s Crypt east of the Ashen Graveyard and bring back the Village Seal.'
              : 'Follow the Burning Homes east into Ashen Graveyard. The Ashbound Captain guards the Crypt Key.',
            this.save.bossOutcomes.captain === 'spared'
              ? 'Word reached me you spared Captain Serik. Mercy weakens the Decay’s hold on our minds.'
              : '',
          ].filter(Boolean),
          choices: [{ label: 'Continue', actionId: 'close' }],
        });
      }
    }
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    const lookAhead = p.facing * 56;
    const targetX = p.x + p.w * 0.5 + lookAhead - this.viewW * 0.5;
    const targetY = p.y + p.h * 0.5 - this.viewH * 0.56;
    const maxCamX = WORLD_WIDTH_TILES * this.map.tileSize - this.viewW;
    const maxCamY = WORLD_HEIGHT_TILES * this.map.tileSize - this.viewH;
    const clampedX = clamp(targetX, 0, Math.max(0, maxCamX));
    const clampedY = clamp(targetY, 0, Math.max(0, maxCamY));

    this.cameraX += (clampedX - this.cameraX) * Math.min(1, dt * 7.5);
    this.cameraY += (clampedY - this.cameraY) * Math.min(1, dt * 7.5);
  }

  private updateMusicState(): void {
    if (this.bossArenaActive || this.captainArenaActive) {
      soundEngine.setMusicIntensity('boss');
      return;
    }
    const p = this.player;
    const nearEnemy = this.enemies.some((e) => e.aiState !== 'dead' && e.aiState !== 'spared' && Math.abs(e.x - p.x) < 360);
    soundEngine.setMusicIntensity(nearEnemy ? 'combat' : 'ambient');
  }

  private triggerDefeatModal(): void {
    const tx = Math.floor((this.player.x + this.player.w * 0.5) / this.map.tileSize);
    const ty = Math.floor((this.player.y + this.player.h * 0.5) / this.map.tileSize);
    const room = getRoomAtTile(tx, ty);
    const activeBoss = this.enemies.find(
      (e) =>
        e.aiState !== 'dead' &&
        (e.type === 'boss' || e.type === 'warden' || e.type === 'captain') &&
        Math.abs(e.x - this.player.x) < 600
    );

    // Soulslike Ash Shards drop at death location
    const dropRes = calculateDeathAshShardDrop(
      this.save.ashShards,
      this.save.droppedShards,
      this.player.x + this.player.w * 0.5,
      this.player.y + this.player.h,
      room.id
    );
    this.save.ashShards = dropRes.nextAshShards;
    this.save.droppedShards = dropRes.droppedShards;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });

    this.setScreen('gameover');
    this.callbacks.onRunSummary({
      outcome: 'gameover',
      clearTimeSec: Math.round(this.runTime),
      ashShards: this.save.ashShards,
      droppedShardsAmount: this.save.droppedShards?.amount,
      droppedShardsZone: this.save.droppedShards
        ? getRoomAtTile(
            Math.floor(this.save.droppedShards.x / this.map.tileSize),
            Math.floor(this.save.droppedShards.y / this.map.tileSize)
          ).name
        : undefined,
      resolve: this.save.resolve,
      enemiesSlain: this.enemiesSlain,
      sparedCount: this.save.sparedEnemyCount,
      parriesLanded: this.parriesLanded,
      damageTaken: this.damageTaken,
      bossName: activeBoss?.name,
      bossHpRemainingPct: activeBoss ? Math.round((activeBoss.hp / activeBoss.maxHp) * 100) : undefined,
      zoneReached: room.name,
    });
  }

  private triggerVictoryModal(): void {
    this.timeScale = 1;
    const ending = computeVictoryEnding(this.save);
    this.setScreen('victory');
    this.callbacks.onRunSummary({
      outcome: 'victory',
      endingId: ending.endingId,
      endingTitle: ending.endingTitle,
      endingSummary: ending.endingSummary,
      clearTimeSec: Math.round(this.runTime),
      ashShards: this.save.ashShards,
      resolve: this.save.resolve,
      enemiesSlain: this.enemiesSlain,
      sparedCount: this.save.sparedEnemyCount,
      parriesLanded: this.parriesLanded,
      damageTaken: this.damageTaken,
      bossName: 'Vaelkor, Herald of Ash',
      zoneReached: 'Ashen Sanctum',
    });
  }

  private pushHud(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPushTime < 90) return;

    const p = this.player;
    const tx = Math.floor((p.x + p.w * 0.5) / this.map.tileSize);
    const ty = Math.floor((p.y + p.h * 0.5) / this.map.tileSize);
    const room = getRoomAtTile(tx, ty);
    const interact = this.findNearbyInteractable();
    const sparableEnemy = this.findNearbySparableEnemy();
    const sparePrompt = sparableEnemy ? `[C] Spare ${sparableEnemy.name} (+Resolve)` : null;
    const tutorialHint = this.getTutorialHintText(room.id);
    const cinematicCaption =
      this.save.tutorialStep === 'intro'
        ? 'The Ashen Decay spreads across the ruined shrine. Awaken, fallen guardian.'
        : null;

    const activeBoss = this.enemies.find(
      (e) =>
        e.aiState !== 'dead' &&
        e.aiState !== 'spared' &&
        ((e.type === 'boss' && this.bossArenaActive) ||
          (e.type === 'captain' && this.captainArenaActive) ||
          (e.type === 'warden' && Math.abs(e.x - p.x) < 420))
    );

    const minimapEntities: MinimapEntity[] = [
      { x: Math.round(p.x / this.map.tileSize), y: Math.round(p.y / this.map.tileSize), kind: 'player' },
    ];
    for (const s of SHRINE_LOCATIONS) {
      minimapEntities.push({ x: Math.round(s.x / this.map.tileSize), y: Math.round(s.y / this.map.tileSize), kind: 'shrine' });
    }
    if (this.save.droppedShards) {
      minimapEntities.push({
        x: Math.round(this.save.droppedShards.x / this.map.tileSize),
        y: Math.round(this.save.droppedShards.y / this.map.tileSize),
        kind: 'remnant',
      });
    }
    for (const e of this.enemies) {
      if (e.aiState === 'dead' || e.aiState === 'spared') continue;
      minimapEntities.push({
        x: Math.round(e.x / this.map.tileSize),
        y: Math.round(e.y / this.map.tileSize),
        kind: e.type === 'boss' || e.type === 'warden' || e.type === 'captain' ? 'boss' : 'enemy',
      });
    }

    const menusKey = Object.values(this.save.tutorialMenusVisited)
      .map((v) => (v ? '1' : '0'))
      .join('');

    const mainObjective = getMainObjective(this.save);
    const qteKey = this.activeQte
      ? `${this.activeQte.id}:${Math.round(this.activeQte.progress * 100)}:${Math.round(this.activeQte.elapsed * 10)}`
      : '';
    const srKey = this.spiritRealm
      ? `${this.spiritRealm.soulHp}:${Math.round(this.spiritRealm.elapsed * 5)}`
      : '';

    const hash = [
      Math.round(p.hp),
      Math.round(p.ghostHp),
      Math.round(p.stamina),
      Math.round(p.ultimate),
      p.flasks,
      this.save.tonicCharges,
      this.save.ashShards,
      this.save.droppedShards?.amount ?? 0,
      this.save.level,
      this.save.resolve,
      this.save.mainStage,
      room.id,
      tx,
      ty,
      p.isGuarding ? '1' : '0',
      p.isSprinting ? '1' : '0',
      interact?.prompt ?? '',
      sparePrompt ?? '',
      tutorialHint ?? '',
      this.save.tutorialStep,
      this.save.tutorialCompleted ? '1' : '0',
      this.meta.tutorialCompletedOnce ? '1' : '0',
      menusKey,
      cinematicCaption ?? '',
      activeBoss ? `${activeBoss.id}:${Math.round(activeBoss.hp)}:${activeBoss.phase}:${activeBoss.aiState}` : '',
      this.bossBanner?.name ?? '',
      this.toastMessage ?? '',
      qteKey,
      srKey,
      this.activeMercy?.enemyId ?? '',
      this.debugInvincible ? '1' : '0',
    ].join('|');

    if (!force && hash === this.lastHudHash) return;
    this.lastHudHash = hash;
    this.lastHudPushTime = now;

    this.callbacks.onHudChange({
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      ghostHp: Math.round(p.ghostHp),
      stamina: Math.round(p.stamina),
      maxStamina: Math.round(p.maxStamina),
      ultimate: Math.round(p.ultimate),
      flasks: p.flasks,
      maxFlasks: p.maxFlasks,
      tonicCharges: this.save.tonicCharges,
      ashShards: this.save.ashShards,
      droppedShards: this.save.droppedShards,
      level: this.save.level,
      resolve: this.save.resolve,
      mainObjective,
      zoneName: room.name,
      roomId: room.id,
      playerX: tx,
      playerY: ty,
      invincible: this.debugInvincible,
      isGuarding: p.isGuarding,
      isSprinting: p.isSprinting,
      activeStatuses: p.statuses.map((s) => s.type),
      interactPrompt: interact?.prompt ?? null,
      sparePrompt,
      tutorialHint,
      tutorialStep: this.save.tutorialStep,
      tutorialCompleted: this.save.tutorialCompleted,
      tutorialCompletedOnce: this.meta.tutorialCompletedOnce,
      tutorialMenusVisited: { ...this.save.tutorialMenusVisited },
      cinematicCaption,
      boss: activeBoss
        ? {
            id: activeBoss.id,
            name: activeBoss.name,
            subtitle:
              activeBoss.type === 'boss'
                ? 'Herald of Ash'
                : activeBoss.type === 'captain'
                ? 'Fallen Watchman'
                : 'Guardian of the Crypt',
            hp: Math.round(activeBoss.hp),
            maxHp: Math.round(activeBoss.maxHp),
            phase: activeBoss.phase,
            stunned: activeBoss.aiState === 'stunned' || activeBoss.aiState === 'kneeling',
            sparable: activeBoss.aiState === 'kneeling',
          }
        : null,
      bossBanner: this.bossBanner,
      toastMessage: this.toastMessage,
      activeQte: this.activeQte
        ? {
            id: this.activeQte.id,
            kind: this.activeQte.kind,
            title: this.activeQte.title,
            prompt: this.activeQte.prompt,
            progress: this.activeQte.progress,
            sweetSpotStart: this.activeQte.sweetSpotStart,
            sweetSpotEnd: this.activeQte.sweetSpotEnd,
            timeLeftRatio: clamp(1 - this.activeQte.elapsed / this.activeQte.duration, 0, 1),
            requiredDirection: this.activeQte.requiredDirection,
            choices: this.activeQte.choices,
          }
        : null,
      spiritRealm: this.spiritRealm
        ? {
            active: this.spiritRealm.active,
            title: this.spiritRealm.title,
            soulHp: this.spiritRealm.soulHp,
            soulMaxHp: this.spiritRealm.soulMaxHp,
            timeRemaining: Math.max(0, this.spiritRealm.duration - this.spiritRealm.elapsed),
            duration: this.spiritRealm.duration,
          }
        : null,
      mercyChoice: this.activeMercy?.info ?? null,
      discoveredRooms: [...this.save.discoveredRooms],
      minimapEntities,
      parriesLanded: this.parriesLanded,
      enemiesSlain: this.enemiesSlain,
      damageTaken: this.damageTaken,
      clearTimeSec: Math.round(this.runTime),
      equippedWeaponName: ITEM_CATALOG[this.save.equippedWeaponId]?.name ?? 'Ashen Broadsword',
      shortcutOpen: this.save.shortcutOpen,
      hasCryptKey: this.save.hasCryptKey,
      hasVillageSeal: this.save.hasVillageSeal,
      cryptPuzzleSolved: this.save.cryptPuzzleSolved,
      sanctumGateOpen: this.save.sanctumGateOpen,
      wardenDefeated: this.save.defeatedBosses.includes('warden_miniboss'),
      bossDefeated: this.save.defeatedBosses.includes('boss_vaelkor'),
    });
  }
}
