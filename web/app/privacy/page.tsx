export const metadata = { title: "Privacy · Deep Studio" };

// Testo dalla storia 5 di docs/USER-STORIES-FASE1.md (bozza, da confermare con Spencer).
export default function Privacy() {
  return (
    <section className="ds-module">
      <h1 className="ds-module-title">Privacy</h1>
      <div className="ds-prose">
        <p className="ds-heading">La tua musica resta tua.</p>

        <h2>Cosa carichi</h2>
        <p>
          Il mix della tua traccia e, se vuoi, gli stem. Servono solo per misurarli e darti le note del coach.
        </p>

        <h2>Chi li vede</h2>
        <p>
          Solo tu. I file stanno in uno spazio privato collegato al tuo account: nessun altro utente può aprirli, e
          noi non li ascoltiamo, salvo che tu ce lo chieda (per esempio per risolvere un problema tecnico).
        </p>

        <h2>Per quanto tempo</h2>
        <p>
          L’audio viene cancellato dopo <strong>30 giorni</strong> dal caricamento. Restano le misure (numeri come
          loudness e bilanciamento) e le note, così puoi confrontare le versioni della traccia.
        </p>
        <p>
          I <strong>sample</strong> che registri o carichi per usarli nello studio (I miei sample) sono diversi: restano
          finché li cancelli tu, perché i tuoi progetti li usano. Sono privati come il resto: li senti solo tu. Quando li
          salvi confermi di avere i diritti per usarli (li hai fatti tu, o hai il permesso di chi li ha fatti). Se crei un
          link di ascolto o un esercizio da un progetto che li usa, ne facciamo una copia legata a quel link: la sente chi ha
          il link, e quando togli il link la copia viene cancellata. I sample nuovi si salvano in MP3 (circa 1 MB al
          minuto), fino a 5 minuti l’uno e 60 MB in tutto.
        </p>
        <p>
          Se fai un <strong>esercizio</strong> e lo mandi all’insegnante (“Manda all’insegnante”), l’insegnante riceve una
          fotografia del progetto com’era in quel momento, con il nome e il messaggio che scrivi, e una copia dei sample e
          delle registrazioni che usi lì. Non vede la tua email, gli altri tuoi progetti né quello che cambi dopo. Puoi
          ritirarla quando vuoi: la fotografia e le copie vengono cancellate. Se l’insegnante toglie l’esercizio, le
          consegne spariscono.
        </p>

        <h2>Cosa non facciamo</h2>
        <p>
          Non usiamo la tua musica per addestrare modelli di intelligenza artificiale. Non la condividiamo con
          nessuno senza il tuo consenso esplicito.
        </p>

        <h2>Chi ci aiuta</h2>
        <p>
          Database e file sono su Supabase, in un data center nell’Unione Europea. Le misure vengono calcolate su
          Modal.
        </p>
        <p>
          Le risposte del coach le scrive Claude (Anthropic). Quando gli scrivi o chiedi un parere riceve la tua domanda,
          le ultime risposte della chat e una descrizione del progetto (note, suoni, mixer, effetti, automazioni, i nomi
          dei tuoi sample); se chiedi un parere sul mix, anche le misure (loudness, bilanciamento, picchi). Non riceve mai
          l’audio. Le domande e le risposte restano salvate con il progetto, così il coach si ricorda la conversazione.
        </p>
        <p>
          Se accendi la voce del coach, il testo da leggere va a ElevenLabs, che lo trasforma in voce: riceve solo quel
          testo, non il progetto né l’audio. Il pulsante <strong>Parla</strong> usa il riconoscimento vocale del tuo
          browser: per trasformare la voce in testo alcuni browser (Chrome, per esempio) la mandano ai server di chi li fa.
          Se non vuoi, scrivi invece di parlare.
        </p>

        <h2>Software di altri</h2>
        <p>
          Lo studio usa alcune librerie libere, che girano nel tuo browser: Basic Pitch di Spotify (Apache-2.0) per
          trasformare l’audio in note, e LAME (attraverso{" "}
          <a href="https://github.com/shijinyu/lamejs">lamejs</a>, licenza LGPL-3.0) per creare gli MP3. Il codice di
          lamejs è usato senza modifiche, in un file a parte, e si trova al link qui sopra.
        </p>

        <h2>Cancellare tutto</h2>
        <p>
          Puoi cancellare il tuo account e tutti i tuoi dati quando vuoi, da solo: in fondo alla pagina Il tuo studio c’è
          “Cancella il mio account”. Se ne vanno subito progetti, cronologia, chat del coach, sample, registrazioni, link,
          esercizi, consegne, mix caricati e analisi. Prima puoi premere “Scarica i miei dati”: ti porti via tutto in uno zip
          (progetti, cronologia, chat del coach, sample, link, esercizi, consegne, segnalazioni, analisi), in formati che si
          aprono ovunque. Se preferisci, scrivici e lo facciamo noi.
        </p>

        <p className="ds-hint">
          Bozza del 20 ottobre 2026, aggiornata il 27 dicembre (coach, voce, Parla, cancellare l’account, scaricare i dati). Da verificare prima della beta:
          giorni di conservazione, regione dei calcoli su Modal e trasferimento dati UE/USA (GDPR: Anthropic ed
          ElevenLabs).
        </p>
      </div>
    </section>
  );
}
