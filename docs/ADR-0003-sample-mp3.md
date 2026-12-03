# ADR-0003 · Sample in MP3 nel piano gratuito, WAV nel piano Pro

Data: 3 dic 2026 · Proposto da: Claude per Francesco · **Deciso da Francesco il 3 dic 2026** (tocca P6: storage e costi;
da far confermare a Spencer)

## Contesto

Con le tracce audio nella Song (clip, 3 dic) le registrazioni non sono più colpi da pochi secondi: una strofa cantata o un
giro di chitarra durano minuti. L'ADR-0002 salvava i sample in WAV mono 16 bit, al massimo 30 secondi.

- Un minuto di WAV mono 44,1 kHz pesa **~5,3 MB**; il piano Free di Supabase ha **1 GB di storage in tutto** (per tutti gli
  utenti) e il Pro 100 GB.
- Link di ascolto ed esercizi scaricano i sample all'apertura: file grossi = attesa, soprattutto sul telefono.
- Il prodotto non ha ancora un piano a pagamento; Francesco vuole una differenza che sia un incentivo per il Pro.

## Opzioni

1. **WAV per tutti** con limiti bassi (2 minuti, 150 MB a persona): qualità piena, ma 5–6 persone attive riempiono il
   piano gratuito.
2. **MP3 128 kbps mono** (~0,95 MB al minuto, 5 volte meno): qualità buona per voci e loop, compatibile con tutti i browser.
   Il browser sa leggerlo ma non crearlo: serve un encoder. Tutti quelli MP3 sono LAME, licenza **LGPL-3.0**.
3. **Opus o AAC** con gli encoder del browser (MediaRecorder, WebCodecs): niente libreria, ma il formato cambia da browser a
   browser (Safari fa AAC, Chrome Opus) e WebCodecs audio non c'è dappertutto.

## Decisione

- **Piano gratuito: MP3 128 kbps mono**, creato nel browser con `@breezystack/lamejs` 1.2.7 (LGPL-3.0, JavaScript puro,
  nessuna dipendenza). Fino a **5 minuti** per registrazione, **40 sample e 60 MB** a persona.
- **Piano Pro: WAV** (quando ci sarà): stessa libreria di sample, file in WAV 16 bit, limiti più alti.
- **Export per tutti in WAV e MP3**: Mix WAV 24 bit (per FL Studio e il mastering) e **Mix MP3 320 kbps** (da mandare o
  caricare). Gli stem restano WAV.
- I WAV salvati prima di oggi restano e funzionano (anche nei link: il bucket pubblico accetta tutti e due).

## Conseguenze

- **Licenza LGPL**: non è l'AGPL esclusa dalla regola del progetto. La rispettiamo così: la libreria si carica come file a
  parte (import dinamico, solo quando si salva un sample o si esporta in MP3), non è modificata, ed è citata con il link
  al codice nella pagina Privacy ("Software di altri").
- **Il silenzio nascosto**: ogni MP3 comincia con qualche centinaio di campioni in più (con Chrome 1105, 25 ms), che
  manderebbero fuori tempo i colpi. `lib/daw/mp3.ts` lo misura una volta per browser (decodifica un click MP3 di 835 byte
  incluso nel codice e cerca dove è finito) e `trimMp3` lo toglie da ogni nostro MP3 quando si apre (`sample-cache.ts`).
- **Database** (migrazione 0015): bucket `samples` solo `audio/mpeg` fino a 6 MB; `samples-pubblici` MP3 e WAV; durata
  fino a 300,5 s; il trigger `samples_limite` rifiuta i sample nuovi che non sono `.mp3` e conta 60 MB. Quando arriverà il
  Pro, il trigger guarderà il piano della persona (tabella o colonna da decidere) e il bucket accetterà di nuovo `audio/wav`.
- **Qualità**: l'MP3 perde un po' di dettaglio sugli acuti; per voci, chitarre e loop non si sente nel mix. Ricodificare un
  MP3 (export MP3 di un progetto con sample MP3) aggiunge una piccola perdita: per lavori seri c'è il Mix WAV.
- **Costi**: con 60 MB a persona, il piano Free regge circa 15 persone che riempiono tutto lo spazio; con il Pro
  (25 $/mese, 100 GB) circa 1.600.
