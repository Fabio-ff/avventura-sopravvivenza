// Percorsi scriptati sul vero level.json, con stepPlayer a 1/60 s.
import { describe, expect, it } from 'vitest';
import levelJson from '../src/missions/palestra/level.json';
import { buildLevel, toSolids, validateLevel } from '../src/world/build-level';
import { muriDiSicurezza, solidiSuolo } from '../src/world/esterno';
import { createPlayer, stepPlayer } from '../src/player/controller';
import { profileFor } from '../src/player/profiles';
import { DT, run, type Waypoint } from './aiuti-percorsi';
import { groundBelow, type Solid, type Vec3 } from '../src/world/solids';

const level = validateLevel(levelJson);

const jumpAt = (z: number) => (p: Vec3) => p.z < z;

describe('percorsi sulla palestra vera', () => {
  it('golden arriva in fondo: salta il fossato stretto, passerella, strada lunga attorno al masso', () => {
    const r = run('golden', level.partenza, [
      { x: 0, z: -7.6, reach: 0.2 },
      { x: 0, z: -12, jumpWhen: (p) => p.z < -7.2 && p.z > -9 },
      { x: 8.75, z: -16 },
      { x: 8.75, z: -27 },
      { x: 5, z: -30.5 },
      { x: 5, z: -31.2, jumpWhen: jumpAt(-31.0), reach: 0.2 },
      { x: 5, z: -36 },
      { x: 12.5, z: -38.5 },
      { x: 12.5, z: -67.5 },
      { x: 8, z: -67.5 },
      { x: 6, z: -72 },
      { x: 6, z: -86 },
    ]);
    expect(r.outside).toBe(false);
    expect(r.state.grounded).toBe(true);
    expect(r.state.position.z).toBeLessThan(-85);
    expect(r.state.position.y).toBeCloseTo(0, 3);
    expect(r.events).toEqual([]);
  });

  it('golden attraversa il passaggio basso accovacciato', () => {
    const r = run('golden', { x: 0, y: 0, z: -49 }, [
      { x: 0, z: -50, crouch: true },
      { x: 0, z: -55, crouch: true },
    ]);
    expect(r.state.position.z).toBeLessThan(-54);
    expect(r.outside).toBe(false);
  });

  it("golden in piedi non passa sotto l'architrave", () => {
    const profile = profileFor('golden');
    const solids = toSolids(level);
    const state = createPlayer({ x: 0, y: 0, z: -49 });
    for (let n = 0; n < 300; n++)
      stepPlayer(
        state,
        { moveX: 0, moveY: 1, walk: false, jump: false, crouch: false },
        0,
        profile,
        solids,
        DT,
      );
    expect(state.position.z).toBeGreaterThan(-51);
  });

  it('ninja supera il fossato largo e il muro da 1,6 m', () => {
    const wide = run('ninja', { x: 0, y: 0, z: -12 }, [
      { x: 0, z: -19.6, reach: 0.2 },
      { x: 0, z: -28, jumpWhen: (p) => p.z < -19.6 && p.z > -22 },
    ]);
    expect(wide.outside).toBe(false);
    expect(wide.state.position.z).toBeLessThan(-26);
    expect(wide.state.grounded).toBe(true);
    expect(wide.state.position.y).toBeGreaterThanOrEqual(0);

    const wall = run('ninja', { x: 0, y: 0, z: -37 }, [
      { x: 0, z: -40.2, reach: 0.2 },
      { x: 0, z: -44, jumpWhen: (p) => p.z < -40.2 && p.z > -41.2 },
    ]);
    expect(wall.maxY).toBeGreaterThan(1.6);
    expect(wall.state.position.z).toBeLessThan(-42);
    expect(wall.outside).toBe(false);
  });

  it('titano supera il fossato stretto, ma non quello largo né il muro da 1,6 m', () => {
    const narrow = run('titano', level.partenza, [
      { x: 0, z: -7.6, reach: 0.2 },
      { x: 0, z: -12, jumpWhen: (p) => p.z < -7.2 && p.z > -9 },
    ]);
    expect(narrow.events).toEqual([]);
    expect(narrow.state.position.z).toBeLessThan(-11);

    // il fossato largo (5,5 m): cade nel vuoto, quindi non arriva dall'altra parte
    const wide = run('titano', { x: 0, y: 0, z: -12 }, [
      { x: 0, z: -19.6, reach: 0.2 },
      { x: 0, z: -28, jumpWhen: (p) => p.z < -19.6 && p.z > -22 },
    ]);
    expect(wide.events.some((e) => e.type === 'caduto')).toBe(true);

    const wall = run(
      'titano',
      { x: 0, y: 0, z: -37 },
      [
        { x: 0, z: -40.2, reach: 0.2 },
        { x: 0, z: -44, jumpWhen: (p) => p.z < -40.2 && p.z > -41.2 },
      ],
      toSolids(level),
      true,
    );
    expect(wall.maxY).toBeLessThan(1.6);
    expect(wall.state.position.z).toBeGreaterThan(-42);
  });

  it('ninja che salta dal muro da 1,6 m verso la recinzione non esce', () => {
    const tentativi: [Vec3, number, number][] = [
      [{ x: -5, y: 1.6, z: -41.5 }, -30, -41.5], // ovest
      [{ x: 2, y: 1.6, z: -41.5 }, 30, -41.5], // est
      [{ x: -5, y: 1.6, z: -41.5 }, -5, -70], // verso il muro alto
      [{ x: -6.5, y: 1.6, z: -41.5 }, -30, -60], // dal bordo ovest in diagonale
    ];
    for (const [from, x, z] of tentativi) {
      const jumpEverywhere = (): boolean => true;
      // salto continuo (tenuto premuto): il controller salta di nuovo a ogni atterraggio
      const r = run('ninja', from, [{ x, z, jumpWhen: jumpEverywhere }], toSolids(level), true);
      expect(r.outside).toBe(false);
    }
  });

  it('ninja non esce provando a salire sul masso e sul muro del varco', () => {
    const r = run(
      'ninja',
      { x: 0, y: 0, z: -56 },
      [
        { x: 0, z: -57.6, jumpWhen: (p) => p.z < -57.2 },
        { x: 0, z: -70, jumpWhen: () => true },
      ],
      toSolids(level),
      true,
    );
    expect(r.outside).toBe(false);
    // il masso (1,5 m) più il salto (2 m) non arriva in cima al muro del varco
    expect(r.maxY).toBeLessThan(3.6);
  });

  it('golem sposta il masso e passa dal varco', () => {
    const solids = toSolids(level);
    const masso = solids.find((s) => s.kind === 'spingibile')!;
    const z0 = masso.min.z;
    const r = run(
      'golem',
      { x: 0, y: 0, z: -56 },
      [
        { x: 0, z: -62, walk: true },
        { x: 4, z: -66 },
        { x: 5, z: -86 },
      ],
      solids,
    );
    expect(masso.min.z).toBeLessThan(z0 - 0.5);
    expect(r.state.position.z).toBeLessThan(-85);
    expect(r.outside).toBe(false);
  });

  it('golden non sposta il masso', () => {
    const solids = toSolids(level);
    const masso = solids.find((s) => s.kind === 'spingibile')!;
    const z0 = masso.min.z;
    const profile = profileFor('golden');
    const state = createPlayer({ x: 0, y: 0, z: -56 });
    for (let n = 0; n < 240; n++)
      stepPlayer(
        state,
        { moveX: 0, moveY: 1, walk: true, jump: false, crouch: false },
        0,
        profile,
        solids,
        DT,
      );
    expect(masso.min.z).toBe(z0);
  });
});

describe('geometria della recinzione', () => {
  const solids = toSolids(level);
  const named = (b: (typeof level.scatole)[number]) => b.nome.startsWith('recinto');
  const fences = level.scatole.map((b, i) => ({ b, s: solids[i]! })).filter(({ b }) => named(b));

  it('la recinzione è molto più alta di tutto ciò su cui si può salire più il salto del ninja', () => {
    const ninja = profileFor('ninja').salto;
    const others = level.scatole.filter((b) => !named(b) && b.tipo !== 'pericolo');
    const maxTop = Math.max(...others.map((b) => b.posizione.y + b.dimensioni.y / 2));
    // anche salendo su un muro da 1,6 m e saltando, e salendo sul masso da 1,5 m e poi su un muro
    expect(fences[0]!.s.max.y).toBeGreaterThan(Math.max(1.6, 1.5) + ninja + 1);
    expect(maxTop).toBeLessThan(fences[0]!.s.max.y);
  });

  it('i muri bassi (1-2,2 m) distano almeno 3 m dalla recinzione', () => {
    const gapXZ = (a: Solid, b: Solid) =>
      Math.hypot(
        Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x),
        Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z),
      );
    level.scatole.forEach((b, i) => {
      if (named(b) || b.tipo !== 'fisso') return;
      if (
        b.dimensioni.y < 1 ||
        b.dimensioni.y > 2.2 ||
        Math.abs(b.posizione.y - b.dimensioni.y / 2) > 0.01
      )
        return;
      for (const f of fences)
        expect(gapXZ(solids[i]!, f.s), `${b.nome} / ${f.b.nome}`).toBeGreaterThanOrEqual(3);
    });
  });

  it('nessun vuoto tra pavimento e recinzione, tranne i fossati voluti', () => {
    const moat = (z: number) => (z < -8 && z > -10) || (z < -20 && z > -25.5);
    const hasFloor = (x: number, z: number) => groundBelow(solids, x, z, 0.5) !== null;
    for (let z = 8.7; z >= -90.7; z -= 0.1)
      for (const x of [-9.7, 9.7]) if (!moat(z)) expect(hasFloor(x, z), `x=${x} z=${z}`).toBe(true);
    for (let x = -9.7; x <= 9.7; x += 0.1)
      for (const z of [8.7, -90.7]) expect(hasFloor(x, z), `x=${x} z=${z}`).toBe(true);
    for (let z = -37.3; z >= -72.7; z -= 0.1)
      for (const x of [11.3, 13.7]) expect(hasFloor(x, z), `x=${x} z=${z}`).toBe(true);
  });
});

describe('uscita dai cancelli e limiti del mondo', () => {
  const esterno = level.esterno!;
  /** Come in gioco: scatole del livello, suolo e muri di sicurezza. */
  const tutte = (): Solid[] => [
    ...toSolids(level),
    ...solidiSuolo(esterno),
    ...muriDiSicurezza(esterno.limiti),
  ];

  it('golden esce e rientra da ciascun cancello', () => {
    const cancelli: [string, Vec3, Waypoint][] = [
      ['retro', { x: 0, y: 0, z: 0 }, { x: 0, z: 20 }],
      ['ovest', { x: -5, y: 0, z: -15 }, { x: -25, z: -15 }],
      ['fondo', { x: 0, y: 0, z: -88 }, { x: 0, z: -105 }],
    ];
    for (const [nome, da, fuori] of cancelli) {
      const r = run('golden', da, [fuori, { x: da.x, z: da.z }], tutte());
      expect(
        r.events.filter((e) => e.type === 'caduto'),
        nome,
      ).toEqual([]);
      expect(r.state.position.x, nome).toBeCloseTo(da.x, 0);
      expect(r.state.position.z, nome).toBeCloseTo(da.z, 0);
      expect(r.state.position.y, nome).toBeCloseTo(0, 3);
    }
  });

  it('nessun vuoto nel suolo', () => {
    const solids = tutte();
    const { limiti, impronta, acque } = esterno;
    // Nessun vuoto: sotto ogni punto fuori dalla palestra c'è del suolo. Si guarda dall'alto di 0,5 m:
    // piattaforme e scalini bassi (platea, primo scalino) contano come suolo, mentre ciò che è più alto
    // (gradoni, massi) lo si ignora e sotto c'è comunque il suolo vero. Sulla terraferma la quota è almeno 0
    // (una platea o uno scalino sopra il suolo va bene, un buco no). Dentro un'acqua bassa il letto sta
    // esattamente a -0,3 (se l'acqua non fosse scavata si troverebbe 0), tranne sulle pietre del guado, la
    // cui cima sta a 0. Sul bordo di un'acqua vale sia la riva sia il letto. Mai sotto -0,3 m.
    const bagnati = acque.flatMap((a) => a.rettangoli);
    const pietre = level.scatole.filter((b) => b.nome.startsWith('guado:'));
    for (let x = limiti.minX; x <= limiti.maxX; x += 2) {
      for (let z = limiti.minZ; z <= limiti.maxZ; z += 2) {
        if (impronta.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ))
          continue;
        const dentro = bagnati.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ);
        const sulBordo =
          !dentro && bagnati.some((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
        const suPietra = pietre.some(
          (b) =>
            Math.abs(x - b.posizione.x) <= b.dimensioni.x / 2 &&
            Math.abs(z - b.posizione.z) <= b.dimensioni.z / 2,
        );
        const quota = groundBelow(solids, x, z, 0.5);
        expect(quota, `x=${x} z=${z}`).not.toBeNull();
        expect(quota!, `x=${x} z=${z}`).toBeGreaterThanOrEqual(-0.3);
        if (!dentro && !sulBordo) expect(quota!, `x=${x} z=${z}`).toBeGreaterThanOrEqual(0);
        else if (dentro) expect(quota!, `x=${x} z=${z}`).toBe(suPietra ? 0 : -0.3);
      }
    }
  });

  it('il ninja non supera i limiti', () => {
    const solids = tutte();
    const { limiti } = esterno;
    const profile = profileFor('ninja');
    const mx = (limiti.minX + limiti.maxX) / 2;
    const mz = (limiti.minZ + limiti.maxZ) / 2;
    const prove: [Vec3, number, number][] = [
      [{ x: limiti.minX + 5, y: 0, z: mz }, -1, 0],
      [{ x: limiti.maxX - 5, y: 0, z: mz }, 1, 0],
      [{ x: mx, y: 0, z: limiti.minZ + 5 }, 0, -1],
      [{ x: mx, y: 0, z: limiti.maxZ - 5 }, 0, 1],
    ];
    for (const [da, dx, dz] of prove) {
      const state = createPlayer(da);
      for (let n = 0; n < 60 * 10; n++) {
        stepPlayer(
          state,
          { moveX: dx, moveY: -dz, walk: false, jump: true, crouch: false },
          0,
          profile,
          solids,
          DT,
        );
        const p = state.position;
        expect(p.x).toBeGreaterThanOrEqual(limiti.minX);
        expect(p.x).toBeLessThanOrEqual(limiti.maxX);
        expect(p.z).toBeGreaterThanOrEqual(limiti.minZ);
        expect(p.z).toBeLessThanOrEqual(limiti.maxZ);
      }
    }
  });
});

describe('foresta', () => {
  it('golden percorre ogni sentiero da capo a fondo senza bloccarsi', () => {
    const costruito = buildLevel(level);
    const sentieri = level.esterno!.sentieri;
    expect(sentieri.length).toBe(6);
    for (const [i, s] of sentieri.entries()) {
      const r = run(
        'golden',
        { x: s[0]!.x, y: 0, z: s[0]!.z },
        s.slice(1).map((p) => ({ x: p.x, z: p.z, reach: 1 })),
        costruito.solids,
      );
      expect(
        r.events.filter((e) => e.type === 'caduto'),
        `sentiero ${i}`,
      ).toEqual([]);
      expect(r.state.position.y, `sentiero ${i}`).toBeCloseTo(0, 3);
    }
  });
});
