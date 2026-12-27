// Disegno delle sfere dei bonus: una sfera emissiva per tipo (InstancedMesh), un alone additivo
// (un solo Points per tutte) e un lampo breve alla raccolta. Nessuna luce vera: budget tablet.
import * as THREE from 'three';
import type { Sfera } from '../bonus/sfere';
import { COLORI, ORDINE_TIPI, type TipoBonus } from '../bonus/tipi';

const RAGGIO = 0.3;
/** Ampiezza della fluttuazione su e giù, in metri. */
const FLUTTUA = 0.15;
const LAMPI = 4;
const DURATA_LAMPO = 0.45;

/** Macchia tonda e sfumata, per l'alone e il lampo. */
function texturaAlone(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class SfereView {
  readonly group = new THREE.Group();
  private readonly mesh = new Map<TipoBonus, THREE.InstancedMesh>();
  /** Per ogni sfera: indice dell'istanza nel proprio InstancedMesh. */
  private readonly istanza: number[] = [];
  private readonly alone: THREE.Points;
  private readonly posAlone: Float32Array;
  private readonly colAlone: Float32Array;
  private readonly colori: THREE.Color[] = [];
  private readonly lampi: THREE.Sprite[] = [];
  private readonly inizioLampo: number[] = [];
  private prossimoLampo = 0;
  private readonly tex = texturaAlone();
  private readonly m = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scala = new THREE.Vector3();

  constructor(sfere: readonly Sfera[]) {
    const geo = new THREE.SphereGeometry(RAGGIO, 14, 10);
    const conta = new Map<TipoBonus, number>();
    for (const s of sfere) {
      const i = conta.get(s.tipo) ?? 0;
      this.istanza.push(i);
      conta.set(s.tipo, i + 1);
    }
    for (const tipo of ORDINE_TIPI) {
      const n = conta.get(tipo) ?? 0;
      if (n === 0) continue;
      // emissiva: brilla da sola, la luce della scena dà solo un po' di volume (nessuna luce nuova)
      const mat = new THREE.MeshLambertMaterial({
        color: new THREE.Color(COLORI[tipo]).multiplyScalar(0.45),
        emissive: COLORI[tipo],
        emissiveIntensity: 0.85,
      });
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.frustumCulled = false;
      this.mesh.set(tipo, im);
      this.group.add(im);
    }

    this.posAlone = new Float32Array(sfere.length * 3);
    this.colAlone = new Float32Array(sfere.length * 3);
    for (const s of sfere) this.colori.push(new THREE.Color(COLORI[s.tipo]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.posAlone, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.colAlone, 3));
    this.alone = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 2.2,
        sizeAttenuation: true,
        map: this.tex,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.alone.frustumCulled = false;
    this.group.add(this.alone);

    for (let i = 0; i < LAMPI; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.tex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sp.visible = false;
      this.lampi.push(sp);
      this.inizioLampo.push(-1);
      this.group.add(sp);
    }
  }

  /** Posiziona, fa fluttuare e pulsare le sfere presenti; nasconde le raccolte. */
  aggiorna(sfere: readonly Sfera[], tempo: number): void {
    for (let i = 0; i < sfere.length; i++) {
      const s = sfere[i]!;
      const im = this.mesh.get(s.tipo);
      if (!im) continue;
      const presente = s.attesa <= 0;
      const fase = i * 1.7;
      const y = s.y + Math.sin(tempo * 2 + fase) * FLUTTUA;
      const k = presente ? 1 + 0.08 * Math.sin(tempo * 4 + fase) : 0;
      this.pos.set(s.x, y, s.z);
      this.scala.set(k, k, k);
      this.m.compose(this.pos, this.quat, this.scala);
      im.setMatrixAt(this.istanza[i]!, this.m);

      this.posAlone[i * 3] = s.x;
      this.posAlone[i * 3 + 1] = y;
      this.posAlone[i * 3 + 2] = s.z;
      const c = this.colori[i]!;
      const l = presente ? 0.8 + 0.3 * Math.sin(tempo * 4 + fase) : 0;
      this.colAlone[i * 3] = c.r * l;
      this.colAlone[i * 3 + 1] = c.g * l;
      this.colAlone[i * 3 + 2] = c.b * l;
    }
    for (const im of this.mesh.values()) im.instanceMatrix.needsUpdate = true;
    const g = this.alone.geometry;
    (g.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (g.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;

    for (let i = 0; i < LAMPI; i++) {
      const sp = this.lampi[i]!;
      if (!sp.visible) continue;
      const t = (tempo - this.inizioLampo[i]!) / DURATA_LAMPO;
      if (t >= 1 || t < 0) {
        sp.visible = false;
        continue;
      }
      const d = 0.8 + 2.4 * t;
      sp.scale.set(d, d, 1);
      sp.material.opacity = 1 - t;
    }
  }

  /** Lampo breve nel punto della sfera appena raccolta. */
  lampo(sfera: Sfera, tempo: number): void {
    const i = this.prossimoLampo;
    this.prossimoLampo = (i + 1) % LAMPI;
    const sp = this.lampi[i]!;
    sp.position.set(sfera.x, sfera.y, sfera.z);
    sp.material.color.setHex(COLORI[sfera.tipo]);
    sp.material.opacity = 1;
    sp.visible = true;
    this.inizioLampo[i] = tempo;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const im of this.mesh.values()) {
      (im.material as THREE.Material).dispose();
      im.dispose();
    }
    this.alone.geometry.dispose();
    (this.alone.material as THREE.Material).dispose();
    for (const sp of this.lampi) sp.material.dispose();
    this.tex.dispose();
  }
}
