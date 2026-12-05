# Esterno esplorabile attorno alla palestra — progetto

Data: 2026-12-05. Stato: approvato da Fabio il 2026-12-05, con due richieste già recepite qui: territorio più grande
(§5.1) e confini dall'aspetto naturale (§5.6).

## 1. Intento

Oggi si gioca solo dentro la palestra: una striscia di 20 × ~93 m chiusa dalla recinzione di 6 m.
Fuori c'è solo scenografia (piano verde senza collisioni, 200 piante senza collisioni, orizzonte dipinto).

Fabio vuole che il giocatore possa **uscire dalle mura ed esplorare liberamente il territorio e la
foresta attorno**. Per ora è un **campo giochi aperto**: nessuna missione, nessun obiettivo. La missione 1
si progetterà più avanti, e potrà riusare questo terreno.

## 2. Obiettivi, non obiettivi, cose da evitare

**Obiettivi**
- Si esce dalla palestra a piedi da tre cancelli e si rientra dagli stessi.
- Fuori c'è un territorio percorribile di circa 400 × 440 m, con terreno solido, alberi e rocce contro
  cui si sbatte, radure e sentieri.
- Ci sono cinque luoghi da trovare: un laghetto, una collina di roccia a terrazze, delle rovine, un
  ruscello con il guado, un campo di massi.
- Tutti e sei i personaggi raggiungono ogni luogo (regola della specifica: le abilità cambiano il come,
  mai il se).
- Il mondo finisce con confini naturali (pareti di roccia, giungla impenetrabile, un grande fiume), da
  cui non si esce e non si cade; mai un muro o una linea dritta che sembri un recinto.

**Non obiettivi (non ora)**
- Missione, raccoglibili, nemici, mappa, suggerimenti a schermo.
- Terreno ondulato con pendenze vere (scelta 2 scartata, vedi §4).
- Alberi più belli, erba meno ripetitiva, tempio all'orizzonte ridimensionato: restano nella lista
  "ambientazione da rifinire" di `docs/STATO.md`.
- Nuove immagini con Gemini: spesa zero, si usano le texture `erba`, `pietra`, `muro` che ci sono.
- Modalità modifica (fase 2 della specifica).

**Cose da evitare (fallimento anche se "funziona")**
- Fps sul tablet sensibilmente peggiori di oggi.
- Punti in cui il personaggio resta incastrato o da cui non si torna indietro.
- Perdere vite fuori dalla palestra.
- Cambiare il comportamento della palestra: i test di `tests/palestra-percorsi.test.ts` restano tutti verdi
  (controllano altezza della recinzione, distanza dai muri bassi e vuoti nel pavimento: con il suolo
  sotto le soglie dei cancelli non cambiano).

## 3. Vincoli

- Budget tablet (CLAUDE.md): niente ombre dinamiche, nebbia attiva, `devicePixelRatio` max 2, nessuna
  allocazione per frame.
- Le collisioni conoscono solo scatole allineate agli assi (`src/world/collide.ts`, `solids.ts`) e oggi
  scorrono **tutte** le scatole a ogni chiamata: `moveBody`, `groundBelow`, i raggi della camera
  (`follow-camera.ts`), gli occlusori, `updateSafePoint`.
- La dissolvenza degli ostacoli (`occlusion-fade.ts`) lavora su una mesh per scatola, per id: non
  funziona sulle piante, che sono `InstancedMesh`.
- Si cade (e si perde una vita) sotto `FALL_LIMIT_Y = -4` (`controller.ts`). Il piano delle lastre è a
  quota 0, l'acqua dei fossati a −2,5.
- Nebbia da 25 a 90 m, camera con `far` 200, orizzonte dipinto su un cilindro di raggio 100 che segue
  la camera.
- Testi, commenti e commit in italiano; `npm run check` verde; un task = un branch = una PR.

## 4. Strade considerate

1. **Terreno a scatole (scelta di Fabio, 2026-12-05).** Il suolo della foresta è fatto di grandi lastre
   piatte; i rilievi sono terrazze a gradoni e piattaforme di roccia; ogni albero ha un tronco a
   scatola. Riusa il motore com'è; serve solo una griglia spaziale perché centinaia di tronchi non
   rallentino il tablet. Costo: le colline sembrano a gradoni.
2. **Terreno ondulato.** Mappa di altezze con pendenze vere. Più naturale, ma controller, camera e
   collisioni vanno riscritti per le pendenze (il codice più delicato del gioco) e ritarati con Filippo.
   Scartata per ora: Fabio vuole partire dalla 1 e rifinire dopo. Se servirà, sostituirà le lastre
   senza rifare foresta e luoghi.
3. **Livello separato "foresta"** scelto dal menu, lasciando la palestra chiusa. Scartata: Fabio vuole
   uscire dalle mura che ci sono.

## 5. Il progetto

### 5.1 Il mondo

Coordinate come oggi: la palestra occupa x da −11 a 15, z da −92 a 10; si parte in (0, 0, 0) guardando
verso −z. Il mondo percorribile sta dentro il rettangolo **x da −200 a 200, z da −280 a 160**
(circa 400 × 440 m, quasi cinque volte la prima proposta: Fabio ha chiesto più spazio). Il contorno
vero non è il rettangolo: è una linea irregolare che rientra e sporge di 10–25 m (§5.6).

```
 z=-280 ┌~~~~~~~~ parete di roccia ~~~~~~~~~~~~~~~~┐
        │                                  CAMPO   ▒
        │            ROVINE               DI MASSI ▒ parete
 giungla▓              ║                           ▒ di
 fitta  ▓         ┌────╨────┐                      ▒ roccia
        ▓         │ palestra│        COLLINA       ▒
        ▓ LAGHETTO╡         │       a terrazze     ▒
        ▓         └────╥────┘                      ▒
        ▓  ~~ruscello~~║~~~~guado~~~~~~~~~~~~~~    ▒
        ▓            RADURA                        ▒
 z=160  └≈≈≈≈≈≈≈≈≈≈≈≈ grande fiume ≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈≈┘
       x=-200                                   x=200
```

Le posizioni dei luoghi sono indicative: i valori finali stanno nei dati e si ritoccano dopo la prova.
I luoghi vanno sparsi su tutto il territorio, a 80–200 m dalla palestra, non raccolti attorno alle mura.

### 5.2 Terreno

- Fuori dalla recinzione il suolo è **solido, piatto, a quota 0** (la stessa delle lastre), senza buchi
  fino al bordo del mondo, compresa la rientranza a est tra la recinzione e il corridoio.
- Texture `erba`. I sentieri si distinguono a vista (striscia di colore o materiale diverso, a filo del
  suolo o al massimo 5 cm più alta, mai un gradino).
- Il piano verde finto di `ambiente.ts` resta solo **oltre** il bordo del mondo, a quota 0, per riempire
  la vista fino alla nebbia.
- Acqua e fondale dei fossati restano limitati all'impronta della palestra.

### 5.3 Cancelli

Tre aperture larghe 4 m nella recinzione, senza porta, ciascuna con un architrave in alto (luce libera
di almeno 3,5 m, così ogni personaggio passa in piedi):

| Cancello | Scatola di oggi | Dove |
|---|---|---|
| retro | `recinto retro` (id 18) | al centro, x = 0, subito dietro la partenza |
| ovest | `recinto ovest` (id 17) | all'altezza della `lastra 2`, z = −15 |
| fondo | `recinto fondo` (id 19) | al centro, x = 0, in fondo al percorso |

La scatola del muro si divide in due pezzi più l'architrave. Fuori da ogni cancello parte un sentiero.

### 5.4 Foresta

- Alberi, palme e rocce con le forme di oggi (`ambiente.ts`), disposti da una funzione **pura e
  deterministica** (seme fisso), come `disponiVegetazione` oggi.
- Dentro il mondo: circa **3.500 alberi e palme e 700 rocce** (stessa densità della prima proposta;
  numeri nei dati, da ritoccare). La densità varia: zone fitte, zone rade, radure spontanee. Mai dentro
  la palestra, a meno di 3 m dalla recinzione, nelle radure, sui sentieri (larghi 3 m più 1 m libero per
  lato), davanti ai cancelli, sopra i luoghi. Tra due tronchi restano almeno 2 m liberi, così non si
  formano muri né trappole.
- **Collisioni.** Albero e palma: scatola quadrata attorno al tronco (lato circa il diametro alla base,
  minimo 0,6 m), alta quanto la pianta: non ci si sale. Roccia: scatola di circa il 70% dell'ingombro,
  alta come la parte visibile; le rocce si possono scalare.
- **Camera.** I tronchi non accorciano la camera e non vanno resi trasparenti: un tronco sottile che
  passa davanti per un attimo è accettato.
- **Chiome.** Dentro il mondo nessuna chioma scende sotto i 5 m da terra (la camera sta a circa 3,3 m):
  la variante a cono di oggi, che parte al 30% dell'altezza, va usata solo oltre il bordo oppure con il
  tronco allungato. La regola fa parte dei test della disposizione.
- **Rocce.** Le rocce a istanze dentro il mondo sono alte al massimo 1 m: la camera ci vede sopra e
  non possono nascondere il personaggio (non possono sfumare). I massi più grandi sono scatole
  ordinarie del livello in `pietra`, con la loro mesh e quindi con la dissolvenza, messi a mano
  vicino ai luoghi.
- Oltre i confini, piante **solo visive** dove servono a riempire la vista (§5.6).

### 5.5 Luoghi

Costruiti con scatole ordinarie del livello (hanno la loro mesh, quindi la dissolvenza funziona).

- **Radura di partenza**, fuori dal cancello retro: cerchio libero di circa 15 m di raggio.
- **Laghetto**, a ovest: conca di circa 20 × 14 m profonda 0,3 m (si entra e si esce camminando, perché
  `STEP_HEIGHT` è 0,35), con il piano d'acqua animato di oggi a 0,1 m sotto la riva. Ci si cammina
  dentro senza danni. Qualche roccia sulla riva.
- **Collina di roccia a terrazze**, a est: 5 o 6 gradoni in `pietra`, cima a circa 5 m, larga almeno
  6 × 6 m. Un lato è una **scalinata** con alzate di 0,3 m, percorribile da tutti camminando; gli altri
  lati hanno alzate di 0,8 m da saltare (la misura del `gradino 0,8 m` della palestra). Nessun gradone è
  più stretto di 1,5 m. Dalla cima si vedono la palestra e la radura.
- **Rovine**, a nord oltre il cancello fondo: su una platea di `pietra` di circa 20 × 20 m, colonne
  spezzate di altezze diverse, muretti bassi (0,3–0,8 m), un arco sotto cui passare (luce 3,5 m), un
  paio di muri in `muro` alti 3 m. Niente fossati, niente pericoli.
- **Ruscello con il guado**, a sud della palestra: corso d'acqua largo 4–6 m e profondo 0,3 m che
  attraversa il territorio da ovest a est con qualche curva (a tratti dritti, sono scatole) e sfocia nel
  laghetto o nel grande fiume. Si attraversa ovunque camminando; nel punto dove passa il sentiero ci
  sono pietre piatte da saltare. Seguirlo porta da un luogo all'altro.
- **Campo di massi**, a nord-est: una ventina di massi grandi (scatole in `pietra` da 1 a 3 m di
  altezza, a gruppi) su cui arrampicarsi e saltare dall'uno all'altro; almeno un percorso a gradini da
  0,8 m porta in cima al più alto.

### 5.6 Confini naturali

Richiesta di Fabio: i confini devono sembrare naturali, non un muro leggero. Ogni lato ha un confine
diverso, con contorno irregolare (rientranze e sporgenze di 10–25 m, mai un tratto dritto più lungo di
30 m):

- **Nord ed est: parete di roccia.** Una scarpata di scatole in `pietra` a gradoni irregolari, alta
  10–15 m. I primi gradoni in basso (fino a 2–3 m) si possono scalare, così la parete è un posto dove
  giocare; più su le alzate superano i 3 m e nessuno sale, nemmeno il Ninja. Massi caduti e qualche
  albero ai piedi. In cima, piante solo visive.
- **Ovest: giungla impenetrabile.** Gli alberi si infittiscono per 15–20 m fino a stare tronco contro
  tronco, con massi e tronchi caduti (scatole) a chiudere i varchi; le chiome qui possono scendere
  basse. Dietro, altra giungla solo visiva fino alla nebbia.
- **Sud: grande fiume.** Largo almeno 40 m, con la riva opposta coperta di giungla solo visiva. Dalla
  riva si entra nell'acqua bassa (0,3 m) per qualche metro; poi una fila irregolare di massi e canneti
  che spuntano dall'acqua chiude il passaggio. Niente acqua profonda in cui cadere: fuori non si
  perdono vite (§5.7).
- Gli angoli tra un tipo di confine e l'altro sfumano (la roccia scende verso il fiume, la giungla
  sale sui primi gradoni).

Dietro ogni confine naturale restano scatole invisibili alte almeno 10 m, come rete di sicurezza: il
giocatore non deve mai poterle toccare, perché il confine naturale lo ferma prima.

Le scatole della parete sono molte: vanno disegnate a gruppi (geometrie unite per zolla), non una mesh
ciascuna. Dove il giocatore può stare spalle alla parete, il personaggio non deve restare nascosto:
la camera si avvicina o si alza; il costruttore sceglie come.

### 5.7 Vite e cadute

Nessuna regola nuova: fuori non ci sono vuoti né pericoli, quindi non si cade e non si viene colpiti.
I fossati e la trappola della palestra funzionano come oggi. "Riprova!" riporta alla partenza come oggi.

### 5.8 Prestazioni

- **Collisioni.** Una griglia spaziale sulle scatole fisse. A ogni frame si ricava, senza allocare, la
  lista delle scatole vicine al giocatore (raggio sufficiente a coprire corpo, camera a 4,5 m e raggi
  della camera), più sempre le scatole mobili (masso, trappola); quella lista va alle funzioni di oggi,
  che non cambiano firma. Il risultato deve essere identico a quello ottenuto con la lista completa.
- **Disegno.** Le piante restano `InstancedMesh`, ma divise in zolle (indicativamente 40 × 40 m) così il
  taglio fuori vista funziona; le zolle interamente oltre la nebbia non si disegnano. Prima della PR 1 Fabio
  misura gli fps della palestra di oggi sul tablet (prova già dovuta per la fase 1) e li annota in
  `docs/STATO.md`. Obiettivo: fuori dalle mura almeno 50 fps, oppure non più di 5 sotto quella misura
  se è già più bassa. Se non basta,
  si riducono per primi il numero di piante e i triangoli delle chiome.
- La nebbia resta da 25 a 90 m.

### 5.9 Dati

Il livello resta `src/missions/palestra/level.json`. Le scatole dei luoghi e dei cancelli sono scatole
ordinarie in `scatole`; suolo, foresta e confini sono generati in codice dalla sezione `esterno`
(deciso nel piano: laghetto e ruscello bucano il suolo, a mano sarebbero decine di lastre). Una sezione nuova e facoltativa `esterno` porta ciò che non è una
scatola: limiti del mondo, seme, numero di piante e rocce, radure (cerchi), sentieri (spezzate),
laghetto. `validateLevel` la controlla con errori chiari in italiano. Senza `esterno` il livello si
comporta come oggi.

### 5.10 Verifica

- Test puri (Vitest):
  - disposizione delle piante: deterministica, rispetta tutte le zone vietate e la distanza minima;
  - griglia spaziale: stesso risultato di `moveBody` e dei raggi della camera con lista vicina e lista
    completa, su percorsi campione;
  - percorsi, nello stile di `palestra-percorsi.test.ts`: dalla partenza Golden esce da ciascun cancello
    e rientra; il Golem (salto 1,0 m e velocità 5: il più basso e il più lento in `characters.json`) arriva
    in cima alla collina sia dalla scalinata sia dalle alzate di 0,8 m, attraversa il laghetto e passa
    sotto l'arco delle rovine; nessuno supera i confini, nemmeno il Ninja saltando dai massi, dai gradoni bassi della parete o
    dalle pietre del fiume, e nessuno arriva a toccare le scatole invisibili; il Golem attraversa il
    ruscello e sale sul masso più alto del campo di massi;
  - nessun vuoto nel suolo dentro i limiti del mondo.
- `npm run check` e `npm run smoke` verdi.
- A mano (Fabio e Filippo): giro completo dei cinque luoghi e dei tre tipi di confine con due personaggi, fps annotati in
  `docs/STATO.md`, su computer e su tablet.

## 6. Ordine consigliato

Quattro PR, ciascuna giocabile da sola:
1. Griglia spaziale, suolo solido, cancelli, scatole invisibili di sicurezza: si esce e si cammina su
   un prato vuoto.
2. Foresta solida: disposizione con radure e sentieri, tronchi e rocce con collisione, zolle.
3. Confini naturali: parete di roccia, giungla impenetrabile, grande fiume.
4. Luoghi: laghetto, ruscello, collina, rovine, campo di massi.

Secondo il metodo del progetto: esegue Sonnet, rivede Opus (di sicuro la PR 1, che tocca il motore).

## 7. Lasciato al costruttore

- Forma esatta della sezione `esterno` e come distinguere l'impronta della palestra dal resto del mondo
  (oggi `perimetroLivello` racchiude tutte le scatole e serve ad acqua, fondale e piante).
- In quante lastre dividere il suolo e come disegnarlo (una mesh sola o più).
- Come escludere i tronchi dalla camera (per esempio un elenco separato o un contrassegno sul `Solid`).
- Dimensione delle celle della griglia e raggio delle scatole "vicine".
- Coordinate e misure finali di luoghi, sentieri e radure, dentro le indicazioni del §5.

## 8. Decisioni di Claude (Fabio può cambiarle)

Tutto il §5 tranne la scelta del terreno a scatole e l'idea di campo giochi aperto, che sono di Fabio.
In particolare: misure esatte del mondo (Fabio ha chiesto solo "più largo e più lungo"), tre cancelli
e loro posizione, i cinque luoghi (ruscello e campo di massi aggiunti per riempire lo spazio in più),
niente vite perse fuori, quale confine naturale su quale lato, numero di piante, nessuna spesa Gemini, soglia di 50 fps, chiome sopra i 5 m,
rocce a istanze sotto 1 m e massi grandi come scatole.
