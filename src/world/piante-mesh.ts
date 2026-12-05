// Disegno di alberi, palme e rocce: un InstancedMesh per zolla e forma, con le zolle lontane spente
// a ogni frame. Solo aspetto: le collisioni sono in `foresta.ts`. Nessuna allocazione per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centroZolla, LATO_ZOLLA, zollaDi } from './foresta';
import type { Piantina } from './vegetazione';

/** Quota a cui poggiano le piante (il suolo vero). */
const QUOTA_SUOLO = 0;
/** Oltre questa distanza dalla camera (più mezza diagonale della zolla) la zolla non si disegna. */
const DISTANZA_DISEGNO = 90;
const MEZZA_DIAGONALE = (LATO_ZOLLA * Math.SQRT2) / 2;

/** Vero se la zolla col centro in (cx, cz) può avere qualcosa a meno di 90 m dalla camera. */
export function zollaInVista(
  cx: number,
  cz: number,
  camera: { x: number; z: number },
  /** Quanto il contenuto si estende oltre (cx, cz); di norma metà diagonale di una zolla. */
  margine: number = MEZZA_DIAGONALE,
): boolean {
  return Math.hypot(cx - camera.x, cz - camera.z) <= DISTANZA_DISEGNO + margine;
}

export interface Piante {
  group: THREE.Group;
  /** Da chiamare a ogni frame: spegne le zolle troppo lontane dalla camera. */
  update(camera: THREE.Vector3): void;
}

function parte(
  geo: THREE.BufferGeometry,
  color: number,
  m: THREE.Matrix4 = new THREE.Matrix4(),
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.attributes.position!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.deleteAttribute('uv');
  return g;
}

const mat = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Matrix4 =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion(),
    new THREE.Vector3(sx, sy, sz),
  );

/** Forme di base alte 1 m (le rocce larghe 1 m): tronco e chioma con vertex color. */
function forme(): Record<string, THREE.BufferGeometry> {
  const tronco = 0x7a4e2d;
  const unisci = (parti: THREE.BufferGeometry[]): THREE.BufferGeometry =>
    mergeGeometries(parti, false);
  const chioma = (r: number, x: number, y: number, z: number, sy: number, c: number) =>
    parte(new THREE.IcosahedronGeometry(r, 1), c, mat(x, y, z, 1, sy, 1));
  const out: Record<string, THREE.BufferGeometry> = {};
  out['albero0'] = unisci([
    parte(new THREE.CylinderGeometry(0.03, 0.05, 0.65, 6), tronco, mat(0, 0.325, 0)),
    chioma(0.3, 0, 0.78, 0, 0.85, 0x2f9e44),
    chioma(0.2, 0.15, 0.62, 0.05, 0.8, 0x3fae3a),
  ]);
  out['albero1'] = unisci([
    parte(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), tronco, mat(0, 0.25, 0)),
    parte(new THREE.ConeGeometry(0.28, 0.5, 7), 0x1f7a3a, mat(0, 0.55, 0)),
    parte(new THREE.ConeGeometry(0.2, 0.4, 7), 0x2a8a3a, mat(0, 0.8, 0)),
  ]);
  out['albero2'] = unisci([
    parte(new THREE.CylinderGeometry(0.035, 0.06, 0.6, 6), tronco, mat(0, 0.3, 0)),
    chioma(0.36, 0, 0.78, 0, 0.55, 0x3fae3a),
    chioma(0.22, -0.2, 0.7, 0.1, 0.6, 0x58b83a),
    chioma(0.22, 0.2, 0.72, -0.1, 0.6, 0x2f9e44),
  ]);
  for (const v of [0, 1]) {
    const parti: THREE.BufferGeometry[] = [
      parte(new THREE.CylinderGeometry(0.02, 0.035, 0.8, 6), v ? 0x8a5a33 : tronco, mat(0, 0.4, 0)),
    ];
    const foglie = v ? 6 : 7;
    for (let i = 0; i < foglie; i++) {
      const a = (i / foglie) * Math.PI * 2;
      const m = new THREE.Matrix4()
        .makeRotationY(a)
        .multiply(new THREE.Matrix4().makeTranslation(0.17, 0.85, 0))
        .multiply(new THREE.Matrix4().makeRotationZ(-0.45))
        .multiply(new THREE.Matrix4().makeScale(0.4, 0.025, 0.1));
      parti.push(parte(new THREE.BoxGeometry(1, 1, 1), v ? 0x58b83a : 0x3fae3a, m));
    }
    out[`palma${v}`] = unisci(parti);
  }
  out['roccia0'] = unisci([
    parte(new THREE.IcosahedronGeometry(0.5, 0), 0x8a8f98, mat(0, 0.25, 0, 1, 0.7, 1)),
  ]);
  out['roccia1'] = unisci([
    parte(new THREE.DodecahedronGeometry(0.5, 0), 0x7b8088, mat(0, 0.25, 0, 1.2, 0.6, 0.9)),
  ]);
  return out;
}

/** Una zolla di una forma: le sue istanze, nel punto di mezzo della zolla. */
interface Zolla {
  mesh: THREE.InstancedMesh;
  cx: number;
  cz: number;
}

/** Piante in un `InstancedMesh` per zolla e forma. */
export function creaPiante(piante: readonly Piantina[]): Piante {
  const geo = forme();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const gruppi = new Map<string, { forma: string; zolla: string; lista: Piantina[] }>();
  for (const p of piante) {
    const forma = `${p.tipo}${p.variante}`;
    const zolla = zollaDi(p.x, p.z);
    const key = `${zolla}|${forma}`;
    const g = gruppi.get(key);
    if (g) g.lista.push(p);
    else gruppi.set(key, { forma, zolla, lista: [p] });
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const group = new THREE.Group();
  const zolle: Zolla[] = [];
  for (const { forma, zolla, lista } of gruppi.values()) {
    const mesh = new THREE.InstancedMesh(geo[forma]!, material, lista.length);
    lista.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rotazione);
      pos.set(p.x, QUOTA_SUOLO + (p.quota ?? 0) - (p.tipo === 'roccia' ? 0.1 : 0), p.z);
      sc.set(p.altezza, p.altezza, p.altezza);
      m.compose(pos, q, sc);
      mesh.setMatrixAt(i, m);
      const b = 0.85 + 0.3 * (((i * 53) % 10) / 10);
      mesh.setColorAt(i, col.setRGB(b, b, b));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    const c = centroZolla(zolla);
    zolle.push({ mesh, cx: c.x, cz: c.z });
  }
  return {
    group,
    update(camera) {
      for (let i = 0; i < zolle.length; i++) {
        const z = zolle[i]!;
        z.mesh.visible = zollaInVista(z.cx, z.cz, camera);
      }
    },
  };
}
