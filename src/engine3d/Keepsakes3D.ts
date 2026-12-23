import * as THREE from 'three';
import { createPaintedTexture, type BistroPBRBundle } from './ProceduralPBR.ts';

export interface KeepsakeShelf3D {
  root: THREE.Group;
  /** Khóa là customerId, khớp với KEEPSAKES trong data/Conversations.ts. */
  items: Record<string, THREE.Group>;
}

function solid(geo: THREE.BufferGeometry, color: number, roughness = 0.6, metalness = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  mesh.castShadow = true;
  return mesh;
}

/** Tờ giấy hoặc tấm hình dựng nghiêng, dựa lưng vào tường. */
function leaningSheet(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, border: number): THREE.Group {
  const g = new THREE.Group();
  const back = solid(new THREE.BoxGeometry(w + border, h + border, 0.018), 0xf7f8f4, 0.8);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({
      map: typeof document === 'undefined' ? null : createPaintedTexture(Math.round(w * 400), Math.round(h * 400), draw),
      roughness: 0.85
    })
  );
  face.position.z = 0.011;
  g.add(back, face);
  g.children.forEach((c) => {
    c.position.y += (h + border) / 2;
  });
  g.rotation.x = -0.2;
  return g;
}

function buildItem(id: string, pbr: BistroPBRBundle): THREE.Group {
  const g = new THREE.Group();
  switch (id) {
    case 'guard_minh': {
      const body = solid(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 12), 0x2b2f33, 0.5, 0.3);
      body.rotation.z = Math.PI / 2;
      body.position.set(-0.06, 0.075, 0);
      const head = solid(new THREE.CylinderGeometry(0.075, 0.048, 0.1, 14), 0x2b2f33, 0.5, 0.3);
      head.rotation.z = -Math.PI / 2;
      head.position.set(0.11, 0.075, 0);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.064, 14),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.4, 0.9), toneMapped: false })
      );
      lens.rotation.y = Math.PI / 2;
      lens.position.set(0.162, 0.075, 0);
      g.add(body, head, lens);
      break;
    }
    case 'student_linh':
      g.add(
        leaningSheet(0.36, 0.28, (c) => {
          c.fillStyle = '#26385c';
          c.fillRect(0, 0, 144, 112);
          c.fillStyle = '#e8b64c';
          c.fillRect(34, 56, 76, 40);
          c.fillStyle = '#1b6f6a';
          c.beginPath();
          c.moveTo(24, 58);
          c.lineTo(40, 34);
          c.lineTo(104, 34);
          c.lineTo(120, 58);
          c.fill();
          c.strokeStyle = '#cfe0ea';
          c.lineWidth = 1.6;
          for (let i = 0; i < 14; i++) {
            c.beginPath();
            c.moveTo(6 + i * 10, 6 + ((i * 17) % 40));
            c.lineTo(3 + i * 10, 18 + ((i * 17) % 40));
            c.stroke();
          }
          c.fillStyle = '#ffffff';
          c.font = '400 15px "Patrick Hand", sans-serif';
          c.fillText('Linh', 114, 107);
        }, 0.035)
      );
      break;
    case 'driver_tuan': {
      for (const x of [-0.1, 0.1]) {
        const wheel = solid(new THREE.TorusGeometry(0.052, 0.02, 6, 14), 0x1a1c1f, 0.8);
        wheel.position.set(x, 0.072, 0);
        g.add(wheel);
      }
      const frame = solid(new THREE.BoxGeometry(0.2, 0.05, 0.055), 0x2467a8, 0.35);
      frame.position.set(-0.01, 0.125, 0);
      const seat = solid(new THREE.BoxGeometry(0.12, 0.025, 0.055), 0x1a1c1f, 0.7);
      seat.position.set(-0.05, 0.165, 0);
      const fork = solid(new THREE.BoxGeometry(0.022, 0.15, 0.03), 0xc92f24, 0.4);
      fork.position.set(0.09, 0.15, 0);
      fork.rotation.z = 0.3;
      const bar = solid(new THREE.BoxGeometry(0.018, 0.018, 0.15), 0x9aa4ab, 0.3, 0.7);
      bar.position.set(0.065, 0.22, 0);
      g.add(frame, seat, fork, bar);
      break;
    }
    case 'musician_khoa':
      g.add(
        leaningSheet(0.25, 0.34, (c) => {
          c.fillStyle = '#fbf8ec';
          c.fillRect(0, 0, 100, 136);
          c.fillStyle = '#14231f';
          c.textAlign = 'center';
          c.font = '400 13px "Patrick Hand", sans-serif';
          c.fillText('Đèn Vàng Cuối Hẻm', 50, 15);
          for (let s = 0; s < 4; s++) {
            c.fillStyle = '#4a5651';
            for (let l = 0; l < 5; l++) c.fillRect(7, 26 + s * 27 + l * 3.4, 86, 0.9);
            c.fillStyle = '#14231f';
            for (let n = 0; n < 7; n++) {
              const y = 27 + s * 27 + ((n * 5 + s * 3) % 13);
              c.fillRect(14 + n * 11, y, 4, 3);
              c.fillRect(17.4 + n * 11, y - 9, 1, 10);
            }
          }
          c.fillStyle = 'rgba(190,120,40,0.32)';
          c.beginPath();
          c.arc(72, 92, 13, 0, Math.PI * 2);
          c.fill();
        }, 0.012)
      );
      break;
    case 'grandma_sau':
      for (const [x, tilt] of [[-0.05, 0.24], [0.06, -0.3]] as const) {
        const stick = solid(new THREE.BoxGeometry(0.045, 0.32, 0.028), 0xcda55a, 0.7);
        stick.position.set(x, 0.16, 0);
        stick.rotation.set(-0.16, 0, tilt);
        g.add(stick);
      }
      break;
    case 'office_ha': {
      const mug = solid(new THREE.CylinderGeometry(0.078, 0.07, 0.17, 16), 0xe9e4d6, 0.28);
      mug.position.y = 0.085;
      const band = solid(new THREE.CylinderGeometry(0.0785, 0.0765, 0.035, 16), 0xc92f24, 0.3);
      band.position.y = 0.11;
      const handle = solid(new THREE.TorusGeometry(0.047, 0.014, 6, 14, Math.PI), 0xe9e4d6, 0.28);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(0.075, 0.09, 0);
      g.add(mug, band, handle);
      break;
    }
    case 'chef_kenji':
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.4, 0.014), pbr.castIronMat);
        arm.position.set(s * 0.032, 0.2, 0);
        arm.rotation.set(-0.14, 0, s * 0.1);
        arm.castShadow = true;
        g.add(arm);
      }
      break;
    case 'streamer_miu':
      g.add(
        leaningSheet(0.26, 0.22, (c) => {
          c.fillStyle = '#3b2c20';
          c.fillRect(0, 0, 104, 88);
          c.fillStyle = '#e9b75a';
          c.beginPath();
          c.arc(54, 16, 9, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = '#c9ad63';
          c.fillRect(0, 60, 104, 28);
          for (const [x, col] of [[24, '#c92f24'], [52, '#eef3ee'], [78, '#2467a8']] as const) {
            c.fillStyle = '#1b1512';
            c.beginPath();
            c.arc(x, 40, 7, 0, Math.PI * 2);
            c.fill();
            c.fillStyle = col;
            c.fillRect(x - 8, 47, 16, 24);
          }
        }, 0.05)
      );
      break;
  }
  return g;
}

/** Kệ hai tầng bên tường phải, đựng những món khách quen gửi lại. */
export function createKeepsakeShelf3D(customerIds: readonly string[], pbr: BistroPBRBundle): KeepsakeShelf3D {
  const root = new THREE.Group();
  root.position.set(8.5, 0, -1.5);
  const items: Record<string, THREE.Group> = {};
  const levels = [1.05, 1.68] as const;
  for (const y of levels) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 2.1), pbr.paintedWoodMat);
    board.position.set(0, y, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    root.add(board);
    for (const z of [-0.85, 0.85]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), pbr.castIronMat);
      bracket.position.set(0.02, y - 0.08, z);
      bracket.rotation.z = -0.35;
      root.add(bracket);
    }
  }
  customerIds.forEach((id, i) => {
    const item = buildItem(id, pbr);
    // Quay mặt ra lối đi, hơi chếch về phía cửa để đứng đâu cũng thấy.
    const holder = new THREE.Group();
    holder.position.set(-0.02, levels[i < 4 ? 1 : 0] + 0.026, -0.78 + (i % 4) * 0.52);
    holder.rotation.y = -Math.PI / 2 + 0.75;
    holder.scale.setScalar(1.25);
    holder.add(item);
    holder.visible = false;
    root.add(holder);
    items[id] = holder;
  });
  root.visible = false;
  return { root, items };
}
