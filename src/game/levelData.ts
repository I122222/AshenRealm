import { TILE_SIZE } from './constants';
import type { EnemyType, RoomZone, TileMapData } from './types';

export interface WorldProp {
  id: string;
  kind:
    | 'shrine'
    | 'npc'
    | 'lever'
    | 'lore'
    | 'chest'
    | 'torch'
    | 'statue'
    | 'arrow'
    | 'cracked_stone'
    | 'sparring_bell'
    | 'celestial_well'
    | 'brazier'
    | 'rune_pedestal'
    | 'chapel_altar';
  x: number; // pixel center x
  y: number; // pixel bottom y
  label?: string;
  itemId?: string;
  dir?: 'right' | 'up' | 'wall';
  broken?: boolean;
}

export interface EnemySpawnDef {
  id: string;
  type: EnemyType;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  customHp?: number;
  customName?: string;
}

export interface ShrineLocationDef {
  id: string;
  name: string;
  x: number;
  y: number;
}

export const VILLAGE_OFFSET_X = 148;
export const WORLD_WIDTH_TILES = 620;
export const WORLD_HEIGHT_TILES = 34;

export const AWAKENING_LEVER_GATE_COL = 111;
export const SHORTCUT_GATE_COL = VILLAGE_OFFSET_X + 65; // 213
export const TUNNEL_SECRET_WALL_COL = 239;
export const CRYPT_GATE_COL = 463;
export const CRYPT_PUZZLE_GATE_COL = 532;
export const SANCTUM_GATE_COL = 574;

export const SHRINE_LOCATIONS: ShrineLocationDef[] = [
  { id: 'awakening_shrine_prop', name: 'Awakening Shrine', x: 105 * TILE_SIZE, y: 22 * TILE_SIZE },
  {
    id: 'village_shrine',
    name: 'Ashen Village Square',
    x: (VILLAGE_OFFSET_X + 89) * TILE_SIZE,
    y: 22 * TILE_SIZE,
  },
  { id: 'graveyard_shrine', name: 'Ashen Graveyard', x: 411 * TILE_SIZE, y: 22 * TILE_SIZE },
  { id: 'crypt_shrine', name: "Warden's Crypt Antechamber", x: 537 * TILE_SIZE, y: 24 * TILE_SIZE },
];

export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'awakening_shrine',
    name: 'The Awakening: Ruined Shrine',
    x1: 0,
    y1: 0,
    x2: 24,
    y2: 33,
    ambientHue: '#1f2336',
  },
  {
    id: 'awakening_chasm',
    name: 'The Awakening: Shattered Span',
    x1: 24,
    y1: 0,
    x2: 51,
    y2: 33,
    ambientHue: '#1c2433',
  },
  {
    id: 'awakening_arena',
    name: 'The Awakening: Proving Sanctum',
    x1: 51,
    y1: 0,
    x2: 99,
    y2: 33,
    ambientHue: '#241e2c',
  },
  {
    id: 'awakening_gallery',
    name: "The Awakening: Pilgrim's Hall",
    x1: 99,
    y1: 0,
    x2: 127,
    y2: 33,
    ambientHue: '#20212b',
  },
  {
    id: 'training_grounds',
    name: 'Training Grounds',
    x1: 127,
    y1: 0,
    x2: 148,
    y2: 33,
    ambientHue: '#1d262b',
  },
  {
    id: 'courtyard',
    name: 'Ashen Village: Courtyard',
    x1: 148,
    y1: 0,
    x2: 186,
    y2: 33,
    ambientHue: '#1e2430',
  },
  {
    id: 'belltower',
    name: 'Ruined Belltower',
    x1: 186,
    y1: 0,
    x2: 215,
    y2: 33,
    ambientHue: '#1b222c',
  },
  {
    id: 'underground_tunnel',
    name: 'Village Well: Hidden Tunnel',
    x1: 233,
    y1: 24,
    x2: 280,
    y2: 33,
    ambientHue: '#131722',
  },
  {
    id: 'village_square',
    name: 'Ashen Village Square',
    x1: 215,
    y1: 0,
    x2: 248,
    y2: 33,
    ambientHue: '#231f22',
  },
  {
    id: 'elders_hall',
    name: "Ashen Village: Elder's Hall",
    x1: 248,
    y1: 0,
    x2: 277,
    y2: 33,
    ambientHue: '#26201f',
  },
  {
    id: 'ruined_chapel',
    name: 'Ashen Village: Ruined Chapel',
    x1: 277,
    y1: 0,
    x2: 294,
    y2: 33,
    ambientHue: '#1e1b29',
  },
  {
    id: 'burning_homes',
    name: 'Ashen Outskirts: Burning Homes',
    x1: 294,
    y1: 0,
    x2: 350,
    y2: 33,
    ambientHue: '#2e1b18',
  },
  {
    id: 'collapsed_market',
    name: 'Ashen Outskirts: Collapsed Market',
    x1: 350,
    y1: 0,
    x2: 406,
    y2: 33,
    ambientHue: '#261e24',
  },
  {
    id: 'ashen_graveyard',
    name: 'Ashen Outskirts: Ashen Graveyard',
    x1: 406,
    y1: 0,
    x2: 464,
    y2: 33,
    ambientHue: '#1a2028',
  },
  {
    id: 'crypt_corridors',
    name: "Warden's Crypt: Outer Corridors",
    x1: 464,
    y1: 0,
    x2: 534,
    y2: 33,
    ambientHue: '#141722',
  },
  {
    id: 'crypt',
    name: "Warden's Crypt: Boss Sanctum",
    x1: 534,
    y1: 0,
    x2: 574,
    y2: 33,
    ambientHue: '#181a24',
  },
  {
    id: 'sanctum',
    name: 'Ashen Sanctum',
    x1: 574,
    y1: 0,
    x2: 620,
    y2: 33,
    ambientHue: '#261719',
  },
];

export function getRoomAtTile(tx: number, ty: number): RoomZone {
  if (tx >= 233 && tx < 280 && ty >= 24) {
    const tunnel = ROOM_ZONES.find((r) => r.id === 'underground_tunnel');
    if (tunnel) return tunnel;
  }
  for (const r of ROOM_ZONES) {
    if (r.id === 'underground_tunnel') continue;
    if (tx >= r.x1 && tx < r.x2 && ty >= r.y1 && ty <= r.y2) {
      return r;
    }
  }
  return ROOM_ZONES[0];
}

export function buildAshenVillageMap(): {
  map: TileMapData;
  playerSpawn: { x: number; y: number };
  tutorialSkipSpawn: { x: number; y: number };
  shrinePos: { x: number; y: number };
  awakeningShrinePos: { x: number; y: number };
  props: WorldProp[];
  enemySpawns: EnemySpawnDef[];
} {
  const W = WORLD_WIDTH_TILES;
  const H = WORLD_HEIGHT_TILES;
  const tiles = new Array<number>(W * H).fill(0);

  const setTile = (x: number, y: number, val: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) {
      tiles[y * W + x] = val;
    }
  };

  const fillRect = (x1: number, y1: number, x2: number, y2: number, val: number) => {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) {
        setTile(x, y, val);
      }
    }
  };

  // Outer world stone enclosure
  fillRect(0, 0, W - 1, 2, 3);
  fillRect(0, 0, 2, H - 1, 3);
  fillRect(W - 3, 0, W - 1, H - 1, 3);

  // ============================================================================
  // PART I: THE AWAKENING (0..127) — PRESERVED INTACT
  // ============================================================================
  fillRect(0, 22, 13, H - 1, 1);
  fillRect(14, 26, 16, H - 1, 1);
  fillRect(17, 22, 19, H - 1, 1);

  fillRect(20, 26, 25, H - 1, 1);
  fillRect(26, 21, 35, H - 1, 1);
  fillRect(30, 8, 30, 17, 3);
  fillRect(35, 12, 35, 25, 3);
  fillRect(35, 12, 49, 13, 1);
  fillRect(38, 3, 47, 9, 3);
  fillRect(49, 22, 54, H - 1, 1);
  fillRect(50, 15, 53, 15, 2);
  fillRect(50, 19, 53, 19, 2);

  fillRect(54, 22, 99, H - 1, 1);
  fillRect(61, 10, 61, 15, 3);
  fillRect(65, 10, 65, 15, 3);
  fillRect(73, 10, 73, 15, 3);
  fillRect(80, 10, 80, 15, 3);
  fillRect(85, 10, 85, 16, 3);
  fillRect(91, 10, 91, 15, 3);

  fillRect(99, 22, 127, H - 1, 1);
  fillRect(AWAKENING_LEVER_GATE_COL, 10, AWAKENING_LEVER_GATE_COL, 15, 3);
  fillRect(AWAKENING_LEVER_GATE_COL, 16, AWAKENING_LEVER_GATE_COL, 21, 3);
  fillRect(118, 10, 118, 15, 3);

  // ============================================================================
  // PART II: OPTIONAL TRAINING GROUNDS (127..148) — PRESERVED INTACT
  // ============================================================================
  fillRect(127, 22, 148, H - 1, 1);
  fillRect(132, 18, 136, 18, 2);
  fillRect(142, 18, 144, 21, 1);

  // ============================================================================
  // PART III: ASHEN VILLAGE HUB (148..294)
  // ============================================================================
  const O = VILLAGE_OFFSET_X; // 148

  // 1. Courtyard (148..186)
  fillRect(O + 0, 22, O + 38, H - 1, 1);
  fillRect(O + 13, 19, O + 17, 19, 2);
  fillRect(O + 20, 20, O + 22, 21, 3);

  // 2. Ruined Belltower (186..215)
  fillRect(O + 38, 22, O + 67, H - 1, 1);
  fillRect(O + 42, 18, O + 48, 18, 2);
  fillRect(O + 45, 15, O + 49, 15, 2);
  fillRect(O + 51, 8, O + 51, 18, 3);
  fillRect(O + 56, 10, O + 56, 20, 3);
  fillRect(O + 41, 9, O + 51, 10, 1);
  fillRect(O + 51, 8, O + 51, 10, 1);
  fillRect(O + 52, 17, O + 55, 17, 2);
  fillRect(O + 52, 13, O + 55, 13, 2);

  fillRect(O + 58, 19, O + 61, 19, 2);
  fillRect(O + 61, 15, O + 66, 15, 1); // Overpass above shortcut gate
  fillRect(SHORTCUT_GATE_COL, 16, SHORTCUT_GATE_COL, 21, 3); // 213

  // 3. Training Yard, Village Square, Blacksmith, Elder's Hall, Ruined Chapel (215..294)
  fillRect(O + 67, 22, O + 146, H - 1, 1);
  // Village Square platforms
  fillRect(O + 72, 18, O + 76, 18, 2); // Training Yard loft
  fillRect(O + 83, 18, O + 87, 18, 2);
  // Blacksmith forge roof awning
  fillRect(O + 100, 17, O + 106, 17, 2);
  // Elder's Hall interior beams & roof arch
  fillRect(O + 109, 11, O + 127, 12, 3);
  fillRect(O + 112, 18, O + 116, 18, 2);
  fillRect(O + 120, 18, O + 124, 18, 2);
  // Ruined Chapel loft & dais
  fillRect(284, 21, 289, 21, 1);
  fillRect(281, 16, 287, 16, 2);

  // 4. Village Well & Hidden Underground Tunnel (cols 233..279, rows 22..31)
  // Carve tunnel chamber (rows 27..30, floor remains solid at 31..33)
  fillRect(233, 27, 279, 30, 0);
  // Carve Well entry shaft (cols 243..244)
  fillRect(243, 22, 244, 26, 0);
  setTile(243, 22, 2);
  setTile(244, 22, 2);
  setTile(243, 25, 2);
  setTile(244, 25, 2);
  setTile(243, 28, 2);
  setTile(244, 28, 2);
  // Secret breakable wall in tunnel
  fillRect(TUNNEL_SECRET_WALL_COL, 27, TUNNEL_SECRET_WALL_COL, 30, 3);
  // Carve Chapel tunnel exit shaft (cols 277..278)
  fillRect(277, 22, 278, 26, 0);
  setTile(277, 22, 2);
  setTile(278, 22, 2);
  setTile(277, 25, 2);
  setTile(278, 25, 2);
  setTile(277, 28, 2);
  setTile(278, 28, 2);

  // ============================================================================
  // PART IV: ASHEN OUTSKIRTS (294..464)
  // ============================================================================
  // 1. Burning Homes (294..350)
  fillRect(294, 22, 350, H - 1, 1);
  // Fire hazard trenches + overhead rafters
  setTile(305, 22, 4);
  setTile(306, 22, 4);
  fillRect(303, 18, 308, 18, 2);
  fillRect(311, 15, 318, 15, 2); // Rafter with Brazier & Ambusher

  setTile(324, 22, 4);
  setTile(325, 22, 4);
  setTile(326, 22, 4);
  fillRect(322, 18, 328, 18, 2);
  fillRect(332, 16, 338, 16, 2);

  // 2. Collapsed Market (350..406)
  fillRect(350, 22, 406, H - 1, 1);
  // Sunken cart pit (2 tiles deep, easy jump out)
  fillRect(369, 22, 374, 23, 0);
  // Multi-tier market awnings
  fillRect(355, 18, 361, 18, 2);
  fillRect(363, 15, 370, 15, 2);
  fillRect(373, 12, 380, 12, 2); // High hidden loot awning
  fillRect(383, 16, 389, 16, 2);
  fillRect(392, 19, 398, 19, 2);

  // 3. Ashen Graveyard (406..464)
  fillRect(406, 22, 431, H - 1, 1);
  fillRect(432, 23, 464, H - 1, 1); // Captain arena slightly sunken
  fillRect(416, 18, 421, 18, 2);
  fillRect(437, 19, 442, 19, 2);
  fillRect(451, 19, 456, 19, 2);
  // Crypt Gate (requires Crypt Key from Ashbound Captain)
  fillRect(CRYPT_GATE_COL, 3, CRYPT_GATE_COL, 15, 3);
  fillRect(CRYPT_GATE_COL, 16, CRYPT_GATE_COL, 22, 3);

  // ============================================================================
  // PART V: WARDEN'S CRYPT (464..574)
  // ============================================================================
  // Underground crypt ceiling (cols 464..574, rows 3..7)
  fillRect(464, 3, 574, 7, 3);

  // 1. Outer Corridors (464..506)
  fillRect(464, 23, 506, H - 1, 1);
  setTile(481, 23, 4);
  setTile(482, 23, 4);
  fillRect(474, 19, 479, 19, 2);
  fillRect(480, 18, 485, 18, 2);
  fillRect(490, 18, 496, 18, 2);

  // 2. Chamber of Seals Puzzle (506..534)
  fillRect(506, 23, 534, H - 1, 1);
  fillRect(510, 18, 515, 18, 2);
  fillRect(516, 14, 522, 14, 2);
  fillRect(524, 18, 530, 18, 2);
  fillRect(CRYPT_PUZZLE_GATE_COL, 8, CRYPT_PUZZLE_GATE_COL, 15, 3);
  fillRect(CRYPT_PUZZLE_GATE_COL, 16, CRYPT_PUZZLE_GATE_COL, 22, 3);

  // 3. Crypt Warden Boss Sanctum (534..574)
  fillRect(534, 24, 574, H - 1, 1);
  fillRect(545, 19, 550, 19, 2);
  fillRect(560, 19, 565, 19, 2);
  // Sanctum Gate (opens after returning Village Seal to Elder Oren)
  fillRect(SANCTUM_GATE_COL, 3, SANCTUM_GATE_COL, 17, 3);
  fillRect(SANCTUM_GATE_COL, 18, SANCTUM_GATE_COL, 23, 3);

  // ============================================================================
  // PART VI: ASHEN SANCTUM — VAELKOR BOSS ARENA (574..620)
  // ============================================================================
  fillRect(574, 24, W - 1, H - 1, 1);
  fillRect(584, 19, 590, 19, 2);
  fillRect(602, 19, 608, 19, 2);
  setTile(579, 24, 4);
  setTile(613, 24, 4);

  const map: TileMapData = {
    width: W,
    height: H,
    tileSize: TILE_SIZE,
    tiles,
  };

  const ts = TILE_SIZE;
  const playerSpawn = { x: 5 * ts, y: 22 * ts - 42 };
  const tutorialSkipSpawn = { x: (O + 4) * ts, y: 22 * ts - 42 };
  const awakeningShrinePos = { x: 105 * ts, y: 22 * ts };
  const shrinePos = { x: (O + 89) * ts, y: 22 * ts };

  const props: WorldProp[] = [
    // Environmental directional arrows & Awakening cues
    { id: 'arr_move', kind: 'arrow', x: 9 * ts, y: 22 * ts, dir: 'right' },
    { id: 'arr_jump', kind: 'arrow', x: 13 * ts, y: 22 * ts, dir: 'up' },
    { id: 'arr_djump', kind: 'arrow', x: 19 * ts, y: 22 * ts, dir: 'up' },
    { id: 'arr_wall_1', kind: 'arrow', x: 32.5 * ts, y: 20 * ts, dir: 'wall' },
    { id: 'arr_wall_2', kind: 'arrow', x: 32.5 * ts, y: 15 * ts, dir: 'wall' },
    { id: 'arr_dash', kind: 'arrow', x: 39 * ts, y: 12 * ts, dir: 'right' },

    // Awakening Sanctum props
    { id: 'tut_cracked_stone', kind: 'cracked_stone', x: 65 * ts + 16, y: 22 * ts, label: 'Cracked Stone Barrier' },
    { id: 'tut_celestial_well', kind: 'celestial_well', x: 93 * ts, y: 22 * ts, label: 'Celestial Resonance Well' },
    { id: 'lore_awakening_prop', kind: 'lore', x: 101 * ts, y: 22 * ts, itemId: 'lore_awakening', label: 'Ember Shrine Scroll' },
    { id: 'awakening_shrine_prop', kind: 'shrine', x: awakeningShrinePos.x, y: awakeningShrinePos.y, label: 'Awakening Save Shrine' },
    { id: 'awakening_lever', kind: 'lever', x: 109 * ts, y: 22 * ts, label: 'Sanctum Gate Lever' },
    { id: 'npc_oren_tutorial', kind: 'npc', x: 114 * ts, y: 22 * ts, label: 'Elder Oren' },

    // Training Grounds props
    { id: 'sparring_bell', kind: 'sparring_bell', x: 130 * ts, y: 22 * ts, label: 'Training Grounds Bell' },
    { id: 'tg_celestial_well', kind: 'celestial_well', x: 132 * ts, y: 22 * ts, label: 'Sparring Wrath Well' },

    // Awakening & Training Torches
    { id: 'ta1', kind: 'torch', x: 5 * ts, y: 22 * ts },
    { id: 'ta2', kind: 'torch', x: 28 * ts, y: 21 * ts },
    { id: 'ta3', kind: 'torch', x: 56 * ts, y: 22 * ts },
    { id: 'ta4', kind: 'torch', x: 75 * ts, y: 22 * ts },
    { id: 'ta5', kind: 'torch', x: 96 * ts, y: 22 * ts },
    { id: 'ta6', kind: 'torch', x: 103 * ts, y: 22 * ts },
    { id: 'ta7', kind: 'torch', x: 116 * ts, y: 22 * ts },
    { id: 'ta8', kind: 'torch', x: 129 * ts, y: 22 * ts },
    { id: 'ta9', kind: 'torch', x: 141 * ts, y: 22 * ts },

    // Ashen Village Courtyard & Belltower
    { id: 'lore_1', kind: 'lore', x: (O + 15) * ts, y: 19 * ts, itemId: 'lore_decay', label: 'Tattered Scroll' },
    { id: 'chest_relic', kind: 'chest', x: (O + 44) * ts, y: 9 * ts, itemId: 'sunlit_relic', label: 'Relic Coffer' },
    { id: 'lore_2', kind: 'lore', x: (O + 48) * ts, y: 9 * ts, itemId: 'lore_belltower', label: 'Belfry Parchment' },

    // Training Yard, Square, Herbalist, Blacksmith, Well Tunnel, Elder's Hall, Ruined Chapel
    { id: 'shortcut_lever', kind: 'lever', x: (O + 68) * ts, y: 22 * ts, label: 'Iron Gate Lever' },
    { id: 'village_yard_bell', kind: 'sparring_bell', x: (O + 72) * ts, y: 22 * ts, label: 'Village Training Post Bell' },
    { id: 'npc_herbalist', kind: 'npc', x: (O + 84) * ts, y: 22 * ts, label: 'Herbalist Mira' },
    { id: 'village_shrine', kind: 'shrine', x: shrinePos.x, y: shrinePos.y, label: 'Ashen Save Shrine' },
    { id: 'npc_blacksmith', kind: 'npc', x: (O + 103) * ts, y: 22 * ts, label: 'Blacksmith Torin' },
    { id: 'brazier_village', kind: 'brazier', x: (O + 114) * ts, y: 18 * ts, label: 'Village Beacon Brazier' },
    { id: 'npc_oren', kind: 'npc', x: (O + 117) * ts, y: 22 * ts, label: 'Elder Oren' },
    { id: 'lore_statue', kind: 'statue', x: (O + 123) * ts, y: 22 * ts, label: 'Weeping Guardian Statue' },

    // Hidden Underground Tunnel props
    { id: 'tunnel_cracked_wall', kind: 'cracked_stone', x: TUNNEL_SECRET_WALL_COL * ts + 16, y: 31 * ts, label: 'Fragile Tunnel Wall' },
    { id: 'chest_tunnel_relic', kind: 'chest', x: 235 * ts, y: 31 * ts, itemId: 'moonstone_charm', label: 'Hidden Tunnel Coffer' },
    { id: 'lore_tunnel_prop', kind: 'lore', x: 237 * ts, y: 31 * ts, itemId: 'lore_tunnel', label: 'Smuggler Ledger' },

    // Ruined Chapel props
    { id: 'chapel_altar', kind: 'chapel_altar', x: 286 * ts, y: 21 * ts, label: 'Chapel Spirit Altar' },
    { id: 'brazier_chapel', kind: 'brazier', x: 290 * ts, y: 22 * ts, label: 'Chapel Beacon Brazier' },

    // Ashen Outskirts props
    { id: 'brazier_burning_homes', kind: 'brazier', x: 315 * ts, y: 15 * ts, label: 'Outskirts Beacon Brazier' },
    { id: 'npc_villager_bran', kind: 'npc', x: 342 * ts, y: 22 * ts, label: 'Trapped Villager Bran' },
    { id: 'chest_market_crest', kind: 'chest', x: 375 * ts, y: 12 * ts, itemId: 'ember_talisman', label: 'Market Rooftop Coffer' },
    { id: 'lore_market_prop', kind: 'lore', x: 378 * ts, y: 12 * ts, itemId: 'lore_market', label: 'Market Bell Scroll' },
    { id: 'npc_villager_lyra', kind: 'npc', x: 396 * ts, y: 22 * ts, label: 'Apprentice Lyra' },
    { id: 'graveyard_shrine', kind: 'shrine', x: 411 * ts, y: 22 * ts, label: 'Graveyard Save Shrine' },

    // Warden's Crypt props
    { id: 'crypt_rune_1', kind: 'rune_pedestal', x: 509 * ts, y: 23 * ts, label: 'Seal Rune I' },
    { id: 'crypt_rune_2', kind: 'rune_pedestal', x: 519 * ts, y: 14 * ts, label: 'Seal Rune II' },
    { id: 'crypt_rune_3', kind: 'rune_pedestal', x: 527 * ts, y: 18 * ts, label: 'Seal Rune III' },
    { id: 'crypt_shrine', kind: 'shrine', x: 537 * ts, y: 24 * ts, label: 'Crypt Antechamber Shrine' },

    // Torches across expanded world
    { id: 't1', kind: 'torch', x: (O + 7) * ts, y: 22 * ts },
    { id: 't2', kind: 'torch', x: (O + 26) * ts, y: 22 * ts },
    { id: 't3', kind: 'torch', x: (O + 43) * ts, y: 22 * ts },
    { id: 't4', kind: 'torch', x: (O + 70) * ts, y: 22 * ts },
    { id: 't5', kind: 'torch', x: (O + 87) * ts, y: 22 * ts },
    { id: 't6', kind: 'torch', x: (O + 101) * ts, y: 22 * ts },
    { id: 't7', kind: 'torch', x: (O + 114) * ts, y: 22 * ts },
    { id: 't8', kind: 'torch', x: 256 * ts, y: 31 * ts },
    { id: 't9', kind: 'torch', x: 282 * ts, y: 22 * ts },
    { id: 't10', kind: 'torch', x: 300 * ts, y: 22 * ts },
    { id: 't11', kind: 'torch', x: 356 * ts, y: 22 * ts },
    { id: 't12', kind: 'torch', x: 414 * ts, y: 22 * ts },
    { id: 't13', kind: 'torch', x: 468 * ts, y: 23 * ts },
    { id: 't14', kind: 'torch', x: 508 * ts, y: 23 * ts },
    { id: 't15', kind: 'torch', x: 542 * ts, y: 24 * ts },
    { id: 't16', kind: 'torch', x: 580 * ts, y: 24 * ts },
    { id: 't17', kind: 'torch', x: 610 * ts, y: 24 * ts },
  ];

  const enemySpawns: EnemySpawnDef[] = [
    // Proving Sanctum tutorial training targets
    { id: 'tut_dummy', type: 'dummy', x: 58 * ts, y: 22 * ts - 44, patrolMinX: 58 * ts, patrolMaxX: 58 * ts, customHp: 240, customName: 'Training Dummy' },
    { id: 'tut_construct', type: 'construct', x: 77 * ts, y: 22 * ts - 44, patrolMinX: 75 * ts, patrolMaxX: 79 * ts, customHp: 180, customName: 'Parry Construct' },
    { id: 'tut_ranged_target', type: 'target', x: 86 * ts + 8, y: 22 * ts - 42, patrolMinX: 86 * ts, patrolMaxX: 86 * ts, customHp: 15, customName: 'Spirit Resonance Crystal' },
    { id: 'tut_ult_1', type: 'target', x: 94.5 * ts, y: 22 * ts - 42, patrolMinX: 94 * ts, patrolMaxX: 95 * ts, customHp: 60, customName: 'Training Effigy' },
    { id: 'tut_ult_2', type: 'target', x: 96 * ts, y: 22 * ts - 42, patrolMinX: 96 * ts, patrolMaxX: 96 * ts, customHp: 60, customName: 'Training Effigy' },
    { id: 'tut_ult_3', type: 'target', x: 97.5 * ts, y: 22 * ts - 42, patrolMinX: 97 * ts, patrolMaxX: 98 * ts, customHp: 60, customName: 'Training Effigy' },
    { id: 'tut_hollow_1', type: 'hollow', x: 121.5 * ts, y: 22 * ts - 38, patrolMinX: 119.5 * ts, patrolMaxX: 124 * ts, customHp: 32, customName: 'Frail Ash Hollow' },
    { id: 'tut_hollow_2', type: 'hollow', x: 124.5 * ts, y: 22 * ts - 38, patrolMinX: 121 * ts, patrolMaxX: 126 * ts, customHp: 32, customName: 'Frail Ash Hollow' },

    // Optional Training Grounds sparring targets
    { id: 'tg_dummy', type: 'dummy', x: 134 * ts, y: 22 * ts - 44, patrolMinX: 134 * ts, patrolMaxX: 134 * ts, customHp: 500, customName: 'Sparring Dummy' },
    { id: 'tg_construct', type: 'construct', x: 139 * ts, y: 22 * ts - 44, patrolMinX: 137 * ts, patrolMaxX: 141 * ts, customHp: 360, customName: 'Sparring Construct' },
    { id: 'tg_target', type: 'target', x: 143 * ts, y: 18 * ts - 42, patrolMinX: 143 * ts, patrolMaxX: 143 * ts, customHp: 40, customName: 'Sparring Spirit Crystal' },

    // Ashen Village Courtyard, Belltower, Training Yard, Tunnel
    { id: 'hollow_1', type: 'hollow', x: (O + 24) * ts, y: 22 * ts - 40, patrolMinX: (O + 22) * ts, patrolMaxX: (O + 29) * ts },
    { id: 'hollow_2', type: 'hollow', x: (O + 34) * ts, y: 22 * ts - 40, patrolMinX: (O + 30) * ts, patrolMaxX: (O + 38) * ts },
    { id: 'archer_1', type: 'archer', x: (O + 47) * ts, y: 15 * ts - 40, patrolMinX: (O + 45) * ts, patrolMaxX: (O + 49) * ts },
    { id: 'shield_1', type: 'shieldbearer', x: (O + 59) * ts, y: 22 * ts - 44, patrolMinX: (O + 57) * ts, patrolMaxX: (O + 63) * ts },
    { id: 'village_dummy', type: 'dummy', x: (O + 75) * ts, y: 22 * ts - 44, patrolMinX: (O + 75) * ts, patrolMaxX: (O + 75) * ts, customHp: 420, customName: 'Village Training Post' },
    { id: 'tunnel_hollow', type: 'hollow', x: 262 * ts, y: 31 * ts - 40, patrolMinX: 252 * ts, patrolMaxX: 272 * ts, customName: 'Tunnel Lurker' },

    // Ashen Outskirts: Burning Homes
    { id: 'out_ambush_1', type: 'ambusher', x: 314 * ts, y: 15 * ts - 38, patrolMinX: 311 * ts, patrolMaxX: 317 * ts, customName: 'Cinder Stalker' },
    { id: 'out_hollow_1', type: 'hollow', x: 320 * ts, y: 22 * ts - 40, patrolMinX: 312 * ts, patrolMaxX: 322 * ts },
    { id: 'out_ambush_2', type: 'ambusher', x: 335 * ts, y: 16 * ts - 38, patrolMinX: 332 * ts, patrolMaxX: 338 * ts, customName: 'Cinder Stalker' },

    // Ashen Outskirts: Collapsed Market
    { id: 'mkt_archer_1', type: 'archer', x: 365 * ts, y: 15 * ts - 40, patrolMinX: 363 * ts, patrolMaxX: 369 * ts },
    { id: 'mkt_hollow_1', type: 'hollow', x: 362 * ts, y: 22 * ts - 40, patrolMinX: 356 * ts, patrolMaxX: 367 * ts },
    { id: 'mkt_archer_2', type: 'archer', x: 386 * ts, y: 16 * ts - 40, patrolMinX: 383 * ts, patrolMaxX: 389 * ts },
    { id: 'mkt_shield_1', type: 'shieldbearer', x: 388 * ts, y: 22 * ts - 44, patrolMinX: 378 * ts, patrolMaxX: 393 * ts },

    // Ashen Outskirts: Ashen Graveyard + Ashbound Captain Mini-Boss
    { id: 'grav_elite_1', type: 'elite', x: 425 * ts, y: 22 * ts - 48, patrolMinX: 416 * ts, patrolMaxX: 430 * ts, customName: 'Ashwarden Brute' },
    { id: 'captain_miniboss', type: 'captain', x: 450 * ts, y: 23 * ts - 56, patrolMinX: 434 * ts, patrolMaxX: 461 * ts, customHp: 260, customName: 'Ashbound Captain' },

    // Warden's Crypt: Outer Corridors + Chamber of Seals + Crypt Warden
    { id: 'crypt_ambush_1', type: 'ambusher', x: 477 * ts, y: 19 * ts - 38, patrolMinX: 474 * ts, patrolMaxX: 479 * ts, customName: 'Crypt Shade' },
    { id: 'crypt_shield_1', type: 'shieldbearer', x: 493 * ts, y: 23 * ts - 44, patrolMinX: 486 * ts, patrolMaxX: 503 * ts },
    { id: 'crypt_archer_1', type: 'archer', x: 519 * ts, y: 14 * ts - 40, patrolMinX: 516 * ts, patrolMaxX: 522 * ts },
    { id: 'crypt_elite_1', type: 'elite', x: 523 * ts, y: 23 * ts - 48, patrolMinX: 512 * ts, patrolMaxX: 530 * ts, customName: 'Crypt Tombguard' },
    { id: 'warden_miniboss', type: 'warden', x: 558 * ts, y: 24 * ts - 60, patrolMinX: 544 * ts, patrolMaxX: 571 * ts, customHp: 330, customName: 'Crypt Warden' },

    // Ashen Sanctum: Vaelkor
    { id: 'boss_vaelkor', type: 'boss', x: 602 * ts, y: 24 * ts - 68, patrolMinX: 577 * ts, patrolMaxX: 616 * ts, customHp: 640, customName: 'Vaelkor, Herald of Ash' },
  ];

  return {
    map,
    playerSpawn,
    tutorialSkipSpawn,
    shrinePos,
    awakeningShrinePos,
    props,
    enemySpawns,
  };
}
