import * as THREE from 'three';
import type { PreparedDish, RequestedDish, StationId } from '../types/game.ts';
import type { BistroPBRBundle } from './ProceduralPBR.ts';

export interface Station3DRig {
  root: THREE.Group;
  stationId: StationId;
  lockOverlay: THREE.Group;
  activeFoodAnchor: THREE.Group;
  fryerBasket: THREE.Group | null;
  coalMesh: THREE.Mesh | null;
  highlightRing: THREE.Mesh;
  strainerRig: THREE.Group | null;
  ladleRig: THREE.Group | null;
  pourStreamMesh: THREE.Mesh | null;
  tongsRig: THREE.Group | null;
  oilFoamMesh: THREE.Mesh | null;
  iceScoopRig: THREE.Group | null;
  sealerLeverRig: THREE.Group | null;
}

function tagShared<T extends THREE.Object3D | THREE.Material | THREE.BufferGeometry>(obj: T): T {
  const rec = obj as { userData?: Record<string, unknown> };
  if (rec.userData) rec.userData['shared'] = true;
  return obj;
}

// Bộ đệm hình khối & vật liệu dùng chung (Zero-GC khi tạo/xóa món ăn liên tục ở 60 FPS)
const DISH_MAT_CACHE: Record<string, THREE.MeshStandardMaterial> = {};
function getCachedMat(key: string, params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
  let m = DISH_MAT_CACHE[key];
  if (!m) {
    m = tagShared(new THREE.MeshStandardMaterial(params));
    DISH_MAT_CACHE[key] = m;
  }
  return m;
}
const DISH_GEO_CACHE: Record<string, THREE.BufferGeometry> = {};
function getCachedGeo<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
  let g = DISH_GEO_CACHE[key] as T | undefined;
  if (!g) {
    g = tagShared(factory());
    DISH_GEO_CACHE[key] = g;
  }
  return g;
}

export interface Table3DRig {
  root: THREE.Group;
  tableIndex: number;
  seatPos: THREE.Vector3;
  dishAnchor: THREE.Group;
  coinAnchor: THREE.Group;
  dirtyAnchor: THREE.Group;
  candleFlame: THREE.Mesh;
  highlightRing: THREE.Mesh;
}

/**
 * Món ăn 3D phân lớp tỉ mỉ (tô gốm + sợi mì + thịt xá xíu + trứng lòng đào + hành + đũa,
 * xiên nướng than bóng sốt, rổ gà chiên kèm chén chấm, ly nước Ombre 2 tầng có đá & ống hút).
 */
export function createDish3D(
  kind: StationId | 'dirty',
  pbr: BistroPBRBundle,
  variantColor = 0xd97706,
  isBurnt = false,
  prepStage: 1 | 2 | 3 = 3,
  recipe?: PreparedDish | RequestedDish
): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'dirty') {
    const bowl = new THREE.Mesh(getCachedGeo('d_bowl', () => new THREE.CylinderGeometry(0.24, 0.14, 0.14, 16)), pbr.darkStonewareMat);
    bowl.position.y = 0.08;
    const residue = new THREE.Mesh(
      getCachedGeo('d_res', () => new THREE.CircleGeometry(0.17, 12)),
      getCachedMat('d_res', { color: 0x573b22, roughness: 0.25 })
    );
    residue.rotation.x = -Math.PI / 2;
    residue.position.y = 0.07;
    const stickMat = getCachedMat('d_stick', { color: 0xd4a459, roughness: 0.55 });
    const stickGeo = getCachedGeo('d_stick', () => new THREE.CylinderGeometry(0.011, 0.008, 0.44, 6));
    for (const off of [-0.025, 0.025]) {
      const ch = new THREE.Mesh(stickGeo, stickMat);
      ch.rotation.z = Math.PI / 2;
      ch.rotation.y = 0.35;
      ch.position.set(0, 0.16, off);
      g.add(ch);
    }
    g.add(bowl, residue);
    return g;
  }

  if (kind === 'noodle') {
    const noodle = recipe?.station === 'noodle' ? recipe : null;
    const toppings = noodle?.toppings;
    const bowl = new THREE.Mesh(getCachedGeo('n_bowl', () => new THREE.CylinderGeometry(0.26, 0.15, 0.17, 24)), pbr.darkStonewareMat);
    bowl.position.y = 0.085;
    const rim = new THREE.Mesh(getCachedGeo('n_rim', () => new THREE.TorusGeometry(0.263, 0.016, 8, 24)), pbr.brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.179;

    const broth = new THREE.Mesh(
      getCachedGeo('n_broth', () => new THREE.CircleGeometry(0.253, 24)),
      getCachedMat(`n_broth_${variantColor}`, {
        color: variantColor,
        roughness: 0.14,
        metalness: 0.08
      })
    );
    broth.name = 'dish-broth-surface';
    broth.rotation.x = -Math.PI / 2;
    broth.position.y = 0.173;

    // Cuộn sợi mì/phở vàng óng nhô nhẹ trên mặt nước hầm
    const noodleNest = new THREE.Mesh(
      getCachedGeo('n_nest', () => new THREE.TorusKnotGeometry(0.09, 0.022, 24, 6, 2, 3)),
      getCachedMat('n_nest_' + noodle?.base, { color: noodle?.base === 'pho' ? 0xfff5d7 : noodle?.base === 'glass' ? 0xdecbae : 0xfde68a, roughness: 0.42 })
    );
    noodleNest.scale.set(1.15, 0.32, 1.15);
    noodleNest.position.set(-0.02, 0.175, 0.01);

    g.add(bowl, rim, noodleNest);
    if (prepStage === 1) return g;

    g.add(broth);
    const oilHex = noodle?.broth === 'spicy_red' ? 0xef4444 : 0xfef08a;
    const oilMat = getCachedMat(`n_oil_${oilHex}`, {
      color: oilHex,
      roughness: 0.1,
      metalness: 0.12
    });
    const oilGeo = getCachedGeo('n_oil', () => new THREE.CircleGeometry(0.017, 8));
    for (const [ox, oz, os] of [
      [-0.12, -0.02, 1.0],
      [0.05, 0.14, 0.85],
      [0.14, 0.04, 1.15],
      [-0.04, 0.15, 0.78],
      [0.02, -0.14, 0.92],
      [-0.14, 0.09, 0.8]
    ] as const) {
      const drop = new THREE.Mesh(oilGeo, oilMat);
      drop.rotation.x = -Math.PI / 2;
      drop.position.set(ox, 0.176, oz);
      drop.scale.setScalar(os);
      g.add(drop);
    }
    if (prepStage === 2) return g;

    // Nửa quả trứng lòng đào chín tới
    const eggW = new THREE.Mesh(
      getCachedGeo('n_eggw', () => new THREE.SphereGeometry(0.068, 10, 8)),
      getCachedMat('n_eggw', { color: 0xfffbeb, roughness: 0.3 })
    );
    eggW.scale.set(1.25, 0.42, 0.95);
    eggW.position.set(0.095, 0.185, -0.045);
    const yolk = new THREE.Mesh(
      getCachedGeo('n_yolk', () => new THREE.SphereGeometry(0.039, 10, 8)),
      getCachedMat('n_yolk', { color: 0xf97316, roughness: 0.18, emissive: 0xc2410c, emissiveIntensity: 0.25 })
    );
    yolk.scale.set(1, 0.6, 1);
    yolk.position.set(0.095, 0.202, -0.045);

    // 2 lát thịt xá xíu mềm cạnh thành bát + rong biển nori + hành lá xanh
    const porkMat = getCachedMat('n_pork', { color: 0x9a3412, roughness: 0.38 });
    const sliceGeo = getCachedGeo('n_pork', () => new THREE.CylinderGeometry(0.072, 0.072, 0.022, 12));
    for (let i = 0; i < 2; i++) {
      const slice = new THREE.Mesh(sliceGeo, porkMat);
      slice.position.set(-0.09 + i * 0.04, 0.185 + i * 0.01, 0.055 - i * 0.045);
      slice.rotation.x = 0.15;
      if (!toppings || toppings.includes('chashu_pork')) g.add(slice);
    }
    const nori = new THREE.Mesh(
      getCachedGeo('n_nori', () => new THREE.BoxGeometry(0.11, 0.14, 0.01)),
      getCachedMat('n_nori', { color: 0x14261c, roughness: 0.85 })
    );
    nori.position.set(-0.14, 0.23, -0.11);
    nori.rotation.set(-0.35, 0.55, 0.15);

    const scallionMat = getCachedMat('n_scallion', { color: 0x22c55e, roughness: 0.55 });
    const scallionGeo = getCachedGeo('n_scallion', () => new THREE.TorusGeometry(0.018, 0.006, 5, 8));
    for (const [sx, sz] of [[0.01, 0.07], [-0.03, -0.06], [0.06, 0.04]]) {
      const ring = new THREE.Mesh(scallionGeo, scallionMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, 0.19, sz);
      if (!toppings || toppings.includes('scallion_herbs')) g.add(ring);
    }

    if (!toppings || toppings.includes('soft_egg')) g.add(eggW, yolk);
    if (!noodle || noodle.base === 'ramen') g.add(nori);
    if (toppings?.includes('red_shrimp')) {
      const shrimp = new THREE.Mesh(
        getCachedGeo('shrimp', () => new THREE.TorusGeometry(0.055, 0.022, 6, 12, 4.4)),
        getCachedMat('shrimp', { color: 0xff784a, roughness: 0.35 })
      );
      shrimp.rotation.x = -Math.PI / 2;
      shrimp.position.set(0.08, 0.2, 0.095);
      g.add(shrimp);
    }
    return g;
  }

  if (kind === 'grill') {
    const platter = new THREE.Mesh(getCachedGeo('g_plat', () => new THREE.BoxGeometry(0.54, 0.045, 0.32)), pbr.tableWoodMat);
    platter.position.y = 0.022;
    const stickMat = getCachedMat('g_stick', { color: 0xf1d299, roughness: 0.65 });
    const meatMat = getCachedMat(isBurnt ? 'g_meat_burnt' : 'g_meat_' + variantColor, {
      color: isBurnt ? 0x262220 : variantColor,
      roughness: isBurnt ? 0.92 : 0.22,
      metalness: isBurnt ? 0 : 0.1
    });
    const vegMat = getCachedMat('g_veg', { color: 0x4d7c0f, roughness: 0.55 });
    const stickGeo = getCachedGeo('g_stick', () => new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6));
    const chunkGeo = getCachedGeo('g_chunk_round', () => new THREE.SphereGeometry(0.058, 10, 8));
    const searGeo = getCachedGeo('g_sear', () => new THREE.BoxGeometry(0.09, 0.008, 0.016));
    const searMat = getCachedMat('g_sear', { color: 0x1c1410, roughness: 0.92 });
    const sesameGeo = getCachedGeo('g_sesame', () => new THREE.SphereGeometry(0.009, 5, 5));
    const sesameMat = getCachedMat('g_sesame', { color: 0xfef3c7, roughness: 0.55 });
    const vegGeo = getCachedGeo('g_veg', () => new THREE.BoxGeometry(0.04, 0.065, 0.075));

    if (recipe?.station === 'grill' && recipe.base === 'garlic_bread') {
      const breadGeo = getCachedGeo('gb_slice', () => new THREE.BoxGeometry(0.11, 0.055, 0.2));
      const breadMat = getCachedMat('gb_crust_' + isBurnt, {
        color: isBurnt ? 0x3b1f10 : 0xd99b38,
        roughness: isBurnt ? 0.92 : 0.65
      });
      const butterGeo = getCachedGeo('gb_butter', () => new THREE.BoxGeometry(0.092, 0.012, 0.165));
      const butterMat = getCachedMat('gb_butter_' + isBurnt, {
        color: isBurnt ? 0x4b2e16 : 0xfde047,
        roughness: isBurnt ? 0.85 : 0.24
      });
      const herbGeo = getCachedGeo('gb_herb', () => new THREE.BoxGeometry(0.016, 0.01, 0.016));
      const herbMat = getCachedMat('gb_herb', { color: 0x4ade80, roughness: 0.7 });
      for (const [bx, bz, ry] of [
        [-0.12, -0.01, 0.24],
        [0, 0.01, 0.16],
        [0.12, -0.01, 0.28]
      ] as const) {
        const slice = new THREE.Mesh(breadGeo, breadMat);
        slice.position.set(bx, 0.078, bz);
        slice.rotation.set(0, ry, -0.14);
        const butter = new THREE.Mesh(butterGeo, butterMat);
        butter.position.set(bx, 0.107, bz);
        butter.rotation.set(0, ry, -0.14);
        const herb = new THREE.Mesh(herbGeo, herbMat);
        herb.position.set(bx + 0.015, 0.116, bz - 0.02);
        g.add(slice, butter, herb);
      }
      g.add(platter);
      return g;
    }
    // 2 xiên thịt nướng bo tròn bóng mật ong có vệt cháy xém & mè rang
    const hasSesame = recipe?.station === 'grill' && recipe.sesame;
    for (const sz of [-0.065, 0.065]) {
      const stick = new THREE.Mesh(stickGeo, stickMat);
      stick.rotation.z = Math.PI / 2;
      stick.position.set(0, 0.095, sz);
      g.add(stick);
      for (let i = -1; i <= 1; i++) {
        const chunk = new THREE.Mesh(chunkGeo, meatMat);
        chunk.scale.set(1.18, 0.84, 0.96);
        chunk.position.set(i * 0.13, 0.095, sz);
        chunk.rotation.set(0.1 * i, 0.15 * i, 0.08);
        g.add(chunk);
        const sear = new THREE.Mesh(searGeo, searMat);
        sear.position.set(i * 0.13, 0.142, sz);
        sear.rotation.y = 0.45;
        g.add(sear);
        if (hasSesame && !isBurnt) {
          const seed = new THREE.Mesh(sesameGeo, sesameMat);
          seed.position.set(i * 0.13 + 0.02, 0.145, sz + 0.018);
          g.add(seed);
        }
      }
      const greenBit = new THREE.Mesh(vegGeo, vegMat);
      greenBit.position.set(0.065, 0.095, sz);
      g.add(greenBit);
    }
    g.add(platter);
    return g;
  }

  if (kind === 'fryer') {
    const basket = new THREE.Mesh(
      getCachedGeo('f_bsk', () => new THREE.BoxGeometry(0.46, 0.11, 0.34)),
      getCachedMat('f_bsk', { color: 0x991b1b, roughness: 0.72 })
    );
    basket.position.y = 0.055;
    const paper = new THREE.Mesh(
      getCachedGeo('f_paper', () => new THREE.BoxGeometry(0.42, 0.02, 0.3)),
      getCachedMat('f_paper', { color: 0xfef3c7, roughness: 0.9 })
    );
    paper.position.y = 0.11;

    const fryCoat = recipe?.station === 'fryer' ? recipe.coat : 'cheese_powder';
    const fryColor = isBurnt
      ? 0x3f1d0b
      : fryCoat === 'cheese_powder'
        ? 0xf59e0b
        : fryCoat === 'sweet_chili'
          ? 0xd9581e
          : 0xd99116;
    const fryRough = isBurnt ? 0.9 : fryCoat === 'sweet_chili' ? 0.34 : 0.72;
    const crispMat = getCachedMat(`f_crisp_${isBurnt}_${fryCoat}`, {
      color: fryColor,
      roughness: fryRough
    });
    const pieceGeo = getCachedGeo('f_piece', () => new THREE.DodecahedronGeometry(0.078, 1));
    for (const [px, py, pz, s] of [
      [-0.1, 0.16, -0.04, 1.0],
      [0.02, 0.175, 0.04, 1.12],
      [0.12, 0.155, -0.03, 0.95],
      [-0.02, 0.21, -0.01, 0.85]
    ]) {
      const piece = new THREE.Mesh(pieceGeo, crispMat);
      piece.scale.set(1.2 * s, 0.78 * s, 0.92 * s);
      if (recipe?.station === 'fryer' && recipe.base === 'potato_wedges') piece.scale.set(1.5, 0.34, 0.43);
      if (recipe?.station === 'fryer' && recipe.base === 'golden_gyoza') piece.scale.set(1.24, 0.93, 0.48);
      piece.rotation.y = px * 4;
      piece.position.set(px, py, pz);
      g.add(piece);
    }
    if (!isBurnt && fryCoat === 'garlic_chili_salt') {
      const speckGeo = getCachedGeo('f_herb', () => new THREE.BoxGeometry(0.016, 0.01, 0.016));
      const speckMat = getCachedMat('f_herb', { color: 0x22c55e, roughness: 0.7 });
      for (const [hx, hy, hz] of [
        [-0.09, 0.21, -0.03],
        [0.03, 0.23, 0.03],
        [0.11, 0.2, -0.02],
        [-0.01, 0.26, 0]
      ] as const) {
        const sp = new THREE.Mesh(speckGeo, speckMat);
        sp.position.set(hx, hy, hz);
        g.add(sp);
      }
    }

    // Chén sốt tương ớt nhỏ đặt góc rổ
    const ramekin = new THREE.Mesh(getCachedGeo('f_ram', () => new THREE.CylinderGeometry(0.052, 0.04, 0.045, 10)), pbr.warmCeramicMat);
    ramekin.position.set(0.16, 0.13, 0.09);
    const sauce = new THREE.Mesh(
      getCachedGeo('f_sauce', () => new THREE.CircleGeometry(0.044, 10)),
      getCachedMat('f_sauce_' + variantColor, { color: variantColor, roughness: 0.2 })
    );
    sauce.rotation.x = -Math.PI / 2;
    sauce.position.set(0.16, 0.154, 0.09);
    g.add(basket, paper, ramekin, sauce);
    return g;
  }

  // Ly nước 2 tầng Ombre trong suốt có đá viên, nắp ép kín & ống hút nghiêng
  const outerCup = new THREE.Mesh(
    getCachedGeo('dr_cup', () => new THREE.CylinderGeometry(0.125, 0.092, 0.35, 16)),
    getCachedMat('dr_cup', {
      color: 0xffffff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.32
    })
  );
  outerCup.position.y = 0.175;
  const liquidLower = new THREE.Mesh(
    getCachedGeo('dr_l1', () => new THREE.CylinderGeometry(0.104, 0.085, 0.16, 14)),
    getCachedMat(`dr_l1_${variantColor}`, { color: variantColor, roughness: 0.16, transparent: true, opacity: 0.9 })
  );
  liquidLower.name = 'dish-drink-fill';
  liquidLower.position.y = 0.1;
  const liquidUpper = new THREE.Mesh(
    getCachedGeo('dr_l2', () => new THREE.CylinderGeometry(0.114, 0.104, 0.13, 14)),
    getCachedMat('dr_l2', { color: 0xfef08a, roughness: 0.18, transparent: true, opacity: 0.72 })
  );
  liquidUpper.name = 'dish-drink-fill';
  liquidUpper.position.y = 0.24;

  g.add(outerCup);
  if (prepStage > 1) g.add(liquidLower);

  const iceMat = getCachedMat('dr_ice', { color: 0xe0f2fe, roughness: 0.1, transparent: true, opacity: 0.75 });
  const iceGeo = getCachedGeo('dr_ice', () => new THREE.BoxGeometry(0.055, 0.055, 0.055));
  for (let i = 0; i < 2; i++) {
    const ice = new THREE.Mesh(iceGeo, iceMat);
    ice.position.set(i === 0 ? -0.025 : 0.03, 0.27, i === 0 ? 0.02 : -0.02);
    ice.rotation.set(0.4, 0.6, 0.25);
    if (recipe?.station !== 'drink' || recipe.hasIce) g.add(ice);
  }
  if (prepStage === 1) return g;
  if (recipe?.station === 'drink' && recipe.topping) {
    const color = { peach_slices: 0xffa335, boba_pearls: 0x291711, coconut_jelly: 0xfff9de }[recipe.topping];
    for (let i = 0; i < 4; i++) {
      const pearl = new THREE.Mesh(
        getCachedGeo('pearl', () => new THREE.SphereGeometry(0.022, 8, 6)),
        getCachedMat('pearl_' + color, { color, roughness: 0.3 })
      );
      pearl.position.set(0.07 * Math.cos(i * 1.57), 0.31, 0.07 * Math.sin(i * 1.57));
      if (recipe.topping === 'peach_slices') pearl.scale.set(1.9, 0.8, 0.85);
      g.add(pearl);
    }
  }
  g.add(liquidUpper);
  if (prepStage === 2) return g;

  const lid = new THREE.Mesh(getCachedGeo('dr_lid', () => new THREE.CylinderGeometry(0.13, 0.13, 0.025, 16)), pbr.warmCeramicMat);
  lid.position.y = 0.355;
  const straw = new THREE.Mesh(
    getCachedGeo('dr_straw', () => new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8)),
    getCachedMat('dr_straw', { color: 0xe11d48, roughness: 0.35 })
  );
  straw.position.set(0.028, 0.42, 0);
  straw.rotation.z = -0.2;
  g.add(lid, straw);
  return g;
}

export function createCoinStack3D(pbr: BistroPBRBundle): THREE.Group {
  const g = new THREE.Group();
  const coinGeo = getCachedGeo('coin', () => new THREE.CylinderGeometry(0.13, 0.13, 0.032, 16));
  for (let i = 0; i < 5; i++) {
    const coin = new THREE.Mesh(coinGeo, pbr.brassMat);
    coin.position.set((i % 2) * 0.018, 0.025 + i * 0.038, ((i + 1) % 2) * 0.012);
    coin.castShadow = true;
    g.add(coin);
  }
  return g;
}

export function createCookingStation3D(
  stationId: StationId,
  pos: THREE.Vector3,
  pbr: BistroPBRBundle
): Station3DRig {
  const root = new THREE.Group();
  root.position.copy(pos);

  // Thân tủ bếp gỗ tối + mặt inox chống dính có viền bo chuyên nghiệp
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.96, 1.44), pbr.darkTimberMat);
  body.position.y = 0.48;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  // Mặt tủ có tay nắm đồng tinh tế ở phía trước
  for (const hx of [-0.52, 0.52]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.04), pbr.tableWoodMat);
    door.position.set(hx, 0.46, 0.73);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.04, 8), pbr.brassMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(hx > 0 ? 0.14 : -0.14, 0.52, 0.76);
    root.add(door, knob);
  }

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.09, 1.54), pbr.brushedSteelMat);
  counterTop.position.y = 1.0;
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  root.add(counterTop);

  const activeFoodAnchor = new THREE.Group();
  let fryerBasket: THREE.Group | null = null;
  let coalMesh: THREE.Mesh | null = null;
  let strainerRig: THREE.Group | null = null;
  let ladleRig: THREE.Group | null = null;
  let pourStreamMesh: THREE.Mesh | null = null;
  let tongsRig: THREE.Group | null = null;
  let oilFoamMesh: THREE.Mesh | null = null;
  let iceScoopRig: THREE.Group | null = null;
  let sealerLeverRig: THREE.Group | null = null;

  if (stationId === 'noodle') {
    // 2 Nồi nước hầm inox đôi + giỏ trụng mì cán gỗ
    const potData: readonly [number, number][] = [
      [-0.5, 0xd4a038],
      [0.44, 0xc2341b]
    ];
    for (const [px, brothCol] of potData) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.39, 0.40, 32), pbr.brushedSteelMat);
      pot.position.set(px, 1.24, -0.12);
      pot.castShadow = true;
      const broth = new THREE.Mesh(
        new THREE.CircleGeometry(0.403, 32),
        new THREE.MeshStandardMaterial({
          color: brothCol,
          roughness: 0.16,
          emissive: brothCol,
          emissiveIntensity: 0.18
        })
      );
      broth.rotation.x = -Math.PI / 2;
      broth.position.set(px, 1.445, -0.12);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.412, 0.014, 6, 32), pbr.brushedSteelMat);
      lip.rotation.x = Math.PI / 2;
      lip.position.set(px, 1.45, -0.12);
      const grip = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.013, 6, 16, Math.PI), pbr.copperMat);
      grip.position.set(px, 1.32, 0.285);
      grip.rotation.x = Math.PI / 2;
      root.add(pot, broth, lip, grip);
    }
    // Muôi múc nước dùng đồng gác miệng nồi
    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), pbr.copperMat);
    ladle.position.set(-0.22, 1.54, 0.12);
    ladle.rotation.set(0.45, 0, -0.35);
    root.add(ladle);

    // Tủ kính xe Phở truyền thống Việt Nam lệch mép trái (không chắn góc nhìn Counter POV vào tô đang làm!)
    const cabFrame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.74, 0.56), pbr.brushedSteelMat);
    cabFrame.position.set(-0.84, 1.4, 0.08);
    cabFrame.castShadow = true;
    const cabFront = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.7), pbr.phoCabinetDecalMat);
    cabFront.position.set(-0.84, 1.4, 0.37);
    const cabTop = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.6), pbr.brushedSteelMat);
    cabTop.position.set(-0.84, 1.78, 0.08);
    root.add(cabFrame, cabFront, cabTop);

    // Dụng cụ múc 3D vật lý Trạm 1: Vợt trụng mì + Muôi múc nước dùng + Dòng nước chan + Đôi đũa gắp topping
    strainerRig = new THREE.Group();
    strainerRig.position.set(-0.46, 1.46, -0.08);
    const stCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.12, 0.18, 12, 1, true),
      getCachedMat('st_wire', { color: 0xe2e8f0, metalness: 0.78, roughness: 0.3, wireframe: true })
    );
    const stRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 16), pbr.brushedSteelMat);
    stRim.rotation.x = Math.PI / 2;
    stRim.position.y = 0.09;
    const stHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.56, 8), pbr.tableWoodMat);
    stHandle.position.set(-0.08, 0.24, 0.24);
    stHandle.rotation.x = 0.85;
    const stNoodle = new THREE.Mesh(
      getCachedGeo('n_nest', () => new THREE.TorusKnotGeometry(0.09, 0.022, 24, 6, 2, 3)),
      getCachedMat('n_nest', { color: 0xfde68a, roughness: 0.42 })
    );
    stNoodle.name = 'strainer-noodle';
    stNoodle.scale.set(0.95, 0.48, 0.95);
    stNoodle.position.y = 0.02;
    stNoodle.visible = false;
    strainerRig.add(stCup, stRim, stHandle, stNoodle);
    root.add(strainerRig);

    ladleRig = new THREE.Group();
    ladleRig.position.set(0.46, 1.48, -0.1);
    const lBowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      pbr.copperMat
    );
    const lLiq = new THREE.Mesh(
      new THREE.CircleGeometry(0.105, 12),
      new THREE.MeshStandardMaterial({ color: 0xd4a038, roughness: 0.14, metalness: 0.08 })
    );
    lLiq.name = 'ladle-liquid';
    lLiq.rotation.x = -Math.PI / 2;
    lLiq.position.y = -0.01;
    lLiq.visible = false;
    const lHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.54, 6), pbr.copperMat);
    lHandle.position.set(0.04, 0.22, -0.18);
    lHandle.rotation.x = -0.78;
    ladleRig.add(lBowl, lLiq, lHandle);
    root.add(ladleRig);

    pourStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.018, 0.52, 8),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
    );
    pourStreamMesh.position.set(0.18, 1.42, 0.44);
    pourStreamMesh.visible = false;
    root.add(pourStreamMesh);

    tongsRig = new THREE.Group();
    tongsRig.position.set(0.68, 1.54, 0.34);
    for (const off of [-0.025, 0.025]) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.48, 6), pbr.tableWoodMat);
      stick.position.set(off, 0, 0);
      stick.rotation.z = off > 0 ? 0.1 : -0.1;
      tongsRig.add(stick);
    }
    tongsRig.visible = false;
    root.add(tongsRig);

    activeFoodAnchor.position.set(0.18, 1.05, 0.44);
  } else if (stationId === 'grill') {
    // Bếp nướng than hồng Yakitori có các viên than đỏ rực phát Bloom!
    const trough = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 0.96), pbr.castIronMat);
    trough.position.set(-0.08, 1.15, -0.04);
    root.add(trough);

    coalMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.08, 0.82),
      new THREE.MeshStandardMaterial({
        color: 0xff5a1f,
        emissive: 0xea3c0c,
        emissiveIntensity: 1.55,
        roughness: 0.85
      })
    );
    coalMesh.position.set(-0.08, 1.24, -0.04);
    root.add(coalMesh);

    // Các cục than hoa gồ ghề tạo chiều sâu
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0x3b180e,
      emissive: 0xd9380b,
      emissiveIntensity: 0.85,
      roughness: 0.9
    });
    for (let i = 0; i < 9; i++) {
      const lump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), emberMat);
      lump.position.set(-0.65 + (i % 5) * 0.29, 1.28, -0.22 + Math.floor(i / 5) * 0.36);
      root.add(lump);
    }

    // Thanh vỉ nướng gang song song
    for (let i = -5; i <= 5; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.88, 6), pbr.castIronMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(-0.08 + i * 0.145, 1.32, -0.04);
      root.add(bar);
    }

    // Lọ sốt mật ong & chổi quét sốt 3D quét bóng xiên nướng!
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.22, transparent: true, opacity: 0.85 })
    );
    jar.position.set(0.95, 1.15, 0.2);
    root.add(jar);
    tongsRig = new THREE.Group();
    tongsRig.position.set(0.95, 1.42, 0.2);
    const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.36, 6), pbr.tableWoodMat);
    bHandle.position.y = 0.14;
    const bHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.03), getCachedMat('br_head', { color: 0xfef3c7, roughness: 0.7 }));
    bHead.position.y = -0.05;
    tongsRig.add(bHandle, bHead);
    root.add(tongsRig);
    activeFoodAnchor.position.set(-0.08, 1.35, -0.04);
  } else if (stationId === 'fryer') {
    // Bếp chiên ngập dầu công nghiệp + giỏ lưới inox có tay cầm gỗ nâng/hạ mượt
    const vat = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 1.02), pbr.brushedSteelMat);
    vat.position.set(-0.1, 1.2, -0.05);
    const oil = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 0.86),
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        roughness: 0.12,
        metalness: 0.15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.24
      })
    );
    oil.rotation.x = -Math.PI / 2;
    oil.position.set(-0.1, 1.38, -0.05);
    root.add(vat, oil);

    fryerBasket = new THREE.Group();
    const meshBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.28, 0.66),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.82, roughness: 0.26, wireframe: true })
    );
    const rimFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 0.68), pbr.brushedSteelMat);
    rimFrame.position.y = 0.14;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8), pbr.tableWoodMat);
    grip.rotation.x = Math.PI / 2 - 0.22;
    grip.position.set(0, 0.22, 0.56);
    fryerBasket.add(meshBox, rimFrame, grip);
    fryerBasket.position.set(-0.1, 1.54, -0.05);
    root.add(fryerBasket);

    // Vòng bọt dầu sôi 3D sủi liên tục khi nhúng giỏ chiên
    oilFoamMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.58, 18),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    oilFoamMesh.rotation.x = -Math.PI / 2;
    oilFoamMesh.position.set(-0.1, 1.395, -0.05);
    oilFoamMesh.visible = false;
    root.add(oilFoamMesh);

    activeFoodAnchor.position.set(0.84, 1.05, 0.24);
  } else {
    // Trạm 4: 3 bình nước giải khát thủy tinh + vòi gạt inox + máy dập nắp
    const dispColors = [0xf59e0b, 0x0284c7, 0xd97706];
    dispColors.forEach((col, i) => {
      const x = -0.62 + i * 0.46;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.12, 12), pbr.brushedSteelMat);
      base.position.set(x, 1.1, -0.2);
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.175, 0.175, 0.52, 14),
        new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: 0.84, roughness: 0.12 })
      );
      tank.position.set(x, 1.42, -0.2);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.04, 14), pbr.castIronMat);
      lid.position.set(x, 1.69, -0.2);
      const tap = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.12), pbr.brushedSteelMat);
      tap.position.set(x, 1.18, -0.01);
      root.add(base, tank, lid, tap);
    });
    const sealer = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.66, 0.44), pbr.brushedSteelMat);
    sealer.position.set(0.76, 1.36, -0.1);
    sealerLeverRig = new THREE.Group();
    sealerLeverRig.position.set(0.98, 1.38, -0.02);
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 8), pbr.castIronMat);
    lever.position.set(0.03, 0.14, 0.08);
    lever.rotation.x = 0.55;
    sealerLeverRig.add(lever);
    root.add(sealer, sealerLeverRig);

    iceScoopRig = new THREE.Group();
    iceScoopRig.position.set(-0.62, 1.48, 0.36);
    const scCup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.14, 10), pbr.brushedSteelMat);
    scCup.rotation.z = Math.PI / 2;
    const scIce = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), getCachedMat('dr_ice', { color: 0xe0f2fe, roughness: 0.1, transparent: true, opacity: 0.78 }));
    scIce.position.y = 0.04;
    const scH = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), pbr.tableWoodMat);
    scH.rotation.z = Math.PI / 2;
    scH.position.set(-0.15, 0, 0);
    iceScoopRig.add(scCup, scIce, scH);
    iceScoopRig.visible = false;
    root.add(iceScoopRig);

    pourStreamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.016, 0.38, 8),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.85 })
    );
    pourStreamMesh.position.set(0.32, 1.48, 0.34);
    pourStreamMesh.visible = false;
    root.add(pourStreamMesh);

    activeFoodAnchor.position.set(0.32, 1.05, 0.34);
  }
  root.add(activeFoodAnchor);

  // Bạt vải bố tối phủ lên Trạm chưa mở khóa
  const lockOverlay = new THREE.Group();
  const tarp = new THREE.Mesh(
    new THREE.BoxGeometry(2.34, 0.78, 1.52),
    new THREE.MeshStandardMaterial({ color: 0x1e222b, transparent: true, opacity: 0.82, roughness: 0.92 })
  );
  tarp.position.y = 1.28;
  lockOverlay.add(tarp);
  root.add(lockOverlay);

  // Vòng sáng đồng tinh tế đánh dấu vùng đứng bếp
  const highlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.84, 28),
    new THREE.MeshBasicMaterial({ color: 0xf5c878, side: THREE.DoubleSide, transparent: true, opacity: 0.18 })
  );
  highlightRing.rotation.x = -Math.PI / 2;
  highlightRing.position.set(0, 0.02, 1.24);
  root.add(highlightRing);

  return {
    root,
    stationId,
    lockOverlay,
    activeFoodAnchor,
    fryerBasket,
    coalMesh,
    highlightRing,
    strainerRig,
    ladleRig,
    pourStreamMesh,
    tongsRig,
    oilFoamMesh,
    iceScoopRig,
    sealerLeverRig
  };
}

export function createDiningTable3D(
  tableIndex: number,
  pos: THREE.Vector3,
  pbr: BistroPBRBundle,
  isBarCounter = false
): Table3DRig {
  const root = new THREE.Group();
  root.position.copy(pos);

  // Mặt bàn gỗ sồi (2 bàn quầy Bar gần bếp cao hơn, có gác chân đồng để nhìn đối diện trong Counter POV!)
  const topY = isBarCounter ? 0.9 : 0.82;
  const topW = isBarCounter ? 2.04 : 1.82;
  const topD = isBarCounter ? 1.02 : 1.18;
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(topW, 0.1, topD), pbr.tableWoodMat);
  tableTop.position.y = topY;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  root.add(tableTop);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(topW - 0.2, 0.11, topD - 0.2), pbr.darkTimberMat);
  apron.position.y = topY - 0.1;
  root.add(apron);

  const legH = topY - 0.04;
  const legGeo = new THREE.BoxGeometry(0.1, legH, 0.1);
  const lxOff = topW * 0.5 - 0.16;
  const lzOff = topD * 0.5 - 0.14;
  for (const [lx, lz] of [[-lxOff, -lzOff], [lxOff, -lzOff], [-lxOff, lzOff], [lxOff, lzOff]]) {
    const leg = new THREE.Mesh(legGeo, pbr.darkTimberMat);
    leg.position.set(lx, legH * 0.5, lz);
    leg.castShadow = true;
    root.add(leg);
  }
  if (isBarCounter) {
    const footRail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, topW - 0.24, 8), pbr.brassMat);
    footRail.rotation.z = Math.PI / 2;
    footRail.position.set(0, 0.24, lzOff);
    root.add(footRail);
  }

  // Khăn trải bàn dệt tre + tách trà sứ ấm + khay gia vị đời thực trên mỗi bàn ăn!
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(0.56, topD - 0.06), pbr.bambooRugMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.set(0.05, topY + 0.053, 0);
  const teaCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.075, 10), pbr.warmCeramicMat);
  teaCup.position.set(0.36, topY + 0.09, 0.3);
  root.add(runner, teaCup);

  const caddy = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.2), pbr.darkTimberMat);
  caddy.position.set(-0.68, topY + 0.07, -0.3);
  const chili = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.17, 8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32 })
  );
  chili.position.set(-0.75, topY + 0.17, -0.3);
  const soy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0x291a10, roughness: 0.25 })
  );
  soy.position.set(-0.66, topY + 0.16, -0.3);
  const chopCup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.14, 10), pbr.tableWoodMat);
  chopCup.position.set(-0.56, topY + 0.15, -0.3);
  chopCup.material = pbr.brushedSteelMat;
  chili.scale.y = 0.58 + (tableIndex % 3) * 0.16;
  chili.position.y = topY + 0.09 + 0.085 * chili.scale.y;
  root.add(caddy, chili, soy, chopCup);
  const chopsticks = new THREE.InstancedMesh(
    getCachedGeo('chopsticks', () => new THREE.CylinderGeometry(0.004, 0.006, 0.28, 5)),
    pbr.tableWoodMat, 7
  );
  const stick = new THREE.Object3D();
  for (let i = 0; i < 7; i++) {
    stick.position.set(-0.56 + (i - 3) * 0.009, topY + 0.23 + Math.sin(i) * 0.012, -0.3 + Math.cos(i * 3) * 0.014);
    stick.rotation.z = (3 - i) * 0.055;
    stick.updateMatrix();
    chopsticks.setMatrixAt(i, stick.matrix);
  }
  root.add(chopsticks);

  // Hũ nến thủy tinh phát lửa ấm nhấp nhô (có Bloom ấm áp)
  const candleJar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.062, 0.13, 12),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.18, transparent: true, opacity: 0.72 })
  );
  candleJar.position.set(0.68, topY + 0.11, -0.3);
  const candleFlame = new THREE.Mesh(
    new THREE.SphereGeometry(0.036, 8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.1, 1.55, 0.65), toneMapped: false })
  );
  candleFlame.scale.set(0.8, 1.5, 0.8);
  candleFlame.position.set(0.68, topY + 0.19, -0.3);
  root.add(candleJar, candleFlame);

  // Bóng tiếp xúc mềm dưới gầm bàn & ghế đẩu (luôn bám sàn gỗ kể cả khi tắt bóng đổ 3D!)
  const tableShadow = new THREE.Mesh(new THREE.PlaneGeometry(topW + 0.5, topD + 0.54), pbr.contactShadowMat);
  tableShadow.rotation.x = -Math.PI / 2;
  tableShadow.position.y = 0.012;
  const stoolZ = isBarCounter ? 0.76 : 0.86;
  const stoolShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), pbr.contactShadowMat);
  stoolShadow.rotation.x = -Math.PI / 2;
  stoolShadow.position.set(0, 0.012, stoolZ);
  root.add(tableShadow, stoolShadow);

  // Ghế đẩu gỗ chính cho khách ngồi phía trước bàn + ghế đẩu phụ đặt phía mép ngoài tạo dáng bàn đôi ấm cúng!
  const seatTopY = isBarCounter ? 0.56 : 0.48;
  const addStoolAt = (sx: number, sz: number): void => {
    const stoolGroup = new THREE.Group();
    stoolGroup.position.set(sx, 0, sz);
    const stoolMat = isBarCounter ? pbr.darkTimberMat : getCachedMat('red_stool', { color: 0xae2820, roughness: 0.46 });
    stoolGroup.rotation.y = Math.sin(tableIndex * 7 + sx) * 0.18;
    const seatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.06, 14), stoolMat);
    seatTop.position.y = seatTopY;
    seatTop.castShadow = true;
    stoolGroup.add(seatTop);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const sLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, seatTopY, 6), stoolMat);
      sLeg.position.set(Math.cos(a) * 0.17, seatTopY * 0.5, Math.sin(a) * 0.17);
      sLeg.rotation.z = -Math.cos(a) * 0.08;
      sLeg.rotation.x = Math.sin(a) * 0.08;
      stoolGroup.add(sLeg);
    }
    root.add(stoolGroup);
  };
  addStoolAt(0, stoolZ);
  addStoolAt(pos.x < 0 ? -1.16 : 1.16, 0.02);

  const dishAnchor = new THREE.Group();
  dishAnchor.position.set(-0.08, topY + 0.05, 0.06);
  const coinAnchor = new THREE.Group();
  coinAnchor.position.set(0.52, topY + 0.05, 0.2);
  const dirtyAnchor = new THREE.Group();
  dirtyAnchor.position.set(-0.12, topY + 0.05, 0.06);
  root.add(dishAnchor, coinAnchor, dirtyAnchor);

  const highlightRing = new THREE.Mesh(
    new THREE.RingGeometry(0.98, 1.14, 28),
    new THREE.MeshBasicMaterial({ color: 0x86efac, side: THREE.DoubleSide, transparent: true, opacity: 0.12 })
  );
  highlightRing.rotation.x = -Math.PI / 2;
  highlightRing.position.set(0, 0.02, 0);
  root.add(highlightRing);

  const seatPos = new THREE.Vector3(pos.x, pos.y, pos.z + stoolZ);
  return { root, tableIndex, seatPos, dishAnchor, coinAnchor, dirtyAnchor, candleFlame, highlightRing };
}

export function createTrashBin3D(pos: THREE.Vector3, pbr: BistroPBRBundle): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pos);
  const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.72, 16), pbr.brushedSteelMat);
  bin.position.y = 0.36;
  bin.castShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 16), pbr.castIronMat);
  lid.position.y = 0.74;
  const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.14), pbr.castIronMat);
  pedal.position.set(0.28, 0.04, 0);
  g.add(bin, lid, pedal);
  return g;
}

/**
 * Toàn bộ 9 vật phẩm nâng cấp không gian & thiết bị 3D chi tiết cao
 */
export function createDecor3DMap(pbr: BistroPBRBundle): Record<string, THREE.Group> {
  const map: Record<string, THREE.Group> = {};

  // 1. Bộ 4 đèn lồng lụa Hội An treo cả cửa quán lẫn sân hiên ngoài trời!
  const lanterns = new THREE.Group();
  const lSilkMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff8c24,
    emissiveIntensity: 1.55,
    roughness: 0.45
  });
  for (const [lx, lz] of [
    [-8.35, 4.78],
    [8.35, 4.78],
    [-8.35, 7.65],
    [8.35, 7.65]
  ] as const) {
    const holder = new THREE.Group();
    holder.position.set(lx, 2.54, lz);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6), pbr.castIronMat);
    cord.position.y = -0.13;
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 10), pbr.darkTimberMat);
    capTop.position.y = -0.26;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), lSilkMat);
    body.scale.set(0.92, 1.2, 0.92);
    body.position.y = -0.58;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.05, 10), pbr.darkTimberMat);
    capBot.position.y = -0.92;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 8), pbr.brassMat);
    tassel.position.y = -1.06;
    holder.add(cord, capTop, body, capBot, tassel);
    lanterns.add(holder);
  }
  map['lantern_silk'] = lanterns;

  // 2. Rèm vải chàm treo cao trên chụp hút (không chắn góc camera Counter POV z=-4.7!)
  const noren = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 13.6, 8), pbr.darkTimberMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 3.82, -3.72);
  noren.add(rod);
  for (let i = 0; i < 8; i++) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.035), pbr.norenFabricMat);
    flap.position.set(-5.6 + i * 1.6, 3.52, -3.72);
    noren.add(flap);
  }
  map['noren_curtain'] = noren;

  // 3. Nồi hầm đồng đỏ gò tay bên cạnh Trạm 1 mở rộng
  const kettle = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.44, 16), pbr.copperMat);
  pot.position.set(-6.5, 1.24, -3.5);
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), pbr.copperMat);
  lid.position.set(-6.5, 1.45, -3.5);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), pbr.brassMat);
  knob.position.set(-6.5, 1.63, -3.5);
  kettle.add(pot, lid, knob);
  map['broth_kettle'] = kettle;

  // 4. Chú mèo tam thể trên kệ gỗ bên trái quán mở rộng
  const cat = new THREE.Group();
  const cushion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.46, 0.1, 16),
    new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.92 })
  );
  cushion.position.set(-8.3, 1.24, -0.55);

  const catActor = new THREE.Group();
  catActor.name = 'cat-actor';
  catActor.position.set(-8.3, 1.24, -0.55);
  const catShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), pbr.contactShadowMat);
  catShadow.name = 'cat-shadow';
  catShadow.rotation.x = -Math.PI / 2;
  catShadow.position.y = 0.02;
  catShadow.visible = false;
  const catBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.82 })
  );
  catBody.scale.set(1.22, 0.72, 0.94);
  catBody.position.set(0, 0.2, 0);
  const catHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.82 })
  );
  catHead.position.set(0.22, 0.24, 0.08);
  const orangePatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 })
  );
  orangePatch.position.set(-0.08, 0.27, 0.08);
  const darkPatch = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85 })
  );
  darkPatch.position.set(-0.14, 0.25, -0.09);
  const earGeo = new THREE.ConeGeometry(0.055, 0.11, 4);
  const earL = new THREE.Mesh(earGeo, new THREE.MeshStandardMaterial({ color: 0xd97706 }));
  earL.position.set(0.24, 0.39, 0.01);
  const earR = new THREE.Mesh(earGeo, new THREE.MeshStandardMaterial({ color: 0x292524 }));
  earR.position.set(0.24, 0.39, 0.15);
  const tail = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.036, 6, 14, Math.PI * 1.1),
    new THREE.MeshStandardMaterial({ color: 0xd97706 })
  );
  tail.name = 'cat-tail';
  tail.rotation.x = Math.PI / 2;
  tail.position.set(-0.06, 0.12, 0.16);
  catActor.add(catShadow, catBody, catHead, orangePatch, darkPatch, earL, earR, tail);
  cat.add(cushion, catActor);
  map['calico_cat'] = cat;

  // 5. Kệ gia vị thủ công & bộ điều áp than hồng (đặt cao để không chắn góc camera Counter POV)
  const spice = new THREE.Group();
  spice.position.set(-1.75, 2.58, -4.88);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.36), pbr.tableWoodMat);
  spice.add(shelf);
  [0xb91c1c, 0xca8a04, 0x15803d, 0xea580c].forEach((c, idx) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, transparent: true, opacity: 0.88 })
    );
    jar.position.set(-0.54 + idx * 0.36, 0.16, 0);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.05, 8), pbr.tableWoodMat);
    cork.position.set(-0.54 + idx * 0.36, 0.3, 0);
    spice.add(jar, cork);
  });
  map['charcoal_regulator'] = spice;

  // 6. Đài Radio đèn điện tử gỗ cổ điển trên kệ gỗ bên trái
  const radio = new THREE.Group();
  radio.position.set(-8.3, 1.44, -1.85);
  const rBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.72), pbr.tableWoodMat);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.32), pbr.brassMat);
  grille.position.set(0.23, -0.02, -0.14);
  const dial = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.13),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.45, 0.85), toneMapped: false })
  );
  dial.rotation.y = Math.PI / 2;
  dial.position.set(0.24, 0.08, 0.16);
  radio.add(rBox, grille, dial);
  map['lofi_radio'] = radio;

  // 7. Chậu Bonsai Tùng La Hán dáng bay trên đôn gỗ cánh phải
  const bonsai = new THREE.Group();
  bonsai.position.set(8.18, 0.45, 1.85);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.9, 0.76), pbr.darkTimberMat);
  const bPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.25, 0.24, 14),
    new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.24 })
  );
  bPot.position.y = 0.57;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 0.56, 8), pbr.darkTimberMat);
  trunk.position.set(-0.04, 0.94, 0);
  trunk.rotation.z = -0.22;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.82 });
  for (const [fx, fy, fz, rad] of [
    [0.14, 1.24, 0.02, 0.34],
    [-0.16, 1.12, 0.12, 0.25],
    [0.02, 1.38, -0.1, 0.26]
  ]) {
    const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), leafMat);
    pad.scale.set(1.3, 0.58, 1.15);
    pad.position.set(fx, fy, fz);
    bonsai.add(pad);
  }
  bonsai.add(stand, bPot, trunk);
  map['bonsai_pine'] = bonsai;

  // 8. Quạt lồng đồng cổ quay mượt gắn tường lam gỗ bên phải
  const fan = new THREE.Group();
  fan.position.set(8.35, 2.02, 0.25);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 20), pbr.brassMat);
  ring.rotation.y = Math.PI / 2;
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), pbr.brassMat);
  const blades = new THREE.Group();
  blades.name = 'fan-blades';
  for (let i = 0; i < 4; i++) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.34, 0.11), pbr.brassMat);
    bl.rotation.x = (i * Math.PI) / 2;
    blades.add(bl);
  }
  fan.add(ring, hub, blades);
  map['smart_fryer_timer'] = fan;

  // 9. Mèo Thần Tài sứ bóng vẫy tay trên đôn gỗ cạnh cửa sân hiên phải
  const lucky = new THREE.Group();
  lucky.position.set(8.22, 0.65, 4.42);
  const ped = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.3, 0.66), pbr.darkTimberMat);
  const lBody = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), pbr.warmCeramicMat);
  lBody.scale.set(1, 1.15, 0.95);
  lBody.position.y = 0.88;
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.035, 8, 14),
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.96;
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), pbr.brassMat);
  bell.position.set(0, 0.92, 0.21);
  const paw = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), pbr.brassMat);
  paw.name = 'lucky-paw';
  paw.position.set(-0.22, 1.04, 0.12);
  lucky.add(ped, lBody, collar, bell, paw);
  map['lucky_cat_gold'] = lucky;

  return map;
}
