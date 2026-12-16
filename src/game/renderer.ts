import {
  AWAKENING_LEVER_GATE_COL,
  CRYPT_GATE_COL,
  CRYPT_PUZZLE_GATE_COL,
  SANCTUM_GATE_COL,
  SHORTCUT_GATE_COL,
  TUNNEL_SECRET_WALL_COL,
  VILLAGE_OFFSET_X,
  getRoomAtTile,
} from './levelData';
import type { EnemySim, PlayerSim, SpiritRealmSim, WorldRenderState } from './simTypes';

const CHUNK_TILES = 64;

export class GameRenderer {
  private ambientDust: { x: number; y: number; r: number; speed: number; alpha: number }[] = [];
  private cachedSkyKey = '';
  private cachedSkyGrad: CanvasGradient | null = null;
  private cachedFogGrad: CanvasGradient | null = null;
  private tileChunks: Map<number, HTMLCanvasElement> = new Map();
  private tileCacheKey = '';

  constructor() {
    for (let i = 0; i < 48; i++) {
      this.ambientDust.push({
        x: Math.random() * 1600,
        y: Math.random() * 900,
        r: 1 + Math.random() * 2.2,
        speed: 12 + Math.random() * 24,
        alpha: 0.15 + Math.random() * 0.4,
      });
    }
  }

  private getTileChunk(state: WorldRenderState, chunkIdx: number): HTMLCanvasElement {
    const key = [
      `${state.map.width}x${state.map.height}`,
      state.shortcutOpen ? '1' : '0',
      state.awakeningGateOpen ? '1' : '0',
      state.tunnelWallBroken ? '1' : '0',
      state.hasCryptKey ? '1' : '0',
      state.cryptPuzzleSolved ? '1' : '0',
      state.sanctumGateOpen ? '1' : '0',
    ].join(':');

    if (this.tileCacheKey !== key) {
      this.tileChunks.clear();
      this.tileCacheKey = key;
    }

    const cached = this.tileChunks.get(chunkIdx);
    if (cached) return cached;

    const { map } = state;
    const ts = map.tileSize;
    const startTx = chunkIdx * CHUNK_TILES;
    const endTx = Math.min(map.width, startTx + CHUNK_TILES);
    const chunkW = Math.max(1, endTx - startTx) * ts;

    const canvas = document.createElement('canvas');
    canvas.width = chunkW;
    canvas.height = map.height * ts;
    const tctx = canvas.getContext('2d');
    if (!tctx) return canvas;

    // Background temple, hall, chapel, crypt & sanctum pillars baked into terrain cache
    const O = VILLAGE_OFFSET_X;
    const pillarCols = [
      4,
      10,
      56,
      69,
      82,
      95,
      103,
      113,
      130,
      140,
      O + 84,
      O + 92,
      O + 100,
      O + 111,
      O + 120,
      O + 126,
      281,
      290,
      468,
      484,
      502,
      514,
      526,
      542,
      558,
      568,
      582,
      594,
      606,
      615,
    ];
    for (const col of pillarCols) {
      if (col < startTx - 2 || col >= endTx + 2) continue;
      const px = (col - startTx) * ts;
      tctx.fillStyle = '#181a22';
      tctx.fillRect(px, 6 * ts, ts * 1.1, 18 * ts);
      tctx.fillStyle = '#242733';
      tctx.fillRect(px + 3, 6 * ts, 6, 18 * ts);
    }

    for (let ty = 0; ty < map.height; ty++) {
      for (let tx = startTx; tx < endTx; tx++) {
        if (state.shortcutOpen && tx === SHORTCUT_GATE_COL && ty >= 16 && ty <= 21) continue;
        if (state.awakeningGateOpen && tx === AWAKENING_LEVER_GATE_COL && ty >= 16 && ty <= 21)
          continue;
        if (state.tunnelWallBroken && tx === TUNNEL_SECRET_WALL_COL && ty >= 27 && ty <= 30)
          continue;
        if (state.hasCryptKey && tx === CRYPT_GATE_COL && ty >= 16 && ty <= 22) continue;
        if (state.cryptPuzzleSolved && tx === CRYPT_PUZZLE_GATE_COL && ty >= 16 && ty <= 22)
          continue;
        if (state.sanctumGateOpen && tx === SANCTUM_GATE_COL && ty >= 18 && ty <= 23) continue;

        const tile = map.tiles[ty * map.width + tx];
        if (tile === 0 || tile === 4) continue;

        const px = (tx - startTx) * ts;
        const py = ty * ts;
        const aboveTy = ty - 1;
        const rawAbove = ty > 0 ? map.tiles[aboveTy * map.width + tx] : 1;
        const aboveIsOpenedGate =
          (state.shortcutOpen && tx === SHORTCUT_GATE_COL && aboveTy >= 16 && aboveTy <= 21) ||
          (state.awakeningGateOpen &&
            tx === AWAKENING_LEVER_GATE_COL &&
            aboveTy >= 16 &&
            aboveTy <= 21) ||
          (state.tunnelWallBroken &&
            tx === TUNNEL_SECRET_WALL_COL &&
            aboveTy >= 27 &&
            aboveTy <= 30) ||
          (state.hasCryptKey && tx === CRYPT_GATE_COL && aboveTy >= 16 && aboveTy <= 22) ||
          (state.cryptPuzzleSolved &&
            tx === CRYPT_PUZZLE_GATE_COL &&
            aboveTy >= 16 &&
            aboveTy <= 22) ||
          (state.sanctumGateOpen && tx === SANCTUM_GATE_COL && aboveTy >= 18 && aboveTy <= 23);
        const above = aboveIsOpenedGate ? 0 : rawAbove;

        if (tile === 1) {
          tctx.fillStyle = '#1f222b';
          tctx.fillRect(px, py, ts, ts);
          tctx.fillStyle = '#292d38';
          tctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);
          tctx.fillStyle = '#181a21';
          tctx.fillRect(px, py + 15, ts, 2);
          if ((tx + ty) % 2 === 0) {
            tctx.fillRect(px + 15, py, 2, 16);
          } else {
            tctx.fillRect(px + 7, py + 16, 2, 16);
          }
          if (above === 0) {
            tctx.fillStyle = '#474c5c';
            tctx.fillRect(px, py, ts, 4);
            tctx.fillStyle = '#5c5548';
            if ((tx * 7) % 3 === 0) tctx.fillRect(px + 4, py, 10, 3);
          }
        } else if (tile === 3) {
          const isGate =
            tx === SHORTCUT_GATE_COL ||
            tx === AWAKENING_LEVER_GATE_COL ||
            tx === CRYPT_GATE_COL ||
            tx === CRYPT_PUZZLE_GATE_COL ||
            tx === SANCTUM_GATE_COL ||
            tx === TUNNEL_SECRET_WALL_COL;
          tctx.fillStyle = isGate ? '#3b2e26' : '#26242c';
          tctx.fillRect(px, py, ts, ts);
          tctx.fillStyle = isGate ? '#594132' : '#33313b';
          tctx.fillRect(px + 2, py + 2, ts - 4, ts - 4);
          tctx.fillStyle = '#16141a';
          tctx.fillRect(px, py + 15, ts, 2);
          if (isGate) {
            tctx.fillStyle = '#92400e';
            tctx.fillRect(px + 12, py + 4, 8, ts - 8);
          }
        } else if (tile === 2) {
          tctx.fillStyle = '#4a3525';
          tctx.fillRect(px, py, ts, 9);
          tctx.fillStyle = '#6e4e35';
          tctx.fillRect(px, py, ts, 3);
          tctx.fillStyle = '#2a1d14';
          tctx.fillRect(px + 4, py + 9, 4, 4);
          tctx.fillRect(px + ts - 8, py + 9, 4, 4);
        }
      }
    }

    this.tileChunks.set(chunkIdx, canvas);
    return canvas;
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    state: WorldRenderState
  ): void {
    const camX = Math.round(state.cameraX + state.shakeX);
    const camY = Math.round(state.cameraY + state.shakeY);

    const playerTx = Math.floor((state.player.x + state.player.w * 0.5) / state.map.tileSize);
    const playerTy = Math.floor((state.player.y + state.player.h * 0.5) / state.map.tileSize);
    const room = getRoomAtTile(playerTx, playerTy);

    // 1. Sky & Parallax Ruin Backdrop
    this.drawBackdrop(ctx, viewW, viewH, camX, state.time, room.id);

    ctx.save();
    ctx.translate(-camX, -camY);

    // 2. Chunk-Cached Tilemap + Pillars
    const ts = state.map.tileSize;
    const chunkPx = CHUNK_TILES * ts;
    const firstChunk = Math.max(0, Math.floor(camX / chunkPx));
    const lastChunk = Math.min(
      Math.floor((state.map.width - 1) / CHUNK_TILES),
      Math.floor((camX + viewW) / chunkPx)
    );
    for (let c = firstChunk; c <= lastChunk; c++) {
      const chunkCanvas = this.getTileChunk(state, c);
      const chunkWorldX = c * chunkPx;
      const sy = Math.max(0, camY);
      const sh = Math.min(viewH + 2, chunkCanvas.height - sy);
      if (sh > 0) {
        ctx.drawImage(
          chunkCanvas,
          0,
          sy,
          chunkCanvas.width,
          sh,
          chunkWorldX,
          sy,
          chunkCanvas.width,
          sh
        );
      }
    }

    // 3. Dynamic Runes, Gates, Crypt Traps, Hazard Vents & Dropped Ash Shards
    this.drawDynamicTiles(ctx, camX, viewW, state);

    // 4. World Props (Shrines, NPCs, Braziers, Runes, Chests, Levers, Arrows)
    this.drawProps(ctx, camX, viewW, state);

    // 5. Hazard Waves
    this.drawHazardWaves(ctx, state);

    // 6. Enemies
    for (const enemy of state.enemies) {
      if (enemy.x + enemy.w < camX - 120 || enemy.x > camX + viewW + 120) continue;
      this.drawEnemy(ctx, enemy, state.time, state.lockOnTargetId === enemy.id);
    }

    // 7. Player Afterimages & Protagonist
    this.drawPlayer(ctx, state.player, state);

    // 8. Projectiles
    this.drawProjectiles(ctx, state);

    // 9. Pooled Particles
    this.drawParticles(ctx, state);

    // 10. Floating Damage Numbers
    this.drawFloatingNumbers(ctx, state);

    ctx.restore();

    // 11. Screen-space mist, drifting ash & Awakening intro / low-HP vignette
    this.drawAtmosphereOverlay(ctx, viewW, viewH, state);

    // 12. Spirit Realm Bullet-Hell Arena Overlay (Vaelkor Phase 3 & Chapel Trial)
    if (state.spiritRealm?.active) {
      this.drawSpiritRealm(ctx, viewW, viewH, state.spiritRealm, state.time);
    }
  }

  private drawBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    camX: number,
    time: number,
    roomId: string
  ): void {
    const key = `${w}x${h}:${roomId}`;
    if (key !== this.cachedSkyKey || !this.cachedSkyGrad || !this.cachedFogGrad) {
      this.cachedSkyKey = key;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      if (roomId === 'sanctum') {
        grad.addColorStop(0, '#0c0910');
        grad.addColorStop(0.55, '#22141c');
        grad.addColorStop(1, '#33191c');
      } else if (roomId === 'burning_homes' || roomId === 'collapsed_market') {
        grad.addColorStop(0, '#160d10');
        grad.addColorStop(0.55, '#331917');
        grad.addColorStop(1, '#472419');
      } else if (roomId === 'ashen_graveyard') {
        grad.addColorStop(0, '#0d131b');
        grad.addColorStop(0.55, '#192532');
        grad.addColorStop(1, '#27313d');
      } else if (roomId === 'crypt' || roomId === 'crypt_corridors') {
        grad.addColorStop(0, '#080a12');
        grad.addColorStop(0.6, '#131826');
        grad.addColorStop(1, '#1e2230');
      } else if (roomId === 'underground_tunnel') {
        grad.addColorStop(0, '#07080d');
        grad.addColorStop(0.6, '#10141e');
        grad.addColorStop(1, '#181b26');
      } else if (roomId === 'ruined_chapel') {
        grad.addColorStop(0, '#0e0d1c');
        grad.addColorStop(0.55, '#1f1c36');
        grad.addColorStop(1, '#2b243c');
      } else {
        grad.addColorStop(0, '#0d111c');
        grad.addColorStop(0.55, '#1b2333');
        grad.addColorStop(1, '#2a2634');
      }
      this.cachedSkyGrad = grad;

      const fogGrad = ctx.createLinearGradient(0, h * 0.56, 0, h);
      fogGrad.addColorStop(0, 'rgba(38, 45, 62, 0)');
      fogGrad.addColorStop(
        1,
        roomId === 'burning_homes' ? 'rgba(62, 30, 24, 0.55)' : 'rgba(30, 34, 46, 0.58)'
      );
      this.cachedFogGrad = fogGrad;
    }

    ctx.fillStyle = this.cachedSkyGrad;
    ctx.fillRect(0, 0, w, h);

    const isUnderground =
      roomId === 'crypt' || roomId === 'crypt_corridors' || roomId === 'underground_tunnel';

    // Crescent pale moon (surface areas only)
    if (!isUnderground) {
      const moonX = w * 0.78 - camX * 0.018;
      const moonY = h * 0.18;
      for (const [rad, alpha] of [
        [115, 0.03],
        [82, 0.04],
        [56, 0.06],
        [38, 0.09],
      ] as const) {
        ctx.fillStyle =
          roomId === 'burning_homes'
            ? `rgba(251, 146, 60, ${alpha})`
            : `rgba(235, 224, 198, ${alpha})`;
        ctx.beginPath();
        ctx.arc(moonX, moonY, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = roomId === 'burning_homes' ? '#fed7aa' : '#efe6cf';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = roomId === 'sanctum' ? '#130c14' : '#111623';
      ctx.beginPath();
      ctx.arc(moonX + 10, moonY - 5, 23, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax Layer 1: Distant mountain / cavern silhouettes
    ctx.fillStyle = isUnderground ? '#0d1018' : '#141a27';
    const p1 = -(camX * 0.08) % 420;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = p1 - 420; x <= w + 420; x += 140) {
      ctx.lineTo(x, h * 0.56);
      ctx.lineTo(x + 70, h * 0.36 + Math.sin(x * 0.01) * 28);
      ctx.lineTo(x + 140, h * 0.52);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Parallax Layer 2: Distant ruined arches / rooftops
    ctx.fillStyle = isUnderground ? '#121622' : '#1a2130';
    const p2 = -(camX * 0.18) % 320;
    for (let x = p2 - 320; x <= w + 320; x += 320) {
      ctx.fillRect(x + 20, h * 0.46, 24, h * 0.54);
      ctx.fillRect(x + 150, h * 0.44, 24, h * 0.56);
      ctx.fillRect(x + 16, h * 0.44, 162, 18);
      ctx.fillStyle = '#222a3b';
      ctx.fillRect(x + 210, h * 0.58, 16, h * 0.42);
      ctx.fillStyle = isUnderground ? '#121622' : '#1a2130';
    }

    // Parallax Layer 3: Fog & dead branches / crypt stalagmites
    ctx.fillStyle = this.cachedFogGrad;
    ctx.fillRect(0, h * 0.56, w, h * 0.44);

    if (!isUnderground) {
      ctx.fillStyle = '#111520';
      const p3 = -(camX * 0.32) % 260;
      for (let x = p3 - 260; x <= w + 260; x += 260) {
        const sway = Math.sin(time * 0.7 + x) * 2;
        ctx.fillRect(x + 80, h * 0.54, 10, h * 0.46);
        ctx.beginPath();
        ctx.moveTo(x + 85, h * 0.62);
        ctx.lineTo(x + 55 + sway, h * 0.52);
        ctx.lineTo(x + 62 + sway, h * 0.52);
        ctx.lineTo(x + 87, h * 0.6);
        ctx.fill();
      }
    }
  }

  private drawDynamicTiles(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewW: number,
    state: WorldRenderState
  ): void {
    const ts = state.map.tileSize;

    // Glowing runes on Awakening, Chapel, Crypt & Sanctum pillars
    for (const col of [4, 10, 281, 290, 542, 558, 568, 582, 594, 606, 615]) {
      const px = col * ts;
      if (px < camX - 40 || px > camX + viewW + 40) continue;
      const pulse = 0.45 + 0.35 * Math.sin(state.time * 2.5 + col);
      ctx.fillStyle =
        col < 300 ? `rgba(56, 189, 248, ${pulse})` : `rgba(245, 158, 11, ${pulse})`;
      ctx.fillRect(px + 12, 14 * ts, 8, 22);
      ctx.fillRect(px + 8, 14 * ts + 8, 16, 4);
    }

    // Collapsing passage falling ash slab (cols 44..45)
    const collapseX = 44 * ts;
    if (collapseX >= camX - 120 && collapseX <= camX + viewW + 120) {
      const dropH = state.collapsingDoorDrop * 2.2 * ts;
      ctx.fillStyle = '#3b2e26';
      ctx.fillRect(collapseX, 10 * ts, 2 * ts, Math.max(8, dropH));
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(collapseX + 4, 10 * ts + Math.max(4, dropH - 4), 2 * ts - 8, 3);
    }

    // Tutorial rune barriers
    for (const col of state.closedTutorialBarrierCols) {
      const bx = col * ts;
      if (bx < camX - 60 || bx > camX + viewW + 60) continue;
      const pulse = 0.48 + 0.28 * Math.sin(state.time * 5.2 + col);
      ctx.fillStyle = `rgba(245, 158, 11, ${pulse * 0.42})`;
      ctx.fillRect(bx + 10, 16 * ts, 12, 6 * ts);
      ctx.fillStyle = `rgba(253, 224, 71, ${pulse})`;
      ctx.fillRect(bx + 14, 16 * ts, 4, 6 * ts);
    }

    // Spirit Grate window (col 85, rows 17..21)
    const grateX = 85 * ts;
    if (grateX >= camX - 60 && grateX <= camX + viewW + 60) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.fillRect(grateX + 12, 17 * ts, 8, 5 * ts);
      for (let r = 17; r < 22; r++) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(grateX + 10, r * ts + 6, 12, 2);
      }
    }

    // Ember hazard vents in Burning Homes, Crypt Corridors & Sanctum
    const emberHazardCols: [number, number][] = [
      [305, 22],
      [306, 22],
      [324, 22],
      [325, 22],
      [326, 22],
      [481, 23],
      [482, 23],
      [579, 24],
      [613, 24],
    ];
    for (const [col, row] of emberHazardCols) {
      const px = col * ts;
      if (px < camX - 40 || px > camX + viewW + 40) continue;
      const py = row * ts;
      ctx.fillStyle = '#2b1816';
      ctx.fillRect(px, py, ts, ts);
      const flicker = 0.65 + 0.35 * Math.sin(state.time * 9 + col);
      ctx.fillStyle = `rgba(239, 68, 68, ${flicker})`;
      ctx.fillRect(px + 3, py, ts - 6, 8);
      ctx.fillStyle = `rgba(251, 191, 36, ${flicker})`;
      ctx.fillRect(px + 8, py, ts - 16, 4);
    }

    // Crypt Traps (periodic ember jets & wall dart launchers)
    for (const trap of state.cryptTraps) {
      if (trap.x < camX - 80 || trap.x > camX + viewW + 80) continue;
      const telegraph = trap.timer > trap.period - 0.55;
      ctx.fillStyle = '#27272a';
      ctx.fillRect(trap.x - 10, trap.y - 16, 20, 16);
      ctx.fillStyle =
        trap.activeFlashTimer > 0 ? '#ef4444' : telegraph ? '#fbbf24' : '#52525b';
      ctx.beginPath();
      ctx.arc(trap.x, trap.y - 8, 5, 0, Math.PI * 2);
      ctx.fill();

      if (trap.kind === 'ember_jet' && trap.activeFlashTimer > 0) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
        ctx.fillRect(trap.x - 9, trap.y - 86, 18, 74);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
        ctx.fillRect(trap.x - 4, trap.y - 78, 8, 66);
      }
    }

    // Crypt Key Gate seal glow
    if (!state.hasCryptKey) {
      const gx = CRYPT_GATE_COL * ts;
      if (gx >= camX - 60 && gx <= camX + viewW + 60) {
        const pulse = 0.45 + 0.25 * Math.sin(state.time * 4);
        ctx.fillStyle = `rgba(217, 119, 6, ${pulse})`;
        ctx.fillRect(gx + 10, 16 * ts, 12, 7 * ts);
      }
    }

    // Crypt 3-Rune Puzzle Gate glow
    if (!state.cryptPuzzleSolved) {
      const gx = CRYPT_PUZZLE_GATE_COL * ts;
      if (gx >= camX - 60 && gx <= camX + viewW + 60) {
        const pulse = 0.5 + 0.3 * Math.sin(state.time * 5);
        ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.7})`;
        ctx.fillRect(gx + 10, 16 * ts, 12, 7 * ts);
      }
    }

    // Sanctum barrier if sealed or fighting Vaelkor
    if (!state.sanctumGateOpen || state.bossArenaActive) {
      const gx = SANCTUM_GATE_COL * ts;
      if (gx >= camX - 60 && gx <= camX + viewW + 60) {
        const pulse = 0.45 + 0.25 * Math.sin(state.time * 5);
        ctx.fillStyle = state.bossArenaActive
          ? `rgba(220, 38, 38, ${pulse})`
          : `rgba(245, 158, 11, ${pulse * 0.75})`;
        ctx.fillRect(gx + 8, 18 * ts, 16, 6 * ts);
      }
    }

    // Dropped Ash Shards Spirit Remnant beacon
    if (state.droppedShards) {
      const dx = state.droppedShards.x;
      const dy = state.droppedShards.y - 24;
      if (dx >= camX - 100 && dx <= camX + viewW + 100) {
        const bob = Math.sin(state.time * 3.4) * 5;
        const glow = 0.22 + 0.14 * Math.sin(state.time * 5);
        ctx.fillStyle = `rgba(56, 189, 248, ${glow})`;
        ctx.beginPath();
        ctx.arc(dx, dy + bob, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(dx, dy - 14 + bob);
        ctx.lineTo(dx + 10, dy + bob);
        ctx.lineTo(dx, dy + 14 + bob);
        ctx.lineTo(dx - 10, dy + bob);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${state.droppedShards.amount}`, dx, dy - 18 + bob);
      }
    }
  }

  private drawProps(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewW: number,
    state: WorldRenderState
  ): void {
    const t = state.time;

    for (const prop of state.props) {
      if (prop.x < camX - 160 || prop.x > camX + viewW + 160) continue;

      if (state.highlightedPropId === prop.id) {
        const ringPulse = 0.55 + 0.35 * Math.sin(t * 5);
        ctx.strokeStyle = `rgba(251, 191, 36, ${ringPulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 26, 28 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (prop.kind === 'torch') {
        ctx.fillStyle = '#4a453f';
        ctx.fillRect(prop.x - 3, prop.y - 54, 6, 22);
        const f = 1 + Math.sin(t * 14 + prop.x) * 0.14;
        for (const [rad, alpha] of [
          [82, 0.04],
          [56, 0.06],
          [34, 0.1],
          [18, 0.16],
        ] as const) {
          ctx.fillStyle = `rgba(245, 130, 42, ${alpha})`;
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 58, rad * f, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 58, 5 * f, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 57, 2.5 * f, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'brazier') {
        const lit = state.litBraziers.has(prop.id);
        ctx.fillStyle = '#292524';
        ctx.fillRect(prop.x - 14, prop.y - 18, 28, 18);
        ctx.fillStyle = '#57534e';
        ctx.fillRect(prop.x - 17, prop.y - 22, 34, 5);
        if (lit) {
          const f = 1 + Math.sin(t * 12 + prop.x) * 0.15;
          ctx.fillStyle = 'rgba(249, 115, 22, 0.25)';
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 34, 48 * f, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 30, 10 * f, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 28, 5 * f, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#78716c';
          ctx.fillRect(prop.x - 8, prop.y - 25, 16, 3);
        }
      } else if (prop.kind === 'rune_pedestal') {
        const lit = state.cryptRunesLit.has(prop.id);
        ctx.fillStyle = '#27272a';
        ctx.fillRect(prop.x - 10, prop.y - 34, 20, 34);
        ctx.fillStyle = lit ? '#38bdf8' : '#475569';
        const hover = lit ? Math.sin(t * 4) * 3 : 0;
        ctx.beginPath();
        ctx.moveTo(prop.x, prop.y - 52 + hover);
        ctx.lineTo(prop.x + 8, prop.y - 40 + hover);
        ctx.lineTo(prop.x, prop.y - 30 + hover);
        ctx.lineTo(prop.x - 8, prop.y - 40 + hover);
        ctx.closePath();
        ctx.fill();
        if (lit) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 40 + hover, 22, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (prop.kind === 'chapel_altar') {
        ctx.fillStyle = '#312e81';
        ctx.fillRect(prop.x - 24, prop.y - 18, 48, 18);
        ctx.fillStyle = '#475569';
        ctx.fillRect(prop.x - 28, prop.y - 22, 56, 5);
        const pulse = 0.65 + 0.3 * Math.sin(t * 3.5);
        ctx.strokeStyle = `rgba(125, 211, 252, ${pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 44, 14, 0, Math.PI * 2);
        ctx.stroke();
      } else if (prop.kind === 'arrow') {
        const glow = 0.55 + 0.35 * Math.sin(t * 4 + prop.x * 0.02);
        const bob = Math.sin(t * 3.5) * 3;
        ctx.strokeStyle = `rgba(251, 191, 36, ${glow})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (prop.dir === 'right') {
          ctx.moveTo(prop.x - 10 + bob, prop.y - 34);
          ctx.lineTo(prop.x + 2 + bob, prop.y - 24);
          ctx.lineTo(prop.x - 10 + bob, prop.y - 14);
        } else if (prop.dir === 'up') {
          ctx.moveTo(prop.x - 10, prop.y - 20 + bob);
          ctx.lineTo(prop.x, prop.y - 34 + bob);
          ctx.lineTo(prop.x + 10, prop.y - 20 + bob);
        } else {
          ctx.moveTo(prop.x - 14, prop.y - 10);
          ctx.lineTo(prop.x + 14, prop.y - 24);
          ctx.lineTo(prop.x - 14, prop.y - 38);
        }
        ctx.stroke();
      } else if (prop.kind === 'cracked_stone') {
        const isTunnelWall = prop.id === 'tunnel_cracked_wall';
        const isBroken = isTunnelWall ? state.tunnelWallBroken : state.crackedStoneBroken;
        if (!isBroken) {
          const h = isTunnelWall ? 4 * 32 : 6 * 32;
          ctx.fillStyle = '#33313b';
          ctx.fillRect(prop.x - 16, prop.y - h, 32, h);
          ctx.fillStyle = '#474352';
          ctx.fillRect(prop.x - 13, prop.y - h + 2, 26, h - 4);
          const crackGlow = 0.6 + 0.35 * Math.sin(t * 5);
          ctx.strokeStyle = `rgba(249, 115, 22, ${crackGlow})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(prop.x - 8, prop.y - h + 14);
          ctx.lineTo(prop.x + 4, prop.y - h * 0.65);
          ctx.lineTo(prop.x - 6, prop.y - h * 0.38);
          ctx.lineTo(prop.x + 7, prop.y - 16);
          ctx.stroke();
        }
      } else if (prop.kind === 'celestial_well') {
        const pulse = 0.7 + 0.25 * Math.sin(t * 4);
        ctx.fillStyle = `rgba(251, 191, 36, ${pulse * 0.18})`;
        ctx.fillRect(prop.x - 18, prop.y - 84, 36, 84);
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(prop.x - 18, prop.y - 10, 36, 10);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(prop.x - 10, prop.y - 13, 20, 3);
      } else if (prop.kind === 'sparring_bell') {
        ctx.fillStyle = '#57534e';
        ctx.fillRect(prop.x - 14, prop.y - 54, 4, 54);
        ctx.fillRect(prop.x - 14, prop.y - 54, 28, 4);
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(prop.x + 4, prop.y - 38, 9, Math.PI, 0);
        ctx.lineTo(prop.x + 15, prop.y - 26);
        ctx.lineTo(prop.x - 7, prop.y - 26);
        ctx.closePath();
        ctx.fill();
      } else if (prop.kind === 'shrine') {
        const pulse = 0.85 + 0.15 * Math.sin(t * 3);
        for (const [rad, alpha] of [
          [118, 0.04],
          [82, 0.06],
          [52, 0.11],
          [28, 0.18],
        ] as const) {
          ctx.fillStyle = `rgba(245, 158, 11, ${alpha})`;
          ctx.beginPath();
          ctx.arc(prop.x, prop.y - 48, rad * pulse, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#27272a';
        ctx.fillRect(prop.x - 24, prop.y - 10, 48, 10);
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(prop.x - 16, prop.y - 22, 32, 12);

        const floatY = prop.y - 52 + Math.sin(t * 2.6) * 5;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(prop.x, floatY - 16);
        ctx.lineTo(prop.x + 11, floatY);
        ctx.lineTo(prop.x, floatY + 16);
        ctx.lineTo(prop.x - 11, floatY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(prop.x, floatY - 9);
        ctx.lineTo(prop.x + 5, floatY);
        ctx.lineTo(prop.x, floatY + 9);
        ctx.lineTo(prop.x - 5, floatY);
        ctx.closePath();
        ctx.fill();
      } else if (prop.kind === 'npc') {
        const bob = Math.sin(t * 2) * 1.5;
        let robeColor = '#312e81';
        let accentColor = '#fbbf24';
        if (prop.id === 'npc_blacksmith') {
          robeColor = '#7c2d12';
          accentColor = '#94a3b8';
        } else if (prop.id === 'npc_herbalist') {
          robeColor = '#065f46';
          accentColor = '#34d399';
        } else if (prop.id.startsWith('npc_villager_')) {
          robeColor = '#475569';
          accentColor = '#fde68a';
        }
        ctx.fillStyle = robeColor;
        ctx.fillRect(prop.x - 10, prop.y - 34 + bob, 20, 34 - bob);
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 38 + bob, 8, 0, Math.PI * 2);
        ctx.fill();
        if (prop.id === 'npc_blacksmith') {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(prop.x + 11, prop.y - 32, 3, 28);
          ctx.fillStyle = accentColor;
          ctx.fillRect(prop.x + 7, prop.y - 36, 11, 6);
        } else {
          ctx.fillStyle = '#78350f';
          ctx.fillRect(prop.x + 12, prop.y - 46, 3, 46);
          ctx.fillStyle = accentColor;
          ctx.beginPath();
          ctx.arc(prop.x + 13.5, prop.y - 46, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (prop.kind === 'lever') {
        const open =
          prop.id === 'awakening_lever' ? state.awakeningGateOpen : state.shortcutOpen;
        ctx.fillStyle = '#3f3f46';
        ctx.fillRect(prop.x - 10, prop.y - 8, 20, 8);
        ctx.strokeStyle = open ? '#34d399' : '#f59e0b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(prop.x, prop.y - 6);
        ctx.lineTo(prop.x + (open ? 14 : -14), prop.y - 26);
        ctx.stroke();
      } else if (prop.kind === 'lore') {
        const picked = prop.itemId ? state.collectedItemIds.has(prop.itemId) : false;
        if (!picked) {
          const floatY = prop.y - 14 + Math.sin(t * 3.5) * 3;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
          ctx.beginPath();
          ctx.arc(prop.x, floatY, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#e7dec8';
          ctx.fillRect(prop.x - 6, floatY - 4, 12, 8);
          ctx.fillStyle = '#d97706';
          ctx.fillRect(prop.x - 2, floatY - 4, 4, 8);
        }
      } else if (prop.kind === 'chest') {
        const opened = prop.itemId ? state.collectedItemIds.has(prop.itemId) : false;
        ctx.fillStyle = '#5c3a21';
        ctx.fillRect(prop.x - 14, prop.y - 18, 28, 18);
        ctx.fillStyle = opened ? '#78716c' : '#fbbf24';
        ctx.fillRect(prop.x - 14, prop.y - 18, 28, 4);
        ctx.fillRect(prop.x - 3, prop.y - 14, 6, 6);
      } else if (prop.kind === 'statue') {
        ctx.fillStyle = '#333842';
        ctx.fillRect(prop.x - 16, prop.y - 14, 32, 14);
        ctx.fillRect(prop.x - 10, prop.y - 52, 20, 38);
        ctx.beginPath();
        ctx.arc(prop.x, prop.y - 58, 9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerSim, state: WorldRenderState): void {
    const char = state.character;

    for (const ghost of p.afterimages) {
      ctx.fillStyle = `rgba(251, 191, 36, ${ghost.alpha * 0.35})`;
      ctx.fillRect(ghost.x, ghost.y, p.w, p.h);
    }

    if (p.capePoints.length > 1) {
      ctx.beginPath();
      ctx.moveTo(p.capePoints[0].x, p.capePoints[0].y);
      for (let i = 1; i < p.capePoints.length; i++) {
        ctx.lineTo(p.capePoints[i].x, p.capePoints[i].y);
      }
      ctx.strokeStyle = p.hitFlashTimer > 0 ? '#ffffff' : char.cloakColor;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    const cx = p.x + p.w * 0.5;
    const bottomY = p.y + p.h;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(p.facing * p.scaleX, p.scaleY);

    const flash = p.hitFlashTimer > 0;
    const invulnFlicker = p.iframeTimer > 0 && Math.floor(state.time * 24) % 2 === 0;
    if (invulnFlicker && p.dashTimer <= 0) {
      ctx.globalAlpha = 0.55;
    }

    // Subtle sprint wind lines behind warrior
    if (p.isSprinting && Math.abs(p.vx) > 250) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-16, -28);
      ctx.lineTo(-28, -28);
      ctx.moveTo(-14, -18);
      ctx.lineTo(-25, -18);
      ctx.stroke();
    }

    const crouchOffset = p.crouching ? 10 : 0;
    const bob = p.grounded && Math.abs(p.vx) > 20 ? Math.sin(p.walkCycle * 0.16) * 2.5 : 0;

    // Legs
    const stride = p.grounded && Math.abs(p.vx) > 20 ? Math.sin(p.walkCycle * 0.16) * 6 : 0;
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.fillRect(-7 + stride, -14 + crouchOffset * 0.5, 5, 14 - crouchOffset * 0.5);
    ctx.fillRect(2 - stride, -14 + crouchOffset * 0.5, 5, 14 - crouchOffset * 0.5);

    // Torso armor
    ctx.fillStyle = flash ? '#ffffff' : char.armorTint;
    ctx.fillRect(-9, -32 + crouchOffset + bob, 18, 20 - crouchOffset * 0.5);
    // Cloak shoulder mantle
    ctx.fillStyle = flash ? '#ffffff' : char.cloakColor;
    ctx.fillRect(-10, -33 + crouchOffset + bob, 20, 7);

    // Head & Helm Style
    ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
    ctx.fillRect(-7, -43 + crouchOffset + bob, 14, 12);
    ctx.fillStyle = p.healFlashTimer > 0 ? '#34d399' : '#fbbf24';
    ctx.fillRect(1, -39 + crouchOffset + bob, 5, 3);

    if (char.helmStyle === 'hood') {
      ctx.fillStyle = flash ? '#ffffff' : char.cloakColor;
      ctx.beginPath();
      ctx.moveTo(-9, -32 + crouchOffset + bob);
      ctx.lineTo(-8, -45 + crouchOffset + bob);
      ctx.lineTo(7, -44 + crouchOffset + bob);
      ctx.lineTo(-1, -35 + crouchOffset + bob);
      ctx.closePath();
      ctx.fill();
    } else if (char.helmStyle === 'horned') {
      ctx.fillStyle = flash ? '#ffffff' : '#cbd5e1';
      ctx.fillRect(-8, -50 + crouchOffset + bob, 3, 8);
      ctx.fillRect(4, -50 + crouchOffset + bob, 3, 8);
    } else if (char.helmStyle === 'crown') {
      ctx.fillStyle = flash ? '#ffffff' : '#f59e0b';
      ctx.fillRect(-7, -47 + crouchOffset + bob, 14, 4);
      ctx.fillRect(-6, -50 + crouchOffset + bob, 3, 3);
      ctx.fillRect(-1, -51 + crouchOffset + bob, 3, 4);
      ctx.fillRect(4, -50 + crouchOffset + bob, 3, 3);
    }

    // Sword & Attack Arcs
    if (p.attackTimer > 0 && (p.attackKind === 'light' || p.attackKind === 'heavy')) {
      const progress = 1 - p.attackTimer / Math.max(0.01, p.attackDuration);
      const isHeavy = p.attackKind === 'heavy';
      const reach = isHeavy ? 64 : 48;
      ctx.strokeStyle = isHeavy ? '#f97316' : p.comboStep === 2 ? '#fbbf24' : '#e2e8f0';
      ctx.lineWidth = isHeavy ? 7 : 4.5;
      ctx.beginPath();
      const startAng = p.comboStep === 1 ? 0.7 : -1.1;
      const endAng = p.comboStep === 1 ? -1.1 : 0.9;
      ctx.arc(
        6,
        -24 + crouchOffset,
        reach * 0.75,
        startAng,
        startAng + (endAng - startAng) * Math.min(1, progress * 1.4),
        p.comboStep === 1
      );
      ctx.stroke();

      ctx.fillStyle = isHeavy ? 'rgba(251, 146, 60, 0.35)' : 'rgba(248, 250, 252, 0.25)';
      ctx.beginPath();
      ctx.arc(6, -24 + crouchOffset, reach * 0.72, -0.9, 0.8);
      ctx.lineTo(6, -24 + crouchOffset);
      ctx.closePath();
      ctx.fill();
    } else if (p.heavyCharging) {
      const chargePct = Math.min(1, p.heavyChargeTime / 0.45);
      ctx.fillStyle = `rgba(251, 146, 60, ${0.35 + chargePct * 0.55})`;
      ctx.beginPath();
      ctx.arc(-8, -22, 6 + chargePct * 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.isGuarding) {
      // Raised guard blade diagonal
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(10, -38 + crouchOffset + bob, 4, 24);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(8, -20 + crouchOffset + bob, 8, 3);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(5, -24 + crouchOffset + bob, 18, 3);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(3, -26 + crouchOffset + bob, 4, 7);
    }

    // Active Parry flash ring vs Hold-Guard shield arc
    if (p.parryTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(8, -24 + crouchOffset, 25, -1.25, 1.25);
      ctx.stroke();
    } else if (p.isGuarding) {
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(9, -24 + crouchOffset, 21, -1.1, 1.1);
      ctx.stroke();
    }

    ctx.restore();

    if (p.heavyCharging) {
      const pct = Math.min(1, p.heavyChargeTime / 0.38);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(p.x - 4, p.y - 12, p.w + 8, 4);
      ctx.fillStyle = pct >= 1 ? '#fbbf24' : '#f97316';
      ctx.fillRect(p.x - 4, p.y - 12, (p.w + 8) * pct, 4);
    }
  }

  private drawEnemy(
    ctx: CanvasRenderingContext2D,
    e: EnemySim,
    time: number,
    isLocked: boolean
  ): void {
    const cx = e.x + e.w * 0.5;
    const bottomY = e.y + e.h;
    const flash = e.hitFlashTimer > 0;

    ctx.save();
    ctx.translate(cx, bottomY);

    if (e.aiState === 'dead') {
      const alpha = Math.max(0, 1 - e.koTimer / 0.45);
      ctx.globalAlpha = alpha;
      ctx.rotate(e.facing * Math.min(1.3, e.koTimer * 3.5));
    } else if (e.aiState === 'spared') {
      ctx.globalAlpha = 0.42;
    } else if (e.aiState === 'ambush_wait') {
      ctx.globalAlpha = 0.55;
    }

    ctx.scale(e.facing, 1);

    // Windup telegraph aura (crimson unparryable grab vs amber parryable slash)
    if (e.aiState === 'windup') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 28);
      const isGrab = e.attackKind === 'grab';
      ctx.strokeStyle = isGrab
        ? `rgba(239, 68, 68, ${0.7 + pulse * 0.3})`
        : e.parryable
        ? `rgba(251, 191, 36, ${0.55 + pulse * 0.45})`
        : `rgba(249, 115, 22, ${0.55 + pulse * 0.4})`;
      ctx.lineWidth = isGrab ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, -e.h * 0.55, Math.max(e.w, e.h) * (isGrab ? 0.78 : 0.68), 0, Math.PI * 2);
      ctx.stroke();
    }

    const kneelDrop = e.aiState === 'kneeling' ? 10 : 0;

    if (e.type === 'dummy') {
      ctx.fillStyle = flash ? '#ffffff' : '#5c3a21';
      ctx.fillRect(-3, -44, 6, 44);
      ctx.fillRect(-14, -32, 28, 5);
      ctx.fillStyle = flash ? '#ffffff' : '#a16207';
      ctx.fillRect(-10, -38, 20, 22);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-4, -31, 8, 8);
    } else if (e.type === 'construct') {
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(-12, -40, 24, 40);
      ctx.fillStyle = flash ? '#ffffff' : '#b45309';
      ctx.fillRect(-9, -46, 18, 8);
      ctx.fillStyle = e.aiState === 'windup' ? '#fde047' : '#38bdf8';
      ctx.fillRect(2, -43, 6, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(10, -34, 5, 28);
    } else if (e.type === 'target') {
      const hover = Math.sin(time * 3.5 + e.x) * 4;
      ctx.fillStyle = flash ? '#ffffff' : '#0ea5e9';
      ctx.beginPath();
      ctx.moveTo(0, -40 + hover);
      ctx.lineTo(12, -24 + hover);
      ctx.lineTo(0, -8 + hover);
      ctx.lineTo(-12, -24 + hover);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, -32 + hover);
      ctx.lineTo(5, -24 + hover);
      ctx.lineTo(0, -16 + hover);
      ctx.lineTo(-5, -24 + hover);
      ctx.closePath();
      ctx.fill();
    } else if (e.type === 'hollow') {
      ctx.fillStyle = flash ? '#ffffff' : '#292524';
      ctx.fillRect(-10, -34, 20, 34);
      ctx.fillStyle = flash ? '#ffffff' : '#44403c';
      ctx.beginPath();
      ctx.arc(2, -36, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.fillRect(4, -38, 4, 3);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(8, -22, 11, 3);
    } else if (e.type === 'ambusher') {
      // Crouched stalker with crimson hood & twin curved blades
      const crouch = e.aiState === 'ambush_wait' ? 7 : 0;
      ctx.fillStyle = flash ? '#ffffff' : '#18181b';
      ctx.fillRect(-10, -32 + crouch, 20, 32 - crouch);
      ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(-10, -28 + crouch);
      ctx.lineTo(1, -40 + crouch);
      ctx.lineTo(10, -28 + crouch);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(3, -32 + crouch, 4, 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(8, -18 + crouch, 12, 3);
      ctx.fillRect(-12, -16 + crouch, 9, 3);
    } else if (e.type === 'archer') {
      ctx.fillStyle = flash ? '#ffffff' : '#1e293b';
      ctx.fillRect(-9, -36, 18, 36);
      ctx.fillStyle = flash ? '#ffffff' : '#7c2d12';
      ctx.beginPath();
      ctx.moveTo(-10, -32);
      ctx.lineTo(0, -47);
      ctx.lineTo(10, -32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(8, -24, 12, -1.1, 1.1);
      ctx.stroke();
    } else if (e.type === 'shieldbearer') {
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fillRect(-13, -40, 26, 40);
      ctx.fillStyle = flash ? '#ffffff' : '#475569';
      ctx.fillRect(-9, -48, 18, 10);
      if (e.aiState !== 'stunned') {
        ctx.fillStyle = flash ? '#ffffff' : '#64748b';
        ctx.fillRect(9, -42, 7, 38);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(11, -30, 3, 14);
      }
    } else if (e.type === 'elite') {
      // Ashwarden Brute (heavy spiked armor + bronze halberd)
      ctx.fillStyle = flash ? '#ffffff' : '#292524';
      ctx.fillRect(-15, -46, 30, 46);
      ctx.fillStyle = flash ? '#ffffff' : '#78350f';
      ctx.fillRect(-17, -48, 34, 9);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-10, -56, 20, 10);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(3, -53, 5, 3);
      if (e.aiState !== 'stunned') {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(12, -46, 6, 42);
      }
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(15, -58, 4, 52);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(17, -58, 9, 14);
    } else if (e.type === 'captain') {
      // Ashbound Captain Mini-Boss (2 phases)
      if (e.phase === 2 && e.aiState !== 'kneeling') {
        const aura = ctx.createRadialGradient(0, -30, 6, 0, -30, 52);
        aura.addColorStop(0, 'rgba(249, 115, 22, 0.35)');
        aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(-52, -82, 104, 104);
      }
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fillRect(-14, -48 + kneelDrop, 28, 48 - kneelDrop);
      ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
      ctx.fillRect(-16, -48 + kneelDrop, 32, 10);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10, -58 + kneelDrop, 20, 12);
      // Crimson plume
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-6, -66 + kneelDrop, 12, 8);
      ctx.fillStyle = e.phase === 2 ? '#fde047' : '#f97316';
      ctx.fillRect(2, -54 + kneelDrop, 6, 3);
      // Large ash-covered blade
      ctx.fillStyle = e.phase === 2 ? '#fb923c' : '#cbd5e1';
      ctx.fillRect(12, -54 + kneelDrop, 6, 46);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(9, -14 + kneelDrop, 12, 4);
    } else if (e.type === 'warden') {
      if (e.phase === 2 && e.aiState !== 'kneeling') {
        const aura = ctx.createRadialGradient(0, -34, 8, 0, -34, 58);
        aura.addColorStop(0, 'rgba(220, 38, 38, 0.32)');
        aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(-58, -92, 116, 116);
      }
      ctx.fillStyle = flash ? '#ffffff' : '#1c1917';
      ctx.fillRect(-18, -52 + kneelDrop, 36, 52 - kneelDrop);
      ctx.fillStyle = flash ? '#ffffff' : '#57534e';
      ctx.fillRect(-14, -62 + kneelDrop, 28, 14);
      ctx.fillStyle = '#d6d3d1';
      ctx.fillRect(-16, -74 + kneelDrop, 5, 14);
      ctx.fillRect(11, -74 + kneelDrop, 5, 14);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(4, -57 + kneelDrop, 6, 4);
      ctx.fillStyle = '#78716c';
      ctx.fillRect(14, -58 + kneelDrop, 5, 52);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(18, -56 + kneelDrop, 12, 18);
    } else if (e.type === 'boss') {
      const p2 = e.phase >= 2;
      if (p2 && e.aiState !== 'kneeling') {
        const aura = ctx.createRadialGradient(0, -38, 8, 0, -38, 68);
        aura.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
        aura.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(-70, -108, 140, 140);
      }
      ctx.fillStyle = flash ? '#ffffff' : p2 ? '#450a0a' : '#1e1b2e';
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-14, -58 + kneelDrop);
      ctx.lineTo(14, -58 + kneelDrop);
      ctx.lineTo(24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = flash ? '#ffffff' : '#334155';
      ctx.fillRect(-13, -54 + kneelDrop, 26, 38 - kneelDrop);
      ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
      ctx.fillRect(-9, -68 + kneelDrop, 18, 14);
      ctx.fillStyle = p2 ? '#f97316' : '#f59e0b';
      ctx.fillRect(-10, -74 + kneelDrop, 20, 5);
      ctx.fillRect(-8, -79 + kneelDrop, 4, 5);
      ctx.fillRect(-2, -82 + kneelDrop, 4, 8);
      ctx.fillRect(4, -79 + kneelDrop, 4, 5);
      ctx.fillStyle = p2 ? '#fef08a' : '#fb923c';
      ctx.fillRect(2, -63 + kneelDrop, 6, 3);
      ctx.fillStyle = p2 ? '#f97316' : '#e2e8f0';
      ctx.fillRect(12, -52 + kneelDrop, 6, 46);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(8, -14 + kneelDrop, 14, 4);
    }

    ctx.restore();

    // Archer aim sight line telegraph
    if (e.type === 'archer' && e.aiState === 'windup') {
      const ox = cx;
      const oy = e.y + 16;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(e.aimAngle) * 320, oy + Math.sin(e.aimAngle) * 320);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Grab warning or Stunned / Sparable tags
    if (e.aiState === 'windup' && e.attackKind === 'grab') {
      ctx.fillStyle = '#fca5a5';
      ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GRAB · DODGE!', cx, e.y - 16);
    } else if (e.aiState === 'stunned') {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('STUNNED', cx, e.y - 16);
    } else if (
      e.aiState !== 'dead' &&
      e.aiState !== 'spared' &&
      e.aiState !== 'kneeling' &&
      e.type !== 'boss' &&
      e.type !== 'warden' &&
      e.type !== 'captain' &&
      e.type !== 'dummy' &&
      e.type !== 'construct' &&
      e.type !== 'target' &&
      e.hp > 0 &&
      e.hp <= e.maxHp * 0.25
    ) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPARE [C]', cx, e.y - 18);
    }

    // Compact enemy HP bar (non-bosses)
    if (
      e.aiState !== 'dead' &&
      e.aiState !== 'spared' &&
      e.type !== 'boss' &&
      e.type !== 'warden' &&
      e.type !== 'captain' &&
      e.hp < e.maxHp
    ) {
      const bw = 34;
      ctx.fillStyle = 'rgba(10, 10, 14, 0.8)';
      ctx.fillRect(cx - bw * 0.5, e.y - 10, bw, 4);
      ctx.fillStyle = e.hp <= e.maxHp * 0.25 ? '#38bdf8' : '#dc2626';
      ctx.fillRect(cx - bw * 0.5, e.y - 10, bw * Math.max(0, e.hp / e.maxHp), 4);
    }

    // Soft lock-on reticle
    if (isLocked && e.aiState !== 'dead' && e.aiState !== 'spared') {
      const ry = e.y + e.h * 0.45;
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, ry - 12);
      ctx.lineTo(cx + 12, ry);
      ctx.lineTo(cx, ry + 12);
      ctx.lineTo(cx - 12, ry);
      ctx.closePath();
      ctx.stroke();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    for (const proj of state.projectiles) {
      if (!proj.active) continue;
      ctx.fillStyle = proj.color;
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(proj.x, proj.y, proj.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHazardWaves(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    for (const w of state.waves) {
      if (!w.active) continue;
      const alpha = Math.min(1, w.life / Math.max(0.1, w.maxLife * 0.5));
      ctx.fillStyle = w.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(w.x + 2, w.y, w.w - 4, 4);
      ctx.globalAlpha = 1;
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    for (const pt of state.particles) {
      if (!pt.active) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingNumbers(ctx: CanvasRenderingContext2D, state: WorldRenderState): void {
    ctx.textAlign = 'center';
    for (const fn of state.floatingNumbers) {
      if (!fn.active) continue;
      const alpha = Math.min(1, fn.life / (fn.maxLife * 0.5));
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(14 * fn.scale)}px "JetBrains Mono", monospace`;
      ctx.strokeStyle = 'rgba(10, 10, 14, 0.92)';
      ctx.lineWidth = 3;
      ctx.strokeText(fn.text, fn.x, fn.y);
      ctx.fillStyle = fn.color;
      ctx.fillText(fn.text, fn.x, fn.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawAtmosphereOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: WorldRenderState
  ): void {
    ctx.fillStyle = '#d6d3d1';
    for (const d of this.ambientDust) {
      const sx = (((d.x - state.cameraX * 0.45 - state.time * d.speed) % w) + w) % w;
      const sy = (((d.y + Math.sin(state.time + d.x) * 14) % h) + h) % h;
      ctx.globalAlpha = d.alpha * 0.45;
      ctx.fillRect(sx, sy, d.r, d.r);
    }
    ctx.globalAlpha = 1;

    if (state.cinematicProgress < 1) {
      const fade = Math.max(0, 1 - state.cinematicProgress) * 0.72;
      ctx.fillStyle = `rgba(9, 10, 14, ${fade})`;
      ctx.fillRect(0, 0, w, h);
    }

    const hpRatio = state.player.hp / Math.max(1, state.player.maxHp);
    if (hpRatio < 0.3) {
      const pulse = 0.22 + 0.14 * Math.sin(state.time * 6);
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, `rgba(153, 27, 27, ${pulse})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawSpiritRealm(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    sr: SpiritRealmSim,
    time: number
  ): void {
    ctx.fillStyle = 'rgba(7, 8, 13, 0.74)';
    ctx.fillRect(0, 0, viewW, viewH);

    const boxW = Math.min(360, viewW - 48);
    const boxH = Math.min(280, viewH - 220);
    const bx = (viewW - boxW) * 0.5;
    const by = (viewH - boxH) * 0.5;

    ctx.fillStyle = '#090b12';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = sr.context === 'vaelkor_p3' ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, boxW, boxH);

    // Subtle inner grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + (boxW * i) / 4, by);
      ctx.lineTo(bx + (boxW * i) / 4, by + boxH);
      ctx.moveTo(bx, by + (boxH * i) / 4);
      ctx.lineTo(bx + boxW, by + (boxH * i) / 4);
      ctx.stroke();
    }

    const halfW = boxW * 0.48;
    const halfH = boxH * 0.48;
    const cx = bx + boxW * 0.5;
    const cy = by + boxH * 0.5;

    // Bullets
    for (const b of sr.bullets) {
      const px = cx + b.x * halfW;
      const py = cy + b.y * halfH;
      const r = b.radius * halfW;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, r), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, Math.max(2, r * 0.42), 0, Math.PI * 2);
      ctx.fill();
    }

    // Soul Core (luminous diamond heart)
    const sx = cx + sr.soulX * halfW;
    const sy = cy + sr.soulY * halfH;
    const flicker = sr.iframeTimer > 0 && Math.floor(time * 24) % 2 === 0;
    if (!flicker) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 9);
      ctx.lineTo(sx + 8, sy);
      ctx.lineTo(sx, sy + 9);
      ctx.lineTo(sx - 8, sy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
