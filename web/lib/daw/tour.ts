// Le tappe del tour guidato (Tour.tsx): testi scritti a mano, uguali per tutti. Stanno qui, senza React, perché li legge
// anche il server: la voce delle frasi fisse si prepara una volta e resta in cache (lib/voice-texts.ts, /api/voce).
export type TourView = "beat" | "roll" | "song" | "mixer" | "auto";

export type TourStep = {
  title: string;
  text: string;
  target?: string; // selettore CSS della parte da evidenziare; senza = scheda al centro
  view?: TourView; // la vista da aprire prima di mostrare la tappa
  coach?: boolean; // apre il pannello del coach
  wide?: boolean; // solo sul computer (le pagine non ci sono sul telefono)
  narrow?: boolean; // solo sul telefono (come si usa lo studio col dito)
};

export const TOUR: TourStep[] = [
  {
    title: "Benvenuto in Deep Studio",
    text: "Ciao! Sono il tuo coach. In un paio di minuti ti faccio vedere dove stanno le cose e come si costruisce una traccia house, un pezzo alla volta. Puoi saltare quando vuoi e rivedere il tour dal pulsante Impara, dove trovi anche 10 lezioni guidate. Per un progetto nuovo, nella pagina Il tuo studio scegli un modello: Deep house, Tech house, Progressive, Afro house o vuoto.",
  },
  {
    title: "Play, Stop, Rec e Pat/Song",
    text: "Questo è il trasporto. Play fa partire la musica, Stop la ferma; anche la barra spaziatrice fa Play e Stop. Il primo pulsante, Pat/Song, è come in FL: in Pat suona in loop il pattern che stai modificando, in Song tutta la canzone. Lo cambi da qualunque pagina, anche mentre suona. Nel display vedi i BPM, il pattern e lo step; Tempo e Swing sono a destra.",
    target: ".hw-transport",
    view: "beat",
  },
  {
    title: "Lo studio è a pagine",
    text: "Come in FL Studio, ogni lavoro ha la sua pagina: Beat per la batteria, Roll per le note, Song per la canzone, Mixer per volumi ed effetti, Auto per le automazioni. Le apriamo una alla volta. Sulla tastiera i numeri da 1 a 5 cambiano pagina, e il tasto punto di domanda (o il pulsante con la tastiera, in alto) ti mostra tutte le scorciatoie. Se preferisci, lo studio si usa anche senza mouse: Tab porta a una griglia, le frecce si muovono e Invio mette la nota.",
    target: ".hw-views-tabs",
    view: "beat",
    wide: true,
  },
  {
    title: "Lo studio col dito",
    text: "Sul telefono le pagine sono una sotto l'altra: Beat, Roll, Song, Mixer, Auto e in fondo il coach. La barra in cima ti porta a ognuna con un tocco, e il suo ▶ fa partire la musica da dove sei. Scorri pure con il dito anche sopra le griglie, non cambi niente per sbaglio. Nel Roll un tocco mette o toglie una nota, e trascinando di lato la allunghi. I fader del Mixer si prendono dal cappuccio e salgono di quanto muovi il dito. In Auto un tocco mette un punto; per disegnare trascinando scegli la Matita.",
    narrow: true,
  },
  {
    title: "Il beat",
    text: "Lo step sequencer: una battuta in 16 step, una riga per strumento (anche tom per i fill e shaker per il movimento). Clicca una casella per accendere un colpo: il kick su 1, 5, 9 e 13 è il battito della house. S fa suonare la riga da sola, Vel cambia la forza dei colpi. Le righe Bass, Lead, Lead 2 e Chord mostrano le note: un clic ti porta al Roll.",
    target: '[data-panel="beat"] .hw-seq-grid',
    view: "beat",
  },
  {
    title: "Pattern diversi",
    text: "Un pattern è un blocco di una battuta, e ne hai 16, da A a P. Scegli una lettera e scrivi qualcosa di diverso: per esempio A per il groove e B per il break. Duplica copia il pattern nel primo libero, così fai una variazione in un attimo. Accanto scegli quante battute è lungo, 1, 2 o 4, per melodie e bassline più lunghe.",
    target: '[data-panel="beat"] .hw-patterns',
    view: "beat",
  },
  {
    title: "Pad e kit",
    text: "A sinistra ci sono i pad e i kit di batteria. Clicca un pad, oppure usa le lettere della tastiera del computer, per suonarlo. Con Registra acceso quello che suoni si scrive nel pattern: prima senti quattro click di count-in, poi si parte. Metro accende il metronomo. Hai una tastiera MIDI? Collegala e premi MIDI.",
    target: ".console-side",
    view: "beat",
  },
  {
    title: "Le note: basso, lead, accordi",
    text: "Nel Roll scrivi le note. Bass è il basso, Lead la melodia, Lead 2 una seconda melodia con un suono suo, Chord gli accordi. Clicca nella griglia per mettere una nota e trascina verso destra per allungarla, come nel piano roll di FL; un clic su una nota la toglie. Con Ctrl e trascina selezioni più note: poi le frecce le spostano, Ctrl+C e Ctrl+V le copiano, Ctrl+D le duplica. Oppure suona con la tastiera: Z X C V B N M sono Do Re Mi Fa Sol La Si. Sotto la griglia, la corsia Vel cambia la forza delle note.",
    target: '[data-panel="roll"]',
    view: "roll",
  },
  {
    title: "La scala",
    text: "Non serve sapere la teoria: scegli una scala, per esempio La minore, e le note giuste si illuminano. Trova la indovina dalle note che hai già scritto. Piega nasconde le altre, così ogni nota che scrivi sta bene con le altre. Nella scheda Chord, con Accordi della scala, un clic mette l'accordo giusto per quella nota.",
    target: '[data-panel="roll"] .hw-scale',
    view: "roll",
  },
  {
    title: "I suoni",
    text: "Qui c'è il synth dello strumento. Clicca un suono per sentirlo e scegliere, e gira il Cutoff per renderlo più scuro o più brillante. Con Tutti il suono vale per ogni pattern; con Solo vale solo per il pattern che stai modificando. Il pulsante FX accanto al nome apre gli effetti dello strumento.",
    target: '[data-panel="roll"] .hw-synths',
    view: "roll",
  },
  {
    title: "I tuoi suoni",
    text: "Puoi usare anche suoni tuoi. In I miei sample, dalla pagina Il tuo studio, registri una voce o carichi un file. Qui, con più Sample, lo metti in una riga del Beat: lo tagli sulla forma d'onda, lo adatti al tempo e nel Mixer ci metti gli effetti. Nel Roll c'è anche Audio, con il microfono, che fa il contrario: canti una melodia e diventa note.",
    target: '[data-panel="beat"] .hw-seq-addcell',
    view: "beat",
  },
  {
    title: "La canzone",
    text: "Nella Song costruisci la traccia intera. Scegli un pattern come pennello e clicca le battute per dipingerlo: intro, groove, break, drop. È come la playlist di FL. Accendi la modalità Song per ascoltare tutta la canzone.",
    target: '[data-panel="song"]',
    view: "song",
  },
  {
    title: "Il mixer",
    text: "Il Mixer ha un canale per ogni strumento: il volume, M per il mute, S per il solo e FX per gli effetti, come EQ, compressore, riverbero e delay. Sotto ogni canale scegli l'uscita: il Master o un bus, un gruppo di canali con fader ed effetti suoi, come Drums per tutta la batteria. Un bus nuovo lo crei con la striscia + Nuovo bus, e con Send ci mandi solo un po' di suono. Se è la prima volta, fai la lezione Il mixer e i bus.",
    target: '[data-panel="mixer"]',
    view: "mixer",
  },
  {
    title: "Il sidechain",
    text: "Questo è il sidechain: a ogni kick basso e accordi si abbassano per un attimo e poi risalgono. È il respiro tipico della house, e lascia spazio al kick. L'interruttore lo accende; con la freccia accanto regoli quanto abbassa, quanto dura e quali canali pompano, anche lead e sample. Durata a 4 step dà il pompaggio marcato della french e della progressive.",
    target: ".hw-sc",
    view: "mixer",
  },
  {
    title: "Le automazioni",
    text: "In Auto disegni come cambiano filtro, volume, send e plugin lungo la canzone, come le automation clip di FL. Con la Matita trascini sulla griglia; con Battiti metti un punto per battito, per esempio un taglio sull'ultimo battito prima del drop. Seleziona qualche battuta dai numeri: Forma ti dà un build, una discesa o una pompa già pronti, e Curva piega la riga, così il filtro parte piano e si apre di colpo. Le automazioni suonano in Song.",
    target: '[data-panel="auto"]',
    view: "auto",
  },
  {
    title: "Esporta e chiedi un parere",
    text: "Quando sei pronto, Export ti dà la traccia in WAV, gli stem (un WAV per strumento) o le note in MIDI, da portare in FL Studio. Link di ascolto crea un link da mandare agli amici: ascoltano la traccia dal telefono, anche senza account. Esercizio è per chi insegna: scrivi una consegna e mandi il link, e ogni studente si copia il progetto nel suo studio. Parere mi fa ascoltare l'export e ti dico cosa sistemare nel mix. Se sbagli qualcosa, le frecce accanto a Versioni annullano e ripetono l'ultima modifica, come Ctrl+Z e Ctrl+Y; Versioni ti riporta a una versione salvata.",
    target: ".hw-transport",
    view: "beat",
  },
  {
    title: "Ti ascolto mentre suoni",
    text: "Mentre suona, io ascolto il mix. Se trovo un problema chiaro, per esempio kick e basso che si pestano o il master troppo forte, compare un avviso qui in basso a destra con il perché. Con Chiedi al coach ti spiego come sistemarlo in questo progetto; con Non dirmelo più non te lo ripeto.",
  },
  {
    title: "Il tuo coach",
    text: "E qui ci sono io. Chiedimi quello che vuoi: ti spiego un concetto, ti do un consiglio, oppure scrivo io un pattern direttamente nello studio. Con Voce ti rispondo ad alta voce.",
    target: ".console-coach",
    view: "beat",
    coach: true,
  },
  {
    title: "Tocca a te",
    text: "Per cominciare, apri Impara e fai la prima lezione, Il primo groove: ti guido passo per passo. Oppure chiedimi: fammi un groove deep house a 122 BPM. Se qualcosa non va, premi Segnala e scrivimelo: lo leggiamo e lo sistemiamo. Buona musica!",
  },
];

