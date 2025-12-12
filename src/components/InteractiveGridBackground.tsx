import React, { useEffect, useRef } from 'react';

// Config da grade
const CELL_SPACING = 18;               // distância entre centros das células (px)
const CELL_SIZE = 14;                  // tamanho do quadradinho (fica um grid visível)
const LIFE_INTERVAL_MS = 120;          // tempo entre steps do Game of Life
const DRAW_INTERVAL_MS = 1000 / 30;    // ~30fps
const BRUSH_RADIUS_DEFAULT = 50;       // raio inicial do pincel (px)
const BRUSH_RADIUS_MIN = 20;
const BRUSH_RADIUS_MAX = 260;
const BRUSH_SCROLL_SENSITIVITY = 0.25; // ajuste por pixel de scroll
const REVEAL_FADE_PER_SECOND = 0.35;   // taxa de desbotar do rastro (0..1 por segundo)
const BRUSH_STAMP_SPACING_FACTOR = 0.35; // menor = mais densidade de carimbo ao arrastar
const SNAKE_STEP_MS = 140;             // velocidade da cobra
const SNAKE_SIZE = CELL_SPACING * 1.3; // escala das peças da cobra
const SNAKE_BODY_SIZE = SNAKE_SIZE;    // manter comprimento cheio do tile
const SNAKE_TAIL_SIZE = SNAKE_SIZE * 0.69; // cauda um pouco menor para encaixar no tronco
const SNAKE_BODY_THICKNESS = 0.65;     // afina só a espessura (eixo perpendicular)
const SNAKE_TAIL_THICKNESS = 0.79;
const SNAKE_TURN_SIZE = SNAKE_SIZE * 0.80; // curva um pouco menor para encaixar
const SNAKE_TURN_THICKNESS = 0.68;
const APPLE_SIZE = CELL_SPACING * 1.1;
const TAIL_ROTATION_OFFSET = -Math.PI / 2; // usa offset inverso para alinhar a cauda na direção oposta

const MAX_SPACESHIPS = 6;              // máximo de naves simultâneas
const MIN_LIFE_DENSITY = 0.1;
const MAX_LIFE_DENSITY = 0.22;
const LIFE_RESPAWN_THRESHOLD = 0.015;  // porcentagem mínima viva antes de reseedar

// Célula do Game of Life
interface Cell {
  x: number;
  y: number;
  alive: boolean;
  jitter: number; // 0.0..1.0, varia brilho de forma estável por célula
  reveal: number; // 0.0..1.0, quanto foi "pintada" pelo pincel
}

// Nave / inimigo tipo Space Invader
interface SpaceshipState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  bulletActive: boolean;
  bulletX: number;
  bulletY: number;
  bulletVx: number;
  bulletVy: number;
  bulletHasKilled: boolean; // esse tiro já matou 1 célula
  id: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  intensity: number;
}

type Direction = 'up' | 'down' | 'left' | 'right';
type Point = { row: number; col: number };

// helper para desenhar quadrado arredondado
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const InteractiveGridBackground: React.FC<{ isDarkTheme?: boolean }> = ({ isDarkTheme = true }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const gridRef = useRef<Cell[][]>([]);
  const dimsRef = useRef({ width: 0, height: 0, rows: 0, cols: 0 });

  const lifeAccumulatorRef = useRef(0);
  const drawAccumulatorRef = useRef(0);
  const prevTimeRef = useRef<number | null>(null);

  // Mouse (posição atual do pincel)
  const mouseRef = useRef({ x: 0, y: 0, active: false });
  const hoverShipRef = useRef<SpaceshipState | null>(null);
  const shipIdCounterRef = useRef(1);
  const brushRadiusRef = useRef(BRUSH_RADIUS_DEFAULT);
  const brushMapDataRef = useRef<{ data: Uint8ClampedArray; width: number; height: number } | null>(null);
  const lastBrushPosRef = useRef<{ x: number; y: number } | null>(null);

  // Cobra & maçãs
  const snakeSegmentsRef = useRef<Point[]>([]);
  const snakeDirRef = useRef<Direction>('right');
  const snakeNextDirRef = useRef<Direction>('right');
  const snakeMoveAccumulatorRef = useRef(0);
  const snakeGrowthRef = useRef(0);
  const applesRef = useRef<{ row: number; col: number; id: string }[]>([]);
  const appleTargetCountRef = useRef(1);
  const appleIdCounterRef = useRef(1);
  const snakeImgRef = useRef<{
    head: HTMLImageElement | null;
    body: HTMLImageElement | null;
    turn: HTMLImageElement | null;
    tail: HTMLImageElement | null;
    apple: HTMLImageElement | null;
  }>({
    head: null,
    body: null,
    turn: null,
    tail: null,
    apple: null,
  });

  // Naves & spawn
  const spaceshipsRef = useRef<SpaceshipState[]>([]);
  const spaceshipSpawnTimerRef = useRef(0);
  const spaceshipNextSpawnRef = useRef(2500 + Math.random() * 4000); // 2.5–6.5s
  const shipImgRef = useRef<HTMLImageElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const shipsSnapshotTimerRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctxRef.current = ctx;

    // Carrega sprite da nave (ajusta caminho conforme seu /public)
    const shipImg = new Image();
    shipImg.src = '/pace Invaders Transparent Background.png';
    shipImgRef.current = shipImg;

    const snakeHeadImg = new Image();
    snakeHeadImg.src = '/snake_game/cabeca_da_cobra_amarela.png';
    const snakeBodyImg = new Image();
    snakeBodyImg.src = '/snake_game/tronco_da_cobra_amarela.png';
    const snakeTurnImg = new Image();
    snakeTurnImg.src = '/snake_game/dorco_da_cobra_amarela.png';
    const snakeTailImg = new Image();
    snakeTailImg.src = '/snake_game/cauda_da_cobra_amarela.png';
    const appleImg = new Image();
    appleImg.src = '/snake_game/red_apple.png';
    snakeImgRef.current = {
      head: snakeHeadImg,
      body: snakeBodyImg,
      turn: snakeTurnImg,
      tail: snakeTailImg,
      apple: appleImg,
    };

    const emitBrushStroke = (x: number, y: number, strength: number, customRadius?: number) => {
      window.dispatchEvent(
        new CustomEvent('grid:brush-stroke', {
          detail: { x, y, strength, radius: customRadius ?? brushRadiusRef.current },
        })
      );
    };

    const applyBrush = (x: number, y: number, customRadius?: number) => {
      const { rows, cols } = dimsRef.current;
      const grid = gridRef.current;
      if (!rows || !cols || grid.length === 0) return;

      const radius = customRadius ?? brushRadiusRef.current;
      const radiusSq = radius * radius;
      const diameter = radius * 2;
      const mapData = brushMapDataRef.current;
      const hasMap = Boolean(mapData && mapData.width > 0 && mapData.height > 0);

      const centerCol = Math.floor(x / CELL_SPACING);
      const centerRow = Math.floor(y / CELL_SPACING);
      const radiusCells = Math.ceil(radius / CELL_SPACING) + 1;

      const rowStart = Math.max(0, centerRow - radiusCells);
      const rowEnd = Math.min(rows - 1, centerRow + radiusCells);
      const colStart = Math.max(0, centerCol - radiusCells);
      const colEnd = Math.min(cols - 1, centerCol + radiusCells);

      for (let r = rowStart; r <= rowEnd; r++) {
        for (let c = colStart; c <= colEnd; c++) {
          const cell = grid[r][c];
          const dx = cell.x - x;
          const dy = cell.y - y;
          const distSq = dx * dx + dy * dy;

          if (hasMap && mapData) {
            const relX = (dx + radius) / diameter; // 0..1 dentro do carimbo
            const relY = (dy + radius) / diameter;
            if (relX < 0 || relX > 1 || relY < 0 || relY > 1) continue;

            const px = Math.floor(relX * mapData.width);
            const py = Math.floor(relY * mapData.height);
            const idx = (py * mapData.width + px) * 4;
            const alpha = mapData.data[idx + 3] / 255; // parte preta/opaqua revela
            if (alpha <= 0.02) continue;
            cell.reveal = Math.min(1, cell.reveal + alpha * 0.95);
          } else {
            if (distSq > radiusSq) continue;
            const dist = Math.sqrt(distSq);
            const strength = 1 - dist / radius; // 1 no centro, 0 na borda
            if (strength <= 0) continue;
            cell.reveal = Math.min(1, cell.reveal + strength * 0.9);
          }
        }
      }

      emitBrushStroke(x, y, 1, customRadius);
    };

    const findShipUnderPointer = (pointerX: number, pointerY: number): SpaceshipState | null => {
      const ships = spaceshipsRef.current;
      const threshold = 32;
      for (let i = ships.length - 1; i >= 0; i--) {
        const ship = ships[i];
        const dx = pointerX - ship.x;
        const dy = pointerY - ship.y;
        if (Math.hypot(dx, dy) <= threshold) {
          return ship;
        }
      }
      return null;
    };

    const dirVec: Record<Direction, { dx: number; dy: number }> = {
      up: { dx: 0, dy: -1 },
      down: { dx: 0, dy: 1 },
      left: { dx: -1, dy: 0 },
      right: { dx: 1, dy: 0 },
    };

    const dirAngle: Record<Direction, number> = {
      right: 0,
      down: Math.PI / 2,
      left: Math.PI,
      up: -Math.PI / 2,
    };

    const oppositeDir: Record<Direction, Direction> = {
      up: 'down',
      down: 'up',
      left: 'right',
      right: 'left',
    };

    const clampWrap = (value: number, max: number) => {
      if (max <= 0) return 0;
      if (value < 0) return max + value;
      if (value >= max) return value - max;
      return value;
    };

    const directionBetweenCells = (from: Point, to: Point): Direction | null => {
      const { rows, cols } = dimsRef.current;
      let dr = to.row - from.row;
      let dc = to.col - from.col;

      if (rows > 0) {
        if (dr > rows / 2) dr -= rows;
        else if (dr < -rows / 2) dr += rows;
      }
      if (cols > 0) {
        if (dc > cols / 2) dc -= cols;
        else if (dc < -cols / 2) dc += cols;
      }

      if (dr === -1 && dc === 0) return 'up';
      if (dr === 1 && dc === 0) return 'down';
      if (dr === 0 && dc === -1) return 'left';
      if (dr === 0 && dc === 1) return 'right';
      return null;
    };

    const cellCenter = (row: number, col: number) => ({
      x: col * CELL_SPACING + CELL_SPACING / 2,
      y: row * CELL_SPACING + CELL_SPACING / 2,
    });

    const isSnakeCell = (row: number, col: number) => {
      return snakeSegmentsRef.current.some((segment) => segment.row === row && segment.col === col);
    };

    const spawnAppleAtRandom = () => {
      const { rows, cols } = dimsRef.current;
      if (!rows || !cols) return null;
      let attempts = 0;
      while (attempts < 200) {
        attempts += 1;
        const row = Math.floor(Math.random() * rows);
        const col = Math.floor(Math.random() * cols);
        if (isSnakeCell(row, col) || applesRef.current.some((a) => a.row === row && a.col === col)) {
          continue;
        }
        const id = `apple-${appleIdCounterRef.current++}`;
        return { row, col, id };
      }
      return null;
    };

    const ensureApples = () => {
      while (applesRef.current.length < appleTargetCountRef.current) {
        const apple = spawnAppleAtRandom();
        if (!apple) break;
        applesRef.current.push(apple);
      }
    };

    const resetSnake = () => {
      const { rows, cols } = dimsRef.current;
      if (!rows || !cols) return;
      const startRow = Math.floor(rows * 0.52);
      const headCol = Math.max(6, Math.min(cols - 4, Math.floor(cols * 0.62)));
      const segments: Point[] = [
        { row: startRow, col: headCol },
        { row: startRow, col: headCol - 1 },
        { row: startRow, col: headCol - 2 },
        { row: startRow, col: headCol - 3 },
        { row: startRow, col: headCol - 4 },
      ];
      snakeSegmentsRef.current = segments;
      snakeDirRef.current = 'right';
      snakeNextDirRef.current = 'right';
      snakeGrowthRef.current = 0;
      applesRef.current = [];
      appleTargetCountRef.current = 1;
      ensureApples();
    };

    const stepSnake = () => {
      const { rows, cols } = dimsRef.current;
      if (!rows || !cols || snakeSegmentsRef.current.length === 0) return;

      const currentDir = snakeDirRef.current;
      const requested = snakeNextDirRef.current;
      const finalDir = requested === oppositeDir[currentDir] ? currentDir : requested;
      snakeDirRef.current = finalDir;

      const vec = dirVec[finalDir];
      const head = snakeSegmentsRef.current[0];
      const nextRow = clampWrap(head.row + vec.dy, rows);
      const nextCol = clampWrap(head.col + vec.dx, cols);
      const newHead: Point = { row: nextRow, col: nextCol };

      snakeSegmentsRef.current.unshift(newHead);

      let ateApple = false;
      const apples = applesRef.current;
      const remainingApples = apples.filter((apple) => {
        if (apple.row === newHead.row && apple.col === newHead.col) {
          ateApple = true;
          return false;
        }
        return true;
      });
      applesRef.current = remainingApples;

      if (ateApple) {
        snakeGrowthRef.current += 1;
        appleTargetCountRef.current += 1;
        ensureApples();
      }

      if (snakeGrowthRef.current > 0) {
        snakeGrowthRef.current -= 1;
      } else {
        snakeSegmentsRef.current.pop();
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      const x = event.clientX + window.scrollX;
      const y = event.clientY + window.scrollY;
      mouseRef.current = { x, y, active: true };
      const lastPos = lastBrushPosRef.current;
      const spacing = Math.max(8, brushRadiusRef.current * BRUSH_STAMP_SPACING_FACTOR);
      if (lastPos) {
        const dx = x - lastPos.x;
        const dy = y - lastPos.y;
        const dist = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.ceil(dist / spacing));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const px = lastPos.x + dx * t;
          const py = lastPos.y + dy * t;
          applyBrush(px, py);
        }
      } else {
        applyBrush(x, y);
      }
      lastBrushPosRef.current = { x, y };
      hoverShipRef.current = findShipUnderPointer(x, y);
    };

    const handleRevealSpot = (event: Event) => {
      const custom = event as CustomEvent<{ x?: number; y?: number; radius?: number }>;
      const { x, y, radius } = custom.detail ?? {};
      if (typeof x !== 'number' || typeof y !== 'number') return;
      applyBrush(x, y, radius);
    };

    const handlePointerLeave = () => {
      mouseRef.current = { ...mouseRef.current, active: false };
      hoverShipRef.current = null;
      lastBrushPosRef.current = null;
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      let next: Direction | null = null;
      if (key === 'PageUp' || key === 'ArrowUp') next = 'up';
      else if (key === 'PageDown' || key === 'ArrowDown') next = 'down';
      else if (key === 'Home' || key === 'ArrowLeft') next = 'left';
      else if (key === 'End' || key === 'ArrowRight') next = 'right';
      if (!next) return;
      event.preventDefault();
      const current = snakeDirRef.current;
      if (next === oppositeDir[current]) return;
      snakeNextDirRef.current = next;
    };

    const handleWheel = (event: WheelEvent) => {
      if (!mouseRef.current.active) {
        return;
      }
      event.preventDefault();
      const current = brushRadiusRef.current;
      const delta = -event.deltaY * BRUSH_SCROLL_SENSITIVITY;
      const next = Math.min(
        BRUSH_RADIUS_MAX,
        Math.max(BRUSH_RADIUS_MIN, current + delta)
      );
      brushRadiusRef.current = next;
    };

    const setSize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;

      const ratio = window.devicePixelRatio || 1;

      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(ratio, ratio);

      const cols = Math.ceil(width / CELL_SPACING);
      const rows = Math.ceil(height / CELL_SPACING);
      dimsRef.current = { width, height, rows, cols };

      // Inicializa grid todo morto
      gridRef.current = Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, col) => ({
          x: col * CELL_SPACING + CELL_SPACING / 2,
          y: row * CELL_SPACING + CELL_SPACING / 2,
          alive: false,
          jitter: Math.random(), // 0..1
          reveal: 0,             // rastro/pincel começa apagado
        }))
      );

      // Zera naves quando muda tamanho
      spaceshipsRef.current = [];
      spaceshipSpawnTimerRef.current = 0;
      spaceshipNextSpawnRef.current = 2500 + Math.random() * 4000;

      resetSnake();

      // Semear células vivas de forma randômica
      seedRandomLifeField();
    };

    const seedRandomLifeField = () => {
      const { rows, cols } = dimsRef.current;
      const grid = gridRef.current;
      if (!rows || !cols || grid.length === 0) return;

      const baseDensity = MIN_LIFE_DENSITY + Math.random() * (MAX_LIFE_DENSITY - MIN_LIFE_DENSITY);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          const noise = 0.35 + Math.random() * 0.65;
          const gradient = 0.5 + 0.5 * Math.sin((r * 0.27 + c * 0.19) * 3.7);
          const probability = baseDensity * (0.6 + gradient * noise * 0.9);
          const alive = Math.random() < probability;
          cell.alive = alive;
          if (!alive && cell.reveal < 0.05) {
            cell.reveal = 0;
          }
        }
      }
    };

    const countNeighbors = (row: number, col: number) => {
      let count = 0;
      const grid = gridRef.current;

      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue; // ignora a própria célula
          const r = row + dy;
          const c = col + dx;
          const cell = grid[r]?.[c];
          if (cell?.alive) count++;
        }
      }

      return count;
    };

    // Game of Life: B3/S23
    const runLifeStep = () => {
      const { rows, cols } = dimsRef.current;
      const grid = gridRef.current;
      if (!rows || !cols || grid.length === 0) return;

      const nextAlive: boolean[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => false)
      );

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          const n = countNeighbors(r, c);
          let alive = cell.alive;

          if (alive) {
            // Sobrevive se tiver 2 ou 3 vizinhos vivos
            alive = n === 2 || n === 3;
          } else {
            // Nasce se tiver exatamente 3 vizinhos vivos
            alive = n === 3;
          }

          nextAlive[r][c] = alive;
        }
      }

      let livingCells = 0;

      const totalCells = rows * cols;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          const alive = nextAlive[r][c];
          cell.alive = alive;
          if (alive) {
            livingCells += 1;
          }
        }
      }

      if (livingCells === 0 || livingCells / totalCells < LIFE_RESPAWN_THRESHOLD) {
        seedRandomLifeField();
      }
    };

    const spawnParticles = (
      cx: number,
      cy: number,
      config?: {
        count?: number;
        minSpeed?: number;
        maxSpeed?: number;
        minSize?: number;
        maxSize?: number;
        minLife?: number;
        maxLife?: number;
        color?: string;
        intensity?: number;
        lift?: number;
      }
    ) => {
      const {
        count = 18,
        minSpeed = 80,
        maxSpeed = 160,
        minSize = 2,
        maxSize = 4,
        minLife = 500,
        maxLife = 900,
        color = '#a7f3d0',
        intensity = 1,
        lift = 60,
      } = config ?? {};

      const particles = particlesRef.current;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - lift,
          life: 0,
          maxLife: minLife + Math.random() * (maxLife - minLife),
          size: minSize + Math.random() * (maxSize - minSize),
          color,
          intensity,
        });
      }
    };

    const emitExplosion = (cx: number, cy: number) => {
      window.dispatchEvent(
        new CustomEvent('grid:explosion', { detail: { x: cx, y: cy } })
      );
    };

    const spawnCellExplosion = (cx: number, cy: number) => {
      spawnParticles(cx, cy, {
        count: 24,
        minSpeed: 110,
        maxSpeed: 240,
        minSize: 2.4,
        maxSize: 4.8,
        minLife: 650,
        maxLife: 1100,
        color: '#d2ffe6',
        intensity: 1.5,
        lift: 90,
      });
      emitExplosion(cx, cy);
    };

    const spawnBulletExplosion = (cx: number, cy: number) => {
      spawnParticles(cx, cy, {
        count: 16,
        minSpeed: 90,
        maxSpeed: 200,
        minSize: 1.8,
        maxSize: 3.2,
        minLife: 450,
        maxLife: 900,
        color: '#67e8f9',
        intensity: 1.25,
        lift: 30,
      });
    };

    const killCellAt = (x: number, y: number): boolean => {
      const { rows, cols } = dimsRef.current;
      const grid = gridRef.current;
      if (!rows || !cols || grid.length === 0) return false;

      const col = Math.floor(x / CELL_SPACING);
      const row = Math.floor(y / CELL_SPACING);
      if (row < 0 || row >= rows || col < 0 || col >= cols) return false;

      const cell = grid[row][col];
      if (cell && cell.alive) {
        cell.alive = false;
        cell.reveal = 1;
        spawnCellExplosion(cell.x, cell.y);
        return true;
      }
      return false;
    };

    const getRandomAliveCell = (): { x: number; y: number } | null => {
      const { rows, cols } = dimsRef.current;
      const grid = gridRef.current;
      if (!rows || !cols || grid.length === 0) return null;
      for (let i = 0; i < 80; i++) {
        const r = Math.floor(Math.random() * rows);
        const c = Math.floor(Math.random() * cols);
        const cell = grid[r][c];
        if (cell?.alive) {
          return { x: cell.x, y: cell.y };
        }
      }
      return null;
    };

    const drawGridLines = (ctx: CanvasRenderingContext2D) => {
      const { width, height } = dimsRef.current;
      if (!width || !height) return;

      ctx.save();
      ctx.globalAlpha = 0.35;
      const gridColor = isDarkTheme ? 'rgba(10, 13, 25, 0.9)' : 'rgba(180, 180, 180, 0.7)';
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;

      // linhas verticais
      for (let x = 0; x <= width; x += CELL_SPACING) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
        ctx.stroke();
      }

      // linhas horizontais
      for (let y = 0; y <= height; y += CELL_SPACING) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawCellsAndSpaceships = () => {
      const ctx = ctxRef.current;
      if (!ctx) return;

      const { width, height, rows, cols } = dimsRef.current;
      if (!width || !height || rows === 0 || cols === 0) return;

      ctx.clearRect(0, 0, width, height);

      const grid = gridRef.current;

      // --- desenha células vivas com base no reveal (rastro do pincel) ---
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = grid[r][c];
          if (!cell.alive || cell.reveal <= 0.01) continue;

          // jitter leve 0.85..1.0 pra variação de brilho
          const base = 0.85 + cell.jitter * 0.15;
          let alpha = base * cell.reveal;
          if (alpha < 0.05) continue;
          if (alpha > 1) alpha = 1;

          const size = CELL_SIZE;
          const x = cell.x - size / 2;
          const y = cell.y - size / 2;
          const radiusCell = size * 0.35;

          ctx.save();

          // glow suave
          ctx.globalAlpha = alpha;
          const shadowColor = isDarkTheme ? 'rgba(60, 214, 63, 0.75)' : 'rgba(100, 150, 80, 0.6)';
          ctx.shadowColor = shadowColor;
          ctx.shadowBlur = 10 + 8 * cell.reveal;

          // gradiente interno suave (topo mais claro)
          const grad = ctx.createLinearGradient(x, y, x, y + size);
          if (isDarkTheme) {
            grad.addColorStop(0, '#b8ffbf');
            grad.addColorStop(0.4, '#3cd63f');
            grad.addColorStop(1, '#249626');
          } else {
            grad.addColorStop(0, '#90ee90');
            grad.addColorStop(0.4, '#32a832');
            grad.addColorStop(1, '#228822');
          }

          ctx.fillStyle = grad;

          drawRoundedRect(ctx, x, y, size, size, radiusCell);
          ctx.fill();

          ctx.restore();
        }
      }

      // fundo/grade permanece visível por cima do véu
      drawGridLines(ctx);

      const drawSprite = (
        img: HTMLImageElement | null | undefined,
        x: number,
        y: number,
        size: number,
        angleRad = 0,
        flipX = false,
        scaleX = 1,
        scaleY = 1,
        flipY = false
      ) => {
        if (!img || !img.complete) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angleRad);
        const sx = flipX ? -scaleX : scaleX;
        const sy = flipY ? -scaleY : scaleY;
        ctx.scale(sx, sy);
        ctx.drawImage(img, -size / 2, -size / 2, size, size);
        ctx.restore();
      };

      // Maçãs
      const appleImg = snakeImgRef.current.apple;
      const apples = applesRef.current;
      if (appleImg && apples.length) {
        for (const apple of apples) {
          const { x, y } = cellCenter(apple.row, apple.col);
          drawSprite(appleImg, x, y, APPLE_SIZE);
        }
      }

      // Cobra
      const snakeSegments = snakeSegmentsRef.current;
      const headImg = snakeImgRef.current.head;
      const bodyImg = snakeImgRef.current.body;
      const turnImg = snakeImgRef.current.turn;
      const tailImg = snakeImgRef.current.tail;

      if (snakeSegments.length >= 2) {
        for (let i = 0; i < snakeSegments.length; i++) {
          const segment = snakeSegments[i];
          const { x, y } = cellCenter(segment.row, segment.col);

          if (i === 0) {
            const angle = dirAngle[snakeDirRef.current];
            drawSprite(headImg, x, y, SNAKE_SIZE, angle);
            continue;
          }

          const prev = snakeSegments[i - 1];
          const next = snakeSegments[i + 1];
          const dirIn = directionBetweenCells(prev, segment) ?? snakeDirRef.current;
          const dirOut = next ? directionBetweenCells(segment, next) ?? dirIn : dirIn;

          if (i === snakeSegments.length - 1) {
            const prev = snakeSegments[i - 1];
            const tailDir = directionBetweenCells(segment, prev) ?? dirIn;
            const angle = dirAngle[tailDir] + TAIL_ROTATION_OFFSET;
            drawSprite(tailImg, x, y, SNAKE_TAIL_SIZE, angle, false, 1, SNAKE_TAIL_THICKNESS);
            continue;
          }

          if (dirIn === dirOut) {
            const angle = dirOut === 'up' || dirOut === 'down' ? Math.PI / 2 : 0;
            drawSprite(bodyImg, x, y, SNAKE_BODY_SIZE, angle, false, 1, SNAKE_BODY_THICKNESS);
          } else {
            // === segmento de CURVA (dorço) ===
            // Convenção: sprite sem rotação = cauda vem da ESQUERDA e sai para CIMA (left -> up)
            const turnKey = `${dirIn}-${dirOut}`;

            let angle = 0;
            let flipX = false;
            let flipY = false;

            switch (turnKey) {
              // cabeça saindo para CIMA
              case 'left-up':       // base
                angle = 0;
                break;
              case 'right-up':      // espelha horizontal
                angle = 0;
                flipX = true;
                break;

              // cabeça saindo para DIREITA
              case 'down-right':
                angle = Math.PI / 2;
                break;
              case 'up-right':      // espelha vertical
                angle = Math.PI / 2;
                flipY = true;
                break;

              // cabeça saindo para BAIXO
              case 'right-down':
                angle = Math.PI;
                break;
              case 'left-down':     // espelha horizontal
                angle = Math.PI;
                flipX = true;
                break;

              // cabeça saindo para ESQUERDA
              case 'up-left':
                angle = 3 * Math.PI / 2;
                break;
              case 'down-left':     // espelha vertical
                angle = 3 * Math.PI / 2;
                flipY = true;
                break;

              default:
                angle = dirOut === 'up' || dirOut === 'down' ? Math.PI / 2 : 0;
                break;
            }

            drawSprite(
              turnImg,
              x,
              y,
              SNAKE_TURN_SIZE,
              angle,
              flipX,
              1,
              SNAKE_TURN_THICKNESS,
              flipY
            );
          }
        }
      }

      // --- Naves + tiros (várias espalhadas com rotação) ---
      const ships = spaceshipsRef.current;
      const shipImg = shipImgRef.current;
      const shipWidth = 42;
      const shipHeight = 32;

      for (const ship of ships) {
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.rotate(ship.angle);

        ctx.globalAlpha = 0.67;

        if (shipImg && shipImg.complete) {
          ctx.drawImage(
            shipImg,
            -shipWidth / 2,
            -shipHeight / 2,
            shipWidth,
            shipHeight
          );
        } else {
          // fallback: triângulo se a imagem não carregar
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(0, -12);
          ctx.lineTo(-18, 14);
          ctx.lineTo(18, 14);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();

        if (ship.bulletActive) {
          ctx.save();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#3b82f6'; // bolinha azul
          ctx.beginPath();
          ctx.arc(ship.bulletX, ship.bulletY, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // tooltip para nave sob o cursor
      const hoveredShip = hoverShipRef.current;
      if (hoveredShip) {
        ctx.save();
        ctx.font = '600 14px "Space Mono", "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
        ctx.shadowBlur = 20;
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.98;
        const tooltipX = hoveredShip.x;
        const tooltipY = hoveredShip.y - 34;
        ctx.fillText(hoveredShip.id, tooltipX, tooltipY);
        ctx.restore();
      }

      // Partículas de explosão
      const particles = particlesRef.current;
      ctx.save();
      for (const particle of particles) {
        const alpha = Math.max(0, 1 - particle.life / particle.maxLife);
        if (alpha <= 0) {
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, alpha * particle.intensity);
        ctx.shadowColor = particle.color;
        ctx.shadowBlur = 12 * particle.intensity;
        ctx.fillStyle = particle.color;
        const half = particle.size / 2;
        ctx.fillRect(particle.x - half, particle.y - half, particle.size, particle.size);
        ctx.restore();
      }
      ctx.restore();
    };

    const spawnSpaceship = () => {
      const { width, height } = dimsRef.current;
      if (!width || !height) return;

      const side = Math.floor(Math.random() * 4); // 0:left,1:right,2:top,3:bottom
      let x = 0;
      let y = 0;

      const margin = 60;
      const innerX = width * (0.25 + Math.random() * 0.5);
      const innerY = height * (0.25 + Math.random() * 0.5);

      if (side === 0) {
        // left
        x = -margin;
        y = Math.random() * height;
      } else if (side === 1) {
        // right
        x = width + margin;
        y = Math.random() * height;
      } else if (side === 2) {
        // top
        x = Math.random() * width;
        y = -margin;
      } else {
        // bottom
        x = Math.random() * width;
        y = height + margin;
      }

      const dx = innerX - x;
      const dy = innerY - y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const speed = (0.10 * Math.min(width, height)) / 100; // base
      const vx = (dx / len) * speed;
      const vy = (dy / len) * speed;
      const angle = Math.atan2(vy, vx); // nave olhando para onde anda

      const shipNumber = shipIdCounterRef.current;
      shipIdCounterRef.current += 1;

      spaceshipsRef.current.push({
        x,
        y,
        vx,
        vy,
        angle,
        bulletActive: false,
        bulletX: 0,
        bulletY: 0,
        bulletVx: 0,
        bulletVy: 0,
        bulletHasKilled: false,
        id: `#Bug${shipNumber.toString().padStart(2, '0')}`,
      });
    };

    const dispatchSpaceshipSnapshot = () => {
      if (typeof window === 'undefined') return;
      const ships = spaceshipsRef.current;
      if (!ships.length) {
        window.dispatchEvent(
          new CustomEvent('grid:spaceships-snapshot', { detail: [] })
        );
        return;
      }
      const payload = ships.map((ship) => ({ id: ship.id, x: ship.x, y: ship.y }));
      window.dispatchEvent(
        new CustomEvent('grid:spaceships-snapshot', { detail: payload })
      );
    };

    const handleRemoveShip = (event: Event) => {
      const custom = event as CustomEvent<{ id?: string }>;
      const shipId = custom.detail?.id;
      if (!shipId) return;
      const ship = spaceshipsRef.current.find((candidate) => candidate.id === shipId);
      if (!ship) return;
      spawnBulletExplosion(ship.x, ship.y);
      spaceshipsRef.current = spaceshipsRef.current.filter((candidate) => candidate.id !== shipId);
    };

    const animate = (timestamp: number) => {
      animationRef.current = requestAnimationFrame(animate);
      const prev = prevTimeRef.current ?? timestamp;
      const delta = timestamp - prev;
      prevTimeRef.current = timestamp;

      lifeAccumulatorRef.current += delta;
      drawAccumulatorRef.current += delta;
      spaceshipSpawnTimerRef.current += delta;
      snakeMoveAccumulatorRef.current += delta;

      // Game of Life step
      if (lifeAccumulatorRef.current >= LIFE_INTERVAL_MS) {
        runLifeStep();
        lifeAccumulatorRef.current = 0;
      }

      if (snakeMoveAccumulatorRef.current >= SNAKE_STEP_MS) {
        const steps = Math.max(1, Math.floor(snakeMoveAccumulatorRef.current / SNAKE_STEP_MS));
        for (let i = 0; i < steps; i++) {
          stepSnake();
        }
        snakeMoveAccumulatorRef.current -= steps * SNAKE_STEP_MS;
      }

      // Fading do rastro do pincel (reveal)
      const fadeAmount = (REVEAL_FADE_PER_SECOND * delta) / 1000;
      if (fadeAmount > 0) {
        const { rows, cols } = dimsRef.current;
        const grid = gridRef.current;
        if (rows > 0 && cols > 0 && grid.length > 0) {
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const cell = grid[r][c];
              if (cell.reveal > 0) {
                cell.reveal = Math.max(0, cell.reveal - fadeAmount);
              }
            }
          }
        }
      }

      const { width, height } = dimsRef.current;
      if (width > 0 && height > 0) {
        // Spawn de novas naves aleatórias
        if (
          spaceshipsRef.current.length < MAX_SPACESHIPS &&
          spaceshipSpawnTimerRef.current >= spaceshipNextSpawnRef.current
        ) {
          spawnSpaceship();
          spaceshipSpawnTimerRef.current = 0;
          spaceshipNextSpawnRef.current = 2500 + Math.random() * 4000;
        }

        // Atualiza todas as naves e tiros
        const margin = 80;
        const ships = spaceshipsRef.current;

        for (const ship of ships) {
          const velScale = delta * 0.06;
          ship.x += ship.vx * velScale;
          ship.y += ship.vy * velScale;

          // chance pequena de disparar um tiro, se não tiver um ativo
          if (!ship.bulletActive && Math.random() < 0.012) {
            ship.bulletActive = true;
            ship.bulletHasKilled = false;
            ship.bulletX = ship.x;
            ship.bulletY = ship.y;
            const target = getRandomAliveCell();
            let dirX = ship.vx;
            let dirY = ship.vy;
            if (target) {
              dirX = target.x - ship.x;
              dirY = target.y - ship.y;
            }
            const len = Math.max(1, Math.hypot(dirX, dirY));
            const bulletSpeed = 2.8;
            ship.bulletVx = (dirX / len) * bulletSpeed;
            ship.bulletVy = (dirY / len) * bulletSpeed;
          }

          if (ship.bulletActive) {
            const bulletScale = delta * 0.06;
            ship.bulletX += ship.bulletVx * bulletScale;
            ship.bulletY += ship.bulletVy * bulletScale;

            if (!ship.bulletHasKilled) {
              const killed = killCellAt(ship.bulletX, ship.bulletY);
              if (killed) {
                ship.bulletHasKilled = true; // esse tiro não mata mais ninguém
                spawnBulletExplosion(ship.bulletX, ship.bulletY);
                ship.bulletActive = false;
              }
            }

            if (
              ship.bulletX < -margin ||
              ship.bulletX > width + margin ||
              ship.bulletY < -margin ||
              ship.bulletY > height + margin
            ) {
              ship.bulletActive = false;
            }
          }
        }

        // remove naves que saíram da área útil
        spaceshipsRef.current = ships.filter(
          (ship) =>
            ship.x > -margin &&
            ship.x < width + margin &&
            ship.y > -margin &&
            ship.y < height + margin
        );

        if (mouseRef.current.active) {
          hoverShipRef.current = findShipUnderPointer(mouseRef.current.x, mouseRef.current.y);
        } else {
          hoverShipRef.current = null;
        }
      }

      // Atualiza partículas (gravidade + tempo de vida)
      const particles = particlesRef.current;
      if (particles.length) {
        const gravity = 420; // px/s^2
        const dt = delta / 1000;
        for (const particle of particles) {
          particle.life += delta;
          particle.vy += gravity * dt;
          particle.x += particle.vx * dt;
          particle.y += particle.vy * dt;
        }
        particlesRef.current = particles.filter((particle) => particle.life < particle.maxLife);
      }

      shipsSnapshotTimerRef.current += delta;
      if (shipsSnapshotTimerRef.current >= 120) {
        shipsSnapshotTimerRef.current = 0;
        dispatchSpaceshipSnapshot();
      }

      if (drawAccumulatorRef.current >= DRAW_INTERVAL_MS) {
        drawCellsAndSpaceships();
        drawAccumulatorRef.current = 0;
      }
    };

    // Inicializa
    setSize();
    const brushImg = new Image();
    brushImg.src = '/drag_brush_map_no_bg.png';
    brushImg.onload = () => {
      const offscreen = document.createElement('canvas');
      offscreen.width = brushImg.width;
      offscreen.height = brushImg.height;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) return;
      offCtx.drawImage(brushImg, 0, 0);
      const imgData = offCtx.getImageData(0, 0, brushImg.width, brushImg.height);
      brushMapDataRef.current = { data: imgData.data, width: brushImg.width, height: brushImg.height };
    };
    animationRef.current = requestAnimationFrame(animate);

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('resize', setSize);
    window.addEventListener('grid:removeShip', handleRemoveShip as EventListener);
    window.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('grid:reveal-spot', handleRevealSpot as EventListener);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', setSize);
      window.removeEventListener('grid:removeShip', handleRemoveShip as EventListener);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('grid:reveal-spot', handleRevealSpot as EventListener);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDarkTheme]);

  return (
    <div className="app-grid" aria-hidden="true">
      <canvas ref={canvasRef} className="grid-canvas" />
    </div>
  );
};

export default InteractiveGridBackground;
