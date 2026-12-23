import * as THREE from 'three';
import { createPaintedTexture, type BistroPBRBundle } from './ProceduralPBR.ts';

export interface AlleyWalker3D {
  root: THREE.Group;
  body: THREE.Group;
  direction: 1 | -1;
  speed: number;
  baseZ: number;
  phase: number;
}

export interface AlleyEnvironment3D {
  group: THREE.Group;
  floorMesh: THREE.Mesh;
  backWallGroup: THREE.Group;
  leftWallGroup: THREE.Group;
  rightWallGroup: THREE.Group;
  neonPuddles: THREE.Mesh[];
  fairyBulbMesh: THREE.InstancedMesh;
  fairyBulbPositions: readonly THREE.Vector3[];
  fairyBulbMat: THREE.MeshBasicMaterial;
  volumetricCones: THREE.Mesh[];
  acFanBlades: THREE.Group[];
  alleyWalkers: AlleyWalker3D[];
  flickerNeonMat: THREE.MeshBasicMaterial | null;
  clockHourHand: THREE.Group;
  clockMinuteHand: THREE.Group;
  eaveDripMesh: THREE.InstancedMesh;
  eaveDripPositions: THREE.Vector3[];
}

function buildInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  matrices: readonly THREE.Matrix4[],
  castShadow = false,
  receiveShadow = false
): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, matrices.length));
  for (let i = 0; i < matrices.length; i++) {
    inst.setMatrixAt(i, matrices[i]!);
  }
  inst.count = matrices.length;
  inst.instanceMatrix.needsUpdate = true;
  inst.castShadow = castShadow;
  inst.receiveShadow = receiveShadow;
  return inst;
}

function createNightSkyDome3D(): THREE.Group {
  const skyGroup = new THREE.Group();
  if (typeof document === 'undefined') return skyGroup;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Nền trong suốt + chỉ vẽ vầng chân trời mờ và các ngôi sao để scene.background 3 chủ đề & chu kỳ đêm hiện rõ!
    ctx.clearRect(0, 0, 512, 256);
    const horizonGlow = ctx.createLinearGradient(0, 120, 0, 256);
    horizonGlow.addColorStop(0, 'rgba(0, 0, 0, 0)');
    horizonGlow.addColorStop(0.65, 'rgba(30, 42, 68, 0.24)');
    horizonGlow.addColorStop(1, 'rgba(8, 12, 22, 0.45)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, 120, 512, 136);

    // Các ngôi sao đêm mờ tự nhiên (seed cố định để nhất quán)
    let seed = 4242;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 160; i++) {
      const sx = rnd() * 512;
      const sy = rnd() * 145;
      const r = 0.4 + rnd() * 1.15;
      const alpha = 0.32 + rnd() * 0.62;
      ctx.fillStyle = `rgba(232, 242, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const skyTex = new THREE.CanvasTexture(canvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(62, 20, 14),
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false
    })
  );
  skyGroup.add(dome);

  // Vầng trăng lưỡi liềm HDR trong suốt (hòa tự nhiên với mọi màu trời Hoàng hôn/Rạng sáng & 3 chủ đề)
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = 128;
  moonCanvas.height = 128;
  const mctx = moonCanvas.getContext('2d');
  if (mctx) {
    mctx.clearRect(0, 0, 128, 128);
    mctx.fillStyle = '#ffffff';
    mctx.beginPath();
    mctx.arc(64, 64, 52, 0, Math.PI * 2);
    mctx.fill();
    mctx.globalCompositeOperation = 'destination-out';
    mctx.beginPath();
    mctx.arc(82, 52, 44, 0, Math.PI * 2);
    mctx.fill();
  }
  const moonTex = new THREE.CanvasTexture(moonCanvas);
  moonTex.colorSpace = THREE.SRGBColorSpace;
  const moonDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 4.4),
    new THREE.MeshBasicMaterial({
      map: moonTex,
      color: new THREE.Color(1.45, 1.5, 1.72),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false
    })
  );
  moonDisc.position.set(-18, 22, -26);
  moonDisc.lookAt(0, 0, 0);
  skyGroup.add(moonDisc);
  return skyGroup;
}

function createUmbrellaWalker3D(
  coatColor: number,
  umbrellaColor: number,
  pbr: BistroPBRBundle
): {
  root: THREE.Group;
  body: THREE.Group;
} {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), pbr.contactShadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeac7a8, roughness: 0.65 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.72, 8), darkMat);
  legs.position.y = 0.36;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.74, 10), coatMat);
  torso.position.y = 1.02;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
  head.position.y = 1.54;

  const umbrella = new THREE.Group();
  umbrella.position.set(0.08, 1.48, 0.1);
  umbrella.rotation.z = -0.14;
  umbrella.rotation.x = 0.16;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.85, 6), darkMat);
  shaft.position.y = 0.28;
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 0.28, 10, 1, true),
    new THREE.MeshStandardMaterial({
      color: umbrellaColor,
      roughness: 0.28,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    })
  );
  canopy.position.y = 0.62;
  umbrella.add(shaft, canopy);

  body.add(legs, torso, head, umbrella);
  return { root, body };
}

function createClassicBicycle3D(x: number, z: number, rotY: number, pbr: BistroPBRBundle): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, -0.08, z);
  g.rotation.y = rotY;
  g.rotation.z = -0.14; // Dựa nghiêng nhẹ vào tường hẻm!

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.38, metalness: 0.45 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.86 });

  for (const wx of [-0.52, 0.52]) {
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.032, 8, 18), tireMat);
    wheel.position.set(wx, 0.31, 0);
    g.add(wheel);
  }
  const bar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 6), frameMat);
  bar1.rotation.z = Math.PI / 2 - 0.15;
  bar1.position.set(0, 0.62, 0);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 6), frameMat);
  fork.position.set(0.45, 0.62, 0);
  fork.rotation.z = 0.22;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.48, 6), pbr.brushedSteelMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0.38, 0.94, 0);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.32), pbr.tableWoodMat);
  basket.position.set(0.56, 0.78, 0);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.14), pbr.darkTimberMat);
  seat.position.set(-0.28, 0.78, 0);
  g.add(bar1, fork, handle, basket, seat);
  return g;
}

/**
 * Kiến trúc Quán Ăn Đêm Hẻm Nhỏ 3D mở rộng (3 khu vực: Bếp mở lớn + Phòng ăn gỗ ấm + Hiên ngắm mưa ngoài trời & Phố hẻm sâu)
 */
export function createAlleyWorld3D(pbr: BistroPBRBundle): AlleyEnvironment3D {
  const group = new THREE.Group();
  const backWallGroup = new THREE.Group();
  const leftWallGroup = new THREE.Group();
  const rightWallGroup = new THREE.Group();
  group.add(backWallGroup, leftWallGroup, rightWallGroup);
  group.add(createNightSkyDome3D());

  const neonPuddles: THREE.Mesh[] = [];
  const fairyBulbPositions: THREE.Vector3[] = [];
  const volumetricCones: THREE.Mesh[] = [];
  const acFanBlades: THREE.Group[] = [];
  const alleyWalkers: AlleyWalker3D[] = [];
  const tmpInst = new THREE.Object3D();

  // 1. Sàn chính trong quán mở rộng (18.0 x 9.8) + thảm tre lối đi trung tâm + ánh sáng hồ ấm trên sàn gỗ
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.32, 9.8), pbr.woodFloorMat);
  floorMesh.position.set(0, -0.16, -0.1);
  floorMesh.receiveShadow = true;
  floorMesh.name = 'bistro-floor';
  group.add(floorMesh);

  // Hồ ánh sáng vàng ấm dịu hắt xuống mặt gỗ (gom vào 1 InstancedMesh)
  const poolMatrices: THREE.Matrix4[] = [];
  for (const [lx, lz, rad] of [
    [-4.8, 0.35, 3.1],
    [4.8, 0.35, 3.1],
    [-4.8, 3.15, 3.0],
    [4.8, 3.15, 3.0],
    [0, -1.8, 4.6]
  ] as const) {
    tmpInst.position.set(lx, 0.008, lz);
    tmpInst.rotation.set(-Math.PI / 2, 0, 0);
    tmpInst.scale.set(rad, rad, 1);
    tmpInst.updateMatrix();
    poolMatrices.push(tmpInst.matrix.clone());
  }
  group.add(buildInstanced(new THREE.PlaneGeometry(1, 1), pbr.warmLightPoolMat, poolMatrices));

  // Nẹp đồng ngăn ngưỡng cửa & thảm dệt đỏ đón khách
  const brassStrip = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.025, 0.09), pbr.brassMat);
  brassStrip.position.set(0, 0.012, 4.78);
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.035, 0.96),
    new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.95 })
  );
  welcomeMat.position.set(0, 0.018, 4.24);
  welcomeMat.receiveShadow = true;
  group.add(brassStrip, welcomeMat);

  // 2. Sân hiên gỗ ngoài trời ngắm mưa (Patio mở rộng z = 4.8..7.9) + bồn trúc xanh ngăn lề đường!
  const patioDeck = new THREE.Mesh(new THREE.BoxGeometry(18.0, 0.24, 3.1), pbr.patioDeckMat);
  patioDeck.position.set(0, -0.16, 6.35);
  patioDeck.receiveShadow = true;
  group.add(patioDeck);

  // Mái hiên phụ 2 bên cánh sân hiên (không chắn trung tâm & bàn patio!)
  for (const sx of [-7.55, 7.55]) {
    const wingEave = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.04, 3.2), pbr.awningMat);
    wingEave.position.set(sx * 1.09, 3.02, 6.35);
    wingEave.rotation.z = sx < 0 ? 0.14 : -0.14;
    group.add(wingEave);
  }

  // 4 bồn cây trúc xanh tươi (gom toàn bộ thân bồn, thân trúc & tán lá vào 5 InstancedMesh — giảm >50 draw calls!)
  const planterSpecs: readonly [number, number, number, number, number][] = [
    [-8.3, -0.04, 6.35, 0.72, 2.4],
    [8.3, -0.04, 6.35, 0.72, 2.4],
    [-5.0, -0.04, 7.65, 2.5, 0.56],
    [5.0, -0.04, 7.65, 2.5, 0.56]
  ];
  const pBoxMats: THREE.Matrix4[] = [];
  const pRimMats: THREE.Matrix4[] = [];
  const pSoilMats: THREE.Matrix4[] = [];
  const stalkMats: THREE.Matrix4[] = [];
  const crownMats: THREE.Matrix4[] = [];
  for (const [px, py, pz, w, d] of planterSpecs) {
    tmpInst.position.set(px, py + 0.28, pz);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(w, 0.56, d);
    tmpInst.updateMatrix();
    pBoxMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(px, py + 0.57, pz);
    tmpInst.scale.set(w + 0.08, 0.06, d + 0.08);
    tmpInst.updateMatrix();
    pRimMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(px, py + 0.54, pz);
    tmpInst.scale.set(w - 0.1, 0.06, d - 0.1);
    tmpInst.updateMatrix();
    pSoilMats.push(tmpInst.matrix.clone());

    const count = Math.max(3, Math.round(Math.max(w, d) * 2.2));
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const sx = px + (w >= d ? t * (w - 0.35) : ((i % 2) - 0.5) * 0.2);
      const sz = pz + (d > w ? t * (d - 0.35) : ((i % 2) - 0.5) * 0.18);
      const h = 1.15 + (i % 3) * 0.34;
      tmpInst.position.set(sx, py + 0.54 + h * 0.5, sz);
      tmpInst.rotation.set(0, 0, (i % 2 === 0 ? 1 : -1) * 0.06);
      tmpInst.scale.set(1, h, 1);
      tmpInst.updateMatrix();
      stalkMats.push(tmpInst.matrix.clone());

      // Mỗi thân một chùm lá dài rủ ra xung quanh
      const leaves = 6;
      for (let k = 0; k < leaves; k++) {
        const a = (k / leaves) * Math.PI * 2 + i * 0.7;
        const len = 0.46 + ((i + k) % 3) * 0.09;
        tmpInst.position.set(sx + Math.cos(a) * len * 0.42, py + 0.6 + h - (k % 2) * 0.12, sz + Math.sin(a) * len * 0.42);
        tmpInst.rotation.set(0, -a, 0);
        tmpInst.rotateZ(k % 2 === 0 ? 0.42 : -0.22);
        tmpInst.scale.set(len * 0.5, 0.018, 0.075);
        tmpInst.updateMatrix();
        crownMats.push(tmpInst.matrix.clone());
      }
    }
  }
  group.add(
    buildInstanced(new THREE.BoxGeometry(1, 1, 1), pbr.darkTimberMat, pBoxMats, true, true),
    buildInstanced(new THREE.BoxGeometry(1, 1, 1), pbr.tableWoodMat, pRimMats),
    buildInstanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.96 }), pSoilMats),
    buildInstanced(
      new THREE.CylinderGeometry(0.032, 0.042, 1, 7),
      new THREE.MeshStandardMaterial({ color: 0x4d7c3f, roughness: 0.55 }),
      stalkMats
    ),
    buildInstanced(
      new THREE.SphereGeometry(1, 7, 5),
      new THREE.MeshStandardMaterial({ color: 0x3f8a45, roughness: 0.7 }),
      crownMats
    )
  );

  // 5 Chậu cây xanh lá lớn (gom 40 mesh vào 3 InstancedMesh)
  const pottedSpecs: readonly [number, number, number, number][] = [
    [-8.2, 0, 3.55, 1.15],
    [-8.2, 0, -4.25, 0.95],
    [8.2, 0, -4.25, 0.95],
    [-2.05, -0.04, 7.55, 0.95],
    [2.05, -0.04, 7.55, 0.95]
  ];
  const potShadowMats: THREE.Matrix4[] = [];
  const potBodyMats: THREE.Matrix4[] = [];
  const potFrondMats: THREE.Matrix4[] = [];
  for (const [px, py, pz, sc] of pottedSpecs) {
    tmpInst.position.set(px, py + 0.015 * sc, pz);
    tmpInst.rotation.set(-Math.PI / 2, 0, 0);
    tmpInst.scale.set(0.85 * sc, 0.85 * sc, 1);
    tmpInst.updateMatrix();
    potShadowMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(px, py + 0.19 * sc, pz);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.setScalar(sc);
    tmpInst.updateMatrix();
    potBodyMats.push(tmpInst.matrix.clone());

    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      tmpInst.position.set(
        px + Math.cos(a) * 0.22 * sc,
        py + (0.56 + (i % 2) * 0.16) * sc,
        pz + Math.sin(a) * 0.22 * sc
      );
      tmpInst.rotation.set(0.35 * Math.sin(a), -a, -0.35 * Math.cos(a));
      tmpInst.scale.set(1.3 * sc, 0.35 * sc, 0.72 * sc);
      tmpInst.updateMatrix();
      potFrondMats.push(tmpInst.matrix.clone());
    }
  }
  group.add(
    buildInstanced(new THREE.PlaneGeometry(1, 1), pbr.contactShadowMat, potShadowMats),
    buildInstanced(
      new THREE.CylinderGeometry(0.26, 0.19, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: 0x9a4826, roughness: 0.72 }),
      potBodyMats,
      true
    ),
    buildInstanced(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a6838, roughness: 0.72 }),
      potFrondMats
    )
  );

  // Bậc đá vỉa hè & mặt đường nhựa ướt mở rộng (z = 8.0..20.0)
  const stoneCurbMat = new THREE.MeshStandardMaterial({ color: 0x3b404c, roughness: 0.82 });
  const frontCurb = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.16, 0.58), stoneCurbMat);
  frontCurb.position.set(0, -0.1, 8.15);
  frontCurb.receiveShadow = true;
  group.add(frontCurb);

  const alleyRoad = new THREE.Mesh(new THREE.PlaneGeometry(48, 22), pbr.wetAsphaltMat);
  alleyRoad.rotation.x = -Math.PI / 2;
  alleyRoad.position.set(0, -0.08, 14.5);
  alleyRoad.receiveShadow = true;
  group.add(alleyRoad);

  const outerDarkGround = new THREE.Mesh(
    new THREE.PlaneGeometry(58, 36),
    new THREE.MeshStandardMaterial({ color: 0x080d18, roughness: 0.96 })
  );
  outerDarkGround.rotation.x = -Math.PI / 2;
  outerDarkGround.position.set(0, -0.12, -2);
  group.add(outerDarkGround);

  // Vạch sơn lề vàng mờ (1 InstancedMesh) + 2 nắp cống gang & nắp hố ga tròn ngoài đường hẻm
  const roadLineMat = new THREE.MeshBasicMaterial({ color: 0xd9a043, transparent: true, opacity: 0.34 });
  const dashMats: THREE.Matrix4[] = [];
  for (let i = -3; i <= 3; i++) {
    tmpInst.position.set(i * 3.8, -0.068, 11.4);
    tmpInst.rotation.set(-Math.PI / 2, 0, 0);
    tmpInst.scale.set(1, 1, 1);
    tmpInst.updateMatrix();
    dashMats.push(tmpInst.matrix.clone());
  }
  group.add(buildInstanced(new THREE.PlaneGeometry(2.1, 0.14), roadLineMat, dashMats));
  for (const gx of [-5.8, 5.8]) {
    const grate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.02, 0.56), pbr.castIronMat);
    grate.position.set(gx, -0.068, 8.65);
    group.add(grate);
  }
  const manhole = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.02, 16), pbr.castIronMat);
  manhole.position.set(1.8, -0.07, 10.6);
  group.add(manhole);

  // 6 Vũng ánh sáng neon phản chiếu kéo dài trên mặt đường ướt
  const puddleDefs: readonly [number, number, number, number, number][] = [
    [-7.4, 10.2, 1.45, 2.8, 0x38bdf8],
    [7.2, 10.4, 1.4, 2.7, 0xfb7185],
    [-2.4, 10.8, 1.5, 2.2, 0xf59e0b],
    [2.8, 10.6, 1.35, 2.3, 0x4ade80],
    [0, 9.2, 2.6, 1.7, 0xf5b963],
    [-4.8, 12.1, 1.6, 2.0, 0xc084fc]
  ];
  for (const [px, pz, rx, rz, col] of puddleDefs) {
    const pMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        color: col,
        map: pbr.glowSpriteTex,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    pMesh.rotation.x = -Math.PI / 2;
    pMesh.scale.set(rx, rz, 1);
    pMesh.position.set(px, -0.064, pz);
    group.add(pMesh);
    neonPuddles.push(pMesh);
  }

  // 3. Tường bếp hậu cảnh rộng lớn (18.2m): gom vào backWallGroup để Auto-Cutaway khi xoay 360° ra sau!
  const lowerBackWall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 2.5, 0.34), pbr.kitchenTileMat);
  lowerBackWall.position.set(0, 1.25, -5.12);
  lowerBackWall.receiveShadow = true;
  backWallGroup.add(lowerBackWall);

  const upperBackWall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 1.9, 0.36), pbr.limewashMat);
  upperBackWall.position.set(0, 3.45, -5.14);
  upperBackWall.receiveShadow = true;
  backWallGroup.add(upperBackWall);

  const wallChairRail = new THREE.Mesh(new THREE.BoxGeometry(18.3, 0.1, 0.42), pbr.paintedWoodMat);
  wallChairRail.position.set(0, 2.52, -5.08);
  backWallGroup.add(wallChairRail);

  // Dải gạch bông Đông Dương chạy dọc chân tường bếp tạo nét Hẻm Đêm Việt Nam ấm áp
  const tileDado = new THREE.Mesh(new THREE.PlaneGeometry(18.0, 0.88), pbr.vietTileDadoMat);
  tileDado.position.set(0, 0.44, -4.93);
  backWallGroup.add(tileDado);

  // 2 khung cửa sổ lá sách gỗ xanh rêu phía góc trái & góc phải tường sau
  for (const sx of [-7.75, 7.75]) {
    const sFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.35, 0.12), pbr.paintedWoodMat);
    sFrame.position.set(sx, 2.25, -4.94);
    const sGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.18), pbr.shojiWindowMat);
    sGlass.position.set(sx, 2.25, -4.87);
    backWallGroup.add(sFrame, sGlass);
  }

  // Tường hông trái & phải ốp lam gỗ dọc (slattedWoodMat) — gom vào leftWallGroup / rightWallGroup cho Auto-Cutaway 360°!
  const leftWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.6, 5.4), pbr.slattedWoodMat);
  leftWallBack.position.set(-8.96, 1.8, -2.4);
  leftWallBack.receiveShadow = true;
  const leftWallFront = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.1, 4.8), pbr.slattedWoodMat);
  leftWallFront.position.set(-8.96, 1.05, 2.6);
  leftWallFront.receiveShadow = true;
  leftWallGroup.add(leftWallBack, leftWallFront);

  const rightWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.2, 5.4), pbr.slattedWoodMat);
  rightWallBack.position.set(8.96, 1.6, -2.4);
  rightWallBack.receiveShadow = true;
  const rightWallFront = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.7, 4.8), pbr.slattedWoodMat);
  rightWallFront.position.set(8.96, 0.85, 2.6);
  rightWallFront.receiveShadow = true;
  rightWallGroup.add(rightWallBack, rightWallFront);

  // Ô cửa sổ lá sách lớn trên tường trái & đèn gắn tường bằng đồng 2 bên phòng ăn
  const leftShojiFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.2, 1.9), pbr.paintedWoodMat);
  leftShojiFrame.position.set(-8.74, 2.45, -1.9);
  const leftShoji = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 1.02), pbr.shojiWindowMat);
  leftShoji.rotation.y = Math.PI / 2;
  leftShoji.position.set(-8.66, 2.45, -1.9);
  leftWallGroup.add(leftShojiFrame, leftShoji);

  const sconceGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.48, 0.85), toneMapped: false });
  for (const [wx, wz] of [[-8.66, 1.6], [-8.66, 3.6], [8.66, 1.6], [8.66, 3.6]] as const) {
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.16), pbr.brassMat);
    backplate.position.set(wx, 1.55, wz);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), sconceGlowMat);
    orb.position.set(wx + (wx < 0 ? 0.12 : -0.12), 1.58, wz);
    if (wx < 0) leftWallGroup.add(backplate, orb);
    else rightWallGroup.add(backplate, orb);
  }

  // Kệ gỗ treo bên trái cho Mèo Tam Thể & Đài Radio Lo-Fi
  const catShelf = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 2.75), pbr.tableWoodMat);
  catShelf.position.set(-8.32, 1.16, -1.15);
  catShelf.castShadow = true;
  catShelf.receiveShadow = true;
  group.add(catShelf);
  for (const bz of [-2.15, -0.15]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.08), pbr.castIronMat);
    bracket.position.set(-8.46, 1.05, bz);
    bracket.rotation.z = 0.35;
    group.add(bracket);
  }

  // 4. Tủ Lạnh Kính Trưng Bày Nước Giải Khát (góc trái bếp) + Quầy Thu Ngân & Gói Mang Về (góc phải bếp)!
  const fridge = new THREE.Group();
  fridge.position.set(-8.05, 0, -3.55);
  fridge.rotation.y = 0.28;
  const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.08, 0.84), pbr.brushedSteelMat);
  fridgeBody.position.y = 1.04;
  fridgeBody.castShadow = true;
  const fridgeGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.64), pbr.fridgeDisplayMat);
  fridgeGlass.position.set(0, 1.12, 0.43);
  const fridgeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 6), pbr.castIronMat);
  fridgeHandle.position.set(0.41, 1.1, 0.46);
  fridge.add(fridgeBody, fridgeGlass, fridgeHandle);
  group.add(fridge);

  const cashier = new THREE.Group();
  cashier.position.set(7.85, 0, -3.4);
  cashier.rotation.y = -0.3;
  const cashDesk = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.98, 0.92), pbr.paintedWoodMat);
  cashDesk.position.y = 0.49;
  cashDesk.castShadow = true;
  const cashTop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 1.02), pbr.tableWoodMat);
  cashTop.position.y = 1.0;
  const register = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.38), pbr.brassMat);
  register.position.set(-0.28, 1.2, -0.05);
  const deskLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.28, 10), pbr.brassMat);
  deskLampBase.position.set(0.44, 1.18, -0.18);
  const deskLampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.85, 1.42, 0.8), toneMapped: false })
  );
  deskLampShade.position.set(0.44, 1.38, -0.18);
  // 2 túi giấy mang về & ấm trà sứ đặt trên quầy thu ngân
  const bagMat = new THREE.MeshStandardMaterial({ color: 0xc89f6d, roughness: 0.88 });
  for (let i = 0; i < 2; i++) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.14), bagMat);
    bag.position.set(0.2 + i * 0.24, 1.2, 0.22);
    cashier.add(bag);
  }
  cashier.add(cashDesk, cashTop, register, deskLampBase, deskLampShade);
  group.add(cashier);

  // 5. Chụp hút khói inox cỡ lớn spanning 4 Trạm + Đèn treo đồng công nghiệp + Đạo cụ bếp phong phú
  const hoodCanopy = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.5, 1.25), pbr.brushedSteelMat);
  hoodCanopy.position.set(0, 3.02, -4.35);
  hoodCanopy.castShadow = true;
  group.add(hoodCanopy);

  for (const dx of [-3.2, 3.2]) {
    const hoodDuct = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.7, 0.72), pbr.brushedSteelMat);
    hoodDuct.position.set(dx, 3.6, -4.6);
    group.add(hoodDuct);
  }

  const hoodLightStrip = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 0.05, 0.14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.45, 0.92), toneMapped: false })
  );
  hoodLightStrip.position.set(0, 2.76, -4.02);
  group.add(hoodLightStrip);

  // 3 Đèn chao đồng treo thấp thanh lịch phía trên khu vực quầy bếp (3 InstancedMesh)
  const pCordMats: THREE.Matrix4[] = [];
  const pShadeMats: THREE.Matrix4[] = [];
  const pBulbMats: THREE.Matrix4[] = [];
  for (const px of [-3.5, 0, 3.5]) {
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(1, 1, 1);
    tmpInst.position.set(px, 3.55, -2.55);
    tmpInst.updateMatrix();
    pCordMats.push(tmpInst.matrix.clone());
    tmpInst.position.set(px, 3.12, -2.55);
    tmpInst.updateMatrix();
    pShadeMats.push(tmpInst.matrix.clone());
    tmpInst.position.set(px, 3.04, -2.55);
    tmpInst.updateMatrix();
    pBulbMats.push(tmpInst.matrix.clone());
  }
  group.add(
    buildInstanced(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), pbr.castIronMat, pCordMats),
    buildInstanced(new THREE.ConeGeometry(0.26, 0.18, 14, 1, true), pbr.brassMat, pShadeMats),
    buildInstanced(new THREE.SphereGeometry(0.075, 8, 8), sconceGlowMat, pBulbMats)
  );

  // Bảng thực đơn phấn & thanh treo dụng cụ gọn cao (tránh chồng cửa sổ Shoji phải & kệ gia vị)
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 1.14, 0.07),
    new THREE.MeshStandardMaterial({ map: pbr.chalkMenuTex, roughness: 0.78 })
  );
  menuBoard.position.set(5.15, 2.58, -4.9);
  backWallGroup.add(menuBoard);

  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 3.1, 8), pbr.brassMat);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(-4.55, 2.54, -4.88);
  backWallGroup.add(rail);

  // Tờ giấy ghi tay cạnh bếp, chỉ vẽ một lần khi dựng quán.
  if (typeof document !== 'undefined') {
    const noteMap = createPaintedTexture(384, 244, (pen) => {
      pen.fillStyle = '#f7f8f4';
      pen.fillRect(0, 0, 384, 244);
      pen.fillStyle = 'rgba(232,214,150,0.95)';
      pen.fillRect(140, 0, 104, 30);
      pen.textAlign = 'center';
      pen.fillStyle = '#1f3a93';
      pen.font = '400 58px "Patrick Hand", sans-serif';
      pen.fillText('Ăn thêm hành', 192, 118);
      pen.fillText('cứ nói cô nha!', 192, 186);
    });
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.432), new THREE.MeshBasicMaterial({ map: noteMap }));
    note.position.set(-5.04, 1.87, -4.87);
    note.rotation.z = -0.047;
    backWallGroup.add(note);
  }
  const utensilHandleMats: THREE.Matrix4[] = [];
  const utensilSteelTipMats: THREE.Matrix4[] = [];
  const utensilCopperTipMats: THREE.Matrix4[] = [];
  for (let i = 0; i < 5; i++) {
    const hx = -5.75 + i * 0.6;
    tmpInst.position.set(hx, 2.36, -4.86);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(1, 1, 1);
    tmpInst.updateMatrix();
    utensilHandleMats.push(tmpInst.matrix.clone());
    if (i === 1) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.016), pbr.brushedSteelMat);
      tip.position.set(hx, 2.18, -4.86);
      backWallGroup.add(tip);
    } else {
      tmpInst.position.set(hx, 2.18, -4.86);
      tmpInst.updateMatrix();
      if (i % 2 === 0) utensilCopperTipMats.push(tmpInst.matrix.clone());
      else utensilSteelTipMats.push(tmpInst.matrix.clone());
    }
  }
  backWallGroup.add(
    buildInstanced(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6), pbr.brushedSteelMat, utensilHandleMats),
    buildInstanced(new THREE.SphereGeometry(0.075, 8, 8), pbr.copperMat, utensilCopperTipMats),
    buildInstanced(new THREE.SphereGeometry(0.075, 8, 8), pbr.brushedSteelMat, utensilSteelTipMats)
  );

  const bowlShelf = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.07, 0.4), pbr.tableWoodMat);
  bowlShelf.position.set(1.6, 2.56, -4.84);
  backWallGroup.add(bowlShelf);
  const stackBowlMats: THREE.Matrix4[] = [];
  for (let stack = 0; stack < 3; stack++) {
    for (let b = 0; b < 4; b++) {
      tmpInst.position.set(0.95 + stack * 0.56, 2.64 + b * 0.055, -4.82);
      tmpInst.rotation.set(0, 0, 0);
      tmpInst.scale.set(1, 1, 1);
      tmpInst.updateMatrix();
      stackBowlMats.push(tmpInst.matrix.clone());
    }
  }
  backWallGroup.add(
    buildInstanced(new THREE.CylinderGeometry(0.16, 0.1, 0.09, 12), pbr.warmCeramicMat, stackBowlMats)
  );

  // Chồng xửng hấp dimsum bằng tre đặt gọn trên mặt quầy Trạm 1 (1 InstancedMesh)
  const steamerMat = new THREE.MeshStandardMaterial({ color: 0xc29258, roughness: 0.82 });
  const steamerMats: THREE.Matrix4[] = [];
  for (let st = 0; st < 3; st++) {
    tmpInst.position.set(-6.08, 1.1 + st * 0.13, -4.18);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(1, 1, 1);
    tmpInst.updateMatrix();
    steamerMats.push(tmpInst.matrix.clone());
  }
  group.add(buildInstanced(new THREE.CylinderGeometry(0.22, 0.22, 0.13, 14), steamerMat, steamerMats));

  // 6. Mái tôn lượn sóng rộng (19m) + máng xối + giọt nước nhỏ + đồng hồ 3D + bảng hiệu lớn
  const backEave = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.16, 2.4), pbr.corrugatedRoofMat);
  backEave.position.set(0, 4.35, -4.55);
  backEave.rotation.x = 0.17;
  group.add(backEave);

  const gutter = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 19.0, 8), pbr.castIronMat);
  gutter.rotation.z = Math.PI / 2;
  gutter.position.set(0, 4.12, -3.38);
  group.add(gutter);

  const eaveDripPositions: THREE.Vector3[] = [];
  const dripGeo = new THREE.SphereGeometry(0.032, 6, 6);
  const dripMat = new THREE.MeshBasicMaterial({ color: 0xd8f1ff, transparent: true, opacity: 0.72 });
  const eaveDripMesh = new THREE.InstancedMesh(dripGeo, dripMat, 6);
  eaveDripMesh.frustumCulled = false;
  for (let i = 0; i < 6; i++) {
    const sideX = i < 3 ? -7.65 + (i - 1) * 0.9 : 7.65 + (i - 4) * 0.9;
    const p = new THREE.Vector3(sideX, 2.95 - (i % 3) * 0.95, 7.82);
    eaveDripPositions.push(p);
    tmpInst.position.copy(p);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(0.75, 1.8, 0.75);
    tmpInst.updateMatrix();
    eaveDripMesh.setMatrixAt(i, tmpInst.matrix);
  }
  eaveDripMesh.instanceMatrix.needsUpdate = true;
  group.add(eaveDripMesh);

  // Đồng hồ treo tường khung đồng 3D chạy kim thật theo giờ ca đêm
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-6.45, 3.32, -4.92);
  const clockBezel = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.036, 8, 24), pbr.brassMat);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.37, 24),
    new THREE.MeshStandardMaterial({ color: 0xf6eedc, roughness: 0.55 })
  );
  clockFace.position.z = -0.01;
  const tickInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.018, 0.05, 0.01), pbr.castIronMat, 12);
  const tickObj = new THREE.Object3D();
  for (let h = 0; h < 12; h++) {
    const a = (h * Math.PI * 2) / 12;
    tickObj.position.set(Math.sin(a) * 0.29, Math.cos(a) * 0.29, 0.008);
    tickObj.rotation.set(0, 0, -a);
    tickObj.scale.set(1, h % 3 === 0 ? 1.3 : 0.7, 1);
    tickObj.updateMatrix();
    tickInst.setMatrixAt(h, tickObj.matrix);
  }
  tickInst.instanceMatrix.needsUpdate = true;
  clockGroup.add(tickInst);
  const clockHourHand = new THREE.Group();
  clockHourHand.position.z = 0.018;
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.18, 0.01), pbr.castIronMat);
  hBar.position.y = 0.08;
  clockHourHand.add(hBar);

  const clockMinuteHand = new THREE.Group();
  clockMinuteHand.position.z = 0.024;
  const mBar = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.25, 0.01), pbr.castIronMat);
  mBar.position.y = 0.115;
  clockMinuteHand.add(mBar);

  const centerPin = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), pbr.brassMat);
  centerPin.position.z = 0.03;
  clockGroup.add(clockBezel, clockFace, clockHourHand, clockMinuteHand, centerPin);
  backWallGroup.add(clockGroup);

  const signboard = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 1.38, 0.18),
    new THREE.MeshStandardMaterial({
      map: pbr.signboardTex,
      emissive: 0xffffff,
      emissiveMap: pbr.signboardTex,
      emissiveIntensity: 0.62,
      roughness: 0.6
    })
  );
  signboard.position.set(0, 5.12, -4.6);
  signboard.rotation.x = -0.12;
  backWallGroup.add(signboard);

  // Dây đèn Edison võng chạy suốt 16.5m dọc mái hiên sau (15 bóng gom vào 1 InstancedMesh)
  const wirePts: THREE.Vector3[] = [];
  const bulbGeo = new THREE.SphereGeometry(0.082, 10, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 1.55, 0.95), toneMapped: false });
  const fairyBulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, 15);
  fairyBulbMesh.frustumCulled = false;
  let bulbIdx = 0;
  for (let i = -7; i <= 7; i++) {
    const x = i * 1.15;
    const sag = Math.cos((i / 7) * Math.PI * 0.5) * 0.26;
    const y = 3.92 - sag;
    wirePts.push(new THREE.Vector3(x, y + 0.08, -3.5));
    const bp = new THREE.Vector3(x, y, -3.5);
    fairyBulbPositions.push(bp);
    tmpInst.position.copy(bp);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.setScalar(1);
    tmpInst.updateMatrix();
    fairyBulbMesh.setMatrixAt(bulbIdx++, tmpInst.matrix);
  }
  fairyBulbMesh.instanceMatrix.needsUpdate = true;
  group.add(fairyBulbMesh);
  const fairyWire = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wirePts), 34, 0.016, 6, false),
    pbr.castIronMat
  );
  group.add(fairyWire);

  // 4 Trụ gỗ cổng góc ngoài (3 InstancedMesh thay vì 12 Mesh)
  const postGeo = new THREE.BoxGeometry(0.32, 2.75, 0.32);
  const armGeo = new THREE.BoxGeometry(0.76, 0.12, 0.12);
  const postMats: THREE.Matrix4[] = [];
  const capMats: THREE.Matrix4[] = [];
  const armMats: THREE.Matrix4[] = [];
  for (const [px, pz] of [
    [-8.85, 4.78],
    [8.85, 4.78],
    [-8.85, 7.65],
    [8.85, 7.65]
  ] as const) {
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(1, 1, 1);
    tmpInst.position.set(px, 1.36, pz);
    tmpInst.updateMatrix();
    postMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(px, 2.76, pz);
    tmpInst.updateMatrix();
    capMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(px > 0 ? px - 0.32 : px + 0.32, 2.58, pz);
    tmpInst.updateMatrix();
    armMats.push(tmpInst.matrix.clone());
  }
  group.add(
    buildInstanced(postGeo, pbr.paintedWoodMat, postMats, true),
    buildInstanced(new THREE.BoxGeometry(0.42, 0.1, 0.42), pbr.castIronMat, capMats),
    buildInstanced(armGeo, pbr.paintedWoodMat, armMats)
  );

  // 7. Phố hẻm đêm nhiều tầng xung quanh: nhà phố 2 tầng có ban công, 5 biển Neon, 2 cột đèn đường, xe máy & xe đạp!
  const warmWinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.45, 1.15, 0.68), toneMapped: false });
  const coolWinMat = new THREE.MeshBasicMaterial({ color: 0x475569 });

  const leftHouse = new THREE.Mesh(new THREE.BoxGeometry(6.8, 11.2, 18.5), pbr.alleyPlasterMat);
  leftHouse.position.set(-13.0, 5.6, 1.8);
  const rightHouse = new THREE.Mesh(new THREE.BoxGeometry(6.8, 10.6, 18.5), pbr.alleyPlasterMat);
  rightHouse.position.set(13.0, 5.3, 2.0);
  const backTowerL = new THREE.Mesh(new THREE.BoxGeometry(9.5, 12.5, 5.5), pbr.alleyPlasterMat);
  backTowerL.position.set(-8.2, 6.25, -10.5);
  const backTowerR = new THREE.Mesh(new THREE.BoxGeometry(9.5, 11.2, 5.5), pbr.alleyPlasterMat);
  backTowerR.position.set(8.2, 5.6, -10.8);
  group.add(leftHouse, rightHouse, backTowerL, backTowerR);

  // Dãy nhà phố đối diện qua hẻm mưa (z=21.8) & sau lưng quán (z=-15.5) — gom toàn bộ ~110 ô cửa sổ vào 2 InstancedMesh!
  const bldgBoxMats: THREE.Matrix4[] = [];
  const distantLedgeMats: THREE.Matrix4[] = [];
  const warmWinMats: THREE.Matrix4[] = [];
  const coolWinMats: THREE.Matrix4[] = [];

  const addDistantRow = (zRow: number, faceSign: 1 | -1): void => {
    const heights = [10.4, 8.6, 12.2, 9.5, 11.0];
    heights.forEach((h, idx) => {
      const x = -16 + idx * 8;
      tmpInst.position.set(x, h * 0.5 - 0.1, zRow);
      tmpInst.rotation.set(0, 0, 0);
      tmpInst.scale.set(7.6, h, 5.2);
      tmpInst.updateMatrix();
      bldgBoxMats.push(tmpInst.matrix.clone());

      const winCount = 3;
      for (let wi = 0; wi < winCount; wi++) {
        for (let wy = 2.6; wy < h - 1.6; wy += 2.6) {
          const isWarm = (idx + wi + Math.round(wy)) % 2 === 0;
          tmpInst.position.set(x - 2.0 + wi * 2.0, wy, zRow + faceSign * 2.64);
          tmpInst.rotation.set(0, faceSign < 0 ? Math.PI : 0, 0);
          tmpInst.scale.set(1.15, 1.35, 1);
          tmpInst.updateMatrix();
          if (isWarm) warmWinMats.push(tmpInst.matrix.clone());
          else coolWinMats.push(tmpInst.matrix.clone());
        }
      }
      if (idx % 2 === 0) {
        tmpInst.position.set(x, 4.1, zRow + faceSign * 2.75);
        tmpInst.rotation.set(0, 0, 0);
        tmpInst.scale.set(7.7, 0.16, 0.55);
        tmpInst.updateMatrix();
        distantLedgeMats.push(tmpInst.matrix.clone());
      }
    });
  };
  addDistantRow(21.8, -1);
  addDistantRow(-15.5, 1);

  // Ban công sắt & cửa sổ phát sáng ấm trên nhà phố hai bên (gom chung vào InstancedMesh!)
  const sideFrameMats: THREE.Matrix4[] = [];
  const sideLedgeMats: THREE.Matrix4[] = [];
  const winCoords: readonly [number, number, number, boolean][] = [
    [-9.56, 4.9, 1.6, true],
    [-9.56, 4.9, 5.8, false],
    [-9.56, 7.6, 3.6, true],
    [-9.56, 7.6, 7.6, true],
    [9.56, 4.7, 2.4, true],
    [9.56, 4.7, 6.2, true],
    [9.56, 7.4, 4.5, true]
  ];
  for (const [wx, wy, wz, isWarm] of winCoords) {
    tmpInst.position.set(wx, wy, wz);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(0.16, 1.55, 1.25);
    tmpInst.updateMatrix();
    sideFrameMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(wx + (wx < 0 ? 0.09 : -0.09), wy, wz);
    tmpInst.rotation.set(0, wx < 0 ? Math.PI / 2 : -Math.PI / 2, 0);
    tmpInst.scale.set(1.04, 1.32, 1);
    tmpInst.updateMatrix();
    if (isWarm) warmWinMats.push(tmpInst.matrix.clone());
    else coolWinMats.push(tmpInst.matrix.clone());

    tmpInst.position.set(wx + (wx < 0 ? 0.18 : -0.18), wy - 0.8, wz);
    tmpInst.rotation.set(0, 0, 0);
    tmpInst.scale.set(0.42, 0.09, 1.45);
    tmpInst.updateMatrix();
    sideLedgeMats.push(tmpInst.matrix.clone());
  }
  group.add(
    buildInstanced(new THREE.BoxGeometry(1, 1, 1), pbr.alleyPlasterMat, bldgBoxMats),
    buildInstanced(new THREE.BoxGeometry(1, 1, 1), pbr.castIronMat, [...distantLedgeMats, ...sideFrameMats, ...sideLedgeMats]),
    buildInstanced(new THREE.PlaneGeometry(1, 1), warmWinMat, warmWinMats),
    buildInstanced(new THREE.PlaneGeometry(1, 1), coolWinMat, coolWinMats)
  );

  // Cục nóng máy lạnh ngoài hẻm có cánh quạt quay thật
  const acBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.74, 1.06),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.65, metalness: 0.35 })
  );
  acBox.position.set(-9.4, 3.5, 5.8);
  group.add(acBox);
  const acBlades = new THREE.Group();
  acBlades.position.set(-9.1, 3.5, 5.8);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.11), pbr.castIronMat);
    b.rotation.x = (i * Math.PI * 2) / 3;
    acBlades.add(b);
  }
  group.add(acBlades);
  acFanBlades.push(acBlades);

  // 5 Biển hộp đèn Neon dọc đậm chất khu ẩm thực đêm Á Đông
  let flickerNeonMat: THREE.MeshBasicMaterial | null = null;
  const addNeonSign = (
    tex: THREE.CanvasTexture,
    pos: readonly [number, number, number],
    rotY: number,
    scale: readonly [number, number],
    trackFlicker = false
  ): void => {
    const casing = new THREE.Mesh(new THREE.BoxGeometry(scale[0] + 0.08, scale[1] + 0.08, 0.16), pbr.castIronMat);
    casing.position.set(pos[0], pos[1], pos[2]);
    casing.rotation.y = rotY;
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.96, 0.96, 0.96), toneMapped: false });
    if (trackFlicker) flickerNeonMat = faceMat;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(scale[0], scale[1]), faceMat);
    face.position.set(0, 0, 0.085);
    casing.add(face);
    group.add(casing);
  };
  addNeonSign(pbr.neonTextures.pho, [-8.98, 3.7, 8.6], 0.45, [0.9, 2.45]);
  addNeonSign(pbr.neonTextures.ramen, [8.98, 3.85, 8.8], -0.45, [0.9, 2.45], true);
  addNeonSign(pbr.neonTextures.alley, [-9.02, 4.55, -1.6], 0.25, [0.78, 1.65]);
  addNeonSign(pbr.neonTextures.bunBo, [9.0, 4.5, -1.2], -0.25, [0.82, 2.1]);
  addNeonSign(pbr.neonTextures.traDa, [-9.0, 6.2, 10.6], 0.35, [0.85, 2.2]);

  // 2 Cột đèn đường hẻm cổ điển hai bên + chóp tia sáng volumetric rọi xuống mặt đường mưa
  for (const side of [-1, 1] as const) {
    const lampPost = new THREE.Group();
    lampPost.position.set(side * 9.55, -0.06, 9.65);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 5.8, 8), pbr.castIronMat);
    pole.position.y = 2.9;
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.08, 0.08), pbr.castIronMat);
    lampArm.position.set(-side * 0.56, 5.65, 0);
    const lampHead = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 10), pbr.castIronMat);
    lampHead.position.set(-side * 1.12, 5.54, 0);
    const lampBulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.65, 1.05), toneMapped: false })
    );
    lampBulb.position.set(-side * 1.12, 5.4, 0);
    const lightCone = new THREE.Mesh(
      new THREE.ConeGeometry(2.8, 5.5, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffd27d,
        transparent: true,
        opacity: 0.018,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    lightCone.position.set(-side * 1.12, 2.75, 0);
    volumetricCones.push(lightCone);
    lampPost.add(pole, lampArm, lampHead, lampBulb, lightCone);
    group.add(lampPost);
  }

  // Két bia nhựa + bình gas + xe máy đậu bên trái + xe đạp cổ dựa tường bên phải!
  const redCrateMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
  const blueCrateMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 });
  const crateGeo = new THREE.BoxGeometry(0.7, 0.44, 0.54);
  const c1 = new THREE.Mesh(crateGeo, redCrateMat);
  c1.position.set(-9.4, 0.16, 8.6);
  c1.rotation.y = 0.18;
  const c2 = new THREE.Mesh(crateGeo, blueCrateMat);
  c2.position.set(-9.35, 0.6, 8.58);
  c2.rotation.y = -0.14;
  group.add(c1, c2);

  const gasTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.78, 12),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.45 })
  );
  gasTank.position.set(9.35, 0.34, 8.5);
  group.add(gasTank);

  // Xe máy cũ đậu nép bên lề hẻm mưa trái
  const scooter = new THREE.Group();
  scooter.position.set(-7.5, -0.06, 9.35);
  scooter.rotation.y = 0.42;
  const scShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.96), pbr.contactShadowMat);
  scShadow.rotation.x = -Math.PI / 2;
  scShadow.position.y = 0.015;
  scooter.add(scShadow);

  const scBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e4e5f, roughness: 0.32, metalness: 0.45 });
  const scSeatMat = new THREE.MeshStandardMaterial({ color: 0x291c15, roughness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 });
  for (const wx of [-0.52, 0.56]) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 16), tireMat);
    tire.position.set(wx, 0.28, 0);
    tire.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), pbr.brushedSteelMat);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(wx, 0.28, 0);
    scooter.add(tire, hub);
  }
  const scFloor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.36), scBodyMat);
  scFloor.position.set(0.02, 0.36, 0);
  const scRear = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.38), scBodyMat);
  scRear.position.set(-0.34, 0.58, 0);
  scRear.castShadow = true;
  const scSeat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.34), scSeatMat);
  scSeat.position.set(-0.28, 0.8, 0);
  const scShield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.38), scBodyMat);
  scShield.position.set(0.46, 0.66, 0);
  scShield.rotation.z = 0.22;
  const scBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 8), pbr.brushedSteelMat);
  scBar.rotation.x = Math.PI / 2;
  scBar.position.set(0.38, 1.02, 0);
  const scHeadlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.15, metalness: 0.2 })
  );
  scHeadlight.position.set(0.54, 0.96, 0);
  const scTailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.11, 0.16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 0.25, 0.22), toneMapped: false })
  );
  scTailLight.position.set(-0.69, 0.66, 0);
  scooter.add(scFloor, scRear, scSeat, scShield, scBar, scHeadlight, scTailLight);
  group.add(scooter);

  // Xe đạp cổ có giỏ mây dựa bên lề hẻm phải
  group.add(createClassicBicycle3D(7.85, 9.2, -0.35, pbr));

  // 3 đường dây điện võng chéo trên cao qua phố hẻm đêm
  for (let w = 0; w < 3; w++) {
    const zPos = -6.2 - w * 0.5;
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-12.5, 8.4 + w * 0.5, zPos),
      new THREE.Vector3(0.8 * w, 7.0 + w * 0.42, zPos),
      new THREE.Vector3(12.5, 8.1 + w * 0.5, zPos)
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 24, 0.018, 5, false), pbr.castIronMat);
    group.add(cable);
  }

  // 4 Người đi đường cầm ô bước chậm qua phố hẻm mưa đêm rộng lớn
  const walkerSpecs: readonly [number, number, 1 | -1, number, number, number][] = [
    [0x334155, 0xf8fafc, 1, 1.4, 10.1, -13.5],
    [0x451a03, 0xfbbf24, -1, 1.2, 11.4, 10.2],
    [0x1e3a5f, 0x93c5fd, 1, 1.55, 12.6, 2.0],
    [0x3f2e3e, 0xfda4af, -1, 1.1, 10.8, -4.5]
  ];
  walkerSpecs.forEach(([coat, umb, dir, spd, baseZ, startX], idx) => {
    const w = createUmbrellaWalker3D(coat, umb, pbr);
    w.root.position.set(startX, -0.06, baseZ);
    w.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(w.root);
    alleyWalkers.push({
      root: w.root,
      body: w.body,
      direction: dir,
      speed: spd,
      baseZ,
      phase: idx * 1.9
    });
  });

  return {
    group,
    floorMesh,
    backWallGroup,
    leftWallGroup,
    rightWallGroup,
    neonPuddles,
    fairyBulbMesh,
    fairyBulbPositions,
    fairyBulbMat: bulbMat,
    volumetricCones,
    acFanBlades,
    alleyWalkers,
    flickerNeonMat,
    clockHourHand,
    clockMinuteHand,
    eaveDripMesh,
    eaveDripPositions
  };
}
