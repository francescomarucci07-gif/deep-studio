# ADR-0006 · Cancella il mio account

Data: 27 dicembre 2026 · Stato: deciso da Francesco, da confermare con Spencer

## Contesto

La Privacy diceva "scrivici e cancelliamo tutto": funziona con pochi amici, ma il GDPR chiede che cancellare i propri dati
sia facile, e farlo a mano vuol dire toccare database e bucket uno per uno. Su Vercel non c'è la service role key di
Supabase (oggi nessuna funzione del server la usa).

## Opzioni

1. **Route del server con la service role key** (`auth.admin.deleteUser`): serve un segreto in più su Vercel, con poteri su
   tutto il database.
2. **Funzione nel database `cancella_account()`** (security definer, cancella solo `auth.uid()`), chiamata dal browser
   dopo che il browser ha tolto i file con i permessi che l'utente ha già.
3. Restare a "scrivici".

## Decisione

Opzione 2 (migrazione 0019, `lib/account.ts`, `app/studio/CancellaAccount.tsx` in fondo a Il tuo studio). Il pulsante
si sblocca scrivendo CANCELLA. Ordine: copie dei link, esercizi e consegne in `samples-pubblici` (`cleanProjectFiles` per
ogni progetto), cartella dell'utente in `samples` e in `audio` (anche le sottocartelle), poi `cancella_account()`: tutte
le tabelle con `owner_id` hanno `on delete cascade`.

## Conseguenze

- Non si torna indietro: niente "cestino" né periodo di attesa.
- Con l'account se ne vanno anche le righe di `coach_messages`: i Consumi del coach per gli admin non contano più i suoi
  costi passati.
- Chi ha copiato un esercizio dell'utente tiene la copia (`projects.esercizio_id` torna null), ma non sente più i sample
  dell'insegnante (le copie pubbliche se ne vanno con l'esercizio), come quando l'insegnante toglie l'esercizio.
- Se il browser si chiude a metà, restano le righe ma mancano alcuni file: si riprova con lo stesso pulsante (i passi
  già fatti trovano cartelle vuote).
- Se un giorno servirà la service role key sul server, si potrà spostare tutto in una route senza cambiare l'interfaccia.
