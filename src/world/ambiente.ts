// Ambientazione da giungla: orizzonte, terreno, acqua nei fossati e vegetazione. Solo aspetto:
// niente collisioni. Budget tablet: nessuna ombra, nessuna allocazione per frame.
import * as THREE from 'three';
import { disposeObject3D } from '../app/dispose';
import {
  confiniDelLivello,
  improntaPalestra,
  pianteDelLivello,
  toSolids,
  type LevelData,
} from './build-level';
import { LARGHEZZA_FIUME_OLTRE } from './confini';
import { creaConfiniMesh, creaLuoghiMesh } from './confini-mesh';
import { buchiSuolo, QUOTA_LETTO, rettangoliSuolo, type Punto } from './esterno';
import { loadEnvTexture, tinta } from './materiali';
import { TILE } from './uv-mondo';
import { creaPiante } from './piante-mesh';
import { disponiVegetazione, type Rettangolo } from './vegetazione';

/** Azzurro in cima all'immagine dell'orizzonte: sfondo della scena. */
export const COLORE_CIELO = 0x76c9fc;
/** Foschia azzurro-verde all'orizzonte: colore della nebbia. */
export const COLORE_FOSCHIA = 0xa6d9e4;

const RAGGIO = 100;
/** Altezza del cilindro: mezzo giro (due ripetizioni) con le proporzioni dell'immagine (2752x1536). */
const ALTEZZA = (Math.PI * RAGGIO) / (2752 / 1536);
/** Posizione della linea dell'orizzonte nell'immagine, dall'alto (0..1). */
const ORIZZONTE_V = 0.55;
/**
 * Quota della linea dell'orizzonte: più alta degli occhi, così colline e alberi dell'immagine
 * spuntano sopra la recinzione di 6 m invece di restare nascosti dietro.
 */
const QUOTA_OCCHI = 45;
/** Piano finto oltre i limiti: appena sotto il suolo vero (quota 0). */
const QUOTA_TERRENO = -0.02;
/** Quanto si estende il piano finto oltre i limiti: più della nebbia (90 m). */
const MARGINE_PIANO = 130;
/** Colore delle lastre d'erba della palestra: il suolo vero ha la stessa tinta. */
const COLORE_ERBA = '#8fd694';
const QUOTA_ACQUA = -2.5;
const QUOTA_FONDALE = -3.6;
/** Piante solo visive attorno alla palestra (senza `esterno`). */
const ISTANZE = 200;
/** Quota del piano d'acqua del grande fiume: 0,1 m sotto la riva, 0,2 m sopra il letto. */
const QUOTA_ACQUA_FIUME = -0.1;
/** Colore del letto del fiume sotto l'acqua. */
const COLORE_LETTO = 0x8a7a55;
/** Sentieri: larghezza, quota appena sopra il suolo e tinta chiara. */
const LARGHEZZA_SENTIERO = 3;
const QUOTA_SENTIERO = 0.02;
const COLORE_SENTIERO = 0xd8c99a;

export interface Ambiente {
  group: THREE.Group;
  /** Da chiamare a ogni frame: il cielo segue la camera, l'acqua cambia colore piano piano. */
  update(time: number, camera: THREE.Vector3): void;
  dispose(): void;
}

/** Piano finto oltre il bordo del mondo, con un buco rettangolare grande quanto il mondo. */
function terreno(p: Rettangolo, margine: number): THREE.Mesh {
  // dopo la rotazione di -90° attorno a x, la y della forma diventa -z nel mondo
  const shape = new THREE.Shape();
  shape.moveTo(p.minX - margine, -(p.minZ - margine));
  shape.lineTo(p.maxX + margine, -(p.minZ - margine));
  shape.lineTo(p.maxX + margine, -(p.maxZ + margine));
  shape.lineTo(p.minX - margine, -(p.maxZ + margine));
  const buco = new THREE.Path();
  buco.moveTo(p.minX, -p.minZ);
  buco.lineTo(p.minX, -p.maxZ);
  buco.lineTo(p.maxX, -p.maxZ);
  buco.lineTo(p.maxX, -p.minZ);
  shape.holes.push(buco);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0x3d8a3a }));
  mesh.position.y = QUOTA_TERRENO;
  return mesh;
}

/** Rettangoli piatti a quota 0 (poi spostati): una geometria sola, UV in scala mondo. */
function lastre(rettangoli: readonly Rettangolo[]): THREE.BufferGeometry {
  const n = rettangoli.length;
  const pos = new Float32Array(n * 18);
  const uv = new Float32Array(n * 12);
  const norm = new Float32Array(n * 18);
  rettangoli.forEach((r, i) => {
    // due triangoli per rettangolo, visti dall'alto (antiorari)
    const v = [
      r.minX,
      r.minZ,
      r.minX,
      r.maxZ,
      r.maxX,
      r.maxZ,
      r.minX,
      r.minZ,
      r.maxX,
      r.maxZ,
      r.maxX,
      r.minZ,
    ];
    for (let k = 0; k < 6; k++) {
      pos.set([v[k * 2]!, 0, v[k * 2 + 1]!], i * 18 + k * 3);
      norm.set([0, 1, 0], i * 18 + k * 3);
      uv.set([v[k * 2]! / TILE, v[k * 2 + 1]! / TILE], i * 12 + k * 2);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.computeBoundingSphere();
  return geo;
}

/** Suolo vero: una mesh sola dai rettangoli, erba con UV in scala mondo. */
function suolo(rettangoli: readonly Rettangolo[]): THREE.Mesh {
  const mesh = new THREE.Mesh(
    lastre(rettangoli),
    new THREE.MeshLambertMaterial({ color: 0x3d8a3a }),
  );
  mesh.frustumCulled = false;
  return mesh;
}

/** Letto delle acque basse (a −0,3 m) e piano finto oltre i limiti: lastre a tinta unita a quota data. */
function lastreTinta(rettangoli: readonly Rettangolo[], quota: number, colore: number): THREE.Mesh {
  const mesh = new THREE.Mesh(lastre(rettangoli), new THREE.MeshLambertMaterial({ color: colore }));
  mesh.position.y = quota;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Piani d'acqua orizzontali (a quota 0, da alzare con `position.y`): un rettangolo ciascuno, con UV
 * nel riquadro di `larga` x `lunga` m che parte da (`minX`, `nord`), come il piano del fiume.
 */
function pianiAcqua(
  rettangoli: readonly Rettangolo[],
  minX: number,
  nord: number,
  larga: number,
  lunga: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const indice: number[] = [];
  rettangoli.forEach((r, i) => {
    // visti dall'alto, antiorari (normale verso l'alto)
    for (const [x, z] of [
      [r.minX, r.maxZ],
      [r.maxX, r.maxZ],
      [r.maxX, r.minZ],
      [r.minX, r.minZ],
    ] as const) {
      pos.push(x, 0, z);
      uv.push((x - minX) / larga, (nord + lunga - z) / lunga);
    }
    const k = i * 4;
    indice.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      rettangoli.flatMap(() => [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]),
      3,
    ),
  );
  g.setIndex(indice);
  return g;
}

/** Piano finto oltre i limiti del mondo; a sud lascia il posto al fiume e riprende sulla riva opposta. */
function terrenoEsterno(l: Rettangolo, margine: number): THREE.Mesh {
  return lastreTinta(
    [
      { minX: l.minX - margine, maxX: l.maxX + margine, minZ: l.minZ - margine, maxZ: l.minZ },
      { minX: l.minX - margine, maxX: l.minX, minZ: l.minZ, maxZ: l.maxZ },
      { minX: l.maxX, maxX: l.maxX + margine, minZ: l.minZ, maxZ: l.maxZ },
      {
        minX: l.minX - margine,
        maxX: l.maxX + margine,
        minZ: l.maxZ + LARGHEZZA_FIUME_OLTRE,
        maxZ: l.maxZ + margine,
      },
    ],
    QUOTA_TERRENO,
    0x3d8a3a,
  );
}

/** Unione di rettangoli come rettangoli senza sovrapposizioni (strisce lungo x). */
export function unioneRettangoli(rettangoli: readonly Rettangolo[]): Rettangolo[] {
  const xs = [...new Set(rettangoli.flatMap((r) => [r.minX, r.maxX]))].sort((a, b) => a - b);
  const out: Rettangolo[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const minX = xs[i]!;
    const maxX = xs[i + 1]!;
    const intervalli = rettangoli
      .filter((r) => r.minX <= minX && r.maxX >= maxX)
      .map((r) => [r.minZ, r.maxZ] as const)
      .sort((a, b) => a[0] - b[0]);
    let z0 = 0;
    let z1 = -Infinity;
    for (const [a, b] of intervalli) {
      if (a > z1) {
        if (z1 > z0) out.push({ minX, maxX, minZ: z0, maxZ: z1 });
        z0 = a;
        z1 = b;
      } else z1 = Math.max(z1, b);
    }
    if (z1 > z0) out.push({ minX, maxX, minZ: z0, maxZ: z1 });
  }
  return out;
}

/** Parti (parametro 0..1) del segmento a-b che non stanno dentro nessuna delle `acque`. */
export function trattiAsciutti(
  a: Punto,
  b: Punto,
  acque: readonly Rettangolo[],
): [number, number][] {
  const dentro: [number, number][] = [];
  for (const r of acque) {
    let t0 = 0;
    let t1 = 1;
    for (const [p, d, lo, hi] of [
      [a.x, b.x - a.x, r.minX, r.maxX],
      [a.z, b.z - a.z, r.minZ, r.maxZ],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (p < lo || p > hi) t1 = -1;
      } else {
        const u = (lo - p) / d;
        const v = (hi - p) / d;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
    }
    if (t0 < t1) dentro.push([t0, t1]);
  }
  dentro.sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  let t = 0;
  for (const [t0, t1] of dentro) {
    if (t0 > t) out.push([t, t0]);
    t = Math.max(t, t1);
  }
  if (t < 1) out.push([t, 1]);
  return out;
}

/**
 * Strisce piatte lungo i sentieri: un rettangolo per tratto e un disco a ogni punto intermedio.
 * Dove il sentiero passa nell'acqua bassa non si disegna (la striscia galleggerebbe sull'acqua).
 */
function sentieri(
  lista: readonly (readonly Punto[])[],
  acque: readonly Rettangolo[] = [],
): THREE.Mesh {
  const meta = LARGHEZZA_SENTIERO / 2;
  const SEGMENTI_DISCO = 12;
  const pos: number[] = [];
  const tri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number): void => {
    pos.push(ax, 0, az, bx, 0, bz, cx, 0, cz);
  };
  // visti dall'alto i tre vertici devono essere antiorari (normale verso l'alto)
  const orienta = (
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cx: number,
    cz: number,
  ): void => {
    const croce = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (croce < 0) tri(ax, az, bx, bz, cx, cz);
    else tri(ax, az, cx, cz, bx, bz);
  };
  for (const s of lista) {
    for (let i = 0; i + 1 < s.length; i++) {
      const a0 = s[i]!;
      const b0 = s[i + 1]!;
      const len = Math.hypot(b0.x - a0.x, b0.z - a0.z) || 1;
      const nx = (-(b0.z - a0.z) / len) * meta;
      const nz = ((b0.x - a0.x) / len) * meta;
      for (const [t0, t1] of trattiAsciutti(a0, b0, acque)) {
        const a = { x: a0.x + (b0.x - a0.x) * t0, z: a0.z + (b0.z - a0.z) * t0 };
        const b = { x: a0.x + (b0.x - a0.x) * t1, z: a0.z + (b0.z - a0.z) * t1 };
        orienta(a.x + nx, a.z + nz, a.x - nx, a.z - nz, b.x - nx, b.z - nz);
        orienta(a.x + nx, a.z + nz, b.x - nx, b.z - nz, b.x + nx, b.z + nz);
      }
    }
    for (let i = 1; i + 1 < s.length; i++) {
      const c = s[i]!;
      if (acque.some((r) => c.x >= r.minX && c.x <= r.maxX && c.z >= r.minZ && c.z <= r.maxZ))
        continue;
      for (let k = 0; k < SEGMENTI_DISCO; k++) {
        const t0 = (k / SEGMENTI_DISCO) * Math.PI * 2;
        const t1 = ((k + 1) / SEGMENTI_DISCO) * Math.PI * 2;
        orienta(
          c.x,
          c.z,
          c.x + Math.cos(t0) * meta,
          c.z + Math.sin(t0) * meta,
          c.x + Math.cos(t1) * meta,
          c.z + Math.sin(t1) * meta,
        );
      }
    }
  }
  const n = pos.length / 3;
  const normali = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) normali[i * 3 + 1] = 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normali, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({
      color: COLORE_SENTIERO,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  mesh.position.y = QUOTA_SENTIERO;
  mesh.frustumCulled = false;
  return mesh;
}

/** Piccola texture di onde chiare su fondo neutro, che si ripete senza giunture (disegnata una volta). */
function texturaOnde(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d');
  if (c) {
    c.fillStyle = '#d8d8d8';
    c.fillRect(0, 0, size, size);
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (const [y, fase] of [
      [20, 0],
      [52, 1.7],
      [84, 3.1],
      [116, 4.6],
    ] as const) {
      c.beginPath();
      for (let x = 0; x <= size; x += 4) {
        const yy = y + Math.sin((x / size) * Math.PI * 2 + fase) * 5;
        if (x === 0) c.moveTo(x, yy);
        else c.lineTo(x, yy);
      }
      c.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Crea l'ambientazione attorno al livello: suolo, orizzonte, acqua dei fossati, piante. */
export function createAmbiente(level: LevelData): Ambiente {
  const perimetro = improntaPalestra(level);
  const group = new THREE.Group();

  // Orizzonte: cilindro senza nebbia, per primo, senza scrittura di profondità. Resta nascosto
  // finché l'immagine non è caricata (e per sempre se non si carica: resta il colore del cielo).
  const cielo = new THREE.Mesh(
    new THREE.CylinderGeometry(RAGGIO, RAGGIO, ALTEZZA, 48, 1, true),
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  cielo.renderOrder = -1000;
  cielo.frustumCulled = false;
  cielo.visible = false;
  // La giuntura a specchio sta ai lati del percorso (±x), il tempio davanti e dietro (±z).
  cielo.rotation.y = Math.PI / 2;
  cielo.position.y = QUOTA_OCCHI + (ORIZZONTE_V - 0.5) * ALTEZZA;
  group.add(cielo);
  void loadEnvTexture('orizzonte', 4).then((texture) => {
    if (!texture) return;
    texture.repeat.set(2, 1);
    texture.needsUpdate = true;
    const m = cielo.material as THREE.MeshBasicMaterial;
    m.map = texture;
    m.needsUpdate = true;
    cielo.visible = true;
  });

  const esterno = level.esterno;
  /** Acqua del grande fiume (solo con `esterno`): piano animato e il suo materiale. */
  let fiume: { onde: THREE.CanvasTexture; materiale: THREE.MeshLambertMaterial } | null = null;
  let confini: ReturnType<typeof creaConfiniMesh> | null = null;
  let luoghi: ReturnType<typeof creaLuoghiMesh> | null = null;
  if (esterno) {
    const prato = suolo(rettangoliSuolo(esterno.limiti, buchiSuolo(esterno)));
    group.add(prato);
    void loadEnvTexture('erba', 4).then((texture) => {
      if (!texture) return;
      const m = prato.material as THREE.MeshLambertMaterial;
      m.map = texture;
      m.color.copy(tinta(COLORE_ERBA));
      m.needsUpdate = true;
    });
    group.add(terrenoEsterno(esterno.limiti, MARGINE_PIANO));
    if (esterno.sentieri.length > 0)
      group.add(
        sentieri(
          esterno.sentieri,
          esterno.acque.flatMap((a) => a.rettangoli),
        ),
      );

    // acque basse: letto a -0,3 m e un piano d'acqua. Il fiume a sud ha un grande piano che continua oltre
    // il limite fino alla riva opposta; laghetto e ruscello hanno piani piccoli con lo stesso materiale.
    const acque = esterno.acque.flatMap((a) => a.rettangoli);
    if (acque.length > 0) {
      group.add(lastreTinta(acque, QUOTA_LETTO, COLORE_LETTO));
      const l = esterno.limiti;
      const fiumeRett = esterno.acque.find((a) => a.nome === 'fiume')?.rettangoli ?? [];
      const nord = Math.min(...fiumeRett.map((r) => r.minZ)) - 1;
      const larga = l.maxX - l.minX + 2 * MARGINE_PIANO;
      const lunga = l.maxZ + LARGHEZZA_FIUME_OLTRE - nord;
      const onde = texturaOnde();
      onde.repeat.set(larga / 5, lunga / 5);
      // Lambert: su un piano così largo il riflesso di un materiale lucido diventa una macchia bianca
      const materiale = new THREE.MeshLambertMaterial({
        color: 0x2a9fa0,
        map: onde,
        transparent: true,
        opacity: 0.82,
      });
      const piano = new THREE.Mesh(new THREE.PlaneGeometry(larga, lunga), materiale);
      piano.rotation.x = -Math.PI / 2;
      piano.position.set((l.minX + l.maxX) / 2, QUOTA_ACQUA_FIUME, nord + lunga / 2);
      piano.frustumCulled = false;
      group.add(piano);
      // laghetto e ruscello: i loro rettangoli, con le coordinate della texture del fiume (le onde si
      // raccordano dove il ruscello arriva al fiume) e un solo disegno
      // senza sovrapposizioni tra loro e senza entrare nel piano del fiume (piani trasparenti alla stessa quota
      // disegnati due volte sfarfallerebbero)
      const piccole = unioneRettangoli(
        esterno.acque
          .filter((a) => a.nome !== 'fiume')
          .flatMap((a) => a.rettangoli)
          .map((r) => ({ ...r, maxZ: Math.min(r.maxZ, nord) }))
          .filter((r) => r.minZ < r.maxZ),
      );
      if (piccole.length > 0) {
        const minX = l.minX - MARGINE_PIANO;
        const pianoPiccolo = new THREE.Mesh(
          pianiAcqua(piccole, minX, nord, larga, lunga),
          materiale,
        );
        pianoPiccolo.position.y = QUOTA_ACQUA_FIUME;
        pianoPiccolo.frustumCulled = false;
        group.add(pianoPiccolo);
      }
      fiume = { onde, materiale };
    }

    // pareti, massi, tronchi caduti e canneti (roccia a facce piatte, senza texture)
    confini = creaConfiniMesh(confiniDelLivello(level)!);
    group.add(confini.group);
    // gradoni, massi e pietre dei luoghi: roccia a facce piatte sulle stesse scatole
    const solidi = toSolids(level);
    luoghi = creaLuoghiMesh(
      level.scatole.flatMap((b, i) => (b.forma ? [{ solid: solidi[i]!, forma: b.forma }] : [])),
      level.scatole.flatMap((b, i) => (!b.forma && b.tipo === 'fisso' ? [solidi[i]!] : [])),
    );
    group.add(luoghi.group);
  } else {
    group.add(terreno(perimetro, 45));
  }

  // Fiume nei fossati: acqua leggermente trasparente su un fondale scuro.
  const w = perimetro.maxX - perimetro.minX;
  const d = perimetro.maxZ - perimetro.minZ;
  const cx = (perimetro.minX + perimetro.maxX) / 2;
  const cz = (perimetro.minZ + perimetro.maxZ) / 2;
  const fondale = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ color: 0x0f4a52 }),
  );
  fondale.rotation.x = -Math.PI / 2;
  fondale.position.set(cx, QUOTA_FONDALE, cz);
  group.add(fondale);
  const onde = texturaOnde();
  onde.repeat.set(w / 5, d / 5);
  const acqua = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({
      color: 0x2a9fa0,
      map: onde,
      transparent: true,
      opacity: 0.82,
      roughness: 0.3,
    }),
  );
  acqua.rotation.x = -Math.PI / 2;
  acqua.position.set(cx, QUOTA_ACQUA, cz);
  group.add(acqua);
  const colA = new THREE.Color(0x2a9fa0);
  const colB = new THREE.Color(0x4fd0c0);
  const acquaMat = acqua.material as THREE.MeshStandardMaterial;

  // Foresta vera (con collisioni), giungla dei confini e piante solo visive oltre i confini; senza
  // `esterno`, solo la fascia attorno alla palestra.
  const piante = esterno
    ? [
        ...pianteDelLivello(level),
        ...confiniDelLivello(level)!.piante,
        ...confiniDelLivello(level)!.visive,
      ]
    : disponiVegetazione(perimetro, ISTANZE);
  const foresta = creaPiante(piante);
  group.add(foresta.group);

  return {
    group,
    update(time, camera) {
      foresta.update(camera);
      confini?.update(camera);
      luoghi?.update(camera);
      cielo.position.x = camera.x;
      cielo.position.z = camera.z;
      onde.offset.set(time * 0.02, time * 0.035);
      acquaMat.color.lerpColors(colA, colB, 0.5 + 0.5 * Math.sin(time * 0.8));
      if (fiume) {
        fiume.onde.offset.set(time * 0.02, time * 0.035);
        fiume.materiale.color.copy(acquaMat.color);
      }
    },
    dispose() {
      disposeObject3D(group);
    },
  };
}
