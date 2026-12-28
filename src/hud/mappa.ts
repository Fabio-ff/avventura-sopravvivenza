// Mappa in DOM: un canvas fuori schermo con tutto il mondo, disegnato una volta, e un riquadro che a ogni
// fotogramma ne copia la parte attorno al giocatore con i puntini dei bonus e la freccia. Niente seconda
// telecamera. Fa lavoro solo quando è visibile e non alloca per fotogramma.
import type { Sfera } from '../bonus/sfere';
import { COLORI } from '../bonus/tipi';
import type { LevelBox } from '../world/build-level';
import type { TipoScatola } from '../world/confini';
import type { Esterno } from '../world/esterno';
import type { Solid } from '../world/solids';
import type { Piantina, Rettangolo } from '../world/vegetazione';
import { finestra, PX_PER_METRO } from './mappa-logic';
import './mappa.css';

/** Lato del riquadro in pixel veri al massimo (220 px CSS con `devicePixelRatio` 2). */
const LATO_MAX = 440;
const LARGHEZZA_SENTIERO = 5;

const COL_PRATO = '#86c566';
const COL_RADURA = '#a6da86';
const COL_SENTIERO = '#dcc58e';
const COL_ACQUA = '#4aa9e3';
const COL_ALBERO = '#2e6e34';
const COL_PALMA = '#3f8f3a';
const COL_ROCCIA = '#8b8b88';
const COL_PARETE = '#5d5a55';
const COL_LEGNO = '#7a5230';
const COL_BORDO = '#2a1d10';

/** Tutto ciò che serve a disegnare il mondo: i dati del livello, già calcolati altrove. */
export interface DatiMappa {
  limiti: Rettangolo;
  esterno?: Esterno;
  scatole: readonly LevelBox[];
  /** Alberi e rocce della foresta e dei confini (le stesse liste usate per scatole e disegno). */
  piante: readonly Piantina[];
  /** Parete, massi e tronchi dei confini. */
  confini: readonly Solid[];
  tipiConfini: ReadonlyMap<number, TipoScatola>;
}

function css(colore: number): string {
  return `#${colore.toString(16).padStart(6, '0')}`;
}

function disegnaMondo(d: DatiMappa): HTMLCanvasElement {
  const { limiti } = d;
  const mondo = document.createElement('canvas');
  mondo.width = Math.ceil((limiti.maxX - limiti.minX) * PX_PER_METRO);
  mondo.height = Math.ceil((limiti.maxZ - limiti.minZ) * PX_PER_METRO);
  const g = mondo.getContext('2d');
  if (!g) return mondo;
  const px = (x: number): number => (x - limiti.minX) * PX_PER_METRO;
  const pz = (z: number): number => (z - limiti.minZ) * PX_PER_METRO;
  const rett = (r: Rettangolo): void =>
    g.fillRect(
      px(r.minX),
      pz(r.minZ),
      (r.maxX - r.minX) * PX_PER_METRO,
      (r.maxZ - r.minZ) * PX_PER_METRO,
    );

  g.fillStyle = COL_PRATO;
  g.fillRect(0, 0, mondo.width, mondo.height);

  const e = d.esterno;
  if (e) {
    g.fillStyle = COL_RADURA;
    for (const r of e.radure) {
      g.beginPath();
      g.arc(px(r.x), pz(r.z), r.raggio * PX_PER_METRO, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = COL_SENTIERO;
    g.lineWidth = LARGHEZZA_SENTIERO * PX_PER_METRO;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const s of e.sentieri) {
      g.beginPath();
      s.forEach((p, i) => (i === 0 ? g.moveTo(px(p.x), pz(p.z)) : g.lineTo(px(p.x), pz(p.z))));
      g.stroke();
    }
    g.fillStyle = COL_ACQUA;
    for (const a of e.acque) for (const r of a.rettangoli) rett(r);
  }

  // parete di roccia, massi e tronchi dei confini
  for (const s of d.confini) {
    const tipo = d.tipiConfini.get(s.id);
    g.fillStyle =
      tipo === 'legno'
        ? COL_LEGNO
        : tipo === 'parete' || tipo === 'massa'
          ? COL_PARETE
          : COL_ROCCIA;
    g.fillRect(
      px(s.min.x),
      pz(s.min.z),
      (s.max.x - s.min.x) * PX_PER_METRO,
      (s.max.z - s.min.z) * PX_PER_METRO,
    );
  }

  // piante come puntini: rocce grigie, palme e alberi verdi
  for (const p of d.piante) {
    const raggio =
      p.tipo === 'roccia'
        ? Math.max(1.2, p.altezza * 0.5 * PX_PER_METRO * 0.7)
        : Math.max(1.6, p.altezza * 0.14 * PX_PER_METRO);
    g.fillStyle = p.tipo === 'roccia' ? COL_ROCCIA : p.tipo === 'palma' ? COL_PALMA : COL_ALBERO;
    g.beginPath();
    g.arc(px(p.x), pz(p.z), raggio, 0, Math.PI * 2);
    g.fill();
  }

  // scatole del livello (palestra e luoghi): colore proprio, bordo scuro
  g.lineWidth = 1;
  g.strokeStyle = COL_BORDO;
  for (const b of d.scatole) {
    const x = px(b.posizione.x - b.dimensioni.x / 2);
    const z = pz(b.posizione.z - b.dimensioni.z / 2);
    const w = b.dimensioni.x * PX_PER_METRO;
    const h = b.dimensioni.z * PX_PER_METRO;
    g.fillStyle = b.forma === 'collina' ? '#6fae4c' : b.forma === 'roccia' ? COL_ROCCIA : b.colore;
    g.fillRect(x, z, w, h);
    g.strokeRect(x + 0.5, z + 0.5, w - 1, h - 1);
  }

  // confini del mondo
  g.lineWidth = 4;
  g.strokeStyle = COL_BORDO;
  g.strokeRect(2, 2, mondo.width - 4, mondo.height - 4);
  return mondo;
}

export class Mappa {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly mondo: HTMLCanvasElement;
  private readonly limiti: Rettangolo;
  private visibile = false;

  constructor(parent: HTMLElement, dati: DatiMappa) {
    this.limiti = dati.limiti;
    this.mondo = disegnaMondo(dati);
    const lato = Math.round(Math.min(LATO_MAX, 220 * Math.min(window.devicePixelRatio || 1, 2)));
    this.canvas.width = this.canvas.height = lato;
    this.canvas.className = 'mappa';
    this.canvas.hidden = true;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    parent.append(this.canvas);
  }

  mostra(on: boolean): void {
    if (on === this.visibile) return;
    this.visibile = on;
    this.canvas.hidden = !on;
  }

  /** Copia la finestra attorno al giocatore, poi i puntini delle sfere presenti e la freccia. */
  aggiorna(x: number, z: number, facing: number, sfere: readonly Sfera[]): void {
    const g = this.ctx;
    if (!this.visibile || !g) return;
    const l = this.limiti;
    const w = finestra(x, z, l);
    const lato = this.canvas.width;
    const k = lato / w.lato;
    g.drawImage(this.mondo, w.u0, w.v0, w.lato, w.lato, 0, 0, lato, lato);

    const raggio = Math.max(3, lato * 0.022);
    for (const s of sfere) {
      if (s.attesa > 0) continue;
      const cx = ((s.x - l.minX) * PX_PER_METRO - w.u0) * k;
      const cy = ((s.z - l.minZ) * PX_PER_METRO - w.v0) * k;
      if (cx < 0 || cy < 0 || cx > lato || cy > lato) continue;
      g.fillStyle = css(COLORI[s.tipo]);
      g.beginPath();
      g.arc(cx, cy, raggio, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = '#fff';
      g.stroke();
    }

    // freccia del personaggio: punta dove guarda (facing 0 = nord, in alto)
    const fx = ((x - l.minX) * PX_PER_METRO - w.u0) * k;
    const fy = ((z - l.minZ) * PX_PER_METRO - w.v0) * k;
    const a = raggio * 2.2;
    g.save();
    g.translate(fx, fy);
    g.rotate(-facing);
    g.beginPath();
    g.moveTo(0, -a);
    g.lineTo(a * 0.7, a * 0.8);
    g.lineTo(0, a * 0.4);
    g.lineTo(-a * 0.7, a * 0.8);
    g.closePath();
    g.fillStyle = '#fff';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#222';
    g.stroke();
    g.restore();
  }

  dispose(): void {
    this.canvas.remove();
  }
}
