// Le lezioni guidate: piccole "missioni" del coach, divise in passi. Ogni passo ha un'istruzione, un suggerimento e
// un controllo che guarda il progetto mentre lavori: quando il passo è fatto, la lezione va avanti da sola, come un
// insegnante che ti guarda le mani. I testi sono scritti qui (uguali per tutti, si controllano, non costano token).
import { AUTO_RES, AUDIO_TRACKS, BUS_IDS, BUS_UNITY, DRUMS, isBus, MIX_TARGETS, SAMPLE_CHANNELS, scOf, songLength, type BusId, type Pattern, type Project, type Slot } from "./project";

// quello che la lezione può vedere: il progetto e qualche cosa dello studio
export type LessonCtx = {
  project: Project;
  editing: Slot;
  playing: boolean;
  songMode: boolean;
  exported: boolean; // ha esportato o chiesto un parere in questa visita
};

export type LessonView = "beat" | "roll" | "song" | "mixer" | "auto";

export type LessonStep = {
  text: string; // cosa fare
  hint: string; // se ti blocchi
  view?: LessonView; // la pagina da aprire per questo passo
  roll?: "bass" | "lead" | "chords"; // la scheda del Roll
  top?: boolean; // la scheda della lezione va in alto: il passo si fa nei pannelli in basso (i synth sotto il Roll)
  done: (c: LessonCtx) => boolean;
};

export type Lesson = { id: string; title: string; intro: string; outro: string; steps: LessonStep[] };

const pat = (c: LessonCtx): Pattern => c.project.patterns[c.editing];
const on = (c: LessonCtx, d: (typeof DRUMS)[number]["id"], steps: number[]) => steps.every((s) => pat(c).drums[d][s]);
const notesIn = (a: (number | null)[]) => a.filter((n) => n !== null).length;
// il bus in cui entra la batteria (di solito Drums) e quello in cui entrano gli accordi, se ci sono
const drumBus = (c: LessonCtx): BusId | null => {
  const o = c.project.mixer.kick.out;
  return isBus(o) ? o : null;
};
// le tracce Audio che hanno almeno una clip (la voce registrata)
const voiceTracks = (c: LessonCtx) => AUDIO_TRACKS.filter((t) => (c.project.clips ?? []).some((x) => x.track === t));
const voiceHas = (c: LessonCtx, types: string[]) => voiceTracks(c).some((t) => c.project.inserts[t].some((x) => !!x?.on && types.includes(x.type)));
const synthBus = (c: LessonCtx): BusId | null => {
  const o = c.project.mixer.chords.out;
  return isBus(o) && o !== drumBus(c) ? o : null;
};

// una corsia di automazione "che sale": un punto basso e, più avanti, uno più alto (o il contrario con up = false)
const points = (l: (number | null)[] | undefined) => (l ?? []).flatMap((v, b) => (v === null ? [] : [{ b, v }]));
const rises = (l: (number | null)[] | undefined, low: number, high: number) => {
  const pts = points(l);
  return pts.some((x) => x.v <= low && pts.some((y) => y.b > x.b && y.v >= high));
};
// quante volte la corsia sale da sotto `low` a sopra `high` (un build, poi un altro build più avanti)
const risings = (l: (number | null)[] | undefined, low: number, high: number) => {
  let n = 0;
  let armed = false;
  for (const { v } of points(l)) {
    if (v <= low) armed = true;
    else if (armed && v >= high) {
      n++;
      armed = false;
    }
  }
  return n;
};
// quante "buche": un punto più basso dei punti dei battiti subito prima e subito dopo (la Pompa del menu Forma)
const dips = (l: (number | null)[] | undefined) => {
  const a = l ?? [];
  let n = 0;
  for (let i = 1; i < a.length - 1; i++) {
    const [p, v, q] = [a[i - 1], a[i], a[i + 1]];
    if (p !== null && v !== null && q !== null && v < p - 0.1 && v < q - 0.1) n++;
  }
  return n;
};
const hasAutofilter = (c: LessonCtx) => MIX_TARGETS.some((t) => c.project.inserts[t].some((x) => !!x?.on && x.type === "autofilter"));

export const LESSONS: Lesson[] = [
  {
    id: "groove",
    title: "Il primo groove",
    intro: "Costruiamo il battito della house: il four on the floor, cioè il kick su ogni quarto, più clap e hi-hat.",
    outro: "Questo è il groove di base di quasi tutta la house. Da qui si costruisce tutto il resto.",
    steps: [
      {
        text: "Nel Beat metti il kick sugli step 1, 5, 9 e 13: un colpo su ogni quarto.",
        hint: "Clicca le caselle della riga Kick sotto i numeri 1, 5, 9 e 13. Sono le prime di ogni gruppo da quattro.",
        view: "beat",
        done: (c) => on(c, "kick", [0, 4, 8, 12]),
      },
      {
        text: "Aggiungi il clap sul 5 e sul 13: il secondo e il quarto quarto, dove nel rock c'è il rullante.",
        hint: "Riga Clap, caselle 5 e 13.",
        view: "beat",
        done: (c) => on(c, "clap", [4, 12]),
      },
      {
        text: "Ora l'hi-hat in levare: step 3, 7, 11 e 15, a metà tra un kick e l'altro.",
        hint: "Riga Hi-hat, caselle 3, 7, 11 e 15. È il classico \"tss\" che fa ballare.",
        view: "beat",
        done: (c) => on(c, "hat", [2, 6, 10, 14]),
      },
      {
        text: "Premi Play (o la barra spaziatrice) e ascolta.",
        hint: "Il pulsante Play è in alto, accanto a Stop.",
        done: (c) => c.playing,
      },
      {
        text: "Dai più groove: gira la manopola Swing in alto fin verso il 20% e ascolta la differenza.",
        hint: "Trascina la manopola Swing verso l'alto. Lo swing ritarda un poco gli step in levare: il beat diventa meno rigido, più umano.",
        done: (c) => c.project.swing >= 0.18,
      },
    ],
  },
  {
    id: "bassline",
    title: "La bassline",
    intro: "Il basso è il motore della house: lavora insieme al kick, di solito tra un colpo e l'altro.",
    outro: "Kick e basso che si alternano, e il sidechain che li fa respirare: è il cuore del low end house.",
    steps: [
      {
        text: "Apri il Roll, scheda Bass, e scrivi almeno 4 note di basso nel pattern.",
        hint: "Clicca nella griglia del Roll: ogni riga è una nota. Prova La1 e Do2, per esempio.",
        view: "roll",
        roll: "bass",
        done: (c) => notesIn(pat(c).bass) >= 4,
      },
      {
        text: "Metti almeno una nota in levare, cioè fuori dagli step del kick (1, 5, 9, 13).",
        hint: "Un basso sugli step 3, 7, 11 o 15 risponde al kick invece di sovrapporsi: è il trucco della house.",
        view: "roll",
        roll: "bass",
        done: (c) => pat(c).bass.some((n, i) => n !== null && i % 4 !== 0),
      },
      {
        text: "Scegli un suono di basso diverso da Saw, per esempio Sub per un low end pulito o Reese per uno più scuro.",
        hint: "I suoni sono nel pannello Bass synth sotto il Roll: clicca un nome e lo senti subito.",
        view: "roll",
        roll: "bass",
        top: true,
        done: (c) => (pat(c).sounds?.bass ?? c.project.bassSound).wave !== "sawtooth",
      },
      {
        text: "Controlla che il sidechain sia acceso (in alto a destra): il kick abbassa il basso a ogni colpo.",
        hint: "È l'interruttore Sidechain accanto a Tempo e Swing.",
        done: (c) => c.project.sidechain,
      },
    ],
  },
  {
    id: "melodia",
    title: "Accordi e melodia",
    intro: "Ora l'armonia: gli accordi danno il colore (scuro, caldo, sognante), la melodia dà l'idea che resta in testa.",
    outro: "Accordi più melodia, con un po' di spazio grazie al riverbero: hai la parte musicale della traccia.",
    steps: [
      {
        text: "Nel Roll, scheda Chord, metti almeno 2 accordi in battiti diversi.",
        hint: "Scegli il tipo (per esempio m7, minore settima, molto deep) e clicca la fondamentale sul battito 1, poi sul 3.",
        view: "roll",
        roll: "chords",
        done: (c) => pat(c).chords.filter((x) => x.length).length >= 2,
      },
      {
        text: "Scheda Lead: scrivi una melodia di almeno 4 note.",
        hint: "Restare sulle note dell'accordo funziona sempre. Puoi anche suonarla con la tastiera e il pulsante Registra.",
        view: "roll",
        roll: "lead",
        done: (c) => pat(c).lead.filter((n) => n.length).length >= 4,
      },
      {
        text: "Allunga una nota della melodia: premi su una nota e trascina verso destra.",
        hint: "Una nota lunga tra tante corte dà respiro alla melodia, come una frase che finisce.",
        view: "roll",
        roll: "lead",
        done: (c) => Object.keys(pat(c).len ?? {}).some((k) => k.startsWith("l")),
      },
      {
        text: "Nel Mixer alza il riverbero (Rev) del Lead almeno al 20%.",
        hint: "La manopola Rev sotto il canale Lead: il riverbero mette la melodia in una stanza, più lontana e più ampia.",
        view: "mixer",
        done: (c) => c.project.fx.lead.reverb >= 0.2,
      },
    ],
  },
  {
    id: "canzone",
    title: "Costruisci la canzone",
    intro: "Una traccia è fatta di parti diverse: intro, groove, break, drop. Ogni parte è un pattern messo nella Song.",
    outro: "Hai una struttura: è da qui che una loop diventa una traccia.",
    steps: [
      {
        text: "Crea una seconda parte: con Duplica copia il pattern in B, poi cambia qualcosa in B (togli il kick, per un break).",
        hint: "Duplica è accanto ai pattern, nel Beat. Poi scegli B e modifica.",
        view: "beat",
        done: (c) => {
          const used = Object.entries(c.project.patterns).filter(([, p]) => DRUMS.some((d) => p.drums[d.id].some(Boolean)) || p.bass.some((n) => n !== null));
          return used.length >= 2;
        },
      },
      {
        text: "Nella Song metti almeno due pattern diversi nella canzone.",
        hint: "Scegli il pennello (A, B…) e clicca le battute: come la playlist di FL.",
        view: "song",
        done: (c) => new Set(c.project.song.filter(Boolean)).size >= 2,
      },
      {
        text: "Fai una canzone di almeno 8 battute.",
        hint: "Per esempio: 4 battute di A, 2 di B, 2 di A. Le battute vuote in mezzo valgono come silenzio.",
        view: "song",
        done: (c) => songLength(c.project) >= 8,
      },
      {
        text: "Accendi la modalità Song e premi Play: ascolta la traccia intera.",
        hint: "Il pulsante Song è nella pagina Song, accanto a Pattern.",
        view: "song",
        done: (c) => c.songMode && c.playing,
      },
    ],
  },
  {
    id: "drop",
    title: "Build, drop e mix",
    intro: "Ultimi ritocchi da produttore: un build che sale prima del drop, un effetto, un gruppo nel mixer e l'export.",
    outro: "Hai fatto tutto il percorso: groove, basso, armonia, struttura e mix. Ora fammi sentire cosa crei!",
    steps: [
      {
        text: "Nella pagina Auto disegna un'automazione con almeno 2 punti: un filtro che si apre, o il volume che sale (fade-in).",
        hint: "Scegli Master, clicca due battute diverse e trascina il valore: tra i due punti il filtro scorre.",
        view: "auto",
        done: (c) =>
          [...Object.values(c.project.automation), ...Object.values(c.project.volAuto ?? {})].some(
            (l) => (l ?? []).filter((v) => v !== null).length >= 2,
          ),
      },
      {
        text: "Metti un plugin su un canale o sul master: per esempio un Delay sul lead o un Compressore sul bus Drums.",
        hint: "Nel Mixer premi FX sotto un canale e scegli un plugin dal primo slot.",
        view: "mixer",
        done: (c) => MIX_TARGETS.some((t) => c.project.inserts[t].some(Boolean)),
      },
      {
        text: "Crea un gruppo per i synth: manda Chords e Lead nello stesso bus (l'uscita sotto i due canali, nel Mixer).",
        hint: "Sotto Chords scegli \"+ Nuovo bus\", poi sotto Lead scegli lo stesso bus. Rinominalo Synth: ora li regoli con un fader solo, come la batteria nel bus Drums.",
        view: "mixer",
        done: (c) => c.project.mixer.chords.out !== "master" && c.project.mixer.chords.out === c.project.mixer.lead.out,
      },
      {
        text: "Esporta la traccia (Export → Mix WAV) oppure chiedimi un Parere.",
        hint: "Export e Parere sono in alto. Con Parere ascolto l'export e ti dico cosa sistemare nel mix.",
        done: (c) => c.exported,
      },
    ],
  },
  {
    id: "bus",
    title: "Il mixer e i bus",
    intro:
      "Un bus è un gruppo di canali, come in FL: ci mandi più canali e li regoli insieme con un fader e i suoi plugin. È come un'unica manopola per tutto il kit di un batterista, invece di sette.",
    outro:
      "Ora sai raggruppare i canali: un fader e un effetto per tutto il gruppo, e con il Send un po' di suono in più dove serve. È così che si tiene in ordine un mix grande.",
    steps: [
      {
        text: "Nel Mixer premi Play e poi M (mute) sulla striscia del bus Drums: sparisce tutta la batteria insieme.",
        hint: "Sotto kick, clap e hat c'è scritto → Drums: entrano tutti lì. Se la batteria esce sul Master, sceglilo tu nel menu in fondo alla striscia del Kick (→ Drums o + Nuovo bus).",
        view: "mixer",
        done: (c) => c.playing && (drumBus(c) ? c.project.buses[drumBus(c) as BusId].muted : false),
      },
      {
        text: "Togli il mute e abbassa un po' il fader del bus Drums: tutta la batteria scende insieme, anche se i fader dei singoli canali restano dove sono.",
        hint: "Il fader è la levetta in alto nella striscia Drums; il numero sotto dice di quanti dB stai abbassando (0 dB = come prima).",
        view: "mixer",
        done: (c) => {
          const b = drumBus(c);
          return !!b && !c.project.buses[b].muted && c.project.buses[b].volume < BUS_UNITY - 0.04;
        },
      },
      {
        text: "Crea un bus nuovo con la striscia tratteggiata + Nuovo bus, prima del Master. Se vuoi rinominalo Synth (clic sul nome).",
        hint: "Compare una striscia nuova, \"Bus 2\": per ora è vuota, nessun canale ci entra.",
        view: "mixer",
        done: (c) => BUS_IDS.some((b) => c.project.buses[b].shown && b !== drumBus(c)),
      },
      {
        text: "Manda Chords e Lead nel bus nuovo: sotto ciascuno dei due canali, nel menu in fondo, scegli il bus.",
        hint: "Quando ci sono entrati, sotto il nome del bus leggi \"Chords · Lead\".",
        view: "mixer",
        done: (c) => !!synthBus(c) && c.project.mixer.lead.out === synthBus(c),
      },
      {
        text: "Metti un plugin sul bus (FX sulla sua striscia), per esempio un Riverbero: lo senti su accordi e lead insieme.",
        hint: "Premi FX sul bus e scegli il plugin nel primo slot. Prova ad accenderlo e spegnerlo mentre suona.",
        view: "mixer",
        done: (c) => {
          const b = synthBus(c);
          return !!b && c.project.inserts[b].some(Boolean);
        },
      },
      {
        text: "Ora il Send: premi Send sul bus e alza la manopola sotto il Clap. Il clap resta nel bus Drums, ma un po' del suo suono va anche nel tuo bus.",
        hint: "Il Send è una seconda uscita, più piccola: utile per mettere un po' di riverbero comune su strumenti di gruppi diversi.",
        view: "mixer",
        done: (c) => {
          const b = synthBus(c);
          return !!b && (c.project.mixer.clap.sends?.[b] ?? 0) > 0.01;
        },
      },
    ],
  },
  {
    id: "lowend",
    title: "Il low end: kick e basso",
    intro:
      "Il low end è la parte bassa del mix, quella che senti nel petto in un club. Lì c'è spazio per due soli strumenti, kick e basso: se anche accordi e lead mandano giù i loro bassi, diventa un pantano. Puliamolo come in un mix vero.",
    outro:
      "Basso pulito, accordi e lead senza bassi inutili, kick sopra il basso e il sidechain che pompa: è così che la house spinge forte anche a volume basso. Se il Parere dal vivo non ti avvisa più, il low end è a posto.",
    steps: [
      {
        text: "Nel Roll, scheda Bass, scegli il suono Sub: è quasi un'onda pura, profonda e pulita. È il basso più facile da far stare insieme al kick.",
        hint: "I suoni sono nel pannello Bass synth sotto il Roll. Sub ha poche armoniche: occupa solo i bassi e lascia spazio al resto.",
        view: "roll",
        roll: "bass",
        top: true,
        done: (c) => (pat(c).sounds?.bass ?? c.project.bassSound).wave === "sub",
      },
      {
        text: "Togli i bassi dagli accordi: nel Mixer gira la manopola Filter del canale Chords verso destra, finché leggi HP (passa-alto).",
        hint: "Il passa-alto lascia passare gli alti e taglia i bassi. Gli accordi suonano quasi uguali, ma non coprono più il basso.",
        view: "mixer",
        done: (c) => c.project.fx.chords.filter >= 0.15,
      },
      {
        text: "Fai lo stesso con il Lead (o il Lead 2): un po' di Filter verso destra.",
        hint: "Una melodia acuta non ha bisogno dei bassi: tagliarli rende il mix più chiaro. Basta poco.",
        view: "mixer",
        done: (c) => c.project.fx.lead.filter >= 0.1 || c.project.fx.lead2.filter >= 0.1,
      },
      {
        text: "Metti un Compressore sul canale Bass (FX sulla sua striscia): tiene il basso più regolare, senza note che saltano fuori.",
        hint: "Premi FX sulla striscia Bass e scegli Compressore nel primo slot. Le impostazioni di partenza vanno già bene.",
        view: "mixer",
        done: (c) => c.project.inserts.bass.some((x) => x?.type === "compressor" && x.on),
      },
      {
        text: "Bilancia: il kick deve stare sopra il basso. Abbassa il fader del Bass sotto il 60%.",
        hint: "Nella house il kick comanda: si deve sentire chiaro a ogni colpo, e il basso gli sta subito sotto.",
        view: "mixer",
        done: (c) => c.project.mixer.bass.volume <= 0.6 && c.project.mixer.kick.volume > c.project.mixer.bass.volume,
      },
      {
        text: "Regola il sidechain: in alto a destra accendi l'interruttore Sidechain, poi premi ▾ accanto. Porta Durata a 4 step e Quanto almeno al 90%, con Bass e Chords accesi.",
        hint: "Quanto = di quanto scendono basso e accordi a ogni kick; Durata = in quanti sedicesimi risalgono. A 4 step risalgono proprio al battito dopo: è il pompaggio che senti nella french e nella progressive. Per una deep più morbida, dopo la lezione prova 40% e 2 step.",
        done: (c) => {
          const sc = scOf(c.project);
          return c.project.sidechain && sc.depth >= 0.9 && sc.release >= 3.5 && sc.to.includes("bass") && sc.to.includes("chords");
        },
      },
      {
        text: "Premi Play: senti basso e accordi che \"respirano\" a ogni colpo di kick.",
        hint: "Il kick abbassa gli altri per un attimo a ogni colpo, così non si pestano e il groove spinge. Ascolta anche il Parere dal vivo in basso a destra.",
        done: (c) => c.playing && c.project.sidechain,
      },
    ],
  },
  {
    id: "sample",
    title: "Il tuo primo sample",
    intro:
      "Un sample è un suono tuo dentro lo studio: una voce, un colpo di mani, una parola. Nella house i vocal chop (pezzetti di voce ripetuti a tempo) sono ovunque: facciamone uno.",
    outro:
      "Hai un suono tuo nel beat: tagliato, a tempo e con il suo effetto. Prova a cambiargli il tono, o a metterne un altro in una seconda riga.",
    steps: [
      {
        text: "Nel Beat premi + Sample (sotto i nomi delle righe) e scegli un tuo sample. Se non ne hai ancora, registrane uno in I miei sample, dalla pagina Il tuo studio.",
        hint: "Basta una parola o un \"hey\" registrato con il telefono: il silenzio prima e dopo lo tolgo io.",
        view: "beat",
        done: (c) => Object.keys(c.project.samples ?? {}).length > 0,
      },
      {
        text: "Accendi il sample su almeno 2 step della sua riga, per esempio il 3 e l'11 (tra un kick e l'altro).",
        hint: "La riga del sample ha il suo nome ed è sotto la batteria.",
        view: "beat",
        done: (c) => Object.values(pat(c).smp ?? {}).some((row) => (row?.filter(Boolean).length ?? 0) >= 2),
      },
      {
        text: "Tocca il nome del sample e taglialo: trascina i bordi azzurri sulla forma d'onda per tenere solo il pezzo che ti piace.",
        hint: "Un chop corto (mezzo secondo o meno) suona più ritmico. Quando lasci il bordo, il sample si riascolta.",
        view: "beat",
        done: (c) => Object.values(c.project.samples ?? {}).some((x) => !!x && (x.start > 0 || x.end > 0)),
      },
      {
        text: "Nello stesso pannello, in Adatta al tempo, scegli ½ battito o 1 battito: il pezzo dura esattamente quanto il tempo.",
        hint: "Resample cambia anche il tono (il suono classico dei campionatori), Stretch no: provali tutti e due.",
        view: "beat",
        done: (c) => Object.values(c.project.samples ?? {}).some((x) => !!x?.fit),
      },
      {
        text: "Nel Mixer metti un effetto sul canale del sample (FX sulla sua striscia), per esempio un Delay o un Riverbero.",
        hint: "Il canale del sample ha il suo nome. Un Delay corto su un vocal chop è un classico della house.",
        view: "mixer",
        done: (c) => SAMPLE_CHANNELS.some((ch) => c.project.samples?.[ch] && c.project.inserts[ch].some(Boolean)),
      },
      {
        text: "Premi Play e ascolta il tuo sample nel groove.",
        hint: "Barra spaziatrice o il pulsante Play in alto.",
        done: (c) => c.playing,
      },
    ],
  },
  {
    id: "voce",
    title: "Registra la tua voce",
    intro:
      "Nella vocal house la voce è la protagonista: una frase, un \"oh\", un ritornello. Registriamo la tua sopra il beat e le facciamo la catena che usano i produttori: pulizia, EQ, compressore e un po' di spazio. Servono le cuffie, così il microfono non riprende il beat.",
    outro:
      "Hai una voce tua sopra il beat, con la sua catena: HPF, EQ, compressore e un delay. È la stessa che faresti in FL Studio con Parametric EQ 2, Fruity Compressor e Fruity Delay 3 (e un de-esser, se le \"s\" pungono). Prova a cantare un'altra battuta su Audio 2 e a doppiarla.",
    steps: [
      {
        text: "Vai nella Song, metti il marker ▶ dove vuoi entrare e premi ● Registra audio: scegli l'ingresso, controlla che la barra del livello non diventi rossa, poi Registra e canta. Stop quando hai finito.",
        hint: "Dopo il count-in la canzone parte dal marker e tu canti sopra. Se non hai una frase, basta un \"hey\" o un \"oh\" ogni battuta. La registrazione finisce in I miei sample e diventa una clip sulla traccia Audio; se qualche nota è calante, clic sulla clip e 🎯 Intona.",
        view: "song",
        done: (c) => (c.project.clips?.length ?? 0) > 0,
      },
      {
        text: "Pulisci il basso della voce: nel Mixer gira la manopola Filter della traccia Audio verso destra, fin verso 80 Hz (HP).",
        hint: "Sotto gli 80-100 Hz una voce ha solo rimbombo, colpi al microfono e rumore della stanza: là sotto ci sono già kick e basso.",
        view: "mixer",
        done: (c) => voiceTracks(c).some((t) => c.project.fx[t].filter >= 0.3),
      },
      {
        text: "Metti un EQ sulla traccia Audio (FX sulla sua striscia): un po' meno Mid (il \"cartone\" tra 300 e 500 Hz) e un po' più High, per l'aria.",
        hint: "Tocca poco: 2 o 3 dB bastano. Se le \"s\" pungono, invece di alzare High abbassalo un poco.",
        view: "mixer",
        done: (c) => voiceHas(c, ["eq"]),
      },
      {
        text: "Dopo l'EQ, nello slot sotto, metti un Compressore: tiene la voce sempre alla stessa distanza, senza parole che spariscono.",
        hint: "Ratio 3-4, attack 5-15 ms, release 80-150 ms: deve abbassare 3-6 dB quando canti forte, non di più. Se dopo il compressore le \"s\" pungono, nello slot sotto metti un De-esser.",
        view: "mixer",
        done: (c) => voiceHas(c, ["compressor"]),
      },
      {
        text: "Dai spazio alla voce: aggiungi un Delay (oppure un Riverbero) sulla traccia Audio, con il Mix basso.",
        hint: "Un delay di 3/16 con poco feedback è un classico della house: fa eco a tempo senza allontanare la voce.",
        view: "mixer",
        done: (c) => voiceHas(c, ["delay", "reverb"]),
      },
      {
        text: "In modalità Song premi ◉ Parere: il coach misura la voce da sola contro il beat e ti dice se sta troppo sopra, troppo sotto, se rimbomba o se le \"s\" pungono.",
        hint: "In una vocal house la voce sta da 0 a 3 dB sopra il beat; un vocal chop un po' sotto. Nel riquadro delle misure trovi la riga Voce.",
        done: (c) => c.exported && c.songMode && (c.project.clips?.length ?? 0) > 0,
      },
    ],
  },
  {
    id: "automazioni",
    title: "Le automazioni",
    intro:
      "Un'automazione è una mano che gira una manopola al posto tuo, battuta dopo battuta: come il DJ che apre piano il filtro prima del drop. Facciamo le più usate nella house: il filtro del build (con la sua curva), una pompa sul volume, l'eco che riempie il buco prima del drop e un effetto che si apre da solo.",
    outro:
      "Ora sai far muovere il mix nel tempo: filtro, send e manopole dei plugin, disegnati con la Matita o presi dalle forme pronte, curvati, ricopiati dove serve e precisi fino al battito. In FL Studio è lo stesso con le automation clip (clic destro su una manopola, Create automation clip). Ricorda: le automazioni suonano in Song, non nel loop del pattern.",
    steps: [
      {
        text: "Nella pagina Auto scegli Filtro e Master. Disegna un build: un punto in basso (filtro chiuso) su una battuta e, qualche battuta dopo, un punto al centro (aperto).",
        hint: "Premi ✎ Matita e trascina sulla griglia dal basso della battuta 5 fino al centro della 8: le battute in mezzo si riempiono da sole. Oppure muovi a mano i cursori. È la tensione che il drop ripaga.",
        view: "auto",
        done: (c) => rises(c.project.automation.master, -0.4, -0.1),
      },
      {
        text: "Ora dai forma al build: clic sul numero della prima battuta del build per selezionarla e sposta la Curva verso destra (\"lenta, poi sale di colpo\").",
        hint: "Guarda la riga viola: il filtro resta chiuso più a lungo e si apre quasi tutto alla fine, così la tensione cresce fino al drop. In FL è la tensione dell'automation clip (trascini il pallino a metà del tratto). Oppure accendi ◠ Curva (accanto alla Gomma) e trascina in giù sulla riga del build, o tieni Alt e trascina. Doppio clic sul cursore Curva = di nuovo dritta.",
        view: "auto",
        done: (c) => Object.values(c.project.curves?.["automation|master"] ?? {}).some((k) => k >= 0.2),
      },
      {
        text: "Lo stesso build serve prima del secondo drop: trascina sui numeri delle battute del build per selezionarle, Ctrl+C (o Copia), poi clic sul numero di una battuta più avanti e Ctrl+V (o Incolla).",
        hint: "Se la canzone è corta va bene anche la battuta 9 o la 13. Ctrl+D ripete la selezione subito dopo; la Gomma (⌫) toglie i punti dove passi. Ogni comando si annulla con un Ctrl+Z.",
        view: "auto",
        done: (c) => risings(c.project.automation.master, -0.4, -0.1) >= 2,
      },
      {
        text: "Un trucco da DJ: il taglio sull'ultimo battito. Passa alla griglia Battiti (accanto a Matita) e, sul filtro del Master, metti un punto sul 4° battito della battuta prima del drop: tutto in basso (chiuso) o tutto in alto (passa-alto).",
        hint: "Con i Battiti ogni battuta ha quattro colonne: 1, ·2, ·3, ·4. Un battito di vuoto prima del drop fa sembrare il drop più forte. Poi metti un punto al centro (0) sul primo battito del drop, così il filtro si riapre di colpo.",
        view: "auto",
        // un punto del filtro del master che non sta sul primo battito di una battuta
        done: (c) => !!c.project.automation.master?.some((v, i) => v !== null && i % AUTO_RES !== 0),
      },
      {
        text: "Le forme pronte: scegli Volume e il canale Chords, seleziona due battute dai numeri (trascina dalla prima alla seconda, o clic sulla prima e Maiusc+clic sulla seconda) e nel menu Forma scegli Pompa.",
        hint: "Il volume scende sul battito e risale subito: è il pompaggio del sidechain disegnato a mano, utile quando vuoi far respirare un canale anche senza kick (in un break). Nel menu ci sono anche Build, Discesa, Onda e Taglio: provale, ogni scelta si annulla con Ctrl+Z.",
        view: "auto",
        done: (c) => Object.values(c.project.volAuto ?? {}).some((l) => dips(l) >= 2),
      },
      {
        text: "Ora scegli Send, il canale Lead e Delay. Fai salire l'eco nell'ultima battuta prima del drop: un punto basso, poi uno sopra il 50%.",
        hint: "È la \"coda\" di delay: riempie il silenzio prima del drop. Dopo, metti un punto a 0 sulla battuta del drop, così l'eco si spegne quando entra tutto. Se il lead è vuoto va bene anche un altro canale, o il Riverbero.",
        view: "auto",
        done: (c) => Object.values(c.project.sendAuto ?? {}).some((l) => rises(l, 0.2, 0.5)),
      },
      {
        text: "Nel Mixer metti un Auto filter negli insert degli accordi (FX sotto Chords) e porta la sua Depth a 0: lo muoverai tu con l'automazione.",
        hint: "Depth a 0 ferma il suo movimento automatico (l'LFO): così il filtro resta dove dice la tua automazione.",
        view: "mixer",
        done: hasAutofilter,
      },
      {
        text: "Torna in Auto, scegli Plugin, il canale con l'Auto filter e la manopola Cutoff. Fallo aprire: un punto in basso e, più avanti, uno in alto.",
        hint: "Per esempio cutoff basso alla battuta 1 e alto alla 8: gli accordi partono scuri e si illuminano. Un doppio clic su un cursore toglie il punto.",
        view: "auto",
        done: (c) => Object.entries(c.project.plugAuto ?? {}).some(([k, l]) => k.includes(":autofilter:cutoff") && rises(l, 0.3, 0.5)),
      },
      {
        text: "Passa a Song (il selettore Pat/Song accanto a Play) e premi Play: ascolta le tre automazioni muoversi insieme.",
        hint: "Le automazioni seguono le battute della canzone: se la Song è vuota, metti un pattern nelle prime 8 battute.",
        done: (c) => c.songMode && c.playing,
      },
    ],
  },
];
