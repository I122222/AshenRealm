import type {
  CharacterConfig,
  DroppedShardsState,
  EnemyAIState,
  EnemyType,
  QteKind,
  StatusEffectState,
  TileMapData,
} from './types';
import type { WorldProp } from './levelData';

export interface PlayerSim {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  crouching: boolean;
  wallSlideDir: -1 | 0 | 1;
  coyoteTimer: number;
  jumpBufferTimer: number;
  doubleJumpUsed: boolean;
  wallJumpLockTimer: number;
  dashTimer: number;
  dashCooldownTimer: number;
  dashDir: 1 | -1;
  iframeTimer: number;

  // Combat & Soulslike stamina state
  hp: number;
  maxHp: number;
  ghostHp: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelayTimer: number;
  ultimate: number; // 0..100
  flasks: number;
  maxFlasks: number;
  isGuarding: boolean;
  isSprinting: boolean;
  holdParryTime: number;

  attackTimer: number;
  attackDuration: number;
  attackKind: 'none' | 'light' | 'heavy' | 'ranged' | 'ultimate';
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  attackHitIds: Set<string>;
  heavyCharging: boolean;
  heavyChargeTime: number;

  parryTimer: number;
  parryCooldownTimer: number;
  hitFlashTimer: number;
  healFlashTimer: number;

  // Visual squash & gait
  scaleX: number;
  scaleY: number;
  walkCycle: number;
  capePoints: { x: number; y: number }[];
  afterimages: { x: number; y: number; facing: 1 | -1; alpha: number }[];
  statuses: StatusEffectState[];
}

export interface EnemySim {
  id: string;
  type: EnemyType;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  hp: number;
  maxHp: number;
  patrolMinX: number;
  patrolMaxX: number;
  patrolDir: 1 | -1;

  aiState: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  attackKind:
    | 'melee'
    | 'lunge'
    | 'shoot'
    | 'slam'
    | 'dash_slash'
    | 'nova'
    | 'plunge'
    | 'grab'
    | 'cleave';
  parryable: boolean;
  hasHitPlayerThisSwing: boolean;
  shieldedFront: boolean;
  phase: 1 | 2 | 3;
  hitFlashTimer: number;
  koTimer: number;
  soulsReward: number;
  statuses: StatusEffectState[];
  aimAngle: number;
  triggeredPhase2?: boolean;
  triggeredPhase3?: boolean;
}

export interface ProjectileSim {
  active: boolean;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  burnDuration: number;
  pierce: boolean;
}

export interface HazardWaveSim {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  w: number;
  h: number;
  damage: number;
  life: number;
  maxLife: number;
  color: string;
  fromPlayer: boolean;
}

export interface CryptTrapSim {
  id: string;
  kind: 'ember_jet' | 'wall_dart';
  x: number;
  y: number;
  dir: -1 | 1;
  period: number;
  timer: number;
  activeFlashTimer: number;
}

export interface ActiveQteSim {
  id: string;
  kind: QteKind;
  title: string;
  prompt: string;
  duration: number;
  elapsed: number;
  progress: number; // 0..1
  sweetSpotStart: number;
  sweetSpotEnd: number;
  requiredDirection?: 'left' | 'right' | 'dash';
  choices?: { id: string; label: string }[];
  onResolve: (success: boolean, choiceId?: string) => void;
}

export interface SpiritBulletSim {
  x: number; // normalized -1..1 inside spirit box
  y: number; // normalized -1..1 inside spirit box
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
}

export interface SpiritRealmSim {
  active: boolean;
  context: 'vaelkor_p3' | 'chapel_trial';
  title: string;
  soulX: number; // -1..1
  soulY: number; // -1..1
  soulHp: number;
  soulMaxHp: number;
  iframeTimer: number;
  dashCooldown: number;
  elapsed: number;
  duration: number;
  waveTimer: number;
  waveIndex: number;
  bullets: SpiritBulletSim[];
}

export interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  additive: boolean;
}

export interface FloatingNumber {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface WorldRenderState {
  map: TileMapData;
  props: WorldProp[];
  player: PlayerSim;
  character: CharacterConfig;
  enemies: EnemySim[];
  projectiles: ProjectileSim[];
  waves: HazardWaveSim[];
  cryptTraps: CryptTrapSim[];
  particles: ParticleSlot[];
  floatingNumbers: FloatingNumber[];
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  shortcutOpen: boolean;
  awakeningGateOpen: boolean;
  tunnelWallBroken: boolean;
  hasCryptKey: boolean;
  cryptPuzzleSolved: boolean;
  sanctumGateOpen: boolean;
  cryptRunesLit: Set<string>;
  litBraziers: Set<string>;
  droppedShards: DroppedShardsState | null;
  collectedItemIds: Set<string>;
  lockOnTargetId: string | null;
  bossArenaActive: boolean;
  closedTutorialBarrierCols: number[];
  highlightedPropId: string | null;
  crackedStoneBroken: boolean;
  collapsingDoorDrop: number; // 0..1
  cinematicProgress: number; // 0..1 (< 1 means intro active)
  spiritRealm: SpiritRealmSim | null;
}
