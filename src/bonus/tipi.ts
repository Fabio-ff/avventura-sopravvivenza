// Tipi di bonus: nomi, colori, durate e frequenze. Logica pura, senza three e senza DOM.

export type TipoBonus = 'turbo' | 'salto' | 'sorpresa' | 'mappa' | 'immunita' | 'volo';
/** I poteri che si possono attivare davvero (la sorpresa diventa uno di questi). */
export type TipoAttivo = Exclude<TipoBonus, 'sorpresa'>;

/** Blu, viola, verde, giallo, arancione, rosso: anche l'ordine dei tasti 1-6. */
export const ORDINE_TIPI: readonly TipoBonus[] = [
  'turbo',
  'salto',
  'sorpresa',
  'mappa',
  'immunita',
  'volo',
];

export const NOMI: Readonly<Record<TipoBonus, string>> = {
  turbo: 'Turbo',
  salto: 'Super salto',
  sorpresa: 'Sorpresa',
  mappa: 'Mappa',
  immunita: 'Immunità',
  volo: 'Volo',
};

/** Colori esadecimali: blu acceso, viola, verde, giallo, arancione, rosso. */
export const COLORI: Readonly<Record<TipoBonus, number>> = {
  turbo: 0x1e6bff,
  salto: 0x9b3dff,
  sorpresa: 0x2ecc40,
  mappa: 0xffd400,
  immunita: 0xff8c00,
  volo: 0xe62020,
};

/** Durata del potere, in secondi. */
export const DURATE: Readonly<Record<TipoAttivo, number>> = {
  turbo: 60,
  salto: 60,
  mappa: 30,
  immunita: 60,
  volo: 60,
};

/** Pesi con cui si generano le sfere (somma 100). */
export const FREQUENZE: Readonly<Record<TipoBonus, number>> = {
  turbo: 25,
  salto: 25,
  sorpresa: 15,
  mappa: 15,
  immunita: 10,
  volo: 10,
};

/** Secondi prima che una sfera presa ricompaia. */
export const RICOMPARSA = 90;
