import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let activeTexScale = 1;
let activeAnisotropy = 4;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas');
  c.width = Math.max(32, Math.round(w * activeTexScale));
  c.height = Math.max(32, Math.round(h * activeTexScale));
  const ctx = c.getContext('2d');
  if (ctx && activeTexScale !== 1) {
    ctx.scale(activeTexScale, activeTexScale);
  }
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = activeAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormalMap(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const dst = document.createElement('canvas');
  dst.width = w;
  dst.height = h;
  const dstCtx = dst.getContext('2d');
  const srcCtx = heightCanvas.getContext('2d');
  if (dstCtx && srcCtx && w > 2 && h > 2) {
    const srcData = srcCtx.getImageData(0, 0, w, h).data;
    const out = dstCtx.createImageData(w, h);
    const outData = out.data;
    const sample = (x: number, y: number): number => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return (srcData[(wy * w + wx) * 4] ?? 128) / 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (sample(x - 1, y) - sample(x + 1, y)) * strength;
        const dy = (sample(x, y - 1) - sample(x, y + 1)) * strength;
        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const idx = (y * w + x) * 4;
        outData[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
        outData[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
        outData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
        outData[idx + 3] = 255;
      }
    }
    dstCtx.putImageData(out, 0, 0);
  }
  const tex = new THREE.CanvasTexture(dst);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = activeAnisotropy;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Chữ trên biển dùng phông của quán. Phông tải xong sau lần vẽ đầu thì vẽ lại một lần. */
const SIGN_FONTS = ['400 40px Lalezar', '400 40px "Patrick Hand"'] as const;
let signFontsReady = false;

export function createPaintedTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  const paint = (): void => {
    if (!ctx) return;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    draw(ctx);
    ctx.restore();
  };
  paint();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (ctx && !signFontsReady && 'fonts' in document) {
    Promise.all(SIGN_FONTS.map((f) => document.fonts.load(f, 'Tiệm Ăn Đêm Hẻm Nhỏ')))
      .then(() => {
        signFontsReady = true;
        paint();
        tex.needsUpdate = true;
      })
      .catch(() => undefined);
  }
  return tex;
}

/** Cỡ chữ lớn nhất còn nằm gọn trong bề ngang cho phép. */
function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, size: number, maxWidth: number): void {
  ctx.font = `400 ${size}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxWidth) ctx.font = `400 ${Math.floor((size * maxWidth) / w)}px ${family}`;
}

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpCanvas?: HTMLCanvasElement;
  repeat?: readonly [number, number];
}

export interface BistroPBRBundle {
  woodFloorMat: THREE.MeshStandardMaterial;
  patioDeckMat: THREE.MeshStandardMaterial;
  tableWoodMat: THREE.MeshStandardMaterial;
  darkTimberMat: THREE.MeshStandardMaterial;
  slattedWoodMat: THREE.MeshStandardMaterial;
  limewashMat: THREE.MeshStandardMaterial;
  paintedWoodMat: THREE.MeshStandardMaterial;
  awningMat: THREE.MeshStandardMaterial;
  bambooRugMat: THREE.MeshStandardMaterial;
  wetAsphaltMat: THREE.MeshStandardMaterial;
  kitchenTileMat: THREE.MeshStandardMaterial;
  alleyPlasterMat: THREE.MeshStandardMaterial;
  corrugatedRoofMat: THREE.MeshStandardMaterial;
  brushedSteelMat: THREE.MeshStandardMaterial;
  castIronMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  copperMat: THREE.MeshStandardMaterial;
  warmCeramicMat: THREE.MeshStandardMaterial;
  darkStonewareMat: THREE.MeshStandardMaterial;
  norenFabricMat: THREE.MeshStandardMaterial;
  shojiWindowMat: THREE.MeshBasicMaterial;
  phoCabinetDecalMat: THREE.MeshBasicMaterial;
  vietTileDadoMat: THREE.MeshStandardMaterial;
  fridgeDisplayMat: THREE.MeshBasicMaterial;
  warmLightPoolMat: THREE.MeshBasicMaterial;
  signboardTex: THREE.CanvasTexture;
  chalkMenuTex: THREE.CanvasTexture;
  steamSpriteTex: THREE.CanvasTexture;
  glowSpriteTex: THREE.CanvasTexture;
  rippleSpriteTex: THREE.CanvasTexture;
  contactShadowMat: THREE.MeshBasicMaterial;
  neonTextures: {
    pho: THREE.CanvasTexture;
    ramen: THREE.CanvasTexture;
    alley: THREE.CanvasTexture;
    bunBo: THREE.CanvasTexture;
    traDa: THREE.CanvasTexture;
  };
  applyQualityTier: (lowQuality: boolean) => void;
  dispose: () => void;
}

function createWoodPlankPBR(
  seed: number,
  baseRgb: readonly [number, number, number],
  repeatX: number,
  repeatY: number
): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(seed);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  const planks = 8;
  const plankH = size / planks;

  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#808080';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#9e9e9e';
    ctxRgh.fillRect(0, 0, size, size);

    for (let row = 0; row < planks; row++) {
      const y0 = row * plankH;
      const shade = (rng() - 0.5) * 24;
      const r = Math.max(18, Math.min(240, Math.round(baseRgb[0] + shade)));
      const g = Math.max(12, Math.min(220, Math.round(baseRgb[1] + shade * 0.78)));
      const b = Math.max(8, Math.min(200, Math.round(baseRgb[2] + shade * 0.58)));

      ctxCol.fillStyle = `rgb(${r},${g},${b})`;
      ctxCol.fillRect(0, y0 + 2, size, plankH - 3);

      // Sự khác biệt độ bóng verni nhẹ từng ván gỗ
      const roughTone = Math.round(135 + rng() * 55);
      ctxRgh.fillStyle = `rgb(${roughTone},${roughTone},${roughTone})`;
      ctxRgh.fillRect(0, y0 + 2, size, plankH - 3);

      // Sớ gỗ mềm lượn tự nhiên
      const fibers = 16;
      for (let f = 0; f < fibers; f++) {
        const fy = y0 + 4 + (f / fibers) * (plankH - 8);
        const wave = (rng() - 0.5) * 8;
        ctxCol.strokeStyle = f % 3 === 0 ? 'rgba(20,10,4,0.22)' : 'rgba(255,220,175,0.06)';
        ctxCol.lineWidth = 1 + rng() * 1.4;
        ctxCol.beginPath();
        ctxCol.moveTo(0, fy);
        ctxCol.bezierCurveTo(size * 0.33, fy + wave, size * 0.66, fy - wave, size, fy);
        ctxCol.stroke();

        ctxBmp.strokeStyle = f % 2 === 0 ? 'rgba(40,40,40,0.35)' : 'rgba(210,210,210,0.25)';
        ctxBmp.lineWidth = 1.2;
        ctxBmp.beginPath();
        ctxBmp.moveTo(0, fy);
        ctxBmp.bezierCurveTo(size * 0.33, fy + wave, size * 0.66, fy - wave, size, fy);
        ctxBmp.stroke();
      }

      // Xước mảnh và vệt đáy ly trên lớp véc-ni.
      for (let i = 0; i < 12; i++) {
        const x = rng() * size;
        const y = y0 + rng() * plankH;
        ctxCol.strokeStyle = 'rgba(255,219,156,0.18)';
        ctxCol.lineWidth = 0.65;
        ctxCol.beginPath();
        ctxCol.moveTo(x, y);
        ctxCol.lineTo(x + rng() * 38, y + rng() * 5 - 2);
        ctxCol.stroke();
      }
      if (row === 1) {
        ctxCol.strokeStyle = 'rgba(64,31,10,0.21)';
        ctxCol.lineWidth = 2;
        ctxCol.beginPath();
        ctxCol.arc(size * 0.68, y0 + plankH / 2, 19, 0.3, 5.7);
        ctxCol.stroke();
      }
      // Mắt gỗ nhỏ tự nhiên
      if (rng() > 0.45) {
        const kx = 40 + rng() * (size - 80);
        const ky = y0 + plankH * (0.3 + rng() * 0.4);
        const rad = 5 + rng() * 7;
        const grad = ctxCol.createRadialGradient(kx, ky, 1, kx, ky, rad);
        grad.addColorStop(0, 'rgba(22,11,5,0.58)');
        grad.addColorStop(1, 'rgba(22,11,5,0)');
        ctxCol.fillStyle = grad;
        ctxCol.beginPath();
        ctxCol.ellipse(kx, ky, rad * 1.7, rad * 0.75, 0, 0, Math.PI * 2);
        ctxCol.fill();
      }

      // Khe nối ngang & dọc tạo rãnh ván thật
      ctxCol.fillStyle = 'rgba(14,7,3,0.72)';
      ctxCol.fillRect(0, y0, size, 2.5);
      ctxBmp.fillStyle = '#181818';
      ctxBmp.fillRect(0, y0, size, 3);
      ctxRgh.fillStyle = '#f0f0f0';
      ctxRgh.fillRect(0, y0, size, 3);

      const seamX = Math.round(((row * 163 + 90) % (size - 60)) + 30);
      ctxCol.fillRect(seamX, y0, 2, plankH);
      ctxBmp.fillRect(seamX, y0, 2, plankH);
    }
  }

  return {
    map: finalizeTexture(cCol, true, repeatX, repeatY),
    bumpMap: finalizeTexture(cBmp, false, repeatX, repeatY),
    roughnessMap: finalizeTexture(cRgh, false, repeatX, repeatY),
    bumpCanvas: cBmp,
    repeat: [repeatX, repeatY]
  };
}

/** Sàn gạch bông: mỗi viên bốn cánh, bốn viên ghép lại thành một vòng tròn. */
function createCementTileFloorPBR(): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(1968);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);
  if (ctxCol && ctxBmp && ctxRgh) {
    ctxBmp.fillStyle = '#b8b8b8';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#8c8c8c';
    ctxRgh.fillRect(0, 0, size, size);
    const n = 4;
    const t = size / n;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const x = gx * t;
        const y = gy * t;
        ctxCol.save();
        ctxCol.beginPath();
        ctxCol.rect(x, y, t, t);
        ctxCol.clip();
        ctxCol.fillStyle = '#a89f88';
        ctxCol.fillRect(x, y, t, t);
        // Cung tròn ở bốn góc
        for (const [cx, cy] of [[x, y], [x + t, y], [x, y + t], [x + t, y + t]] as const) {
          ctxCol.fillStyle = '#5f857d';
          ctxCol.beginPath();
          ctxCol.arc(cx, cy, t * 0.44, 0, Math.PI * 2);
          ctxCol.fill();
          ctxCol.fillStyle = '#a89f88';
          ctxCol.beginPath();
          ctxCol.arc(cx, cy, t * 0.33, 0, Math.PI * 2);
          ctxCol.fill();
          ctxCol.fillStyle = '#94614c';
          ctxCol.beginPath();
          ctxCol.arc(cx, cy, t * 0.17, 0, Math.PI * 2);
          ctxCol.fill();
        }
        // Hoa bốn cánh giữa viên
        const mx = x + t / 2;
        const my = y + t / 2;
        ctxCol.fillStyle = '#94614c';
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          ctxCol.beginPath();
          ctxCol.ellipse(mx + Math.cos(a) * t * 0.2, my + Math.sin(a) * t * 0.2, t * 0.17, t * 0.07, a, 0, Math.PI * 2);
          ctxCol.fill();
        }
        ctxCol.fillStyle = '#b08d50';
        ctxCol.beginPath();
        ctxCol.arc(mx, my, t * 0.075, 0, Math.PI * 2);
        ctxCol.fill();
        // Viên đậm viên nhạt, mòn chân đi
        const tone = rng();
        ctxCol.fillStyle = tone > 0.5 ? `rgba(255,244,214,${((tone - 0.5) * 0.24).toFixed(3)})` : `rgba(40,30,20,${((0.5 - tone) * 0.34).toFixed(3)})`;
        ctxCol.fillRect(x, y, t, t);
        ctxCol.restore();
        ctxCol.strokeStyle = 'rgba(52,44,36,0.62)';
        ctxCol.lineWidth = 2.5;
        ctxCol.strokeRect(x, y, t, t);
        ctxBmp.strokeStyle = '#303030';
        ctxBmp.lineWidth = 3;
        ctxBmp.strokeRect(x, y, t, t);
        const rv = Math.round(118 + rng() * 40);
        ctxRgh.fillStyle = `rgb(${rv},${rv},${rv})`;
        ctxRgh.fillRect(x + 2, y + 2, t - 4, t - 4);
      }
    }
    for (let i = 0; i < 900; i++) {
      ctxCol.fillStyle = rng() > 0.5 ? 'rgba(255,248,226,0.07)' : 'rgba(30,22,14,0.09)';
      ctxCol.fillRect(rng() * size, rng() * size, 2 + rng() * 9, 1.4);
    }
  }
  return {
    map: finalizeTexture(cCol, true, 6, 3.27),
    bumpMap: finalizeTexture(cBmp, false, 6, 3.27),
    roughnessMap: finalizeTexture(cRgh, false, 6, 3.27),
    bumpCanvas: cBmp,
    repeat: [6, 3.27]
  };
}

/** Hiên lát gạch tàu đỏ, có rêu ở mạch. */
function createTerracottaPBR(): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(155);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);
  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#3d4438';
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#2c2c2c';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#c8c8c8';
    ctxRgh.fillRect(0, 0, size, size);
    const n = 8;
    const t = size / n;
    for (let gy = 0; gy < n; gy++) {
      for (let gx = 0; gx < n; gx++) {
        const v = (rng() - 0.5) * 34;
        ctxCol.fillStyle = `rgb(${Math.round(138 + v)},${Math.round(74 + v * 0.6)},${Math.round(54 + v * 0.45)})`;
        ctxCol.fillRect(gx * t + 2, gy * t + 2, t - 4, t - 4);
        ctxCol.fillStyle = 'rgba(255,220,190,0.08)';
        ctxCol.fillRect(gx * t + 3, gy * t + 3, t - 6, 3);
        ctxBmp.fillStyle = '#cfcfcf';
        ctxBmp.fillRect(gx * t + 2, gy * t + 2, t - 4, t - 4);
        const rv = Math.round(90 + rng() * 70);
        ctxRgh.fillStyle = `rgb(${rv},${rv},${rv})`;
        ctxRgh.fillRect(gx * t + 2, gy * t + 2, t - 4, t - 4);
      }
    }
  }
  return {
    map: finalizeTexture(cCol, true, 5, 0.86),
    bumpMap: finalizeTexture(cBmp, false, 5, 0.86),
    roughnessMap: finalizeTexture(cRgh, false, 5, 0.86)
  };
}

/** Bạt che hiên sọc xanh trắng. */
function createAwningTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  if (ctx) {
    ctx.fillStyle = '#e8e6d8';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#1b6f6a';
    for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 32, 64);
  }
  return finalizeTexture(c, true, 2, 1);
}

function createWetAlleyAsphaltPBR(): PBRTextureSet {
  const size = 512;
  const rng = mulberry32(40491);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#182030';
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#7c7c7c';
    ctxBmp.fillRect(0, 0, size, size);
    // Mặt đường ẩm nói chung có độ nhám vừa (~0.52)
    ctxRgh.fillStyle = '#888888';
    ctxRgh.fillRect(0, 0, size, size);

    // Mạch đá hẻm lát cũ xen nhựa đường ẩm
    const rows = 8;
    const cols = 6;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const v = 22 + Math.round(rng() * 14);
        ctxCol.fillStyle = `rgb(${v},${v + 6},${v + 16})`;
        ctxCol.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        ctxCol.fillStyle = 'rgba(255,248,222,0.38)';
        ctxCol.fillRect(x + 2, y + 1, cw - 4, 1);
        ctxCol.fillStyle = 'rgba(86,53,29,0.18)';
        ctxCol.fillRect(x + 2, y + rh - 2, cw - 4, 1);
        ctxBmp.fillStyle = `rgb(${115 + Math.round(rng() * 35)},${115 + Math.round(rng() * 35)},${115 + Math.round(rng() * 35)})`;
        ctxBmp.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      }
    }

    // Hạt đá li ti nhựa đường
    for (let i = 0; i < 3600; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const bright = rng() > 0.5 ? 52 : 12;
      ctxCol.fillStyle = `rgba(${bright},${bright + 6},${bright + 14},0.22)`;
      ctxCol.fillRect(x, y, 2, 2);
      const bVal = rng() > 0.5 ? 165 : 75;
      ctxBmp.fillStyle = `rgba(${bVal},${bVal},${bVal},0.3)`;
      ctxBmp.fillRect(x, y, 2, 2);
    }

    // Các vũng nước mưa bóng loáng phản chiếu đèn (roughnessMap cực tối = siêu bóng!)
    for (let p = 0; p < 7; p++) {
      const px = rng() * size;
      const py = rng() * size;
      const rx = 45 + rng() * 75;
      const ry = 30 + rng() * 55;
      const gRgh = ctxRgh.createRadialGradient(px, py, 6, px, py, Math.max(rx, ry));
      gRgh.addColorStop(0, 'rgba(18,18,18,0.96)');
      gRgh.addColorStop(0.65, 'rgba(38,38,38,0.8)');
      gRgh.addColorStop(1, 'rgba(136,136,136,0)');
      ctxRgh.fillStyle = gRgh;
      ctxRgh.beginPath();
      ctxRgh.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctxRgh.fill();

      // Vũng nước hơi sẫm hơn asphalt khô xung quanh
      const gCol = ctxCol.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
      gCol.addColorStop(0, 'rgba(10,16,28,0.45)');
      gCol.addColorStop(1, 'rgba(10,16,28,0)');
      ctxCol.fillStyle = gCol;
      ctxCol.beginPath();
      ctxCol.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctxCol.fill();
    }
  }

  return {
    map: finalizeTexture(cCol, true, 5, 3),
    bumpMap: finalizeTexture(cBmp, false, 5, 3),
    roughnessMap: finalizeTexture(cRgh, false, 5, 3),
    bumpCanvas: cBmp,
    repeat: [5, 3]
  };
}

function createKitchenTilePBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(9917);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#8f7965';
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#2a2a2a';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#d8d8d8';
    ctxRgh.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off;
        const y = r * rh;
        const warm = Math.round(218 + (rng() - 0.5) * 29);
        ctxCol.fillStyle = `rgb(${warm},${warm - 10},${warm - 24})`;
        ctxCol.fillRect(x + 1, y + 1, cw - 2, rh - 2);
        ctxCol.fillStyle = 'rgba(255,248,222,0.38)';
        ctxCol.fillRect(x + 2, y + 1, cw - 4, 1);
        ctxCol.fillStyle = 'rgba(86,53,29,0.18)';
        ctxCol.fillRect(x + 2, y + rh - 2, cw - 4, 1);
        ctxBmp.fillStyle = '#dadada';
        ctxBmp.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        const rgh = Math.round(52 + rng() * 24);
        ctxRgh.fillStyle = `rgb(${rgh},${rgh},${rgh})`;
        ctxRgh.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      }
    }
    // Ám khói bếp ấm nhẹ phía dưới gạch men
    const patina = ctxCol.createLinearGradient(0, size * 0.55, 0, size);
    patina.addColorStop(0, 'rgba(60,34,16,0)');
    patina.addColorStop(1, 'rgba(60,34,16,0.28)');
    ctxCol.fillStyle = patina;
    ctxCol.fillRect(0, 0, size, size);
  }

  return {
    map: finalizeTexture(cCol, true, 5, 1.5),
    bumpMap: finalizeTexture(cBmp, false, 5, 1.5),
    roughnessMap: finalizeTexture(cRgh, false, 5, 1.5),
    bumpCanvas: cBmp,
    repeat: [5, 1.5]
  };
}

function createAlleyPlasterPBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(7731);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#2a303d';
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#808080';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#d4d4d4';
    ctxRgh.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 4 + rng() * 18;
      const tone = 30 + Math.round(rng() * 28);
      ctxCol.fillStyle = `rgba(${tone},${tone + 4},${tone + 10},0.16)`;
      ctxCol.beginPath();
      ctxCol.arc(x, y, rad, 0, Math.PI * 2);
      ctxCol.fill();

      const b = 100 + Math.round(rng() * 55);
      ctxBmp.fillStyle = `rgba(${b},${b},${b},0.18)`;
      ctxBmp.beginPath();
      ctxBmp.arc(x, y, rad * 0.7, 0, Math.PI * 2);
      ctxBmp.fill();
    }

    // Vết ẩm nước mưa rêu chân tường
    const damp = ctxCol.createLinearGradient(0, size * 0.6, 0, size);
    damp.addColorStop(0, 'rgba(12,18,24,0)');
    damp.addColorStop(1, 'rgba(12,20,22,0.52)');
    ctxCol.fillStyle = damp;
    ctxCol.fillRect(0, 0, size, size);
  }

  return {
    map: finalizeTexture(cCol, true, 2, 2),
    bumpMap: finalizeTexture(cBmp, false, 2, 2),
    roughnessMap: finalizeTexture(cRgh, false, 2, 2)
  };
}

function createCorrugatedRoofPBR(): PBRTextureSet {
  const size = 256;
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  if (ctxCol && ctxBmp && ctxRgh) {
    const ribs = 16;
    const rw = size / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = i * rw;
      const gc = ctxCol.createLinearGradient(x, 0, x + rw, 0);
      gc.addColorStop(0, '#173f40');
      gc.addColorStop(0.5, '#3b7d7a');
      gc.addColorStop(1, '#123536');
      ctxCol.fillStyle = gc;
      ctxCol.fillRect(x, 0, rw, size);

      const gb = ctxBmp.createLinearGradient(x, 0, x + rw, 0);
      gb.addColorStop(0, '#202020');
      gb.addColorStop(0.5, '#efefef');
      gb.addColorStop(1, '#202020');
      ctxBmp.fillStyle = gb;
      ctxBmp.fillRect(x, 0, rw, size);
    }
    // Viền rỉ sét mưa đêm tự nhiên ở mép mái tôn
    const rust = ctxCol.createLinearGradient(0, size * 0.68, 0, size);
    rust.addColorStop(0, 'rgba(120,53,15,0)');
    rust.addColorStop(1, 'rgba(124,45,18,0.42)');
    ctxCol.fillStyle = rust;
    ctxCol.fillRect(0, 0, size, size);

    ctxRgh.fillStyle = '#929292';
    ctxRgh.fillRect(0, 0, size, size);
  }

  return {
    map: finalizeTexture(cCol, true, 4, 1),
    bumpMap: finalizeTexture(cBmp, false, 4, 1),
    roughnessMap: finalizeTexture(cRgh, false, 4, 1),
    bumpCanvas: cBmp,
    repeat: [4, 1]
  };
}

function createBrushedSteelPBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(2026);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);

  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#bfc5cc';
    ctxCol.fillRect(0, 0, size, size);
    ctxBmp.fillStyle = '#808080';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#5c5c5c';
    ctxRgh.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y++) {
      const d = Math.round((rng() - 0.5) * 26);
      const v = Math.max(150, Math.min(220, 190 + d));
      ctxCol.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctxCol.fillRect(0, y, size, 1);
      const rv = Math.max(55, Math.min(130, 88 + d));
      ctxRgh.fillStyle = `rgb(${rv},${rv},${rv})`;
      ctxRgh.fillRect(0, y, size, 1);
    }
  }

  return {
    map: finalizeTexture(cCol, true, 2, 2),
    bumpMap: finalizeTexture(cBmp, false, 2, 2),
    roughnessMap: finalizeTexture(cRgh, false, 2, 2)
  };
}

function createSignboardTexture(): THREE.CanvasTexture {
  return createPaintedTexture(960, 196, (ctx) => {
    ctx.fillStyle = '#0e5a5a';
    ctx.fillRect(0, 0, 960, 196);
    // Sơn cũ, chỗ đậm chỗ nhạt
    for (let y = 0; y < 196; y += 7) {
      ctx.fillStyle = y % 14 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, 960, 4);
    }
    ctx.strokeStyle = '#eef5f1';
    ctx.lineWidth = 5;
    ctx.strokeRect(12, 12, 936, 172);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    fitFont(ctx, 'Tiệm Ăn Đêm Hẻm Nhỏ', 'Lalezar, sans-serif', 108, 860);
    ctx.fillStyle = '#8c2018';
    ctx.fillText('Tiệm Ăn Đêm Hẻm Nhỏ', 485, 119);
    ctx.fillStyle = '#ffc928';
    ctx.fillText('Tiệm Ăn Đêm Hẻm Nhỏ', 480, 114);
    ctx.fillStyle = '#eef5f1';
    fitFont(ctx, 'mì, phở, đồ nướng, mở từ chập tối', '"Patrick Hand", sans-serif', 42, 820);
    ctx.fillText('mì, phở, đồ nướng, mở từ chập tối', 480, 163);
  });
}

function createChalkMenuTexture(): THREE.CanvasTexture {
  return createPaintedTexture(512, 272, (ctx) => {
    ctx.fillStyle = '#f4f3e8';
    ctx.fillRect(0, 0, 512, 272);
    ctx.fillStyle = '#d8352a';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '400 48px Lalezar, sans-serif';
    ctx.fillText('Thực đơn', 256, 49);
    // Giá thấp nhất của từng bếp, khớp với trang Thực đơn trong sổ.
    const items: readonly (readonly [string, string])[] = [
      ['Mì, phở, miến', '28k'],
      ['Xiên, bò cuộn, bánh mì', '18k'],
      ['Gà, há cảo, khoai', '20k'],
      ['Trà, soda', '20k']
    ];
    ctx.font = '400 36px "Patrick Hand", sans-serif';
    items.forEach(([name, price], i) => {
      const y = 110 + i * 46;
      ctx.fillStyle = '#14231f';
      ctx.textAlign = 'left';
      ctx.fillText(name, 28, y);
      ctx.fillStyle = '#b3241b';
      ctx.textAlign = 'right';
      ctx.fillText(price, 484, y);
    });
  });
}

/** Hộp đèn mica dựng dọc, mỗi từ một hàng. */
function createLightboxTexture(lines: readonly string[], face: string, ink: string): THREE.CanvasTexture {
  return createPaintedTexture(160, 448, (ctx) => {
    ctx.fillStyle = face;
    ctx.fillRect(0, 0, 160, 448);
    // Bóng đèn tuýp bên trong hắt ra giữa sáng, mép tối
    const glow = ctx.createLinearGradient(0, 0, 160, 0);
    glow.addColorStop(0, 'rgba(0,0,0,0.34)');
    glow.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    glow.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 160, 448);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = 400 / Math.max(1, lines.length);
    lines.forEach((line, idx) => {
      fitFont(ctx, line, 'Lalezar, sans-serif', Math.min(104, step * 0.92), 132);
      ctx.fillText(line, 80, 34 + step * (idx + 0.5));
    });
  });
}

function createNorenFabricTexture(): THREE.CanvasTexture {
  return createPaintedTexture(384, 142, (ctx) => {
    ctx.fillStyle = '#1b2c52';
    ctx.fillRect(0, 0, 384, 142);
    for (let i = 0; i < 384; i += 4) {
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(0, i, 384, 1);
      ctx.fillRect(i, 0, 1, 142);
    }
    // Đường chỉ khâu tay chạy theo mép vải
    ctx.strokeStyle = '#d9dfe8';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]);
    ctx.strokeRect(14, 14, 356, 114);
    ctx.setLineDash([]);
  });
}

function createSteamSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    // 4 khối mây khói chồng mềm bất đối xứng tạo cảm giác hơi nóng tự nhiên
    const puffs: readonly [number, number, number, number][] = [
      [64, 64, 48, 0.28],
      [50, 56, 36, 0.24],
      [78, 60, 34, 0.22],
      [62, 78, 32, 0.2]
    ];
    for (const [x, y, rad, a] of puffs) {
      const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, `rgba(255, 248, 238, ${a})`);
      g.addColorStop(0.55, `rgba(240, 236, 232, ${a * 0.45})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0, 'rgba(255, 252, 235, 1)');
    g.addColorStop(0.28, 'rgba(255, 200, 105, 0.72)');
    g.addColorStop(0.65, 'rgba(245, 125, 35, 0.22)');
    g.addColorStop(1, 'rgba(245, 125, 35, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRippleSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.58)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBambooRugTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  if (ctx) {
    // Thảm cói/tre đan ấm cúng viền vải chàm đậm
    ctx.fillStyle = '#8b6840';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(255,232,188,0.14)' : 'rgba(30,18,8,0.16)';
      ctx.fillRect(16, y, 224, 3);
    }
    for (let x = 24; x < 240; x += 28) {
      ctx.fillStyle = 'rgba(42,24,10,0.22)';
      ctx.fillRect(x, 0, 2, 512);
    }
    // Viền vải chàm 2 bên
    ctx.fillStyle = '#1b2c4c';
    ctx.fillRect(0, 0, 18, 512);
    ctx.fillRect(238, 0, 18, 512);
    ctx.fillRect(0, 0, 256, 16);
    ctx.fillRect(0, 496, 256, 16);
    ctx.strokeStyle = '#dfa654';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 18, 216, 476);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTwoToneWallPBR(): PBRTextureSet {
  const size = 256;
  const rng = mulberry32(412);
  const [cCol, ctxCol] = makeCanvas(size, size);
  const [cBmp, ctxBmp] = makeCanvas(size, size);
  const [cRgh, ctxRgh] = makeCanvas(size, size);
  if (ctxCol && ctxBmp && ctxRgh) {
    ctxCol.fillStyle = '#c9ad63';
    ctxCol.fillRect(0, 0, size, size);
    ctxCol.fillStyle = '#2b7a74';
    ctxCol.fillRect(0, size * 0.5, size, size * 0.5);
    ctxCol.fillStyle = '#e9e2c8';
    ctxCol.fillRect(0, size * 0.485, size, size * 0.022);
    ctxBmp.fillStyle = '#808080';
    ctxBmp.fillRect(0, 0, size, size);
    ctxRgh.fillStyle = '#d8d8d8';
    ctxRgh.fillRect(0, 0, size, size);
    // Vôi loang, vài chỗ bong lộ hồ
    for (let i = 0; i < 260; i++) {
      const x = rng() * size;
      const y = rng() * size;
      ctxCol.fillStyle = rng() > 0.5 ? 'rgba(255,250,230,0.05)' : 'rgba(30,24,16,0.06)';
      ctxCol.beginPath();
      ctxCol.arc(x, y, 5 + rng() * 22, 0, Math.PI * 2);
      ctxCol.fill();
    }
    for (let i = 0; i < 7; i++) {
      ctxCol.fillStyle = 'rgba(205,196,176,0.6)';
      ctxCol.beginPath();
      ctxCol.ellipse(rng() * size, size * (0.55 + rng() * 0.42), 3 + rng() * 9, 2 + rng() * 5, rng() * 3, 0, Math.PI * 2);
      ctxCol.fill();
    }
  }
  return {
    map: finalizeTexture(cCol, true, 1, 1),
    bumpMap: finalizeTexture(cBmp, false, 1, 1),
    roughnessMap: finalizeTexture(cRgh, false, 1, 1)
  };
}

/**
 * Cửa sổ lá sách gỗ xanh rêu cổ Việt Nam có khe ánh đèn vàng ấm hắt qua (giữ tên key shojiWindowMat để tương thích).
 */
function createShojiWindowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  if (ctx) {
    const bg = ctx.createRadialGradient(128, 128, 22, 128, 128, 175);
    bg.addColorStop(0, '#ffe8a8');
    bg.addColorStop(0.65, '#f0b65c');
    bg.addColorStop(1, '#9c6229');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    // Các nan chớp gỗ xanh rêu nằm ngang
    for (let y = 14; y < 242; y += 16) {
      ctx.fillStyle = '#1f6b66';
      ctx.fillRect(14, y, 228, 10);
      ctx.fillStyle = '#3f938b';
      ctx.fillRect(14, y, 228, 3);
      ctx.fillStyle = 'rgba(255, 222, 148, 0.72)';
      ctx.fillRect(18, y + 10, 220, 4);
    }

    // Khung gỗ đôi cổ điển + đố giữa
    ctx.strokeStyle = '#174f4c';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 242, 242);
    ctx.fillStyle = '#174f4c';
    ctx.fillRect(122, 0, 12, 256);
    ctx.fillStyle = '#0f3a38';
    ctx.fillRect(114, 124, 28, 10);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Kính tủ xe Phở truyền thống Việt Nam có khung nhôm bạc và chữ đỏ-vàng hoài cổ.
 */
function createPhoCabinetDecalTexture(): THREE.CanvasTexture {
  return createPaintedTexture(256, 256, (ctx) => {
    const glassGrad = ctx.createLinearGradient(0, 0, 0, 256);
    glassGrad.addColorStop(0, 'rgba(255, 245, 220, 0.34)');
    glassGrad.addColorStop(0.55, 'rgba(248, 210, 150, 0.16)');
    glassGrad.addColorStop(1, 'rgba(255, 238, 200, 0.24)');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(0, 56);
    ctx.moveTo(190, 0);
    ctx.lineTo(42, 256);
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, 244, 244);

    ctx.fillStyle = 'rgba(153, 27, 27, 0.9)';
    ctx.fillRect(18, 20, 220, 54);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 24, 212, 46);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fde047';
    ctx.font = '400 46px Lalezar, sans-serif';
    ctx.fillText('Phở, mì', 128, 51);

    ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
    ctx.fillRect(36, 186, 184, 42);
    ctx.fillStyle = '#fef3c7';
    ctx.font = '400 30px "Patrick Hand", sans-serif';
    ctx.fillText('hành để riêng', 128, 207);
  });
}

/**
 * Gạch bông cổ điển Đông Dương ấm chạy chân tường bếp/sảnh tạo nét Việt Nam đặc trưng.
 */
function createVietTileDadoTexture(): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  if (ctx) {
    ctx.fillStyle = '#e7dcc8';
    ctx.fillRect(0, 0, size, size);
    const cell = 64;
    for (let gy = 0; gy < 4; gy++) {
      for (let gx = 0; gx < 4; gx++) {
        const x0 = gx * cell;
        const y0 = gy * cell;
        const alt = (gx + gy) % 2 === 0;
        ctx.fillStyle = alt ? '#dfd1b6' : '#c9b492';
        ctx.fillRect(x0 + 1, y0 + 1, cell - 2, cell - 2);

        const cx = x0 + cell / 2;
        const cy = y0 + cell / 2;
        ctx.fillStyle = alt ? '#355c52' : '#8c442d';
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.ellipse(
            cx + Math.cos(a) * 14,
            cy + Math.sin(a) * 14,
            10,
            6,
            a,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.fillStyle = '#d4a659';
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(66, 52, 40, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0, y0, cell, cell);
      }
    }
  }
  return finalizeTexture(c, true, 9, 1);
}

function createFridgeDisplayTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 384);
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, 384);
    bg.addColorStop(0, '#d8f3ff');
    bg.addColorStop(0.5, '#8ac7e6');
    bg.addColorStop(1, '#3a6684');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 384);

    const bottleColors = ['#ef4444', '#f59e0b', '#22c55e', '#38bdf8', '#fb923c', '#eab308'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = 88 + shelf * 82;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(10, sy, 236, 8);
      for (let b = 0; b < 6; b++) {
        const bx = 24 + b * 36;
        ctx.fillStyle = bottleColors[(shelf * 2 + b) % bottleColors.length]!;
        ctx.fillRect(bx, sy - 46, 22, 46);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(bx + 6, sy - 56, 10, 10);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(bx + 3, sy - 38, 4, 30);
      }
    }
    // Ánh phản chiếu kính chéo
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(140, 0);
    ctx.lineTo(25, 384);
    ctx.lineTo(0, 384);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWarmLightPoolTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 206, 122, 0.34)');
    g.addColorStop(0.5, 'rgba(245, 165, 66, 0.14)');
    g.addColorStop(1, 'rgba(245, 165, 66, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(6, 4, 3, 0.62)');
    g.addColorStop(0.55, 'rgba(8, 5, 4, 0.28)');
    g.addColorStop(1, 'rgba(8, 5, 4, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function markShared<T extends THREE.Material>(mat: T): T {
  mat.userData['shared'] = true;
  return mat;
}

export function createBistroPBRBundle(lowQuality = false): BistroPBRBundle {
  activeTexScale = lowQuality ? 0.5 : 1;
  activeAnisotropy = lowQuality ? 1 : 4;
  try {
    return buildBistroPBRBundle(lowQuality);
  } finally {
    activeTexScale = 1;
    activeAnisotropy = 4;
  }
}

function buildBistroPBRBundle(initialLowQuality: boolean): BistroPBRBundle {
  const disposables: (THREE.Texture | THREE.Material)[] = [];
  const trackTex = <T extends THREE.Texture>(tex: T): T => {
    tex.userData['shared'] = true;
    disposables.push(tex);
    return tex;
  };
  const trackSet = (s: PBRTextureSet): PBRTextureSet => {
    trackTex(s.map);
    trackTex(s.bumpMap);
    trackTex(s.roughnessMap);
    return s;
  };

  const floorSet = trackSet(createCementTileFloorPBR());
  const patioSet = trackSet(createTerracottaPBR());
  const tableSet = trackSet(createWoodPlankPBR(202, [142, 92, 52], 1.4, 1.4));
  const darkWoodSet = trackSet(createWoodPlankPBR(303, [62, 38, 22], 2.5, 2));
  const slattedSet = trackSet(createTwoToneWallPBR());
  const asphaltSet = trackSet(createWetAlleyAsphaltPBR());
  const tileSet = trackSet(createKitchenTilePBR());
  const plasterSet = trackSet(createAlleyPlasterPBR());
  const roofSet = trackSet(createCorrugatedRoofPBR());
  const steelSet = trackSet(createBrushedSteelPBR());

  const bambooRugTex = trackTex(createBambooRugTexture());
  const shojiTex = trackTex(createShojiWindowTexture());
  const phoCabinetTex = trackTex(createPhoCabinetDecalTexture());
  const vietTileTex = trackTex(createVietTileDadoTexture());
  const fridgeTex = trackTex(createFridgeDisplayTexture());
  const lightPoolTex = trackTex(createWarmLightPoolTexture());
  const norenTex = trackTex(createNorenFabricTexture());
  const signboardTex = trackTex(createSignboardTexture());
  const chalkMenuTex = trackTex(createChalkMenuTexture());
  const steamSpriteTex = trackTex(createSteamSpriteTexture());
  const glowSpriteTex = trackTex(createGlowSpriteTexture());
  const rippleSpriteTex = trackTex(createRippleSpriteTexture());
  const contactShadowTex = trackTex(createContactShadowTexture());
  const neonPho = trackTex(createLightboxTexture(['Phở', 'Bò'], '#d8352a', '#fff6d8'));
  const neonRamen = trackTex(createLightboxTexture(['Hủ', 'Tiếu'], '#ffc928', '#a3231a'));
  const neonAlley = trackTex(createLightboxTexture(['Sửa', 'Xe'], '#eef3ee', '#1f3a93'));
  const neonBunBo = trackTex(createLightboxTexture(['Bún', 'Bò', 'Huế'], '#0f6b4f', '#ffe27a'));
  const neonTraDa = trackTex(createLightboxTexture(['Trà', 'Đá'], '#2b6fb0', '#ffffff'));

  const woodFloorMat = markShared(
    new THREE.MeshStandardMaterial({
      map: floorSet.map,
      bumpMap: floorSet.bumpMap,
      bumpScale: 0.03,
      roughnessMap: floorSet.roughnessMap,
      roughness: 0.88,
      metalness: 0.02
    })
  );
  const patioDeckMat = markShared(
    new THREE.MeshStandardMaterial({
      map: patioSet.map,
      bumpMap: patioSet.bumpMap,
      bumpScale: 0.035,
      roughnessMap: patioSet.roughnessMap,
      roughness: 0.72,
      metalness: 0.05
    })
  );
  const tableWoodMat = markShared(
    new THREE.MeshStandardMaterial({
      map: tableSet.map,
      bumpMap: tableSet.bumpMap,
      bumpScale: 0.02,
      roughnessMap: tableSet.roughnessMap,
      roughness: 0.74,
      metalness: 0.03
    })
  );
  const darkTimberMat = markShared(
    new THREE.MeshStandardMaterial({
      map: darkWoodSet.map,
      bumpMap: darkWoodSet.bumpMap,
      bumpScale: 0.025,
      roughness: 0.84,
      metalness: 0.03
    })
  );
  const slattedWoodMat = markShared(
    new THREE.MeshStandardMaterial({
      map: slattedSet.map,
      bumpMap: slattedSet.bumpMap,
      bumpScale: 0.055,
      roughnessMap: slattedSet.roughnessMap,
      roughness: 0.72,
      metalness: 0.04
    })
  );
  const limewashMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xc9ad63,
      bumpMap: plasterSet.bumpMap,
      bumpScale: 0.03,
      roughness: 0.94,
      metalness: 0
    })
  );
  const paintedWoodMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x237069,
      bumpMap: tableSet.bumpMap,
      bumpScale: 0.012,
      roughness: 0.62,
      metalness: 0.02
    })
  );
  const awningMat = markShared(
    new THREE.MeshStandardMaterial({ map: trackTex(createAwningTexture()), roughness: 0.9, metalness: 0, side: THREE.DoubleSide })
  );
  const bambooRugMat = markShared(
    new THREE.MeshStandardMaterial({
      map: bambooRugTex,
      roughness: 0.9,
      metalness: 0.02
    })
  );
  const wetAsphaltMat = markShared(
    new THREE.MeshStandardMaterial({
      map: asphaltSet.map,
      bumpMap: asphaltSet.bumpMap,
      bumpScale: 0.05,
      roughnessMap: asphaltSet.roughnessMap,
      roughness: 0.92,
      metalness: 0.22
    })
  );
  const kitchenTileMat = markShared(
    new THREE.MeshStandardMaterial({
      map: tileSet.map,
      bumpMap: tileSet.bumpMap,
      bumpScale: 0.025,
      roughnessMap: tileSet.roughnessMap,
      roughness: 0.52,
      metalness: 0.05
    })
  );
  const alleyPlasterMat = markShared(
    new THREE.MeshStandardMaterial({
      map: plasterSet.map,
      bumpMap: plasterSet.bumpMap,
      bumpScale: 0.04,
      roughnessMap: plasterSet.roughnessMap,
      roughness: 0.92,
      metalness: 0.02
    })
  );
  const corrugatedRoofMat = markShared(
    new THREE.MeshStandardMaterial({
      map: roofSet.map,
      bumpMap: roofSet.bumpMap,
      bumpScale: 0.07,
      roughnessMap: roofSet.roughnessMap,
      roughness: 0.62,
      metalness: 0.58
    })
  );
  const brushedSteelMat = markShared(
    new THREE.MeshStandardMaterial({
      map: steelSet.map,
      roughnessMap: steelSet.roughnessMap,
      roughness: 0.4,
      metalness: 0.86
    })
  );
  const castIronMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x262524,
      roughness: 0.68,
      metalness: 0.62
    })
  );
  const brassMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xd9a043,
      roughness: 0.28,
      metalness: 0.88
    })
  );
  const copperMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xc86b3c,
      roughness: 0.26,
      metalness: 0.86
    })
  );
  const warmCeramicMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0xf4ece0,
      roughness: 0.22,
      metalness: 0.05
    })
  );
  const darkStonewareMat = markShared(
    new THREE.MeshStandardMaterial({
      color: 0x221f1d,
      roughness: 0.34,
      metalness: 0.12
    })
  );
  const norenFabricMat = markShared(
    new THREE.MeshStandardMaterial({
      map: norenTex,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide
    })
  );
  const shojiWindowMat = markShared(
    new THREE.MeshBasicMaterial({
      map: shojiTex,
      color: new THREE.Color(1.18, 1.05, 0.84),
      toneMapped: false
    })
  );
  const phoCabinetDecalMat = markShared(
    new THREE.MeshBasicMaterial({
      map: phoCabinetTex,
      transparent: true,
      side: THREE.DoubleSide
    })
  );
  const vietTileDadoMat = markShared(
    new THREE.MeshStandardMaterial({
      map: vietTileTex,
      roughness: 0.68,
      metalness: 0.04
    })
  );
  const fridgeDisplayMat = markShared(
    new THREE.MeshBasicMaterial({
      map: fridgeTex,
      color: new THREE.Color(1.18, 1.24, 1.32),
      toneMapped: false
    })
  );
  const warmLightPoolMat = markShared(
    new THREE.MeshBasicMaterial({
      map: lightPoolTex,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  const contactShadowMat = markShared(
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    })
  );

  disposables.push(
    woodFloorMat,
    patioDeckMat,
    tableWoodMat,
    darkTimberMat,
    slattedWoodMat,
    limewashMat,
    paintedWoodMat,
    awningMat,
    bambooRugMat,
    wetAsphaltMat,
    kitchenTileMat,
    alleyPlasterMat,
    corrugatedRoofMat,
    brushedSteelMat,
    castIronMat,
    brassMat,
    copperMat,
    warmCeramicMat,
    darkStonewareMat,
    norenFabricMat,
    shojiWindowMat,
    phoCabinetDecalMat,
    vietTileDadoMat,
    fridgeDisplayMat,
    warmLightPoolMat,
    contactShadowMat
  );

  const normalTargets: readonly {
    mat: THREE.MeshStandardMaterial;
    set: PBRTextureSet;
    strength: number;
    scale: number;
  }[] = [
    { mat: woodFloorMat, set: floorSet, strength: 2.2, scale: 0.45 },
    { mat: tableWoodMat, set: tableSet, strength: 1.6, scale: 0.32 },
    { mat: wetAsphaltMat, set: asphaltSet, strength: 2.8, scale: 0.62 },
    { mat: kitchenTileMat, set: tileSet, strength: 2.2, scale: 0.42 },
    { mat: corrugatedRoofMat, set: roofSet, strength: 3.2, scale: 0.68 }
  ];
  const normalMaps: (THREE.CanvasTexture | null)[] = normalTargets.map(() => null);
  const anisoTexList: THREE.CanvasTexture[] = [
    floorSet.map,
    patioSet.map,
    tableSet.map,
    darkWoodSet.map,
    asphaltSet.map,
    tileSet.map,
    plasterSet.map,
    roofSet.map,
    steelSet.map
  ];

  const applyQualityTier = (isLow: boolean): void => {
    const aniso = isLow ? 1 : 4;
    for (const tex of anisoTexList) {
      tex.anisotropy = aniso;
      tex.needsUpdate = true;
    }
    normalTargets.forEach((entry, idx) => {
      if (!isLow) {
        let nm = normalMaps[idx];
        if (!nm && entry.set.bumpCanvas && entry.set.repeat) {
          const prevAniso = activeAnisotropy;
          activeAnisotropy = aniso;
          nm = heightCanvasToNormalMap(
            entry.set.bumpCanvas,
            entry.strength,
            entry.set.repeat[0],
            entry.set.repeat[1]
          );
          activeAnisotropy = prevAniso;
          normalMaps[idx] = nm;
          disposables.push(nm);
          entry.set.bumpCanvas = undefined;
        }
        if (nm) {
          nm.anisotropy = aniso;
          entry.mat.normalMap = nm;
          entry.mat.normalScale.set(entry.scale, entry.scale);
          entry.mat.bumpMap = null;
        }
      } else {
        entry.mat.normalMap = null;
        entry.mat.bumpMap = entry.set.bumpMap;
      }
      entry.mat.needsUpdate = true;
    });
  };
  applyQualityTier(initialLowQuality);

  return {
    woodFloorMat,
    patioDeckMat,
    tableWoodMat,
    darkTimberMat,
    slattedWoodMat,
    limewashMat,
    paintedWoodMat,
    awningMat,
    bambooRugMat,
    wetAsphaltMat,
    kitchenTileMat,
    alleyPlasterMat,
    corrugatedRoofMat,
    brushedSteelMat,
    castIronMat,
    brassMat,
    copperMat,
    warmCeramicMat,
    darkStonewareMat,
    norenFabricMat,
    shojiWindowMat,
    phoCabinetDecalMat,
    vietTileDadoMat,
    fridgeDisplayMat,
    warmLightPoolMat,
    signboardTex,
    chalkMenuTex,
    steamSpriteTex,
    glowSpriteTex,
    rippleSpriteTex,
    contactShadowMat,
    neonTextures: {
      pho: neonPho,
      ramen: neonRamen,
      alley: neonAlley,
      bunBo: neonBunBo,
      traDa: neonTraDa
    },
    applyQualityTier,
    dispose: () => {
      for (const item of disposables) item.dispose();
    }
  };
}

/**
 * Tạo bản đồ phản xạ môi trường IBL (PMREM) đặc trưng cho hẻm mưa đêm ấm áp 2700K + ánh neon xa.
 * Giúp toàn bộ nồi inox, đồng, gạch men, nước dùng và mặt đường ướt phản chiếu ánh sáng chân thực!
 */
export function createNightAlleyEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0c1426);

  const panels: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  const addLightPanel = (
    w: number,
    h: number,
    color: number,
    pos: readonly [number, number, number],
    look: readonly [number, number, number]
  ): void => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(look[0], look[1], look[2]);
    envScene.add(mesh);
    panels.push({ geo, mat });
  };

  // Trần ấm tungsten trong quán (phản chiếu lên inox, mặt bàn & nước dùng)
  addLightPanel(10, 8, 0xffd28a, [0, 7, -1], [0, 0, 0]);
  // Ánh sáng bếp lửa ấm phía sau
  addLightPanel(9, 4, 0xff9a44, [0, 3, -7], [0, 1, 0]);
  // Phản xạ neon xanh lơ từ hẻm bên trái
  addLightPanel(6, 7, 0x38bdf8, [-9, 3.5, 4], [0, 0, 0]);
  // Phản xạ neon hồng san hô từ hẻm bên phải
  addLightPanel(6, 7, 0xfb7185, [9, 3.5, 4], [0, 0, 0]);
  // Ánh đèn đường vàng dịu từ phía trước hẻm
  addLightPanel(5, 5, 0xfbbf24, [0, 5, 9], [0, 0, 0]);

  const envRt = pmrem.fromScene(envScene, 0.045);
  for (const p of panels) {
    p.geo.dispose();
    p.mat.dispose();
  }
  pmrem.dispose();
  return envRt;
}
