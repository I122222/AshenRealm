import { soundEngine } from './audio';
import {
  ABSORBED_ABILITY_INFO,
  BANNER_DURATIONS,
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
  SAINT_ARENA_GATE_COL,
  SANCTUM_EAST_GATE_COL,
  SANCTUM_GATE_COL,
  SECRET_BARK_WALL_COL,
  SHORTCUT_GATE_COL,
  SHRINE_LOCATIONS,
  TUNNEL_SECRET_WALL_COL,
  VILLAGE_OFFSET_X,
  WORLD_HEIGHT_TILES,
  WORLD_WIDTH_TILES,
  buildAshenVillageMap,
  getRoomAtTile,
  isForestRoom,
  type WorldProp,
} from './levelData';
import { GameRenderer } from './renderer';
import {
  applyBossMercyOutcome,
  applyPoisonExposure,
  applyShieldImpact,
  areAllTutorialMenusVisited,
  calculateAttackDamage,
  calculateDeathAshShardDrop,
  canUnlockSkill,
  checkParrySuccess,
  clamp,
  clampUiScale,
  computeEffectiveStats,
  computeVictoryEnding,
  countTutorialMenusVisited,
  createFreshSaveData,
  evaluateQteSuccess,
  findSafeRespawnShardPosition,
  formatKeyLabel,
  getBannerDuration,
  getEffectiveFlaskHeal,
  getLevelUpCost,
  getMainObjective,
  getVendorUpgradeCost,
  isLowHpMercyThreshold,
  isTutorialStepAtOrPast,
  parseProfileMeta,
  parseSaveData,
  recordBestiaryResolution,
  recordBestiarySighting,
  recoverDroppedAshShards,
  resolveTileCollision,
  selectBestGrappleTarget,
  serializeProfileMeta,
  serializeSaveData,
  tickStatusEffects,
} from './rules';
import type {
  ActiveQteSim,
  CrumblePlatformSim,
  CryptTrapSim,
  EnemySim,
  FloatingNumber,
  GrappleTargetSim,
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
  HudMeterSnapshot,
  HudSnapshot,
  MercyChoiceHudInfo,
  MinimapEntity,
  OutcomeSceneBanner,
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
  onMeterTick?: (meters: HudMeterSnapshot) => void;
  onDialogue: (dialogue: DialoguePayload) => void;
  onRunSummary: (summary: RunSummaryStats) => void;
  onSaveChanged: (save: SaveDataV1) => void;
  onOpenMenuTab?: (tab: 'inventory' | 'map' | 'abilities' | 'bestiary') => void;
  onOpenVendor?: (vendor: 'blacksmith' | 'herbalist') => void;
  onPhotoModeChange?: (active: boolean) => void;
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
  private photoMode = false;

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

  // Encounter / QTE / Spirit Realm / Mercy / Phase 2 state
  private bossArenaActive = false;
  private captainArenaActive = false;
  private saintArenaActive = false;
  private bossBannerTimer = 0;
  private bossBanner: { name: string; subtitle: string; kind?: 'boss' | 'zone' | 'unlock' } | null = null;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private toastIsHint = false;
  private pendingDeathTimer = 0;
  private pendingVictoryTimer = 0;
  private resolveExpandedTimer = 0;
  private lastResolveDelta = 0;
  private outcomeScene: OutcomeSceneBanner | null = null;
  private outcomeSceneTimer = 0;
  private tetherRevealTimer = 0;
  private objectiveHighlightTimer: number = BANNER_DURATIONS.objectiveZoneHighlight;
  private lastObjectiveStr = '';
  private lastRoomId = '';
  private staminaActiveTimer = 0;
  private crumblePlatforms: CrumblePlatformSim[] = [];
  private activeGrappleTarget: GrappleTargetSim | null = null;
  private usedAntidoteCaches = new Set<string>();
  private saintSummonedWraith = false;
  private activeQte: ActiveQteSim | null = null;
  private spiritRealm: SpiritRealmSim | null = null;
  private activeMercy: {
    enemyId: string;
    bossKey: 'captain' | 'warden' | 'vaelkor' | 'saint' | 'practice';
    info: MercyChoiceHudInfo;
  } | null = null;

  private parriesLanded = 0;
  private enemiesSlain = 0;
  private damageTaken = 0;
  private lastHudPushTime = 0;
  private lastHudHash = '';
  private needsStaticRender = true;
  private cachedCryptRunesSet = new Set<string>();
  private cachedLitBraziersSet = new Set<string>();
  private cachedCleansedTotemsSet = new Set<string>();
  private cachedCollectedGlowcapsSet = new Set<string>();
  private cachedUnlockedItemsSet = new Set<string>();
  private syncStringSet(target: Set<string>, source: readonly string[]): Set<string> {
    if (target.size !== source.length) {
      target.clear();
      for (let i = 0; i < source.length; i++) target.add(source[i]);
    }
    return target;
  }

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
    this.applySavedBrokenWallsToMap();
    this.initCryptTraps();
    this.initCrumblePlatforms();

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

  private applySavedBrokenWallsToMap(): void {
    if (this.save.tunnelWallBroken) {
      for (let ty = 27; ty <= 30; ty++) {
        this.map.tiles[ty * this.map.width + TUNNEL_SECRET_WALL_COL] = 0;
      }
    }
    if (this.save.secretBarkBroken) {
      for (let ty = 16; ty <= 21; ty++) {
        this.map.tiles[ty * this.map.width + SECRET_BARK_WALL_COL] = 0;
      }
    }
  }

  private initCryptTraps(): void {
    const ts = this.map.tileSize;
    this.cryptTraps = [
      { id: 'trap_1', kind: 'ember_jet', x: 472 * ts, y: 23 * ts, dir: 1, period: 3.1, timer: 0.5, activeFlashTimer: 0 },
      { id: 'trap_2', kind: 'wall_dart', x: 486 * ts, y: 20 * ts, dir: 1, period: 2.8, timer: 1.4, activeFlashTimer: 0 },
      { id: 'trap_3', kind: 'ember_jet', x: 499 * ts, y: 23 * ts, dir: -1, period: 3.3, timer: 2.1, activeFlashTimer: 0 },
      { id: 'forest_branch_1', kind: 'falling_branch', x: 673 * ts, y: 10 * ts, dir: 1, period: 4.5, timer: 0, activeFlashTimer: 0, w: 34 },
      { id: 'forest_branch_2', kind: 'falling_branch', x: 720 * ts, y: 11 * ts, dir: 1, period: 4.5, timer: 0, activeFlashTimer: 0, w: 34 },
      { id: 'forest_branch_3', kind: 'falling_branch', x: 793 * ts, y: 11 * ts, dir: 1, period: 4.5, timer: 0, activeFlashTimer: 0, w: 34 },
      { id: 'forest_spike_1', kind: 'hidden_spike', x: 798 * ts, y: 22 * ts, dir: 1, period: 2.6, timer: 0.8, activeFlashTimer: 0, w: 28 },
      { id: 'forest_spike_2', kind: 'hidden_spike', x: 810 * ts, y: 22 * ts, dir: 1, period: 2.9, timer: 1.9, activeFlashTimer: 0, w: 28 },
      { id: 'forest_cloud_1', kind: 'poison_cloud', x: 762 * ts, y: 22 * ts, dir: -1, period: 3.4, timer: 1.2, activeFlashTimer: 0, w: 32 },
    ];
  }

  private initCrumblePlatforms(): void {
    const ts = this.map.tileSize;
    this.crumblePlatforms = [
      { id: 'crumble_1', x: 666 * ts, y: 18 * ts, w: 3 * ts, h: 12, state: 'intact', timer: 0 },
      { id: 'crumble_2', x: 678 * ts, y: 15 * ts, w: 3 * ts, h: 12, state: 'intact', timer: 0 },
      { id: 'crumble_3', x: 797 * ts, y: 16 * ts, w: 3 * ts, h: 12, state: 'intact', timer: 0 },
      { id: 'crumble_4', x: 952 * ts, y: 19 * ts, w: 3 * ts, h: 12, state: 'intact', timer: 0 },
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
      grappleTimer: 0,
      grappleCooldownTimer: 0,
      grappleTargetX: 0,
      grappleTargetY: 0,
      grappleStartX: 0,
      grappleStartY: 0,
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
      poisonBuildup: 0,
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

  private adjustResolve(delta: number): void {
    if (delta === 0) return;
    const prev = this.save.resolve;
    this.save.resolve = clamp(this.save.resolve + delta, 0, 100);
    if (this.save.resolve !== prev) {
      this.lastResolveDelta = delta;
      this.resolveExpandedTimer = 3.0;
    }
  }

  private triggerOutcomeScene(
    title: string,
    line: string,
    tone: OutcomeSceneBanner['tone'],
    duration: number = BANNER_DURATIONS.tier2Outcome
  ): void {
    this.outcomeScene = { title, line, tone };
    this.outcomeSceneTimer = duration;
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
    if ((this.screen !== 'playing' || this.photoMode) && !this.needsStaticRender) return;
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
      if (this.screen === 'playing' && this.photoMode) {
        e.preventDefault();
        this.setPhotoMode(false);
        return;
      }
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

    if (e.code === 'Tab' && (this.screen === 'playing' || this.screen === 'menu' || this.screen === 'paused')) {
      e.preventDefault();
      if (this.screen === 'playing') this.callbacks.onOpenMenuTab?.('inventory');
      else this.setScreen('playing');
      return;
    }

    if (e.code === 'KeyM' && (this.screen === 'playing' || this.screen === 'menu' || this.screen === 'paused')) {
      e.preventDefault();
      if (this.screen === 'playing') this.callbacks.onOpenMenuTab?.('map');
      else this.setScreen('playing');
      return;
    }

    if (this.screen !== 'playing') {
      return;
    }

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

    if (!this.keysDown.has(e.code)) {
      this.keysJustPressed.add(e.code);
      if (
        e.code === this.save.settings.keyBindings.dash ||
        e.code === this.save.settings.keyBindings.heavyAttack
      ) {
        const wasIdle = this.staminaActiveTimer <= 0;
        this.staminaActiveTimer = BANNER_DURATIONS.staminaIdleFade;
        if (wasIdle) this.pushHud(true);
      }
    }
    this.keysDown.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    if (this.screen === 'playing' && this.keysDown.has(e.code)) {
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
        if (action === 'dash' || action === 'heavyAttack') {
          const wasIdle = this.staminaActiveTimer <= 0;
          this.staminaActiveTimer = BANNER_DURATIONS.staminaIdleFade;
          if (wasIdle) this.pushHud(true);
        }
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
    if (next !== 'playing' && this.photoMode) {
      this.photoMode = false;
      this.callbacks.onPhotoModeChange?.(false);
    }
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

  isCombatLockedOut(): boolean {
    return (
      this.bossArenaActive ||
      this.captainArenaActive ||
      this.saintArenaActive ||
      Boolean(this.spiritRealm?.active)
    );
  }

  setPhotoMode(active: boolean): boolean {
    if (active && this.isCombatLockedOut()) {
      this.showToast('Photo Mode unavailable during boss fights or Spirit Realm');
      this.pushHud(true);
      return false;
    }
    this.photoMode = active;
    this.callbacks.onPhotoModeChange?.(active);
    if (active) {
      this.screen = 'playing';
      this.needsStaticRender = true;
      this.clearAllInputs();
      this.syncBodyState();
      this.callbacks.onScreenChange('playing');
      this.pushHud(true);
      this.scheduleLoop();
    } else {
      this.needsStaticRender = true;
      this.clearAllInputs();
      this.canvas?.focus();
      this.pushHud(true);
      this.scheduleLoop();
    }
    return true;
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

    const built = buildAshenVillageMap();
    this.map = built.map;
    this.props = built.props;
    this.initCryptTraps();
    this.initCrumblePlatforms();
    this.usedAntidoteCaches.clear();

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
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
    this.bossBanner = null;
    this.toastMessage = null;
    this.toastTimer = 0;
    this.toastIsHint = false;
    this.pendingDeathTimer = 0;
    this.pendingVictoryTimer = 0;
    this.resolveExpandedTimer = 0;
    this.lastResolveDelta = 0;
    this.outcomeScene = null;
    this.outcomeSceneTimer = 0;
    this.tetherRevealTimer = 0;
    this.objectiveHighlightTimer = BANNER_DURATIONS.objectiveZoneHighlight;
    this.lastObjectiveStr = '';
    this.lastRoomId = '';
    this.staminaActiveTimer = 0;
    this.activeGrappleTarget = null;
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
    const built = buildAshenVillageMap();
    this.map = built.map;
    this.props = built.props;
    this.applySavedBrokenWallsToMap();
    this.initCryptTraps();
    this.initCrumblePlatforms();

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
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
    this.bossBanner = null;
    this.toastMessage = null;
    this.toastTimer = 0;
    this.toastIsHint = false;
    this.pendingDeathTimer = 0;
    this.pendingVictoryTimer = 0;
    this.outcomeScene = null;
    this.outcomeSceneTimer = 0;
    this.tetherRevealTimer = 0;
    this.objectiveHighlightTimer = BANNER_DURATIONS.objectiveZoneHighlight;
    this.lastObjectiveStr = '';
    this.lastRoomId = '';
    this.staminaActiveTimer = 0;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;
    this.clearPools();
    this.spawnWorldEnemies(true);
    this.snapCameraToPlayer();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
  }

  private getFallbackShrineCoords(): { x: number; y: number } {
    const shrineLoc = SHRINE_LOCATIONS.find((s) => s.id === this.save.lastShrineId);
    if (shrineLoc && this.save.discoveredShrines.includes(shrineLoc.id)) {
      return { x: shrineLoc.x - 12, y: shrineLoc.y - 44 };
    }
    if (this.save.discoveredRooms.includes('village_square')) {
      return { x: this.shrinePos.x - 12, y: this.shrinePos.y - 44 };
    }
    if (this.save.tutorialCompleted) {
      return { x: this.tutorialSkipSpawn.x, y: this.tutorialSkipSpawn.y };
    }
    if (
      this.save.lastShrineId === 'awakening_shrine_prop' &&
      isTutorialStepAtOrPast(this.save.tutorialStep, 'pull_lever')
    ) {
      return { x: this.awakeningShrinePos.x - 12, y: this.awakeningShrinePos.y - 44 };
    }
    return { x: this.playerSpawn.x, y: this.playerSpawn.y };
  }

  respawnAtShrineFromPause(): boolean {
    if (this.isCombatLockedOut()) {
      this.showToast('Cannot respawn at Shrine during boss fights or Spirit Realm');
      this.pushHud(true);
      return false;
    }
    const fallback = this.getFallbackShrineCoords();
    const safeDrop = findSafeRespawnShardPosition(
      this.map,
      this.player.x + this.player.w * 0.5,
      this.player.y + this.player.h,
      fallback.x,
      fallback.y
    );
    const dropTx = Math.floor(safeDrop.x / this.map.tileSize);
    const dropTy = Math.floor((safeDrop.y - 16) / this.map.tileSize);
    const dropRoom = getRoomAtTile(dropTx, dropTy);
    const dropRes = calculateDeathAshShardDrop(
      this.save.ashShards,
      this.save.droppedShards,
      safeDrop.x,
      safeDrop.y,
      dropRoom.id
    );
    this.save.ashShards = dropRes.nextAshShards;
    this.save.droppedShards = dropRes.droppedShards;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.respawnAtShrine();
    return true;
  }

  abandonToTitle(): void {
    if (this.isCombatLockedOut()) {
      const fallback = this.getFallbackShrineCoords();
      const safeDrop = findSafeRespawnShardPosition(
        this.map,
        this.player.x + this.player.w * 0.5,
        this.player.y + this.player.h,
        fallback.x,
        fallback.y
      );
      const dropTx = Math.floor(safeDrop.x / this.map.tileSize);
      const dropTy = Math.floor((safeDrop.y - 16) / this.map.tileSize);
      const dropRoom = getRoomAtTile(dropTx, dropTy);
      const dropRes = calculateDeathAshShardDrop(
        this.save.ashShards,
        this.save.droppedShards,
        safeDrop.x,
        safeDrop.y,
        dropRoom.id
      );
      this.save.ashShards = dropRes.nextAshShards;
      this.save.droppedShards = dropRes.droppedShards;
    }
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
    this.activeQte = null;
    this.spiritRealm = null;
    this.activeMercy = null;
    this.timeScale = 1;
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('title');
  }

  respawnAtShrine(): void {
    this.stats = this.recomputeStats();
    const { x: sx, y: sy } = this.getFallbackShrineCoords();
    this.player = this.createPlayerAt(sx, sy);
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
    this.initCrumblePlatforms();
    this.usedAntidoteCaches.clear();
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
    this.player.poisonBuildup = 0;
    this.usedAntidoteCaches.clear();
    this.initCrumblePlatforms();
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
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
    this.saintArenaActive = false;
    this.saintSummonedWraith = false;
    this.initCrumblePlatforms();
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
    | 'antidoteDraught'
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
    } else if (action === 'antidoteDraught') {
      if (
        !this.save.miraAntidoteUnlocked ||
        this.save.ashShards < VENDOR_COSTS.antidoteDraught ||
        this.save.antidoteCharges >= 4
      ) {
        return false;
      }
      this.save.ashShards -= VENDOR_COSTS.antidoteDraught;
      this.save.antidoteCharges += 1;
      soundEngine.playAntidote();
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
    p.poisonBuildup = 0;
    p.healFlashTimer = 0.4;
    soundEngine.playHeal();
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 16, '#38bdf8', 150, -60);
    this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 12, 'ASH TONIC +45', '#38bdf8', 1.1);
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
  }

  useAntidote(): boolean {
    if (this.screen !== 'playing' || this.save.antidoteCharges <= 0) return false;
    const p = this.player;
    const isPoisoned = p.statuses.some((s) => s.type === 'poison');
    if (!isPoisoned && p.poisonBuildup <= 0) return false;
    this.save.antidoteCharges -= 1;
    p.statuses = p.statuses.filter((s) => s.type !== 'poison');
    p.poisonBuildup = 0;
    p.healFlashTimer = 0.35;
    soundEngine.playAntidote();
    this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 18, '#4ade80', 160, -65);
    this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 14, 'POISON PURGED', '#4ade80', 1.1);
    this.showToast('Antidote Draught Purged Poison');
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
    return true;
  }

  useGrapple(): boolean {
    if (
      this.screen !== 'playing' ||
      !this.save.hasSpiritGrapple ||
      this.activeQte ||
      this.activeMercy ||
      this.spiritRealm
    ) {
      return false;
    }
    const p = this.player;
    if (p.grappleCooldownTimer > 0 || p.grappleTimer > 0 || p.stamina < 10) return false;
    const target = this.activeGrappleTarget ?? this.computeActiveGrappleTarget();
    if (!target) return false;

    p.stamina -= 10;
    p.staminaRegenDelayTimer = 0.35;
    p.grappleCooldownTimer = this.stats.grappleCooldown;
    soundEngine.playGrapple();

    if (target.kind === 'enemy') {
      const enemy = this.enemies.find((e) => e.id === target.id);
      if (enemy) {
        const isHeavy =
          enemy.type === 'shieldbearer' ||
          enemy.type === 'thorn_sentinel' ||
          enemy.type === 'elite' ||
          enemy.type === 'root_horror' ||
          enemy.type === 'captain' ||
          enemy.type === 'warden' ||
          enemy.type === 'boss' ||
          enemy.type === 'root_saint';
        if (!isHeavy) {
          // Yank lighter foe toward player and stun briefly
          const pullDir = Math.sign(p.x - enemy.x) || -p.facing;
          enemy.vx = pullDir * 340;
          enemy.vy = -120;
          enemy.aiState = 'stunned';
          enemy.stateTimer = 0.75;
          this.spawnBurst(enemy.x + enemy.w * 0.5, enemy.y + enemy.h * 0.5, 14, '#5eead4', 180, -40);
          this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 12, 'YANKED!', '#5eead4', 1.0);
          return true;
        }
      }
    }

    // Zip player smoothly toward Spirit Anchor / heavy target
    p.grappleStartX = p.x;
    p.grappleStartY = p.y;
    p.grappleTargetX = target.x - p.w * 0.5;
    p.grappleTargetY = target.y - p.h * 0.5;
    p.grappleTimer = 0.24;
    p.vx = 0;
    p.vy = 0;
    p.dashTimer = 0;
    p.doubleJumpUsed = false;
    p.iframeTimer = Math.max(p.iframeTimer, 0.34);
    p.facing = target.x >= p.x + p.w * 0.5 ? 1 : -1;
    this.spawnBurst(target.x, target.y, 16, '#5eead4', 180, -30);
    return true;
  }

  continueFromVaelkorVictory(): void {
    const ts = this.map.tileSize;
    this.save.villageNorthGateOpen = true;
    this.save.miraAntidoteUnlocked = true;
    if (this.save.mainStage === 'complete' || this.save.mainStage === 'enter_sanctum') {
      this.save.mainStage = 'return_village_forest';
    }
    this.player.x = 612 * ts;
    this.player.y = 24 * ts - 44;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.bossArenaActive = false;
    this.snapCameraToPlayer();
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.setScreen('playing');
    this.showToast('Eastern Sanctum Gate Open · Cross Sanctum Threshold');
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
      uiScale: clampUiScale(partial.uiScale ?? this.save.settings.uiScale),
      keyBindings: {
        ...this.save.settings.keyBindings,
        ...(partial.keyBindings ?? {}),
      },
    };
    soundEngine.setConfig(this.save.settings.muted, this.save.settings.masterVolume);
    this.persistSave();
    this.callbacks.onSaveChanged({ ...this.save });
    this.pushHud(true);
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
      this.adjustResolve(12);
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
          this.adjustResolve(6);
          this.save.ashShards += 75;
          this.showToast('Rescued Bran (+6 Resolve, +75 Ash Shards)');
        } else {
          this.adjustResolve(-5);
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
          this.adjustResolve(6);
          this.save.ashShards += 75;
          this.showToast('Rescued Apprentice Lyra (+6 Resolve, +75 Ash Shards)');
        } else {
          this.adjustResolve(-5);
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
    } else if (actionId === 'oren_forest_warned') {
      this.save.elderOrenForestSceneSeen = true;
      this.save.villageNorthGateOpen = true;
      this.save.miraAntidoteUnlocked = true;
      if (this.save.mainStage === 'return_village_forest') {
        this.save.mainStage = 'enter_forest';
      }
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      this.setScreen('playing');
      this.showToast('North Gate Unsealed · Speak with Mira or Enter Whispering Forest');
    } else if (actionId === 'wren_accept') {
      if (this.save.wrenQuestStage === 'none') {
        this.save.wrenQuestStage = 'active';
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Quest Accepted: Blighted Glowcaps (0/3)');
      }
      this.setScreen('playing');
    } else if (actionId === 'wren_turnin') {
      if (this.save.wrenQuestStage !== 'complete' && this.save.collectedGlowcaps.length >= 3) {
        this.save.wrenQuestStage = 'complete';
        this.save.ashShards += 220;
        this.save.antidoteCharges = Math.min(4, this.save.antidoteCharges + 2);
        this.adjustResolve(6);
        soundEngine.playVictory();
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Wren Quest Complete (+220 Shards, +2 Antidotes, +6 Resolve)');
      }
      this.setScreen('playing');
    } else if (actionId === 'veyra_accept') {
      if (this.save.veyraQuestStage === 'none') {
        this.save.veyraQuestStage = 'active';
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Quest Accepted: Silent Forest Totems (0/3)');
      }
      this.setScreen('playing');
    } else if (actionId === 'veyra_turnin') {
      if (this.save.veyraQuestStage !== 'complete' && this.save.cleansedTotems.length >= 3) {
        this.save.veyraQuestStage = 'complete';
        this.save.ashShards += 260;
        this.adjustResolve(8);
        soundEngine.playVictory();
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Veyra Quest Complete (+260 Shards, +8 Resolve)');
      }
      this.setScreen('playing');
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

    if (bossKey === 'practice') {
      if (enemy) {
        enemy.hp = enemy.maxHp;
        enemy.aiState = 'idle';
      }
      const previewLabel =
        outcome === 'spared'
          ? 'Mercy Preview (+15 Resolve in real fights) · Practice stats unchanged'
          : outcome === 'absorbed'
          ? 'Absorb Preview (-18 Resolve in real fights) · Practice stats unchanged'
          : 'Defeat Preview (0 Resolve in real fights) · Practice stats unchanged';
      this.triggerOutcomeScene(
        'Practice Complete · Resolve Unchanged',
        previewLabel,
        outcome === 'spared' ? 'mercy' : outcome === 'absorbed' ? 'absorb' : 'defeat',
        BANNER_DURATIONS.tier2Outcome
      );
      this.pushHud(true);
      return;
    }

    const reward = applyBossMercyOutcome(bossKey, outcome);
    this.adjustResolve(reward.resolveDelta);
    this.save.ashShards += reward.bonusShards;
    this.save.bossOutcomes[bossKey] = outcome;
    this.save.resolveGuideUnlocked = true;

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
      recordBestiaryResolution(this.save, enemy.type);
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
      const tone = outcome === 'spared' ? 'mercy' : outcome === 'absorbed' ? 'absorb' : 'defeat';
      const title =
        outcome === 'spared'
          ? 'Captain Serik Spared (+15 Resolve)'
          : outcome === 'absorbed'
          ? `Absorbed ${ABSORBED_ABILITY_INFO.captain_cleave.name} (-18 Resolve)`
          : 'Ashbound Captain Defeated';
      const line =
        outcome === 'spared'
          ? 'Serik entrusts his Oath Ring & Crypt Key · Resolve Guide unlocked in Quests & Lore.'
          : outcome === 'absorbed'
          ? 'You draw his ember · Resolve Guide unlocked in Quests & Lore.'
          : 'Serik leaves the Crypt Key · Resolve Guide unlocked in Quests & Lore.';
      this.triggerOutcomeScene(title, line, tone, BANNER_DURATIONS.tier2OutcomeExtended);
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
      const tone = outcome === 'spared' ? 'mercy' : outcome === 'absorbed' ? 'absorb' : 'defeat';
      const title =
        outcome === 'spared'
          ? 'Crypt Warden Spared (+15 Resolve)'
          : outcome === 'absorbed'
          ? `Absorbed ${ABSORBED_ABILITY_INFO.warden_bulwark.name} (-20 Resolve)`
          : 'Crypt Warden Defeated';
      this.triggerOutcomeScene(
        title,
        'Village Seal reclaimed · Return to Elder Oren to unseal the Sanctum.',
        tone,
        BANNER_DURATIONS.tier2Outcome
      );
    } else if (bossKey === 'vaelkor') {
      if (!this.save.defeatedBosses.includes('boss_vaelkor')) {
        this.save.defeatedBosses.push('boss_vaelkor');
      }
      this.save.villageNorthGateOpen = true;
      this.save.miraAntidoteUnlocked = true;
      this.save.heartRootDrillSeen = true;
      this.save.mainStage = 'return_village_forest';
      this.bossArenaActive = false;
      soundEngine.playVictory();
      const tone = outcome === 'spared' ? 'mercy' : outcome === 'absorbed' ? 'absorb' : 'defeat';
      this.triggerOutcomeScene(
        outcome === 'spared'
          ? 'Vaelkor Forgiven (+18 Resolve)'
          : outcome === 'absorbed'
          ? 'Vaelkor’s Ember Consumed (-25 Resolve)'
          : 'Vaelkor Felled',
        'The eastern Sanctum gate unseals toward Sanctum Threshold & Ashen Village.',
        tone,
        BANNER_DURATIONS.tier2Outcome
      );
      this.pendingVictoryTimer = 0.8;
    } else if (bossKey === 'saint') {
      if (!this.save.defeatedBosses.includes('boss_root_saint')) {
        this.save.defeatedBosses.push('boss_root_saint');
      }
      this.saintArenaActive = false;
      this.save.heartRootChoice = reward.heartRootChoice ?? 'severed';
      this.save.hasSpiritGrapple = true;
      this.tetherRevealTimer = 2.6;
      this.save.mainStage = 'anchor_grotto';
      soundEngine.playVictory();
      soundEngine.playGrapple();
      const gKey = formatKeyLabel(this.save.settings.keyBindings.grapple);
      const header =
        outcome === 'spared'
          ? 'Heart-Root Purified (+18 Resolve) · Spirit Grapple Bound'
          : outcome === 'absorbed'
          ? 'Rootheart Claimed (-22 Resolve) · Spirit Grapple Bound'
          : 'Rootbound Husk Severed · Spirit Grapple Bound';
      this.triggerOutcomeScene(
        header,
        `Spirit silk binds to your gauntlet · Enter Anchor Grotto east & press [${gKey}] to Grapple.`,
        'grapple',
        BANNER_DURATIONS.tier2OutcomeExtended
      );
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
    recordBestiaryResolution(this.save, target.type);
    this.adjustResolve(3);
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
      | 'threshold'
      | 'forest_trail'
      | 'moonpool'
      | 'mire'
      | 'thicket'
      | 'saint'
      | 'anchor_grotto'
      | 'canopy'
  ): void {
    const ts = this.map.tileSize;
    const O = VILLAGE_OFFSET_X;
    this.bossArenaActive = false;
    this.captainArenaActive = false;
    this.saintArenaActive = false;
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
    } else {
      this.save.tutorialCompleted = true;
      this.save.tutorialStep = 'complete';
      this.save.hasCryptKey = true;
      this.save.cryptPuzzleSolved = true;
      this.save.hasVillageSeal = true;
      this.save.sanctumGateOpen = true;
      this.save.villageNorthGateOpen = true;
      this.save.miraAntidoteUnlocked = true;
      for (const b of ['captain_miniboss', 'warden_miniboss', 'boss_vaelkor']) {
        if (!this.save.defeatedBosses.includes(b)) this.save.defeatedBosses.push(b);
      }
      if (zone === 'threshold') {
        this.player.x = 622 * ts;
        this.player.y = 24 * ts - 44;
      } else if (zone === 'forest_trail') {
        this.save.mainStage = 'confront_saint';
        this.player.x = 652 * ts;
        this.player.y = 22 * ts - 44;
      } else if (zone === 'moonpool') {
        this.save.mainStage = 'confront_saint';
        this.player.x = 720 * ts;
        this.player.y = 22 * ts - 44;
      } else if (zone === 'mire') {
        this.save.mainStage = 'confront_saint';
        this.player.x = 738 * ts;
        this.player.y = 22 * ts - 44;
      } else if (zone === 'thicket') {
        this.save.mainStage = 'confront_saint';
        this.player.x = 792 * ts;
        this.player.y = 22 * ts - 44;
      } else if (zone === 'saint') {
        this.save.mainStage = 'confront_saint';
        this.player.x = 882 * ts;
        this.player.y = 23 * ts - 44;
      } else if (zone === 'anchor_grotto') {
        this.save.hasSpiritGrapple = true;
        if (!this.save.defeatedBosses.includes('boss_root_saint')) {
          this.save.defeatedBosses.push('boss_root_saint');
        }
        this.save.mainStage = 'anchor_grotto';
        this.player.x = 920 * ts;
        this.player.y = 22 * ts - 44;
      } else if (zone === 'canopy') {
        this.save.hasSpiritGrapple = true;
        this.save.anchorGrottoCleared = true;
        if (!this.save.defeatedBosses.includes('boss_root_saint')) {
          this.save.defeatedBosses.push('boss_root_saint');
        }
        this.player.x = 950 * ts;
        this.player.y = 22 * ts - 44;
      }
    }
    this.player.vx = 0;
    this.player.vy = 0;
    this.spawnWorldEnemies(true);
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
        if (def.type === 'root_saint' && this.save.defeatedBosses.includes('boss_root_saint')) continue;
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
      forest_stalker: { name: 'Forest Stalker', w: 24, h: 40, hp: 88, souls: 65, shielded: false },
      thorn_sentinel: { name: 'Thorn Sentinel', w: 30, h: 46, hp: 135, souls: 95, shielded: true },
      sporecaster: { name: 'Blight Sporecaster', w: 24, h: 42, hp: 76, souls: 60, shielded: false },
      vine_wraith: { name: 'Vine Wraith', w: 26, h: 42, hp: 82, souls: 75, shielded: false },
      root_horror: { name: 'Sunless Root Horror', w: 38, h: 54, hp: 240, souls: 210, shielded: false },
      root_saint: { name: 'The Rootbound Saint', w: 44, h: 64, hp: 520, souls: 450, shielded: false },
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
      aiState:
        type === 'dummy' || type === 'target'
          ? 'idle'
          : type === 'ambusher' || type === 'forest_stalker'
          ? 'ambush_wait'
          : 'patrol',
      stateTimer: 0.4,
      attackCooldown: 0.5,
      attackKind:
        type === 'archer'
          ? 'shoot'
          : type === 'sporecaster'
          ? 'spore'
          : type === 'vine_wraith'
          ? 'phase_dart'
          : 'melee',
      parryable: true,
      hasHitPlayerThisSwing: false,
      shieldedFront: c.shielded,
      shieldCracks: 0,
      poiseHits: 0,
      weakPointExposedTimer: 0,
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

  private showToast(msg: string, isTeachingHint = false): void {
    this.toastMessage = msg;
    this.toastIsHint = isTeachingHint;
    this.toastTimer = getBannerDuration(isTeachingHint ? 'teaching_hint' : 'toast');
  }

  private loop = (ts: number) => {
    this.rafId = null;
    if (!this.mounted) return;

    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

    this.pollGamepad();

    if (this.screen === 'playing' && !this.photoMode) {
      this.updateSimulation(dt);
    } else if (this.screen === 'title' || this.screen === 'character') {
      soundEngine.setMusicIntensity('silent');
    } else {
      const tx = Math.floor((this.player.x + this.player.w * 0.5) / this.map.tileSize);
      const ty = Math.floor((this.player.y + this.player.h * 0.5) / this.map.tileSize);
      const room = getRoomAtTile(tx, ty);
      soundEngine.setMusicIntensity(isForestRoom(room.id) ? 'forest_ambient' : 'ambient');
    }

    if (this.ctx && ((this.screen === 'playing' && !this.photoMode) || this.needsStaticRender)) {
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
        crumblePlatforms: this.crumblePlatforms,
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
        secretBarkBroken: this.save.secretBarkBroken,
        hasCryptKey: this.save.hasCryptKey,
        cryptPuzzleSolved: this.save.cryptPuzzleSolved,
        sanctumGateOpen: this.save.sanctumGateOpen,
        villageNorthGateOpen: this.save.villageNorthGateOpen,
        forestShortcutOpen: this.save.forestShortcutOpen,
        hasSpiritGrapple: this.save.hasSpiritGrapple,
        heartRootChoice: this.save.heartRootChoice,
        cryptRunesLit: this.syncStringSet(this.cachedCryptRunesSet, this.save.cryptRunesLit),
        litBraziers: this.syncStringSet(this.cachedLitBraziersSet, this.save.litBraziers),
        cleansedTotems: this.syncStringSet(this.cachedCleansedTotemsSet, this.save.cleansedTotems),
        collectedGlowcaps: this.syncStringSet(this.cachedCollectedGlowcapsSet, this.save.collectedGlowcaps),
        usedAntidoteCaches: this.usedAntidoteCaches,
        droppedShards: this.save.droppedShards,
        collectedItemIds: this.syncStringSet(this.cachedUnlockedItemsSet, this.save.unlockedItemIds),
        lockOnTargetId: this.findLockOnTarget()?.id ?? null,
        grappleTarget: this.activeGrappleTarget,
        bossArenaActive: this.bossArenaActive || this.captainArenaActive || this.saintArenaActive,
        closedTutorialBarrierCols: this.getClosedTutorialBarriers(),
        highlightedPropId: this.getHighlightedPropId(),
        crackedStoneBroken: this.crackedStoneBroken,
        collapsingDoorDrop: this.collapsingDoorDrop,
        cinematicProgress:
          this.save.tutorialStep === 'intro' ? clamp(this.cinematicTimer / 2.0, 0, 1) : 1,
        tetherRevealTimer: this.tetherRevealTimer,
        grappleKeyLabel: formatKeyLabel(this.save.settings.keyBindings.grapple),
        antidoteKeyLabel: formatKeyLabel(this.save.settings.keyBindings.antidote),
        spiritRealm: this.spiritRealm,
      });
    }

    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.virtualActionsJustPressed.clear();

    if ((this.screen === 'playing' && !this.photoMode) || this.needsStaticRender) {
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
    mapAction(8, 'grapple');
    mapAction(12, 'interact');
    mapAction(13, 'antidote');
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
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.toastIsHint = false;
      }
    }
    if (this.bossBannerTimer > 0) {
      this.bossBannerTimer -= dt;
      if (this.bossBannerTimer <= 0) this.bossBanner = null;
    }
    if (this.resolveExpandedTimer > 0) {
      this.resolveExpandedTimer = Math.max(0, this.resolveExpandedTimer - dt);
    }
    if (this.objectiveHighlightTimer > 0) {
      this.objectiveHighlightTimer = Math.max(0, this.objectiveHighlightTimer - dt);
    }
    const wasStaminaIdle = this.staminaActiveTimer <= 0;
    if (
      this.isActionJustPressed('dash') ||
      this.isActionJustPressed('heavyAttack') ||
      this.isActionDown('heavyAttack') ||
      this.player.stamina < this.player.maxStamina - 0.5 ||
      this.player.isGuarding ||
      this.player.isSprinting
    ) {
      this.staminaActiveTimer = BANNER_DURATIONS.staminaIdleFade;
      if (wasStaminaIdle) {
        this.pushHud(true);
      }
    } else if (this.staminaActiveTimer > 0) {
      this.staminaActiveTimer = Math.max(0, this.staminaActiveTimer - dt);
    }
    if (this.tetherRevealTimer > 0) {
      this.tetherRevealTimer = Math.max(0, this.tetherRevealTimer - dt);
    }
    if (this.outcomeSceneTimer > 0) {
      this.outcomeSceneTimer -= dt;
      if (this.outcomeSceneTimer <= 0) this.outcomeScene = null;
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
      this.pushMeters();
      this.pushHud(false);
      return;
    }

    // Active Spirit Realm bullet-hell sub-encounter
    if (this.spiritRealm?.active) {
      this.updateSpiritRealm(dt);
      this.pushMeters();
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

    this.updateCrumblePlatforms(simDt);
    this.updatePlayer(simDt);
    this.activeGrappleTarget = this.computeActiveGrappleTarget();
    if (this.activeGrappleTarget && this.save.hasSpiritGrapple && !this.save.grappleHintSeen) {
      this.save.grappleHintSeen = true;
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      const gKey = formatKeyLabel(this.save.settings.keyBindings.grapple);
      this.showToast(`Press [${gKey}] to Grapple`, true);
    }
    this.updateTutorialSequence(simDt);
    this.updateCryptTraps(simDt);
    this.updateEnemies(simDt);
    this.updateProjectiles(simDt);
    this.updateHazardWaves(simDt);
    this.updateCamera(dt);
    this.updateMusicState();
    this.pushMeters();
    this.pushHud(false);
  }

  private updateCrumblePlatforms(dt: number): void {
    for (const cp of this.crumblePlatforms) {
      if (cp.state === 'shaking') {
        cp.timer -= dt;
        if (cp.timer <= 0) {
          cp.state = 'fallen';
          cp.timer = 2.6;
          this.spawnBurst(cp.x + cp.w * 0.5, cp.y, 10, '#4d7c0f', 110, 40);
        }
      } else if (cp.state === 'fallen') {
        cp.timer -= dt;
        if (cp.timer <= 0) {
          cp.state = 'intact';
          cp.timer = 0;
        }
      }
    }
  }

  private computeActiveGrappleTarget(): GrappleTargetSim | null {
    if (!this.save.hasSpiritGrapple) return null;
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    const candidates: GrappleTargetSim[] = [];

    for (const prop of this.props) {
      if (prop.kind !== 'spirit_anchor' || prop.id === 'anchor_threshold_tease') continue;
      candidates.push({
        id: prop.id,
        x: prop.x,
        y: prop.y,
        kind: 'anchor',
        label: prop.label ?? 'Spirit Anchor',
      });
    }
    for (const e of this.enemies) {
      if (
        e.aiState === 'dead' ||
        e.aiState === 'spared' ||
        e.aiState === 'kneeling' ||
        e.type === 'dummy' ||
        e.type === 'construct' ||
        e.type === 'target'
      ) {
        continue;
      }
      candidates.push({
        id: e.id,
        x: e.x + e.w * 0.5,
        y: e.y + e.h * 0.45,
        kind: 'enemy',
        label: e.name,
      });
    }

    return selectBestGrappleTarget(pcx, pcy, p.facing, this.stats.grappleReach, candidates);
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
    context: 'vaelkor_p3' | 'chapel_trial' | 'sanctum_prelude' | 'heart_root_drill',
    title: string,
    duration: number,
    subtitle?: string
  ): void {
    this.spiritRealm = {
      active: true,
      context,
      title,
      subtitle,
      soulX: 0,
      soulY: 0.35,
      soulHp: 100,
      soulMaxHp: 100,
      iframeTimer: 0.4,
      dashCooldown: 0,
      elapsed: 0,
      duration,
      waveTimer: 0.35,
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

    const isLowStakesDrill = sr.context === 'sanctum_prelude' || sr.context === 'heart_root_drill';

    // Spawn geometric Spirit Realm projectile patterns
    sr.waveTimer -= dt;
    if (sr.waveTimer <= 0) {
      sr.waveIndex += 1;
      if (isLowStakesDrill) {
        sr.waveTimer = 1.05;
        const count = 8;
        const rot = sr.waveIndex * 0.45;
        const ringColor = sr.context === 'heart_root_drill' ? '#5eead4' : '#fbbf24';
        for (let i = 0; i < count; i++) {
          // Leave wide gap on indices 0 and 1 so a watchful player can easily weave through
          if (i === 0 || i === 1) continue;
          const ang = rot + (i / count) * Math.PI * 2;
          sr.bullets.push({
            x: 0,
            y: -0.58,
            vx: Math.cos(ang) * 0.42,
            vy: Math.sin(ang) * 0.42,
            radius: 0.044,
            color: ringColor,
            life: 4.0,
          });
        }
      } else {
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
        this.trauma = 0.28;
        soundEngine.playPlayerHurt();
        if (isLowStakesDrill) {
          // Non-lethal Spirit Echo Prelude / Drill: being struck drains Soul Integrity and ends cleanly
          sr.soulHp = 0;
          this.finishSpiritRealm(false);
          return;
        }
        sr.soulHp = Math.max(0, sr.soulHp - 18);
        sr.iframeTimer = 0.5;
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

    if (sr.context === 'sanctum_prelude') {
      this.save.sanctumPreludeSeen = true;
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      if (survived) {
        soundEngine.playShrineRest();
        this.showToast('Soul Integrity Attuned · Vaelkor Approaches');
      } else {
        this.showToast('Spirit Echo Ended Cleanly · Stand Ready for Vaelkor');
      }
    } else if (sr.context === 'heart_root_drill') {
      this.save.heartRootDrillSeen = true;
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      if (survived) {
        soundEngine.playShrineRest();
        this.showToast('Soul Integrity Attuned · The Rootbound Saint Awakes');
      } else {
        this.showToast('Heart-Root Echo Receded · The Rootbound Saint Awakes');
      }
    } else if (sr.context === 'chapel_trial') {
      if (survived) {
        this.save.chapelTrialCleared = true;
        this.adjustResolve(10);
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

  private openBossMercyChoice(
    enemy: EnemySim,
    bossKey: 'captain' | 'warden' | 'vaelkor' | 'saint' | 'practice'
  ): void {
    enemy.hp = Math.max(1, enemy.hp);
    enemy.aiState = 'kneeling';
    enemy.vx = 0;
    this.timeScale = 0.2;

    if (bossKey === 'practice') {
      this.activeMercy = {
        enemyId: enemy.id,
        bossKey,
        info: {
          enemyId: enemy.id,
          name: 'Training Yard Practice',
          title: 'Preview Only · Resolve & Ash Shards Unchanged',
          spareSummary: 'Spare (+Resolve): Preserve foes & unlock mercy rewards.',
          defeatSummary: 'Defeat (0 Resolve): Honorable kill for maximum Shards.',
          absorbSummary: 'Absorb (-Resolve): Claim boss power at the cost of Resolve.',
          isPractice: true,
        },
      };
    } else if (bossKey === 'captain') {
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
    } else if (bossKey === 'saint') {
      this.activeMercy = {
        enemyId: enemy.id,
        bossKey,
        info: {
          enemyId: enemy.id,
          name: 'The Rootbound Saint',
          title: 'Ancient Sap Exposed · Decide the Heart-Root’s Fate',
          spareLabel: 'Purify the Heart-Root',
          defeatLabel: 'Sever the Rootbound Husk',
          absorbLabel: 'Claim the Rootheart',
          spareSummary: '+18 Resolve · Cleansed Sap Core & Spirit Grapple',
          defeatSummary: '+520 Ash Shards · Restores Natural Forest Silence & Spirit Grapple',
          absorbSummary: '-22 Resolve · Rootbound Vow, Heart-Root Sigil & Spirit Grapple',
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
    const py = this.player.y + this.player.h;
    const ts = this.map.tileSize;
    const inCrypt = px >= 460 * ts && px <= 540 * ts;
    const inForest = px >= 648 * ts;
    if (!inCrypt && !inForest) return;

    for (const trap of this.cryptTraps) {
      trap.activeFlashTimer = Math.max(0, trap.activeFlashTimer - dt);
      if (trap.kind === 'ember_jet' || trap.kind === 'wall_dart') {
        if (!inCrypt) continue;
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
      } else if (trap.kind === 'falling_branch') {
        if (!inForest) continue;
        if (trap.timer > 0) {
          trap.timer = Math.max(0, trap.timer - dt);
        } else if (Math.abs(px - trap.x) < 62 && py > trap.y) {
          trap.timer = trap.period;
          trap.activeFlashTimer = 0.55;
          this.spawnProjectile(false, trap.x, trap.y + 12, 0, 330, 10, 16, '#84cc16', 0);
          soundEngine.playTelegraph();
        }
      } else if (trap.kind === 'hidden_spike') {
        if (!inForest) continue;
        trap.timer += dt;
        if (trap.timer >= trap.period - 0.45 && trap.activeFlashTimer <= 0.05) {
          trap.activeFlashTimer = 0.45;
        }
        if (trap.timer >= trap.period) {
          trap.timer = 0;
          trap.activeFlashTimer = 0.3;
          soundEngine.playTelegraph();
          this.spawnBurst(trap.x, trap.y - 4, 8, '#a3e635', 110, -90);
          if (Math.abs(px - trap.x) < 22 && Math.abs(py - trap.y) < 24) {
            this.damagePlayer(15, trap.x, false);
          }
        }
      } else if (trap.kind === 'poison_cloud') {
        if (!inForest) continue;
        trap.timer += dt;
        if (trap.timer >= trap.period) {
          trap.timer = 0;
          trap.activeFlashTimer = 0.4;
          this.spawnWave(trap.x, trap.y - 36, trap.dir * 95, 28, 36, 8, 1.5, '#4ade80', false, 24);
        }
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
    p.grappleCooldownTimer = Math.max(0, p.grappleCooldownTimer - dt);
    p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
    this.wallCoyoteTimer = Math.max(0, this.wallCoyoteTimer - dt);
    p.parryCooldownTimer = Math.max(0, p.parryCooldownTimer - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.comboResetTimer = Math.max(0, p.comboResetTimer - dt);
    if (p.comboResetTimer <= 0) p.comboStep = 0;

    // Active Spirit Grapple zip movement
    if (p.grappleTimer > 0) {
      p.grappleTimer = Math.max(0, p.grappleTimer - dt);
      const progress = 1 - p.grappleTimer / 0.24;
      p.x = p.grappleStartX + (p.grappleTargetX - p.grappleStartX) * progress;
      p.y = p.grappleStartY + (p.grappleTargetY - p.grappleStartY) * progress;
      p.vx = 0;
      p.vy = 0;
      if (Math.random() < 0.7) {
        this.spawnParticle(p.x + p.w * 0.5, p.y + p.h * 0.5, 0, 0, 3.2, 0.22, '#5eead4', 0);
      }
      if (p.grappleTimer <= 0) {
        p.vy = -215;
        p.doubleJumpUsed = false;
        p.grounded = false;
      }
      const tsZip = this.map.tileSize;
      const txZip = Math.floor((p.x + p.w * 0.5) / tsZip);
      const tyZip = Math.floor((p.y + p.h * 0.5) / tsZip);
      const roomZip = getRoomAtTile(txZip, tyZip);
      if (!this.save.discoveredRooms.includes(roomZip.id)) {
        this.save.discoveredRooms.push(roomZip.id);
        this.persistSave();
      }
      if (roomZip.id === 'anchor_grotto' && txZip >= 945 && !this.save.anchorGrottoCleared) {
        this.save.anchorGrottoCleared = true;
        this.save.mainStage = 'complete';
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        soundEngine.playVictory();
        this.showToast('Anchor Grotto Mastered · Canopy Ascent Open East');
      }
      return;
    }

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

    if (this.isActionJustPressed('grapple')) {
      this.useGrapple();
    }

    const isPoisoned = p.statuses.some((s) => s.type === 'poison');
    if (this.isActionJustPressed('antidote')) {
      if ((isPoisoned || p.poisonBuildup > 0) && this.save.antidoteCharges > 0) {
        this.useAntidote();
      } else {
        this.spareNearbyWeakenedEnemy();
      }
    } else if (this.keysJustPressed.has('KeyC') && this.save.settings.keyBindings.antidote !== 'KeyC') {
      this.spareNearbyWeakenedEnemy();
    }

    if (this.keysJustPressed.has('KeyV')) {
      this.useAshTonic();
    }

    // Healing Flask ([R]) — Poison reduces Flask heal by 40%
    if (
      this.isActionJustPressed('heal') &&
      p.flasks > 0 &&
      (p.hp < p.maxHp || this.save.tutorialStep === 'heal_flask')
    ) {
      p.flasks -= 1;
      const healAmt = getEffectiveFlaskHeal(stats.flaskHealAmount, isPoisoned);
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      p.healFlashTimer = 0.35;
      soundEngine.playHeal();
      this.spawnBurst(p.x + p.w * 0.5, p.y + p.h * 0.5, 16, isPoisoned ? '#86efac' : '#34d399', 150, -60);
      this.spawnFloatNumber(
        p.x + p.w * 0.5,
        p.y - 10,
        isPoisoned ? `+${healAmt} (POISONED)` : `+${healAmt}`,
        isPoisoned ? '#86efac' : '#34d399',
        1.05
      );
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
    const prevBottom = p.y + p.h;
    const dropFlag = p.crouching && this.isActionDown('jump');
    const extraOpenCols: number[] = [];
    if (this.save.awakeningGateOpen) extraOpenCols.push(AWAKENING_LEVER_GATE_COL);
    if (this.save.hasCryptKey) extraOpenCols.push(CRYPT_GATE_COL);
    if (this.save.cryptPuzzleSolved) extraOpenCols.push(CRYPT_PUZZLE_GATE_COL);
    if (this.save.sanctumGateOpen) extraOpenCols.push(SANCTUM_GATE_COL);
    if (this.save.defeatedBosses.includes('boss_vaelkor')) extraOpenCols.push(SANCTUM_EAST_GATE_COL);
    if (this.save.secretBarkBroken) extraOpenCols.push(SECRET_BARK_WALL_COL);
    if (this.save.defeatedBosses.includes('boss_root_saint')) extraOpenCols.push(SAINT_ARENA_GATE_COL);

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

    // Crumbling Forest Platforms (one-way landing)
    if (!dropFlag && col.vy >= 0) {
      for (const cp of this.crumblePlatforms) {
        if (cp.state === 'fallen') continue;
        if (
          p.x + p.w - 3 > cp.x &&
          p.x + 3 < cp.x + cp.w &&
          prevBottom <= cp.y + 8 &&
          p.y + p.h >= cp.y
        ) {
          p.y = cp.y - p.h;
          p.vy = 0;
          p.grounded = true;
          if (cp.state === 'intact') {
            cp.state = 'shaking';
            cp.timer = 0.65;
            soundEngine.playTelegraph();
          }
          break;
        }
      }
    }

    const ts = this.map.tileSize;
    // Underground tunnel secret wall bypass if broken
    if (this.save.tunnelWallBroken && p.y >= 26 * ts && col.onWallLeft && p.x <= (TUNNEL_SECRET_WALL_COL + 1) * ts) {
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
        const dashKey = formatKeyLabel(this.save.settings.keyBindings.dash);
        this.spawnFloatNumber(gx, p.y - 8, `DASH [${dashKey}]`, '#fbbf24', 0.9);
      }
    }

    // Captain, Vaelkor & Rootbound Saint Arena locks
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
    if (this.saintArenaActive && p.x < 879 * ts) {
      p.x = 879 * ts;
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

    // Shallow moonpool water footsteps
    if (col.inWater && p.grounded && Math.abs(p.vx) > 25 && Math.random() < 0.32) {
      this.spawnParticle(p.x + p.w * 0.5, p.y + p.h - 2, (Math.random() - 0.5) * 40, -35, 2.2, 0.35, '#7dd3fc', 180);
    }

    // Poison status & Blighted Mire buildup
    if (p.statuses.length > 0) {
      const pTick = tickStatusEffects(p.statuses, dt);
      p.statuses = pTick.nextEffects;
      if (pTick.damageDealt > 0 && !this.debugInvincible && this.pendingDeathTimer <= 0) {
        p.hp = Math.max(0, p.hp - pTick.damageDealt);
        this.damageTaken += pTick.damageDealt;
        this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 8, `-${pTick.damageDealt}`, '#4ade80', 0.85);
        if (p.hp <= 0) {
          this.pendingDeathTimer = 0.55;
          soundEngine.playDefeat();
        }
      }
    }

    if (col.touchedPoison) {
      const hasPoison = p.statuses.some((s) => s.type === 'poison');
      const exp = applyPoisonExposure(p.poisonBuildup, hasPoison, 44 * dt, stats.poisonResist);
      p.poisonBuildup = exp.buildup;
      if (exp.justTriggered) {
        p.statuses.push({ type: 'poison', remaining: 8.5, tickTimer: 0, potency: 4 });
        soundEngine.playPlayerHurt();
        this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, 'POISONED!', '#4ade80', 1.1);
        if (!this.save.poisonHintSeen) {
          this.save.poisonHintSeen = true;
          this.persistSave();
          this.callbacks.onSaveChanged({ ...this.save });
          const aKey = formatKeyLabel(this.save.settings.keyBindings.antidote);
          this.showToast(`Poisoned! Press [${aKey}] for Antidote or cleanse at a Save Shrine`, true);
        }
      }
    } else if (!p.statuses.some((s) => s.type === 'poison') && p.poisonBuildup > 0) {
      p.poisonBuildup = Math.max(0, p.poisonBuildup - 12 * dt);
    }

    const tx = Math.floor((p.x + p.w * 0.5) / ts);
    const ty = Math.floor((p.y + p.h * 0.5) / ts);
    const room = getRoomAtTile(tx, ty);
    if (!this.save.discoveredRooms.includes(room.id)) {
      this.save.discoveredRooms.push(room.id);
      this.persistSave();
      const isMajorRegion =
        room.id === 'courtyard' ||
        room.id === 'crypt_entry' ||
        room.id === 'sanctum' ||
        room.id === 'forest_trail' ||
        room.id === 'anchor_grotto';
      if (isMajorRegion && !this.bossBanner) {
        this.bossBanner = {
          name: room.name,
          subtitle: isForestRoom(room.id) ? 'Whispering Forest' : 'Ashen Realm',
          kind: 'zone',
        };
        this.bossBannerTimer = getBannerDuration('milestone');
      } else {
        this.showToast(`Discovered: ${room.name}`);
      }
    }

    if (
      room.id === 'forest_trail' &&
      (this.save.mainStage === 'return_village_forest' || this.save.mainStage === 'enter_forest')
    ) {
      this.save.mainStage = 'confront_saint';
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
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
        kind: 'boss',
      };
      this.bossBannerTimer = getBannerDuration('boss');
      soundEngine.playTelegraph();
    }

    // Ashen Sanctum: Spirit Echo Prelude once BEFORE Vaelkor engages (before Phase 1)
    if (
      room.id === 'sanctum' &&
      tx >= 577 &&
      !this.save.defeatedBosses.includes('boss_vaelkor')
    ) {
      if (!this.save.sanctumPreludeSeen) {
        this.save.sanctumPreludeSeen = true;
        this.save.heartRootDrillSeen = true;
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.startSpiritRealm(
          'sanctum_prelude',
          'Spirit Echo Prelude',
          6.5,
          'Vaelkor: "Even ash remembers the shape of soul. Endure the echo."'
        );
      } else if (!this.bossArenaActive && !this.spiritRealm?.active) {
        this.bossArenaActive = true;
        this.bossBanner = {
          name: 'Vaelkor, Herald of Ash',
          subtitle: 'Keeper of the Shattered Ember',
          kind: 'boss',
        };
        this.bossBannerTimer = getBannerDuration('boss');
        soundEngine.playTelegraph();
      }
    }

    // Heart-Root Arena: Legacy Drill once if needed, then Rootbound Saint Boss Banner
    if (
      room.id === 'heart_root_arena' &&
      tx >= 880 &&
      !this.save.defeatedBosses.includes('boss_root_saint')
    ) {
      if (this.save.sanctumPreludeSeen && !this.save.heartRootDrillSeen) {
        this.save.heartRootDrillSeen = true;
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.startSpiritRealm(
          'heart_root_drill',
          'Heart-Root Echo',
          6.5,
          'A gentle pulse of sap tests your Soul Integrity before the Saint stirs.'
        );
      } else if (!this.saintArenaActive && !this.spiritRealm?.active) {
        this.saintArenaActive = true;
        this.bossBanner = {
          name: 'The Rootbound Saint',
          subtitle: 'Shepherd of the Whispering Heart-Root',
          kind: 'boss',
        };
        this.bossBannerTimer = getBannerDuration('boss');
        soundEngine.playTelegraph();
      }
    }

    // Anchor Grotto exit mastery
    if (
      room.id === 'anchor_grotto' &&
      tx >= 945 &&
      this.save.hasSpiritGrapple &&
      !this.save.anchorGrottoCleared
    ) {
      this.save.anchorGrottoCleared = true;
      this.save.mainStage = 'complete';
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      soundEngine.playVictory();
      this.showToast('Anchor Grotto Mastered · Canopy Ascent Open East');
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
      attackMultiplier: COMBAT.rangedDamageMult * this.stats.rangedBonusMult,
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

    // Sunless Thicket Secret Bark Wall
    if (!this.save.secretBarkBroken && isHeavy && !p.attackHitIds.has('secret_bark_wall')) {
      const wallX = SECRET_BARK_WALL_COL * ts;
      const wallY = 16 * ts;
      if (wallX < hitX + reach && wallX + ts > hitX && wallY < hitY + hitH && wallY + 6 * ts > hitY) {
        p.attackHitIds.add('secret_bark_wall');
        this.save.secretBarkBroken = true;
        for (let ty = 16; ty <= 21; ty++) {
          this.map.tiles[ty * this.map.width + SECRET_BARK_WALL_COL] = 0;
        }
        soundEngine.playHit(true);
        this.trauma = 0.42;
        this.spawnBurst(wallX + 16, 19 * ts, 22, '#65a30d', 210, -70);
        this.spawnFloatNumber(wallX + 16, 17 * ts, 'BARK SHATTERED!', '#84cc16', 1.15);
        this.showToast('Secret Thicket Alcove Revealed!');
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

        const weakMult = enemy.weakPointExposedTimer > 0 ? 1.35 : 1;
        const riposteMult = enemy.aiState === 'stunned' ? this.stats.riposteBonus : 1;
        const mult = (isHeavy ? COMBAT.heavyDamageMult : COMBAT.lightDamageMult[p.comboStep]) * weakMult * riposteMult;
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
      : knockDir *
        (enemy.type === 'boss' ||
        enemy.type === 'warden' ||
        enemy.type === 'captain' ||
        enemy.type === 'root_saint' ||
        enemy.type === 'root_horror'
          ? knockForce * 0.32
          : knockForce);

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

    if (guardBreak && enemy.shieldedFront) {
      const impact = applyShieldImpact(enemy.shieldCracks, enemy.poiseHits, true, this.save.guardBreakHintSeen);
      enemy.shieldCracks = impact.shieldCracks;
      enemy.poiseHits = impact.poiseHits;
      if (impact.justCracked) soundEngine.playShieldCrack();
      if (impact.showFirstCrackHint) {
        this.save.guardBreakHintSeen = true;
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Guard broken — strike now.', true);
      }
      if (enemy.aiState !== 'stunned') {
        enemy.aiState = 'stunned';
        enemy.stateTimer = impact.triggeredStagger ? 1.8 : 1.4;
        this.spawnFloatNumber(enemy.x + enemy.w * 0.5, enemy.y - 22, 'GUARD BREAK', '#fbbf24', 0.95);
      }
    }

    // Mercy Practice Dummy in Village Training Yard
    if (enemy.id === 'village_mercy_dummy' && enemy.hp <= enemy.maxHp * 0.25 && enemy.aiState !== 'kneeling') {
      this.openBossMercyChoice(enemy, 'practice');
      return;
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
      const label = enemy.weakPointExposedTimer > 0 ? `${damage} WEAK PT!` : isCrit ? `${damage}!` : `${damage}`;
      this.spawnFloatNumber(
        enemy.x + enemy.w * 0.5,
        enemy.y - 4,
        label,
        enemy.weakPointExposedTimer > 0 ? '#5eead4' : isCrit ? '#fbbf24' : '#f8fafc',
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

    // Ashbound Captain Spare/Defeat/Absorb prompt below 15% HP
    if (enemy.type === 'captain' && isLowHpMercyThreshold(enemy.hp, enemy.maxHp) && enemy.aiState !== 'kneeling') {
      this.openBossMercyChoice(enemy, 'captain');
      return;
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

    // Rootbound Saint Summon + Phase 2 Root Snare QTE
    if (enemy.type === 'root_saint' && !this.saintSummonedWraith && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.75) {
      this.saintSummonedWraith = true;
      const sx = clamp(enemy.x - 110, 882 * this.map.tileSize, 912 * this.map.tileSize);
      this.enemies.push(
        this.makeEnemy('saint_wraith_summon', 'vine_wraith', sx, 19 * this.map.tileSize, 882 * this.map.tileSize, 914 * this.map.tileSize, 62, 'Heart-Root Wraith')
      );
      this.showToast('The Rootbound Saint Summons a Vine Wraith!');
    }
    if (enemy.type === 'root_saint' && !enemy.triggeredPhase2 && enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.55) {
      enemy.triggeredPhase2 = true;
      enemy.phase = 2;
      enemy.aiState = 'stunned';
      enemy.stateTimer = 1.0;
      this.timeScale = 0.16;
      const lKey = formatKeyLabel(this.save.settings.keyBindings.lightAttack);
      const iKey = formatKeyLabel(this.save.settings.keyBindings.interact);
      this.activeQte = {
        id: 'saint_root_qte',
        kind: 'mash',
        title: 'Heart-Root Snare!',
        prompt: `Tap [${lKey}] or [${iKey}] rapidly to sever the binding roots!`,
        duration: 2.5,
        elapsed: 0,
        progress: 0.12,
        sweetSpotStart: 0.95,
        sweetSpotEnd: 1.0,
        onResolve: (mashed) => {
          if (mashed) {
            soundEngine.playParryClang();
            enemy.aiState = 'stunned';
            enemy.stateTimer = 1.6;
            enemy.weakPointExposedTimer = 2.0;
            this.showToast('Heart-Root Snare Severed · Strike His Exposed Core!');
          } else {
            this.player.hp = Math.max(10, this.player.hp - 18);
            soundEngine.playPlayerHurt();
            this.showToast('Bruised by Thorns (-18 HP) · Saint Enters Phase II!');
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

    if (enemy.type === 'root_saint' && enemy.hp <= enemy.maxHp * 0.12 && enemy.aiState !== 'kneeling') {
      this.openBossMercyChoice(enemy, 'saint');
      return;
    }

    if (enemy.hp <= 0 && enemy.aiState !== 'dead' && enemy.aiState !== 'kneeling') {
      if (enemy.type === 'captain') {
        this.openBossMercyChoice(enemy, 'captain');
      } else if (enemy.type === 'warden') {
        this.openBossMercyChoice(enemy, 'warden');
      } else if (enemy.type === 'boss') {
        this.openBossMercyChoice(enemy, 'vaelkor');
      } else if (enemy.type === 'root_saint') {
        this.openBossMercyChoice(enemy, 'saint');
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

    if (recordBestiaryResolution(this.save, enemy.type)) {
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
    }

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
        if (e.aiState !== 'dead' && e.aiState !== 'spared' && e.aiState !== 'kneeling' && Math.abs(e.x - p.x) < 115) {
          e.aiState = 'stunned';
          e.stateTimer = 1.8;
          e.vx = Math.sign(e.x - p.x) * 140;
          if (e.shieldedFront) {
            const impact = applyShieldImpact(e.shieldCracks, e.poiseHits, true, this.save.guardBreakHintSeen);
            e.shieldCracks = impact.shieldCracks;
            e.poiseHits = impact.poiseHits;
            if (impact.justCracked) soundEngine.playShieldCrack();
            if (impact.showFirstCrackHint) {
              this.save.guardBreakHintSeen = true;
              this.persistSave();
              this.callbacks.onSaveChanged({ ...this.save });
              this.showToast('Guard broken — strike now.', true);
            }
          }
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
        e.type !== 'root_saint' &&
        (e.aiState === 'windup' || e.aiState === 'attack')
      ) {
        activeAttackers++;
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.weakPointExposedTimer = Math.max(0, e.weakPointExposedTimer - dt);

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
          if (e.type === 'captain' && isLowHpMercyThreshold(e.hp, e.maxHp)) {
            this.openBossMercyChoice(e, 'captain');
            continue;
          }
          if (e.hp <= 0) {
            if (e.type === 'captain') this.openBossMercyChoice(e, 'captain');
            else if (e.type === 'warden') this.openBossMercyChoice(e, 'warden');
            else if (e.type === 'boss') this.openBossMercyChoice(e, 'vaelkor');
            else if (e.type === 'root_saint') this.openBossMercyChoice(e, 'saint');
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

      if (dist < 440) {
        if (recordBestiarySighting(this.save, e.type)) {
          this.persistSave();
          this.callbacks.onSaveChanged({ ...this.save });
        }
      }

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
        if (e.type === 'archer' || e.type === 'sporecaster' || e.type === 'vine_wraith') {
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
          e.stateTimer = e.type === 'boss' || e.type === 'root_saint' ? (e.phase >= 2 ? 0.38 : 0.58) : e.type === 'root_horror' ? 0.85 : 0.45;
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
      if (e.type === 'vine_wraith') {
        e.vy = Math.sin(this.worldTime * 3.4 + i) * 18;
      } else {
        e.vy = Math.min(PHYSICS.maxFallSpeed, e.vy + PHYSICS.gravity * dt);
      }
      const col = resolveTileCollision(this.map, { x: e.x, y: e.y, w: e.w, h: e.h }, e.vx, e.vy, dt);
      e.x = col.x;
      e.y = col.y;
      e.vx = col.vx;
      e.vy = e.type === 'vine_wraith' ? e.vy : col.vy;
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
        e.x = clamp(e.x, 433 * ts, 461 * ts);
      } else if (e.type === 'warden') {
        e.x = clamp(e.x, 540 * ts, 571 * ts);
      } else if (e.type === 'boss') {
        e.x = clamp(e.x, 576 * ts, 616 * ts);
      } else if (e.type === 'root_saint') {
        e.x = clamp(e.x, 880 * ts, 915 * ts);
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

    if ((e.type === 'ambusher' || e.type === 'forest_stalker') && e.aiState === 'ambush_wait') {
      e.vx = 0;
      if (dist < 230) {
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

    const aggroRange =
      e.type === 'boss' || e.type === 'root_saint'
        ? 920
        : e.type === 'warden' || e.type === 'captain' || e.type === 'root_horror'
        ? 500
        : 390;

    if (blockedTutorialHollow || dist > aggroRange) {
      e.aiState = 'patrol';
      const spd =
        e.type === 'hollow' || e.type === 'ambusher' || e.type === 'forest_stalker' ? 56 : 42;
      e.vx = e.patrolDir * spd;
      e.facing = e.patrolDir;
      if (e.x <= e.patrolMinX) e.patrolDir = 1;
      else if (e.x >= e.patrolMaxX) e.patrolDir = -1;
      return;
    }

    e.facing = dx >= 0 ? 1 : -1;

    if (e.type === 'archer' || e.type === 'sporecaster') {
      if (Math.abs(dx) < 150) {
        e.vx = -e.facing * 105;
      } else if (Math.abs(dx) > 315) {
        e.vx = e.facing * 92;
      } else {
        e.vx = 0;
        if (e.attackCooldown <= 0 && activeAttackers < 2) {
          claimToken();
          e.aiState = 'windup';
          e.attackKind = e.type === 'sporecaster' ? 'spore' : 'shoot';
          e.parryable = false;
          e.stateTimer = 0.64;
          soundEngine.playTelegraph();
        }
      }
    } else if (e.type === 'vine_wraith') {
      if (Math.abs(dx) > 220) {
        e.vx = e.facing * 130;
      } else if (Math.abs(dx) < 90) {
        e.vx = -e.facing * 115;
      } else if (e.attackCooldown <= 0 && activeAttackers < 2) {
        claimToken();
        e.aiState = 'windup';
        e.attackKind = 'phase_dart';
        e.parryable = true;
        e.stateTimer = 0.56;
        soundEngine.playTelegraph();
      } else {
        e.vx = e.facing * 45;
      }
    } else if (e.type === 'hollow' || e.type === 'ambusher' || e.type === 'forest_stalker') {
      if (Math.abs(dx) > 54) {
        e.vx = e.facing * (e.type === 'forest_stalker' ? 180 : e.type === 'ambusher' ? 165 : 145);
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
    } else if (e.type === 'shieldbearer' || e.type === 'elite' || e.type === 'thorn_sentinel') {
      if (Math.abs(dx) > 64) {
        e.vx = e.facing * (e.type === 'elite' ? 92 : 80);
      } else if (e.attackCooldown <= 0 && activeAttackers < 2) {
        claimToken();
        e.aiState = 'windup';
        e.attackKind =
          (e.type === 'elite' || e.type === 'thorn_sentinel') && Math.random() < 0.38
            ? 'slam'
            : 'cleave';
        e.parryable = e.attackKind === 'cleave';
        e.stateTimer = 0.54;
        soundEngine.playTelegraph();
      } else {
        e.vx = 0;
      }
    } else if (e.type === 'root_horror') {
      if (Math.abs(dx) > 105) {
        e.vx = e.facing * 98;
      } else if (e.attackCooldown <= 0) {
        e.aiState = 'windup';
        e.attackKind = Math.random() < 0.5 ? 'slam' : 'root_spear';
        e.parryable = false;
        e.stateTimer = 0.62;
        soundEngine.playTelegraph();
      } else {
        e.vx = e.facing * 42;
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
    } else if (e.type === 'root_saint') {
      if (!this.saintArenaActive) {
        e.vx = 0;
        return;
      }
      const moveSpeed = e.phase >= 2 ? 150 : 115;
      if (Math.abs(dx) > 125 && e.attackCooldown > 0) {
        e.vx = e.facing * moveSpeed;
      } else if (e.attackCooldown <= 0) {
        const roll = Math.random();
        e.aiState = 'windup';
        if (roll < 0.36) {
          e.attackKind = 'vine_sweep';
          e.parryable = true;
          e.stateTimer = 0.54;
        } else if (roll < 0.74) {
          e.attackKind = 'root_spear';
          e.parryable = false;
          e.stateTimer = 0.58;
        } else {
          e.attackKind = 'nova';
          e.parryable = false;
          e.stateTimer = 0.64;
        }
        soundEngine.playTelegraph();
      } else {
        e.vx = e.facing * moveSpeed * 0.55;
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
    } else if (e.attackKind === 'spore') {
      e.stateTimer = 0.26;
      e.attackCooldown = 1.75;
      const ox = e.x + e.w * 0.5;
      const oy = e.y + 16;
      const spd = 340;
      this.spawnProjectile(false, ox, oy, Math.cos(e.aimAngle) * spd, Math.sin(e.aimAngle) * spd, 6, 12, '#4ade80', 0, 28);
      soundEngine.playSlash(1);
    } else if (e.attackKind === 'phase_dart') {
      e.stateTimer = 0.26;
      e.attackCooldown = 1.55;
      const ox = e.x + e.w * 0.5;
      const oy = e.y + 16;
      const spd = 400;
      this.spawnProjectile(false, ox, oy, Math.cos(e.aimAngle) * spd, Math.sin(e.aimAngle) * spd, 6, 15, '#5eead4', 0);
      soundEngine.playSpiritBolt();
    } else if (e.attackKind === 'lunge') {
      e.stateTimer = 0.22;
      e.attackCooldown = 1.15;
      e.vx = e.facing * (e.type === 'forest_stalker' ? 290 : 260);
      soundEngine.playSlash(0);
    } else if (e.attackKind === 'melee' || e.attackKind === 'cleave' || e.attackKind === 'vine_sweep') {
      e.stateTimer = 0.26;
      e.attackCooldown = e.type === 'construct' ? 1.85 : e.type === 'root_saint' ? 1.25 : 1.3;
      e.vx = e.type === 'construct' ? 0 : e.facing * (e.type === 'root_saint' ? 230 : 150);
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
    } else if (e.attackKind === 'root_spear') {
      e.stateTimer = 0.34;
      e.attackCooldown = e.type === 'root_saint' ? 1.35 : 1.75;
      e.weakPointExposedTimer = 1.7;
      this.trauma = Math.min(1, this.trauma + 0.3);
      soundEngine.playHit(true);
      const cx = e.x + e.w * 0.5;
      const gy = e.y + e.h - 34;
      this.spawnWave(cx, gy, e.facing * 240, 22, 34, 20, 1.0, '#65a30d', false, 18);
      if (e.type === 'root_saint') {
        this.spawnWave(cx, gy, -e.facing * 220, 22, 34, 18, 0.95, '#4ade80', false, 18);
      }
      this.spawnBurst(cx, e.y + e.h, 16, '#84cc16', 180, -80);
    } else if (e.attackKind === 'slam') {
      e.stateTimer = 0.3;
      e.attackCooldown = 1.7;
      if (e.type === 'root_horror') e.weakPointExposedTimer = 1.7;
      this.trauma = Math.min(1, this.trauma + 0.35);
      soundEngine.playHit(true);
      const cx = e.x + e.w * 0.5;
      const gy = e.y + e.h - 32;
      const color = e.type === 'thorn_sentinel' || e.type === 'root_horror' ? '#84cc16' : '#ef4444';
      this.spawnWave(cx, gy, e.facing * 260, 22, 32, 22, 0.9, color, false);
      if (e.phase >= 2) {
        this.spawnWave(cx, gy, -e.facing * 220, 22, 32, 18, 0.8, '#fb923c', false);
      }
      this.spawnBurst(cx, e.y + e.h, 16, color, 180, -80);
    } else if (e.attackKind === 'nova') {
      e.stateTimer = 0.32;
      e.attackCooldown = e.phase >= 2 ? 1.05 : 1.45;
      if (e.type === 'root_saint') e.weakPointExposedTimer = 1.9;
      this.trauma = Math.min(1, this.trauma + 0.4);
      soundEngine.playUltimate();
      const cx = e.x + e.w * 0.5;
      const gy = e.y + e.h - 36;
      const isSaint = e.type === 'root_saint';
      const waveCol = isSaint ? '#4ade80' : '#ef4444';
      this.spawnWave(cx, gy, -290, 24, 36, isSaint ? 22 : 26, 1.1, waveCol, false, isSaint ? 22 : 0);
      this.spawnWave(cx, gy, 290, 24, 36, isSaint ? 22 : 26, 1.1, waveCol, false, isSaint ? 22 : 0);
      this.spawnBurst(cx, e.y + e.h * 0.5, 22, isSaint ? '#5eead4' : '#f97316', 250, -70);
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
    if (
      e.hasHitPlayerThisSwing ||
      e.attackKind === 'shoot' ||
      e.attackKind === 'spore' ||
      e.attackKind === 'phase_dart'
    ) {
      return;
    }
    const p = this.player;
    const reach =
      e.type === 'boss' || e.type === 'root_saint'
        ? 36
        : e.type === 'construct'
        ? 68
        : e.type === 'warden' || e.type === 'captain' || e.type === 'root_horror'
        ? 30
        : 18;
    const ex1 = e.x - (e.facing < 0 ? reach : 0);
    const ex2 = e.x + e.w + (e.facing > 0 ? reach : 0);
    if (p.x < ex2 && p.x + p.w > ex1 && p.y < e.y + e.h && p.y + p.h > e.y) {
      e.hasHitPlayerThisSwing = true;
      const isGrab = e.attackKind === 'grab';
      const dmg = isGrab
        ? 28
        : e.type === 'boss' || e.type === 'root_saint'
        ? 26
        : e.type === 'warden' || e.type === 'root_horror'
        ? 24
        : e.type === 'captain' || e.type === 'elite'
        ? 21
        : e.type === 'shieldbearer' || e.type === 'thorn_sentinel'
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
      if (tile === 1 || tile === 3 || tile === 5) {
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
          if (pr.poisonAmount && pr.poisonAmount > 0 && p.iframeTimer > 0) {
            const hasPoison = p.statuses.some((s) => s.type === 'poison');
            const exp = applyPoisonExposure(p.poisonBuildup, hasPoison, pr.poisonAmount, this.stats.poisonResist);
            p.poisonBuildup = exp.buildup;
            if (exp.justTriggered) {
              p.statuses.push({ type: 'poison', remaining: 8.5, tickTimer: 0, potency: 4 });
              this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, 'POISONED!', '#4ade80', 1.1);
            }
          }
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
            if (w.poisonAmount && w.poisonAmount > 0) {
              const hasPoison = p.statuses.some((s) => s.type === 'poison');
              const exp = applyPoisonExposure(p.poisonBuildup, hasPoison, w.poisonAmount, this.stats.poisonResist);
              p.poisonBuildup = exp.buildup;
              if (exp.justTriggered) {
                p.statuses.push({ type: 'poison', remaining: 8.5, tickTimer: 0, potency: 4 });
                this.spawnFloatNumber(p.x + p.w * 0.5, p.y - 16, 'POISONED!', '#4ade80', 1.1);
              }
            }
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
    burnDuration: number,
    poisonAmount = 0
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
    slot.poisonAmount = poisonAmount;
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
    fromPlayer: boolean,
    poisonAmount = 0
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
    slot.poisonAmount = poisonAmount;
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
      if (
        prop.kind === 'torch' ||
        prop.kind === 'arrow' ||
        prop.kind === 'cracked_stone' ||
        prop.kind === 'celestial_well' ||
        prop.kind === 'spirit_anchor' ||
        prop.kind === 'bark_wall'
      ) {
        continue;
      }
      if ((prop.kind === 'lore' || prop.kind === 'chest') && prop.itemId && this.save.unlockedItemIds.includes(prop.itemId)) {
        continue;
      }
      if (prop.id === 'shortcut_lever' && this.save.shortcutOpen) continue;
      if (prop.id === 'awakening_lever' && this.save.awakeningGateOpen) continue;
      if (prop.id === 'forest_shortcut_lever' && this.save.forestShortcutOpen) continue;
      if (prop.id === 'village_north_gate_portal' && !this.save.villageNorthGateOpen) continue;
      if (prop.id === 'forest_shortcut_portal' && !this.save.forestShortcutOpen) continue;
      if (prop.kind === 'brazier' && this.save.litBraziers.includes(prop.id)) continue;
      if (prop.kind === 'rune_pedestal' && this.save.cryptRunesLit.includes(prop.id)) continue;
      if (prop.kind === 'antidote_cache' && this.usedAntidoteCaches.has(prop.id)) continue;
      if (prop.kind === 'glowcap' && this.save.collectedGlowcaps.includes(prop.id)) continue;
      if (prop.kind === 'totem' && this.save.cleansedTotems.includes(prop.id)) continue;
      if (prop.id === 'npc_villager_bran' && this.save.rescuedVillagers.includes('bran')) continue;
      if (prop.id === 'npc_villager_lyra' && this.save.rescuedVillagers.includes('lyra')) continue;

      if (Math.abs(prop.x - pcx) < 52 && Math.abs(prop.y - pby) < 62) {
        const keyLabel = formatKeyLabel(this.save.settings.keyBindings.interact);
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
        if (prop.kind === 'portal') return { prop, prompt: `[${keyLabel}] ${prop.portalHint ?? prop.label ?? 'Cross Archway'}` };
        if (prop.kind === 'antidote_cache') return { prop, prompt: `[${keyLabel}] Gather ${prop.label ?? 'Antidote Herbs'}` };
        if (prop.kind === 'glowcap') return { prop, prompt: `[${keyLabel}] Harvest Blighted Glowcap` };
        if (prop.kind === 'totem') return { prop, prompt: `[${keyLabel}] Cleanse ${prop.label ?? 'Silent Forest Totem'}` };
        if (prop.kind === 'sealed_arch') return { prop, prompt: `[${keyLabel}] Inspect Sealed Sky-Archway` };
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
    const key = (code: string) => formatKeyLabel(code);

    if (this.save.tutorialCompleted) {
      if (roomId === 'anchor_grotto' && this.save.hasSpiritGrapple && !this.save.anchorGrottoCleared) {
        return `Anchor Grotto · Jump toward a glowing teal Spirit Anchor and press [${key(kb.grapple)}] to Grapple across`;
      }
      if (roomId === 'training_grounds') {
        return `Training Grounds · Light [${key(kb.lightAttack)}] · Heavy [${key(kb.heavyAttack)}] · Dash/Sprint [${key(kb.dash)}] · Parry/Guard [${key(kb.parry)}] · Bolt [${key(kb.ranged)}] · Wrath [${key(kb.ultimate)}]`;
      }
      if (roomId === 'village_square') {
        return `Village Square · Drop down the Well [S+${key(kb.jump)}] for Hidden Tunnel · Guard [${key(kb.parry)}] · Mercy Practice Dummy east at Training Yard`;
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
    } else if (prop.kind === 'portal' && prop.portalTargetX !== undefined && prop.portalTargetY !== undefined) {
      this.player.x = prop.portalTargetX;
      this.player.y = prop.portalTargetY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.bossArenaActive = false;
      this.captainArenaActive = false;
      this.saintArenaActive = false;
      this.snapCameraToPlayer();
      soundEngine.playDash();
      this.showToast(prop.portalHint ?? 'Crossed Threshold');
      if (prop.id === 'threshold_return_portal' && !this.save.elderOrenForestSceneSeen) {
        this.save.villageNorthGateOpen = true;
        this.save.miraAntidoteUnlocked = true;
        if (this.save.mainStage === 'return_village_forest') {
          this.save.mainStage = 'enter_forest';
        }
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.openOrenForestWarningDialogue();
      }
      this.pushHud(true);
    } else if (prop.kind === 'antidote_cache') {
      this.usedAntidoteCaches.add(prop.id);
      this.save.antidoteCharges = Math.min(4, this.save.antidoteCharges + 2);
      this.player.statuses = this.player.statuses.filter((s) => s.type !== 'poison');
      this.player.poisonBuildup = 0;
      soundEngine.playAntidote();
      this.spawnBurst(prop.x, prop.y - 14, 14, '#4ade80', 140, -50);
      this.persistSave();
      this.callbacks.onSaveChanged({ ...this.save });
      const aKey = formatKeyLabel(this.save.settings.keyBindings.antidote);
      this.showToast(`Gathered +2 Antidote Draughts (Press [${aKey}] to purge Poison)`);
      this.pushHud(true);
    } else if (prop.kind === 'glowcap') {
      if (!this.save.collectedGlowcaps.includes(prop.id)) {
        this.save.collectedGlowcaps.push(prop.id);
        this.save.ashShards += 35;
        if (this.save.wrenQuestStage === 'none') {
          this.save.wrenQuestStage = 'active';
        }
        soundEngine.playHeal();
        this.spawnBurst(prop.x, prop.y - 14, 14, '#38bdf8', 150, -60);
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast(`Harvested Blighted Glowcap (${this.save.collectedGlowcaps.length}/3)`);
      }
    } else if (prop.kind === 'totem') {
      if (!this.save.cleansedTotems.includes(prop.id)) {
        this.save.cleansedTotems.push(prop.id);
        this.adjustResolve(3);
        this.save.ashShards += 45;
        if (this.save.veyraQuestStage === 'none') {
          this.save.veyraQuestStage = 'active';
        }
        soundEngine.playShrineRest();
        this.spawnBurst(prop.x, prop.y - 20, 18, '#5eead4', 170, -70);
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast(`Forest Totem Cleansed (${this.save.cleansedTotems.length}/3) · +3 Resolve`);
      }
    } else if (prop.kind === 'sealed_arch') {
      this.setScreen('dialogue');
      this.callbacks.onDialogue({
        speaker: 'Sealed Sky-Archway',
        title: 'Ancient Ascent Seal',
        lines: [
          'Luminous runes trace an upper canopy path leading far above the Whispering Forest toward spires untouched by ash.',
          'Its seal refuses to stir during this chapter—only the Rootbound Saint below holds the key to the forest’s heart.',
        ],
        choices: [{ label: 'Step Back', actionId: 'close' }],
      });
    } else if (prop.kind === 'sparring_bell') {
      this.player.hp = this.player.maxHp;
      this.player.stamina = this.player.maxStamina;
      this.player.flasks = this.player.maxFlasks;
      this.player.ultimate = 100;
      const built = buildAshenVillageMap();
      for (const spawn of built.enemySpawns) {
        if (!spawn.id.startsWith('tg_') && spawn.id !== 'village_dummy' && spawn.id !== 'village_mercy_dummy') continue;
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
      } else if (prop.id === 'forest_shortcut_lever') {
        this.save.forestShortcutOpen = true;
        this.save.mainStage = 'complete';
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        soundEngine.playVictory();
        this.trauma = 0.25;
        this.showToast('Canopy Shortcut Unlocked · Direct Path to Ashen Village!');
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
        this.adjustResolve(3);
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

  private openOrenForestWarningDialogue(): void {
    this.setScreen('dialogue');
    this.callbacks.onDialogue({
      speaker: 'Elder Oren',
      title: 'The Whispering Forest Awakens',
      lines: [
        'With Vaelkor’s vigil ended, the mist beyond our Northern Gate has parted—revealing the Whispering Forest.',
        'Beware its blighted mires and thorn-clad sentinels. Herbalist Mira has prepared Antidote Draughts beside the North Gate before you step beneath the canopy.',
      ],
      choices: [{ label: 'Prepare with Mira & Enter the Forest', actionId: 'oren_forest_warned' }],
    });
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
      if (this.save.miraAntidoteUnlocked && !this.save.miraForestWarned) {
        this.save.miraForestWarned = true;
        this.persistSave();
        this.callbacks.onSaveChanged({ ...this.save });
        this.showToast('Mira: "Carry Antidote Draughts — Poison saps your Crimson Flasks by 40%!"');
      }
      this.setScreen('vendor');
      this.callbacks.onOpenVendor?.('herbalist');
    } else if (npcId === 'npc_wren') {
      this.setScreen('dialogue');
      if (this.save.wrenQuestStage === 'complete') {
        this.callbacks.onDialogue({
          speaker: 'Wanderer Wren',
          title: 'Moonpool Hollow',
          lines: [
            'The Glowcap spores are steadying at last. Watch your footing in the Blighted Mire east of here, sentinel.',
          ],
          choices: [{ label: 'Continue', actionId: 'close' }],
        });
      } else if (this.save.collectedGlowcaps.length >= 3) {
        this.callbacks.onDialogue({
          speaker: 'Wanderer Wren',
          title: 'Blighted Glowcaps (3/3)',
          lines: [
            'You gathered all three luminous Glowcaps! These spores will purge the miasma clinging to our camp.',
          ],
          choices: [{ label: 'Deliver 3 Glowcaps (+220 Shards, +2 Antidotes, +6 Resolve)', actionId: 'wren_turnin' }],
        });
      } else if (this.save.wrenQuestStage === 'active') {
        this.callbacks.onDialogue({
          speaker: 'Wanderer Wren',
          title: `Blighted Glowcaps (${this.save.collectedGlowcaps.length}/3)`,
          lines: [
            'Three Blighted Glowcaps still grow across Moonpool Hollow, the Blighted Mire ledges, and Elder Grove Lookout.',
          ],
          choices: [{ label: 'Still Searching', actionId: 'close' }],
        });
      } else {
        this.callbacks.onDialogue({
          speaker: 'Wanderer Wren',
          title: 'Moonpool Hollow Explorer',
          lines: [
            'Even the shallow water here hums with blight. If you can gather 3 Blighted Glowcaps from the high forest boughs, I can distill fresh Antidotes.',
          ],
          choices: [
            { label: 'Accept Quest: Blighted Glowcaps', actionId: 'wren_accept' },
            { label: 'Later', actionId: 'close' },
          ],
        });
      }
    } else if (npcId === 'npc_veyra') {
      this.setScreen('dialogue');
      if (this.save.veyraQuestStage === 'complete') {
        this.callbacks.onDialogue({
          speaker: 'Ranger Veyra',
          title: 'Elder Grove Lookout',
          lines: [
            this.save.heartRootChoice === 'purified'
              ? 'With every totem cleansed and the Heart-Root purified, silver light returns to these woods.'
              : 'The forest totems stand silent and clear. Tread carefully near the Heart-Root Arena east.',
          ],
          choices: [{ label: 'Continue', actionId: 'close' }],
        });
      } else if (this.save.cleansedTotems.length >= 3) {
        this.callbacks.onDialogue({
          speaker: 'Ranger Veyra',
          title: 'Silent Forest Totems (3/3)',
          lines: [
            'Every Silent Totem across Sunless Thicket, Elder Grove, and the Canopy is cleansed. Accept my thanks and our rangers’ hoard.',
          ],
          choices: [{ label: 'Complete Trial (+260 Shards, +8 Resolve)', actionId: 'veyra_turnin' }],
        });
      } else if (this.save.veyraQuestStage === 'active') {
        this.callbacks.onDialogue({
          speaker: 'Ranger Veyra',
          title: `Silent Forest Totems (${this.save.cleansedTotems.length}/3)`,
          lines: [
            'Find and cleanse the 3 moss-choked totems hidden inside Sunless Thicket, Elder Grove, and beneath the Canopy.',
          ],
          choices: [{ label: 'Keep Hunting', actionId: 'close' }],
        });
      } else {
        this.callbacks.onDialogue({
          speaker: 'Ranger Veyra',
          title: 'Keeper of Elder Grove',
          lines: [
            'Beyond this overlook waits the Rootbound Saint. Before facing him, cleanse the 3 Silent Forest Totems drawing blight through the roots.',
          ],
          choices: [
            { label: 'Accept Quest: Silent Forest Totems', actionId: 'veyra_accept' },
            { label: 'Not Now', actionId: 'close' },
          ],
        });
      }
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
      if (this.save.defeatedBosses.includes('boss_root_saint')) {
        const saintLine =
          this.save.heartRootChoice === 'purified'
            ? 'Gold and silver mist drifts over our Northern Gate—you purified the Heart-Root, and the village breathes easier.'
            : this.save.heartRootChoice === 'claimed'
            ? 'A cold emerald pulse lingers on your blade from the Heart-Root. Guard your Resolve lest the forest’s hunger consume you.'
            : 'The Heart-Root lies severed and quiet. Our scouts may finally chart the Canopy paths in safety.';
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Elder's Hall · Whispering Forest",
          lines: [saintLine],
          choices: [{ label: 'Rest Well, Elder', actionId: 'close' }],
        });
      } else if (this.save.defeatedBosses.includes('boss_vaelkor') && !this.save.elderOrenForestSceneSeen) {
        this.openOrenForestWarningDialogue();
      } else if (this.save.defeatedBosses.includes('boss_vaelkor')) {
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Elder's Hall",
          lines: [
            'The Northern Gate beside Mira’s stall leads straight into the Whispering Forest.',
            'Seek out the Rootbound Saint at Heart-Root Arena—and stock Antidote Draughts from Mira before braving the Blighted Mire.',
          ],
          choices: [{ label: 'To Whispering Forest', actionId: 'close' }],
        });
      } else if (this.save.hasVillageSeal && !this.save.sanctumGateOpen) {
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
        const capOutcome = this.save.bossOutcomes.captain;
        const capLine =
          capOutcome === 'spared'
            ? 'Word reached me you spared Captain Serik. Mercy weakens the Decay’s hold on our minds.'
            : capOutcome === 'absorbed'
            ? 'You drew the Captain’s ember into your own blade. Beware what that power asks of your Resolve.'
            : capOutcome === 'defeated'
            ? 'You gave the Ashbound Captain a warrior’s end at the Graveyard gate.'
            : '';
        if (capOutcome && !this.save.elderOrenCaptainReactionSeen) {
          this.save.elderOrenCaptainReactionSeen = true;
          this.persistSave();
          this.callbacks.onSaveChanged({ ...this.save });
        }
        this.callbacks.onDialogue({
          speaker: 'Elder Oren',
          title: "Keeper of Elder's Hall",
          lines: [
            this.save.hasCryptKey
              ? 'You hold the Crypt Key! Unlock the Warden’s Crypt east of the Ashen Graveyard and bring back the Village Seal.'
              : 'Follow the Burning Homes east into Ashen Graveyard. The Ashbound Captain guards the Crypt Key.',
            capLine,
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
    if (this.saintArenaActive) {
      soundEngine.setMusicIntensity('saint_boss');
      return;
    }
    if (this.bossArenaActive || this.captainArenaActive) {
      soundEngine.setMusicIntensity('boss');
      return;
    }
    const p = this.player;
    const tx = Math.floor((p.x + p.w * 0.5) / this.map.tileSize);
    const ty = Math.floor((p.y + p.h * 0.5) / this.map.tileSize);
    const room = getRoomAtTile(tx, ty);
    const nearEnemy = this.enemies.some((e) => e.aiState !== 'dead' && e.aiState !== 'spared' && Math.abs(e.x - p.x) < 360);
    if (isForestRoom(room.id)) {
      soundEngine.setMusicIntensity(nearEnemy ? 'forest_combat' : 'forest_ambient');
      return;
    }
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

  private getActiveBoss(): EnemySim | undefined {
    const p = this.player;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.aiState === 'dead' || e.aiState === 'spared') continue;
      if (
        (e.type === 'boss' && this.bossArenaActive) ||
        (e.type === 'captain' && this.captainArenaActive) ||
        (e.type === 'root_saint' && this.saintArenaActive) ||
        (e.type === 'warden' && Math.abs(e.x - p.x) < 420)
      ) {
        return e;
      }
    }
    return undefined;
  }

  private pushMeters(): void {
    if (!this.callbacks.onMeterTick) return;
    const p = this.player;
    const isPoisoned = p.statuses.some((s) => s.type === 'poison');
    const activeBoss = this.getActiveBoss();
    const sr = this.spiritRealm;
    const qte = this.activeQte;
    this.callbacks.onMeterTick({
      hp: Math.round(p.hp),
      maxHp: Math.round(p.maxHp),
      ghostHp: Math.round(p.ghostHp),
      stamina: Math.round(p.stamina),
      maxStamina: Math.round(p.maxStamina),
      ultimate: Math.round(p.ultimate),
      poisonBuildup: Math.round(p.poisonBuildup),
      isPoisoned,
      bossHp: activeBoss ? Math.round(activeBoss.hp) : null,
      bossMaxHp: activeBoss ? Math.round(activeBoss.maxHp) : null,
      spiritSoulHp: sr ? sr.soulHp : null,
      spiritSoulMaxHp: sr ? sr.soulMaxHp : null,
      spiritTimeRemaining: sr ? Math.max(0, sr.duration - sr.elapsed) : null,
      qteProgress: qte ? qte.progress : null,
      qteTimeLeftRatio: qte ? clamp(1 - qte.elapsed / qte.duration, 0, 1) : null,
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
    const spareKey = formatKeyLabel(this.save.settings.keyBindings.antidote);
    const sparableEnemy = this.findNearbySparableEnemy();
    const sparePrompt = sparableEnemy ? `[${spareKey}] Spare ${sparableEnemy.name} (+Resolve)` : null;
    const tutorialHint = this.getTutorialHintText(room.id);
    const cinematicCaption =
      this.save.tutorialStep === 'intro'
        ? 'The Ashen Decay spreads across the ruined shrine. Awaken, fallen guardian.'
        : null;

    const activeBoss = this.getActiveBoss();

    const menusKey = Object.values(this.save.tutorialMenusVisited)
      .map((v) => (v ? '1' : '0'))
      .join('');

    const isPoisoned = p.statuses.some((s) => s.type === 'poison');
    const mainObjective = getMainObjective(this.save);
    if (room.id !== this.lastRoomId || mainObjective !== this.lastObjectiveStr) {
      this.lastRoomId = room.id;
      this.lastObjectiveStr = mainObjective;
      this.objectiveHighlightTimer = BANNER_DURATIONS.objectiveZoneHighlight;
    }
    const qteKey = this.activeQte
      ? `${this.activeQte.id}:${this.activeQte.kind}:${this.activeQte.choices?.length ?? 0}`
      : '';
    const srKey = this.spiritRealm
      ? `${this.spiritRealm.context}:${this.spiritRealm.active ? '1' : '0'}:${this.spiritRealm.soulHp}`
      : '';

    const hash = [
      p.hp <= 0 ? '0' : p.hp >= p.maxHp ? 'full' : 'part',
      Math.round(p.maxHp),
      Math.round(p.maxStamina),
      p.ultimate >= 100 ? '1' : '0',
      p.flasks,
      this.save.tonicCharges,
      this.save.antidoteCharges,
      p.poisonBuildup > 0 ? '1' : '0',
      isPoisoned ? '1' : '0',
      this.save.ashShards,
      this.save.droppedShards?.amount ?? 0,
      this.save.level,
      this.save.resolve,
      this.resolveExpandedTimer > 0 ? '1' : '0',
      this.save.hasSpiritGrapple ? '1' : '0',
      Math.round(p.grappleCooldownTimer * 10),
      this.activeGrappleTarget?.id ?? '',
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
      this.outcomeScene?.title ?? '',
      activeBoss ? `${activeBoss.id}:${activeBoss.phase}:${activeBoss.aiState}` : '',
      this.bossBanner ? `${this.bossBanner.name}:${this.bossBanner.kind ?? 'boss'}` : '',
      this.toastMessage ?? '',
      this.toastIsHint ? '1' : '0',
      this.save.settings.minimalHudFade ? '1' : '0',
      String(clampUiScale(this.save.settings.uiScale)),
      this.isCombatLockedOut() ? '1' : '0',
      this.objectiveHighlightTimer > 0 ? '1' : '0',
      this.staminaActiveTimer > 0 ? '1' : '0',
      qteKey,
      srKey,
      this.activeMercy?.enemyId ?? '',
      this.debugInvincible ? '1' : '0',
    ].join('|');

    if (!force && hash === this.lastHudHash) return;
    this.lastHudHash = hash;
    this.lastHudPushTime = now;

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
        kind:
          e.type === 'boss' || e.type === 'warden' || e.type === 'captain' || e.type === 'root_saint'
            ? 'boss'
            : 'enemy',
      });
    }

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
      antidoteCharges: this.save.antidoteCharges,
      poisonBuildup: Math.round(p.poisonBuildup),
      isPoisoned,
      ashShards: this.save.ashShards,
      droppedShards: this.save.droppedShards,
      level: this.save.level,
      resolve: this.save.resolve,
      resolveExpandedTimer: this.resolveExpandedTimer,
      lastResolveDelta: this.lastResolveDelta,
      resolveGuideUnlocked: this.save.resolveGuideUnlocked,
      hasSpiritGrapple: this.save.hasSpiritGrapple,
      grappleCooldown: Number(p.grappleCooldownTimer.toFixed(2)),
      grappleMaxCooldown: Number(this.stats.grappleCooldown.toFixed(2)),
      grappleTargetLabel: this.activeGrappleTarget?.label ?? null,
      keyBindings: { ...this.save.settings.keyBindings },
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
      outcomeScene: this.outcomeScene,
      boss: activeBoss
        ? {
            id: activeBoss.id,
            name: activeBoss.name,
            subtitle:
              activeBoss.type === 'boss'
                ? 'Herald of Ash'
                : activeBoss.type === 'root_saint'
                ? 'Shepherd of the Heart-Root'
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
      toastIsHint: this.toastIsHint,
      minimalHudFade: this.save.settings.minimalHudFade,
      uiScale: clampUiScale(this.save.settings.uiScale),
      isCombatLockedOut: this.isCombatLockedOut(),
      objectiveHighlightTimer: this.objectiveHighlightTimer,
      staminaActiveTimer: this.staminaActiveTimer,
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
            context: this.spiritRealm.context,
            title: this.spiritRealm.title,
            subtitle: this.spiritRealm.subtitle,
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
      villageNorthGateOpen: this.save.villageNorthGateOpen,
      forestShortcutOpen: this.save.forestShortcutOpen,
      wardenDefeated: this.save.defeatedBosses.includes('warden_miniboss'),
      bossDefeated: this.save.defeatedBosses.includes('boss_vaelkor'),
      saintDefeated: this.save.defeatedBosses.includes('boss_root_saint'),
      heartRootChoice: this.save.heartRootChoice,
    });
  }
}
