import { consumeSteps, FIXED_STEP, GameLoop } from './app/game-loop';
import { createSceneContext, showError } from './app/scene-setup';
import { readUrlOptions } from './app/url-options';
import {
  FollowCamera,
  modelOpacity,
  occluders,
  updateCameraAngles,
  type OcclusionTargets,
} from './camera/follow-camera';
import {
  createCollezione,
  interrompi,
  raccogli,
  scegli,
  scegliTipo,
  tickCollezione,
  usa,
} from './bonus/collezione';
import { generaSfere } from './bonus/posizioni';
import { raccogliLungo, tickSfere, type Sfera } from './bonus/sfere';
import { archivioSessione, ripristinaCollezione, salvaSeCambiata } from './bonus/salvataggio';
import { NOMI, ORDINE_TIPI } from './bonus/tipi';
import { InputManager } from './input/input-manager';
import { JumpLatch } from './input/jump-latch';
import levelJson from './missions/palestra/level.json';
import { HudCollezione } from './hud/collezione';
import { Hud } from './hud/hud';
import { Mappa } from './hud/mappa';
import {
  applyKnockback,
  createPlayer,
  POTERI_NORMALI,
  stepPlayer,
  teleport,
  type PlayerInput,
  type Poteri,
} from './player/controller';
import {
  aggiornaRientro,
  armaRientro,
  azzeraRientro,
  createRientro,
  rientraSenzaDanno,
} from './player/rientro';
import { blinkHidden, createLives, registerHit, tickLives } from './player/lives';
import {
  armInputGate,
  createInputGate,
  handleFall,
  inputBlocked,
  tickInputGate,
} from './player/respawn';
import { profileFor } from './player/profiles';
import { OcclusionFader } from './render/occlusion-fade';
import { PlayerView } from './render/player-view';
import { SfereView } from './render/sfere-view';
import { showCharacterMenu, showMenuButton } from './ui/character-menu';
import { FpsCounter } from './ui/debug-overlay';
import { screenFor } from './ui/menu-logic';
import { createAmbiente } from './world/ambiente';
import {
  buildLevel,
  confiniDelLivello,
  perimetroLivello,
  pianteDelLivello,
  validateLevel,
  type BuiltLevel,
  type LevelData,
} from './world/build-level';
import { createGriglia, solidiVicini } from './world/griglia';
import { applyTextures, loadLevelTextures } from './world/materiali';
import { knockOrigin } from './world/movers';
import { celleRaggiungibiliQuota, insiemeCelle } from './world/raggiungibile';
import type { Solid } from './world/solids';

/** Ogni quanti secondi si aggiorna `body[data-pos]` (per lo smoke). */
const POS_INTERVAL = 0.25;

function setPoint(
  out: { x: number; y: number; z: number },
  p: { x: number; y: number; z: number },
  h: number,
): void {
  out.x = p.x;
  out.y = p.y + h;
  out.z = p.z;
}

async function start(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) throw new Error('#app mancante');

  // Senza un personaggio valido nell'indirizzo: solo il menu, niente scena né modelli.
  const options = readUrlOptions(window.location.search);
  if (screenFor(options) === 'menu' || options.pg === null) {
    showCharacterMenu();
    return;
  }
  const profile = profileFor(options.pg);

  const ctx = createSceneContext(app);
  if (!ctx) return;
  const { renderer, scene, camera } = ctx;
  showMenuButton();

  // Per ora esiste un solo livello (`options.level` vale sempre "palestra").
  let level: BuiltLevel;
  let levelData: LevelData;
  try {
    levelData = validateLevel(levelJson);
    level = buildLevel(levelData);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(error);
    showError(app, `Livello non valido: ${reason}`);
    return;
  }
  scene.add(level.group);
  // Ambientazione: solo aspetto. Le texture arrivano dopo; se mancano il livello resta a tinta unita.
  const ambiente = createAmbiente(levelData);
  scene.add(ambiente.group);
  void loadLevelTextures(Math.min(4, renderer.capabilities.getMaxAnisotropy())).then((set) =>
    applyTextures(levelData, level.meshes, set),
  );
  let tempo = 0;

  // Bonus: sfere nel mondo (posizioni dal seme del livello) e collezione, che dura tutta la partita.
  const sfere = generaSfere(levelData, level.solids);
  const sfereView = new SfereView(sfere);
  scene.add(sfereView.group);
  const collezione = createCollezione();
  // la collezione sopravvive al cambio di personaggio (il menu ricarica la pagina) con sessionStorage
  const archivio = archivioSessione();
  if (options.bonusTutti) for (const tipo of ORDINE_TIPI) raccogli(collezione, tipo);
  else ripristinaCollezione(collezione, archivio);
  const contaSalvata: number[] = ORDINE_TIPI.map(() => 0);

  const player = createPlayer(level.start);
  // Alla partenza si guarda verso il percorso (-z), non verso la camera.
  player.facing = Math.PI;
  const view = await PlayerView.create(profile);
  scene.add(view.group);

  const followCamera = new FollowCamera(camera);
  const input = new InputManager();
  input.attach(renderer.domElement);

  const fader = new OcclusionFader(level.meshes);
  const coverTargets: OcclusionTargets = {
    head: { x: 0, y: 0, z: 0 },
    chest: { x: 0, y: 0, z: 0 },
    feet: { x: 0, y: 0, z: 0 },
  };
  const covering: number[] = [];

  const lives = createLives(profile.vite);
  const hud = new Hud(document.body, profile.nome, profile.vite);
  const hudCollezione = new HudCollezione(document.body, (tipo) => scegliTipo(collezione, tipo));
  // la mappa si disegna una volta con i dati già calcolati per scatole e ambientazione (stessa foresta)
  const confini = confiniDelLivello(levelData);
  const mappa = new Mappa(hudCollezione.root, {
    limiti: levelData.esterno?.limiti ?? perimetroLivello(levelData),
    esterno: levelData.esterno,
    scatole: levelData.scatole,
    piante: [...pianteDelLivello(levelData), ...(confini?.piante ?? [])],
    confini: confini?.solidi ?? [],
    tipiConfini: confini?.tipi ?? new Map(),
  });

  const counter = options.showFps ? new FpsCounter(document.body) : null;

  const writePos = (): void => {
    const p = player.position;
    document.body.dataset.pos = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`;
  };
  writePos();
  document.body.dataset.ready = view.kind;
  if (view.heldKind) document.body.dataset.accessorio = 'bastone';

  const jumpLatch = new JumpLatch();
  /** Dopo un rientro i comandi di movimento restano ignorati finché la leva non torna a riposo. */
  const gate = createInputGate();
  let accumulator = 0;
  /** Tempo di simulazione per la trappola: avanza solo a passi fissi, quindi mai a salti dopo una pausa. */
  let simTime = 0;
  // Oggetti riusati a ogni passo, per non allocare nei percorsi caldi.
  const stepInput: PlayerInput = { moveX: 0, moveY: 0, walk: false, jump: false, crouch: false };
  const origin = { x: 0, y: 0, z: 0 };
  const prima = { x: 0, y: 0, z: 0 };
  const prese: Sfera[] = [];
  // Poteri di movimento (turbo, super salto, volo) e rientro dai posti che col salto normale non si raggiungono.
  const poteri: Poteri = { ...POTERI_NORMALI };
  const limitiMondo = levelData.esterno?.limiti ?? perimetroLivello(levelData);
  const raggiungibile = insiemeCelle(
    celleRaggiungibiliQuota(level.solids, limitiMondo, levelData.partenza, profile.salto),
    limitiMondo,
  );
  const rientro = createRientro(level.start);
  // Scatole vicine al giocatore: ricalcolate a ogni passo fisso, nessuna allocazione.
  const griglia = createGriglia(level.fissi);
  const vicine: Solid[] = [];
  const solidById = new Map<number, Solid>(level.solids.map((s) => [s.id, s]));
  let posTimer = 0;
  const loop = new GameLoop((dt, rawDt) => {
    const frame = input.read();
    jumpLatch.feed(frame.jump);
    updateCameraAngles(
      followCamera.angles,
      frame.lookX,
      frame.lookY,
      frame.moveX,
      frame.moveY,
      player.facing,
      dt,
    );

    // comandi del bonus: una sola pressione per campione; "usa" non fa nulla se un potere è attivo
    if (frame.bonusDir !== 0) scegli(collezione, frame.bonusDir);
    if (frame.bonusTipo >= 1 && frame.bonusTipo <= ORDINE_TIPI.length)
      scegliTipo(collezione, ORDINE_TIPI[frame.bonusTipo - 1]!);
    if (frame.bonusUsa) {
      const uso = usa(collezione, Math.random);
      if (uso.esito === 'occupato') hudCollezione.avviso('Aspetta che finisca!');
      else if (uso.esito === 'attivato')
        hudCollezione.avviso(
          uso.daSorpresa ? `Sorpresa: ${NOMI[uso.tipo]}!` : `${NOMI[uso.tipo]}!`,
        );
    }

    const stepped = consumeSteps(accumulator, dt);
    accumulator = stepped.accumulator;
    for (let i = 0; i < stepped.steps; i++) {
      // la trappola si muove prima del giocatore: il contatto vale anche a giocatore fermo
      simTime += FIXED_STEP;
      level.setMoverTime(simTime);
      tickInputGate(gate, Math.hypot(frame.moveX, frame.moveY), FIXED_STEP);
      const defeated = lives.phase === 'sconfitto';
      const frozen = defeated || inputBlocked(gate);
      stepInput.moveX = frozen ? 0 : frame.moveX;
      stepInput.moveY = frozen ? 0 : frame.moveY;
      stepInput.walk = !frozen && frame.walk;
      stepInput.crouch = !defeated && frame.crouch;
      stepInput.jump = !frozen && jumpLatch.value();
      solidiVicini(griglia, level.mobili, player.position, vicine);
      prima.x = player.position.x;
      prima.y = player.position.y;
      prima.z = player.position.z;
      const events = stepPlayer(
        player,
        stepInput,
        followCamera.angles.yaw,
        profile,
        vicine,
        FIXED_STEP,
        undefined,
        poteri,
      );
      jumpLatch.consume();
      if (poteri.discesa && player.grounded) poteri.discesa = false;
      // raccolta lungo lo spostamento del passo (vale anche passando veloci), prima di un eventuale rientro
      const n = raccogliLungo(sfere, prima, player.position, prese);
      for (let k = 0; k < n; k++) {
        raccogli(collezione, prese[k]!.tipo);
        sfereView.lampo(prese[k]!, tempo);
        hudCollezione.avviso(`${NOMI[prese[k]!.tipo]}!`);
      }
      tickSfere(sfere, FIXED_STEP, player.position);
      const finito = tickCollezione(collezione, FIXED_STEP);
      if (finito === 'turbo' || finito === 'salto' || finito === 'volo') armaRientro(rientro);
      if (finito === 'volo') poteri.discesa = !player.grounded;
      const att = collezione.attivo?.tipo;
      poteri.velocita = att === 'turbo' ? 2 : 1;
      poteri.salto = att === 'salto' ? 2 : 1;
      poteri.vola = att === 'volo';
      const indietro = aggiornaRientro(
        rientro,
        player,
        raggiungibile,
        att === 'turbo' || att === 'salto' || att === 'volo',
      );
      if (indietro) {
        teleport(player, indietro, level.solids);
        followCamera.snap();
      }
      const immune = att === 'immunita';
      for (const event of events) {
        if (event.type === 'colpito') {
          if (registerHit(lives, immune) === null) continue;
          const trap = solidById.get(event.hazardId);
          if (trap)
            applyKnockback(
              player,
              knockOrigin(origin, trap, level.motoOf(trap.id), player.position),
            );
        } else if (poteri.discesa) {
          // caduta nel vuoto durante la discesa dopo il volo: punto sicuro, nessuna vita persa
          poteri.discesa = false;
          rientraSenzaDanno(player, level.solids, gate);
          followCamera.snap();
        } else if (handleFall(player, lives, level.solids, gate, immune)) {
          // una vita in meno (anche l'ultima: la scritta compare sul punto sicuro)
          followCamera.snap();
        }
      }
      if (tickLives(lives, FIXED_STEP) === 'ripartenza') {
        // ripartenza: partenza, masso e spingibili al loro posto, trappola al tempo zero
        level.reset();
        interrompi(collezione);
        poteri.velocita = 1;
        poteri.salto = 1;
        poteri.vola = false;
        poteri.discesa = false;
        simTime = 0;
        teleport(player, level.start, level.solids);
        azzeraRientro(rientro, level.start);
        player.facing = Math.PI;
        armInputGate(gate);
        followCamera.snap();
      }
    }

    // dopo i passi (e un eventuale rientro) la lista segue la posizione di adesso: serve a vista e camera
    solidiVicini(griglia, level.mobili, player.position, vicine);
    hud.setLives(lives.vite);
    hud.setDefeat(lives.phase === 'sconfitto');
    hudCollezione.aggiorna(collezione, dt);
    salvaSeCambiata(archivio, collezione, contaSalvata);
    mappa.mostra(collezione.attivo?.tipo === 'mappa');
    mappa.aggiorna(player.position.x, player.position.z, player.facing, sfere);
    sfereView.aggiorna(sfere, tempo);
    view.setBlinkHidden(blinkHidden(lives.invuln));
    view.setAlone(collezione.attivo?.tipo === 'immunita');
    level.sync();
    view.update(player, vicine, dt);
    followCamera.update(player.position, vicine, dt, player.crouching);
    // camera vicinissima: il modello sfuma, mai la camera "dentro la testa" con il modello visibile
    view.setOpacity(modelOpacity(followCamera.currentDistance));

    // ostacoli tra camera e personaggio: sfumano
    const pp = player.position;
    const crouch = player.crouching;
    setPoint(coverTargets.head, pp, crouch ? 1.1 : 1.7);
    setPoint(coverTargets.chest, pp, crouch ? 0.6 : 0.9);
    setPoint(coverTargets.feet, pp, 0.1);
    occluders(camera.position, coverTargets, vicine, covering);
    fader.update(covering, dt);

    posTimer += dt;
    if (posTimer >= POS_INTERVAL) {
      posTimer = 0;
      writePos();
    }
    counter?.update(rawDt);
    tempo += dt;
    ambiente.update(tempo, camera.position);
    renderer.render(scene, camera);
  });
  loop.start();
}

start().catch((error: unknown) => {
  console.error(error);
  const app = document.getElementById('app');
  if (app) showError(app, 'Qualcosa è andato storto: impossibile avviare il gioco.');
});
