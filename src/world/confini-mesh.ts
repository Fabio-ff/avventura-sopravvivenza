// Disegno dei confini: pareti, massi e tronchi caduti uniti per zolla (texture `pietra` con UV di
// mondo), canneti del fiume. Solo aspetto: le collisioni sono in `confini.ts`. Nessuna allocazione
// per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Canneto, Confini } from './confini';
import { centroZolla, zollaDi } from './foresta';
import { zollaInVista } from './piante-mesh';
import { worldBoxUVs } from './uv-mondo';

/** Colore delle pietre prima che la texture si carichi (e tinta della texture dopo). */
export const COLORE_PIETRA = 0xb4bac2;
const COLORE_LEGNO = [0.55, 0.36, 0.2] as const;
const STELI_PER_CIUFFO = 5;

export interface ConfiniMesh {
  group: THREE.Group;
  /** Materiale della pietra: l'ambientazione vi mette la texture quando è pronta. */
  materialePietra: THREE.MeshLambertMaterial;
  /** Da chiamare a ogni frame: spegne le zolle troppo lontane dalla camera. */
  update(camera: THREE.Vector3): void;
}

interface Zolla {
  mesh: THREE.Mesh;
  cx: number;
  cz: number;
}

/** Numero pseudo-casuale 0..1 stabile per intero (variazione di tinta senza `Math.random`). */
function varia(n: number): number {
  const h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(n + 7, 0x85ebca6b);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function coloraTutto(g: THREE.BufferGeometry, r: number, gr: number, b: number): void {
  const n = g.attributes.position!.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([r, gr, b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Pareti, massi e tronchi caduti in una mesh per zolla; le pietre prendono la texture a ogni zolla. */
function scatole(
  confini: Confini,
  materiale: THREE.Material,
  out: Zolla[],
  group: THREE.Group,
): void {
  const perZolla = new Map<string, THREE.BufferGeometry[]>();
  for (const s of confini.solidi) {
    const size = { x: s.max.x - s.min.x, y: s.max.y - s.min.y, z: s.max.z - s.min.z };
    const centro = {
      x: (s.min.x + s.max.x) / 2,
      y: (s.min.y + s.max.y) / 2,
      z: (s.min.z + s.max.z) / 2,
    };
    const g = new THREE.BoxGeometry(size.x, size.y, size.z);
    g.translate(centro.x, centro.y, centro.z);
    g.setAttribute('uv', new THREE.BufferAttribute(worldBoxUVs(centro, size), 2));
    if (confini.legni.has(s.id)) coloraTutto(g, ...COLORE_LEGNO);
    else {
      const v = 0.85 + 0.15 * varia(s.id);
      coloraTutto(g, v, v, v);
    }
    const chiave = zollaDi(centro.x, centro.z);
    const lista = perZolla.get(chiave);
    if (lista) lista.push(g);
    else perZolla.set(chiave, [g]);
  }
  for (const [chiave, lista] of perZolla) {
    const geo = mergeGeometries(lista, false);
    for (const g of lista) g.dispose();
    const mesh = new THREE.Mesh(geo, materiale);
    group.add(mesh);
    const c = centroZolla(chiave);
    out.push({ mesh, cx: c.x, cz: c.z });
  }
}

/** Canneti: ciuffi di steli sottili e inclinati, uniti per zolla. */
function canneti(
  lista: readonly Canneto[],
  materiale: THREE.Material,
  out: Zolla[],
  group: THREE.Group,
): void {
  const perZolla = new Map<string, THREE.BufferGeometry[]>();
  const stelo = new THREE.ConeGeometry(0.035, 1, 3, 1, true);
  stelo.translate(0, 0.5, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  lista.forEach((c, i) => {
    const parti: THREE.BufferGeometry[] = [];
    for (let k = 0; k < STELI_PER_CIUFFO; k++) {
      const r = varia(i * 11 + k);
      const g = stelo.clone();
      e.set((varia(i * 5 + k * 3) - 0.5) * 0.35, 0, (varia(i * 7 + k * 2) - 0.5) * 0.35);
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(c.x + (r - 0.5) * 0.7, 0, c.z + (varia(i * 13 + k) - 0.5) * 0.7),
        q,
        new THREE.Vector3(1, c.altezza * (0.7 + 0.5 * varia(i * 3 + k)), 1),
      );
      g.applyMatrix4(m);
      const t = varia(i * 17 + k);
      coloraTutto(g, 0.42 + 0.2 * t, 0.6 + 0.12 * t, 0.2);
      parti.push(g);
    }
    const chiave = zollaDi(c.x, c.z);
    const l = perZolla.get(chiave);
    if (l) l.push(...parti);
    else perZolla.set(chiave, parti);
  });
  stelo.dispose();
  for (const [chiave, parti] of perZolla) {
    const geo = mergeGeometries(parti, false);
    for (const g of parti) g.dispose();
    const mesh = new THREE.Mesh(geo, materiale);
    group.add(mesh);
    const c = centroZolla(chiave);
    out.push({ mesh, cx: c.x, cz: c.z });
  }
}

/** Disegna pareti, massi, tronchi caduti e canneti dei confini. */
export function creaConfiniMesh(confini: Confini): ConfiniMesh {
  const group = new THREE.Group();
  const zolle: Zolla[] = [];
  const materialePietra = new THREE.MeshLambertMaterial({
    vertexColors: true,
    color: COLORE_PIETRA,
  });
  scatole(confini, materialePietra, zolle, group);
  canneti(confini.canneti, new THREE.MeshLambertMaterial({ vertexColors: true }), zolle, group);
  return {
    group,
    materialePietra,
    update(camera) {
      for (let i = 0; i < zolle.length; i++) {
        const z = zolle[i]!;
        z.mesh.visible = zollaInVista(z.cx, z.cz, camera);
      }
    },
  };
}
