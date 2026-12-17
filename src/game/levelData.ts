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
    | 'chapel_altar'
    | 'spirit_anchor'
    | 'grapple_switch'
    | 'antidote_cache'
    | 'glowcap'
    | 'totem'
    | 'sealed_arch'
    | 'portal'
    | 'bark_wall';
  x: number; // pixel center x
  y: number; // pixel bottom y (or center y for spirit anchors)
  label?: string;
  itemId?: string;
  dir?: 'right' | 'up' | 'wall';
  broken?: boolean;
  portalTargetX?: number;
  portalTargetY?: number;
  portalHint?: string;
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
export const WORLD_WIDTH_TILES = 980;
export const WORLD_HEIGHT_TILES = 34;

export const AWAKENING_LEVER_GATE_COL = 111;
export const SHORTCUT_GATE_COL = VILLAGE_OFFSET_X + 65; // 213
export const TUNNEL_SECRET_WALL_COL = 239;
export const CRYPT_GATE_COL = 463;
export const CRYPT_PUZZLE_GATE_COL = 532;
export const SANCTUM_GATE_COL = 574;
export const SANCTUM_EAST_GATE_COL = 617;
export const SECRET_BARK_WALL_COL = 824;
export const SAINT_ARENA_GATE_COL = 917;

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
  {
    id: 'moonpool_shrine',
    name: 'Whispering Forest: Moonpool Hollow',
    x: 724 * TILE_SIZE,
    y: 22 * TILE_SIZE,
  },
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
    x2: 618,
    y2: 33,
    ambientHue: '#261719',
  },
  {
    id: 'sanctum_threshold',
    name: 'Sanctum Threshold (Return Corridor)',
    x1: 618,
    y1: 0,
    x2: 648,
    y2: 33,
    ambientHue: '#1c2026',
  },
  {
    id: 'forest_trail',
    name: 'Whispering Forest: Misty Canopy Trail',
    x1: 648,
    y1: 0,
    x2: 692,
    y2: 33,
    ambientHue: '#102026',
  },
  {
    id: 'moonpool_hollow',
    name: 'Whispering Forest: Moonpool Hollow',
    x1: 692,
    y1: 0,
    x2: 736,
    y2: 33,
    ambientHue: '#0e2430',
  },
  {
    id: 'blighted_mire',
    name: 'Whispering Forest: Blighted Mire',
    x1: 736,
    y1: 0,
    x2: 788,
    y2: 33,
    ambientHue: '#132419',
  },
  {
    id: 'sunless_thicket',
    name: 'Whispering Forest: Sunless Thicket',
    x1: 788,
    y1: 0,
    x2: 838,
    y2: 33,
    ambientHue: '#0d191e',
  },
  {
    id: 'elder_grove',
    name: 'Whispering Forest: Elder Grove Lookout',
    x1: 838,
    y1: 0,
    x2: 878,
    y2: 33,
    ambientHue: '#102229',
  },
  {
    id: 'heart_root_arena',
    name: 'Whispering Forest: Heart-Root Arena',
    x1: 878,
    y1: 0,
    x2: 918,
    y2: 33,
    ambientHue: '#142022',
  },
  {
    id: 'anchor_grotto',
    name: 'Whispering Forest: Anchor Grotto',
    x1: 918,
    y1: 0,
    x2: 948,
    y2: 33,
    ambientHue: '#0f2733',
  },
  {
    id: 'canopy_ascent',
    name: 'Whispering Forest: Canopy Grapple Ascent',
    x1: 948,
    y1: 0,
    x2: 980,
    y2: 33,
    ambientHue: '#11252d',
  },
];

export function isForestRoom(roomId: string): boolean {
  return (
    roomId === 'forest_trail' ||
    roomId === 'moonpool_hollow' ||
    roomId === 'blighted_mire' ||
    roomId === 'sunless_thicket' ||
    roomId === 'elder_grove' ||
    roomId === 'heart_root_arena' ||
    roomId === 'anchor_grotto' ||
    roomId === 'canopy_ascent'
  );
}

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

  // 1. Courtyard (148..186) + Retrofitted Grapple High Perch (174..180, row 9)
  fillRect(O + 0, 22, O + 38, H - 1, 1);
  fillRect(O + 13, 19, O + 17, 19, 2);
  fillRect(O + 20, 20, O + 22, 21, 3);
  fillRect(174, 9, 180, 9, 2); // Skyroot Signet grapple perch above Courtyard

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
  fillRect(O + 72, 18, O + 76, 18, 2); // Training Yard loft
  fillRect(O + 83, 18, O + 87, 18, 2);
  fillRect(O + 100, 17, O + 106, 17, 2);
  fillRect(O + 109, 11, O + 127, 12, 3);
  fillRect(O + 112, 18, O + 116, 18, 2);
  fillRect(O + 120, 18, O + 124, 18, 2);
  fillRect(284, 21, 289, 21, 1);
  fillRect(281, 16, 287, 16, 2);

  // 4. Village Well & Hidden Underground Tunnel (cols 233..279, rows 22..31)
  fillRect(233, 27, 279, 30, 0);
  fillRect(243, 22, 244, 26, 0);
  setTile(243, 22, 2);
  setTile(244, 22, 2);
  setTile(243, 25, 2);
  setTile(244, 25, 2);
  setTile(243, 28, 2);
  setTile(244, 28, 2);
  fillRect(TUNNEL_SECRET_WALL_COL, 27, TUNNEL_SECRET_WALL_COL, 30, 3);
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
  fillRect(294, 22, 350, H - 1, 1);
  setTile(305, 22, 4);
  setTile(306, 22, 4);
  fillRect(303, 18, 308, 18, 2);
  fillRect(311, 15, 318, 15, 2);

  setTile(324, 22, 4);
  setTile(325, 22, 4);
  setTile(326, 22, 4);
  fillRect(322, 18, 328, 18, 2);
  fillRect(332, 16, 338, 16, 2);

  fillRect(350, 22, 406, H - 1, 1);
  fillRect(369, 22, 374, 23, 0);
  fillRect(355, 18, 361, 18, 2);
  fillRect(363, 15, 370, 15, 2);
  fillRect(373, 12, 380, 12, 2);
  fillRect(383, 16, 389, 16, 2);
  fillRect(392, 19, 398, 19, 2);

  fillRect(406, 22, 431, H - 1, 1);
  fillRect(432, 23, 464, H - 1, 1);
  fillRect(416, 18, 421, 18, 2);
  fillRect(437, 19, 442, 19, 2);
  fillRect(451, 19, 456, 19, 2);
  fillRect(CRYPT_GATE_COL, 3, CRYPT_GATE_COL, 15, 3);
  fillRect(CRYPT_GATE_COL, 16, CRYPT_GATE_COL, 22, 3);

  // ============================================================================
  // PART V: WARDEN'S CRYPT (464..574)
  // ============================================================================
  fillRect(464, 3, 574, 7, 3);
  fillRect(464, 23, 506, H - 1, 1);
  setTile(481, 23, 4);
  setTile(482, 23, 4);
  fillRect(474, 19, 479, 19, 2);
  fillRect(480, 18, 485, 18, 2);
  fillRect(490, 18, 496, 18, 2);

  fillRect(506, 23, 534, H - 1, 1);
  fillRect(510, 18, 515, 18, 2);
  fillRect(516, 14, 522, 14, 2);
  fillRect(524, 18, 530, 18, 2);
  fillRect(CRYPT_PUZZLE_GATE_COL, 8, CRYPT_PUZZLE_GATE_COL, 15, 3);
  fillRect(CRYPT_PUZZLE_GATE_COL, 16, CRYPT_PUZZLE_GATE_COL, 22, 3);

  fillRect(534, 24, 574, H - 1, 1);
  fillRect(545, 19, 550, 19, 2);
  fillRect(560, 19, 565, 19, 2);
  fillRect(SANCTUM_GATE_COL, 3, SANCTUM_GATE_COL, 17, 3);
  fillRect(SANCTUM_GATE_COL, 18, SANCTUM_GATE_COL, 23, 3);

  // ============================================================================
  // PART VI: ASHEN SANCTUM (574..618) + SANCTUM THRESHOLD RETURN CORRIDOR (618..648)
  // ============================================================================
  fillRect(574, 24, 624, H - 1, 1);
  fillRect(584, 19, 590, 19, 2);
  fillRect(602, 19, 608, 19, 2);
  setTile(579, 24, 4);
  setTile(613, 24, 4);
  // Eastern Sanctum Gate (opens cleanly once Vaelkor is resolved)
  fillRect(SANCTUM_EAST_GATE_COL, 3, SANCTUM_EAST_GATE_COL, 16, 3);
  fillRect(SANCTUM_EAST_GATE_COL, 17, SANCTUM_EAST_GATE_COL, 23, 3);

  // Sanctum Threshold Return Corridor (618..647): gentle stairs + sealed archway wall before forest
  fillRect(625, 23, 629, H - 1, 1);
  fillRect(630, 22, 647, H - 1, 1);
  fillRect(646, 3, 647, 21, 3); // Solid boundary wall separating return corridor from Whispering Forest

  // ============================================================================
  // PART VII: WHISPERING FOREST (648..980) — 8 CONNECTED SUB-AREAS
  // ============================================================================
  // 1. Misty Canopy Trail (648..692)
  fillRect(648, 22, 692, H - 1, 5);
  fillRect(658, 18, 663, 18, 2);
  fillRect(670, 14, 676, 14, 2);
  fillRect(682, 13, 688, 13, 2); // Briarthorn Sabre bough

  // 2. Moonpool Hollow (692..736) — Shallow reflective water + Moonpool Shrine + Wren
  fillRect(692, 22, 736, H - 1, 5);
  // Shallow moonlit water across 696..718 (walkable water tile 7 on row 21, floor 5 below at 22)
  fillRect(696, 21, 703, 21, 7);
  fillRect(704, 21, 710, 21, 5); // Moss dais for Wren
  fillRect(711, 21, 718, 21, 7);
  fillRect(698, 16, 703, 16, 2); // Lore Moonpool bough
  fillRect(726, 15, 732, 15, 2); // Glowcap 1 bough

  // 3. Blighted Mire (736..788) — Poison pools, nearby antidote cache, thorn hazards, upper shrine
  fillRect(736, 22, 788, H - 1, 5);
  // First-exposure Antidote ledge right within sight of first poison pool
  fillRect(739, 19, 743, 19, 2);
  // Pool 1 (744..748) + Pool 2 (758..763) + Pool 3 (774..779): solid 5 at row 23+, poison 6 at row 22
  fillRect(744, 22, 748, 22, 6);
  fillRect(758, 22, 763, 22, 6);
  fillRect(774, 22, 779, 22, 6);
  // Thorn bramble hazards (row 21 tile 8 on mossy ridge)
  setTile(754, 21, 8);
  setTile(755, 21, 8);
  // Upper Mire Glowcap Charm shrine platforms
  fillRect(746, 16, 751, 16, 2);
  fillRect(752, 13, 758, 13, 2);
  fillRect(779, 15, 785, 15, 2);

  // 4. Sunless Thicket (788..838) — Spikes, high canopy bypass, secret breakable bark wall -> Root Horror
  fillRect(788, 22, 838, H - 1, 5);
  fillRect(794, 18, 800, 18, 2);
  fillRect(803, 15, 811, 15, 2);
  fillRect(816, 14, 828, 14, 2); // Optional canopy bypass above secret bark wall
  fillRect(SECRET_BARK_WALL_COL, 16, SECRET_BARK_WALL_COL, 21, 3); // Destructible bark wall

  // 5. Elder Grove Lookout (838..878) — Veyra, Lore 2, Sealed Sky-Archway above
  fillRect(838, 22, 878, H - 1, 5);
  fillRect(848, 16, 854, 16, 2);
  fillRect(858, 14, 865, 14, 2);
  fillRect(866, 11, 875, 11, 2); // Sealed Sky-Archway platform (future power)

  // 6. Heart-Root Arena (878..918) — Rootbound Saint 2-phase boss
  fillRect(878, 23, 918, H - 1, 5);
  fillRect(884, 18, 890, 18, 2);
  fillRect(905, 18, 911, 18, 2);
  fillRect(SAINT_ARENA_GATE_COL, 3, SAINT_ARENA_GATE_COL, 14, 3);
  fillRect(SAINT_ARENA_GATE_COL, 15, SAINT_ARENA_GATE_COL, 22, 3); // Opens after Saint resolved

  // 7. Anchor Grotto (918..948) — Zero-enemy 3-touch Spirit Grapple practice + 1 required exit chasm
  fillRect(918, 22, 938, H - 1, 5);
  // Generous moss ledge for Practice Anchor 2 landing
  fillRect(930, 19, 938, 19, 2);
  // Required exit chasm (939..944) with mossy safety basin below at row 27 + ladder-like climb platforms
  fillRect(939, 27, 944, H - 1, 5);
  fillRect(937, 24, 939, 24, 2); // Easy recovery step back to practice ledge if ever dropped
  // Exit plateau on eastern side of Anchor Grotto
  fillRect(945, 19, 949, H - 1, 5);

  // 8. Canopy Grapple Ascent (948..980) — High anchor chain, Mossguard Mantle, Lore 3, Village Shortcut Lever
  fillRect(949, 22, W - 1, H - 1, 5);
  fillRect(953, 16, 958, 16, 2);
  fillRect(959, 12, 964, 12, 2); // Lore 3 perch
  fillRect(967, 10, 976, 10, 2); // High Mossguard Mantle + Canopy Shortcut Gate perch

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

    // Ashen Village Courtyard, Retrofitted Grapple Secrets & Belltower
    { id: 'lore_1', kind: 'lore', x: (O + 15) * ts, y: 19 * ts, itemId: 'lore_decay', label: 'Tattered Scroll' },
    { id: 'anchor_belltower_1', kind: 'spirit_anchor', x: 192 * ts, y: 12 * ts, label: 'Belltower Spirit Anchor' },
    { id: 'anchor_belltower_2', kind: 'spirit_anchor', x: 182 * ts, y: 11 * ts, label: 'Courtyard Canopy Anchor' },
    { id: 'chest_skyroot_signet', kind: 'chest', x: 177 * ts, y: 9 * ts, itemId: 'skyroot_signet', label: 'Skyroot Relic Coffer' },
    { id: 'chest_relic', kind: 'chest', x: (O + 44) * ts, y: 9 * ts, itemId: 'sunlit_relic', label: 'Relic Coffer' },
    { id: 'lore_2', kind: 'lore', x: (O + 48) * ts, y: 9 * ts, itemId: 'lore_belltower', label: 'Belfry Parchment' },

    // Training Yard, North Gate Archway, Square, Herbalist, Blacksmith, Well Tunnel, Elder's Hall, Ruined Chapel
    { id: 'shortcut_lever', kind: 'lever', x: (O + 68) * ts, y: 22 * ts, label: 'Iron Gate Lever' },
    { id: 'village_yard_bell', kind: 'sparring_bell', x: (O + 72) * ts, y: 22 * ts, label: 'Village Training Post Bell' },
    { id: 'anchor_training_yard', kind: 'spirit_anchor', x: (O + 73) * ts, y: 13 * ts, label: 'Training Yard Practice Anchor' },
    {
      id: 'village_north_gate_portal',
      kind: 'portal',
      x: (O + 81) * ts,
      y: 22 * ts,
      label: 'Northern Gate to Whispering Forest',
      portalTargetX: 652 * ts,
      portalTargetY: 22 * ts - 44,
      portalHint: 'Enter Whispering Forest (Northern Gate)',
    },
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

    // Ashen Outskirts props (+ Retrofitted Outskirts Grapple Switch & Anchor)
    { id: 'brazier_burning_homes', kind: 'brazier', x: 315 * ts, y: 15 * ts, label: 'Outskirts Beacon Brazier' },
    { id: 'npc_villager_bran', kind: 'npc', x: 342 * ts, y: 22 * ts, label: 'Trapped Villager Bran' },
    { id: 'anchor_market_1', kind: 'spirit_anchor', x: 376 * ts, y: 9 * ts, label: 'Market Bell Spirit Anchor' },
    { id: 'chest_market_crest', kind: 'chest', x: 375 * ts, y: 12 * ts, itemId: 'ember_talisman', label: 'Market Rooftop Coffer' },
    { id: 'lore_market_prop', kind: 'lore', x: 378 * ts, y: 12 * ts, itemId: 'lore_market', label: 'Market Bell Scroll' },
    { id: 'npc_villager_lyra', kind: 'npc', x: 396 * ts, y: 22 * ts, label: 'Apprentice Lyra' },
    { id: 'graveyard_shrine', kind: 'shrine', x: 411 * ts, y: 22 * ts, label: 'Graveyard Save Shrine' },

    // Warden's Crypt props
    { id: 'crypt_rune_1', kind: 'rune_pedestal', x: 509 * ts, y: 23 * ts, label: 'Seal Rune I' },
    { id: 'crypt_rune_2', kind: 'rune_pedestal', x: 519 * ts, y: 14 * ts, label: 'Seal Rune II' },
    { id: 'crypt_rune_3', kind: 'rune_pedestal', x: 527 * ts, y: 18 * ts, label: 'Seal Rune III' },
    { id: 'crypt_shrine', kind: 'shrine', x: 537 * ts, y: 24 * ts, label: 'Crypt Antechamber Shrine' },

    // Sanctum Threshold Return Corridor props (NO forest enemies or collectibles)
    { id: 'anchor_threshold_tease', kind: 'spirit_anchor', x: 632 * ts, y: 12 * ts, label: 'Ancient Canopy Anchor (Sealed)' },
    {
      id: 'threshold_return_portal',
      kind: 'portal',
      x: 642 * ts,
      y: 22 * ts,
      label: 'Return Archway to Ashen Village North Gate',
      portalTargetX: (O + 81) * ts,
      portalTargetY: 22 * ts - 44,
      portalHint: 'Return to Ashen Village North Gate',
    },

    // Whispering Forest: Misty Canopy Trail (648..692)
    {
      id: 'forest_entry_gate',
      kind: 'portal',
      x: 650 * ts,
      y: 22 * ts,
      label: 'Path Back to Ashen Village North Gate',
      portalTargetX: (O + 81) * ts,
      portalTargetY: 22 * ts - 44,
      portalHint: 'Return to Ashen Village Square',
    },
    { id: 'chest_briarthorn', kind: 'chest', x: 685 * ts, y: 13 * ts, itemId: 'briarthorn_sabre', label: 'Briarthorn Cache' },

    // Whispering Forest: Moonpool Hollow (692..736)
    { id: 'lore_moonpool_prop', kind: 'lore', x: 700 * ts, y: 16 * ts, itemId: 'lore_moonpool', label: 'Moonpool Scroll' },
    { id: 'npc_wren', kind: 'npc', x: 707 * ts, y: 21 * ts, label: 'Wanderer Wren' },
    { id: 'moonpool_shrine', kind: 'shrine', x: 724 * ts, y: 22 * ts, label: 'Moonpool Save Shrine' },
    { id: 'glowcap_1', kind: 'glowcap', x: 729 * ts, y: 15 * ts, label: 'Blighted Glowcap' },

    // Whispering Forest: Blighted Mire (736..788)
    { id: 'antidote_cache_1', kind: 'antidote_cache', x: 741 * ts, y: 19 * ts, label: 'Pure Antidote Herb Cache' },
    { id: 'chest_glowcap_charm', kind: 'chest', x: 755 * ts, y: 13 * ts, itemId: 'glowcap_charm', label: 'Spore Shrine Coffer' },
    { id: 'glowcap_2', kind: 'glowcap', x: 782 * ts, y: 15 * ts, label: 'Blighted Glowcap' },

    // Whispering Forest: Sunless Thicket (788..838)
    { id: 'secret_bark_wall', kind: 'bark_wall', x: SECRET_BARK_WALL_COL * ts + 16, y: 22 * ts, label: 'Festering Bark Wall' },
    { id: 'chest_sylvan_fang', kind: 'chest', x: 834 * ts, y: 22 * ts, itemId: 'sylvan_fang', label: 'Heartwood Relic Chest' },
    { id: 'totem_1', kind: 'totem', x: 836 * ts, y: 22 * ts, label: 'Silent Forest Totem I' },

    // Whispering Forest: Elder Grove Lookout (838..878)
    { id: 'antidote_cache_2', kind: 'antidote_cache', x: 842 * ts, y: 22 * ts, label: 'Grove Herb Satchel' },
    { id: 'npc_veyra', kind: 'npc', x: 846 * ts, y: 22 * ts, label: 'Ranger Veyra' },
    { id: 'lore_elder_grove_prop', kind: 'lore', x: 851 * ts, y: 16 * ts, itemId: 'lore_elder_grove', label: 'Elder Grove Scroll' },
    { id: 'totem_2', kind: 'totem', x: 854 * ts, y: 22 * ts, label: 'Silent Forest Totem II' },
    { id: 'glowcap_3', kind: 'glowcap', x: 862 * ts, y: 14 * ts, label: 'Blighted Glowcap' },
    { id: 'sealed_sky_arch', kind: 'sealed_arch', x: 871 * ts, y: 11 * ts, label: 'Sealed Sky-Archway' },

    // Whispering Forest: Anchor Grotto (918..948) — Safe 3-Touch Spirit Grapple Training
    { id: 'anchor_grotto_1', kind: 'spirit_anchor', x: 924 * ts, y: 17 * ts, label: 'Practice Anchor I' },
    { id: 'anchor_grotto_2', kind: 'spirit_anchor', x: 932 * ts, y: 14 * ts, label: 'Practice Anchor II' },
    { id: 'anchor_grotto_exit', kind: 'spirit_anchor', x: 941 * ts, y: 13 * ts, label: 'Anchor Grotto Exit Anchor' },

    // Whispering Forest: Canopy Grapple Ascent (948..980)
    { id: 'anchor_canopy_1', kind: 'spirit_anchor', x: 954 * ts, y: 12 * ts, label: 'Canopy Silk Anchor I' },
    { id: 'lore_canopy_prop', kind: 'lore', x: 961 * ts, y: 12 * ts, itemId: 'lore_canopy', label: 'Heart-Root Scroll' },
    { id: 'anchor_canopy_2', kind: 'spirit_anchor', x: 965 * ts, y: 8 * ts, label: 'Canopy Silk Anchor II' },
    { id: 'totem_3', kind: 'totem', x: 966 * ts, y: 22 * ts, label: 'Silent Forest Totem III' },
    { id: 'chest_mossguard', kind: 'chest', x: 970 * ts, y: 10 * ts, itemId: 'mossguard_mantle', label: 'Canopy Mantle Chest' },
    { id: 'forest_shortcut_lever', kind: 'lever', x: 974 * ts, y: 10 * ts, label: 'Village Shortcut Canopy Lever' },
    {
      id: 'forest_shortcut_portal',
      kind: 'portal',
      x: 975 * ts,
      y: 22 * ts,
      label: 'Canopy Shortcut Gate to Ashen Village',
      portalTargetX: (O + 78) * ts,
      portalTargetY: 22 * ts - 44,
      portalHint: 'Take Forest Shortcut back to Ashen Village',
    },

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
    { id: 't18', kind: 'torch', x: 626 * ts, y: 23 * ts },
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

    // Ashen Village Courtyard, Belltower, Training Yard (with Mercy Practice Dummy), Tunnel
    { id: 'hollow_1', type: 'hollow', x: (O + 24) * ts, y: 22 * ts - 40, patrolMinX: (O + 22) * ts, patrolMaxX: (O + 29) * ts },
    { id: 'hollow_2', type: 'hollow', x: (O + 34) * ts, y: 22 * ts - 40, patrolMinX: (O + 30) * ts, patrolMaxX: (O + 38) * ts },
    { id: 'archer_1', type: 'archer', x: (O + 47) * ts, y: 15 * ts - 40, patrolMinX: (O + 45) * ts, patrolMaxX: (O + 49) * ts },
    { id: 'shield_1', type: 'shieldbearer', x: (O + 59) * ts, y: 22 * ts - 44, patrolMinX: (O + 57) * ts, patrolMaxX: (O + 63) * ts },
    { id: 'village_dummy', type: 'dummy', x: (O + 75) * ts, y: 22 * ts - 44, patrolMinX: (O + 75) * ts, patrolMaxX: (O + 75) * ts, customHp: 420, customName: 'Village Training Post' },
    { id: 'village_mercy_dummy', type: 'dummy', x: (O + 78) * ts, y: 22 * ts - 44, patrolMinX: (O + 78) * ts, patrolMaxX: (O + 78) * ts, customHp: 120, customName: 'Mercy Practice Dummy' },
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
    { id: 'boss_vaelkor', type: 'boss', x: 602 * ts, y: 24 * ts - 68, patrolMinX: 577 * ts, patrolMaxX: 615 * ts, customHp: 640, customName: 'Vaelkor, Herald of Ash' },

    // Whispering Forest: Misty Canopy Trail (648..692)
    { id: 'forest_stalker_1', type: 'forest_stalker', x: 668 * ts, y: 22 * ts - 40, patrolMinX: 660 * ts, patrolMaxX: 675 * ts },
    { id: 'forest_stalker_2', type: 'forest_stalker', x: 682 * ts, y: 22 * ts - 40, patrolMinX: 676 * ts, patrolMaxX: 690 * ts },

    // Whispering Forest: Moonpool Hollow (692..736)
    { id: 'forest_wraith_1', type: 'vine_wraith', x: 716 * ts, y: 16 * ts - 42, patrolMinX: 706 * ts, patrolMaxX: 726 * ts },

    // Whispering Forest: Blighted Mire (736..788)
    { id: 'forest_spore_1', type: 'sporecaster', x: 751 * ts, y: 22 * ts - 42, patrolMinX: 749 * ts, patrolMaxX: 754 * ts },
    { id: 'forest_sentinel_1', type: 'thorn_sentinel', x: 768 * ts, y: 22 * ts - 46, patrolMinX: 764 * ts, patrolMaxX: 773 * ts },
    { id: 'forest_spore_2', type: 'sporecaster', x: 782 * ts, y: 22 * ts - 42, patrolMinX: 780 * ts, patrolMaxX: 786 * ts },

    // Whispering Forest: Sunless Thicket (788..838)
    { id: 'forest_stalker_3', type: 'forest_stalker', x: 800 * ts, y: 22 * ts - 40, patrolMinX: 793 * ts, patrolMaxX: 808 * ts },
    { id: 'forest_sentinel_2', type: 'thorn_sentinel', x: 815 * ts, y: 22 * ts - 46, patrolMinX: 810 * ts, patrolMaxX: 822 * ts },
    { id: 'forest_root_horror', type: 'root_horror', x: 831 * ts, y: 22 * ts - 54, patrolMinX: 826 * ts, patrolMaxX: 836 * ts, customHp: 240, customName: 'Sunless Root Horror' },

    // Whispering Forest: Elder Grove Lookout (838..878)
    { id: 'forest_wraith_2', type: 'vine_wraith', x: 861 * ts, y: 16 * ts - 42, patrolMinX: 853 * ts, patrolMaxX: 870 * ts },

    // Whispering Forest: Heart-Root Arena (878..918) — Rootbound Saint Mini-Boss
    { id: 'boss_root_saint', type: 'root_saint', x: 901 * ts, y: 23 * ts - 62, patrolMinX: 881 * ts, patrolMaxX: 915 * ts, customHp: 520, customName: 'The Rootbound Saint' },

    // Whispering Forest: Canopy Grapple Ascent (948..980)
    { id: 'forest_spore_3', type: 'sporecaster', x: 958 * ts, y: 22 * ts - 42, patrolMinX: 952 * ts, patrolMaxX: 964 * ts },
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

