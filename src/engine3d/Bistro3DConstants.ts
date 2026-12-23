import * as THREE from 'three';
import type { StationId } from '../types/game.ts';
import {
  TABLE_COLLIDE_HALF_D,
  TABLE_COLLIDE_HALF_W,
  type TableRuntimeState
} from './Bistro3DTypes.ts';

export const STATION_POSITIONS: readonly { id: StationId; pos: THREE.Vector3 }[] = [
  { id: 'noodle', pos: new THREE.Vector3(-5.25, 0, -3.75) },
  { id: 'grill', pos: new THREE.Vector3(-1.75, 0, -3.75) },
  { id: 'fryer', pos: new THREE.Vector3(1.75, 0, -3.75) },
  { id: 'drink', pos: new THREE.Vector3(5.25, 0, -3.75) }
];

export const TABLE_POSITIONS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-3.85, 0, -0.25),
  new THREE.Vector3(3.85, 0, -0.25),
  new THREE.Vector3(-4.8, 0, 2.85),
  new THREE.Vector3(4.8, 0, 2.85),
  new THREE.Vector3(-4.6, -0.04, 5.95),
  new THREE.Vector3(4.6, -0.04, 5.95)
];

export const TRASH_POS = new THREE.Vector3(-8.05, 0, 1.55);
export const CAT_SHELF_POS = new THREE.Vector3(-8.3, 1.24, -0.55);
export const CAT_FLOOR_POS = new THREE.Vector3(-1.65, 0.02, 4.45);
export const HELPER_HOME_POS = new THREE.Vector3(6.65, 0, -1.68);

// Các hành lang ngang thực sự thoáng 100% giữa các hàng bàn (không nằm trong vùng va chạm z=[5.11, 6.79] của Bàn 4-5)
const SAFE_ROW_LANES_Z: readonly number[] = [-1.72, 1.3, 4.4];

function segmentBlockedByTable(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  tables: readonly TableRuntimeState[]
): boolean {
  const steps = 10;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const pz = z1 + (z2 - z1) * t;
    for (const tb of tables) {
      if (
        Math.abs(px - tb.pos.x) < TABLE_COLLIDE_HALF_W + 0.04 &&
        Math.abs(pz - tb.pos.z) < TABLE_COLLIDE_HALF_D + 0.04
      ) {
        return true;
      }
    }
  }
  return false;
}

function nearestSafeLaneZ(z: number): number {
  let best = SAFE_ROW_LANES_Z[0]!;
  let bestDist = Math.abs(z - best);
  for (let i = 1; i < SAFE_ROW_LANES_Z.length; i++) {
    const lane = SAFE_ROW_LANES_Z[i]!;
    const d = Math.abs(z - lane);
    if (d < bestDist) {
      bestDist = d;
      best = lane;
    }
  }
  return best;
}

/**
 * Sinh chuỗi waypoint đi vòng qua hành lang thoáng (ngang/dọc) để Đầu Bếp & Bé Phụ Bếp
 * không bao giờ kẹt chết vào cạnh bàn (như Bàn 1 từ vị trí nghỉ phía Đông).
 */
export function buildSafeFloorWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  tables: readonly TableRuntimeState[]
): THREE.Vector3[] {
  if (!segmentBlockedByTable(fromX, fromZ, toX, toZ, tables)) {
    return [];
  }
  const fy = (z: number): number => (z > 4.8 ? -0.04 : 0);
  const startLaneZ = nearestSafeLaneZ(fromZ);
  const endLaneZ = nearestSafeLaneZ(toZ);
  const aisleX =
    Math.abs(fromX) <= 2.2
      ? fromX
      : fromX >= 0
        ? 1.85
        : -1.85;

  const pts: THREE.Vector3[] = [];
  if (Math.abs(fromX) > 2.35 && segmentBlockedByTable(fromX, fromZ, aisleX, fromZ, tables)) {
    pts.push(new THREE.Vector3(fromX, fy(startLaneZ), startLaneZ));
    pts.push(new THREE.Vector3(aisleX, fy(startLaneZ), startLaneZ));
  } else if (Math.abs(fromX) > 2.35) {
    pts.push(new THREE.Vector3(aisleX, fy(fromZ), fromZ));
  }

  if (Math.abs(toX) > 2.35 && segmentBlockedByTable(aisleX, toZ, toX, toZ, tables)) {
    pts.push(new THREE.Vector3(aisleX, fy(endLaneZ), endLaneZ));
    pts.push(new THREE.Vector3(toX, fy(endLaneZ), endLaneZ));
  } else {
    pts.push(new THREE.Vector3(aisleX, fy(toZ), toZ));
  }
  return pts;
}

export function panFromX(worldX: number): number {
  return Math.max(-0.82, Math.min(0.82, worldX / 8.2));
}

export function resolveTableCollision(
  x: number,
  z: number,
  tables: readonly TableRuntimeState[]
): { x: number; z: number } {
  let fx = Math.max(-7.35, Math.min(7.35, x));
  let fz = Math.max(-2.35, Math.min(6.75, z));
  for (const tb of tables) {
    const dx = fx - tb.pos.x;
    const dz = fz - tb.pos.z;
    const overlapX = TABLE_COLLIDE_HALF_W - Math.abs(dx);
    const overlapZ = TABLE_COLLIDE_HALF_D - Math.abs(dz);
    if (overlapX > 0 && overlapZ > 0) {
      const pushZOutOfBounds = dz >= 0 && fz + overlapZ > 6.75;
      if (overlapX < overlapZ || pushZOutOfBounds) {
        fx += dx >= 0 ? overlapX : -overlapX;
      } else {
        fz += dz >= 0 ? overlapZ : -overlapZ;
      }
    }
  }
  return {
    x: Math.max(-7.35, Math.min(7.35, fx)),
    z: Math.max(-2.35, Math.min(6.75, fz))
  };
}

export function buildTableEntryWaypoints(tb: TableRuntimeState): THREE.Vector3[] {
  const laneZ = tb.pos.z + 1.12;
  const floorY = tb.pos.z > 4.8 ? -0.04 : 0;
  return [
    new THREE.Vector3(0, -0.06, 8.8),
    new THREE.Vector3(0, -0.04, 7.15),
    new THREE.Vector3(0, floorY, Math.min(7.15, laneZ)),
    new THREE.Vector3(tb.rig.seatPos.x, floorY, Math.min(7.15, laneZ)),
    tb.rig.seatPos.clone()
  ];
}

export function buildTableExitWaypoints(startPos: THREE.Vector3): THREE.Vector3[] {
  const aisleX = startPos.x >= 0 ? 0.6 : -0.6;
  const floorY = startPos.z > 4.8 ? -0.04 : 0;
  return [
    new THREE.Vector3(startPos.x, floorY, Math.min(7.2, startPos.z + 0.55)),
    new THREE.Vector3(aisleX, floorY, Math.min(7.2, startPos.z + 0.55)),
    new THREE.Vector3(aisleX, -0.04, 7.6),
    new THREE.Vector3(aisleX * 1.4, -0.06, 13.8)
  ];
}

export function disposeObject3D(root: THREE.Object3D): void {
  const disposeMat = (m: THREE.Material): void => {
    if (m.userData['shared']) return;
    const maybeMap = (m as THREE.MeshStandardMaterial).map;
    if (maybeMap && !maybeMap.userData?.['shared']) {
      maybeMap.dispose();
    }
    m.dispose();
  };
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) {
      if (obj.geometry && !obj.geometry.userData['shared']) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMat(m);
      } else if (obj.material instanceof THREE.Material) {
        disposeMat(obj.material);
      }
      obj.dispose();
      return;
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      if (obj instanceof THREE.Mesh && obj.geometry && !obj.geometry.userData['shared']) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMat(m);
      } else if (obj.material instanceof THREE.Material) {
        disposeMat(obj.material);
      }
    }
  });
}

export function clearGroup(g: THREE.Group): void {
  while (g.children.length > 0) {
    const child = g.children[0]!;
    g.remove(child);
    disposeObject3D(child);
  }
}
