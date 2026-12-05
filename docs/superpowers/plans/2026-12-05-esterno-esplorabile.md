# Esterno esplorabile: piano di esecuzione

> **Per chi esegue:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (consigliata) oppure
> superpowers:executing-plans. Metodo del progetto: esegue Sonnet, rivede Opus. Un task = un branch = una PR;
> chi esegue **non fa il merge**, si ferma con la PR aperta. I passi usano le caselle `- [ ]`.

**Obiettivo:** dalla palestra si esce da tre cancelli e si esplora liberamente un territorio di circa 400 × 440 m
con foresta solida, cinque luoghi e confini naturali.

**Approccio:** tutto resta a scatole allineate agli assi. Una griglia spaziale dà a ogni frame le scatole vicine al
giocatore, e quella lista va alle funzioni di oggi senza cambiarne la firma. Suolo, foresta e confini sono
**generati in codice** da funzioni pure e deterministiche a partire da una sezione `esterno` di `level.json`;
i luoghi sono scatole ordinarie del livello.

**Stack:** Three.js ^0.186, TypeScript strict, Vite 8, Vitest 5.

**Specifica:** `docs/superpowers/specs/2026-12-05-esterno-esplorabile-design.md` (chi esegue legge il proprio
task e i paragrafi della specifica che il task cita).

## Vincoli generali

- Testi a schermo, commenti e commit in italiano. `npm run check` verde prima di ogni PR; `npm run build` e
  `npm run smoke` verdi. Rapporto finale di ogni task: massimo dieci righe.
- Budget tablet: niente ombre dinamiche, nebbia attiva (25–90 m, non si tocca), `devicePixelRatio` max 2,
  **nessuna allocazione per frame** nei percorsi caldi.
- La palestra non cambia comportamento: tutti i test esistenti restano verdi senza modificarli (salvo dove un
  task lo dice).
- Fuori dalla palestra non si perde mai una vita: nessun vuoto, nessun `pericolo`.
- Nessuna spesa Gemini, nessun asset nuovo: texture `erba`, `pietra`, `muro`.
- Mondo: limiti **x da −200 a 200, z da −280 a 160**. Palestra: x da −11 a 15, z da −92 a 10. Quota del suolo: 0.
- Misure dei personaggi (`characters.json`): raggio 0,35 m, alto 1,8 m, `STEP_HEIGHT` 0,35 m. Salto più basso:
  Golem 1,0 m. Salto più alto: Ninja 2,0 m.
- Id riservati alle scatole generate: sicurezza 9001–9004, suolo e letti d'acqua da 9100, confini da 20000,
  foresta da 100000. Le scatole di `level.json` restano sotto 9000.
- Ogni PR aggiorna `docs/STATO.md` (sezione "Fatto" e, se servono, fps e "Mai provati a mano").

## Punti da presidiare in revisione

Casi che la specifica implica ma non descrive; ciascuno ha il suo test nel task indicato.

1. **Lista dei vicini vecchia dopo uno spostamento improvviso** ("Riprova!", rientro da una caduta): il primo
   passo dopo il teletrasporto deve usare scatole ricalcolate attorno alla nuova posizione (Task 1).
2. **Livello senza `esterno`** (i livelli dei test, i livelli futuri): si comporta esattamente come oggi (Task 1).
3. **Dati sbagliati in `esterno`** (limiti che non contengono la palestra, sentiero con un punto solo, raggio
   negativo, acqua fuori dai limiti): errore chiaro in italiano da `validateLevel`, mai un mondo rotto (Task 1 e 4).
4. **Sacche senza uscita**: un punto dove si entra saltando giù e da cui il Golem non esce più (tra massi,
   gradoni, rive). Nessuna cella raggiungibile dalla partenza deve restare senza ritorno (Task 3 e 4).
5. **Correre di sbieco contro un tronco**: il personaggio scivola oltre, non si pianta sullo spigolo della
   scatola (Task 2).

---

## Passo 0 (Fabio, prima del Task 1)

- [ ] Misurare gli fps della palestra di oggi sul tablet (`?fps`) e annotarli in `docs/STATO.md`, "Prova sul
  tablet". È il riferimento della soglia del §5.8 della specifica: almeno 50 fps fuori dalle mura, oppure non
  più di 5 sotto questa misura.

## Mappa dei file

| File | Responsabilità | Task |
|---|---|---|
| `src/world/griglia.ts` (nuovo, puro) | griglia spaziale sulle scatole fisse | 1 |
| `src/world/esterno.ts` (nuovo, puro) | tipo `Esterno`, validazione, suolo, muri di sicurezza | 1, 3, 4 |
| `src/world/foresta.ts` (nuovo, puro) | disposizione di piante e rocce dentro il mondo e loro scatole | 2 |
| `src/world/confini.ts` (nuovo, puro) | parete di roccia, giungla fitta, riva del fiume: scatole e piante | 3 |
| `src/world/raggiungibile.ts` (nuovo, puro, usato solo dai test) | celle raggiungibili e ritorno | 3 |
| `src/world/vegetazione.ts` | resta la casa di `rng`, `Piantina`, `Rettangolo`; tabella `BASE_CHIOMA` | 2 |
| `src/world/ambiente.ts` | disegno: suolo, sentieri, zolle di piante, pareti, acque | 1–4 |
| `src/world/build-level.ts` | `LevelData.esterno`, scatole generate in `BuiltLevel` | 1–3 |
| `src/world/solids.ts`, `src/camera/follow-camera.ts` | contrassegno `sottile` | 2 |
| `src/main.ts` | lista dei vicini a ogni frame | 1 |
| `src/missions/palestra/level.json` | cancelli, soglie, sezione `esterno`, scatole dei luoghi | 1–4 |

---

## Task 1 — Griglia, suolo, cancelli (branch `esterno/suolo-cancelli`)

Risultato: si esce dai tre cancelli e si cammina su un prato vuoto fino ai limiti. Revisione Opus obbligatoria.

**File:** crea `src/world/griglia.ts`, `src/world/esterno.ts`, `tests/griglia.test.ts`, `tests/esterno.test.ts`;
modifica `src/world/build-level.ts`, `src/world/ambiente.ts`, `src/main.ts`, `src/missions/palestra/level.json`,
`tests/palestra-percorsi.test.ts` (solo aggiunte).

**Interfacce prodotte**

```ts
// griglia.ts
export interface Griglia {
  /** Riempie `out` con le scatole fisse entro `raggio` da (x, z), nell'ordine della lista d'origine. */
  vicini(x: number, z: number, raggio: number, out: Solid[]): Solid[];
}
export function createGriglia(fissi: readonly Solid[], cella?: number): Griglia; // cella predefinita 8 m

// esterno.ts
export interface Punto { x: number; z: number }
export interface Radura extends Punto { raggio: number }
export interface Acqua { nome: string; rettangoli: Rettangolo[] } // usata dal Task 3 (fiume) e 4
export interface Esterno {
  limiti: Rettangolo;
  /** Rettangoli della palestra (sala e corridoio): lì non si genera né suolo né foresta. */
  impronta: Rettangolo[];
  seme: number;
  alberi: number;
  rocce: number;
  radure: Radura[];
  sentieri: Punto[][];
  acque: Acqua[];
}
export function validateEsterno(raw: unknown, partenza: Vec3): Esterno;
/** Rettangoli che coprono `limiti` tranne i `buchi`, senza sovrapporsi. */
export function rettangoliSuolo(limiti: Rettangolo, buchi: readonly Rettangolo[]): Rettangolo[];
/** Lastre del suolo (spesse 1 m, cima a quota 0), id da 9100. */
export function solidiSuolo(e: Esterno): Solid[];
/** Quattro scatole invisibili spesse 2 m appena fuori dai limiti, da y −1 a y 12, id 9001–9004. */
export function muriDiSicurezza(limiti: Rettangolo): Solid[];

// build-level.ts
export interface LevelData { partenza: Vec3; scatole: LevelBox[]; esterno?: Esterno }
export interface BuiltLevel { /* come oggi, più: */ fissi: Solid[]; mobili: Solid[] }
/** Rettangolo della palestra: racchiude `esterno.impronta` se c'è, altrimenti tutte le scatole. */
export function improntaPalestra(level: LevelData): Rettangolo;
```

`BuiltLevel.solids` resta la lista completa (scatole del livello, poi suolo, poi sicurezza). `fissi` sono i
`kind === 'fisso'`, `mobili` tutti gli altri.

**Dati in `level.json`**

- Cancelli (specifica §5.3): apertura di 4 m, architrave da y 3,5 a y 6. `recinto retro` (id 18) e
  `recinto fondo` (id 19): apertura x da −2 a 2. `recinto ovest` (id 17): apertura z da −17 a −13. Ogni muro
  diventa due pezzi più l'architrave (l'id originale resta al primo pezzo, gli altri prendono id nuovi).
- Soglie: sotto ogni apertura una scatola `pietra` spessa 1 m con la cima a quota 0, che copre lo spessore del
  muro, così non c'è vuoto tra lastra e suolo.
- `esterno`: `limiti` −200/200/−280/160; `impronta` [sala −11..11 × −92..10, corridoio 11..15 × −74..−36];
  `seme` 20261205; `alberi` 3500; `rocce` 700; `radure`, `sentieri`, `acque` vuoti (li riempie il Task 2 e 4).

**Passi**

- [ ] **1. Test della griglia** (`tests/griglia.test.ts`), devono fallire:
  - `vicini restituisce tutte e sole le scatole che toccano il cerchio`: 500 scatole casuali (seme fisso), 50
    punti; confronto con la scansione completa.
  - `l'ordine è quello della lista d'origine`.
  - `una scatola enorme (400 × 440 m) compare una volta sola`.
  - `non alloca: riusa out` (stesso array, `length` aggiornata).
  - `moveBody dà lo stesso risultato con vicini e con la lista completa`: i percorsi di Golden e Ninja di
    `palestra-percorsi.test.ts`, passo per passo, posizione identica (`toEqual`).
- [ ] **2. Implementare `griglia.ts`**: celle con indici in ordine; deduplica con un timbro per scatola;
  ordinamento degli indici su un buffer riusato. Test verdi. Commit.
- [ ] **3. Test di `esterno.ts`** (`tests/esterno.test.ts`), devono fallire:
  - `rettangoliSuolo copre tutto tranne i buchi`: campione ogni 1 m sui limiti veri, con i due rettangoli
    dell'impronta come buchi; ogni punto fuori dai buchi sta in esattamente un rettangolo, nessuno dentro.
  - `muriDiSicurezza chiude i quattro lati` (id 9001–9004, alti fino a y 12).
  - `validateEsterno`: rifiuta con messaggio in italiano limiti che non contengono l'impronta, impronta che
    non contiene la partenza, sentiero con meno di due punti, raggio di radura ≤ 0, `alberi` o `rocce`
    negativi, rettangolo d'acqua fuori dai limiti (`toThrow(/limiti/)`, `/sentiero/`, `/radura/`…).
  - `un livello senza esterno si costruisce come oggi`: `validateLevel(base()).esterno` è `undefined` e
    `toSolids` restituisce le stesse scatole di prima.
- [ ] **4. Implementare `esterno.ts`** e agganciarlo a `validateLevel` (`root.esterno` facoltativo) e a
  `buildLevel` (suolo e sicurezza aggiunti a `solids`; nessuna mesh per la sicurezza). Test verdi. Commit.
- [ ] **5. Cancelli, soglie e sezione `esterno` in `level.json`.** Test nuovi in `palestra-percorsi.test.ts`:
  - `golden esce e rientra da ciascun cancello` (retro: da (0,0,0) a (0,0,20) e ritorno; ovest: da (−5,0,−15) a
    (−25,0,−15) e ritorno; fondo: da (0,0,−88) a (0,0,−105) e ritorno), senza eventi `caduto`.
  - `nessun vuoto nel suolo`: `groundBelow` vale 0 su un campione ogni 2 m dei limiti, fuori dall'impronta.
  - `il ninja non supera i limiti`: corsa e salti per 10 s verso l'esterno da quattro punti a 5 m da ciascun
    lato; resta dentro i limiti.
  Tutti i test vecchi verdi. Commit.
- [ ] **6. Disegno** (`ambiente.ts`): `createAmbiente(level: LevelData)`. Suolo: una mesh sola dai
  `rettangoliSuolo`, texture `erba` con UV di mondo. Piano finto solo oltre i limiti, a quota −0,02. Acqua e
  fondale dei fossati su `improntaPalestra`. Le piante di oggi restano dove sono fino al Task 2.
- [ ] **7. Vicini in `main.ts`**: `griglia = createGriglia(level.fissi)`. A **ogni passo fisso**, prima di
  `stepPlayer`: `vicini` attorno al giocatore con raggio 16 m, poi in coda i `mobili`. La stessa lista va a
  `stepPlayer`, `view.update`, `followCamera.update`, `occluders`. `handleFall` e `teleport` continuano a
  ricevere `level.solids` intera. Test (punto 1 della revisione) in `tests/griglia.test.ts`:
  `dopo un teletrasporto il passo successivo vede le scatole del posto nuovo`: estrarre da `main.ts` una
  funzione pura `solidiVicini(griglia, mobili, p, out)` e provarla con due posizioni a 150 m.
- [ ] **8. Verifica**: `npm run check`, `npm run build`, `npm run smoke`. A mano con `npm run dev`: uscire dai
  tre cancelli, camminare fino a un limite, "Riprova!" da lontano. Aggiornare `docs/STATO.md`. PR.

---

## Task 2 — Foresta solida (branch `esterno/foresta`)

Risultato: alberi e rocce contro cui si sbatte, radure e sentieri liberi, zolle per il disegno.

**File:** crea `src/world/foresta.ts`, `tests/foresta.test.ts`; modifica `src/world/vegetazione.ts`,
`src/world/solids.ts`, `src/camera/follow-camera.ts`, `src/world/build-level.ts`, `src/world/ambiente.ts`,
`src/missions/palestra/level.json`, `tests/camera.test.ts`, `tests/palestra-percorsi.test.ts`.

**Consuma:** `Esterno`, `Griglia`, `BuiltLevel.fissi` (Task 1).

**Interfacce prodotte**

```ts
// solids.ts
export interface Solid { /* come oggi, più: */ sottile?: true } // la camera e gli occlusori lo ignorano

// vegetazione.ts — frazione dell'altezza a cui comincia la chioma, per forma
export const BASE_CHIOMA: Readonly<Record<string, number>>; // albero0 0.45, albero1 0.30, albero2 0.55, palma0 0.70, palma1 0.70

// foresta.ts
export const QUOTA_MIN_CHIOMA = 5;      // m: sotto non scende nessuna chioma dentro il mondo
export const DISTANZA_MIN_TRONCHI = 2;  // m liberi tra due tronchi
export const ALTEZZA_MAX_ROCCIA = 1;    // m
/** Piante e rocce dentro i limiti. `vietati`: ingombri (x, z) delle scatole dei luoghi. */
export function disponiForesta(e: Esterno, vietati: readonly Rettangolo[]): Piantina[];
/** Una scatola per pianta, id da 100000; tronchi con `sottile: true`. */
export function solidiForesta(piante: readonly Piantina[]): Solid[];
/** Chiave della zolla di (x, z): zolle di 60 m. */
export function zollaDi(x: number, z: number): string;
```

**Regole di `disponiForesta`** (specifica §5.4): mai nell'impronta né a meno di 3 m da essa; mai nelle radure;
mai a meno di 2,5 m dall'asse di un sentiero (sentiero largo 3 m più 1 m libero per lato); mai nei `vietati`
allargati di 2 m; mai nei rettangoli d'acqua; almeno `DISTANZA_MIN_TRONCHI` tra le scatole di due piante.
Densità variabile con un rumore a bassa frequenza derivato dal seme (zone fitte, rade, radure spontanee).
Dentro il mondo niente `albero1` (il cono); altezza di ogni pianta ≥ `QUOTA_MIN_CHIOMA / BASE_CHIOMA[forma]`,
fino a 14 m. Rocce: diametro 0,8–1,6 m, alte al massimo 1 m.

**Scatole:** albero e palma: quadrato di lato `max(0,6, 0,08 × altezza)` centrato sul tronco, alto quanto la
pianta, `sottile`. Roccia: quadrato di lato 0,7 × diametro, alto quanto la parte visibile, non `sottile`.

**Dati:** in `esterno` si riempiono `radure` e `sentieri`, già con i posti dei luoghi del Task 4:

| Radura | centro (x, z) | raggio |
|---|---|---|
| partenza | (0, 45) | 15 |
| laghetto | (−120, −40) | 22 |
| collina | (120, −60) | 24 |
| rovine | (0, −200) | 20 |
| campo di massi | (130, −200) | 22 |

Sentieri: (0,10)→(0,45)→(0,80)→(0,135); (−11,−15)→(−60,−25)→(−100,−40); (0,−92)→(0,−180);
(20,−200)→(110,−200); (130,−178)→(125,−84); (100,−50)→(40,20)→(12,45).

**Passi**

- [ ] **1. Test** (`tests/foresta.test.ts`), devono fallire:
  - `è deterministica` (due chiamate, `toEqual`).
  - `mette circa il numero chiesto` (almeno il 90% di `alberi` e di `rocce`).
  - `rispetta ogni zona vietata` (un `it` per regola, sui dati veri di `level.json`).
  - `tra due tronchi restano almeno 2 m`.
  - `nessuna chioma sotto i 5 m`: `altezza × BASE_CHIOMA[forma] ≥ 5` per ogni albero e palma.
  - `nessuna roccia più alta di 1 m` e `nessun albero1 dentro i limiti`.
  - `solidiForesta`: id unici da 100000, tronchi `sottile`, rocce no.
  - Punto 5 della revisione, `di sbieco contro un tronco si scivola oltre`: Golden corre in diagonale per 3 s
    contro un tronco di lato 1 m sfalsato di 0,3 m; alla fine ha superato il tronco di almeno 2 m.
- [ ] **2. Implementare `foresta.ts` e `BASE_CHIOMA`.** Test verdi. Commit.
- [ ] **3. `sottile`**: `follow-camera.ts` (raggi della camera e `occluders`) salta le scatole `sottile`.
  Test in `tests/camera.test.ts`: `un tronco sottile non accorcia la camera e non è un occlusore`; `una roccia
  normale sì`. Commit.
- [ ] **4. `buildLevel`** aggiunge `solidiForesta` a `solids` e `fissi` quando c'è `esterno`. Test in
  `palestra-percorsi.test.ts`: `golden percorre ogni sentiero da capo a fondo senza bloccarsi`. Commit.
- [ ] **5. Disegno** (`ambiente.ts`): un `InstancedMesh` per zolla e forma; a ogni frame le zolle il cui centro
  dista dalla camera più di 90 m più mezza diagonale diventano invisibili (nessuna allocazione). Sentieri:
  strisce piatte a quota 0,02 con tinta chiara. La fascia di piante solo visive passa oltre i limiti (40 m).
  Togliere la vecchia `disponiVegetazione` attorno al perimetro se non serve più (e i suoi test).
- [ ] **6. Verifica**: `npm run check`, build, smoke. A mano: girare nella foresta, guardare con `?fps` e
  annotare nel rapporto `renderer.info.render.calls` e i triangoli in tre punti (radura, bosco fitto, davanti
  a un cancello). Controllare a schermo che le zolle che spariscono oltre la nebbia non si notino contro
  l'orizzonte dipinto; se si notano, dirlo nel rapporto. Aggiornare `docs/STATO.md`. PR.

---

## Task 3 — Confini naturali (branch `esterno/confini`)

Risultato: parete di roccia a nord e a est, giungla impenetrabile a ovest, grande fiume a sud (specifica §5.6).
I muri di sicurezza non si toccano più. Revisione Opus obbligatoria.

**File:** crea `src/world/confini.ts`, `src/world/raggiungibile.ts`, `tests/confini.test.ts`; modifica
`src/world/esterno.ts`, `src/world/build-level.ts`, `src/world/ambiente.ts`, `src/missions/palestra/level.json`.

**Consuma:** `Esterno`, `rng`, `Piantina`, `solidiForesta`, `disponiForesta`.

**Interfacce prodotte**

```ts
// confini.ts
export interface Confini {
  /** Parete, massi, tronchi caduti, massi del fiume: id da 20000. */
  solidi: Solid[];
  /** Alberi della giungla fitta (hanno scatola, come la foresta) e piante solo visive oltre i confini. */
  piante: Piantina[];
  visive: Piantina[];
  /** Zone (x, z) che la foresta deve lasciare libere. */
  occupato: Rettangolo[];
}
export function generaConfini(e: Esterno): Confini;
/** Rientro del confine dal limite, in metri (10–25), lungo un lato: costante a tratti di 8–30 m. */
export function profiloRientro(seme: number, lunghezza: number): { da: number; a: number; rientro: number }[];

// raggiungibile.ts — griglia di celle da 0,5 m; si sale di al più `salto`, si scende di quanto si vuole
export function celleSenzaRitorno(solids: readonly Solid[], limiti: Rettangolo, partenza: Vec3, salto: number): Punto[];
```

**Forma dei confini**

- **Parete (nord, z = −280; est, x = 200).** Per ogni tratto del profilo: gradone con cima a 0,8 m profondo 2 m,
  gradone con cima a 1,6 m profondo 2 m, in un tratto su tre un terzo gradone a 2,4 m, poi la parete piena fino
  a un'altezza tra 10 e 15 m, che arriva fino al limite. Massi ai piedi (scatole da 1 a 2 m). Disegno: geometrie
  unite per zolla, texture `pietra` con UV di mondo.
- **Giungla (ovest, x = −200).** Nei 20 m prima del confine la foresta si infittisce; sull'ultima linea (il
  profilo) i tronchi stanno a meno di 0,5 m l'uno dall'altro, con massi e tronchi caduti nei varchi. Qui la
  regola dei 5 m per le chiome non vale e `albero1` è ammesso.
- **Fiume (sud, z = 160).** Riva lungo il profilo. Poi 4–6 m di acqua bassa: letto con cima a −0,3 m (voce in
  `esterno.acque`, che fa il buco nel suolo). Poi una fila senza varchi di massi con cima ad almeno 3,5 m sul
  letto, e canneti solo visivi. Oltre: piano d'acqua largo almeno 40 m e riva opposta con piante solo visive.
- **Angoli:** negli ultimi 30 m di ogni lato il confine sfuma in quello vicino (la parete scende a gradoni
  verso il fiume, la giungla sale sui primi gradoni).
- `solidiSuolo` e `rettangoliSuolo` tengono conto delle acque: buco nel suolo, letto a −0,3 m (id da 9100).

**Passi**

- [ ] **1. Test** (`tests/confini.test.ts`), devono fallire:
  - `profiloRientro`: deterministico, rientri tra 10 e 25 m, nessun tratto più lungo di 30 m, copre tutta la
    lunghezza.
  - `la parete non ha varchi`: lungo nord ed est, ogni 0,5 m, c'è una scatola con cima ≥ 10 m prima del limite.
  - `le alzate oltre i gradoni superano i 3 m` e `i gradoni bassi hanno alzate di 0,8 m`.
  - `la giungla non ha varchi più larghi di 0,5 m` lungo il profilo ovest.
  - `i massi del fiume non hanno varchi e superano di 3,5 m il letto`.
  - `nessuno arriva ai muri di sicurezza`: Ninja, corsa e salti continui per 15 s verso l'esterno da un punto
    ogni 20 m lungo i quattro lati (partendo 30 m dentro); resta ad almeno 2 m dai limiti.
  - `il golem entra ed esce dall'acqua bassa del fiume camminando`.
  - Punto 4 della revisione, `nessuna sacca senza uscita lungo i confini`: `celleSenzaRitorno(..., salto 1.0)`
    è vuoto nella fascia di 40 m lungo i quattro lati.
  - `raggiungibile.ts` ha i suoi test su tre mondi minuscoli (buca profonda 1,5 m: una cella senza ritorno;
    buca da 0,8 m: nessuna; piattaforma alta 3 m: non raggiunta, quindi nessuna).
- [ ] **2. Implementare `raggiungibile.ts`**, poi `confini.ts` un lato alla volta (parete, giungla, fiume,
  angoli), con un commit per lato.
- [ ] **3. `buildLevel`**: aggiunge `generaConfini(e).solidi` e le scatole delle sue `piante`; `disponiForesta`
  riceve `occupato` tra i vietati. I test del Task 1 e 2 restano verdi.
- [ ] **4. Disegno**: pareti e massi uniti per zolla (stessa regola di visibilità delle piante), piano d'acqua
  del fiume con il materiale animato dei fossati, canneti e piante `visive`. Spalle alla parete il personaggio
  deve restare visibile: provare a mano e, se resta nascosto, far alzare la camera (annotare la scelta).
- [ ] **5. Verifica**: `npm run check`, build, smoke. A mano: toccare i tre tipi di confine, salire sui gradoni
  bassi, entrare nell'acqua del fiume, guardare gli angoli; fps e draw call nel rapporto. `docs/STATO.md`. PR.

---

## Task 4 — Luoghi (branch `esterno/luoghi`)

Risultato: laghetto, ruscello con il guado, collina a terrazze, rovine, campo di massi (specifica §5.5).

**File:** modifica `src/missions/palestra/level.json`, `src/world/ambiente.ts`; crea `tests/luoghi.test.ts`.
Le scatole dei luoghi si scrivono con uno script usa e getta (non va nel repository) e si incollano in
`level.json` con id da 200 in su.

**Consuma:** `Esterno.acque`, `celleSenzaRitorno`, la funzione `run` dei test dei percorsi (spostarla in
`tests/aiuti-percorsi.ts` e importarla dai due file).

**Misure**

- **Laghetto**, centro (−120, −40): `acque` 20 × 14 m; piano d'acqua a −0,1 m; quattro massi in `pietra` sulla riva.
- **Ruscello**: `acque` a tratti dritti larghi 5 m: da (−150, 85) a (150, 85) con due scarti di 10 m, poi verso
  sud lungo x = 150 fino al fiume. Guado in (0, 85): tre pietre piatte in `pietra` (1,2 × 1,2 m, cima a quota 0)
  a 1,6 m l'una dall'altra.
- **Collina**, centro (120, −60), in `pietra`: gradoni con cime a 0,8 / 1,6 / 2,4 / 3,2 / 4,0 / 4,8 m, ciascuno
  largo almeno 1,5 m per lato, cima di 6 × 6 m. Sul lato sud una scalinata larga 3 m con alzate di 0,3 m e
  pedate di 0,6 m, da quota 0 alla cima.
- **Rovine**, centro (0, −200): platea `pietra` 20 × 20 m alta 0,1 m; sei colonne 1 × 1 m alte 1, 2, 3, 4, 2,5 e
  0,6 m; quattro muretti alti 0,3–0,8 m; un arco (due pilastri 1 × 1 × 3,5 m a 3 m di distanza, architrave sopra);
  due muri `muro` alti 3 m e lunghi 6 m.
- **Campo di massi**, centro (130, −200): venti scatole `pietra` alte da 1 a 3 m, lato 1,5–3 m, a gruppi; nel
  gruppo centrale una salita 0,8 / 1,6 / 2,4 / 3,0 m. Tra due massi o meno di 0,3 m o più di 1,2 m (mai una
  fessura in cui incastrarsi).

**Passi**

- [ ] **1. Test** (`tests/luoghi.test.ts`), devono fallire:
  - `il golem arriva in cima alla collina dalla scalinata senza saltare` (`maxY` ≥ 4,8, nessun salto premuto).
  - `il golem arriva in cima alla collina dai gradoni da 0,8 m`.
  - `il golem attraversa il laghetto e il ruscello camminando` e `passa il guado sulle pietre`.
  - `il golem passa sotto l'arco delle rovine in piedi`.
  - `il golem sale sul masso più alto del campo di massi`.
  - `nessun luogo fa perdere vite`: nessuna scatola `pericolo` fuori dall'impronta; nessun evento `caduto` nei
    percorsi sopra.
  - `nessuna pianta dentro un luogo` (ingombri delle scatole dei luoghi contro `disponiForesta`).
  - Punto 4 della revisione, `nessuna sacca senza uscita`: `celleSenzaRitorno` su tutto il mondo con salto 1,0
    è vuoto.
  - Punto 3 della revisione: `validateLevel` rifiuta un'acqua che tocca l'impronta della palestra.
- [ ] **2. Scatole e acque in `level.json`**, un luogo alla volta, un commit per luogo; test verdi.
- [ ] **3. Disegno**: piani d'acqua di laghetto e ruscello (stesso materiale animato), a −0,1 m.
- [ ] **4. Verifica**: `npm run check`, build, smoke. A mano: giro dei cinque luoghi con Golem e Ninja, fps nel
  rapporto. `docs/STATO.md`: fatto, fps, e nella lista "Mai provati a mano" ciò che resta per il tablet. PR.

---

## Dopo i quattro task

- Revisione Opus dell'insieme (camera, griglia, sacche, prestazioni).
- Fabio e Filippo: giro completo su computer e tablet; fps contro la soglia del passo 0. Se sotto soglia: prima
  meno piante (`esterno.alberi`), poi chiome con meno triangoli.
