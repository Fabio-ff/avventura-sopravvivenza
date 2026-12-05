// La camera con le spalle alla roccia dell'esterno: la roccia non sfuma (non ha una mesh), quindi il
// personaggio non deve restarle dietro (spec §5.6). Logica pura sul mondo costruito per intero.
import { describe, expect, it } from 'vitest';
import {
  CAMERA_DISTANCE,
  cameraOffsetDir,
  DEFAULT_PITCH,
  desiredPose,
  FOCUS_HEIGHT,
} from '../src/camera/follow-camera';
import levelJson from '../src/missions/palestra/level.json';
import { buildLevel, validateLevel } from '../src/world/build-level';
import { segmentHitsSolid } from '../src/world/collide';
import { createGriglia, solidiVicini } from '../src/world/griglia';
import { celleRaggiungibili } from '../src/world/raggiungibile';
import { box, groundBelow, type Solid, type Vec3 } from '../src/world/solids';

const level = validateLevel(levelJson);
const costruito = buildLevel(level);
const griglia = createGriglia(costruito.fissi);

/** La camera come la mette `FollowCamera` a un passo: posizione, oppure null se non c'è spazio. */
function camera(piedi: Vec3, yaw: number, solids: readonly Solid[]) {
  const focus = { x: piedi.x, y: piedi.y + FOCUS_HEIGHT, z: piedi.z };
  const pose = desiredPose(focus, yaw, DEFAULT_PITCH, solids);
  const d = cameraOffsetDir(yaw, pose.pitch);
  return {
    pose,
    pos: {
      x: focus.x + d.x * pose.distance,
      y: focus.y + d.y * pose.distance,
      z: focus.z + d.z * pose.distance,
    },
  };
}

/**
 * Scatole `opaco` tra la camera e la testa del personaggio. Se la camera sta dentro la roccia (il
 * personaggio è a meno di 0,8 m dalla parete: non c'è spazio davanti) quella roccia non conta: dal di
 * dentro le sue facce sono rivolte via e non si disegnano, quindi il personaggio si vede lo stesso.
 */
function opachiTraCameraETesta(piedi: Vec3, yaw: number, solids: readonly Solid[]): number[] {
  const { pos } = camera(piedi, yaw, solids);
  const testa = { x: piedi.x, y: piedi.y + 1.7, z: piedi.z };
  const dentro = (s: Solid): boolean =>
    pos.x > s.min.x &&
    pos.x < s.max.x &&
    pos.y > s.min.y &&
    pos.y < s.max.y &&
    pos.z > s.min.z &&
    pos.z < s.max.z;
  return solids
    .filter((s) => s.opaco && !s.sottile && !dentro(s) && segmentHitsSolid(pos, testa, s) !== null)
    .map((s) => s.id);
}

const vicini = (p: Vec3): Solid[] => solidiVicini(griglia, costruito.mobili, p, []);

describe('camera con le spalle alla roccia', () => {
  it('il golem accanto al masso 15 resta in vista: nessuna roccia tra camera e testa', () => {
    const p = { x: 114.25, y: 0, z: -214.25 };
    const masso = level.scatole.find((b) => b.nome === 'massi: masso 15')!;
    expect(masso.id).toBe(418);
    expect(masso.forma).toBe('roccia');
    expect(opachiTraCameraETesta(p, 0, vicini(p))).toEqual([]);
  });

  it('tra le celle raggiungibili accanto a roccia di confine, massi del fiume e gradoni, in 8 direzioni', () => {
    const e = level.esterno!;
    const celle = celleRaggiungibili(costruito.solids, e.limiti, level.partenza, 1.0);
    const alte = costruito.solids.filter((s) => s.opaco && !s.sottile && s.max.y - s.min.y >= 1.7);
    expect(alte.length).toBeGreaterThan(100);
    // le celle a meno di 2 m (in pianta) da una roccia alta almeno quanto il personaggio
    const vicine = celle.filter((c) =>
      alte.some(
        (s) => c.x > s.min.x - 2 && c.x < s.max.x + 2 && c.z > s.min.z - 2 && c.z < s.max.z + 2,
      ),
    );
    expect(vicine.length).toBeGreaterThan(1000);
    const passo = Math.max(1, Math.floor(vicine.length / 400));
    let provate = 0;
    for (let i = 0; i < vicine.length; i += passo) {
      const c = vicine[i]!;
      const y = groundBelow(costruito.solids, c.x, c.z, 5) ?? 0;
      const p = { x: c.x, y, z: c.z };
      const v = vicini(p);
      // fuori da una roccia (il centro di cella può cadere in una nicchia)
      if (
        v.some(
          (s) =>
            p.x > s.min.x &&
            p.x < s.max.x &&
            p.z > s.min.z &&
            p.z < s.max.z &&
            p.y + 1 < s.max.y &&
            p.y + 1 > s.min.y,
        )
      )
        continue;
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4;
        expect(opachiTraCameraETesta(p, yaw, v), `(${c.x}, ${c.z}) yaw ${k}`).toEqual([]);
      }
      provate++;
    }
    expect(provate).toBeGreaterThan(200);
  });

  it('con un muro che sfuma (palestra) alle spalle non cambia nulla: camera oltre il muro, distanza piena', () => {
    const muro = box(1, 'fisso', { x: -10, y: 0, z: 0.5 }, { x: 10, y: 4, z: 1.5 });
    const focus = { x: 0, y: FOCUS_HEIGHT, z: 0 };
    const pose = desiredPose(focus, 0, DEFAULT_PITCH, [muro]);
    expect(pose.throughWall).toBe(true);
    expect(pose.distance).toBe(CAMERA_DISTANCE);
    expect(pose.pitch).toBe(DEFAULT_PITCH);
    // lo stesso muro segnato `opaco` mette invece la camera davanti
    const opaco = { ...muro, opaco: true as const };
    const davanti = desiredPose(focus, 0, DEFAULT_PITCH, [opaco]);
    expect(davanti.throughWall).toBe(false);
    expect(davanti.distance).toBeLessThan(CAMERA_DISTANCE);
  });
});
