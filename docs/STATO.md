# Stato del progetto

**Fase corrente:** 1 — Muoversi, codice completo; mancano la prova sul tablet e il momento per Filippo
(piano: `docs/superpowers/plans/2026-11-11-fase-1-muoversi.md`, epic: issue #6).

**Indirizzo pubblico:** https://fabio-ff.github.io/avventura-sopravvivenza/

## Fatto
- Specifica e piano della fase 0.
- Task 1 e Task 2 mergiati (PR #2 e #4): impalcatura, CI, deploy; Golden in idle, segnaposto, contatore fps.
- GitHub Pages attivo (sorgente GitHub Actions), deploy automatico a ogni merge su `main`.
- Revisione Opus di fine fase: nessun bloccante. Correzioni mergiate (PR #5): antialias solo sotto pixel ratio 2,
  fps dal delta reale, ripiego sul segnaposto in caso di errore, messaggio a contesto WebGL perso, test del
  model-cache, smoke in CI anche con `BASE_PATH`, favicon a tema avventura.

- Fase 1, Task 1 e 2 mergiati (PR #8 e #7): collisioni cilindro contro scatole, controller, profili dei cinque
  personaggi; comandi tastiera, gamepad e touch. PR #8 rivista da Opus e corretta (masso alzato a 1,5 m).
- Fase 1, Task 3 mergiato (PR #9): palestra giocabile, camera che segue, vista del giocatore. Rivista da Opus e
  corretta. Dopo la prova di Fabio (tastiera e trackpad): tasti di camera Q/E/R/F, ostacoli che coprono il
  personaggio diventano trasparenti, camera a 4,5 m e 25°. Misure cambiate: recinzione 6 m, muro alto 4 m,
  muro del varco 3,6 m.

- Fase 1, Task 3b e 3c mergiati (PR #10 e #11): Titano elettrico giocabile con il modello Tripo; menu iniziale
  di scelta del personaggio (senza `?pg=` o con `pg` sconosciuto), pulsante "Personaggi" in gioco.

- Fase 1, Task 4 mergiato (PR #12): vite, cuori, trappola mobile, "Riprova!".
- Revisione Opus di fine fase 1: due bloccanti (camera dentro il personaggio sotto l'architrave e spalle al muro;
  vite perse a raffica rientrando dal fossato) e alcuni minori, corretti in PR #13. Spalle al muro la camera resta
  a 4,5 m oltre il muro, che diventa trasparente. 201 test.

- Ninja e Mago con i modelli Tripo veri (PR #14, scheletro Mixamo, clip complete; il Ninja ha anche camminata e
  accovacciato). Bastone del Mago attaccato alla mano e ritratto nuovo nel menu (PR #15). Il bastone originale
  (55 MB) è stato ridotto con `npx @gltf-transform/cli` (weld, simplify, resize 512): 4.898 triangoli, 554 KB.

- Ambientazione da giungla nella palestra (PR #16): orizzonte dipinto con tempio e colline, texture di erba,
  pietra e muro (campo `materiale` in `level.json`), acqua nei fossati, alberi e rocce generati in codice.
  Lo smoke esegue i due tocchi su "Personaggi" in una sola chiamata (PR #17): il rendering software della CI
  è lento con la scena nuova.

- Esterno esplorabile, Task 1 (branch `esterno/suolo-cancelli`): griglia spaziale sulle scatole fisse (lista dei
  vicini a 16 m a ogni passo, mobili sempre in coda), suolo solido a quota 0 fino ai limiti (x -200..200,
  z -280..160), muri di sicurezza invisibili, tre cancelli da 4 m con architrave e soglia (retro, ovest, fondo).
  Le piante decorative attorno alla palestra restano com'erano (provvisorie fino al Task 2) e ora stanno sul
  suolo vero. Mai provato a mano: uscire dai cancelli, camminare fino a un limite, "Riprova!" da lontano,
  l'aspetto del prato e il piano finto oltre i limiti a schermo.

- Esterno esplorabile, Task 2 (branch `esterno/foresta`): foresta solida. 3.500 tra alberi e palme e 700 rocce
  (seme del livello, densità variabile con un rumore a bassa frequenza), una scatola di collisione per pianta
  (tronchi `sottile`: la camera e gli occlusori li ignorano; rocce alte al massimo 1 m). Radure e sentieri
  in `level.json` (già con i posti dei luoghi del Task 4), tronchi a 2 m l'uno dall'altro, nessuna chioma sotto
  i 5 m. Disegno a zolle di 60 m (un InstancedMesh per zolla e forma, spente oltre 90 m più mezza diagonale),
  sentieri come strisce chiare a quota 0,02, fascia di piante solo visive oltre i limiti (40 m). Il disegno
  delle piante sta in `src/world/piante-mesh.ts`. Misure in Chromium headless con rendering software
  (`renderer.info.render`): partenza (radura) 78 chiamate / 90.574 triangoli; bosco fitto (165, -245)
  39 / 61.554; davanti al cancello (0, 14) 84 / 103.370; radura del laghetto 49 / 106.122. Sul tablet non
  misurato. Mai provato a mano: girare nella foresta con tastiera e touch, se le zolle che spariscono oltre
  la nebbia si notano contro l'orizzonte dipinto (negli screenshot fermi non si vede nulla, in movimento non
  verificato), sensazione dei tronchi larghi (fino a 1,1 m) e delle rocce.

- Esterno esplorabile, Task 3 (branch `esterno/confini`): confini naturali (`src/world/confini.ts`, disegno in
  `confini-mesh.ts`). Nord ed est: parete di roccia a tratti di 8-30 m con rientro 10-25 m, gradoni da 0,8 m (due,
  tre in un tratto su tre), parete piena alta 10-15 m fino al limite, massi e qualche albero ai piedi, piante visive
  in cima; negli angoli con l'altra parete e con il fiume la parete è piena (senza gradoni), verso il fiume scende
  ma resta sopra i 10 m. Ovest: giungla, linea di tronchi a meno di 0,5 m con massi nei varchi, tronchi caduti,
  foresta fitta nei 20 m prima, giungla visiva dietro; a nord-ovest alberi sul primo gradone. Sud: fiume con riva
  lungo il profilo (il sentiero a (0, 135) finisce sulla riva), 4-6 m di acqua bassa (letto a -0,3 m, nelle `acque`
  del livello: `validateEsterno` aggiunge la voce "fiume", `solidiSuolo` fa il buco e il letto), fila senza varchi
  di massi alti almeno 3,5 m sul letto, canneti e riva opposta solo visivi, piano d'acqua fino a 50 m oltre il
  limite. `Piantina` ha una `quota` facoltativa. `src/world/raggiungibile.ts`: `celleSenzaRitorno` (salto 1,0 m,
  su tutto il mondo in circa 25 ms): trovò nicchie chiuse negli angoli con altri semi, ora sistemate. Scelta di
  camera: spalle alla parete il personaggio resta visibile con la camera che c'è già (si accorcia e si alza), nessuna
  modifica. Misure in Chromium headless con rendering software (`renderer.info.render`, chiamate / triangoli):
  davanti alla parete nord 21 / 37.476; est 24 / 43.316; sud (cancello fondo, riva) 42 / 73.866; in acqua 39 /
  56.710; giungla a ovest 29-38 / 122.804-156.684 (il punto più pesante, da guardare sul tablet); angoli:
  nord-est 25 / 43.116, nord-ovest 30 / 78.268, sud-est 36 / 56.980, sud-ovest 43 / 95.608; spalle alla parete
  76 / 120.380. Sul tablet non misurato. Mai provato a mano: toccare i tre tipi di confine con i comandi veri, salire
  sui gradoni bassi, entrare nell'acqua, l'aspetto dei massi del fiume (scatole con la texture `pietra`: da vicino
  sembrano un muro a blocchi), se la giungla sembra impenetrabile in movimento, fps sul tablet vicino alla giungla.

- Esterno esplorabile, Task 4 (branch `esterno/luoghi`): i cinque luoghi, scatole in `level.json` (id da 200) e acque
  in `esterno.acque`. Laghetto in (-120, -40) 20 x 14 m con quattro massi; ruscello largo 5 m a tratti dritti con due
  scarti di 10 m (da (-150, 85) a (150, 85), poi a sud lungo x = 150 fino al fiume) e guado di tre pietre in x = 0;
  collina in (120, -60) con sei gradoni da 0,8 m (cima 6 x 6 m, anelli di 1,5 m) e scalinata incassata larga 3 m
  (16 alzate da 0,3 m, pedate da 0,6 m, da z = -49,5) che taglia i gradoni; rovine in (0, -200) con platea 20 x 20 x
  0,1 m (id 299), sei colonne, quattro muretti, un arco e due muri; campo di massi in (130, -200) con venti scatole
  (quattro di salita 0,8 / 1,6 / 2,4 / 3,0 m e sedici massi 1,0-2,8 m, tra due massi 0 o più di 1,3 m).
  `validateEsterno` rifiuta un'acqua che tocca l'impronta. Disegno: laghetto e ruscello hanno un solo piano a -0,1 m
  con il materiale animato del fiume. Gradoni (cima d'erba), massi e pietre del guado hanno il campo `forma` in
  `level.json` (`roccia` / `collina`): roccia a facce piatte come i confini (`creaLuoghiMesh` in `confini-mesh.ts`),
  cima piatta alla quota della scatola, lati rientranti fino a 0,2 m, nessuna fessura dove due scatole si toccano; le
  collisioni restano le scatole. Rovine e scalinata restano in muratura (`pietra` / `muro`). La striscia dei sentieri
  non si disegna dove passa nell'acqua. Il test "nessun vuoto nel suolo" è stato generalizzato: terraferma >= 0,
  acqua >= -0,3, mai sotto -0,3 (decisione del controllore, non ancora approvata da Fabio). `celleSenzaRitorno` su
  tutto il mondo: vuoto. Misure in Chromium headless con rendering software (chiamate / triangoli, camera verso il
  luogo): laghetto 54 / 158.120; guado 43 / 100.914; ruscello a ovest 40 / 91.986; collina da sud 85 / 143.188;
  collina da est 116 / 158.716 (massimo); rovine 79 / 128.008; sotto l'arco 66 / 91.504; campo di massi 54 / 98.548.
  fps non misurati, tablet non misurato. Mai provato a mano: giro dei cinque luoghi con Golem e Ninja con tastiera e
  touch, salti sui gradoni da 0,8 m e sulla salita del campo di massi con i comandi veri, entrare nell'acqua bassa,
  camera sotto l'arco e nella scalinata incassata (pareti fino a 1,5 m), l'aspetto da vicino della roccia dei luoghi
  (negli screenshot fermi i colori dei lati sono spenti), fps sul tablet (laghetto e collina da est sono i punti pesanti).
- Esterno esplorabile, Task 4, scelta di camera sulla roccia: le scatole senza una mesh che possa sfumare (confini,
  rocce della foresta, scatole con `forma`) portano `opaco` su `Solid`. Con le spalle a una di esse, se nessuna
  inclinazione arriva a `MIN_DISTANCE`, la camera non resta più dietro: si mette davanti, all'inclinazione che dà più
  spazio (di norma la più alta), a distanza accorciata ma mai sotto 0,8 m. Se il personaggio è a meno di 0,8 m dalla
  parete la camera finisce dentro la roccia (le facce viste da dentro non si disegnano: il personaggio si vede). I muri
  della palestra, che sfumano, si comportano come prima. Disegno delle rocce: la distanza di spegnimento ora conta il
  raggio vero del gruppo, non solo la zolla. `validateEsterno` rifiuta più di 20000 tra alberi e rocce e un'acqua
  chiamata "fiume". Gli fps sul tablet restano da misurare.
- Bonus, Task 1 (solo logica, nulla a schermo): `src/bonus/` con tipi, collezione (raccogli, scegli, usa un
  potere alla volta, sorpresa con `rng` passato da fuori, tick, interrompi), sfere (raccolta lungo il segmento
  percorso, ricomparsa a 90 s solo con il giocatore oltre 2 m) e `generaSfere` (40 dal seme, almeno 3 entro 30 m
  dalla partenza, 20 m l'una dall'altra, celle raggiungibili con salto 1,0 m in radure, sentieri o tetti, 0,6 m dai
  fianchi). `raggiungibile.ts` ha `celleRaggiungibiliQuota` e `insiemeCelle`; `level.json` accetta `bonus` fissi
  (validati; una fissa fuori dalle celle raggiungibili fa fallire `generaSfere`). Mai provato a mano: niente,
  ancora non si vede nulla.
- Bonus, Task 2 (branch `bonus/collezione`): sfere nel mondo (`SfereView`: una sfera emissiva per tipo, alone
  additivo in un solo `Points`, lampo alla raccolta, nessuna luce vera), collezione in alto a destra sotto il
  pulsante "Personaggi" (`HudCollezione`: sei caselle, scelta col bordo, "?" sulla sorpresa, barra del potere che
  lampeggia negli ultimi 5 s, avviso di 1,5 s), comandi: tastiera `Z` / `1`-`6` / `X`, gamepad LB RB Y, touch "Usa";
  tutti a fronte di salita (un solo campione). `?bonus=tutti` parte con un bonus per tipo. In `main.ts` si raccoglie
  lungo lo spostamento di ogni passo; "Riprova!" interrompe il potere. L'uso fa partire solo barra e avviso (gli
  effetti sono nei Task 3 e 4). Correzione al Task 1: i tetti candidati sono solo scatole `fisso` e le sfere stanno
  ad almeno 2 m da un masso spingibile. Visto in uno screenshot Chromium headless (rendering software): sfere,
  collezione, barra e avviso. Mai provato a mano: raccolta camminando, lampo e alone in movimento, tocco sulle
  caselle e pulsante "Usa" su tablet, fps con le sfere, LB/RB/Y su un gamepad vero.
- Bonus, Task 3 (branch `bonus/movimento`): `stepPlayer` ha un ultimo parametro `Poteri` (`POTERI_NORMALI` di
  default, test esistenti invariati). Turbo x2 su tutte le velocità con sottopassi da al più 0,3 m; super salto
  x2 sull'altezza; volo senza gravità (salto sale e accovacciarsi scende a 4 m/s, tetto min(suolo+8, 11), modo
  `vola` con clip idle); discesa a 2 m/s dopo il volo. `rientro.ts`: la fine di turbo, salto o volo arma il
  rientro; a terra su una cella non raggiungibile col salto del profilo si torna all'ultima posizione buona, senza
  vite perse; senza poteri mai. Una caduta nel vuoto durante la discesa porta al punto sicuro senza `registerFall`.
  "Riprova!" azzera poteri e rientro. Visto in Chromium headless (Golden a y = 8 in volo, barra "Volo"); lo smoke
  controlla y > 1 dopo 6, X e Spazio. Mai provato a mano: volo con tastiera vera e camera, turbo del Ninja fra
  i tronchi, rientro dalla parete di roccia o dal fiume, discesa sopra i fossati della palestra, tablet.
- Bonus, Task 4 (branch `bonus/mappa-immunita`): immunità (`registerHit` e `registerFall` con `immune`: nessuna
  vita persa né contraccolpo; la caduta riporta comunque al punto sicuro; alone arancione = tinta emissiva che
  pulsa sui materiali del modello, al posto del lampeggio) e mappa gialla (`Mappa`: canvas del mondo disegnato una
  volta a 2 px/m con prato, radure, sentieri, acque, parete e massi, piante come puntini dalla foresta già
  calcolata, scatole del livello; a ogni fotogramma copia 160 m attorno al giocatore, poi puntini delle sfere
  presenti e freccia; sta nella colonna della collezione, sotto la barra, 110-220 px secondo lo schermo). La
  collezione (solo la conta) si salva in `sessionStorage` a ogni cambio e si rilegge all'avvio: sopravvive al menu
  "Personaggi" nella stessa scheda; `?bonus=tutti` la sovrascrive. Visto in uno screenshot Chromium headless.
  Mai provato a mano: leggibilità della mappa e peso in fps sul tablet, riquadro rispetto ai comandi touch,
  alone su tutti i modelli (Titano, Mago con il bastone), immunità in un fossato vero.
- Bonus, revisione di fine lavoro (branch `bonus/revisione`, 2026-12-28): codice dei bonus confrontato con la
  specifica e con i "Punti da presidiare": nessun bloccante. Corretti: il rientro (`eseguiRientro`) non sposta
  più il punto sicuro sul punto del rientro (resta quello di prima se è in una cella raggiungibile) e blocca
  brevemente i comandi come "Riprova!"; il ramo discesa/immunità delle cadute è in `gestisciCaduta`, con i
  test. Prova in Chromium headless con `?pg=golden&bonus=tutti` e `?pg=ninja&bonus=tutti` (durate accorciate solo
  in una build di prova): tasti 1–6 e X, "Aspetta che finisca!" alla seconda X, sfera vicina raccolta (conta da
  1 a 2), turbo, super salto (Ninja a 3,8 m), sorpresa, mappa, immunità, volo fino a y = 8; a fine volo sopra il
  recinto alto si atterra sul muro e si torna giù, sopra il fossato si scende nel vuoto e si torna al punto
  sicuro, nessuna vita persa; nessun errore in console. Dettagli estetici lasciati: in volo si usa la clip
  idle (sembra fermo in aria); le sfere da lontano sono puntini piccoli; la casella vuota del turbo è quasi nera.
  Da provare a mano: tablet (fps con sfere e mappa, HUD e mappa rispetto ai comandi touch, pulsante "Usa",
  tocco sulle caselle), gamepad (LB/RB/Y), volo con tastiera vera e camera.

## Prossimo passo
- Prova sul tablet della palestra (touch, fps da annotare qui sotto) e momento per Filippo: prova i sei
  personaggi dal menu e decide salti e velocità (`src/missions/characters.json`).
- Poi piano della fase 2.
- La Vichinga usa il suo modello Tripo (`characters/vichinga.glb`) e tiene in mano la mazza chiodata (`props/mazza-vichinga.glb`); la clip "stai in piedi" parte da terra, per questo l'idle usa solo il tratto 2,6-5 s. Resta Golden tinto solo il Golem (serve il modello Tripo). La clip di attacco con la mazza è nel file ma non è mappata (lo sfondamento non esiste ancora).
- Da decidere con Fabio: Golem e Titano hanno lo stesso ritratto nel menu; il masso della palestra si aggira
  (varchi da 3 m, masso da 1 m): farne un vero cancello?
- Ambientazione da rifinire: palme in codice grezze, erba che si ripete ogni 2 m, tempio all'orizzonte
  molto grande; fps sul tablet e trasparenza dei muri con texture mai visti a schermo.
- Mai provati a mano: touch e multitouch su tablet vero, passaggio sotto l'architrave a schermo, animazione
  "colpito" del Titano, idle del Titano (posa di camminata ferma: servirebbero clip idle e run da Tripo).

## Prova sul tablet
- Fase 0 (2026-11-11): 60 fps con Golden in idle (limite dello schermo; modello del tablet non annotato).

## Da ricordare per le fasi successive
- `golden.glb` contiene ancora le clip `dribble` e `shoot`: toglierle con la pipeline asset (fase 4).
- Titano elettrico (sesto personaggio): modello Tripo senza clip idle e run; texture da alleggerire (fase 4).
  Originali in `sources/pbx/` e `sources/art/titan-electro.jpeg`, non ancora tracciati.
- Correzioni alle PR #8 e #9 non riviste una seconda volta: le copre la revisione Opus di fine fase.
- `dispose.ts` e i metodi `dispose`/`stop` sono copiati ma non ancora usati: servono dalla fase 1.

## Decisioni recenti
- Stack copiato da RoarBall con `cp`, senza codice di basket.
- `BASE_PATH` di deploy: `/avventura-sopravvivenza/`.
- Pipeline asset Tripo rimandata alla fase 4; input, audio, schermate e salvataggio copiati quando servono.
- Generazione di immagini con Gemini (Nano Banana) disponibile: da usare nelle fasi 3 e 4 per sfondi, cielo,
  texture e riferimenti per Tripo. Niente video.

## Budget Gemini
Tetto: 15 euro per l'intero gioco; avviso a Fabio prima di superare 10 euro stimati.

| Data | Uso | Modello | Immagini | Spesa stimata |
|---|---|---|---|---|
| 2026-11-10 | Prova: ingresso del tempio con scimmie | flash, 1K | 1 | pochi centesimi |
| 2026-11-21 | Mago: riferimento in posa a T per il rig di Tripo, bastone da solo | flash, 1K | 2 | pochi centesimi |
| 2026-11-21 | Mago: ritratto nuovo per il menu | flash, 1K | 1 | pochi centesimi |
| 2026-11-21 | Ambientazione: orizzonte di giungla (2K) e tre texture (erba, pietra, muro) | flash | 4 | pochi centesimi |
