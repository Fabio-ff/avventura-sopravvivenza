import { describe, expect, it } from 'vitest';
import {
  DEAD_ZONE,
  TouchTracker,
  applyDeadZone,
  assignTouch,
  isWalking,
  mergeFrames,
  neutralFrame,
} from '../src/input/logic';
import { keyLook, KEY_PITCH_SPEED, KEY_YAW_SPEED } from '../src/input/logic';
import { KeyboardBackend } from '../src/input/keyboard';
import { GamepadBackend, readPad } from '../src/input/gamepad';

const W = 1000;

describe('zona morta e soglia camminata', () => {
  it('sotto la zona morta non si muove', () => {
    expect(applyDeadZone(DEAD_ZONE * 0.9, 0)).toEqual({ x: 0, y: 0 });
    expect(applyDeadZone(0.1, 0.1)).toEqual({ x: 0, y: 0 });
  });

  it('a leva piena il modulo è 1', () => {
    const v = applyDeadZone(0, 1);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1);
  });

  it('sotto 0,5 si cammina, da 0,5 in su si corre, fermo non cammina', () => {
    expect(isWalking(0.3, 0)).toBe(true);
    expect(isWalking(0.5, 0)).toBe(false);
    expect(isWalking(0, 0.9)).toBe(false);
    expect(isWalking(0, 0)).toBe(false);
  });
});

describe('fusione delle sorgenti', () => {
  it('pulsanti in OR, look sommato, vince il primo movimento', () => {
    const a = { ...neutralFrame(), moveX: 1, walk: true, lookX: 0.1 };
    const b = { ...neutralFrame(), moveY: 1, jump: true, lookX: 0.2, lookY: 0.3 };
    const c = { ...neutralFrame(), crouch: true };
    const m = mergeFrames([a, b, c]);
    expect(m.moveX).toBe(1);
    expect(m.moveY).toBe(0);
    expect(m.walk).toBe(true);
    expect(m.jump).toBe(true);
    expect(m.crouch).toBe(true);
    expect(m.lookX).toBeCloseTo(0.3);
    expect(m.lookY).toBeCloseTo(0.3);
  });

  it('senza sorgenti è neutro', () => {
    expect(mergeFrames([])).toEqual(neutralFrame());
  });
});

describe('assegnazione dei tocchi', () => {
  it('sinistra = joystick, destra = camera, pulsante = pulsante', () => {
    expect(assignTouch(100, W, false)).toBe('joystick');
    expect(assignTouch(900, W, false)).toBe('camera');
    expect(assignTouch(900, W, true)).toBe('button');
  });

  it('un tocco a sinistra muove il personaggio, uno a destra la camera', () => {
    const t = new TouchTracker(60);
    expect(t.down(1, 100, 500, W, null)).toBe('joystick');
    expect(t.down(2, 800, 300, W, null)).toBe('camera');
    t.move(1, 100, 440); // su di un raggio = avanti
    t.move(2, 840, 320);
    const f = t.sample();
    expect(f.moveY).toBeCloseTo(1);
    expect(f.moveX).toBeCloseTo(0);
    expect(f.lookX).toBeCloseTo(40 * 0.005);
    expect(f.lookY).toBeCloseTo(20 * 0.005);
    // il look è consegnato una volta sola
    expect(t.sample().lookX).toBe(0);
  });

  it('tre tocchi insieme (joystick + camera + Salta) non interferiscono', () => {
    const t = new TouchTracker(60);
    t.down(1, 100, 500, W, null);
    t.down(2, 800, 300, W, null);
    expect(t.down(3, 900, 900, W, 'jump')).toBe('button');
    t.move(1, 160, 500);
    t.move(2, 810, 300);
    const f = t.sample();
    expect(f.jump).toBe(true);
    expect(f.crouch).toBe(false);
    expect(f.moveX).toBeCloseTo(1);
    expect(f.lookX).toBeCloseTo(10 * 0.005);
    // rilasciare Salta non tocca joystick né camera
    t.up(3);
    t.move(1, 160, 500);
    const g = t.sample();
    expect(g.jump).toBe(false);
    expect(g.moveX).toBeCloseTo(1);
  });

  it('un secondo dito nella stessa zona è ignorato', () => {
    const t = new TouchTracker();
    expect(t.down(1, 100, 100, W, null)).toBe('joystick');
    expect(t.down(2, 200, 100, W, null)).toBeNull();
    t.up(2);
    expect(t.joystickOrigin).toEqual({ x: 100, y: 100 });
  });

  it('pointercancel rilascia joystick e pulsante', () => {
    const t = new TouchTracker(60);
    t.down(1, 100, 500, W, null);
    t.down(3, 900, 900, W, 'crouch');
    t.move(1, 160, 500);
    expect(t.sample().crouch).toBe(true);
    t.up(1);
    t.up(3);
    const f = t.sample();
    expect(f.moveX).toBe(0);
    expect(f.moveY).toBe(0);
    expect(f.crouch).toBe(false);
    expect(t.joystickOrigin).toBeNull();
  });

  it('reset (blur / visibilitychange) azzera tutti i tocchi', () => {
    const t = new TouchTracker(60);
    t.down(1, 100, 500, W, null);
    t.down(2, 800, 300, W, null);
    t.down(3, 900, 900, W, 'jump');
    t.move(1, 160, 500);
    t.move(2, 850, 300);
    t.reset();
    expect(t.sample()).toEqual(neutralFrame());
  });
});

function fakeWindow(): Window {
  return new EventTarget() as unknown as Window;
}

function key(target: Window, type: 'keydown' | 'keyup', code: string): void {
  const e = Object.assign(new Event(type), { code, preventDefault: () => undefined });
  target.dispatchEvent(e);
}

describe('tastiera', () => {
  it('WASD, frecce, Spazio, C, Maiusc', () => {
    const w = fakeWindow();
    const kb = new KeyboardBackend(w);
    key(w, 'keydown', 'KeyW');
    key(w, 'keydown', 'ArrowRight');
    key(w, 'keydown', 'Space');
    key(w, 'keydown', 'KeyC');
    key(w, 'keydown', 'ShiftLeft');
    const f = kb.sample();
    expect(f.moveY).toBeGreaterThan(0);
    expect(f.moveX).toBeGreaterThan(0);
    expect(Math.hypot(f.moveX, f.moveY)).toBeCloseTo(1);
    expect(f.jump && f.crouch && f.walk).toBe(true);
    key(w, 'keyup', 'Space');
    expect(kb.sample().jump).toBe(false);
    kb.dispose();
  });

  it('blur azzera tutti i tasti', () => {
    const w = fakeWindow();
    const kb = new KeyboardBackend(w);
    key(w, 'keydown', 'KeyW');
    key(w, 'keydown', 'Space');
    key(w, 'keydown', 'ShiftLeft');
    w.dispatchEvent(new Event('blur'));
    expect(kb.sample()).toEqual(neutralFrame());
    kb.dispose();
  });
});

describe('gamepad', () => {
  const pad = (axes: number[], buttons: number[]): Gamepad =>
    ({
      connected: true,
      index: 0,
      axes,
      buttons: [0, 1].map((i) => ({ pressed: buttons.includes(i), value: 0 })),
    }) as unknown as Gamepad;

  it('leve, A salta, B accovacciati, camera con la velocità per il tempo', () => {
    const f = readPad(pad([0, -1, 1, 0], [0, 1]), 0.5);
    expect(f.moveY).toBeCloseTo(1);
    expect(f.jump).toBe(true);
    expect(f.crouch).toBe(true);
    expect(f.lookX).toBeGreaterThan(0);
    expect(readPad(pad([0, 0, 1, 0], []), 1).lookX).toBeCloseTo(
      2 * readPad(pad([0, 0, 1, 0], []), 0.5).lookX,
    );
  });

  it('nessun errore se si scollega o getGamepads lancia', () => {
    expect(new GamepadBackend(() => [null]).sample(0.016)).toEqual(neutralFrame());
    expect(new GamepadBackend(() => []).sample(0.016)).toEqual(neutralFrame());
    expect(
      new GamepadBackend(() => {
        throw new Error('x');
      }).sample(0.016),
    ).toEqual(neutralFrame());
  });
});

describe('tasti di camera', () => {
  it('E gira a destra, Q a sinistra, R alza e F abbassa, a velocità costante', () => {
    expect(keyLook(false, true, false, false, 0.5).x).toBeCloseTo(KEY_YAW_SPEED * 0.5);
    expect(keyLook(true, false, false, false, 0.5).x).toBeCloseTo(-KEY_YAW_SPEED * 0.5);
    expect(keyLook(false, false, true, false, 0.5).y).toBeCloseTo(KEY_PITCH_SPEED * 0.5);
    expect(keyLook(false, false, false, true, 0.5).y).toBeCloseTo(-KEY_PITCH_SPEED * 0.5);
    expect(keyLook(true, true, true, true, 1)).toEqual({ x: 0, y: 0 });
    expect(keyLook(true, false, false, false, 0)).toEqual({ x: -0, y: 0 });
  });

  it('il frame della tastiera usa dt e blur azzera i tasti', () => {
    const w = new EventTarget() as unknown as Window;
    const kb = new KeyboardBackend(w);
    w.dispatchEvent(
      Object.assign(new Event('keydown'), { code: 'KeyE', preventDefault: () => {} }),
    );
    expect(kb.sample(0.1).lookX).toBeCloseTo(KEY_YAW_SPEED * 0.1);
    w.dispatchEvent(new Event('blur'));
    expect(kb.sample(0.1).lookX).toBe(0);
  });
});

describe('comandi del bonus', () => {
  const tasto = (w: Window, type: 'keydown' | 'keyup', code: string): void => {
    w.dispatchEvent(Object.assign(new Event(type), { code, preventDefault: () => {} }));
  };

  it('Z, X e 3 danno un solo campione vero anche se tenuti premuti', () => {
    const w = fakeWindow();
    const kb = new KeyboardBackend(w);
    tasto(w, 'keydown', 'KeyZ');
    tasto(w, 'keydown', 'KeyX');
    tasto(w, 'keydown', 'Digit3');
    const f = kb.sample();
    expect(f.bonusDir).toBe(1);
    expect(f.bonusUsa).toBe(true);
    expect(f.bonusTipo).toBe(3);
    // autorepeat del sistema: altri keydown senza keyup
    tasto(w, 'keydown', 'KeyZ');
    tasto(w, 'keydown', 'KeyX');
    tasto(w, 'keydown', 'Digit3');
    const g = kb.sample();
    expect(g.bonusDir).toBe(0);
    expect(g.bonusUsa).toBe(false);
    expect(g.bonusTipo).toBe(0);
    // rilasciato e premuto di nuovo: un altro campione
    tasto(w, 'keyup', 'KeyX');
    tasto(w, 'keydown', 'KeyX');
    expect(kb.sample().bonusUsa).toBe(true);
    kb.dispose();
  });

  it('una pressione fra due letture non si perde e blur la scarta', () => {
    const w = fakeWindow();
    const kb = new KeyboardBackend(w);
    tasto(w, 'keydown', 'KeyX');
    tasto(w, 'keyup', 'KeyX');
    expect(kb.sample().bonusUsa).toBe(true);
    tasto(w, 'keydown', 'KeyX');
    w.dispatchEvent(new Event('blur'));
    expect(kb.sample()).toEqual(neutralFrame());
    kb.dispose();
  });

  it('gamepad: RB successivo, LB precedente, Y usa, ognuno una volta alla pressione', () => {
    let premuti: number[] = [];
    const pad = (): Gamepad =>
      ({
        connected: true,
        index: 0,
        axes: [0, 0, 0, 0],
        buttons: [0, 1, 2, 3, 4, 5].map((i) => ({ pressed: premuti.includes(i), value: 0 })),
      }) as unknown as Gamepad;
    const gp = new GamepadBackend(() => [pad()]);
    expect(gp.sample(0.016).bonusDir).toBe(0);
    premuti = [5, 3];
    const f = gp.sample(0.016);
    expect(f.bonusDir).toBe(1);
    expect(f.bonusUsa).toBe(true);
    const g = gp.sample(0.016);
    expect(g.bonusDir).toBe(0);
    expect(g.bonusUsa).toBe(false);
    premuti = [4];
    expect(gp.sample(0.016).bonusDir).toBe(-1);
    expect(gp.sample(0.016).bonusDir).toBe(0);
  });

  it('touch: "Usa" dà un solo campione, anche se il dito resta giù', () => {
    const t = new TouchTracker(60);
    expect(t.down(1, 900, 900, W, 'usa')).toBe('button');
    expect(t.sample().bonusUsa).toBe(true);
    expect(t.sample().bonusUsa).toBe(false);
    t.up(1);
    t.down(2, 900, 900, W, 'usa');
    expect(t.sample().bonusUsa).toBe(true);
  });

  it('la fusione prende il primo comando e unisce "usa"', () => {
    const a = { ...neutralFrame(), bonusDir: -1 as const, bonusTipo: 2 };
    const b = { ...neutralFrame(), bonusDir: 1 as const, bonusTipo: 5, bonusUsa: true };
    const m = mergeFrames([a, b]);
    expect(m.bonusDir).toBe(-1);
    expect(m.bonusTipo).toBe(2);
    expect(m.bonusUsa).toBe(true);
  });
});
