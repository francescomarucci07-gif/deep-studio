# ADR-0004 · Consegne: lo studente manda il suo lavoro all'insegnante

Data: 9 dic 2026 · Proposto da: Claude per Francesco · **Scelto da Francesco il 9 dic 2026** (tocca dati personali e RLS:
da far confermare a Spencer)

## Contesto

Con la modalità lezione (26 nov, migrazioni 0011–0012) l'insegnante crea un esercizio e lo studente lo copia nel suo
studio. Mancava il ritorno: l'insegnante non può vedere cosa ha fatto lo studente. La copia è un progetto dello studente,
privato per la RLS di `projects`, ed è giusto che resti così: lo studente deve scegliere cosa far vedere (consenso).

## Opzioni

1. **Aprire il progetto vivo all'insegnante**: una policy su `projects` che lascia leggere all'insegnante le copie dei suoi
   esercizi. Semplice, ma l'insegnante vedrebbe ogni modifica in tempo reale, anche le prove a metà, senza che lo
   studente lo decida; e una policy in più su `projects` (la tabella più importante) è un rischio.
2. **Fotografia mandata dallo studente** (come i link di ascolto): una tabella `consegne` con una copia del progetto nel
   momento in cui lo studente preme "Manda". Lo studente decide quando, può aggiornarla o ritirarla.
3. **Esportare e mandare un file** (WAV o link di ascolto via chat esterna): niente database, ma fuori dall'app e senza
   ordine per l'insegnante.

## Decisione

Opzione 2 (migrazione `0016_consegne.sql`):

- Tabella `consegne` (una per progetto): studente (`owner_id`), esercizio, progetto, `codice` casuale, **nome** scelto
  dallo studente (l'insegnante non vede email né account), messaggio, fotografia `data`.
- **RLS**: lo studente vede, crea, aggiorna e cancella solo le sue; può mandare solo un suo progetto copiato da quell'esercizio
  (`projects.esercizio_id`). Dal sito si cambiano solo nome, messaggio, fotografia e data.
- L'insegnante legge con `consegne_esercizio(id)` e `consegne_conteggio()` (security definer: controllano che l'esercizio
  sia suo; non restituiscono `owner_id` né `project_id`). Non c'è nessuna policy nuova su `projects`.
- I sample e le registrazioni dello studente vanno nella cartella `<codice>` del bucket `samples-pubblici` (la policy della
  0014 ora vale anche per le consegne); quelli dell'insegnante restano la copia dell'esercizio.
- "Ritira" = togliere il consenso: cancella le copie dei file e la riga.

## Conseguenze

- L'insegnante ascolta in **/studio/esercizi/<codice>** (link "Consegne" in I miei esercizi), con il lettore dei link.
- Se l'insegnante cancella l'esercizio, le consegne spariscono (cascade). Le copie dei file nella cartella della consegna
  le toglie il browser dell'insegnante prima (9 dic, migrazione 0018): l'insegnante può elencare e cancellare (non scrivere)
  le cartelle delle consegne dei suoi esercizi (`cartella_consegna_mia`, security definer, risponde solo sì o no).
  "Togli" dell'esercizio chiede conferma e fa `unshareConsegne` + `unshareSamples`; "Elimina" del progetto fa
  `cleanProjectFiles` (link di ascolto, esercizio con le sue consegne, consegne mandate da quel progetto), poi cancella.
  Se il browser si chiude a metà possono restare file: per allora una pulizia lato server.
- **Risposta dell'insegnante** (migrazione `0017_consegne_risposta.sql`, stesso giorno): colonne `risposta` e `risposta_at`
  nella riga della consegna; lo studente le legge ma non le può cambiare, l'insegnante le scrive con
  `consegna_rispondi(codice, testo)`. Niente voto: un testo basta per ora.
- Non ancora: aprire la consegna come progetto nello studio dell'insegnante, notifiche (oggi lo studente vede la risposta
  quando riapre il progetto).
- Studenti minori di 14 anni: in Italia il consenso per i servizi online lo danno i genitori. Prima di aprire la piattaforma
  alle scuole serve una decisione (vedi l'idea dei "gruppi" in CLAUDE.md).
