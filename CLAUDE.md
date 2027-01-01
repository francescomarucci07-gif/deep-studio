# Deep Studio

Studio per creare musica **house** (deep, tech, progressive) nel browser, con un coach AI (Claude API) che
vede il progetto mentre lo crei e ti insegna, anche a voce (ElevenLabs). Resta anche il percorso per chi
produce in **FL Studio**: carichi il mix, l'analisi lo misura e il coach spiega cosa sistemare.
Decisione del 3 nov 2026: `docs/ADR-0001-studio-nel-browser.md` (da confermare con Spencer).

- **Francesco**: product e sviluppo, impara a costruire e mantenere il codice.
- **Spencer**: guida il P6 (architettura e stack), conferma le decisioni difficili da cambiare.

> Questo file e gran parte di `docs/`, `db/`, `web/design/` e `analysis/tests/` sono stati
> ricostruiti il 20 ott 2026 perché gli originali non erano su Drive. Se ritrovi gli originali,
> confrontali con questi prima di sostituirli.

## Come lavorare con Francesco (modalità insegnamento)

1. Prima del codice: un paragrafo su cosa costruiamo e dove si inserisce nel sistema.
2. Passi piccoli: ogni passo funziona da solo e mostra un risultato visibile.
3. Dopo il codice: "cosa è successo", in parole semplici, con i file toccati.
4. Concetti nuovi: spiegali una volta, con un'analogia musicale se aiuta.
5. Commenti nel codice solo dove il *perché* non è ovvio.
6. Parla in italiano; termini tecnici in inglese (sidechain, insert, low end).
7. **Non installare niente senza chiedere.** Controlla la licenza di ogni pacchetto nuovo:
   niente AGPL nel prodotto ospitato senza una decisione esplicita.

## Regole

- **Segreti** solo in variabili d'ambiente (`web/.env.local`, mai su git). Non chiedere e non
  incollare chiavi in chat. La service role key di Supabase si usa solo lato server/script locali.
- **L'audio non va mai su git** (`.gitignore` esclude wav/flac/mp3, `riferimenti_*.json`, `.env`).
- **Row-level security su ogni tabella**: ogni riga ha `owner_id`; l'utente vede solo le sue.
- **Bucket privato** `audio`, percorso `<utente>/<traccia>/<versione>/<file>`, audio cancellato
  dopo 30 giorni (proposta, da confermare).
- **Costi**: dal primo giorno registra token Claude e secondi di calcolo per analisi.
- **Decisioni difficili da cambiare**: un breve ADR in `docs/` (contesto, opzioni, decisione, conseguenze).

## Stack (proposta P6, da confermare con Spencer)

| Parte | Scelta |
| :--- | :--- |
| Dashboard | Next.js (App Router, TypeScript, niente Tailwind) su Vercel |
| Dati, login, file | Supabase: Postgres, Auth (link magico, `@supabase/ssr`), Storage, Realtime; regione UE |
| Analisi | Python 3.11+, numpy/scipy (`analysis/deep_studio_analyze.py`) |
| Worker (M2) | Modal: prende i job, Demucs (MIT) se mancano gli stem, salva il JSON 1.0 |
| Coach (M3) | Claude API dal server, prompt versionati |

## Struttura

```
analysis/   deep_studio_analyze.py (v0.3, JSON 1.0), schema 1.0, tests/, script di prova P3/P4
db/         migrations/ 0001 init (tabelle, RLS, bucket, realtime), 0002 advisor, 0003 strumenti + coach,
            0004 progetti dello studio (projects) + coach_messages.project_id, 0005 cronologia (project_versions),
            0006–0007 segnalazioni dallo studio (tabella segnalazioni, limite di 30 al giorno con un trigger),
            0008 admins + segnalazioni lette e segnate risolte dagli admin, 0009 link di ascolto (ascolti),
            0010 consumi del coach per gli admin (funzione consumi_coach: solo totali), 0011 esercizi (modalità lezione),
            0012 una copia per studente (projects.esercizio_id, esercizio_mia_copia), 0013 sample propri (bucket samples),
            0014 sample nei link (bucket samples-pubblici), 0015 sample in MP3 (5 min, 60 MB, WAV solo per il Pro),
            0016 consegne (lo studente manda la sua copia di un esercizio all'insegnante), 0017 risposta dell'insegnante,
            0018 pulizia dei file delle consegne (l'insegnante cancella le cartelle delle consegne dei suoi esercizi),
            0019 cancella_account() (l'utente cancella il proprio account; ADR-0006)
web/        app Next.js 15 (login, studio, nuova analisi, stato job, privacy); design/tokens.css =
            unica fonte di colori e stili (palette "Neon morbido"; font Geist, Chakra Petch, Geist Mono
            caricati in app/layout.tsx con next/font). Collegamento a Supabase e Vercel: docs/DEPLOY.md
docs/       USER-STORIES-FASE1.md, MOCKUP-P5.md, P6 architettura, LEGGIMI analisi, PROMPT-M1.md
```

## Comandi

```bash
# analisi (dalla radice del progetto)
python -m venv analysis/.venv
# Windows: analysis\.venv\Scripts\activate   ·   Mac/Linux: source analysis/.venv/bin/activate
pip install numpy scipy soundfile jsonschema pytest
python -m pytest analysis/tests -q          # 17 test, pochi secondi
python analysis/deep_studio_analyze.py <cartella-wav> --sottogenere deep --stadio finita

# worker locale (prototipo M2): prende i job in coda da Supabase e salva le analisi
# doppio clic su avvia-worker.bat (Windows) o avvia-worker.command (Mac): prepara tutto da solo
python analysis/worker_locale.py            # legge URL e service role key da web/.env.local

# database locale (serve Docker acceso)
supabase init
supabase start
# applica la migrazione: copiala nella cartella delle migrazioni della CLI e resetta
#   cp db/migrations/0001_init.sql supabase/migrations/20261020000000_init.sql
#   supabase db reset
# in supabase/config.toml: [storage] file_size_limit = "500MiB" (i WAV superano i 50 MB)

# dashboard
cd web && npm run dev

# test dello studio (dalla cartella web)
npm test                     # Vitest: la logica di lib/daw (tests/unit), meno di un secondo
npx playwright install chromium   # solo la prima volta sul tuo PC: il browser dei test
                             # (oppure PW_CHROMIUM=<percorso di un Chromium già installato>)
npm run test:e2e             # Playwright: build + studio vero nel browser (tests/e2e), ~1-2 minuti
```

## Cose da sapere

- **Ruolo degli stem** (28 strumenti, voci comprese): tabella unica `analysis/stem_roles.json`, copia
  identica in `web/lib/stem-roles.json` (un test controlla che coincidano). `role_of()` (Python) e
  `roleOf()` (TS) usano le ultime due parole, poi l'ultima (`Backing Vocals` → backing_vox). I ruoli
  sono anche l'enum `stem_role` nel database: un ruolo nuovo = JSON (tutte e due) + `alter type`.
- **Voce**: per gli stem vox/backing_vox/vocal_chop/choir l'analisi aggiunge `vocal` (intonazione in
  cent con YIN, sibilanti, fango sotto 150 Hz, dinamica) e i controlli `intonazione`, `sibilanti`, `fango_voce`.
- **Coach (chat)**: `web/app/api/coach/route.ts` (Claude API, streaming, solo server; modello da
  `COACH_MODEL`, default `claude-sonnet-5-5` come da P6), istruzioni in `web/lib/coach/prompt.ts`
  (versionate), contesto = analisi compatta + versione precedente. Messaggi e costi in `coach_messages`.
  Serve `ANTHROPIC_API_KEY` tra le variabili di Vercel. Voce in/out con la Web Speech API del browser.
- **Studio nel browser** (`/studio/crea/[id]`): `web/lib/daw/project.ts` (formato del progetto v2: pattern
  A–P + canzone da 16 a 256 battute; due lead polifonici (Lead e Lead 2), fino a 6 note per step; fino a 3 accordi per battito; `normalize()` converte i progetti v1; `describe()` per il coach), `web/lib/daw/graph.ts` (suoni sintetizzati, kit di batteria in `kits.ts`, mixer, sidechain: usato
  in tempo reale e per l'export), `web/lib/daw/engine.ts` (l'orologio del sequencer, swing, pattern/song). L'interfaccia sta in
  `app/studio/crea/[id]/`: `useStudio.tsx` (la logica: stato, motore, tastiera, MIDI, Annulla, export, salvataggio
  automatico in `projects`), `Daw.tsx` (mette insieme le viste), una vista per file (`TopBar`, `SidePanel`, `BeatView`,
  `RollView`, `SongView`, `AutoView`, `MixerView`; ognuna riceve `studio` e prende solo quello che usa), `ui.ts`
  (costanti); pezzi di logica a sé: `useHistory.ts` (Annulla/Ripeti), `useMidi.tsx` (tastiera MIDI), `useExport.ts`
  (Mix WAV, stem, MIDI). Coach dello studio:
  `/api/coach/crea` + `lib/coach/prompt-crea.ts`. **Telefono: barra e coach** (26 dic, `Salti.tsx`, `CoachVai.tsx`, `coach-telefono.spec.ts`): la colonna è lunga oltre 8000 px;
  la barra **in cima** (`.hw-salti`, sticky, solo sotto i 1000 px) ha ▶/■ (27 dic: come Play e Stop del trasporto, segue Pat/Song) e Beat, Roll, Song, Mixer, Auto e Coach: un tocco porta lì
  (`scroll-margin-top` 52 px) e si accende la vista che guardi (IntersectionObserver). `CoachVai` non disegna niente: ogni domanda dallo
  studio (`ask`: Chiedi al coach, Parere, Ascolto, Consegna) fa scendere alla chat; `--ds-sotto` (padding della `.console` e
  `scroll-margin-bottom` della chat) la tiene sopra le schede fisse in basso; "Chiedi al coach" della lezione la riduce a pillola, e
  nella chat (`html[data-coach-qui]`) una scheda `data-top` torna in basso. La tappa del tour "Lo studio col dito" nomina la barra. Il coach scrive nello studio con gli strumenti di
  `lib/daw/coach-tool.ts` (scrivi_pattern, scrivi_canzone, scrivi_effetti con i plugin); plugin degli insert in `lib/daw/plugins.ts`; streaming condiviso in `lib/coach/stream.ts`.
- **Barra in alto** (23 nov): selettore **Pat/Song** accanto a Play (`.hw-pat-song`, come in FL), cambia modalità da ogni
  vista e va d'accordo con quello della Song; tra 1000 e 1500 px Versioni, Export e Parere sono solo icona (scritta nel
  tooltip) perché il trasporto stia su una riga. Sul telefono le viste sono in fila nell'ordine delle schede:
  Beat, Roll, Song, Mixer, Auto (`Daw.tsx`).
- **Tour guidato** (`web/app/studio/crea/[id]/Tour.tsx`): 18 tappe (dal 2 dic anche "I tuoi suoni", dal 16 dic "Il sidechain" sul pannello ▾, `.hw-sc`; dal 18 dic "Le automazioni" racconta Matita, Battiti, Forma e Curva) scritte a mano (`TOUR`; aggiornate il 24 nov con Pat/Song,
  tom/shaker, Lead 2, La scala, + Nuovo bus e Send, Link di ascolto, Ti ascolto mentre suoni, Segnala), evidenzia la parte
  dello studio e apre la vista giusta; dal 22 dic 19 tappe nella lista, 18 per schermo: "Lo studio è a pagine" solo sul computer (`wide`),
  **"Lo studio col dito"** solo sul telefono (`narrow`: scorrere sulle griglie, tocco nel Roll, fader dal cappuccio, tocco e Matita in Auto);
  "tappa N di M" e i puntini contano solo le tappe di quello schermo; parte da solo la prima volta (`user_metadata.tour_done` nell'account,
  più `ds-tour-visto` nel browser), pulsante Tutorial per rivederlo; voce del coach se accesa. Su telefono salta
  le tappe `wide`. Il pulsante si chiama **Impara** (ex Tutorial): apre il tour e le lezioni.
- **Lezioni guidate** (`lib/daw/lessons.ts` = testi e controlli, `Lezioni.tsx` = menu Impara e scheda in basso):
  10 lezioni (Il primo groove, La bassline, Accordi e melodia, Costruisci la canzone, Build drop e mix, Il mixer e i bus,
  Il low end: kick e basso, Il tuo primo sample, Registra la tua voce (9 dic: ● Registra audio, Filter HP, EQ, Compressore,
  Delay o Riverbero sulla traccia Audio con la clip, poi Parere in Song), Le automazioni (11 dic: filtro del master che si
  apre con la Matita, dal 18 dic curvato con la Curva verso destra (`curves["automation|master"]` ≥ 0,2), dal 15 dic copiato più avanti con Ctrl+C/Ctrl+V (`risings` ≥ 2), dal 16 dic il taglio sull'ultimo battito con la griglia Battiti (un punto del filtro del master non sul primo battito), dal 18 dic una Pompa sul volume degli accordi con il menu Forma (`dips` ≥ 2 in `volAuto`), send che sale prima del drop, Auto filter sugli accordi con il Cutoff automatizzato, Play in Song: 9 passi; coach `crea-v40`, `crea-v42` con Matita e copia, `crea-v45` con i Battiti, `crea-v49` con la Curva, `crea-v53` con la Forma);
  la sesta del 23 nov, dopo la segnalazione "non trovo il bus": mute e fader del bus Drums, + Nuovo bus, Chords e Lead dentro,
  un plugin sul bus, il Send del clap; la settima dell'1 dic: Sub, Filter passa-alto su Chords e Lead, Compressore sul Bass, kick
  sopra il basso, dal 16 dic il sidechain regolato con ▾ (Quanto ≥ 90%, Durata ≥ 3,5 step, Bass e Chords), poi il Play; coach `crea-v33`); ogni passo ha
  (se `top: true`, la scheda sale in alto per non coprire i synth sotto il Roll: `data-top`)
  istruzione, suggerimento e `done(ctx)` che guarda il progetto: quando è vero la lezione va avanti da sola. **Col dito** (25 dic, `lezioni-telefono.spec.ts`: la lezione 10 tutta con eventi touch veri): sul telefono, quando un passo
  cambia vista, la vista sale in cima allo schermo (`scrollIntoView` in `Lezioni.tsx`, sotto i 1000 px), sopra la scheda della lezione
  (prima la griglia di Auto restava sotto la scheda e il dito toccava la scheda); il passo della Pompa dice anche "trascina dalla prima
  alla seconda" (Maiusc sul telefono non c'è). `trascina` in `aiuto.ts` va alla velocità di un dito: un tocco entro ~0,15 s dalla fine
  di un trascinamento Chrome non lo fa diventare clic (succede anche sui telefoni veri). **Tutte le lezioni col dito** (26 dic): provate tutte e 10 a
  390 px con tocchi veri (anche la 9 col microfono finto): si completano tutte, nessun passo bloccato; l'unico fastidio è che
  qualche pulsante in basso nella vista (+ Sample) resta sotto la scheda finché non scorri un po'. **Scheda più bassa** (27 dic, sotto i 1000 px): niente puntini (c'è "2/5"
  nel titolo), pulsanti da 30 px, intro su due righe che si apre al tocco (`data-corta`), Suggerimento alto al massimo 25vh: passi 103–144 px
  (erano 130–173), primo passo 164–205 (erano 192–288). Prove fisse per le lezioni 1, 8 e 10
  in `lezioni-telefono.spec.ts` (le altre usano gesti già provati da `roll-`, `mixer-` e `auto-telefono.spec.ts`). La prima
  parte da un pattern vuoto. "Chiedi al coach" manda il passo nella chat. Lezioni finite in `ds-lezioni` (browser).
  **Riprendi da dove eri** (28 dic, `lib/daw/ripresa.ts`, `ds-ripresa:<id>` nel browser): per ogni progetto pattern aperto, vista
  e lezione a metà (dal secondo passo; tolta a fine lezione). `useStudio` riapre pattern e vista (progetto mai aperto: l'ultima vista,
  `ds-vista`); `Lezioni` (props `progetto`, `pausa` = tour) mostra la schedina "Eri a metà della lezione…" con Riprendi / No, grazie,
  e "a metà, passo N/M" nel menu Impara. Test `ripresa.spec.ts`, `ripresa.test.ts`.
  Al primo login (`auth/callback`), se l'account non ha progetti e non ha visto il tour, si crea un progetto
  (`lib/daw/new-project.ts`) e si apre subito: il tour parte senza passare dalla pagina "Il tuo studio".
- **Strumenti** (19 nov): batteria con 7 righe (`DRUMS`: kick, clap, hat, open hat, perc, **tom**, **shaker**; timbri per kit
  in `kits.ts`; pad `.` e `-`; nei progetti di prima tom e shaker escono dove esce il kick). **Lead 2** (`pattern.lead2`,
  `lead2Sound`, canale `lead2`; `LEADS`, `isLeadInst`, `NOTE_PREFIX` in `project.ts`): stesso synth del Lead, di base un
  pluck; chiavi `m5`/`m5:72`; scheda nel Roll, riga nel Beat, pad `'`, traccia MIDI "Lead 2" sul canale 4. Il Pad è uno
  dei suoni degli accordi (Chord synth). Coach: `tom`, `shaker`, `melodia_2`, `onda_lead2`… (`crea-v26`).
- **Scala** (20 nov): `project.key` = { root 0–11, mode `minore|maggiore|dorico|frigio` } (`lib/daw/scale.ts`: `MODES`,
  `inScale`, `diatonicChord`, `guessKey`, `normKey`). Nel Roll: Scala (nota + modo), **Trova** (indovina dalle note di basso,
  lead e accordi), **Piega** (solo le note della scala, `ds-roll-piega`), righe con `data-scale` root/in/out; nella scheda
  Chord **Accordi della scala** (`ds-roll-accordi-scala`): il clic mette l'accordo della tonalità. Coach: campo `tonalita` di
  `scrivi_pattern`, riga Tonalità in `describe()` (`crea-v30`).
- **Progetti modello** (21 nov): `lib/daw/templates.ts` (`TEMPLATES`: Vuoto, House, Deep house, Tech house, Progressive,
  Afro house; ognuno con BPM, swing, kit, scala, suoni, un groove A e un break B in una canzone di 16 battute). Nella pagina
  Il tuo studio la sezione "Nuovo progetto" ha un pulsante per modello (`name="modello"` → `/studio/crea/nuovo`,
  `createStarterProject(supabase, modello)`); il primo login usa House. Un test controlla che ogni nota stia nella scala.
  Accanto a ogni progetto: Rinomina, Duplica ("(copia)"), Elimina con conferma (`app/studio/ProjectActions.tsx`, dal browser con
  la RLS di projects; cronologia, chat e link di ascolto se ne vanno con il progetto).
- **Lunghezza delle note** (basso e lead): `pattern.len` (chiavi `lenKey`: `b5`, `l5:72`, Lead 2 `m5:72`; solo note da 2 step in su,
  `setNoteLen`/`maxLen`/`noteLen` in `project.ts`: dentro la battuta, senza coprire la nota dopo). Nel Roll: premi e
  trascini = disegni o allunghi, clic su una nota = la togli, pennello = lunghezza dell'ultima; in registrazione la
  nota dura quanto tieni il tasto. Coach: campo `lunghezza` in `scrivi_pattern` (`crea-v20`).
- **Velocity**: `pattern.vel` (chiavi `hat3`, `b5`, `l5` = tutte le note del lead dello step, `c2` = accordi del
  battito; 0.1–1, `VEL_DEFAULT` 0.8 = come prima e non si salva; `velGain` = v/0.8). Nel Beat il pulsante Vel: trascini
  su e giù sulle barre (il clic non accende step). Coach: campo `velocity` in `scrivi_pattern` (`crea-v21`). Lead 2: chiavi `m5`.
  Nel Roll (21 nov) la corsia **Vel** sotto la griglia (e sotto gli accordi) usa le stesse chiavi (`velProps`/`velBar` con
  `always`). La velocity resta per step: tutte le note dello stesso step hanno la stessa forza.
  **Quantize** nel Roll (21 nov): 1/8 o 1/4, sulle note selezionate o su tutte (`quantize` in `useStudio.tsx`, un passo di Annulla).
- **Pattern lunghi**: `pattern.bars` 1, 2 o 4 (`patBars`, `patSteps`, `setPatternBars` in `project.ts`; ADR); step e
  battiti contati dall'inizio del pattern. Nella canzone caselle di fila = battute del pattern (`barOf`, usato da motore,
  export, MIDI). Beat e Roll mostrano una battuta alla volta (schede 1–4, seguono il Play); selettore "bat." accanto a
  Svuota e nel Roll. Coach: `lunghezza_battute` in `scrivi_pattern` (`crea-v22`).
- **Tastiera MIDI** (`lib/daw/midi.ts`, Web MIDI: Chrome/Edge, non Safari): pulsante MIDI accanto al titolo dei pad;
  nel Roll suona lo strumento della scheda (`playKey` con `midi`, nota portata nell'estensione con `fold`), altrove i
  tasti 35–51 suonano la batteria (mappa General MIDI, `gmDrum`: tom 41–50, shaker 44, piatti 49/51 sulla perc). Con REC scrive nota, lunghezza (quanto tieni il
  tasto, `releaseKey`) e velocity (`midiVel`: 1–127 → 0.1–1). Si ricollega da solo se il permesso è già dato.
- **Tasti rapidi** (28 dic, `TastiRapidi.tsx`): tasto **?** (anche nel Roll) o pulsante ⌨ nella barra delle viste (nascosto con
  `pointer: coarse`): le scorciatoie per vista (Ovunque, Pad da `PADS`, Roll, Song, Auto, Mixer e Beat), ⌘/⇧/⌥ sul Mac; tre colonne,
  sta in 1366×800 senza scorrere. Se aggiungi una scorciatoia, scrivila anche lì. Test `tasti.spec.ts`. La tappa del tour "Lo studio è a
  pagine" nomina 1–5, il tasto ? e (dal 1 gen) lo studio senza mouse (Tab, frecce, Invio), e il coach li conosce (`crea-v55`;
  `crea-v56`: griglie, Maiusc+Invio, menu con Invio, Esc).
- **Studio con la tastiera** (30 dic, `tastiera.spec.ts`): i pannelli a finestra (Tasti rapidi, Segnala, Impara, + Sample, clip,
  Registra audio, 🎤 Audio, Link di ascolto, Esercizio, Manda all'insegnante) usano `components/useDialogo.ts` (`ref` sul
  `role="dialog"`): all'apertura il focus entra, Tab gira solo lì dentro, alla chiusura torna al pulsante che li ha aperti (anche se il
  pannello prende il focus da solo con autoFocus: un `focusin` si ricorda l'ultimo elemento fuori dai pannelli). Esc chiude anche il menu
  Impara e Versioni. Velocity (Beat con Vel acceso e corsia Vel del Roll) da tastiera: le barre sono `role="slider"`, ↑ ↓ ±5%,
  con Maiusc ±1%. Un pannello nuovo: usa `useDialogo` e mettilo nella prova.
  **Griglie** (1 gen, `components/hw/useGriglia.ts`): Beat (colpi e righe Sample), Roll (note e accordi), Song e Auto sono **una sola fermata del
  Tab** (roving tabindex: `data-riga` sulle righe, `data-cella` sulle caselle; torna sull'ultima casella, se no sulla prima accesa):
  frecce tra le caselle (Maiusc = un battito), Home/Fine, Invio mette o toglie; ↑ ↓ nel Roll fanno sentire la nota. Con note
  selezionate nel Roll le frecce le spostano come prima (`rollKey`). I tasti del pianoforte del Roll sono fuori dal Tab.
  **Song e Auto** (1 gen): righe anche con `data-fila` (Song: `inizio` = numeri, `pattern`, una per traccia di clip), ↑ ↓ vanno
  alla casella più vicina in orizzontale; Invio sulla battuta dipinge, con ⬚ Seleziona o Maiusc+Invio seleziona (Maiusc+Invio
  allunga). In Auto due griglie sullo stesso contenitore: i cursori (`data-fader`, opzione `nativi`: ↑ ↓ Home Fine Pag cambiano
  il valore, ← → la colonna) e i numeri (`data-num`: Invio seleziona, Maiusc+Invio allunga).
  **Menu** (31 dic): Filtro… della Song e Forma… di Auto sono `components/hw/MenuAzione.tsx` (un `<select>` che fa un'azione: col mouse
  si applica alla scelta come prima; da tastiera frecce o lettere scorrono senza applicare, Invio applica, Esc torna a riposo; prima la
  prima freccia applicava subito Build e le altre forme non si raggiungevano). Un menu nuovo che fa un'azione: usa `MenuAzione`.
  ⤓ Export (`TopBar.tsx`): Invio o ↓ sul pulsante apre con il focus sulla prima voce, ↑ ↓ Home Fine scorrono (girano), Esc chiude e
  torna al pulsante, Tab chiude; col mouse il focus resta sul pulsante. Anche il plugin di ogni slot degli insert (`#slot-N` nel Mixer) è
  un `MenuAzione` con `valore` (il plugin che c'è) e `gruppi`: prima ogni freccia sostituiva il plugin e se ne perdevano manopole e
  automazioni; ora Invio lo mette, Esc lascia quello di prima. I select di routing restano select normali.
  **Lettore di schermo** (31 dic, `lettore-schermo.spec.ts`: legge l'albero di accessibilità di Chrome con CDP in ogni vista): ogni
  controllo ha un nome e nessun nome è solo numeri o simboli; step del Beat e caselle del Roll hanno `aria-pressed`; lezione, Ti
  ascolto, errori e messaggi sono già `aria-live`/`role="status"`. Sistemati: +4/+8/−4 della Song ("+4 battute alla canzone"),
  Count-in 1234, Kit 909/808…, FX del Roll ("FX di Lead (1 plugin)"), Quantizza a 1/8 e 1/4. Un pulsante nuovo con solo un
  simbolo o un numero: dagli un `aria-label` che contenga quel testo, altrimenti la prova si ferma.
  **Contrasto** (1 gen, `contrasto.spec.ts` + `contrasto-misura.ts`: ogni scritta visibile, anche attenuata, contro lo sfondo vero
  nelle 5 viste e nelle pagine fuori; WCAG AA 4,5:1, 3:1 per i testi grandi): `--ds-text-faint` #77719a → #8b86a9 (era 3,8:1
  sui pannelli: date, etichette dell'analisi, piè di pagina), `--ds-text-muted` e `--hw-print-faint` #908aab → #9d97b5 (resta un
  gradino sopra faint), "Song/Pat" spento nel selettore col colore faint invece dell'opacità 0,45. Un colore nuovo per il testo:
  la prova dice dove non basta.
  **Meno movimento** (1 gen, `movimento.spec.ts` con `emulateMedia({ reducedMotion })`): con prefers-reduced-motion una regola in
  fondo a `globals.css` fa finire subito animazioni e transizioni (i LED di REC e Parere restano accesi fissi) e niente
  scroll-behavior smooth; gli scorrimenti fatti dal codice (barra del telefono, lezioni, coach, FX, tour) usano `scorrimento()` di
  `lib/movimento.ts` (salto secco invece di scivolare). Uno `scrollIntoView` nuovo: `behavior: scorrimento()`. L'onda (`Onda.tsx`) era
  già ferma; la barra del livello del microfono si muove sempre (è un'informazione).
  **Zoom al 200%** (1 gen, `zoom.spec.ts` a 683×384 con densità 2 = un portatile 1366×768 ingrandito): niente va oltre la larghezza in
  nessuna pagina. Il tour sotto i 500 px di altezza fa come sul telefono (`inBasso()` in `Tour.tsx`: scheda in basso larga quanto lo
  schermo, compatta con `@media (max-height: 499px)`, testo che scorre dentro; prima era alta 326 px su 384); quando porta la parte in
  cima la ferma sotto la barra fissa `.hw-salti` (prima, anche sul telefono, finiva sotto la barra e il riquadro evidenziava la barra).
  La prova passa tutte le tappe anche a 390 px.
- **Segnala un problema** (`Segnala.tsx`): pulsante Segnala nella barra delle viste (sul telefono sotto il coach);
  salva messaggio, vista, progetto e dati tecnici (browser, schermo) in `segnalazioni` (RLS: ognuno le sue; 30 al
  giorno). Si leggono in **/studio/segnalazioni** (solo admin: tabella `admins`, migrazione 0008; link "Segnalazioni" nella
  pagina Il tuo studio; pulsante Risolta/Riapri = `risolta_at`, l'unica colonna che un admin può cambiare). Un admin nuovo
  si aggiunge solo dall'SQL editor di Supabase (vedi il commento nella 0008). (La tabella `feedback` è un'altra cosa: M4.)
- **Mixer e bus**: ogni canale esce sul master o in un bus (`mixer.X.out`); i bus (`buses`, `BUS_IDS`) hanno fader
  (`BUS_UNITY` = 0 dB), mute e 8 insert, poi vanno al master. In `graph.ts` il routing si ricollega in `applyMixer`.
  **Send** (19 nov): `mixer.X.sends` = { bus: 0–1 } (`setSend`), dopo fader e filtro come rev/dly; nel Mixer il pulsante
  Send sul bus mostra la manopola sotto ogni canale (`sendBus`); togliendo il bus spariscono anche i suoi send. Coach:
  `send` dentro `bus` di `scrivi_effetti` (`crea-v28`). Il mixer sul computer ha strisce da almeno 64 px e scorre di lato;
  il master resta fisso a destra. **Bus dentro bus** (20 nov): `buses.X.out` (manca = master), selettore sotto ogni bus
  (`busTargets` offre solo bus che non chiudono un giro; `fixBusRouting` in `normalize` riporta al master un giro chiuso);
  in `graph.ts` il fader del bus si ricollega in `applyMixer` (`busRoutes`). Coach: `uscita` del bus (`crea-v29`).
- **Export WAV**: `web/lib/daw/render.ts` suona la stessa catena di `graph.ts` in un OfflineAudioContext
  (Song = la canzone, Pattern = 4 giri) e scrive un WAV 24 bit / 44,1 kHz: si può caricare nell'analisi.
- **Export** (pulsante ⤓ Export, menu): Mix WAV come prima; **Mix MP3** 320 kbps (3 dic, `exportMp3`, `encodeMp3` in `lib/daw/mp3.ts`); **Stem** = un WAV 24 bit per strumento che suona
  (`renderAudio(p, what, stem)`: gli altri canali muti, `Graph` con `dry` = senza plugin del master, colla e limiter;
  in uno zip STORE scritto a mano, `lib/daw/zip.ts`); **MIDI** = file .mid tipo 1 (`lib/daw/midifile.ts`: 96 tick
  per quarto, tracce Bass/Lead/Chords/Lead 2/Drums e una per canale Sample, solo quelle con note, batteria sul canale 10 General MIDI, lunghezze e velocity; lo swing no).
- **Parere in tempo reale** (19 nov): durante il Play `useAscolto.ts` legge ogni 100 ms tre analizzatori (`Graph.listenFrame`:
  kick e basso sotto 150 Hz all'uscita del canale, master prima del limiter, per banda) e le regole di `lib/daw/listen.ts`
  (`Listener`, soglie in `LISTEN`, provvisorie, tarate sui progetti di prova) decidono gli avvisi: `kick_basso`, `limiter`,
  `fango`, `aspro`. Scheda in basso a destra (`Ascolto.tsx`): "Chiedi al coach" manda la domanda con le misure dal vivo
  (campo `ascolto` a `/api/coach/crea`, non salvato); "Non dirmelo più" in `ds-ascolto-no`. Niente token finché non chiedi.
- **Link di ascolto** (20 nov): menu ⤓ Export → "Link di ascolto" (`Condividi.tsx`): crea, copia, aggiorna o toglie un link
  pubblico `/ascolta/<codice>`. Non si salva audio: la tabella `ascolti` (migrazione 0009, RLS: ognuno i suoi; un link per
  progetto) tiene una fotografia del progetto e la pagina (`app/ascolta/[codice]/`, `Player.tsx`) la fa suonare con `Engine`
  in modalità Song fino alla fine (canzone vuota = primo pattern in loop). Il **cursore** sotto l'onda (30 nov, `.ds-listen-seek`) sposta la canzone a
  sedicesimi (`Engine.start(bar, 0, fromStep)`: si può partire a metà battuta, le automazioni della battuta si mettono subito):
  da fermo sceglie da dove parte Ascolta, mentre suona riparte da lì (dopo 180 ms, `jumping`). `Engine.stop` cambia
  `run`: gli avvisi dei passi programmati prima dello Stop non arrivano più (prima un salto indietro sembrava la fine canzone). Chi non ha account legge solo con le funzioni
  `ascolto(codice)` e `ascolto_play(codice)` (contatore): nessuno può elencare i link. Codice casuale di 24 caratteri.
  Attenzione: in supabase-js una query parte solo con `await` o `.then` (`void query` non la spedisce).
- **Modalità lezione** (26 nov): menu ⤓ Export → **Esercizio** (`Esercizio.tsx`): l'insegnante scrive titolo e consegna e crea
  il link `/esercizio/<codice>` (tabella `esercizi`, migrazione 0011, RLS: ognuno i suoi; uno per progetto; contatore `copie`).
  La fotografia porta la consegna dentro il progetto (`project.esercizio` = { titolo, consegna }, `normEsercizio`). La pagina
  (`app/esercizio/[codice]/`, `EsercizioView.tsx` con il `Player` del link di ascolto) si legge anche senza login con
  `esercizio(codice)`; "Copia nel mio studio" = POST a `/esercizio/<codice>/copia` → `esercizio_copia(codice)` (solo con login,
  crea "Esercizio · titolo" tra i progetti dello studente); senza login passa da `/accedi?next=…` (LoginForm porta `next` nel
  link magico). Nello studio dello studente la scheda `Consegna.tsx` in basso a sinistra, e il coach la legge in `describe()`
  (dà indizi, non la soluzione: `crea-v32`).
  **Rifiniture** (1 dic): una copia per studente (migrazione 0012: `projects.esercizio_id`; `esercizio_copia` riapre la copia che
  c'è già e non la riconta; la pagina chiede `esercizio_mia_copia` e mostra "Apri la tua copia"); sezione **I miei esercizi** in
  Il tuo studio (`app/studio/page.tsx`, `CopiaLink.tsx`: link, copie, Apri il progetto); il tour nomina Esercizio nella tappa Export.
  **Consegne** (9 dic, `docs/ADR-0004-consegne.md`, migrazione 0016): nella scheda Consegna dello studente **Manda all'insegnante**
  (`MandaConsegna.tsx`, solo se la copia ha `projects.esercizio_id`: la pagina lo passa a `Daw` come `esercizioId`): nome (in
  `ds-consegna-nome`), messaggio, fotografia del progetto in `consegne` (RLS: solo le proprie, solo un proprio progetto copiato da
  quell'esercizio); sample e registrazioni copiati in `samples-pubblici/<codice della consegna>/` (`shareSamples(..., { keep: true })`:
  i sample dell'insegnante tengono la copia dell'esercizio); Aggiorna, **Ritira** (= togliere il consenso: copie e riga). L'insegnante:
  "N consegne" e pulsante **Consegne** in I miei esercizi (`consegne_conteggio()`), pagina **/studio/esercizi/<codice>**
  (`ConsegneView.tsx`: il `Player` dei link per la consegna scelta, `?c=<codice>`, messaggio ed elenco) letta con
  `consegne_esercizio(id)` (security definer, solo i propri esercizi, niente id dello studente). Prova `?p=consegne`.
  **Risposta dell'insegnante** (9 dic, migrazione 0017): nella pagina Consegne la sezione "La tua risposta a <nome>" (`Risposta` in
  `ConsegneView.tsx`) salva con `consegna_rispondi(codice, testo)` (security definer, solo i propri esercizi; vuoto = la toglie)
  in `consegne.risposta` / `risposta_at`: lo studente la legge (non la scrive) nella scheda Consegna, con "(alla versione di prima)"
  se ha aggiornato dopo, e "Chiedi al coach" manda la risposta nella chat. Nei test `apri(page, p, prima)` registra rotte che
  vincono su quelle finte di base. **Pulizia dei file** (9 dic, migrazione 0018): Togli dell'esercizio (con conferma) toglie
  prima le copie delle consegne (`unshareConsegne`) e del link; Elimina del progetto chiama `cleanProjectFiles`
  (`share-samples.ts`: link di ascolto, esercizio e consegne ricevute, consegne mandate) e poi cancella la riga.
- **Audio → MIDI** (1 dic): pulsante **🎤 Audio** nel Roll (Bass, Lead, Lead 2; `AudioMidi.tsx`): registri con il microfono
  (fino alla durata del pattern + 1 s, senza i filtri del telefono) o carichi un file; `lib/daw/audio-midi.ts`: `transcribe`
  (decodifica, mono 22,05 kHz, max 20 s, poi Basic Pitch di Spotify, `@spotify/basic-pitch` 1.0.1, Apache-2.0, con
  TensorFlow.js; caricato solo al primo uso, ~1 MB in un chunk a parte; modello in `public/models/basic-pitch/`) e
  `toRollNotes` (sedicesimi al BPM, `fold` nell'estensione, basso mono = vince la nota più forte, lead fino a 6, velocity dalla
  forza, "prima nota sul primo step"). "Metti nel pattern" = `replaceNotes` in `useStudio.tsx`: sostituisce le note di quello
  strumento nel pattern, un passo di Annulla. L'audio non esce dal browser e non si salva.
- **Sample propri** (1 dic, `docs/ADR-0002-sample-propri.md`, deciso con Spencer): passo 1 fatto = pagina **/studio/sample**
  ("I miei sample", link in Il tuo studio; `app/studio/sample/`, `Libreria.tsx`): registra o carica, il browser converte
  (`lib/daw/samples.ts`: mono 44,1 kHz, silenzio tolto, max 30 s, WAV 16 bit `encodeWav16`), ascolti, nome, casella diritti
  obbligatoria, salva nel bucket privato `samples` (`<utente>/<id>.wav`, solo `audio/wav` fino a 3 MB) + tabella `samples`
  (migrazione 0013: RLS, si cambia solo il nome, percorso nella propria cartella, trigger 40 sample / 120 MB). Ascolta con
  URL firmato di 60 s, Rinomina, Elimina (riga poi file). Riga nella Privacy: i sample non scadono.
  **Passo 2 fatto (1 dic): canali Sample** `smp1`–`smp4` in `CHANNEL_IDS` (quindi mixer, FX, insert, Send, Solo, automazioni,
  stem li hanno già); `project.samples` = { smpN: { id, path, nome, durata, start, end, pitch } } (`normSamples`: solo percorsi
  `<uuid>/<uuid>.wav`), `pattern.smp` = { smpN: boolean[] } (solo righe con colpi; `isEmptyPattern` e `setPatternBars` li
  contano). Nel Beat una riga per sample usato (nome del sample, `toggleSample`) e **+ Sample** nella cella sotto le etichette
  (non aggiunge righe: il Beat resta nello schermo); `SampleCanale.tsx` = scegli dalla libreria / Prova, Inizio, Fine, Tono
  ±12 / Cambia / Togli. Motore: `Graph.sample()` (un colpo nuovo chiude il precedente con 5 ms di dissolvenza; tono = velocità),
  buffer in `lib/daw/sample-buffers.ts`, scaricati da `sample-cache.ts` (URL firmato, una volta per file; `renderAudio` li
  aspetta); `missingSamples` = "N mancanti". Mixer e Auto mostrano solo i canali Sample usati (`shownChannels`, `channelName`);
  stem con il nome del sample; il coach li vede in `describe()` ma non li scrive (`scrivi_pattern` lascia `smp`). **MIDI** (15 dic): una
  traccia per canale Sample col nome del sample, Do5 (nota 60, dove il Sampler di FL suona il file com'è) + Tono, canali 5–8, ogni colpo
  dura fino al colpo dopo della battuta (in FL: Cut itself).
  **Passo 3 fatto (2 dic): Adatta al tempo** nel pannello del sample: `fit` = ½, 1, 2, 4, 8, 16 battiti (`SAMPLE_FITS`) e
  `mode` resample (velocità e tono insieme) o stretch (durata senza tono). `samplePlayback(slot, bpm)` in `project.ts` dà
  rate/stretch/secondi; lo stretch è `lib/daw/stretch.ts` (`wsola`: finestre di 40 ms, ricerca ±6 ms; 30 s × 2 ≈ 0,75 s),
  calcolato da `prepareStretches` (in `sample-cache.ts`, dopo il download e 250 ms dopo ogni modifica, `stretchSig`) e tenuto
  in `sample-buffers.ts` per `stretchKey`; se il pezzo allungato non è ancora pronto quel colpo suona in resample. Coach: riga
  "adattato a N battiti".
  **Passo 4 fatto (2 dic): sample nei link e negli esercizi** (migrazione 0014): bucket pubblico `samples-pubblici`, cartella =
  codice del link (`<codice>/smpN.wav`), lo scrive e lo cancella solo chi possiede il link o l'esercizio con quel codice (nessuna
  lista per gli altri; si scarica con l'URL esatto). `lib/daw/share-samples.ts`: `shareSamples` (toglie le copie vecchie, copia
  `samples` → `samples-pubblici` con `copy(..., { destinationBucket })`, scrive `samples.smpN.pub` nella fotografia) e
  `unshareSamples`; li usano `Condividi.tsx` ed `Esercizio.tsx` (crea: prima la riga, poi la copia e l'aggiornamento della
  fotografia; Togli: prima le copie). `loadSample(path, pub)`: se l'originale privato non si legge (chi ascolta, lo studente)
  usa la copia pubblica; il `Player` scarica i sample all'apertura (non al tocco: iPhone). Lo studente che copia un esercizio
  sente i sample finché l'esercizio c'è. Riga nella Privacy.
  **Rifiniture (2 dic)**: forma d'onda nel pannello (`FormaOnda.tsx`: canvas dal buffer in memoria, la parte tagliata fuori è
  scura, trascini il bordo più vicino per inizio/fine, al rilascio si riascolta); tappa del tour "I tuoi suoni" (allora 17 tappe, 16 sul
  telefono) e lezione 8 "Il tuo primo sample" (coach `crea-v34`).
- **Sample in MP3** (3 dic, `docs/ADR-0003-sample-mp3.md`, deciso da Francesco, da confermare con Spencer): piano gratuito =
  MP3 128 kbps mono, fino a 5 minuti (`SAMPLE_MAX_SECONDS` 300), 40 sample e 60 MB; il WAV sarà del piano **Pro** (che non c'è
  ancora: il trigger `samples_limite` della migrazione 0015 rifiuta i sample nuovi non `.mp3`; bucket `samples` solo
  `audio/mpeg`, 6 MB). I WAV di prima restano. Encoder: `@breezystack/lamejs` 1.2.7 (**LGPL-3.0**, import dinamico = file a
  parte, citato nella Privacy, "Software di altri"). `lib/daw/mp3.ts`: `encodeMp3`, `mp3Offset` (ogni browser misura una volta
  il "silenzio nascosto" dell'MP3 decodificando `CAL`, un click di 835 byte: con Chrome 1105 campioni) e `trimMp3`, usato da
  `loadSample` per i percorsi `.mp3`: i colpi restano a tempo (test `sample-mp3.spec.ts`, prova `?p=sample-mp3`). Percorsi
  accettati `<uuid>/<uuid>.(wav|mp3)`; le copie dei link prendono l'estensione dell'originale.
- **Tracce audio nella Song** (3 dic, passo 1): **clip audio** come nella Playlist di FL. `project.clips` (max `MAX_CLIPS` 32) =
  { id, track `aud1`–`aud4`, bar, sample, path, nome, durata, start, end, gain 0–1,5 } (`normClips`); `AUDIO_TRACKS` sono canali in
  `CHANNEL_IDS` (Audio 1–4: mixer, FX, insert, Send, automazioni, stem; Mixer e Auto li mostrano solo se hanno clip, `channelUsed` in
  `ui.ts`). Una clip parte all'inizio della sua battuta e suona tutta alla sua velocità (niente stretch), solo in Song;
  `clipEndBar` / `clipSeconds`; `songLength` arriva fino alla fine dell'ultima clip. Motore: `Graph.clipsAt(bar, step, t, fresh)`
  (con `fresh` = primo step dopo Play o ritorno al marker: le clip già iniziate ripartono dal punto giusto), `Graph.clip`,
  `stopClips` allo Stop; `render.ts` le mette nell'export. UI: **+ Audio** nella Song (sceglie da I miei sample, parte dal marker
  ▶ sulla prima traccia libera), strisce sotto le battute (`.hw-clip`), pannello `ClipAudio.tsx` (Prova/Stop, forma d'onda per
  tagliare, battuta ±, traccia, volume, Togli). Coach: riga "Clip audio" in `describe()`. **Passo 2 fatto (3 dic): ● Registra audio**
  nella Song (`RegistraAudio.tsx`: traccia, casella diritti, consiglio cuffie): count-in, la canzone parte dal marker ▶ e il
  microfono entra nell'orologio del sequencer con un AudioWorklet (`lib/daw/mic-recorder.ts`, `MicRecorder`, `takeFrom`: ogni
  pezzo ha il suo istante). Allo Stop tengo l'audio da `engine.startedAt + outputDelay + inputLatency` (il ritardo delle cuffie e
  del microfono), `trimEnd` + `toSampleRate` (44,1 kHz), MP3 in I miei sample ("Rec battuta N · data", `userId` passato allo
  studio dalla pagina) e clip a quella battuta (`startAudioRec`/`finishAudioRec` in `useStudio.tsx`; `engine.extendTo` fa andare
  la canzone oltre la fine fino a 5 minuti). **Passo 3 fatto (3 dic)**: clip nei link di
  ascolto e negli esercizi (`shareSamples` copia anche le clip in `<codice>/clip-<id>.mp3`, una copia per registrazione, e
  scrive `clips[].pub`; `unshareSamples` elenca la cartella del link e la svuota tutta; il `Player` scarica anche le clip);
  forma d'onda dentro le strisce della Song (`ClipOnda.tsx`: ogni casella disegna la sua battuta di registrazione). **Rifiniture (4 dic)**:
  **A tempo** = `clip.shift` (±0,5 s, pulsanti ±1/±10 ms; + = parte dopo, − = salta i primi istanti; `clipsAt` lo toglie da
  `into`, `clipEndBar` lo conta), **Fade in / Fade out** (`fadeIn`/`fadeOut` fino a 4 s nel pannello; `clipFades` li accorcia se
  insieme superano la clip, `clipEnvelope` = il volume in un punto, usato da `Graph.clip` e dall'onda), zeri non salvati;
  **trascinare** la striscia nella Song sposta la clip (`clipDown` in `SongView.tsx`: battuta sotto il puntatore con
  `data-bar`; un clic senza movimento apre il pannello). Coach: "spostata di N ms", fade in `describe()`.
  **Scheda audio** (4 dic): nel pannello Registra il menu **Ingresso** (`lib/daw/audio-input.ts`: `listInputs`, i nomi arrivano
  dopo il permesso; `openInput` senza filtri, se il dispositivo non c'è più torna al predefinito), **Canale** Ingresso 1 / 2 /
  1 + 2 (`pickChannel`: splitter; prima i due canali si mescolavano, −6 dB con il microfono solo sull'1; con un ingresso mono
  solo l'1) e la **barra del livello** (`peakDb`, `levelWord`: rossa sopra −1 dB; nel pannello un collegamento a parte,
  `useInputMeter`, chiuso prima di registrare; durante la registrazione `MicRecorder.level()` / `micLevel`). Scelte in
  `ds-rec-ingresso` e `ds-rec-canale`. In cuffia ci si sente con il direct monitoring della scheda (lo studio non rimanda la voce).
  **Scheda audio ovunque** (9 dic): i controlli stanno in `components/Ingresso.tsx` (`useIngresso`, `SceltaIngresso`, `Livello`,
  `useInputMeter`) e servono anche a **I miei sample** e a **🎤 Audio** nel Roll: pulsante **🎚 Scheda audio** (la pagina non apre
  il microfono da sola; già aperto se hai scelto un ingresso). Lì registra `recordInput` (`audio-input.ts`: ingresso →
  `pickChannel` → `MediaStreamDestination` mono → `MediaRecorder`, `level()` per la barra mentre registri). Test `scheda-audio.spec.ts`.
- **Cancella il mio account** (27 dic, `docs/ADR-0006-cancella-account.md`, migrazione 0019): sezione "Il tuo account" in fondo a Il tuo
  studio (`app/studio/CancellaAccount.tsx`), si sblocca scrivendo CANCELLA. `deleteAccount` in `lib/account.ts`: `cleanProjectFiles` per
  ogni progetto, poi le cartelle dell'utente in `samples` e `audio` (`removeFolder`, anche le sottocartelle), poi `cancella_account()`
  (security definer, solo `auth.uid()`: il resto va via in cascade) e `signOut`; la home dice "account cancellato" (`?account=cancellato`).
  Niente service role key. Prova `?p=account`, `account.spec.ts`. La Privacy lo nomina in "Cancellare tutto".
  **Scarica i miei dati** (27 dic, stessa sezione): `exportData(db, userId)` in `lib/esporta-dati.ts` → `deep-studio-dati-<data>.zip`
  (`storeZip`): LEGGIMI, account, `progetti/` e `cronologia/` (un file per progetto, `nomeFile` senza caratteri vietati né doppioni),
  chat del coach per progetto, `sample/` (i file veri) e i JSON di link, esercizi, consegne mandate, segnalazioni, mix e analisi (senza
  i WAV dei mix). Ogni query filtra anche per `owner_id` (un admin legge le segnalazioni di tutti). Test in `account.spec.ts` e
  `esporta-dati.test.ts`.
- **Consumi del coach** (24 nov): pagina **/studio/consumi** (solo admin, link "Consumi" in Il tuo studio): costo, risposte,
  token per periodo (7/30/90 giorni), per persona (numero, niente email) e per giorno, stima al mese per persona e per 20
  amici. Legge la funzione `consumi_coach(giorni)` (migrazione 0010, security definer: solo totali, mai il testo; errore
  se non sei admin). Non conta ElevenLabs né i costi fissi.
- **Parere del coach**: `web/lib/daw/measure.ts` misura il render nel browser (stesse misure dell'analisi
  Python); `Daw.tsx` le manda a `/api/coach/crea` nel campo `misure` (solo per Claude, non salvate).
  **Voce** (9 dic): in Song, se ci sono clip audio, `listen()` in `useStudio.tsx` fa due render in più (`renderAudio` accetta un
  gruppo di canali: le tracce Audio, poi tutto il resto) e `measureVoice` misura il tratto delle clip: `voce_vs_beat_db`
  (LUFS della voce − LUFS del beat), `voce_low_db` (energia sotto 150 Hz), `voce_sibilanti_db` (5–10 kHz). Arriva in
  `misure.voce`; il server la manda a Claude come blocco a sé `[Misure della voce]`; riga Voce nel riquadro delle misure.
  Il prompt (`crea-v35`) ha la sezione "Voce e tracce audio" (catena voce sui canali Audio con i plugin dello studio, livelli,
  consigli di registrazione).
  **Intonazione delle clip** (10 dic, un autotune semplice, non in tempo reale): sezione Intonazione nel pannello della clip
  (`ClipAudio.tsx`: Forza 0–100%, Velocità Naturale 80 ms / Media 25 / Robot 0, 🎯 Intona, ↩ Originale). `lib/daw/pitch.ts`:
  `detectPitch` (YIN su una copia a 11 kHz, una misura ogni ~6 ms, 70–1000 Hz), `tuneRatios` (verso `nearestNote` nella
  `project.key`, senza Scala il semitono; isteresi contro lo sfarfallio, la Velocità è un filtro), `psola` (periodi tagliati sui
  picchi e rimessi più vicini o lontani: stessa durata), `intonation` (cent medi dalla nota). `tuneClip` in `useStudio.tsx` parte
  sempre dall'originale, salva una copia MP3 "… · intonata" in I miei sample (`saveSample`, lo stesso salvataggio delle
  registrazioni) e la clip passa a quella con `clip.orig` (la registrazione di prima) e `clip.tune` (la forza); `untuneClip` torna
  all'originale e si ricorda la copia in `clip.tuned`. **Una copia per clip** (11 dic): rifare Intona riscrive lo stesso file
  (`overwriteSample`: cancella e ricarica allo stesso percorso, la riga di `samples` resta) se la copia non la usa un'altra clip o
  un canale Sample del progetto, né una clip di un altro progetto (`contains` su `projects.data`); altrimenti ne crea una nuova.
  ↩ Originale non cancella la copia: Annulla e la Cronologia possono ancora puntarci. 60 s di voce ≈ 1 s di calcolo. Coach `crea-v37`; test `pitch.test.ts`, `registra-song.spec.ts`.
  **De-esser** (10 dic, 13° plugin, `deesser` in `plugins.ts`, gruppo EQ e dinamica): crossover Linkwitz-Riley (due biquad per
  banda; nel Web Audio il Q di lowpass/highpass è in dB: Butterworth = -3,01) a `freq` 3–10 kHz; solo la banda alta passa da un
  gain abbassato da un rilevatore fatto a mano (valore assoluto → lowpass 60 Hz → `deessCurve`, ratio 4:1, al massimo `range` dB),
  non dal compressore del browser, che ha un lookahead suo e sfaserebbe le bande. Coach `crea-v36` (catena voce: dopo il
  compressore; primo plugin se `voce_sibilanti_db` > -14), consiglio nella lezione 9. Test `plugins.test.ts` e in `mixer.spec.ts`.
- **Automazioni** (pagina Auto: Filtro, Volume, Send, Plugin; `Lane`, `laneValue`; suonano solo in Song e
  nell'export, `Graph.automateBar`). **Un punto per battito** (16 dic, `docs/ADR-0005-automazioni-per-battito.md`): le corsie
  hanno `song.length × AUTO_RES` (4) valori, indice = battuta × 4 + battito; il progetto porta `autoRes: 4` e `normalize`
  converte quelli senza (il punto della battuta va sul suo primo battito: suonano uguali); `laneValue` prende ancora la
  battuta (con la virgola); `rampBar` in `graph.ts` fa una rampa fino a ogni battito. Pagina Auto: griglia **Battute | Battiti**
  (`ds-auto-griglia`; con le Battute si scrive il primo battito, `data-point` se la battuta ha un punto qualsiasi; colonne con
  `data-b` = indice del battito); copia e incolla tengono i battiti. Coach: campo `battito` nei punti, `describe()` scrive
  `8.4` (`autoPos`, `crea-v44`). Test in project, coach-tool e `auto.spec.ts`. **Curve tra i punti** (18 dic, come la tensione delle
  automation clip di FL): `project.curves` = { `gruppo|corsia`: { indice del battito: -1..1 } } (`curveKey`, `laneCurve`; 0 = dritta e
  non si salva; `normCurves` tiene solo i tratti con un punto dopo), `curveShape` (+ = lenta, poi sale di colpo; − = veloce, poi si
  assesta); `laneValue(..., curve)`; in `graph.ts` `rampBar` fa 16 rampe per battuta (`RAMP_POINTS`), i plugin 16 punti (`PLUG_POINTS`).
  Pagina Auto: cursore **Curva** quando c'è una selezione (i tratti che partono da lì; doppio clic = dritta; un passo di Annulla a sé,
  `setCurve`); copia, incolla, Song + Automazioni e Svuota portano le curve. Coach: campo `curva` nei punti, `describe()` scrive
  `5=-0.80~+0.7` (`crea-v48`). Test in project, coach-tool e `auto.spec.ts`. **Forme pronte** (18 dic): con una selezione il menu
  **Forma** (`AUTO_SHAPES`, `autoShape(id, battiti, basso, alto)` in `project.ts`: Build, Discesa, Onda, Pompa ogni due battiti,
  Taglio sull'ultimo battito) stende la forma al posto dei punti della selezione, un passo di Annulla; basso e alto per corsia
  (`shapeRange` in `AutoView.tsx`: filtro -0,84 → 0, volume 0 → fader, send 0 → almeno 0,5, plugin 0 → 1). Coach `crea-v50`. Il coach le scrive (18 dic) con il campo `forme` della corsia in `scrivi_effetti` (`forma`, `da`, `a`, `basso`/`alto` facoltativi, stessi valori di base; sopra i punti, la fine allunga la canzone; `punti` non è più obbligatorio, né punti né forme = corsia cancellata; `crea-v52`). **Curva trascinando** (18 dic): strumento
  **◠ Curva** accanto a Matita e Gomma, o Alt + trascina senza strumento (come in FL): premi su un tratto e trascini su o giù, la riga
  si piega verso il puntatore (`segAt` dalla x, `bendStart`/`bendMove` sulla griglia in cattura, i numeri restano per la selezione;
  `setCurve(at, k, gesture)` = un passo di Annulla per gesto). Forma e Curva sono sempre nella barra (spente senza selezione): se
  comparissero la barra andrebbe a capo e la griglia scenderebbe mentre trascini sui numeri. Coach `crea-v51`. **Matita e Gomma** (14 dic, `AutoView.tsx`): uno strato `.hw-auto-draw` sopra la griglia;
  premi e trascini, la battuta viene dalla colonna sotto il puntatore e il valore dall'altezza sul suo cursore (`pointAt`), le
  battute saltate si riempiono in linea retta, il filtro si aggancia a 0 vicino al centro; `setPoints(pts, gesture)` in
  `useStudio.tsx` tiene tutto il gesto in un passo di Annulla (`lastEdit`). **Copia e incolla** (15 dic): clic o trascinamento sui
  numeri delle battute (Maiusc+clic = fino a lì) seleziona (`data-sel`); Copia/Ctrl+C tiene la forma in 0–1 (dal basso all'alto della
  corsia, così si incolla anche su un'altra: filtro → volume), Incolla/Ctrl+V dalla prima battuta selezionata, Duplica/Ctrl+D subito
  dopo, Canc toglie i punti, Esc deseleziona; i tasti li prende la sezione (`onKey`, non arrivano ai pad); un passo di Annulla per
  comando. Test `auto.spec.ts`. **Send** (10 dic): `project.sendAuto` con chiavi `canale.rev|dly|busN` (`SEND_KEYS`,
  `sendValue` = la manopola prima del primo punto); in `graph.ts` rampe dritte, il send verso un bus si crea anche a 0 se ha una
  corsia; togliendo il bus spariscono le sue corsie. **Plugin** (10 dic): `project.plugAuto` con chiavi
  `bersaglio:slot:plugin:manopola` (slot da 0, `plugKey`/`parsePlugKey`; la corsia 0–1 = dal minimo al massimo, `toUnit`/`fromUnit`
  in `plugins.ts`; dal 14 dic le frequenze con `log: true` (Cutoff, Freq, Tono, Mid Hz) vanno in ottave, anche le manopole del rack:
  il valore salvato resta in Hz; coach `crea-v41`);
  `automateBar` programma 16 punti per battuta (con la curva) (`PluginInstance.set(..., at)`, `PluginAt`); mentre automatizza,
  `applyInserts` non tocca gli slot con corsie e uscendo dalla Song le manopole tornano subito al loro valore. Non si automatizzano
  le manopole con `auto: false` (Bit, Drive, Durata del riverbero, Tempo del delay, Soglia e Max del De-esser: ricalcolano curve).
  Cambiare o togliere il plugin toglie le sue corsie (`dropStalePlugAuto`; `normalize` con `cleanPlugAuto`), spostarlo le porta con
  sé (`swapPlugAuto`). Coach: `parametro` send (campo `send`) e plugin (campi `slot`, `manopola`, valori 0–1) in `scrivi_effetti`
  (`crea-v39`); `describe()` le elenca. Test in project, coach-tool e `send.spec.ts`.
- **Copia e incolla nella Song** (18 dic, come la Playlist di FL): **⬚ Seleziona** (con il modo acceso clic e trascinamento sulle
  battute selezionano invece di dipingere; sempre Ctrl+clic inizia e Maiusc+clic allunga), `data-sel` sulle `.hw-bar-cell`; Copia/Ctrl+C
  tiene i pattern delle battute, Incolla/Ctrl+V dalla prima selezionata (la canzone si allunga se non ci stanno, fino a 256),
  Duplica/Ctrl+D subito dopo, Svuota/Canc, Esc deseleziona; i tasti li prende la sezione (`onKey` in `SongView.tsx`). `songWrite`/
  `songClear` in `useStudio.tsx`: un passo di Annulla per comando. Le clip audio non si copiano. **+ Automazioni** (18 dic, `ds-song-auto`, di base spento): Copia prende anche i punti delle
  corsie di quelle battute (`copyAuto` in `project.ts`: solo le corsie con punti nel tratto, a battiti), Incolla e Duplica li
  scrivono al posto di quelli che c'erano (`pasteAuto`, salta le corsie di plugin non più nello slot), Svuota li toglie
  (`clearAuto`); le corsie rimaste vuote spariscono. Coach `crea-v46`, `crea-v47`. Test `song-copia.spec.ts` e project.test. **Filtro…** (18 dic): con una selezione il menu della Song stende una forma pronta (Build, Discesa, Onda, Taglio; niente Pompa) sul filtro del master di quelle battute, con la sua curva (`songShape` in `useStudio.tsx`, stessi valori del menu Forma di Auto, un passo di Annulla). Il coach lo conosce (`crea-v54`): quando gli chiedi un build ti dice anche come farlo da solo con Seleziona + Filtro… → Build. La scritta della selezione (`.hw-song-sel .hw-hint`) è sempre al suo posto e non va mai a capo: se la barra cambiasse altezza le battute scenderebbero mentre trascini. **Col dito** (18 dic, `auto-telefono.spec.ts` con eventi touch veri): Matita e ◠ Curva non fanno scorrere la pagina; la selezione trascinando sui numeri di Auto libera la cattura del tocco (`releasePointerCapture`), quella della Song segue la battuta sotto il dito con `elementFromPoint` (prima col dito si selezionava solo la prima battuta). **Roll e Beat col dito** (22 dic, `roll-telefono.spec.ts`; l'aiuto `dito()` in `aiuto.ts`): nel Roll una nota nuova nasce solo quando alzi il dito o trascini di lato (`pending` in `useStudio.tsx`); se il browser annulla il tocco perché stai scorrendo (`pointercancel`) non si crea né si toglie niente, e finché non trascini di lato conta solo la riga della nota (prima scorrere sul Roll metteva una nota, o ne toglieva o accorciava una). Il pulsante Vel del Beat è largo da subito quanto "Vel 100%" (`.hw-vel-btn`): allargandosi al primo tocco mandava a capo la fila e i colpi scendevano sotto il dito. **Mixer col dito** (22 dic, `mixer-telefono.spec.ts`): i fader di canali e bus sono `components/hw/Fader.tsx`: con mouse e tastiera lo slider del browser, sugli schermi touch (`@media (pointer: coarse)`) uno strato `.hw-fader-touch` li rende relativi come nelle app DAW (si prendono solo dal cappuccio, ±22 px, e salgono di quanto muovi il dito; un tocco sul binario non fa niente). Prima il dito che scorreva il Mixer lungo ~2700 px finiva su un binario e il volume saltava lì. Le manopole (`Knob`) restavano già relative. **Cursori col dito** (22 dic, `auto-telefono.spec.ts`): in Auto senza strumento, sugli schermi touch, uno strato `.hw-auto-tap` sopra i cursori delle battute: una strisciata scorre la pagina, un tocco (meno di 10 px) mette il punto, per trascinare c'è la Matita (prima scorrendo la pagina Auto il dito metteva punti). Per tutti gli altri cursori del sito (Curva, clip, sample, lettore dei link) `components/CursoriDito.tsx` (in `app/layout.tsx`): se il browser annulla il tocco perché stai scorrendo (`pointercancel`) il cursore torna al valore di prima, con un evento input così React lo sa.
- **Sidechain regolabile** (15 dic): l'interruttore Sidechain in alto più **▾** (`Sidechain.tsx`, pannello `.hw-sc-panel`): Quanto
  (0–1, di quanto scendono), Durata (1–8 step, in quanto risalgono in linea retta), canali (`SC_TARGETS`: tutto tranne la batteria).
  `project.sc` = { depth, release, to } (`scOf`, `normSc`: uguale a `SC_DEFAULT` = 0,8 / 2,5 / bass+chords non si salva, i progetti di
  prima suonano uguale). In `graph.ts` ogni canale non di batteria ha il suo duck (`ducks[id]`), `sidechain()` abbassa solo quelli di
  `to`. Coach: `sidechain_quanto`, `sidechain_durata`, `sidechain_canali` in `scrivi_pattern`, riga nel `describe()` (`crea-v43`).
  Test in coach-tool e `sidechain.spec.ts`.
- **Cronologia**: `project_versions` (ultime 60 per progetto, trigger di pulizia); il browser salva una versione
  alla prima modifica, prima di ogni modifica del coach, ogni 10 minuti e a mano (`lib/daw/versions.ts`).
- **Voce**: `/api/voce` → ElevenLabs (variabili `ELEVENLABS_API_KEY`, opzionali `ELEVENLABS_VOICE_ID`,
  `ELEVENLABS_MODEL`), voci in `lib/voices.ts`; senza chiave si usa la voce del browser.
  Una voce alla volta (`lib/voice-client.ts`, 26 nov): ogni `speak` ha un numero; una frase nuova o `stopSpeaking` interrompono
  il download da ElevenLabs e l'audio arrivato tardi non suona (prima tour, lezioni e chat potevano parlare in due).
  **Frasi fisse dalla cache** (29 nov): tour (`lib/daw/tour.ts`, i dati di `Tour.tsx`), lezioni e saluto hanno un codice
  (`lib/voice-texts.ts`, hash FNV); il browser le chiede con `GET /api/voce?f=<codice>&v=<voce>&c=<versione>` (niente login, solo
  frasi della lista; `Cache-Control` s-maxage 1 anno: ElevenLabs le genera una volta per voce) e il lettore le suona mentre
  arrivano; `preloadVoice` prepara la tappa o il passo dopo. Le risposte della chat restano `POST /api/voce`. Un solo lettore
  audio, sbloccato al primo tocco (`unlockVoice`: sul telefono prima l'audio veniva bloccato e partiva la voce del browser).
  La voce del browser solo se scelta o con ElevenLabs non configurato (503); se ElevenLabs non risponde: silenzio.
  `/api/voce` è fuori dal middleware (una risposta con il cookie di sessione non deve finire nella cache condivisa).
- **Test** (`web/tests`): `unit/` con Vitest (project, midifile, zip, lezioni, coach-tool, midi, listen, scale, templates, voice, audio-midi, samples (anche MP3), stretch, audio-input, measure-voice, plugins (de-esser), pitch (intonazione); `vitest.config.mts`; clip audio in project.test, mic-recorder);
  `e2e/` con Playwright (registra-song usa il microfono finto di Chromium; `playwright.config.ts`: fa la build con un Supabase finto e apre `/prova-studio`, una pagina
  che esiste solo con `DS_PROVA=1`, altrimenti 404; progetti di prova con `?p=starter|empty|user|export|tour|segnala|pesto|send|ascolta|progetti|sample|sample-link|sample-mp3|ascolta-sample|esercizio|esercizio-loggato|esercizio-copiato|studente|consegne|modello-<id>` (modello-deep… = un progetto modello; ascolta = il lettore del link; pesto = mix sbagliato apposta, send = lead che si sente solo dal send);
  la rete verso database e coach è finta, aiuti in `aiuto.ts`). Le prove controllano risultati, non millisecondi.
- **Stati del job** (enum `job_status`): `in_coda → in_analisi → separazione_stem → coach → pronta`,
  più `errore`. L'utente crea solo job `in_coda` e può rimettere in coda un job in errore con
  `retry_job(id)`; tutti gli altri cambi di stato li fa il worker.
- **Stadi** nel database: `idea_grezza`, `mix_a_meta`, `finita` (nell'analisi: "idea grezza",
  "mix a meta'", "finita").
- **Limite file**: un WAV 24 bit di 6 minuti pesa ~100 MB; il piano Free hosted di Supabase ha un
  limite di 50 MB per file (per gli utenti veri serve il piano Pro, P6).
- Le soglie dei "checks" nell'analisi sono provvisorie: si tarano sulle note gold (P2).

## Prossimi passi (chiesti da Francesco l'11 nov 2026, da fare alla ripresa)

> **Promemoria per Francesco** (chiesto il 16 dic): mandare all'amico il messaggio della **seconda prova dell'export in FL**
> (`docs/MESSAGGIO-AMICO-EXPORT.md`, sezione "Seconda prova"). Ricordarglielo a ogni ripresa e a fine giornata finché non
> dice che l'ha mandato; poi togliere questa riga. Il messaggio è aggiornato al 31 dic (curve, forme
> pronte, ◠ Curva, Filtro… nella Song, Pompa, coach che suggerisce Filtro…, le correzioni col dito del 22 dic, dal 26–27 dic
> barra in cima col ▶, coach, lezioni col dito, scheda più bassa, Leggi tutto, e dal 28–31 dic il punto 8 sul computer: Tasti
> rapidi, Riprendi da dove eri, studio senza mouse, Scarica i miei dati): si può mandare così.

1. ~~Plugin~~ **fatto il 12 nov**: 8 slot di insert per canale e master (`web/lib/daw/plugins.ts`), 12 plugin
   (dal 10 dic 13 con il De-esser) (EQ, Compressore, Saturazione, Lo-fi, Chorus, Phaser, Auto filter, Tremolo, Auto-pan, Delay, Riverbero,
   Stereo); pulsante FX nel Mixer.
2. ~~Tasto REC in alto~~ **fatto il 12 nov**: REC e "Registra" sono lo stesso interruttore (fanno partire il Play).
3. ~~Vista Accordi~~ **tolta il 12 nov**: accordi e Chord synth nella scheda Chord del Roll.
4. ~~Suoni nuovi~~ **fatti il 13 nov**: basso 7 suoni, accordi 6, lead 8, kit 6 (nomi e descrizioni in
   `project.ts`: `BASS_WAVES`, `CHORD_STYLES`, `LEAD_SOUNDS`; kit in `kits.ts`). Tastiera senza interruttore:
   nel Roll suona le note, altrove i pad.
5. ~~Solo~~ **fatto il 13 nov**: pulsante S nel Mixer, nelle righe del Beat e nel Roll; Ctrl+clic per più canali;
   vale in Pattern e Song, non si salva e non entra nell'export.
6. ~~Suono per pattern~~ **fatto il 13 nov**: interruttore Tutti / Solo X nei synth del Roll (`patterns.X.sounds`,
   `soundOf()` in `project.ts`); pulsanti dei pattern anche nel Roll.

**Per il 14 nov (chiesto da Francesco il 13 nov):**
- Controllo generale dello studio con Francesco (tutte le viste, suoni, Solo, plugin, export, coach).
- ~~Link per gli amici~~ **fatto il 14 nov**: https://deep-studio-azure.vercel.app (Accedi con link magico; al primo
  login si apre subito un progetto con il tour). Le segnalazioni arrivano in /studio/segnalazioni (dal 19 nov).
- ~~Pulsante "Segnala un problema"~~ **fatto il 17 nov** (vedi "Cose da sapere").
  Prima segnalazione (17 nov, Francesco): "non riesco a mettere gli effetti sul lead" dal Roll → ~~fatto~~: pulsante FX
  accanto al nome del synth nel Roll (`fxJump` in `Daw.tsx`), apre il Mixer con gli insert di quello strumento.
- ~~Tutorial~~ **fatto il 14 nov**: tour guidato del coach alla prima apertura dello studio (vedi "Cose da sapere").
- ~~Count-in~~ **fatto il 14 nov**: REC da fermo suona 4 click (una battuta, il primo più acuto) e poi parte;
  il display conta 4-3-2-1; interruttore "1234" accanto a Registra (scelta salvata nel browser). Click in
  `graph.ts` (`click()`, dritto alle casse, non entra nell'export), conto in `engine.ts` (`start(fromBar, countIn)`).

**Prova di un amico (15 nov):**
- ~~Automazioni che "saltano" al cambio di pattern~~ **corretto**: la rampa del filtro finiva esattamente all'inizio della
  battuta dopo; per un arrotondamento a volte veniva cancellata e il filtro restava fermo tutta la battuta (a 120, 128,
  140 BPM; anche nell'export). Ora finisce 1 ms prima (`automateBar` in `graph.ts`).
- ~~Legato del lead: note che si sovrappongono~~ **corretto**: con Legato una nota nuova chiude quelle di prima
  (`voiceGain` in `graph.ts`, come un synth mono; le note dello stesso step restano insieme); l'ultima nota tiene al
  massimo fino a fine battuta. Il basso è sempre mono.
- ~~Non si capisce dove si scrivono gli accordi~~ **fatto**: riga Chord nel Beat (un accordo per battito); le righe Bass,
  Lead e Chord del Beat portano al Roll con un clic.
- ~~Routing del mixer~~ **fatto il 15 nov**: 4 bus come in FL (`buses`, `mixer.X.out`, insert sui bus; ADR); nei
  progetti nuovi la batteria entra nel bus Drums. Uscita sotto ogni canale, "+ Bus" nella striscia del Master.

**17 nov:** ~~Lunghezza delle note nel Roll~~ **fatta** (vedi "Cose da sapere"). ~~Annulla/Ripeti~~ **fatto**: Ctrl+Z,
Ctrl+Y / Ctrl+Shift+Z e i pulsanti ↶ ↷ accanto a Versioni; pila di 100 passi in `Daw.tsx` (`remember`, `undoEdit`,
`redoEdit`): ogni `update` salva il progetto di prima, le modifiche entro 450 ms diventano un passo solo; il coach e i
ripristini sono sempre un passo a sé. Non si salva tra una visita e l'altra. ~~Velocity e accenti~~ **fatti** (vedi
"Cose da sapere").

**Per il 27 nov (chiesto da Francesco il 26 nov, dopo la prova della voce):**
- ~~Voce che parte subito~~ e ~~sempre la stessa voce~~ **fatte il 29 nov** (vedi "Voce" in "Cose da sapere"); da provare sul telefono.
  Appunti di prima: **Voce che parte subito**: tra il cambio di step e la voce passava circa un secondo. Piste: il browser aspetta tutto
  l'audio (`res.blob()` in `voice-client.ts`) invece di suonarlo mentre arriva (`/api/voce` è già in streaming); i testi del
  tour e delle lezioni sono fissi, quindi si possono preparare prima (cache) invece di generarli a ogni clic.
- **Sempre la stessa voce**: ogni messaggio sembra letto da una voce diversa. Piste: quando ElevenLabs non risponde in tempo
  si ripiega sulla voce del browser (un'altra voce); controllare i log di `/api/voce` (502?) e scegliere una sola voce per
  tutto lo studio (oggi c'è la scelta nella chat, `ds-coach-voce-id`).
- ~~Design delle pagine d'ingresso~~ **fatto il 30 nov** (scelto con Spencer lo stile "Club di notte"): sfondo con luce viola e
  azzurra (`.ds-glow` su body con `:has`), titolo grande a sfumatura, e l'onda `components/Onda.tsx`: canvas con linee fitte a
  puntini che respirano, due curve luminose e scintille, lenta, come il video di riferimento di Francesco; si ferma quando non
  si vede e per chi chiede meno animazioni. `playing` = false (lettori di ascolto ed esercizio, `Player.tsx`) la fa rallentare
  e abbassare con Stop. Home (`app/page.tsx`) con testo nuovo, Accedi ("Entra nello studio."), lettori dei link.

**Idee per i prossimi giorni (lista del 17 nov; ✱ = consigliate per prime):**
- Studio: ~~scala nel Roll~~ **fatta il 20 nov**; ~~progetti modello per genere~~ **fatti il 21 nov**; ~~quantize e velocity nel Roll~~ **fatti il 21 nov** (corsia Vel per step);
  ~~duplica/rinomina/cancella progetti~~ **fatto il 21 nov**; ~~tastiera MIDI vera~~ **fatta il 18 nov**; ~~pattern da 2 o 4 battute~~ **fatti il 18 nov**; ~~export MIDI e
  degli stem~~ **fatto il 18 nov**; ~~più strumenti~~ **fatti il 19 nov** (tom, shaker, Lead 2; il pad c'era già negli accordi); sample propri (**decisi l'1 dic**, passo 1 fatto: vedi "Sample propri" in "Cose da sapere"); ~~Roll più
  comodo~~ **fatto il 18 nov** (Ctrl/Shift + trascina seleziona; frecce sposta, Shift = ottava o battito; Ctrl+C/X/V/D/A,
  Canc; `rollKey` e `placeNotes` in `Daw.tsx`; ogni comando è un passo di Annulla; restano quantize e velocity per nota); ~~automazioni del volume~~ **fatte il 18 nov** (`volAuto`: master,
  canali e bus, 0–1 come il fader; pagina Auto con Filtro/Volume; mute e solo vincono; ~~send e plugin~~ **fatti il 10 dic**, vedi "Automazioni" in "Cose da sapere"); ~~send verso i bus~~ **fatto il 19 nov**; ~~bus dentro bus~~ **fatto il 20 nov**; ~~metronomo~~ **fatto il 18 nov** (pulsante Metro accanto a 1234; `engine.metronome`, click su ogni battito con
  `graph.click`, non entra nell'export).
- Coach: ~~lezioni guidate~~ **fatte il 18 nov**; ~~parere in tempo reale~~ **fatto il 19 nov** (vedi "Cose da sapere").
- Controllo generale (23–24 nov): fatti i punti 1–6, 8 e il link di ascolto del 7; ~~il resto del 7 (Mix WAV, Stem e MIDI in
  FL Studio)~~ **provato da un amico di Francesco il 6 dic** (`docs/MESSAGGIO-AMICO-EXPORT.md`): il Mix WAV suona uguale al
  browser, gli stem e i MIDI vanno bene in FL. Unico appunto: le tracce MIDI vuote (Bass, Lead 2) → dal 9 dic il MIDI ha solo
  gli strumenti che suonano. **Seconda prova** (messaggio pronto il 16 dic, aggiornato il 18, il 25, il 27 e il 31 dic, stesso file): tracce MIDI dei sample, Mix MP3, sidechain
  regolabile, automazioni con Matita, copia, curve, forme pronte e Filtro… nella Song, coach, dito sul telefono; da mandare all'amico.
- **Controllo generale del 18 dic** (foto di ogni vista a 390 px, 1366×650 e 1920×1080 più misure automatiche di cosa esce dallo
  schermo o dal suo riquadro): nessun errore in console; sistemati "● Registra" che usciva dal pulsante, "Limiter a riposo" tagliato nel
  Master (ora va a capo), "Open hat" attaccato a S nel Beat, mixer del telefono a tre strisce per riga (era a due, ~1000 px più lungo).
- **Controllo generale del 22 dic** (stesso giro dopo le correzioni col dito): nessun errore in console, niente fuori dallo schermo o dai
  riquadri; la spiegazione sotto Auto sul telefono dice come si fa col dito (`.hw-touch-only`, visibile solo con `pointer: coarse`).
- **Controllo generale del telefono del 27 dic** (dopo barra con ▶, coach e scheda della lezione): nessun errore in console, niente fuori
  dallo schermo o dai riquadri; le spiegazioni lunghe sotto Song (458 px) e Auto (206 px) ora sono `Spiega.tsx`: sul telefono tre righe
  e **Leggi tutto ▾** (80 px), sul computer intere. Stesso giro sulle pagine fuori dallo studio (home, Accedi, Privacy,
  link di ascolto, I miei sample, esercizio, consegne, scheda dello studente): niente fuori dallo schermo, nessun errore; in I miei
  sample mancava lo spazio tra testo e pulsanti (`.ds-libreria`). **Privacy aggiornata** (27 dic, "Chi ci aiuta"): Claude riceve domanda,
  ultime risposte, descrizione del progetto e (col parere) le misure, mai l'audio; chat salvata col progetto; ElevenLabs solo il testo
  da leggere; Parla = riconoscimento vocale del browser (Chrome manda la voce ai server di Google).
- **Controllo di Il tuo studio** (28 dic): la pagina ora è `app/studio/StudioHome.tsx` (riceve i dati; `page.tsx` li legge con il login),
  così la prova la apre con dati finti (`?p=studio`, `studio-home.spec.ts`, 390 e 1366 px). Sistemati: pulsanti dei progetti che un nome
  lungo mandava a capo a sinistra (`.ds-studio-list`: a destra dai 600 px), Apri prima di Rinomina/Duplica/Elimina, pulsanti piccoli
  negli esercizi e nei mix (sul telefono erano tre righe), spazio sopra i modelli, BPM con la virgola (118,5).
- **Controllo delle pagine admin** (29 dic): come Il tuo studio, il disegno sta in `segnalazioni/SegnalazioniView.tsx` e
  `consumi/ConsumiView.tsx` (le `page.tsx` controllano l'admin e leggono), prove `?p=segnalazioni|consumi`, `admin.spec.ts` (390 e
  1366 px). Sistemati: "1 risolta" e "1 risposta" al singolare, niente "vista ?" senza vista, Risolta/Riapri piccoli, i sei numeri
  dei Consumi 3 per riga sul computer (prima 5 + 1 da solo) e 2 sul telefono (prima uno sotto l'altro, ~250 px in più).
- **Controllo del percorso FL Studio** (29 dic): Nuova analisi, analisi pronta (con stem e voce, coach) e job in errore con dati finti
  (`?p=nuova|analisi|analisi-errore`, `analisi.spec.ts`, 390 e 1366 px): niente fuori dallo schermo. Sistemati in `AnalysisResults.tsx`:
  riquadri a righe piene (`.ds-tiles` 4 per riga, `.ds-tiles--6` della voce in una riga, 3 sotto i 900 px, 2 sul telefono; prima 6 + 2),
  true peak sopra lo zero con il + (+0,3 dBTP), tempo senza decimali (124 BPM).
- Prodotto: ~~pagina delle segnalazioni nel sito~~ **fatta il 19 nov** (/studio/segnalazioni); ~~link di ascolto pubblico~~ **fatto il 20 nov**; ~~email di accesso con
  SMTP~~ **fatta il 25 nov** (Gmail dedicato deepstudio.app, password per le app solo in Supabase; guida in
  `docs/EMAIL-ACCESSO.md`; le prime email finiscono nello spam: "Non è spam"; più avanti dominio nostro + Resend); controllo generale dello studio (dal 14 nov).
- **Area beat, lezioni e canto** (richiesta del 26 nov): piano in `docs/PIANO-BEAT-CANTO.md` (fase 1 modalità lezione,
  forma d'onda, audio → MIDI; fase 2 canto con ElevenLabs Music solo dopo il loro sì scritto; fase 3 cambio voce dopo le
  prove). ~~Modalità lezione~~ **fatta il 26 nov** (vedi "Cose da sapere"; ~~l'insegnante vede le copie degli
  studenti, con il loro consenso~~ **fatto il 9 dic**: consegne, ADR-0004). Da fare: leggere i termini di ElevenLabs (la rete della sessione non li apriva).
  Idea per più avanti (26 nov, solo teoria, in secondo piano): se la piattaforma diventa pubblica, **gruppi** creati da
  insegnanti/capigruppo che seguono i loro studenti nell'app (vedere i lavori, consegne, consenso; minori di 14 anni = genitori).
- Codice: ~~dividere `Daw.tsx`~~ **fatto il 18 nov** (vedi "Studio nel browser"); ~~test nel repo~~ **fatti il 18 nov** (vedi "Cose da sapere"); M2 worker su Modal (serve Spencer).

Fatti l'10–11 nov: marker di inizio della canzone, tastiera musicale (typing keyboard), Roll con Bass/Lead/Chord,
registrazione quantizzata, lead polifonico (6 voci), accordi sovrapposti (3 per battito), limiter, 16 pattern,
canzoni fino a 256 battute.

## Milestone

- **M1 · Scheletro** (ora): login, upload mix e stem, stato del job in tempo reale, pagina privacy.
  Prompt passo per passo in `docs/PROMPT-M1.md`.
- **M2 · Analisi**: worker Modal + JSON 1.0 in `analyses` (serve la conferma dello stack da Spencer).
  Intanto c'è `analysis/worker_locale.py`: stesso lavoro, ma gira sul PC (niente Demucs, niente coach),
  e la pagina del job mostra i risultati (`web/components/AnalysisResults.tsx`) quando è "pronta".
- **M3 · Coach**, **M4 · Note e memoria**: vedi `docs/USER-STORIES-FASE1.md`.
