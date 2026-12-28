# Bonus raccoglibili — progetto

Data: 2026-12-28. Stato: da approvare.

## 1. Perché

Fabio vuole rendere più divertente l'**esplorazione libera** dell'esterno (PR #18–#21). La missione 1 verrà
progettata più avanti. Le sfere luminose sparse per il mondo danno a Filippo un motivo per girare, salire e
cercare. Una volta raccolte diventano poteri da usare quando vuole.

## 2. Cosa vede e fa il giocatore

- Le **sfere luminose fluttuano** sopra radure, sentieri, luoghi e qualche punto alto (collina, rovine), anche
  nella palestra. Ognuna è di un colore. Si raccolgono **passandoci attraverso**.
- Le sfere raccolte vanno nella **collezione**: una fila di sei caselle colorate nel HUD, una per tipo, con il
  numero accanto. Le caselle vuote sono spente.
- Il giocatore **sceglie** un tipo con un comando apposito (la casella scelta ha il bordo) e lo **usa** con un
  altro comando. Si usa **un bonus alla volta**: finché un potere è attivo, "usa" non fa nulla e compare una
  scritta breve ("Aspetta che finisca!").
- Mentre un potere è attivo, vicino alla collezione ci sono una barra e i secondi che restano. Negli ultimi 5 s
  la barra lampeggia.

```
 ♥ ♥ ♥                                   [ 🔵2 ][ 🟣1 ][ 🟢0 ][ 🟡1 ][ 🟠0 ][ 🔴1 ]
                                           ^^^^^ scelto (bordo bianco)
                                          VOLO ▓▓▓▓▓▓▓░░░ 41 s
```

### 2.1 I sei tipi

| Colore | Nome a schermo | Effetto | Durata |
|---|---|---|---|
| Blu acceso | Turbo | Raddoppia **tutte** le velocità di movimento del personaggio (camminata, corsa, accovacciato) | 60 s (scelta mia) |
| Viola | Super salto | Raddoppia l'**altezza** del salto del profilo (scelta mia: non è un secondo salto in aria) | 60 s (scelta mia) |
| Verde | Sorpresa | Quando la si usa diventa uno a caso tra gli altri cinque tipi, con uguale probabilità; la scritta dice quale è uscito ("Sorpresa: Volo!") | quella del tipo uscito |
| Giallo | Mappa | Riquadro mappa in un angolo, che segue il giocatore (§4) | 30 s |
| Arancione | Immunità | Nessuna vita persa né per i colpi né per le cadute | 60 s |
| Rosso | Volo | Il personaggio vola (§3) | 60 s |

La sorpresa non torna nella collezione: il tipo uscito si attiva subito. Se esce l'immunità mentre il
personaggio sta già cadendo, vale da quel momento.

Nella collezione la sorpresa resta una casella verde con il "?". Si scopre cosa contiene solo quando la si usa.

## 3. Regole

- **Ricomparsa:** una sfera presa torna nello stesso punto dopo **90 s**. Se in quel momento il giocatore è
  sopra il punto, aspetta che si allontani.
- Le sfere si raccolgono anche mentre un potere è attivo.
- **Collezione:** dura tutta la partita, anche dopo "Riprova!" e dopo il cambio di personaggio dal menu. Resta
  finché la scheda è aperta (`sessionStorage`, solo la conta: il potere attivo no); `?bonus=tutti` la sovrascrive. Nessun limite al numero di bonus dello stesso tipo.
- **Potere attivo:** "Riprova!" e il cambio di personaggio lo interrompono. Il bonus usato è consumato.
- **Immunità:** `registerHit` non toglie vite e non dà contraccolpo. `registerFall` non toglie vite, ma il
  personaggio torna comunque al punto sicuro: non c'è un pavimento sotto il vuoto. Al posto del lampeggio, che
  oggi indica l'invulnerabilità breve, il personaggio ha un alone arancione.
- **Volo:** non c'è gravità. Il comando di salto tenuto premuto fa salire, quello per accovacciarsi fa scendere,
  il movimento resta quello solito alla velocità di corsa. Quota massima: **8 m sopra il suolo** che sta sotto il
  personaggio, e mai oltre y = 11 (i muri di sicurezza arrivano a 12). Quando il volo finisce si scende piano
  (al massimo 2 m/s) fino a terra, senza danno. Se sotto c'è il vuoto (fossati della palestra), la caduta
  durante questa discesa conta come rientro: si torna al punto sicuro senza perdere vite. Sull'acqua bassa si
  scende e basta, perché ci si cammina.
- **Rientro da posti irraggiungibili:** con il volo o con il super salto (il Ninja arriva a 4 m) si può
  arrivare dove poi non si riesce a scendere, per esempio in cima alla parete di roccia o su un masso alto del
  fiume. Regola: quando un potere di movimento finisce e il personaggio tocca terra, se la sua cella non è tra
  quelle raggiungibili dalla partenza con il **salto normale del personaggio** (`celleRaggiungibili` di
  `raggiungibile.ts`, con il `salto` del profilo, calcolato al caricamento e a ogni cambio di personaggio), il
  personaggio torna all'ultima posizione a terra che era in una cella raggiungibile. Non perde vite. Quella
  posizione si aggiorna a ogni passo in cui il personaggio è a terra in una cella raggiungibile. Il controllo
  si **arma** quando un potere di movimento (turbo, super salto, volo) finisce. Vale a ogni passo a terra, così
  scatta anche se l'atterraggio arriva più tardi, e si **disarma** appena il personaggio tocca una cella
  raggiungibile. Senza poteri non scatta mai: le abilità dei personaggi restano come sono. Mentre il potere
  dura si può restare lassù.
- **Raccolta:** vale se il cilindro del personaggio tocca la sfera. Con turbo e volo deve funzionare anche
  passando veloci: fra due passi va controllato il segmento percorso, non solo la posizione.

## 4. La mappa (giallo)

È un disegno piatto visto dall'alto, con il nord in alto, in un riquadro quadrato in alto a destra sotto la
collezione: circa 220 px su desktop, adattato sul tablet. È **centrata sul giocatore** e mostra un'area di
**160 m di lato** (scelta mia: tutto il mondo in 220 px sarebbe illeggibile). La freccia al centro gira con il
personaggio.

Contenuto: prato, sentieri, acque (laghetto, ruscello, fiume), radure, alberi e rocce come puntini, scatole dei
luoghi e della palestra, confini. Mostra anche **tutte le sfere presenti**, come puntini del loro colore (quelle
raccolte e non ancora ricomparse non ci sono).

Come si disegna: un canvas fuori schermo con tutto il mondo, creato una volta al caricamento dai dati del livello
e dalle piante generate (circa 2 px per metro). A ogni fotogramma si copia la parte attorno al giocatore e
sopra si disegnano i puntini dei bonus e la freccia. Niente seconda telecamera.

## 5. Le sfere

- **Posizioni:** generate dal **seme del livello**, come la foresta. I candidati stanno su radure, sentieri,
  luoghi e tetti raggiungibili delle scatole fisse (collina, rovine). Ogni sfera deve stare in una cella di
  `celleRaggiungibili` con salto 1,0 m (il salto più basso, del Golem), fuori da ogni scatola, a 1,0 m sopra la quota della cella (sul tetto, se la cella è il tetto di una scatola), e a **almeno 20 m** dalle
  altre. Totale circa **40**, più eventuali sfere fisse scritte a mano in `level.json` (campo facoltativo
  `bonus: [{ x, y, z, tipo }]`). Le sfere fisse non devono rispettare la distanza minima, ma un test controlla
  che stiano in una cella raggiungibile.
- **Vicino alla partenza:** almeno 3 sfere entro 30 m, così Filippo le scopre subito.
- **Quanto sono frequenti (scelta mia):** blu 25%, viola 25%, verde 15%, giallo 15%, arancione 10%, rosso 10%.
- **Aspetto:** sfera emissiva di circa 0,3 m di raggio con un alone additivo. Fluttua su e giù di 0,15 m e
  pulsa piano. Nessuna luce vera, per il budget tablet. Si disegna con un `InstancedMesh` per colore e un alone
  a sprite. Quando la si prende c'è un piccolo lampo e la scritta col nome ("Turbo!").

## 6. Comandi

`InputFrame` riceve due comandi nuovi, a fronte di salita come il salto (`jump-latch`): **scegli il bonus
successivo** e **usa il bonus scelto**. Il comando "scegli" salta i tipi che non si hanno.

| | Scegli | Usa |
|---|---|---|
| Tastiera | `Z` (successivo), `1`–`6` per scegliere un tipo direttamente, clic sulla casella | `X` |
| Gamepad | dorsali LB / RB (precedente / successivo) | `Y` |
| Touch | tocco sulla casella del HUD | pulsante nuovo "Usa" accanto a "Salta" e "Giù" |

Durante il volo i comandi di salto e accovacciarsi servono a salire e scendere.

## 7. Dove sta nel codice

- `src/bonus/`: logica pura, senza three e senza DOM. Collezione (raccogli, scegli, usa, un potere alla volta,
  timer, sorpresa con generatore casuale passato da fuori), ricomparsa delle sfere, generazione delle posizioni.
- `src/player/controller.ts`: modificatori del potere attivo (moltiplicatori di velocità e di salto, modo
  `vola`) passati a `stepPlayer`. Il controller resta senza vite. Il rientro da posti irraggiungibili è una
  funzione pura a parte.
- `src/player/lives.ts`: un flag di immunità per `registerHit` e `registerFall`.
- `src/render/`: sfere e alone; `src/hud/`: collezione, barra del potere, mappa.
- `src/input/`: i due comandi sui tre backend.
- URL di prova `?bonus=tutti`: si parte con un bonus per tipo. Serve allo smoke e a Filippo per provarli subito.

Il motore non sa nulla della missione: i bonus sono un tipo di elemento del livello.

## 8. Obiettivi e limiti

- **Obiettivi:** sei poteri che funzionano con tutti e sei i personaggi, sfere sempre raggiungibili da Golden,
  nessuno bloccato dopo volo o super salto, comandi su tastiera, gamepad e touch.
- **Non obiettivi:** salvataggio della collezione oltre la scheda aperta, punteggio, bonus nei menu, mappa del pianeta, effetti sonori
  (non c'è ancora l'audio), animazione di volo dedicata (si usano le clip che ci sono, scelta lasciata a chi
  costruisce).
- **Da evitare:** potere che lascia il personaggio bloccato o fuori dal mondo; sfere dentro alberi o rocce;
  fps del tablet che scendono per colpa di sfere o mappa; HUD che copre la scena sul tablet.
- **Vincoli:** budget tablet (niente ombre dinamiche né luci vere, `devicePixelRatio` al massimo 2), testi in
  italiano, `npm run check` verde, un task = un branch = una PR.

## 9. Approcci considerati

- **Posizioni delle sfere:** (A) scritte a mano in `level.json`: controllo totale, ma 40 punti in 400 × 440 m
  vanno sistemati a mano e si rompono quando cambia la foresta. (B) **generate dal seme con il controllo di
  raggiungibilità (scelta)**, più eventuali sfere fisse a mano.
- **Mappa:** (A) **disegno piatto da un canvas pre-disegnato (scelta)**: leggero e leggibile. (B) seconda
  telecamera ortografica dall'alto: mostra il mondo vero, ma disegna la scena due volte, pesa sul tablet e le
  chiome coprono i bonus.

## 10. Lasciato a chi costruisce

Clip usata durante il volo; resa dell'alone dell'immunità; disposizione esatta del HUD sul tablet, a patto che
non copra i comandi touch; colori precisi della mappa; come controllare il segmento percorso nella raccolta.
