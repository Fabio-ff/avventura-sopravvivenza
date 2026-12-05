import { describe, expect, it } from 'vitest';
import levelJson from '../src/missions/palestra/level.json';
import { buildLevel, validateLevel } from '../src/world/build-level';
import { solidiSuolo } from '../src/world/esterno';
import { createPlayer, stepPlayer, teleport } from '../src/player/controller';
import { createGriglia, solidiVicini } from '../src/world/griglia';
import { profileFor } from '../src/player/profiles';
import { generaConfini, profiliConfini, profiloFiume, profiloRientro } from '../src/world/confini';
import { solidiForesta } from '../src/world/foresta';
import { celleRaggiungibili, celleSenzaRitorno } from '../src/world/raggiungibile';
import { rettangoliSuolo } from '../src/world/esterno';
import { box, groundBelow, type Solid } from '../src/world/solids';
import type { Rettangolo } from '../src/world/vegetazione';

describe('celleSenzaRitorno su mondi minuscoli', () => {
  const LIMITI: Rettangolo = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
  const PARTENZA = { x: 1, y: 0, z: 1 };
  /** Prato a quota 0 con una buca quadrata di 3 m (il corpo ha raggio 0,35 m), profonda `fondo`. */
  const conBuca = (fondo: number): Solid[] => {
    const buca: Rettangolo = { minX: 4, maxX: 7, minZ: 4, maxZ: 7 };
    const prato = rettangoliSuolo(LIMITI, [buca]).map((r, i) =>
      box(i, 'fisso', { x: r.minX, y: -1, z: r.minZ }, { x: r.maxX, y: 0, z: r.maxZ }),
    );
    const letto = box(
      99,
      'fisso',
      { x: buca.minX, y: -fondo - 1, z: buca.minZ },
      { x: buca.maxX, y: -fondo, z: buca.maxZ },
    );
    return [...prato, letto];
  };

  it('una buca profonda 1,5 m è una sacca: le celle in cui il corpo ci sta, 4 × 4', () => {
    const celle = celleSenzaRitorno(conBuca(1.5), LIMITI, PARTENZA, 1.0);
    expect(celle).toHaveLength(16);
    for (const c of celle) {
      expect(c.x).toBeGreaterThan(4.35);
      expect(c.x).toBeLessThan(6.65);
      expect(c.z).toBeGreaterThan(4.35);
      expect(c.z).toBeLessThan(6.65);
    }
  });

  it('una buca da 0,8 m non lo è', () => {
    expect(celleSenzaRitorno(conBuca(0.8), LIMITI, PARTENZA, 1.0)).toEqual([]);
  });

  it('una piattaforma alta 3 m non si raggiunge, quindi nessuna cella', () => {
    const prato = box(0, 'fisso', { x: 0, y: -1, z: 0 }, { x: 10, y: 0, z: 10 });
    const piattaforma = box(1, 'fisso', { x: 4, y: 0, z: 4 }, { x: 6, y: 3, z: 6 });
    expect(celleSenzaRitorno([prato, piattaforma], LIMITI, PARTENZA, 1.0)).toEqual([]);
  });

  /** Due blocchi alti 3 m con un varco largo `varco` in mezzo a un muro che divide il prato. */
  const conVarco = (varco: number): Solid[] => {
    const x0 = 5 - varco / 2;
    const x1 = 5 + varco / 2;
    return [
      box(0, 'fisso', { x: 0, y: -1, z: 0 }, { x: 10, y: 0, z: 10 }),
      box(1, 'fisso', { x: 0, y: 0, z: 4.5 }, { x: x0, y: 3, z: 5.5 }),
      box(2, 'fisso', { x: x1, y: 0, z: 4.5 }, { x: 10, y: 3, z: 5.5 }),
    ];
  };

  it('un varco più stretto di 0,7 m è chiuso (il corpo non passa); uno largo 1,4 m è aperto', () => {
    const dietro = (v: number) =>
      celleRaggiungibili(conVarco(v), LIMITI, PARTENZA, 1.0).filter((c) => c.z > 5.5);
    expect(dietro(0.6)).toEqual([]);
    expect(dietro(0.7).length).toBe(0);
    expect(dietro(1.4).length).toBeGreaterThan(0);
  });
});

const esterno = validateLevel(levelJson).esterno!;
const L = esterno.limiti;
const confini = generaConfini(esterno);
const profili = profiliConfini(esterno);

/** Quota della scatola più alta dei confini sopra (x, z). */
function quotaIn(solidi: readonly Solid[], x: number, z: number): number {
  let q = -Infinity;
  for (const s of solidi)
    if (x >= s.min.x && x <= s.max.x && z >= s.min.z && z <= s.max.z) q = Math.max(q, s.max.y);
  return q;
}

describe('profiloRientro', () => {
  it('è deterministica', () => {
    expect(profiloRientro(7, 400)).toEqual(profiloRientro(7, 400));
    expect(profiloRientro(7, 400)).not.toEqual(profiloRientro(8, 400));
  });

  it('ha rientri tra 10 e 25 m e nessun tratto più lungo di 30 m', () => {
    for (const seme of [1, 2, 3, 20261205, 99]) {
      for (const lunghezza of [400, 440]) {
        for (const t of profiloRientro(seme, lunghezza)) {
          expect(t.rientro).toBeGreaterThanOrEqual(10);
          expect(t.rientro).toBeLessThanOrEqual(25);
          expect(t.a - t.da).toBeLessThanOrEqual(30);
          expect(t.a - t.da).toBeGreaterThanOrEqual(8);
        }
      }
    }
  });

  it('copre tutta la lunghezza senza buchi e due tratti vicini differiscono di almeno 3 m', () => {
    for (const lunghezza of [400, 440, 50]) {
      const p = profiloRientro(5, lunghezza);
      expect(p[0]!.da).toBe(0);
      expect(p[p.length - 1]!.a).toBe(lunghezza);
      for (let i = 1; i < p.length; i++) {
        expect(p[i]!.da).toBe(p[i - 1]!.a);
        expect(Math.abs(p[i]!.rientro - p[i - 1]!.rientro)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('parete di roccia (nord ed est)', () => {
  it('ha id da 20000 e non ha varchi: ogni 0,5 m una scatola alta almeno 10 m fino al limite', () => {
    for (const s of confini.solidi) expect(s.id).toBeGreaterThanOrEqual(20000);
    const alte = confini.solidi.filter((s) => s.max.y >= 10);
    for (let x = L.minX + 0.25; x < L.maxX; x += 0.5)
      expect(
        alte.some((s) => x >= s.min.x && x <= s.max.x && s.min.z <= L.minZ + 0.01),
        `nord x=${x}`,
      ).toBe(true);
    for (let z = L.minZ + 0.25; z < L.maxZ; z += 0.5)
      expect(
        alte.some((s) => z >= s.min.z && z <= s.max.z && s.max.x >= L.maxX - 0.01),
        `est z=${z}`,
      ).toBe(true);
  });

  /** Quote lungo una retta dal bordo dei gradoni verso il limite, una per scalino distinto. */
  function scalini(lato: 'nord' | 'est', centro: number, rientro: number): number[] {
    const out: number[] = [];
    for (let d = rientro - 0.1; d > 0.05; d -= 0.1) {
      const q =
        lato === 'nord'
          ? quotaIn(confini.solidi, L.minX + centro, L.minZ + d)
          : quotaIn(confini.solidi, L.maxX - d, L.minZ + centro);
      if (out.length === 0 || q > out[out.length - 1]! + 1e-6) out.push(q);
    }
    return out;
  }

  it('i gradoni bassi hanno alzate di 0,8 m e oltre le alzate superano i 3 m', () => {
    for (const lato of ['nord', 'est'] as const) {
      for (const t of profili[lato]) {
        // negli angoli la parete si sovrappone all'altra o alla giungla (fino a 25 m dal limite)
        if (lato === 'nord' ? t.a > 400 - 26 || t.da < 26 : t.da < 26 || t.a > 440 - 26) continue;
        const q = scalini(lato, (t.da + t.a) / 2, t.rientro);
        // 0,8 e 1,6 sempre; 2,4 in un tratto su tre; poi la parete
        expect(q.length, `${lato} ${t.da}`).toBeGreaterThanOrEqual(3);
        expect(q.length).toBeLessThanOrEqual(4);
        const salite = [0, ...q].map((v, i, a) => (i === 0 ? 0 : v - a[i - 1]!));
        const bassi = salite.slice(1, -1);
        expect(salite[1]).toBeCloseTo(0.8, 6);
        for (const a of bassi) expect(a).toBeCloseTo(0.8, 6);
        expect(salite[salite.length - 1]!).toBeGreaterThan(3);
        expect(q[q.length - 1]!).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

/** Distanza (x, z) dal rettangolo in pianta di una scatola. */
function distanzaScatola(s: Solid, x: number, z: number): number {
  return Math.hypot(Math.max(s.min.x - x, 0, x - s.max.x), Math.max(s.min.z - z, 0, z - s.max.z));
}

/** Rientro del lato nord in x. */
function frontNord(x: number): number {
  const u = x - L.minX;
  return L.minZ + profili.nord.find((t) => u >= t.da && u <= t.a)!.rientro;
}

describe('giungla impenetrabile (ovest)', () => {
  const tronchi = solidiForesta(confini.piante, 120000).filter((s) => s.max.y - s.min.y >= 3);
  const vicino = (x: number, z: number): number =>
    Math.min(...tronchi.map((s) => distanzaScatola(s, x, z)));

  it('non ha varchi più larghi di 0,5 m lungo il profilo', () => {
    const fiume = profiloFiume(esterno);
    const fila = (x: number): number => {
      const t = fiume.find((f) => x - L.minX >= f.da && x - L.minX <= f.a)!;
      return L.maxZ - t.rientro + t.acqua;
    };
    const ovest = profili.ovest;
    let controllati = 0;
    ovest.forEach((t, i) => {
      const x = L.minX + t.rientro;
      const z0 = Math.max(L.minZ + t.da, frontNord(x));
      const z1 = Math.min(L.minZ + t.a, fila(x) - 0.5);
      for (let z = z0; z <= z1; z += 0.1) {
        expect(vicino(x, z), `tratto ${i} z=${z.toFixed(1)}`).toBeLessThanOrEqual(0.25 + 1e-6);
        controllati++;
      }
      // il raccordo con il tratto vicino
      const succ = ovest[i + 1];
      if (succ) {
        const x2 = L.minX + succ.rientro;
        const z = L.minZ + t.a;
        for (let xx = Math.min(x, x2); xx <= Math.max(x, x2); xx += 0.1) {
          if (z < frontNord(xx)) continue;
          expect(vicino(xx, z), `raccordo ${i} x=${xx.toFixed(1)}`).toBeLessThanOrEqual(
            0.25 + 1e-6,
          );
        }
      }
    });
    expect(controllati).toBeGreaterThan(3000);
  });

  it('si infittisce nei 20 m prima del confine', () => {
    let area = 0;
    let dentro = 0;
    for (const t of profili.ovest) area += (t.a - t.da) * 20;
    for (const p of confini.piante) {
      const z = p.z - L.minZ;
      const t = profili.ovest.find((q) => z >= q.da && z <= q.a);
      if (t && p.x >= L.minX + t.rientro && p.x <= L.minX + t.rientro + 20) dentro++;
    }
    const densitaForesta =
      (esterno.alberi + esterno.rocce) / ((L.maxX - L.minX) * (L.maxZ - L.minZ));
    expect(dentro / area).toBeGreaterThan(2 * densitaForesta);
  });

  it('tutte le scatole e le piante stanno dentro i limiti e gli id non si ripetono', () => {
    const tutte = [...confini.solidi, ...solidiForesta(confini.piante, 120000)];
    for (const s of tutte) {
      expect(s.min.x).toBeGreaterThanOrEqual(L.minX - 1e-6);
      expect(s.max.x).toBeLessThanOrEqual(L.maxX + 1e-6);
      expect(s.min.z).toBeGreaterThanOrEqual(L.minZ - 1e-6);
      expect(s.max.z).toBeLessThanOrEqual(L.maxZ + 1e-6);
    }
    expect(new Set(tutte.map((s) => s.id)).size).toBe(tutte.length);
  });
});

describe('grande fiume (sud)', () => {
  const fiume = profiloFiume(esterno);
  const bed = -0.3;

  it('la riva sta sul profilo e l’acqua bassa è larga 4–6 m, nel buco del suolo', () => {
    const acque = esterno.acque.find((a) => a.nome === 'fiume')!;
    expect(acque.rettangoli).toHaveLength(fiume.length);
    fiume.forEach((t, i) => {
      const r = acque.rettangoli[i]!;
      expect(r.minX).toBeCloseTo(L.minX + t.da, 6);
      expect(r.maxX).toBeCloseTo(L.minX + t.a, 6);
      expect(r.minZ).toBeCloseTo(L.maxZ - t.rientro, 6);
      expect(r.maxZ).toBe(L.maxZ);
      expect(t.acqua).toBeGreaterThanOrEqual(4);
      expect(t.acqua).toBeLessThanOrEqual(6);
    });
  });

  it('il sentiero che arriva a (0, 135) finisce sulla riva', () => {
    const t = fiume.find((f) => 0 - L.minX >= f.da && 0 - L.minX <= f.a)!;
    expect(L.maxZ - t.rientro).toBeCloseTo(135, 6);
  });

  it('il suolo ha il buco e il letto a −0,3 m, e tutto il resto a quota 0', () => {
    const suolo = solidiSuolo(esterno);
    expect(groundBelow(suolo, 0, 120, 0.5)).toBe(0);
    expect(groundBelow(suolo, 0, 135.5, 0.5)).toBe(bed);
    expect(groundBelow(suolo, 0, 159.5, 0.5)).toBe(bed);
    expect(new Set(suolo.map((s) => s.id)).size).toBe(suolo.length);
    for (const s of suolo) expect(s.id).toBeLessThan(20000);
  });

  it('i massi del fiume non hanno varchi e superano di 3,5 m il letto', () => {
    // (la parete a est arriva fino al fiume: qui contano solo i massi, più bassi di 8 m)
    const alti = confini.solidi.filter(
      (s) => s.max.y >= bed + 3.5 && s.max.y < 8 && s.min.z >= L.maxZ - 30,
    );
    for (let x = L.minX + 0.25; x < L.maxX; x += 0.5) {
      const t = fiume.find((f) => x - L.minX >= f.da && x - L.minX <= f.a)!;
      const fila = L.maxZ - t.rientro + t.acqua;
      // l'unione degli intervalli in z deve coprire da 2 m dopo l'inizio della fila fino al limite
      const intervalli = alti
        .filter((s) => x >= s.min.x && x <= s.max.x)
        .map((s) => [s.min.z, s.max.z] as const)
        .sort((a, b) => a[0] - b[0]);
      let coperto = fila + 2;
      for (const [a, b] of intervalli) if (a <= coperto + 1e-6) coperto = Math.max(coperto, b);
      expect(coperto, `x=${x}`).toBeGreaterThanOrEqual(L.maxZ - 1e-6);
      // e la fila comincia dove dice il profilo: davanti c'è solo acqua bassa
      // (a meno di 0,7 m dal bordo del tratto la massa del vicino sporge di 0,6 m)
      if (x - L.minX > t.da + 0.7 && x - L.minX < t.a - 0.7)
        expect(
          intervalli.filter(([a]) => a < fila - 1e-6),
          `x=${x}`,
        ).toEqual([]);
    }
  });

  it('il golem entra ed esce dall’acqua bassa camminando', () => {
    const solids = buildLevel(validateLevel(levelJson)).solids;
    const profile = profileFor('golem');
    const t = fiume.find((f) => 0 - L.minX >= f.da && 0 - L.minX <= f.a)!;
    const banca = L.maxZ - t.rientro;
    const state = createPlayer({ x: 0, y: 0, z: banca - 8 });
    const verso = (z: number): void => {
      for (let n = 0; n < 60 * 20 && Math.abs(state.position.z - z) > 0.3; n++) {
        const dz = z - state.position.z;
        stepPlayer(
          state,
          { moveX: 0, moveY: -Math.sign(dz), walk: false, jump: false, crouch: false },
          0,
          profile,
          solids,
          1 / 60,
        );
      }
    };
    verso(banca + t.acqua - 1);
    expect(state.position.y).toBeCloseTo(bed, 3);
    expect(state.grounded).toBe(true);
    verso(banca - 8);
    expect(state.position.y).toBeCloseTo(0, 3);
    expect(state.position.z).toBeLessThan(banca - 7);
  });
});

describe('i confini tengono tutti', () => {
  const livello = validateLevel(levelJson);
  const costruito = buildLevel(livello);

  it('nessuno arriva ai muri di sicurezza: il Ninja corre e salta per 15 s verso l’esterno', () => {
    const profile = profileFor('ninja');
    const griglia = createGriglia(costruito.fissi);
    const vicine: Solid[] = [];
    // punti ogni 20 m lungo i quattro lati, 30 m dentro: [x, z, direzione x, direzione z]
    const partenze: [number, number, number, number][] = [];
    for (let u = 10; u < L.maxX - L.minX; u += 20) {
      partenze.push([L.minX + u, L.minZ + 30, 0, -1], [L.minX + u, L.maxZ - 30, 0, 1]);
    }
    for (let u = 10; u < L.maxZ - L.minZ; u += 20) {
      partenze.push([L.maxX - 30, L.minZ + u, 1, 0], [L.minX + 30, L.minZ + u, -1, 0]);
    }
    expect(partenze.length).toBe(84);
    let piuVicino = Infinity;
    for (const [x, z, dx, dz] of partenze) {
      const state = createPlayer({ x, y: 0, z });
      teleport(state, { x, y: 0, z }, costruito.solids);
      for (let n = 0; n < 60 * 15; n++) {
        solidiVicini(griglia, costruito.mobili, state.position, vicine);
        stepPlayer(
          state,
          { moveX: dx, moveY: -dz, walk: false, jump: Math.floor(n / 12) % 2 === 0, crouch: false },
          0,
          profile,
          vicine,
          1 / 60,
        );
        const p = state.position;
        piuVicino = Math.min(piuVicino, p.x - L.minX, L.maxX - p.x, p.z - L.minZ, L.maxZ - p.z);
        if (n % 60 === 0 || n === 60 * 15 - 1) {
          expect(p.x, `da (${x}, ${z})`).toBeGreaterThan(L.minX + 2);
          expect(p.x, `da (${x}, ${z})`).toBeLessThan(L.maxX - 2);
          expect(p.z, `da (${x}, ${z})`).toBeGreaterThan(L.minZ + 2);
          expect(p.z, `da (${x}, ${z})`).toBeLessThan(L.maxZ - 2);
        }
      }
    }
    expect(piuVicino).toBeGreaterThanOrEqual(2);
  });

  it('nessuna sacca senza uscita lungo i confini (salto 1,0 m, fascia di 40 m)', () => {
    const celle = celleSenzaRitorno(costruito.solids, L, livello.partenza, 1.0);
    const fascia = celle.filter(
      (c) => c.x < L.minX + 40 || c.x > L.maxX - 40 || c.z < L.minZ + 40 || c.z > L.maxZ - 40,
    );
    expect(fascia.slice(0, 10)).toEqual([]);
  });
});

describe('angoli', () => {
  const ultimoEst = profili.est[profili.est.length - 1]!;

  it('la parete scende verso il fiume ma resta alta almeno 10 m', () => {
    const muro = confini.solidi.filter(
      (s) => s.max.y >= 10 && s.min.z >= L.minZ + ultimoEst.da - 0.01 && s.max.x >= L.maxX - 0.01,
    );
    expect(muro.length).toBeGreaterThan(0);
    for (const s of muro) {
      expect(s.max.y).toBeGreaterThanOrEqual(10);
      expect(s.max.y).toBeLessThanOrEqual(12.5);
    }
  });

  it('a nord-ovest la giungla sale sul primo gradone', () => {
    const suiGradoni = confini.piante.filter((p) => p.quota === 0.8);
    expect(suiGradoni.length).toBeGreaterThan(3);
    // subito a est della linea della giungla (che sta entro 25 m dal limite), mai dietro di essa
    for (const p of suiGradoni) {
      expect(p.x).toBeGreaterThan(L.minX + 26);
      expect(p.x).toBeLessThan(L.minX + 60);
    }
    const solidi = solidiForesta(suiGradoni, 130000);
    for (const s of solidi) expect(s.min.y).toBeCloseTo(0.8, 6);
  });

  it('negli angoli con l’altra parete e con il fiume non ci sono gradoni', () => {
    const gradino = (s: Solid): boolean =>
      [0.8, 1.6, 2.4].some((q) => Math.abs(s.max.y - q) < 1e-9);
    const nordEst = confini.solidi.filter(
      (s) => gradino(s) && s.max.x > L.maxX - 26 && s.min.z < L.minZ + 26,
    );
    const sudEst = confini.solidi.filter(
      (s) => gradino(s) && s.max.x > L.maxX - 26 && s.max.z > L.maxZ - 26,
    );
    expect(nordEst).toEqual([]);
    expect(sudEst).toEqual([]);
  });

  it("nessuna sacca senza uscita nemmeno con altri semi (prima negli angoli ce n'erano)", () => {
    for (const seme of [2, 6, 27, 28]) {
      const l = validateLevel({ ...levelJson, esterno: { ...levelJson.esterno, seme } });
      const c = buildLevel(l);
      const celle = celleSenzaRitorno(c.solids, l.esterno!.limiti, l.partenza, 1.0);
      const lim = l.esterno!.limiti;
      const fascia = celle.filter(
        (p) =>
          p.x < lim.minX + 40 || p.x > lim.maxX - 40 || p.z < lim.minZ + 40 || p.z > lim.maxZ - 40,
      );
      expect(fascia.slice(0, 5), `seme ${seme}`).toEqual([]);
    }
  });
});

describe('nessuna via porta ai limiti', () => {
  it('una visita in avanti da partenza non arriva a 2 m dai limiti (salto 1,0 m e 2,0 m, più semi)', () => {
    const semi = [undefined, 1, 2, 3, 6, 28];
    for (const seme of semi) {
      const livello = validateLevel(
        seme === undefined ? levelJson : { ...levelJson, esterno: { ...levelJson.esterno, seme } },
      );
      const lim = livello.esterno!.limiti;
      const c = buildLevel(livello);
      for (const salto of [1.0, 2.0]) {
        const celle = celleRaggiungibili(c.solids, lim, livello.partenza, salto);
        expect(celle.length).toBeGreaterThan(100000);
        let piuVicina = Infinity;
        let dove = { x: 0, z: 0 };
        for (const p of celle) {
          const d = Math.min(p.x - lim.minX, lim.maxX - p.x, p.z - lim.minZ, lim.maxZ - p.z);
          if (d < piuVicina) {
            piuVicina = d;
            dove = p;
          }
        }
        expect(
          piuVicina,
          `seme ${seme ?? 'del livello'}, salto ${salto}: arriva a ${JSON.stringify(dove)}`,
        ).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
