// Disegno dei confini: roccia irregolare (facce piatte, colori a vertice grigi e bruni, muschio in
// cima) al posto delle scatole di pareti e massi, tronchi caduti come cilindri, canneti. Tutto unito
// per zolla; le collisioni restano le scatole di `confini.ts`. Nessuna allocazione per frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Canneto, Confini, TipoScatola } from './confini';
import { zollaDi } from './foresta';
import { zollaInVista } from './piante-mesh';
import type { Solid } from './solids';

const STELI_PER_CIUFFO = 5;
/** Quanto la roccia della parete sporge oltre la scatola (m): ogni faccia visibile resta coperta. */
const MARGINE_PARETE = 0.05;
const SPORGENZA_PARETE = 0.3;
const GRIGIO = [0.46, 0.45, 0.43] as const;
const BRUNO = [0.42, 0.33, 0.24] as const;
const MUSCHIO = [0.36, 0.5, 0.24] as const;
const ERBA = [0.36, 0.78, 0.22] as const;
const COLORE_TRONCO = [0.45, 0.3, 0.17] as const;

/** Forme di roccia: quelle dei confini, e `blocco` / `collina` per i luoghi (cima piatta, lati rientranti). */
export type TipoDisegno = TipoScatola | 'blocco' | 'collina';

export interface ConfiniMesh {
  group: THREE.Group;
  /** Da chiamare a ogni frame: spegne le zolle troppo lontane dalla camera. */
  update(camera: THREE.Vector3): void;
}

interface Zolla {
  mesh: THREE.Mesh;
  /** Centro e raggio (in pianta) del contenuto vero, non della zolla: una scatola lunga 31 m sporge dalla zolla. */
  cx: number;
  cz: number;
  raggio: number;
}

/** Zolla dalla geometria unita: centro e raggio dalla sfera che racchiude tutto. */
function zollaDaMesh(mesh: THREE.Mesh): Zolla {
  mesh.geometry.computeBoundingSphere();
  const s = mesh.geometry.boundingSphere!;
  return { mesh, cx: s.center.x, cz: s.center.z, raggio: s.radius };
}

/** Numero 0..1 stabile per un punto e un seme: due vertici nello stesso punto si spostano uguale. */
function caso(x: number, y: number, z: number, seme: number): number {
  let h =
    Math.imul(Math.round(x * 1000), 0x27d4eb2d) ^
    Math.imul(Math.round(y * 1000), 0x165667b1) ^
    Math.imul(Math.round(z * 1000), 0x9e3779b1) ^
    Math.imul(seme + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const mescola = (
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Finisce una geometria: senza indice, normali piatte, nessun UV (si uniscono tutte insieme). */
function pronta(g: THREE.BufferGeometry, facce = 0, seme = 0): THREE.BufferGeometry {
  g.deleteAttribute('uv');
  const out = g.index ? g.toNonIndexed() : g;
  out.computeVertexNormals();
  if (facce > 0) {
    // un colore per faccia (media dei tre vertici, con una variazione): facce ben distinte
    const c = out.attributes.color as THREE.BufferAttribute;
    for (let t = 0; t < c.count / 3; t++) {
      const f = 1 - facce / 2 + facce * caso(t, 1, 2, seme + 17);
      for (let k = 0; k < 3; k++) {
        const r = (c.getX(t * 3) + c.getX(t * 3 + 1) + c.getX(t * 3 + 2)) / 3;
        const gg = (c.getY(t * 3) + c.getY(t * 3 + 1) + c.getY(t * 3 + 2)) / 3;
        const b = (c.getZ(t * 3) + c.getZ(t * 3 + 1) + c.getZ(t * 3 + 2)) / 3;
        c.setXYZ(t * 3 + k, r * f, gg * f, b * f);
      }
    }
  }
  return out;
}

const segmenti = (misura: number, passo: number, max: number): number =>
  Math.min(max, Math.max(1, Math.ceil(misura / passo)));

/**
 * Roccia al posto di una scatola. `parete`: la roccia copre la scatola (sporge da 0,05 a 0,3 m), le cime
 * dei muri alti sono frastagliate. `masso`: forma tondeggiante, anche più piccola della scatola.
 * `massa`: come un masso ma poco arrotondata. Spigoli arrotondati, vertici spostati dal seme,
 * verde muschio sulle facce in alto.
 */
function roccia(
  s: Solid,
  tipo: TipoDisegno,
  centro: { x: number; y: number; z: number },
  size: { x: number; y: number; z: number },
  vicini: readonly Solid[] = [],
): THREE.BufferGeometry {
  const seme = s.id;
  // `blocco` e `collina`: roccia dei luoghi. La cima resta piatta alla quota della scatola, i lati
  // rientrano (facce irregolari, al massimo 0,2 m); dove la scatola ne tocca un'altra non si muove nulla
  const luogo = tipo === 'blocco' || tipo === 'collina';
  const margine = tipo === 'parete' ? MARGINE_PARETE : 0;
  const hx = size.x / 2 + margine;
  const hy = size.y / 2 + margine / 2;
  const hz = size.z / 2 + margine;
  const passo = luogo ? 0.9 : tipo === 'masso' ? 1.4 : 2;
  const max = luogo ? 8 : tipo === 'masso' ? 6 : 12;
  const g = new THREE.BoxGeometry(
    2 * hx,
    2 * hy,
    2 * hz,
    segmenti(2 * hx, passo, max),
    segmenti(2 * hy, passo, max - 2),
    segmenti(2 * hz, passo, max),
  );
  const minH = Math.min(hx, hy, hz);
  const raggio = luogo
    ? Math.min(0.15, 0.3 * minH)
    : tipo === 'masso'
      ? 0.85 * minH
      : tipo === 'massa'
        ? 0.3 * minH
        : Math.min(0.3, minH);
  const sporge = luogo
    ? -0.2
    : tipo === 'parete'
      ? SPORGENZA_PARETE
      : tipo === 'masso'
        ? 0.12
        : 0.3;
  const alto = luogo ? 0 : size.y > 3 && tipo === 'parete' ? 1.6 : tipo === 'parete' ? 0.1 : 0.25;
  const EPS_CONTATTO = 1e-3;
  /** Il punto sta su una scatola vicina (la tocca): resta dov'è, così non si aprono fessure. */
  const tocca = (x: number, y: number, z: number): boolean =>
    vicini.some(
      (v) =>
        x >= v.min.x - EPS_CONTATTO &&
        x <= v.max.x + EPS_CONTATTO &&
        y >= v.min.y - EPS_CONTATTO &&
        y <= v.max.y + EPS_CONTATTO &&
        z >= v.min.z - EPS_CONTATTO &&
        z <= v.max.z + EPS_CONTATTO,
    );
  const base = mescola(GRIGIO, BRUNO, caso(0, 0, 0, seme));
  const pos = g.attributes.position as THREE.BufferAttribute;
  const n = pos.count;
  const colori = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const sopra = py > hy - 1e-4;
    if (luogo && tocca(px + centro.x, py + centro.y, pz + centro.z)) {
      pos.setXYZ(i, px + centro.x, py + centro.y, pz + centro.z);
      const t = (py + hy) / (2 * hy);
      const v = 0.86 + 0.14 * t + (caso(px, py, pz, seme + 11) - 0.5) * 0.14;
      let c: [number, number, number] = [base[0] * v, base[1] * v, base[2] * v];
      if (tipo === 'collina' && sopra) c = mescola(c, ERBA, 1);
      colori.set(c, i * 3);
      continue;
    }
    // arrotonda gli spigoli: il punto resta dentro la scatola
    const ix = Math.max(-(hx - raggio), Math.min(hx - raggio, px));
    const iy = Math.max(-(hy - raggio), Math.min(hy - raggio, py));
    const iz = Math.max(-(hz - raggio), Math.min(hz - raggio, pz));
    let dx = px - ix;
    let dy = py - iy;
    let dz = pz - iz;
    const len = Math.hypot(dx, dy, dz);
    let x = px;
    let y = py;
    let z = pz;
    if (len > 1e-9 && raggio > 0) {
      x = ix + (dx / len) * raggio;
      y = iy + (dy / len) * raggio;
      z = iz + (dz / len) * raggio;
    } else {
      dx = Math.abs(px) / hx > 0.999 ? Math.sign(px) : 0;
      dy = Math.abs(py) / hy > 0.999 ? Math.sign(py) : 0;
      dz = Math.abs(pz) / hz > 0.999 ? Math.sign(pz) : 0;
    }
    // spostamento in fuori (lungo la normale), uguale per i vertici nello stesso punto
    const r1 = caso(px, py, pz, seme);
    const norma = Math.hypot(dx, dy, dz);
    if (norma > 1e-9) {
      const spinta = (sporge * r1) / norma;
      x += dx * spinta;
      y += dy * spinta;
      z += dz * spinta;
    }
    if (luogo && (sopra || py < -hy + 1e-4)) {
      // cima piatta e base appoggiata: nessuno spostamento in altezza
      y = py;
    }
    if (sopra) y += alto * caso(px, 7, pz, seme + 3);
    pos.setXYZ(i, x + centro.x, y + centro.y, z + centro.z);
    // colore: più scuro in basso, venature casuali, muschio in cima
    const t = (py + hy) / (2 * hy);
    const v = 0.86 + 0.14 * t + (caso(px, py, pz, seme + 11) - 0.5) * 0.14;
    let c: [number, number, number] = [base[0] * v, base[1] * v, base[2] * v];
    if (tipo === 'collina') {
      // un colle: la cima è erba, la fascia sotto il bordo mezza erba
      if (sopra) c = mescola(c, ERBA, 1);
      else if (hy - py < 0.15) c = mescola(c, ERBA, 0.45 + 0.3 * caso(px, 3, pz, seme + 5));
    } else if (sopra || t > 0.85) c = mescola(c, MUSCHIO, 0.25 + 0.4 * caso(px, 3, pz, seme + 5));
    colori.set(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colori, 3));
  return pronta(g, 0.3, seme);
}

/** Punte di roccia sulla cima dei muri alti: restano dentro la pianta della scatola, inclinate. */
function punte(
  s: Solid,
  centro: { x: number; z: number },
  size: { x: number; z: number },
  cima: number,
): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const quante = Math.ceil(Math.max(size.x, size.z) / 7);
  for (let k = 0; k < quante; k++) {
    const r = (i: number): number => caso(k, i, 0, s.id + 101);
    const a = 1.2 + 1.4 * r(1);
    const b = 1.4 + 2.2 * r(2);
    const c = 1.2 + 1.2 * r(3);
    if (size.x / 2 < a + 0.1 || size.z / 2 < c + 0.1) continue;
    const g = new THREE.IcosahedronGeometry(1, 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(
        centro.x + (r(4) * 2 - 1) * (size.x / 2 - a),
        cima - 0.4,
        centro.z + (r(5) * 2 - 1) * (size.z / 2 - c),
      ),
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler((r(6) - 0.5) * 0.5, r(7) * Math.PI, (r(8) - 0.5) * 0.5),
      ),
      new THREE.Vector3(a, b, c),
    );
    const colori = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const f = 1 + (caso(pos.getX(i), pos.getY(i), pos.getZ(i), s.id + k) - 0.5) * 0.35;
      pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i) * f);
      const col = mescola(mescola(GRIGIO, BRUNO, r(9)), MUSCHIO, pos.getY(i) > 0.4 ? 0.3 : 0);
      colori.set(col, i * 3);
    }
    g.applyMatrix4(m);
    g.setAttribute('color', new THREE.BufferAttribute(colori, 3));
    out.push(pronta(g, 0.3, s.id + k));
  }
  return out;
}

/** Tronco caduto: un cilindro marrone coricato lungo z dentro la scatola. */
function tronco(
  s: Solid,
  centro: { x: number; y: number; z: number },
  size: { x: number; y: number; z: number },
): THREE.BufferGeometry {
  const raggio = Math.min(size.x, size.y) / 2;
  const g = new THREE.CylinderGeometry(raggio, raggio * 0.9, size.z, 8, 1);
  g.rotateX(Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colori = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const f = 1 + (caso(pos.getX(i), pos.getY(i), pos.getZ(i), s.id) - 0.5) * 0.12;
    pos.setXYZ(i, pos.getX(i) * f, pos.getY(i) * f, pos.getZ(i));
    const v = 0.85 + 0.3 * caso(Math.round(pos.getX(i) * 4), 0, Math.round(pos.getY(i) * 4), s.id);
    colori.set([COLORE_TRONCO[0] * v, COLORE_TRONCO[1] * v, COLORE_TRONCO[2] * v], i * 3);
  }
  g.translate(centro.x, centro.y - (size.y / 2 - raggio), centro.z);
  g.setAttribute('color', new THREE.BufferAttribute(colori, 3));
  return pronta(g);
}

/** Pareti, massi e tronchi caduti: roccia irregolare, unita in una mesh per zolla. */
function scatole(
  confini: Pick<Confini, 'solidi'> & {
    tipi: ReadonlyMap<number, TipoDisegno>;
    /** Altre scatole (non disegnate qui) che le rocce toccano: lì i vertici non si muovono. */
    contorno?: readonly Solid[];
  },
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
    const tipo = confini.tipi.get(s.id) ?? 'parete';
    const vicini =
      tipo === 'blocco' || tipo === 'collina'
        ? [...confini.solidi, ...(confini.contorno ?? [])].filter(
            (v) =>
              v !== s &&
              v.min.x <= s.max.x + 0.01 &&
              v.max.x >= s.min.x - 0.01 &&
              v.min.y <= s.max.y + 0.01 &&
              v.max.y >= s.min.y - 0.01 &&
              v.min.z <= s.max.z + 0.01 &&
              v.max.z >= s.min.z - 0.01,
          )
        : [];
    const parti =
      tipo === 'legno' ? [tronco(s, centro, size)] : [roccia(s, tipo, centro, size, vicini)];
    if (tipo === 'parete' && size.y >= 6) parti.push(...punte(s, centro, size, s.max.y));
    const chiave = zollaDi(centro.x, centro.z);
    const lista = perZolla.get(chiave);
    if (lista) lista.push(...parti);
    else perZolla.set(chiave, parti);
  }
  for (const lista of perZolla.values()) {
    const geo = mergeGeometries(lista, false);
    for (const g of lista) g.dispose();
    const mesh = new THREE.Mesh(geo, materiale);
    group.add(mesh);
    out.push(zollaDaMesh(mesh));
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
  for (const parti of perZolla.values()) {
    const geo = mergeGeometries(parti, false);
    for (const g of parti) g.dispose();
    const mesh = new THREE.Mesh(geo, materiale);
    group.add(mesh);
    out.push(zollaDaMesh(mesh));
  }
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

/** Disegna pareti, massi, tronchi caduti e canneti dei confini. */
export function creaConfiniMesh(confini: Confini): ConfiniMesh {
  const group = new THREE.Group();
  const zolle: Zolla[] = [];
  scatole(
    confini,
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    zolle,
    group,
  );
  canneti(confini.canneti, new THREE.MeshLambertMaterial({ vertexColors: true }), zolle, group);
  return {
    group,
    update(camera) {
      for (let i = 0; i < zolle.length; i++) {
        const z = zolle[i]!;
        z.mesh.visible = zollaInVista(z.cx, z.cz, camera, z.raggio);
      }
    },
  };
}

/** Una scatola dei luoghi da disegnare come roccia (`roccia`: grigia; `collina`: cima d'erba). */
export interface LuogoRoccia {
  solid: Solid;
  forma: 'roccia' | 'collina';
}

/** Disegna le scatole dei luoghi come roccia a facce piatte: la collisione resta la scatola. */
export function creaLuoghiMesh(
  luoghi: readonly LuogoRoccia[],
  /** Le altre scatole dei luoghi (scalinata, muri...), contro cui le rocce non si ritirano. */
  contorno: readonly Solid[] = [],
): ConfiniMesh {
  const group = new THREE.Group();
  const zolle: Zolla[] = [];
  const tipi = new Map<number, TipoDisegno>(
    luoghi.map((l) => [l.solid.id, l.forma === 'collina' ? 'collina' : 'blocco']),
  );
  scatole(
    { solidi: luoghi.map((l) => l.solid), tipi, contorno },
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
    zolle,
    group,
  );
  return {
    group,
    update(camera) {
      for (let i = 0; i < zolle.length; i++) {
        const z = zolle[i]!;
        z.mesh.visible = zollaInVista(z.cx, z.cz, camera, z.raggio);
      }
    },
  };
}
