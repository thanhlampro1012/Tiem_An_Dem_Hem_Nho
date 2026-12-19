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
export const HELPER_HOME_POS = new THREE.Vector3(7.45, 0, -0.65);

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
      if (overlapX < overlapZ) {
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
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !obj.geometry.userData['shared']) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (!m.userData['shared']) m.dispose();
        }
      } else if (obj.material instanceof THREE.Material && !obj.material.userData['shared']) {
        obj.material.dispose();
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
