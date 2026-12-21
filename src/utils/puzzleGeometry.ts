/**
 * Pure deterministic interlocking SVG jigsaw puzzle generator.
 * Produces 24 exact-fit cubic-Bézier jigsaw pieces where adjacent interior edges
 * share identical geometry in reverse winding (tab on A === socket on B),
 * guaranteeing zero gaps or overlaps when assembled across both desktop (6×4)
 * and mobile (4×6) layouts.
 */

export interface JigsawPiece {
  index: number;
  row: number;
  col: number;
  path: string;
  centerX: number;
  centerY: number;
  scatterX: number;
  scatterY: number;
  scatterRotateDeg: number;
}

export interface JigsawLayout {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  viewBoxWidth: number;
  viewBoxHeight: number;
  pieces: JigsawPiece[];
}

/**
 * Generates a cubic-Bézier segment from (x0, y0) to (x1, y1).
 * `tabDir`: 0 = flat border edge, +1 = outward tab (left of edge direction), -1 = inward blank/socket.
 */
function buildEdgeSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  tabDir: -1 | 0 | 1
): string {
  if (tabDir === 0) {
    return `L ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }

  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  // Unit tangent & perpendicular normal
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty * tabDir;
  const ny = tx * tabDir;

  const pt = (u: number, v: number) => {
    const px = x0 + dx * u + nx * len * v;
    const py = y0 + dy * u + ny * len * v;
    return `${px.toFixed(2)} ${py.toFixed(2)}`;
  };

  // Classic rounded interlocking jigsaw knob proportions (symmetric around u = 0.5)
  const neck = 0.045;
  const height = 0.21;
  return [
    `L ${pt(0.35, 0)}`,
    `C ${pt(0.41, -0.01)} ${pt(0.40, neck)} ${pt(0.38, height * 0.55)}`,
    `C ${pt(0.34, height * 1.06)} ${pt(0.66, height * 1.06)} ${pt(0.62, height * 0.55)}`,
    `C ${pt(0.60, neck)} ${pt(0.59, -0.01)} ${pt(0.65, 0)}`,
    `L ${x1.toFixed(2)} ${y1.toFixed(2)}`,
  ].join(' ');
}

function deterministicTabSign(row: number, col: number, seedOffset: number): -1 | 1 {
  return (row + col + seedOffset) % 2 === 0 ? 1 : -1;
}

export function generateJigsawLayout(
  cols: number,
  rows: number,
  cellW = 100,
  cellH = 100
): JigsawLayout {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const width = safeCols * cellW;
  const height = safeRows * cellH;
  const centerAllX = width * 0.5;
  const centerAllY = height * 0.5;

  // Shared interior edge signs:
  // horizontalEdges[r][c] is the bottom edge of row (r-1), top edge of row r, for col c.
  // verticalEdges[r][c] is the right edge of col (c-1), left edge of col c, for row r.
  const hEdges: Array<Array<-1 | 0 | 1>> = Array.from({ length: safeRows + 1 }, (_, r) =>
    Array.from({ length: safeCols }, (_, c) =>
      r === 0 || r === safeRows ? 0 : deterministicTabSign(r, c, 0)
    )
  );
  const vEdges: Array<Array<-1 | 0 | 1>> = Array.from({ length: safeRows }, (_, r) =>
    Array.from({ length: safeCols + 1 }, (_, c) =>
      c === 0 || c === safeCols ? 0 : deterministicTabSign(r, c, 1)
    )
  );

  const pieces: JigsawPiece[] = [];
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const x = c * cellW;
      const y = r * cellH;
      const index = r * safeCols + c;

      // Winding clockwise: top (L->R), right (T->B), bottom (R->L), left (B->T).
      // Positive normal (-ty, tx) points:
      // - Top (L->R): down (so -hEdges[r][c] keeps shared edge exact!)
      // - Right (T->B): left
      // - Bottom (R->L): up
      // - Left (B->T): right
      const topSign = (-hEdges[r][c]) as -1 | 0 | 1;
      const rightSign = (-vEdges[r][c + 1]) as -1 | 0 | 1;
      const bottomSign = hEdges[r + 1][c];
      const leftSign = vEdges[r][c];

      const path = [
        `M ${x.toFixed(2)} ${y.toFixed(2)}`,
        buildEdgeSegment(x, y, x + cellW, y, topSign),
        buildEdgeSegment(x + cellW, y, x + cellW, y + cellH, rightSign),
        buildEdgeSegment(x + cellW, y + cellH, x, y + cellH, bottomSign),
        buildEdgeSegment(x, y + cellH, x, y, leftSign),
        'Z',
      ].join(' ');

      const cx = x + cellW * 0.5;
      const cy = y + cellH * 0.5;
      const vx = cx - centerAllX;
      const vy = cy - centerAllY;
      const vLen = Math.hypot(vx, vy) || 1;
      const radialBoost = 28 + ((index * 17) % 34);

      pieces.push({
        index,
        row: r,
        col: c,
        path,
        centerX: cx,
        centerY: cy,
        scatterX: Number(((vx / vLen) * radialBoost).toFixed(2)),
        scatterY: Number(((vy / vLen) * radialBoost - 18).toFixed(2)),
        scatterRotateDeg: Number((((index % 2 === 0 ? 1 : -1) * (4 + (index % 5) * 1.8))).toFixed(2)),
      });
    }
  }

  return {
    cols: safeCols,
    rows: safeRows,
    cellW,
    cellH,
    viewBoxWidth: width,
    viewBoxHeight: height,
    pieces,
  };
}
