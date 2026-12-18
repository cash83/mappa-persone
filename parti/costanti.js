/**
 * I numeri e i nomi fissi. Stanno tutti qui: se una cosa si cambia una volta
 * ogni tanto, si cambia in questo file e basta.
 */

export const MAPPA_VERSIONE = '3.3.135';

/* La versione del CALCOLO delle vie: entra nella chiave dei viaggi in dispensa.
   Si alza SOLO quando cambia il modo di ricavare la via (pulizia delle letture,
   viaggi, richieste): cosi' un aggiornamento che tocca solo il disegno non butta
   via tre giorni di scie gia' calcolate. */
export const MAPPA_CALCOLO = '3.3.131';

/** dove sono i file sul box: serve per caricare Leaflet da noi, non da internet */
export const MAPPA_BASE = '/local/community/mappa-persone/';

export const MAPPA_DIM = 40;        // quanto grande l'icona di una persona, in pixel
export const MAPPA_OPACITA = 100;   // quanto si vede: 100 pieno, 20 quasi trasparente
export const MAPPA_AGGANCIO = 'stadia';   /* 'no' oppure 'stadia'. Di serie 'stadia': la
                                             scia sulle strade e' il motivo della scheda, e
                                             senza chiave non si rompe niente, restano le
                                             righe fra i punti finche' non la si mette */
/* metri di precisione dichiarata oltre i quali una lettura non guida la via e
   il suo pallino si disegna vuoto: e' il GPS che balla, non un posto */
export const MAPPA_PREC_VIA = 60;

/**
 * LA VIA E I VIAGGI: le diciotto voci che stanno dentro ogni persona, coi
 * valori messi a punto sul campo. Ognuno ha il suo telefono e il suo modo di
 * mandare le posizioni, quindi ognuno le sue.
 */
/* I VALORI DI PARTENZA, rifatti l'11/09/2026 su quello che abbiamo misurato:
    - fermo_m da 50 a 100. A cinquanta, un telefono fermo in casa produceva
      dieci "viaggi" al giorno che non portavano da nessuna parte, e per giunta
      il numero non era nemmeno vero: sotto i sessanta non scendeva mai.
    - via_giro da 130 a 200. E' il valore piu' BASSO che, sui viaggi veri di
      questi giorni, non lascia nemmeno una riga dritta: a centottanta il buco
      da 681 metri di Mattia veniva ancora scartato, e la sua strada vera ne
      misura 1455. Sotto non si guadagna niente e si perdono percorsi giusti.
    - usa_indirizzo da acceso a spento. Il sensore dell'indirizzo non dice dove
      sei, dice quale indirizzo ha trovato il geocodificatore, e qui rispondeva
      con due sole coordinate fisse a sessantaquattro metri l'una dall'altra.
      Chi lo vuole lo accende: e' una fonte in piu', non una posizione in piu'.
    - sosta_linea da 25 a 0. Dentro una sosta le posizioni ballano, e unirle
      con una linea fa una ragnatela. I pallini ci sono lo stesso. */
export const MAPPA_SUE = {
  profilo: 'automatico',     // automatico, piedi, bici, auto
  via_salto: 160,            // m: buco oltre il quale si calcola la via
  via_giro: 200,             // %: si scarta il percorso piu' lungo del vero di tanto
  usa_indirizzo: false,      // usa anche il sensore dell'indirizzo
  fermo_m: 100,              // m: sotto questo spostamento non e' un viaggio
  pausa_min: 5,              // min: sosta che chiude un viaggio
  andata_ritorno: true,      // distingui andata e ritorno
  scosto: 8,                 // px: distanza fra le due
  spessore: 4,               // px: la linea
  alone: true,               // l'alone della precisione dichiarata dal telefono
  frecce: true,              // le punte del senso di marcia sulla scia
  frecce_colore: '',         // vuoto = bianche, se no il colore scelto
  pallini: true,             // segna le posizioni registrate
  pallini_dim: 9,            // px
  passo_pallini: 10,         // m: 0 = tutti. Dieci: un telefono fermo ne manda centinaia sovrapposti
  pallini_sulla_scia: true,  // sposta il pallino sulla scia del suo viaggio (se vicino)
  sosta_linea: 0,            // m: la linea dentro le soste. 0 = niente linea
  sfuma: true,               // sbiadisci il piu' vecchio
};
export const MAPPA_ZOOM = 16;
/* Il colore di chi non ne ha scelto uno: quello principale del tema, uguale per
   tutti. La tavolozza a rotazione dava colori a caso in base alla posizione in
   elenco, e riordinando le righe cambiavano da soli. */
export const MAPPA_PRINCIPALE = 'primary';
/* Il colore di una zona a cui non ne hai dato uno: il grigio delle scritte
   secondarie, cioe' "nessun colore". Col colore principale sembrava che una
   scelta fosse stata fatta, e non era vero. */
export const MAPPA_ZONA_SPENTA = 'secondary-text';
/* Quanto devono essere vicine due icone sullo schermo per diventare un pallino
   solo. Quaranta pixel, la stessa misura della mappa di Home Assistant. */
export const MAPPA_MUCCHIO = 40;
// quanto si vede il pallino del gruppo: 100 = pieno, 10 = quasi trasparente
export const MAPPA_MUCCHIO_OPACITA = 100;       // quanto si sta stretti sulle persone
export const MAPPA_ORE = 12;        // quante ore indietro, se non si dice altro
export const MAPPA_RILEGGI = 5;     // ogni quanti minuti si rilegge lo storico
/* Letture piu' vicine di cosi' (m) non si tengono. A ZERO si tengono tutte, ed
   e' quello che fa la scheda mappa di serie: un pallino per ogni posizione
   registrata. A cinque ne sparivano quasi due su tre, e messa accanto a quella
   di serie la nostra sembrava avere dei buchi. Per diradare c'e' gia' il
   cursore "un pallino ogni tot metri", che e' di ognuno e si vede. */
export const MAPPA_VICINO = 0;

/**
 * Gli sfondi. `maxNativeZoom` e' fin dove esistono davvero i tasselli,
 * `maxZoom` fin dove si puo' ingrandire: mettendo solo il primo, oltre quel
 * punto la mappa diventa bianca.
 */
export const MAPPA_SFONDO = 'satellite';       // lo sfondo della mappa, mappina del cartellino compresa

export const MAPPA_SFONDI = [
  {
    /*
     * Stradale: i tasselli di Esri, gli stessi di cui usiamo gia' il satellite e
     * la mappa scura. NON quelli di tile.openstreetmap.org, e nemmeno CARTO.
     *
     * PERCHE'. I server di OpenStreetMap sono di volontari, e la loro regola
     * d'uso chiede che chi li interroga si faccia riconoscere. Home Assistant
     * pero' manda a ogni pagina `Referrer-Policy: no-referrer`, e dal browser
     * una scheda non puo' mettere ne' un Referer ne' uno User-Agent suo: sono
     * intestazioni che il browser non lascia toccare. Quindi le richieste
     * arrivano la' anonime, e prima o poi tornano indietro tutte con un 403 e
     * il cartello "App is not following the tile usage policy": la mappa si
     * riempie di quadrati gialli e neri. Non e' un guasto di passaggio ne' una
     * cosa che si aggiusta da qui: e' la regola, ed e' giusta.
     *
     * E CARTO? Provato, e bocciato in mezz'ora: i suoi tasselli liberi adesso
     * arrivano con la scritta API KEY REQUIRED stampata sopra, ripetuta su
     * tutta la mappa. Una chiave non la si puo' mettere in una scheda che
     * scarica chiunque, quindi Esri: nessuna chiave, nessuna intestazione, e
     * qui rispondono da mesi.
     */
    chiave: 'stradale',
    nome: 'Stradale',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    opzioni: { maxNativeZoom: 19, maxZoom: 20, attribution: '&copy; Esri' },
  },
  {
    // Scuro: NON Carto. Quei tasselli adesso vogliono una chiave e sopra la
    // mappa compare la scritta API KEY REQUIRED. Questi sono di Esri, lo stesso
    // di cui usiamo il satellite, e non chiedono niente. Le scritte stanno in
    // un secondo strato (`sopra`) da mettere sopra il fondo.
    chiave: 'scuro',
    nome: 'Scuro',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    sopra: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    opzioni: { maxNativeZoom: 16, maxZoom: 20, attribution: '&copy; Esri' },
  },
  {
    chiave: 'satellite',
    nome: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    /* Sopra la foto, le strade e i nomi dei posti: due strati di Esri, dallo
       stesso server della foto. Senza, il satellite era bello ma muto: per
       capire che via fosse bisognava passare allo stradale. */
    sopra: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    ],
    opzioni: { maxNativeZoom: 19, maxZoom: 20, attribution: '&copy; Esri' },
  },
  {
    /* Chiaro: il fondo grigio-pastello alla maniera dei diari di viaggio
       (chiesto il 30/11 guardando GeoPulse): terreno slavato, acqua tenue,
       niente colori forti, cosi' le scie e le tappe numerate saltano fuori.
       Sempre Esri, come tutti gli altri: stesso server, niente chiavi. Le
       scritte stanno nel suo strato Reference, sopra. */
    chiave: 'chiaro',
    nome: 'Chiaro',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    sopra: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    opzioni: { maxNativeZoom: 16, maxZoom: 20, attribution: '&copy; Esri' },
  },
  {
    /*
     * Topografico: curve di livello e ombra dei rilievi. Anche questo di Esri.
     * Prima era OpenTopoMap, tolto insieme alla voce "Vie e nomi" che stava su
     * openstreetmap.fr: erano gli ultimi due fondi su server di volontari, cioe'
     * gli ultimi due che un giorno potevano tornare 403 e riempire la mappa di
     * quadrati gialli e neri. Adesso tutti i fondi vengono dallo stesso posto.
     * Una chiave dimenticata in giro: chi aveva scelto un fondo che non c'e'
     * piu' si ritrova lo stradale, perche' `carta.js` a chiave sconosciuta
     * ripiega sul fondo di serie. Non si rompe niente.
     */
    chiave: 'topografico',
    nome: 'Topografico',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    opzioni: { maxNativeZoom: 19, maxZoom: 20, attribution: '&copy; Esri' },
  },
];

/* il localizzatore della minimappa, "torna sul punto": il cerchio col
   puntino e le quattro tacche (mdi:crosshairs-gps), la stessa icona che
   usa l'app HAWatch sull'orologio (chiesta da Gabriele il 18/12) */
export const MAPPA_ICONA_PUNTO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E"
  + "%3Cpath d='M12 8a4 4 0 0 1 4 4 4 4 0 0 1-4 4 4 4 0 0 1-4-4 4 4 0 0 1 4-4m-8.95 5H1v-2h2.05"
  + "C3.5 6.83 6.83 3.5 11 3.05V1h2v2.05c4.17.45 7.5 3.78 7.95 7.95H23v2h-2.05c-.45 4.17-3.78 "
  + "7.5-7.95 7.95V23h-2v-2.05C6.83 20.5 3.5 17.17 3.05 13M12 5a7 7 0 0 0-7 7 7 7 0 0 0 7 7 "
  + "7 7 0 0 0 7-7 7 7 0 0 0-7-7Z'/%3E%3C/svg%3E\")";

/** il mirino del tasto "torna sulle entita", lo stesso che usa Home Assistant */
export const MAPPA_ICONA_CENTRA =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E"
  + "%3Cpath d='M5 15H3v4c0 1.1.9 2 2 2h4v-2H5v-4M5 5h4V3H5c-1.1 0-2 .9-2 2v4h2V5m14-2h-4v2h4v4h2V5"
  + "c0-1.1-.9-2-2-2m0 16h-4v2h4c1.1 0 2-.9 2-2v-4h-2v4M12 9c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 "
  + "3-3-1.34-3-3-3Z'/%3E%3C/svg%3E\")";

/* la casetta del tasto "torna a tutti": compare solo col diario acceso e
   lo spegne, ridando la mappa di tutti (chiesto da Gabriele il 2/12:
   "se poi clicco home che manca rimane solo con le icone") */
export const MAPPA_ICONA_CASA =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E"
  + "%3Cpath d='M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'/%3E%3C/svg%3E\")";

/** l'interruttore dei gruppi: tre pallini, il segno di "piu' persone insieme" */
export const MAPPA_ICONA_SLEGA =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E"
  + "%3Ccircle cx='12' cy='5.5' r='3.2'/%3E%3Ccircle cx='6' cy='16.5' r='3.2'/%3E"
  + "%3Ccircle cx='18' cy='16.5' r='3.2'/%3E%3C/svg%3E\")";

/**
 * L'icona del tasto degli sfondi. Leaflet la sua se la prende da un'immagine
 * (layers.png) con un indirizzo relativo che dentro lo shadow DOM non si
 * risolve: viene fuori un tasto vuoto. Quindi si disegna con una maschera CSS.
 */
export const MAPPA_ICONA_STRATI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E"
  + "%3Cpath d='M12 16L19.36 10.27L21 9L12 2L3 9L4.63 10.27M12 18.54L4.62 12.81L3 14.07"
  + "L12 21.07L21 14.07L19.37 12.8L12 18.54Z'/%3E%3C/svg%3E\")";
