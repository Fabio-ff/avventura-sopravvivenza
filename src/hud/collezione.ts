// Collezione dei bonus in DOM: sei caselle colorate, barra del potere attivo e avviso breve.
// Il DOM si tocca solo quando qualcosa cambia.
import type { Collezione } from '../bonus/collezione';
import { COLORI, NOMI, ORDINE_TIPI, type TipoBonus } from '../bonus/tipi';
import './collezione.css';

/** Quanto resta visibile un avviso, in secondi. */
export const DURATA_AVVISO = 1.5;
/** Negli ultimi secondi la barra lampeggia. */
const SECONDI_LAMPEGGIO = 5;

function el<T extends keyof HTMLElementTagNameMap>(
  tag: T,
  className: string,
  text?: string,
): HTMLElementTagNameMap[T] {
  const e = document.createElement(tag);
  e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function css(colore: number): string {
  return `#${colore.toString(16).padStart(6, '0')}`;
}

interface Casella {
  tipo: TipoBonus;
  root: HTMLButtonElement;
  conta: HTMLSpanElement;
  contaVista: number;
  scelta: boolean;
}

export class HudCollezione {
  /** La colonna in alto a destra: ci sta anche la mappa, sotto la barra del potere. */
  readonly root = el('div', 'coll');
  private readonly caselle: Casella[] = [];
  private readonly barra = el('div', 'coll-barra');
  private readonly barraNome = el('span', 'coll-barra-nome');
  private readonly barraTempo = el('span', 'coll-barra-tempo');
  private readonly barraRiempi = el('div', 'coll-barra-riempi');
  private readonly avvisoEl = el('div', 'coll-avviso');
  private avvisoResta = 0;
  private barraSigla = '';
  private lampeggia = false;

  constructor(
    parent: HTMLElement,
    private readonly onScegli: (tipo: TipoBonus) => void,
  ) {
    const fila = el('div', 'coll-fila');
    ORDINE_TIPI.forEach((tipo, i) => {
      const root = el('button', 'coll-casella');
      root.type = 'button';
      root.dataset.tipo = tipo;
      root.dataset.conta = '0';
      root.style.setProperty('--colore', css(COLORI[tipo]));
      root.setAttribute('aria-label', NOMI[tipo]);
      const tasto = el('span', 'coll-tasto', String(i + 1));
      const simbolo = el('span', 'coll-simbolo', tipo === 'sorpresa' ? '?' : '');
      const conta = el('span', 'coll-conta', '0');
      root.append(tasto, simbolo, conta);
      root.addEventListener('click', () => this.onScegli(tipo));
      fila.append(root);
      this.caselle.push({ tipo, root, conta, contaVista: -1, scelta: false });
    });

    const testa = el('div', 'coll-barra-testa');
    testa.append(this.barraNome, this.barraTempo);
    const pista = el('div', 'coll-barra-pista');
    pista.append(this.barraRiempi);
    this.barra.append(testa, pista);
    this.barra.hidden = true;

    this.avvisoEl.setAttribute('aria-live', 'polite');
    this.root.append(fila, this.barra);
    parent.append(this.root, this.avvisoEl);
  }

  /** Allinea il DOM alla collezione e fa scorrere l'avviso. `dt` in secondi. */
  aggiorna(c: Collezione, dt: number): void {
    for (const k of this.caselle) {
      const n = c.conta[k.tipo];
      if (n !== k.contaVista) {
        k.contaVista = n;
        k.conta.textContent = String(n);
        k.root.dataset.conta = String(n);
        k.root.classList.toggle('vuota', n === 0);
      }
      const scelta = c.scelto === k.tipo;
      if (scelta !== k.scelta) {
        k.scelta = scelta;
        k.root.classList.toggle('scelta', scelta);
        k.root.setAttribute('aria-pressed', String(scelta));
      }
    }

    const a = c.attivo;
    if (!a) {
      if (!this.barra.hidden) {
        this.barra.hidden = true;
        this.barraSigla = '';
        document.body.dataset.potere = '';
      }
    } else {
      const secondi = Math.ceil(a.resta);
      const perc = Math.round((Math.max(0, a.resta) / a.durata) * 100);
      const sigla = `${a.tipo}|${secondi}|${perc}`;
      if (sigla !== this.barraSigla) {
        this.barraSigla = sigla;
        this.barra.hidden = false;
        this.barra.style.setProperty('--colore', css(COLORI[a.tipo]));
        document.body.dataset.potere = a.tipo;
        this.barraNome.textContent = NOMI[a.tipo];
        this.barraTempo.textContent = `${secondi} s`;
        this.barraRiempi.style.width = `${perc}%`;
      }
      const lampeggia = a.resta <= SECONDI_LAMPEGGIO;
      if (lampeggia !== this.lampeggia) {
        this.lampeggia = lampeggia;
        this.barra.classList.toggle('lampeggia', lampeggia);
      }
    }

    if (this.avvisoResta > 0) {
      this.avvisoResta -= dt;
      if (this.avvisoResta <= 0) this.avvisoEl.classList.remove('on');
    }
  }

  /** Scritta breve al centro in alto ("Turbo!", "Aspetta che finisca!"). */
  avviso(testo: string): void {
    this.avvisoEl.textContent = testo;
    this.avvisoEl.classList.add('on');
    this.avvisoResta = DURATA_AVVISO;
  }

  dispose(): void {
    this.root.remove();
    this.avvisoEl.remove();
  }
}
