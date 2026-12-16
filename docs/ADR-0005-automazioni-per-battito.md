# ADR-0005 · Automazioni: un punto per battito

Data: 16 dic 2026 · Proposto da: Claude per Francesco · **Scelto da Francesco il 16 dic 2026**. Cambia il formato del
progetto, quindi va confermato con Spencer.

## Contesto

Fino al 15 dic ogni corsia di automazione (filtro, volume, send, manopole dei plugin) aveva **un valore per battuta**.
Tra due punti il motore fa già scorrere il valore, quindi un build su più battute suonava bene. Non si potevano fare i
movimenti **dentro** una battuta: un filtro che si chiude sull'ultimo battito prima del drop, un volume che "pompa" sui
battiti, un'eco che si apre solo sul quarto battito. In FL Studio le automation clip si disegnano con questa precisione.

## Opzioni

1. **Punti liberi** (`{ pos, valore }[]` con la posizione in sedicesimi o in tick): il massimo della precisione. Però
   cambierebbero tutte le corsie, lo strumento del coach, la Matita, copia e incolla, `describe()` e le lezioni, e
   servirebbe un editor nuovo, con punti da trascinare.
2. **Un punto per battito** (lo stesso array di prima, ma con 4 posizioni per battuta): copre i casi che servono a chi
   fa house (i battiti sono la griglia del kick). Si tengono i cursori, la Matita, copia e incolla e il motore che c'è già.
3. **Un punto per sedicesimo** (16 per battuta): più preciso, ma 16 cursori per battuta non si usano con il mouse, e
   le corsie diventerebbero grandi (256 battute × 16 = 4096 valori per corsia).

## Decisione

Opzione 2.

- `AUTO_RES = 4` in `lib/daw/project.ts`: ogni corsia ha `song.length × 4` valori (indice = battuta × 4 + battito).
- Il progetto porta `autoRes: 4`. `normalize` legge le corsie **senza** `autoRes` come quelle di prima, una per battuta,
  e mette ogni punto sul primo battito della sua battuta (gli altri tre restano vuoti). Siccome tra due punti il valore
  scorre comunque, i progetti di prima suonano **identici**. Vale anche per le fotografie dei link di ascolto, degli
  esercizi, delle consegne e della cronologia: si convertono quando si aprono.
- `laneValue(lane, battuta, base)` prende ancora la posizione in battute (anche con la virgola): il motore e l'export
  non cambiano chi la chiama. In `graph.ts` (`rampBar`) ogni battuta programma una rampa dritta fino a ogni battito,
  esponenziale per le frequenze del filtro; i plugin avevano già 8 punti per battuta.
- Pagina Auto: la griglia **Battute | Battiti** (scelta in `ds-auto-griglia`). Con le Battute si vede e si scrive il primo
  battito di ogni battuta, come prima. Con i Battiti c'è una colonna per battito. Copia e incolla tengono sempre i
  battiti, quindi si può copiare con una griglia e incollare con l'altra.
- Coach: i punti di `scrivi_effetti` hanno un campo `battito` (1–4, se manca vale 1); `describe()` scrive `8.4` per la
  battuta 8, battito 4 (prompt `crea-v44`).

## Conseguenze

- Le corsie salvate sono 4 volte più lunghe (con 256 battute, 1024 valori, quasi tutti `null`): pochi kB in più per
  progetto, nessun problema per `projects.data`.
- Un progetto salvato con `autoRes: 4` e aperto da una versione vecchia dello studio verrebbe letto male (le corsie
  sembrerebbero 4 volte più lunghe). Succede solo con una pagina rimasta aperta da prima del deploy, finché non si ricarica.
- Se un giorno serviranno i sedicesimi, basta portare `AUTO_RES` a 16 e convertire allo stesso modo (`autoRes` dice
  la risoluzione con cui una corsia è stata salvata).
