import { describe, expect, it } from 'vitest';
import { readUrlOptions } from '../src/app/url-options';

describe('readUrlOptions', () => {
  it('mostra gli fps di default', () => {
    expect(readUrlOptions('').showFps).toBe(true);
  });
  it('?fps=0 li nasconde', () => {
    expect(readUrlOptions('?fps=0').showFps).toBe(false);
  });
  it('predefiniti: nessun personaggio (menu), livello palestra', () => {
    const o = readUrlOptions('');
    expect(o.pg).toBeNull();
    expect(o.level).toBe('palestra');
  });
  it('?pg= accetta i personaggi noti', () => {
    expect(readUrlOptions('?pg=ninja').pg).toBe('ninja');
    expect(readUrlOptions('?pg=vichinga').pg).toBe('vichinga');
    expect(readUrlOptions('?pg=titano').pg).toBe('titano');
  });
  it('pg sconosciuto vale null (menu), level sconosciuto vale palestra, senza errori', () => {
    const o = readUrlOptions('?pg=drago&level=giungla');
    expect(o.pg).toBeNull();
    expect(o.level).toBe('palestra');
    expect(readUrlOptions('?pg=&level=').pg).toBeNull();
    expect(readUrlOptions('?pg=NINJA').pg).toBeNull();
  });
  it('?bonus=tutti mette un bonus per tipo; altrimenti no', () => {
    expect(readUrlOptions('?pg=golden&bonus=tutti').bonusTutti).toBe(true);
    expect(readUrlOptions('').bonusTutti).toBe(false);
    expect(readUrlOptions('?bonus=1').bonusTutti).toBe(false);
  });
});
