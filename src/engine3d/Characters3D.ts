import * as THREE from 'three';
import type { CustomerProfileDef } from '../types/game.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

const CHAR_GEO_CACHE = new Map<string, THREE.BufferGeometry>();
const CHAR_MAT_CACHE = new Map<string, THREE.Material>();

function getCharGeo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  const existing = CHAR_GEO_CACHE.get(key);
  if (existing) return existing as T;
  const g = make();
  g.userData['shared'] = true;
  CHAR_GEO_CACHE.set(key, g);
  return g;
}

function getCharStdMat(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  const existing = CHAR_MAT_CACHE.get(key);
  if (existing) return existing as THREE.MeshStandardMaterial;
  const m = new THREE.MeshStandardMaterial(params);
  m.userData['shared'] = true;
  CHAR_MAT_CACHE.set(key, m);
  return m;
}

function getCharBasicMat(key: string, params: THREE.MeshBasicMaterialParameters): THREE.MeshBasicMaterial {
  const existing = CHAR_MAT_CACHE.get(key);
  if (existing) return existing as THREE.MeshBasicMaterial;
  const m = new THREE.MeshBasicMaterial(params);
  m.userData['shared'] = true;
  CHAR_MAT_CACHE.set(key, m);
  return m;
}

export function disposeCharacterCaches(): void {
  for (const g of CHAR_GEO_CACHE.values()) g.dispose();
  for (const m of CHAR_MAT_CACHE.values()) m.dispose();
  CHAR_GEO_CACHE.clear();
  CHAR_MAT_CACHE.clear();
}

export interface Chef3DRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  heldAnchor: THREE.Group;
}

export interface BusserHelper3DRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  eyesGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightArmPivot: THREE.Group;
}

export interface Customer3DRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  smileMesh: THREE.Mesh;
  frownMesh: THREE.Mesh;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
  chopsticksGroup: THREE.Group;
  umbrellaGroup: THREE.Group;
  vipHalo: THREE.Mesh | null;
  vipCrown: THREE.Mesh | null;
}

function buildStylizedHead(
  skinHex: number,
  hairHex: number,
  hasBlush = true
): {
  headGroup: THREE.Group;
  eyesGroup: THREE.Group;
  smileMesh: THREE.Mesh;
  frownMesh: THREE.Mesh;
  browLeft: THREE.Mesh;
  browRight: THREE.Mesh;
} {
  const headGroup = new THREE.Group();
  const skinMat = getCharStdMat(`skin_${skinHex}`, { color: skinHex, roughness: 0.62 });
  const hairMat = getCharStdMat(`hair_${hairHex}`, { color: hairHex, roughness: 0.78 });

  // Cổ nhỏ kết nối mềm với thân áo
  const neck = new THREE.Mesh(
    getCharGeo('hd_neck', () => new THREE.CylinderGeometry(0.085, 0.095, 0.14, 10)),
    skinMat
  );
  neck.position.y = -0.22;
  headGroup.add(neck);

  // Khuôn mặt bo tròn tự nhiên (hơi thuôn nhẹ)
  const cranium = new THREE.Mesh(
    getCharGeo('hd_cranium', () => new THREE.SphereGeometry(0.255, 16, 14)),
    skinMat
  );
  cranium.scale.set(0.98, 1.04, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const charTmp = new THREE.Object3D();
  // Tai hai bên (1 InstancedMesh) & sống mũi nhỏ tinh tế
  const earGeo = getCharGeo('hd_ear', () => new THREE.SphereGeometry(0.052, 8, 8));
  const earInst = new THREE.InstancedMesh(earGeo, skinMat, 2);
  for (let i = 0; i < 2; i++) {
    charTmp.position.set(i === 0 ? -0.24 : 0.24, -0.02, -0.01);
    charTmp.rotation.set(0, 0, 0);
    charTmp.scale.set(0.65, 1.0, 0.75);
    charTmp.updateMatrix();
    earInst.setMatrixAt(i, charTmp.matrix);
  }
  earInst.instanceMatrix.needsUpdate = true;
  headGroup.add(earInst);

  const nose = new THREE.Mesh(
    getCharGeo('hd_nose', () => new THREE.SphereGeometry(0.032, 8, 8)),
    skinMat
  );
  nose.position.set(0, -0.02, 0.245);
  headGroup.add(nose);

  // Đôi mắt to biểu cảm (iris & glint gom vào 2 InstancedMesh; lông mày giữ Mesh để xoay cảm xúc)
  const eyesGroup = new THREE.Group();
  const irisMat = getCharBasicMat('hd_iris', { color: 0x1b1614 });
  const glintMat = getCharBasicMat('hd_glint', { color: 0xffffff });
  const browMat = getCharBasicMat(`brow_${hairHex}`, { color: hairHex });
  const irisGeo = getCharGeo('hd_iris', () => new THREE.SphereGeometry(0.038, 10, 10));
  const glintGeo = getCharGeo('hd_glint', () => new THREE.SphereGeometry(0.013, 6, 6));
  const browGeo = getCharGeo('hd_brow', () => new THREE.BoxGeometry(0.072, 0.017, 0.016));

  const irisInst = new THREE.InstancedMesh(irisGeo, irisMat, 2);
  const glintInst = new THREE.InstancedMesh(glintGeo, glintMat, 2);
  let browLeft: THREE.Mesh | null = null;
  let browRight: THREE.Mesh | null = null;
  const eyeXs = [-0.088, 0.088] as const;
  for (let i = 0; i < 2; i++) {
    const ex = eyeXs[i]!;
    charTmp.position.set(ex, 0.032, 0.228);
    charTmp.rotation.set(0, 0, 0);
    charTmp.scale.set(0.95, 1.18, 0.68);
    charTmp.updateMatrix();
    irisInst.setMatrixAt(i, charTmp.matrix);

    charTmp.position.set(ex + 0.013, 0.048, 0.252);
    charTmp.scale.set(1, 1, 1);
    charTmp.updateMatrix();
    glintInst.setMatrixAt(i, charTmp.matrix);

    const brow = new THREE.Mesh(browGeo, browMat);
    brow.position.set(ex, 0.098, 0.224);
    if (ex < 0) browLeft = brow;
    else browRight = brow;
    eyesGroup.add(brow);
  }
  irisInst.instanceMatrix.needsUpdate = true;
  glintInst.instanceMatrix.needsUpdate = true;
  eyesGroup.add(irisInst, glintInst);
  headGroup.add(eyesGroup);

  if (hasBlush) {
    const blushMat = getCharBasicMat('hd_blush', { color: 0xf4847a, transparent: true, opacity: 0.36 });
    const blushGeo = getCharGeo('hd_blush', () => new THREE.CircleGeometry(0.042, 12));
    const blushInst = new THREE.InstancedMesh(blushGeo, blushMat, 2);
    for (let i = 0; i < 2; i++) {
      const bx = i === 0 ? -0.148 : 0.148;
      charTmp.position.set(bx, -0.025, 0.226);
      charTmp.rotation.set(0, bx < 0 ? -0.35 : 0.35, 0);
      charTmp.scale.set(1, 1, 1);
      charTmp.updateMatrix();
      blushInst.setMatrixAt(i, charTmp.matrix);
    }
    blushInst.instanceMatrix.needsUpdate = true;
    headGroup.add(blushInst);
  }

  // Nụ cười dịu nhẹ & nét mặt cau có khi chờ lâu / món không đạt chuẩn
  const mouthMat = getCharBasicMat('hd_mouth', { color: 0x6b3528 });
  const smileMesh = new THREE.Mesh(
    getCharGeo('hd_smile', () => new THREE.TorusGeometry(0.042, 0.008, 6, 10, Math.PI * 0.75)),
    mouthMat
  );
  smileMesh.position.set(0, -0.068, 0.232);
  smileMesh.rotation.z = Math.PI * 1.12;
  headGroup.add(smileMesh);

  const frownMesh = new THREE.Mesh(
    getCharGeo('hd_frown', () => new THREE.TorusGeometry(0.04, 0.008, 6, 10, Math.PI * 0.75)),
    mouthMat
  );
  frownMesh.position.set(0, -0.105, 0.232);
  frownMesh.rotation.z = Math.PI * 0.12;
  frownMesh.visible = false;
  headGroup.add(frownMesh);

  // Mái tóc điêu khắc bo tròn tự nhiên (dùng geometry cache!)
  const hairCap = new THREE.Mesh(
    getCharGeo('hd_haircap', () => new THREE.SphereGeometry(0.274, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    hairMat
  );
  hairCap.position.set(0, 0.022, -0.024);
  // Ngả ra sau để chân tóc nằm trên lông mày, không trùm xuống mắt.
  hairCap.rotation.x = -0.66;
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(
    getCharGeo('hd_hairback', () => new THREE.SphereGeometry(0.245, 14, 12)),
    hairMat
  );
  hairBack.scale.set(1.02, 1.05, 0.8);
  hairBack.position.set(0, -0.02, -0.1);
  headGroup.add(hairBack);

  const templeGeo = getCharGeo('hd_temple', () => new THREE.CapsuleGeometry(0.045, 0.11, 4, 8));
  const templeInst = new THREE.InstancedMesh(templeGeo, hairMat, 2);
  for (let i = 0; i < 2; i++) {
    charTmp.position.set(i === 0 ? -0.22 : 0.22, -0.01, 0.06);
    charTmp.rotation.set(0, 0, 0);
    charTmp.scale.set(1, 1, 1);
    charTmp.updateMatrix();
    templeInst.setMatrixAt(i, charTmp.matrix);
  }
  templeInst.instanceMatrix.needsUpdate = true;
  headGroup.add(templeInst);

  const bangGeo = getCharGeo('hd_bang', () => new THREE.SphereGeometry(0.075, 8, 8));
  const bangInst = new THREE.InstancedMesh(bangGeo, hairMat, 3);
  for (let i = -1; i <= 1; i++) {
    charTmp.position.set(i * 0.085, 0.175, 0.18);
    charTmp.rotation.set(0, 0, 0);
    charTmp.scale.set(1.1, 0.72, 0.65);
    charTmp.updateMatrix();
    bangInst.setMatrixAt(i + 1, charTmp.matrix);
  }
  bangInst.instanceMatrix.needsUpdate = true;
  headGroup.add(bangInst);

  return { headGroup, eyesGroup, smileMesh, frownMesh, browLeft: browLeft!, browRight: browRight! };
}

/**
 * Tạo Đầu Bếp 3D có khớp tay/chân, áo đầu bếp 2 hàng cúc, tạp dề vải bố, khăn cổ đỏ & khay gỗ sơn mài.
 */
export function createChef3D(pbr: BistroPBRBundle): Chef3DRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Bóng tiếp xúc mềm dưới chân giúp đầu bếp bám chắc sàn gỗ kể cả ở chế độ Máy Yếu
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), pbr.contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8f3ea, roughness: 0.72 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x8f3f21, roughness: 0.84 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.82 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181514, roughness: 0.55 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf5cfa9, roughness: 0.62 });

  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.52, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 5, 10), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), shoeMat);
    shoe.position.set(0, -0.46, 0.05);
    shoe.castShadow = true;
    pivot.add(thigh, shoe);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.13);
  const rightLegPivot = makeLeg(0.13);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // Thân áo đầu bếp chuẩn phom + tạp dề có túi trước & hàng cúc đồng
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.29, 0.62, 14), shirtMat);
  torso.position.y = 0.82;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.58, 0.16), apronMat);
  apronBib.position.set(0, 0.72, 0.19);
  const apronPocket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.04), apronMat);
  apronPocket.position.set(0, 0.62, 0.28);
  const waistTie = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.032, 6, 16), apronMat);
  waistTie.rotation.x = Math.PI / 2;
  waistTie.position.y = 0.76;
  bodyGroup.add(apronBib, apronPocket, waistTie);

  // 4 cúc áo bếp nhỏ tinh tế (1 InstancedMesh)
  const chefBtnInst = new THREE.InstancedMesh(
    getCharGeo('cu_btn', () => new THREE.SphereGeometry(0.018, 6, 6)),
    pbr.castIronMat,
    4
  );
  const chefTmp = new THREE.Object3D();
  const chefBtns: readonly [number, number][] = [[-0.08, 0.96], [0.08, 0.96], [-0.08, 0.86], [0.08, 0.86]];
  for (let i = 0; i < 4; i++) {
    chefTmp.position.set(chefBtns[i]![0], chefBtns[i]![1], 0.26);
    chefTmp.rotation.set(0, 0, 0);
    chefTmp.scale.set(1, 1, 1);
    chefTmp.updateMatrix();
    chefBtnInst.setMatrixAt(i, chefTmp.matrix);
  }
  chefBtnInst.instanceMatrix.needsUpdate = true;
  bodyGroup.add(chefBtnInst);

  // Khăn quàng cổ đầu bếp đỏ buộc gọn
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.048, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.12;
  bodyGroup.add(scarf);

  // Hai cánh tay có khớp vai + cổ tay áo xắn & bàn tay
  const makeArm = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.04, 0.02);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.2, 5, 8), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.14, 4, 8), skinMat);
    forearm.position.set(0, -0.32, 0.04);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), skinMat);
    hand.position.set(0, -0.42, 0.08);
    pivot.add(sleeve, forearm, hand);
    return pivot;
  };
  const leftArmPivot = makeArm(-0.32);
  const rightArmPivot = makeArm(0.32);
  bodyGroup.add(leftArmPivot, rightArmPivot);

  // Đầu tỷ lệ Chibi Stylized ấm áp + Mũ vải bếp thấp gọn kiểu quán đêm Á Đông + Khăn buộc đầu
  const { headGroup, eyesGroup } = buildStylizedHead(0xf5cfa9, 0x261d18, true);
  headGroup.position.set(0, 1.42, 0);
  headGroup.scale.setScalar(1.06);

  const headband = new THREE.Mesh(
    new THREE.TorusGeometry(0.246, 0.032, 8, 20),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72 })
  );
  headband.rotation.x = Math.PI / 2 - 0.08;
  headband.position.set(0, 0.145, -0.01);

  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.248, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86 })
  );
  capCrown.position.set(0, 0.155, -0.015);
  capCrown.scale.set(1.03, 0.68, 1.05);

  const capBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.27, 0.04, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84 })
  );
  capBrim.position.set(0, 0.155, 0.08);
  capBrim.rotation.x = 0.16;

  // Đuôi khăn buộc đỏ sau gáy bay nhẹ
  const knotL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.02), scarfMat);
  knotL.position.set(-0.04, 0.08, -0.27);
  knotL.rotation.set(0.28, 0, 0.22);
  const knotR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.02), scarfMat);
  knotR.position.set(0.04, 0.09, -0.27);
  knotR.rotation.set(0.24, 0, -0.28);

  headGroup.add(headband, capCrown, capBrim, knotL, knotR);
  bodyGroup.add(headGroup);

  // Khay gỗ sơn mài bo viền đặt trên 2 tay đầu bếp
  const heldAnchor = new THREE.Group();
  heldAnchor.position.set(0, 0.88, 0.54);
  const trayBase = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.46), pbr.tableWoodMat);
  const trayRimF = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.075, 0.035), pbr.darkTimberMat);
  trayRimF.position.set(0, 0.02, 0.23);
  const trayRimB = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.075, 0.035), pbr.darkTimberMat);
  trayRimB.position.set(0, 0.02, -0.23);
  heldAnchor.add(trayBase, trayRimF, trayRimB);
  bodyGroup.add(heldAnchor);

  return {
    root,
    bodyGroup,
    headGroup,
    eyesGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    heldAnchor
  };
}

/**
 * Tạo từng vị khách 3D có trang phục & phụ kiện riêng biệt (8 nhân vật sống động) + ô che mưa + khớp ngồi ăn thật!
 */
export function createCustomer3D(
  profile: CustomerProfileDef,
  pbr: BistroPBRBundle,
  isVip = false
): Customer3DRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const contactShadow = new THREE.Mesh(
    getCharGeo('cu_shadow', () => new THREE.PlaneGeometry(0.88, 0.88)),
    pbr.contactShadowMat
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  const coatMat = getCharStdMat(`coat_${profile.coatColor}`, { color: profile.coatColor, roughness: 0.78 });
  const accentMat = getCharStdMat(`acc_${profile.accentColor}`, { color: profile.accentColor, roughness: 0.68 });
  const pantsMat = getCharStdMat('cu_pants', { color: 0x1e222b, roughness: 0.85 });
  const shoeMat = getCharStdMat('cu_shoe', { color: 0x171412, roughness: 0.6 });
  const skinMat = getCharStdMat('skin_16043688', { color: 0xf4cea8, roughness: 0.64 });

  const legGeo = getCharGeo('cu_leg', () => new THREE.CapsuleGeometry(0.088, 0.24, 5, 8));
  const shoeGeo = getCharGeo('cu_shoe', () => new THREE.BoxGeometry(0.145, 0.09, 0.24));
  // Chân có khớp hông (khi ngồi lên ghế đẩu sẽ gập vuông góc tự nhiên!)
  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.48, 0);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.y = -0.2;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.43, 0.045);
    pivot.add(leg, shoe);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.12);
  const rightLegPivot = makeLeg(0.12);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  // Áo khoác & cổ áo phân lớp
  const torso = new THREE.Mesh(
    getCharGeo('cu_torso', () => new THREE.CylinderGeometry(0.23, 0.29, 0.62, 14)),
    coatMat
  );
  torso.position.y = 0.78;
  torso.castShadow = true;
  bodyGroup.add(torso);

  const collar = new THREE.Mesh(
    getCharGeo('cu_collar', () => new THREE.TorusGeometry(0.19, 0.048, 8, 14)),
    accentMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.07;
  bodyGroup.add(collar);

  // Chi tiết cúc áo đồng nhỏ tinh tế (1 InstancedMesh)
  const cuTmp = new THREE.Object3D();
  const btnGeo = getCharGeo('cu_btn', () => new THREE.SphereGeometry(0.018, 6, 6));
  const btnInst = new THREE.InstancedMesh(btnGeo, pbr.brassMat, 3);
  const btnYs = [0.92, 0.78, 0.64] as const;
  for (let i = 0; i < 3; i++) {
    const by = btnYs[i]!;
    cuTmp.position.set(0, by, 0.245 + (0.92 - by) * 0.12);
    cuTmp.rotation.set(0, 0, 0);
    cuTmp.scale.set(1, 1, 1);
    cuTmp.updateMatrix();
    btnInst.setMatrixAt(i, cuTmp.matrix);
  }
  btnInst.instanceMatrix.needsUpdate = true;
  bodyGroup.add(btnInst);

  // Tay trái có khớp vai (giơ vẫy chào nhẹ khi mới ngồi vào bàn!)
  const sleeveGeo = getCharGeo('cu_sleeve', () => new THREE.CapsuleGeometry(0.072, 0.22, 4, 8));
  const handGeo = getCharGeo('cu_hand', () => new THREE.SphereGeometry(0.06, 8, 8));
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.29, 0.98, 0.02);
  const lSleeve = new THREE.Mesh(sleeveGeo, coatMat);
  lSleeve.position.y = -0.14;
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(0, -0.31, 0.04);
  leftArmPivot.rotation.z = 0.14;
  leftArmPivot.add(lSleeve, lHand);
  bodyGroup.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.29, 0.98, 0.02);
  const rSleeve = new THREE.Mesh(sleeveGeo, coatMat);
  rSleeve.position.y = -0.14;
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0, -0.31, 0.04);
  // Đôi đũa tre trên tay khách (hiện lên đúng lúc khách đang ăn!)
  const chopsticksGroup = new THREE.Group();
  chopsticksGroup.position.set(0, -0.31, 0.1);
  chopsticksGroup.visible = false;
  const stickMat = getCharStdMat('cu_stick', { color: 0xe6bf7c, roughness: 0.5 });
  const stickGeo = getCharGeo('cu_stick', () => new THREE.CylinderGeometry(0.008, 0.005, 0.34, 6));
  const stickInst = new THREE.InstancedMesh(stickGeo, stickMat, 2);
  for (let i = 0; i < 2; i++) {
    cuTmp.position.set(0, 0, 0.14);
    cuTmp.rotation.set(Math.PI / 2 + (i === 0 ? -0.07 : 0.07), 0, 0);
    cuTmp.scale.set(1, 1, 1);
    cuTmp.updateMatrix();
    stickInst.setMatrixAt(i, cuTmp.matrix);
  }
  stickInst.instanceMatrix.needsUpdate = true;
  chopsticksGroup.add(stickInst);
  rightArmPivot.add(rSleeve, rHand, chopsticksGroup);
  bodyGroup.add(rightArmPivot);

  // Khuôn mặt & kiểu tóc theo hồ sơ từng nhân vật
  const { headGroup, eyesGroup, smileMesh, frownMesh, browLeft, browRight } = buildStylizedHead(
    0xf4cea8,
    new THREE.Color(profile.hairColor).getHex(),
    true
  );
  headGroup.position.set(0, 1.34, 0);
  bodyGroup.add(headGroup);

  // Phụ kiện nhận diện riêng cho cả 8 vị khách hẻm đêm (dùng cache geometry/material!)
  if (profile.id === 'guard_minh') {
    const capTop = new THREE.Mesh(
      getCharGeo('acc_gcap', () => new THREE.CylinderGeometry(0.26, 0.24, 0.13, 14)),
      getCharStdMat('acc_gcap_m', { color: 0x172554, roughness: 0.55 })
    );
    capTop.position.set(0, 0.22, 0);
    const visor = new THREE.Mesh(
      getCharGeo('acc_gvisor', () => new THREE.BoxGeometry(0.32, 0.03, 0.18)),
      pbr.castIronMat
    );
    visor.position.set(0, 0.16, 0.22);
    const badge = new THREE.Mesh(
      getCharGeo('acc_gbadge', () => new THREE.SphereGeometry(0.035, 8, 8)),
      pbr.brassMat
    );
    badge.position.set(0, 0.23, 0.24);
    headGroup.add(capTop, visor, badge);
  } else if (profile.id === 'student_linh') {
    const beret = new THREE.Mesh(
      getCharGeo('acc_beret', () => new THREE.CylinderGeometry(0.28, 0.2, 0.1, 14)),
      getCharStdMat('acc_beret_m', { color: 0x991b1b, roughness: 0.78 })
    );
    beret.position.set(0.05, 0.24, -0.02);
    beret.rotation.z = -0.22;
    headGroup.add(beret);
  } else if (profile.id === 'driver_tuan') {
    const cap = new THREE.Mesh(
      getCharGeo('acc_dcap', () => new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)),
      getCharStdMat('acc_dcap_m', { color: 0x15803d, roughness: 0.65 })
    );
    cap.position.set(0, 0.12, 0);
    const brim = new THREE.Mesh(
      getCharGeo('acc_dbrim', () => new THREE.BoxGeometry(0.28, 0.025, 0.18)),
      getCharStdMat('acc_dbrim_m', { color: 0x14532d })
    );
    brim.position.set(0, 0.13, 0.22);
    headGroup.add(cap, brim);
  } else if (profile.id === 'streamer_miu') {
    const hpMat = getCharStdMat('acc_hp_m', { color: 0xec4899, roughness: 0.35 });
    const band = new THREE.Mesh(
      getCharGeo('acc_hpband', () => new THREE.TorusGeometry(0.28, 0.035, 8, 16, Math.PI)),
      hpMat
    );
    band.position.set(0, 0.05, 0);
    const cupGeo = getCharGeo('acc_hpcup', () => new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10));
    for (const cx of [-0.27, 0.27]) {
      const cup = new THREE.Mesh(cupGeo, hpMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(cx, 0.02, 0);
      headGroup.add(cup);
    }
    headGroup.add(band);
  } else if (profile.id === 'office_ha' || profile.id === 'grandma_sau') {
    const rimGeo = getCharGeo('acc_glassrim', () => new THREE.TorusGeometry(0.055, 0.009, 6, 14));
    for (const gx of [-0.088, 0.088]) {
      const rim = new THREE.Mesh(rimGeo, pbr.brassMat);
      rim.position.set(gx, 0.035, 0.252);
      headGroup.add(rim);
    }
    if (profile.id === 'grandma_sau') {
      const bun = new THREE.Mesh(
        getCharGeo('acc_bun', () => new THREE.SphereGeometry(0.11, 10, 8)),
        getCharStdMat('acc_bun_m', { color: 0xd1d5db, roughness: 0.85 })
      );
      bun.position.set(0, 0.14, -0.24);
      headGroup.add(bun);
    }
  } else if (profile.id === 'musician_khoa') {
    const guitar = new THREE.Group();
    guitar.position.set(0, 0.82, -0.3);
    guitar.rotation.z = 0.45;
    const gBody = new THREE.Mesh(
      getCharGeo('acc_gbody', () => new THREE.CylinderGeometry(0.2, 0.24, 0.09, 12)),
      pbr.tableWoodMat
    );
    gBody.rotation.x = Math.PI / 2;
    const gNeck = new THREE.Mesh(
      getCharGeo('acc_gneck', () => new THREE.BoxGeometry(0.065, 0.48, 0.04)),
      pbr.darkTimberMat
    );
    gNeck.position.y = 0.36;
    guitar.add(gBody, gNeck);
    bodyGroup.add(guitar);
  } else if (profile.id === 'chef_kenji') {
    const headband = new THREE.Mesh(
      getCharGeo('acc_kband', () => new THREE.TorusGeometry(0.255, 0.03, 6, 16)),
      getCharStdMat('acc_kband_m', { color: 0xf8fafc, roughness: 0.7 })
    );
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.12;
    headGroup.add(headband);
  }

  // Ô che mưa tự mở khi khách bước từ hẻm mưa vào cửa, tự gập khi vào trong quán!
  const umbrellaGroup = new THREE.Group();
  umbrellaGroup.position.set(0.32, 1.38, 0.08);
  const uShaft = new THREE.Mesh(
    getCharGeo('umb_shaft', () => new THREE.CylinderGeometry(0.014, 0.014, 0.84, 6)),
    pbr.castIronMat
  );
  uShaft.position.y = 0.25;
  const uCanopy = new THREE.Mesh(
    getCharGeo('umb_canopy', () => new THREE.ConeGeometry(0.64, 0.26, 12, 1, true)),
    getCharStdMat(isVip ? 'umb_vip_m' : 'umb_std_m', {
      color: isVip ? 0xf59e0b : 0xe2e8f0,
      roughness: 0.25,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    })
  );
  uCanopy.position.y = 0.58;
  umbrellaGroup.add(uShaft, uCanopy);
  bodyGroup.add(umbrellaGroup);

  let vipHalo: THREE.Mesh | null = null;
  let vipCrown: THREE.Mesh | null = null;
  if (isVip) {
    vipHalo = new THREE.Mesh(
      getCharGeo('vip_halo', () => new THREE.RingGeometry(0.56, 0.68, 28)),
      getCharBasicMat('vip_halo_m', {
        color: 0xf5c869,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72
      })
    );
    vipHalo.rotation.x = -Math.PI / 2;
    vipHalo.position.set(0, 0.04, 0);
    root.add(vipHalo);

    vipCrown = new THREE.Mesh(
      getCharGeo('vip_crown', () => new THREE.ConeGeometry(0.14, 0.2, 5)),
      pbr.brassMat
    );
    vipCrown.position.set(0, 0.38, 0);
    headGroup.add(vipCrown);
  }

  return {
    root,
    bodyGroup,
    headGroup,
    eyesGroup,
    leftLegPivot,
    rightLegPivot,
    leftArmPivot,
    rightArmPivot,
    smileMesh,
    frownMesh,
    browLeft,
    browRight,
    chopsticksGroup,
    umbrellaGroup,
    vipHalo,
    vipCrown
  };
}

/**
 * Bé Phụ Bếp 3D tự động gom xu & lau bàn trống (mở từ Cấp 6, sở hữu >=3 Decor hoặc bật Thử 4 Trạm)
 */
export function createBusserHelper3D(pbr: BistroPBRBundle): BusserHelper3DRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.scale.setScalar(0.86);
  root.add(bodyGroup);

  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), pbr.contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.72 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.82 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.85 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181514, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf5cfa9, roughness: 0.62 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xf5c869, roughness: 0.85 });

  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.48, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.24, 5, 8), pantsMat);
    leg.position.y = -0.2;
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.22), shoeMat);
    shoe.position.set(0, -0.43, 0.04);
    pivot.add(leg, shoe);
    return pivot;
  };
  const leftLegPivot = makeLeg(-0.11);
  const rightLegPivot = makeLeg(0.11);
  bodyGroup.add(leftLegPivot, rightLegPivot);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.58, 12), shirtMat);
  torso.position.y = 0.78;
  torso.castShadow = true;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.48, 0.16), apronMat);
  apron.position.set(0, 0.68, 0.17);
  bodyGroup.add(torso, apron);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.24, 4, 8), shirtMat);
  leftArm.position.set(-0.28, 0.82, 0.03);
  leftArm.rotation.z = 0.14;
  bodyGroup.add(leftArm);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.28, 0.96, 0.02);
  const rSleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.2, 4, 8), shirtMat);
  rSleeve.position.y = -0.14;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
  rHand.position.set(0, -0.29, 0.04);
  const rag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.14), clothMat);
  rag.position.set(0, -0.32, 0.1);
  rightArmPivot.add(rSleeve, rHand, rag);
  bodyGroup.add(rightArmPivot);

  const { headGroup, eyesGroup } = buildStylizedHead(0xf5cfa9, 0x2b1d14, true);
  headGroup.position.set(0, 1.32, 0);
  // Khăn bandana buộc trán năng động
  const bandana = new THREE.Mesh(new THREE.TorusGeometry(0.258, 0.038, 6, 16), apronMat);
  bandana.rotation.x = Math.PI / 2;
  bandana.position.y = 0.12;
  headGroup.add(bandana);
  bodyGroup.add(headGroup);

  return { root, bodyGroup, eyesGroup, leftLegPivot, rightLegPivot, rightArmPivot };
}
