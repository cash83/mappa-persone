import { mappaDistanza } from './utili.js?v=3.3.138';
import { MAPPA_CALCOLO, MAPPA_PREC_VIA } from './costanti.js?v=3.3.138';

/**
 * LA VIA SOTTO LA SCIA. E' lo schema che funzionava, rimesso com'era:
 *
 *  1. la giornata si spezza in VIAGGI sulle soste vere (fermi dentro tot metri
 *     per tot minuti), cosi' l'andata non viene attaccata al ritorno;
 *  2. dentro un viaggio, dove le letture sono VICINE (meno del "buco") la
 *     traccia si AGGANCIA alla via con `trace_route`, a pezzi da cento punti:
 *     la linea si appoggia sulla strada dove si e' passati davvero;
 *  3. solo i BUCHI piu' lunghi di quella misura si riempiono chiedendo il
 *     percorso fra quei due soli punti, con raggio 30;
 *  4. e quel percorso si BUTTA se risulta piu' lungo del vero oltre la
 *     percentuale detta, piu' 200 metri, o se non copre la traccia: li' si
 *     disegna la linea grezza. E' questo controllo che impedisce al calcolatore
 *     di far fare giri che nessuno ha fatto.
 *
 * Il mezzo cambia le regole (a piedi i sensi unici non esistono, in auto si') e
 * si riconosce dalla velocita', o lo si impone dalle impostazioni della persona.
 */

const MEMORIA = new Map();       // quello che si e' gia' chiesto in questa pagina
const DISPENSA = 'mappa-persone:viaggi';  // e quello di prima, nel browser
const TIENI = 60;                // quanti viaggi si conservano
const GIORNI = 3;                // per quanti giorni
const POSTO = 3000000;           // e in quanto spazio (caratteri, circa 3 MB)
const STADIA = 'https://api.stadiamaps.com';
const IN_USO = { motore: 'stadia', chiave: '', senzaAggancio: false };
const TAPPA_OGNI = 150;
const CORSA_GIRO = 125;
const CORSA_EXTRA = 150;        /* metri in piu' sul tetto di una fetta di tratto fitto.
                                   Erano 100: il 06/10 mamma fra due letture a 97 m in
                                   linea d'aria passa per la rotonda di via Stazione,
                                   235 m, e il tetto era 221: la rotonda scartata per
                                   quattordici metri. Con 150 il giro dell'isolato del
                                   tabacchino (1736 m per 417 di filo) resta fuori. */          /* %: sui tratti FITTI il filo delle letture disegna
                                    gia' la strada, quindi il percorso deve stargli
                                    vicino - non il 200% dei buchi. Con fette da
                                    quaranta tappe un giro dell'isolato da 1,5 km
                                    dentro un'andata da 2,6 stava sotto il 200%
                                    (157%) e passava; sotto il 125% non passa. */          /* metri fra una tappa e l'altra quando i tratti
                                    fitti si agganciano coi percorsi (vedi aggancia) */
/* Stadia serve Valhalla, ma l'aggancio la' si chiama `map_match`, non
   `trace_route`: con quel nome risponde 404. */
function indirizzo(servizio) {
  const nome = servizio === 'trace_route' ? 'map_match' : servizio;
  return STADIA + '/' + nome + '/v1?api_key=' + encodeURIComponent(IN_USO.chiave);
}
const PEZZO = 100;               // punti per richiesta di aggancio
const TAPPE = 40;                /* quante tappe in una richiesta sola. Il Valhalla
                                    pubblico ne accettava dieci ("Exceeded max
                                    locations: 10"); Stadia ne ha accettate 47 in
                                    una prova del 29/09/2026, e ogni richiesta
                                    costa venti crediti QUALUNQUE sia il numero di
                                    tappe: quaranta, con margine, vuol dire
                                    quattro volte meno richieste sui tratti fitti. */
const SFOLTISCI = 25;            // metri: sotto questa distanza la lettura non aggiunge niente
const FERMO = 1;                 // km/h: sotto questa andatura e' il GPS che balla da fermo
const RICALCO = 10;              // metri: sotto questo due punti sono lo stesso posto
const RICALCO_MAX = 250;         // metri di sperone ricalcato che si accetta di cancellare
const RICALCO_PREC = 40;         /* metri di precisione: una lettura piu' precisa di
                                    cosi' e' dove dice di essere, e se la scia va e
                                    torna li' vuol dire che ci e' andata davvero */
const TELETRASPORTO = 200;       /* km/h: sopra questa andatura non c'e' piu' un
                                    viaggio, c'e' una lettura sbagliata */
const GIRO_LENTO = 15;           /* km/h: per invertire il senso di marcia bisogna
                                    fermarsi. Se nel punto in cui la scia torna
                                    indietro non si scende sotto questa andatura,
                                    quel dietrofront non l'ha fatto nessuno */
const BUCO_EXTRA = 250;          /* metri in piu' sul tetto di un buco, oltre la
                                    percentuale: ci stanno un'inversione, l'accesso a uno
                                    svincolo, una rotonda. Erano 200: il 06/10 papa' dalla
                                    circonvallazione a via Cornaiano passa per la rotonda
                                    di via Stazione, 1445 m per 622 di filo, e il tetto
                                    era 1444. Un metro, e la scia tirava dritto. */
const BUCO_GEOGRAFIA = 1000;     /* metri: da qui in su un buco e' un pezzo di
                                    viaggio senza letture, non un dettaglio. Se il
                                    tetto boccia il percorso si fa la prova della
                                    geografia (vedi sotto) invece di tirare una
                                    riga dritta per chilometri. Sotto, il tetto
                                    resta l'ultimo giudice come sempre: rotonde,
                                    sensi unici e speroni sono tutti piu' piccoli
                                    di cosi'. */
const BUCO_OROLOGIO = 500;       /* metri: da qui fino a BUCO_GEOGRAFIA un buco
                                    bocciato dal tetto ha diritto alla PROVA
                                    DELL'OROLOGIO (vedi sotto). Sotto i 500 il
                                    tetto resta l'unico giudice: i cappi di
                                    carreggiata e gli speroni storici stanno
                                    tutti fra i 200 e i 400 metri, e li' la
                                    riga corta e' l'onesta' che si vuole. */
const OROLOGIO_TETTO = 1.3;      /* la via puo' costare al massimo il 130% del
                                    silenzio: una strada che non ci sta nel buco
                                    nemmeno a velocita' di targa non e' quella
                                    percorsa. Il margine copre chi va piu'
                                    svelto del previsto. Un limite DAL BASSO
                                    invece non c'e' apposta: il silenzio e'
                                    sempre maggiore o uguale del tempo di guida
                                    (semafori, code, capi col timestamp di
                                    quando si era ancora fermi), e bocciare una
                                    via perche' "troppo corta per il silenzio"
                                    butterebbe strade vere a ogni rosso. */
const OROLOGIO_ARIA = 10;        /* km/h: andatura minima IN ARIA (filo del buco
                                    diviso silenzio) perche' la prova si faccia.
                                    Chi attraversa un piazzale a piedi va a 3
                                    all'ora: non stava percorrendo una strada,
                                    la riga dritta e' la verita', e nessun giro
                                    dell'isolato la deve coprire. */
const ALTERNATE = 3;             /* quante strade alternative si chiedono su un buco
                                    grande: fra Bolzano e Cornaiano ce ne sono tre
                                    vere, e la richiesta costa uguale */
const VOTO_TETTO = 500;          /* metri: oltre questa distanza una lettura non dice
                                    piu' niente su una variante - e' lontana da tutte */
const VOTO_MARGINE = 100;        /* metri: due varianti coi voti entro questo margine
                                    sono pari, e fra pari vince la piu' corta */
const TEMPO_PARI = 30;           /* secondi: una variante piu' lenta della migliore
                                    oltre questo margine non l'ha presa nessuno.
                                    Misurato sul rientro del 06/11: superstrada e
                                    statale di Frangarto entro 15 s l'una dall'altra
                                    (pari davvero), la collina di Colterenzio +39 s
                                    da bus e +84 da auto - e non era la strada */
const GEOGRAFIA_VOLO = 36;       /* m/s (130 km/h): piu' veloce di cosi' non si va
                                    neanche in autostrada. Serve al solo ripiego
                                    della geografia SENZA varianti (rete muta), che
                                    non ha un tempo previsto da confrontare: una via
                                    che per starci nel silenzio richiederebbe di
                                    piu' non e' mai stata percorsa (27/12). */
const ROTTA_MIN = 25;            /* metri: sotto questa distanza due letture non
                                    dicono in che direzione si stava andando -
                                    da fermo il GPS balla e la bussola esce a caso */
const ROTTA_APERTURA = 60;       /* gradi di tolleranza attorno alla direzione:
                                    e' anche il valore di serie del calcolatore */
const COSTI = {
  piedi: 'pedestrian',
  bici: 'bicycle',
  auto: 'auto',
  // l'autobus conosce corsie e piazzali riservati, dove l'auto non puo' entrare:
  // alle stazioni il profilo auto agganciava il punto alla strada piu' vicina e
  // il collegamento veniva storto
  bus: 'bus',
};
const INSIEME = 1;               /* un viaggio alla volta PER PERSONA: le persone
                                    vanno in parallelo, quindi le richieste si
                                    alternano fra l'una e l'altra e le due scie si
                                    riempiono insieme. Con due o quattro, chi ha
                                    tante posizioni si prendeva tutta la fila e la
                                    scia dell'altro arrivava alla fine. */
const RESPIRO = 400;             // ms fra una richiesta e l'altra: il servizio e' pubblico
const CODA = { quando: 0 };      // una richiesta alla volta, in fila

/**
 * LA DISPENSA. Il calcolatore pubblico ci da' circa UNA RICHIESTA AL SECONDO,
 * misurato: mandandogliene quattro insieme ci mette lo stesso tempo. Una
 * giornata sono una ventina di richieste, cioe' venti secondi buoni di attesa
 * ogni volta che si apre la scheda. Ma un viaggio FINITO non cambia piu': le
 * stesse posizioni danno la stessa via. Quindi si tiene da parte nel browser, e
 * riaprendo la scheda le scie ci sono gia': si chiede solo il viaggio in corso.
 *
 * Due regole imparate a spese nostre:
 *  - si conserva SOLO quello che e' venuto bene. Un ripiego nato da un rifiuto
 *    del calcolatore e' una linea dritta, e conservarla vuol dire tenersela per
 *    giorni (era la scia storta di mamma);
 *  - si legge una volta sola e si scrive una volta sola. Leggere e riscrivere a
 *    ogni viaggio costava piu' di quanto facesse risparmiare.
 */
let dispensa = null;
let daScrivere = 0;

function apri() {
  if (dispensa) return dispensa;
  try {
    dispensa = JSON.parse(localStorage.getItem(DISPENSA) || '{}');
  } catch (e) {
    dispensa = {};
  }
  return dispensa;
}

function scrivi() {
  clearTimeout(daScrivere);
  daScrivere = 0;
  try {
    const d = apri();
    const scade = Date.now() - GIORNI * 24 * 3600 * 1000;
    const buone = Object.keys(d)
      .filter((k) => d[k].q > scade)
      .sort((a, b) => d[b].q - d[a].q)
      .slice(0, TIENI);
    // dal piu' recente, finche' c'e' posto: la dispensa del browser non e' grande
    const tieni = {};
    let quanto = 0;
    for (const k of buone) {
      const testo = JSON.stringify(d[k]);
      if (quanto + testo.length > POSTO) break;
      quanto += testo.length;
      tieni[k] = d[k];
    }
    dispensa = tieni;
    localStorage.setItem(DISPENSA, JSON.stringify(tieni));
  } catch (e) {
    /* dispensa piena o negata dal browser: pazienza, si ricalcola */
  }
}

function salva() {
  clearTimeout(daScrivere);
  daScrivere = setTimeout(scrivi, 1500);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (daScrivere) scrivi(); });
}

function ricordo(chiave) {
  const v = apri()[chiave];
  return v && v.p && v.p.length > 1 ? { p: v.p, da: v.da, a: v.a } : null;
}

function ricorda(chiave, pezzo) {
  apri()[chiave] = {
    q: Date.now(),
    da: pezzo.da,
    a: pezzo.a,
    // sei decimali: e' la precisione con cui il calcolatore manda la polilinea,
    // quindi quello che si ritrova in dispensa e' identico a quello di prima
    p: pezzo.p.map((c) => [+c[0].toFixed(6), +c[1].toFixed(6)]),
  };
  salva();
}

/**
 * UNA RICHIESTA ALLA VOLTA, CON RESPIRO. Il calcolatore e' un servizio pubblico
 * e gratuito: mandandogli otto richieste insieme comincia a rifiutarle, e qui
 * dentro un rifiuto vuol dire linea dritta invece della via. Quindi si fa la
 * fila, quattro decimi di secondo l'una dall'altra, e se una viene rifiutata si
 * riprova una volta dopo un secondo.
 */
/* IL RIFIUTO SI ASPETTA, NON SI SUBISCE. Il 15/09 il calcolatore pubblico
   rispondeva in cinque secondi e alla terza richiesta di fila diceva 429. Con un
   solo nuovo tentativo dopo un secondo il rifiuto diventava "guasto", e un
   viaggio con un guasto NON va in dispensa: il ritorno di papa' si ricalcolava a
   ogni apertura, lento, mentre l'andata compariva subito. Provato a mano: tutte
   le 23 tratte di quel ritorno il calcolatore le risolve, se si ha pazienza.
   Adesso dopo un rifiuto tutta la fila si ferma e si riprova fino a quattro
   volte, aspettando sempre di piu' (o quanto dice il server). Il percorso che
   ne esce e' identico: cambia solo che arriva, e quindi si conserva. */
/*
 * LA STESSA DOMANDA NON SI RIFA'. Il viaggio IN CORSO cambia a ogni rilettura
 * dei cinque minuti (finisce un po' piu' avanti), e la sua chiave in dispensa
 * cambia con lui: fino al 29/09 si ricalcolava TUTTO da capo ogni volta - con la
 * mappa aperta mentre uno guida, un'ora di viaggio erano dodici ricalcoli dello
 * stesso viaggio, e ogni richiesta costa venti crediti. Ma le richieste che
 * compongono un viaggio sono le stesse di cinque minuti prima, tranne l'ultima:
 * la fila delle tappe parte sempre dall'inizio, quindi i pezzi gia' chiesti
 * hanno la stessa identica domanda. Qui si ricordano le RISPOSTE, domanda per
 * domanda, per tutta la vita della pagina: al giro dopo esce di casa solo la
 * coda nuova. Si ricorda solo cio' che e' andato a buon fine (un rifiuto non e'
 * una risposta), e non piu' di RISPOSTE_MAX per non gonfiare la memoria.
 */
const RISPOSTE = new Map();
const RISPOSTE_MAX = 400;

async function chiedi(url, opzioni) {
  const domanda = url + '\n' + ((opzioni && opzioni.body) || '');
  if (RISPOSTE.has(domanda)) {
    return new Response(RISPOSTE.get(domanda), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  const r = await chiediDavvero(url, opzioni);
  const testo = await r.text();
  if (RISPOSTE.size >= RISPOSTE_MAX) RISPOSTE.delete(RISPOSTE.keys().next().value);
  RISPOSTE.set(domanda, testo);
  return new Response(testo, { status: 200, headers: { 'Content-Type': 'application/json' } });
}

async function chiediDavvero(url, opzioni) {
  let attesa = 1500;
  for (let prova = 0; prova < 5; prova++) {
    const passa = Date.now() - CODA.quando;
    if (passa < RESPIRO) await new Promise((r) => setTimeout(r, RESPIRO - passa));
    CODA.quando = Date.now();
    let r = null;
    try {
      r = await fetch(url, opzioni);
    } catch (e) {
      r = null;   // rete saltata: si riprova come un rifiuto
    }
    if (r && r.ok) return r;
    if (r && r.status !== 429 && r.status < 500) throw new Error(url.split('/')[2] + ' ha risposto ' + r.status);
    const dice = r ? Number(r.headers.get('Retry-After')) : 0;
    const quanto = dice > 0 ? Math.min(dice * 1000, 15000) : attesa;
    CODA.quando = Date.now() + quanto;   // tutta la fila si mette in pausa
    await new Promise((r2) => setTimeout(r2, quanto));
    attesa = Math.min(attesa * 2, 12000);
  }
  throw new Error(url.split('/')[2] + ' non risponde');
}

/* ------------------------------------------------------------------ conti */

/** da che parte si va da un punto all'altro, in gradi (0 = nord, 90 = est) */
function bussola(a, b) {
  const f1 = (a[0] * Math.PI) / 180;
  const f2 = (b[0] * Math.PI) / 180;
  const dl = ((b[1] - a[1]) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(f2);
  const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return Math.round((((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360);
}

/**
 * IN CHE DIREZIONE ANDAVA, ai capi di un buco. Senza questo il calcolatore non
 * sa su quale carreggiata mettere il punto, e su una strada a due carreggiate
 * sceglie quella sbagliata: per arrivarci "legalmente" prosegue fino allo
 * svincolo, gira e torna indietro. Il 26/09 la galleria della MeBo - 117 secondi
 * senza una lettura, 1717 metri di buco - veniva chiesta cosi' e tornava lunga
 * 4778 m invece di 2020: il 278% della linea d'aria, oltre il tetto del giro, e
 * al suo posto restava una riga dritta. Con la direzione: 118%, e la scia passa
 * nella galleria.
 * La direzione si ricava dalle letture vicine, non dal `course` del telefono,
 * che vale zero quando non lo sa. Al PRIMO capo del buco conta come ci e'
 * ARRIVATA (la lettura di prima), all'ultimo come ne e' RIPARTITA (quella
 * dopo): misurato su tutti i buchi del 26/09, 14 riprese su 17 contro 13.
 */
function versoDiMarcia(usati, i, ruolo) {
  if (ruolo === 'arrivo') {
    for (let k = i - 1; k >= 0; k--) {
      if (mappaDistanza(usati[k], usati[i]) >= ROTTA_MIN) return bussola(usati[k], usati[i]);
    }
    return versoDiMarcia(usati, i, 'partenza');
  }
  for (let k = i + 1; k < usati.length; k++) {
    if (mappaDistanza(usati[i], usati[k]) >= ROTTA_MIN) return bussola(usati[i], usati[k]);
  }
  if (ruolo === 'partenza') {
    for (let k = i - 1; k >= 0; k--) {
      if (mappaDistanza(usati[k], usati[i]) >= ROTTA_MIN) return bussola(usati[k], usati[i]);
    }
  }
  return null;
}

function lunghezza(g) {
  let l = 0;
  for (let i = 1; i < g.length; i++) l += mappaDistanza(g[i - 1], g[i]);
  return l;
}

/** la distanza di un punto dalla linea, segmento per segmento (conto piano:
    i tratti sono corti e la terra non fa in tempo a curvare) */
function dallaLinea(p, linea) {
  const ky = 111320;                                  // metri per grado di latitudine
  const kx = ky * Math.cos((p[0] * Math.PI) / 180);   // e di longitudine, a questa latitudine
  let minimo = Infinity;
  for (let i = 1; i < linea.length; i++) {
    const a = linea[i - 1];
    const b = linea[i];
    const px = (p[1] - a[1]) * kx;
    const py = (p[0] - a[0]) * ky;
    const bx = (b[1] - a[1]) * kx;
    const by = (b[0] - a[0]) * ky;
    const l2 = bx * bx + by * by;
    let t = l2 ? (px * bx + py * by) / l2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const d = Math.hypot(px - t * bx, py - t * by);
    if (d < minimo) minimo = d;
  }
  return minimo;
}

/** polilinea compressa a sei decimali, come la manda Valhalla */
function decomprimi(testo) {
  const fuori = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  while (i < testo.length) {
    let risultato = 1;
    let spostamento = 0;
    let b;
    do {
      b = testo.charCodeAt(i++) - 63 - 1;
      risultato += b << spostamento;
      spostamento += 5;
    } while (b >= 0x1f);
    lat += risultato & 1 ? ~(risultato >> 1) : risultato >> 1;
    risultato = 1;
    spostamento = 0;
    do {
      b = testo.charCodeAt(i++) - 63 - 1;
      risultato += b << spostamento;
      spostamento += 5;
    } while (b >= 0x1f);
    lon += risultato & 1 ? ~(risultato >> 1) : risultato >> 1;
    fuori.push([lat / 1e6, lon / 1e6]);
  }
  return fuori;
}

/* --------------------------------------------------- viaggi, mezzo, letture */

/**
 * Spezza la giornata in VIAGGI, e il metro e' l'orario. Fermi a lungo NELLO
 * STESSO POSTO vuol dire viaggio finito. Fermi a lungo ma lontano vuol dire che
 * il telefono ha tardato a mandare la posizione: e' sempre lo stesso viaggio, e
 * quel buco lo riempie la via.
 */
/* IL SILENZIO LUNGO. Oltre questo buco senza nessuna lettura non si unisce piu'
   niente: non e' un telefono che tarda, e' un dispositivo spento. "seat" (il
   telefono in auto) si accende solo col motore: il 15/09 era vicino a scuola la
   mattina, a casa alle 15:04-15:08 e a Bolzano alle 16:01, e la scheda faceva un
   solo "Andata dalle 06:42 alle 16:01" disegnando strade mai percorse. */
/* 35 e non 30: gli orologi da fermi mandano OGNI 30 minuti esatti, e col
   limite sul filo bastava un secondo di ritardo per spezzare in due. Nella
   notte del 10/12 il 35 era stato incolpato della scia monca del 9/12 sera
   e riportato a 30: processo rifatto, era innocente (colpevole era la coda
   dei punti identici in entita.js, e mezza colpa del profilo "bus" nelle
   schede della dashboard di stephania). */
const SILENZIO_MAX = 35 * 60000;
/* IL SILENZIO AI BORDI DI UN VIAGGIO NON E' VIAGGIO. Un orologio in zona
   pinga ogni 15-28 minuti: l'ultima lettura ferma e la prima in movimento
   possono distare mezz'ora, e quel mezz'ora finiva negli orari del viaggio
   (16/12: mamma, giro vero di 19 minuti raccontato come 1 h 15). Sotto
   SILENZIO_MAX il taglio del buco non scatta, quindi: se il primo o l'ultimo
   passo di un viaggio e' un salto piu' lungo di cosi', l'orario del viaggio
   parte/finisce sulla lettura INTERNA; la linea resta intera, i chilometri
   pure. Dieci minuti: ben sopra la cadenza in movimento (1,5-3 min), ben
   sotto quella da fermo (15-28). */
export const BORDO_MS = 10 * 60000;

/*
 * IL VIAGGIO DORMITO (21/12, Mattia: ultima lettura a scuola 13:24, la prima
 * dopo e' GIA' A CASA alle 13:38 - "viaggi di un minuto è impossibile
 * 2,6km"). Il taglio dei bordi qui sotto dava TUTTO il silenzio alla sosta,
 * e al viaggio restava un moncherino di un minuto per 2,7 chilometri: il
 * silenzio pero' non era da fermo, CONTENEVA la strada. Il bordo si rifila
 * ancora, ma al viaggio resta almeno il tempo per coprire in linea d'aria,
 * a passo largo (36 km/h), la distanza fra le due letture ai lati del buco:
 * chi ha dormito per tutta la strada si vede dare indietro i minuti che la
 * strada vuole come minimo (scuola-casa: tre minuti e mezzo, non uno); chi
 * dormiva da fermo ha le due letture a pochi metri e perde il silenzio come
 * prima (16/12: uscita vera 07:53:30, il viaggio parte 07:53 e rotti).
 */
export const BORDO_VOLO = 10;   // m/s, 36 km/h: il passo largo del minimo onesto

/** gli orari di un viaggio senza i silenzi ai bordi, ma mai sotto il minimo */
export function rifilaBordi(punti) {
  let da = punti[0][2] || 0;
  let a = punti[punti.length - 1][2] || 0;
  if (punti.length < 2) return { da: da, a: a };
  const volo = (p, q) => (mappaDistanza(p, q) / BORDO_VOLO) * 1000;
  if (punti.length === 2) {
    /* due sole letture: il buco E' tutto il viaggio. Il tempo oltre il
       minimo e' attesa da fermo alla partenza (si era ancora la' quando
       l'orologio dormiva a ritmo da fermo) e va alla sosta accanto; la
       lettura d'arrivo invece e' una prova, e l'arrivo non si tocca. */
    if (a - da > BORDO_MS) da = Math.max(da, a - volo(punti[0], punti[1]));
    return { da: da, a: a };
  }
  const p1 = punti[1][2] || 0;
  if (p1 - da > BORDO_MS) da = Math.max(da, p1 - volo(punti[0], punti[1]));
  const p2 = punti[punti.length - 2][2] || 0;
  if (a - p2 > BORDO_MS) {
    a = Math.min(a, p2 + volo(punti[punti.length - 2], punti[punti.length - 1]));
  }
  return { da: da, a: a };
}
const ARRIVO_MAX = 300000;       /* ms: quanto puo' durare l'avvicinamento (o l'uscita) di una sosta.
                                    Erano 2 minuti: il 12/10 mamma parcheggia a scuola, il telefono
                                    tace 4 minuti e poi la mette 40 m piu' avanti: la scia finiva 57 m
                                    prima dei pallini. Cinque minuti, quanto una sosta */

export function viaggi(punti, fermoM, pausaMin) {
  if (punti.length < 2) return [];
  const tronconi = [];
  let t0 = 0;
  for (let k = 1; k <= punti.length; k++) {
    if (k === punti.length || (punti[k][2] || 0) - (punti[k - 1][2] || 0) > SILENZIO_MAX) {
      tronconi.push(punti.slice(t0, k));
      t0 = k;
    }
  }
  if (tronconi.length > 1) {
    return tronconi.reduce((tutti, t) => tutti.concat(viaggiContinui(t, fermoM, pausaMin)), []);
  }
  return viaggiContinui(punti, fermoM, pausaMin);
}

/**
 * LA CODA NON E' UNA SOSTA. Il 12/10 mamma davanti alla scuola avanza in fila
 * per cinque minuti lungo via dell'Olmo, cento metri in tutto: per la regola
 * "cinque minuti entro cento metri" era una sosta, e dentro la sosta la scia
 * non si disegna: i pallini salivano lungo la via e la riga si fermava in
 * fondo. Una sosta vera BALLA intorno a un punto; una coda AVANZA sempre dalla
 * stessa parte. Quindi: se le letture, proiettate sull'asse dalla prima
 * all'ultima, coprono piu' di CODA_MIN metri e tornano indietro quasi mai, e'
 * una coda, e resta viaggio.
 */
const CODA_MIN = 60;
function coda(punti, i, j) {
  const a = punti[i];
  const b = punti[j - 1];
  const lungo = mappaDistanza(a, b);
  if (lungo < CODA_MIN) return false;
  const k = Math.cos((a[0] * Math.PI) / 180);
  const ax = (b[1] - a[1]) * k;
  const ay = b[0] - a[0];
  const norma = Math.sqrt(ax * ax + ay * ay) || 1;
  let prec = 0;
  let indietro = 0;
  let passi = 0;
  let vicine = 0;
  let lontane = 0;
  for (let n = i; n < j; n++) {
    /* le letture imprecise non contano: una da 128 m saltava avanti di 25 m e
       tutte le buone dopo sembravano tornare indietro */
    if (n > i && n < j - 1 && Number(punti[n][3]) > RICALCO_PREC) continue;
    const t = (((punti[n][1] - a[1]) * k) * ax + (punti[n][0] - a[0]) * ay) / norma;
    const metri = (t / norma) * lungo;
    if (n > i) {
      passi += 1;
      if (metri < prec - 10) indietro += 1;
      if (metri < lungo / 2) vicine += 1; else lontane += 1;
    }
    prec = Math.max(prec, metri);
  }
  /* ...e ci devono essere letture in TUTTE E DUE le meta' dell'asse, oltre
     alla prima: una sosta che comincia con la lettura d'arrivo a cento metri
     ha l'ultima lontana dalla prima e nessun passo indietro, ma dopo la prima
     sono tutte in fondo. Una coda avanza a scatti: qualche lettura vicino
     all'inizio, qualcuna verso la fine. */
  if (vicine < 2 || lontane < 2) return false;
  return indietro <= Math.max(1, Math.floor(passi * 0.1));
}

function viaggiContinui(punti, fermoM, pausaMin) {
  if (punti.length < 2) return [];
  const pausa = Math.max(1, pausaMin) * 60000;
  /* Il minimo era sessanta, e voleva dire che scrivendo cinquanta ne valevano
     sessanta lo stesso: l'impostazione diceva una bugia. Un minimo pero' serve,
     se no con zero non si raggruppa piu' niente e ogni respiro del GPS diventa
     un viaggio. Venticinque metri e' il ballo di un telefono fermo con una
     presa decente: sotto quella misura non c'e' niente da distinguere. */
  const raggio = Math.max(25, fermoM);
  /* Ogni posizione si porta il numero del POSTO dove si e' fermi: -1 vuol dire
     che si stava andando. Non basta sapere "qui e' fermo": due soste in due
     posti diversi, una dopo l'altra, sono due cose diverse. Prima avevano tutte
     e due lo stesso cartellino "fermo", finivano nello stesso pezzo, e per
     unirle si tirava una riga da un posto all'altro attraverso i campi. */
  const posto = new Array(punti.length).fill(-1);
  let quale = 0;
  let i = 0;
  while (i < punti.length) {
    let j = i + 1;
    while (j < punti.length && mappaDistanza(punti[i], punti[j]) <= raggio) j++;
    if (j - i > 1 && (punti[j - 1][2] || 0) - (punti[i][2] || 0) >= pausa && !coda(punti, i, j)) {
      /* LA SOSTA COMINCIA DOVE CI SI FERMA, NON ALLA PRIMA LETTURA CHE LE STA
         VICINO. La regola sopra prende come prima lettura della sosta la prima
         da cui tutte le seguenti restano entro il raggio: con cento metri di
         raggio e' ancora in strada - il 06/10 papa' a 96 m da casa, il 03/10
         mamma sulla via Stazione a 64 m dal parcheggio del supermercato - e la
         scia finiva li', perche' dentro la sosta non si disegna. Quindi, trovata
         la sosta, se ne guarda il centro e si restituiscono al viaggio le
         letture di testa che si stanno ancora AVVICINANDO al centro da oltre
         `cuore` metri, e quelle di coda che se ne stanno gia' ALLONTANANDO. La
         sosta deve restare una sosta: almeno due letture e la pausa intera, se
         no si lascia com'era. */
      const cuore = Math.max(25, raggio * 0.3);
      let lat = 0;
      let lon = 0;
      for (let k = i; k < j; k++) { lat += punti[k][0]; lon += punti[k][1]; }
      const centro = [lat / (j - i), lon / (j - i)];
      let da = i;
      let a = j;
      /* La testa va al viaggio fino alla PRIMA lettura che entra nel cuore
         della sosta, se ci arriva entro ARRIVO_MAX; la coda dall'ULTIMA che
         ne esce. Non "finche' ogni passo si avvicina": il 07/10 mamma davanti
         alla scuola aveva due letture a 85 e 90 m dal centro, una a est e una
         a nord, e la regola passo-passo si fermava al primo passo lasciando la
         scia 130 m prima della scuola. Il limite di tempo serve a non
         scambiare per arrivo chi gira per venti minuti dentro i cento metri. */
      let dentro = -1;
      for (let k = i; k < j; k++) { if (mappaDistanza(punti[k], centro) <= cuore) { dentro = k; break; } }
      if (dentro > i && (punti[dentro][2] || 0) - (punti[i][2] || 0) <= ARRIVO_MAX) da = dentro;
      let ultimo = -1;
      for (let k = j - 1; k >= da; k--) { if (mappaDistanza(punti[k], centro) <= cuore) { ultimo = k; break; } }
      if (ultimo >= 0 && ultimo < j - 1 && (punti[j - 1][2] || 0) - (punti[ultimo][2] || 0) <= ARRIVO_MAX) a = ultimo + 1;
      if (a - da < 2 || (punti[a - 1][2] || 0) - (punti[da][2] || 0) < pausa) { da = i; a = j; }
      for (let k = da; k < a; k++) posto[k] = quale;
      quale += 1;
      i = j;
    } else {
      i++;
    }
  }
  /* Si restituiscono TUTTI i blocchi, anche quelli fermi. Quelli fermi non si
     mandano al calcolatore - non c'e' via da agganciare, e' uno che sta li' - ma
     si disegnano lo stesso con le posizioni vere: buttarle via lasciava un pezzo
     mancante.

     ATTENZIONE, e' qui che nasceva la striscia fuori strada. Il pezzo di strada
     fra l'ultima posizione del viaggio e la prima della sosta finiva DENTRO TUTTI
     E DUE i blocchi: il viaggio lo faceva calcolare e lo appoggiava sulla via, la
     sosta lo ridisegnava dritto per i campi, e sopra la strada buona restava una
     riga storta. Adesso ogni tratto sta in UN blocco solo: il viaggio arriva fino
     alla prima posizione della sosta, e la sosta comincia da li'. */
  const fuori = [];
  let corsa = [punti[0]];
  for (let k = 1; k < punti.length; k++) {
    if (posto[k] === posto[k - 1]) {
      corsa.push(punti[k]);
      continue;
    }
    const eraFermo = posto[k - 1] >= 0;
    const oraFermo = posto[k] >= 0;
    if (eraFermo && oraFermo) {
      /* Da un posto a un altro senza niente in mezzo: il telefono non ha mandato
         nessuna posizione per la strada, ma lo spostamento c'e' stato. Non e'
         piu' sosta: e' un viaggio di due punti, e la via fra quei due la chiede
         il calcolatore come per ogni altro buco. */
      if (corsa.length > 1) fuori.push({ punti: corsa, fermo: true });
      fuori.push({ punti: [punti[k - 1], punti[k]], fermo: false });
      corsa = [punti[k]];
    } else if (eraFermo) {
      // finita la sosta: il viaggio parte dall'ultima posizione della sosta
      if (corsa.length > 1) fuori.push({ punti: corsa, fermo: true });
      corsa = [punti[k - 1], punti[k]];
    } else {
      // finito il viaggio: arriva fino alla prima posizione della sosta, e la
      // sosta comincia da li'. Nessun tratto disegnato due volte.
      corsa.push(punti[k]);
      fuori.push({ punti: corsa, fermo: false });
      corsa = [punti[k]];
    }
  }
  if (corsa.length > 1) fuori.push({ punti: corsa, fermo: posto[punti.length - 1] >= 0 });

  /* ULTIMA SETACCIATA, ed e' quella che toglie la ragnatela dentro le soste.
     Fra una sosta e l'altra restano dei bloccheitti "in movimento" di due o tre
     posizioni: il telefono che si sveglia, manda una lettura sballata di trenta
     metri e si riaddormenta. Per il calcolatore erano viaggi a tutti gli
     effetti, li appoggiava sulla via piu' vicina, e sulla mappa comparivano
     pezzi di strada che nessuno ha fatto - senza che il cursore della sosta li
     potesse spegnere, perche' viaggi non sono soste.
     Il metro ce l'avevamo gia' e si chiama fermo_m, "sotto questo spostamento
     non e' un viaggio": se il blocco non si allontana MAI piu' di tanto da dove
     e' partito, non ha portato da nessuna parte ed e' sosta. Si guarda la
     distanza massima dal punto di partenza, non quella fra il primo e l'ultimo:
     un giro vero che parte da casa e ci torna finisce vicino a dove e'
     cominciato, ma in mezzo si e' allontanato di chilometri. */
  const centro = (g) => [
    g.reduce((t, x) => t + x[0], 0) / g.length,
    g.reduce((t, x) => t + x[1], 0) / g.length,
  ];
  fuori.forEach((b, i) => {
    if (b.fermo) return;
    const g = b.punti;
    let lontano = 0;
    for (let n = 1; n < g.length; n++) {
      const q = mappaDistanza(g[0], g[n]);
      if (q > lontano) lontano = q;
    }
    if (lontano < raggio) {
      b.fermo = true;
      return;
    }
    /* SECONDA SETACCIATA: il blocco che ESCE E TORNA. Ogni tanto il telefono si
       sveglia e manda una posizione buttata li' a un centinaio di metri, poi
       quella dopo e' di nuovo dov'era. Per la prima setacciata quello e' un
       viaggio - si e' allontanato abbastanza - e il calcolatore ci costruisce
       sopra un pezzo di strada che nessuno ha percorso.
       Si riconosce da tre cose insieme: finisce dov'era cominciato, la sosta
       prima e la sosta dopo sono lo stesso posto (i due mucchi si toccano, cioe'
       i centri distano meno di due raggi), e in mezzo non e' andato lontano.
       Quest'ultima e' la condizione che salva i giri veri: mamma parte da casa,
       fa dieci chilometri e torna a casa, e anche lei finisce dov'era partita -
       ma in mezzo si e' allontanata di chilometri, non di cento metri. */
    const prima = i > 0 && fuori[i - 1].fermo ? centro(fuori[i - 1].punti) : null;
    const dopo = i + 1 < fuori.length && fuori[i + 1].fermo ? centro(fuori[i + 1].punti) : null;
    if (!prima || !dopo) return;
    if (lontano >= raggio * 3) return;
    if (mappaDistanza(g[0], g[g.length - 1]) >= raggio) return;
    if (mappaDistanza(prima, dopo) >= raggio * 2) return;
    b.fermo = true;
  });
  return fuori;
}

/**
 * Che mezzo era, letto dalla velocita'. Si guardano SOLO i tratti lunghi almeno
 * 150 m: quelli corti sono le manovre sotto casa, dove anche un'auto va a passo
 * d'uomo. Poi si prende l'ottantesimo per cento, che scarta la lettura assurda.
 */
function mezzo(punti) {
  const vel = [];
  for (let i = 1; i < punti.length; i++) {
    const m = mappaDistanza(punti[i - 1], punti[i]);
    const sec = ((punti[i][2] || 0) - (punti[i - 1][2] || 0)) / 1000;
    if (m < 150 || sec < 3) continue;
    const kmh = (m / sec) * 3.6;
    if (kmh < 130) vel.push(kmh);
  }

  let v = null;
  if (vel.length >= 3) {
    vel.sort((a, b) => a - b);
    v = vel[Math.min(vel.length - 1, Math.floor(vel.length * 0.8))];
  } else if (vel.length) {
    /*
     * Uno o due tratti lunghi e basta: vuol dire che il telefono ha taciuto per
     * minuti, e fra due letture lontane la linea d'aria e' sempre piu' corta
     * della strada vera. Quella velocita' non dice che mezzo era, dice solo
     * quanto ha taciuto il telefono: un'auto in paese viene fuori a sedici
     * all'ora, cioe' una bicicletta. E alla bicicletta il calcolatore lascia
     * fare i sensi unici al contrario, dove il cartello lo permette: la scia
     * scende per una via dove in macchina non si puo' scendere.
     * Con cosi' poche prove si sceglie l'auto, che e' la piu' prudente.
     */
    return 'auto';
  } else {
    /*
     * Nessun tratto lungo abbastanza: succede nei giri corti dentro il paese.
     * Prima qui si rispondeva "a piedi", e a piedi il calcolatore puo' passare
     * per i vicoli e i passaggi pedonali: la scia tagliava in mezzo all'isolato
     * invece di girargli intorno. Meglio guardare la media di tutto il viaggio.
     */
    let m = 0;
    for (let i = 1; i < punti.length; i++) m += mappaDistanza(punti[i - 1], punti[i]);
    const sec = ((punti[punti.length - 1][2] || 0) - (punti[0][2] || 0)) / 1000;
    if (m > 0 && sec > 5) v = (m / sec) * 3.6;
  }

  // se non si capisce proprio, si sceglie l'auto: e' la piu' prudente, perche'
  // non le e' permesso passare dove passa solo la gente a piedi
  if (v === null) return 'auto';
  if (v <= 7) return 'pedestrian';
  if (v <= 25) return 'bicycle';
  return 'auto';
}

/**
 * LE GEMELLE. Ogni tanto il telefono manda DUE posizioni con lo stesso secondo,
 * lontane fra loro centinaia di metri: una delle due e' presa male. Nell'ordine
 * in cui arrivano possono anche essere invertite, e allora la scia fa un salto
 * avanti e uno indietro. Quel salto e' un buco per il calcolatore, che prova a
 * riempirlo con una strada, e quando la strada e' troppo lunga viene scartata e
 * resta una riga dritta in mezzo alle case.
 * Quale delle due si butta lo dice la lettura SUCCESSIVA: si tiene quella piu'
 * vicina a dove si e' andati davvero dopo.
 */
function gemelle(punti) {
  const fuori = [];
  let i = 0;
  while (i < punti.length) {
    const p = punti[i];
    const q = punti[i + 1];
    const dopo = punti[i + 2];
    const doppia = q && dopo
      && Math.abs((q[2] || 0) - (p[2] || 0)) < 2000
      && mappaDistanza(p, q) > 15;
    if (!doppia) {
      fuori.push(p);
      i += 1;
      continue;
    }
    /* DUE LETTURE BUONE NELLO STESSO SECONDO NON SONO UNA SBAGLIATA: e' il
       telefono che consegna insieme la posizione vecchia e quella nuova, in
       ordine sparso. Buttarne una perdeva proprio il pezzo che conta: il 15/09
       seat arriva in cima allo svincolo del ponte (lettura buona, 3 m) e la
       gemella vecchia, piu' vicina alla lettura dopo, la cancellava; la scia
       perdeva l'anello e il pezzo rimasto non si agganciava (442, riga dritta).
       Se tutte e due sono precise si tengono TUTTE E DUE, nell'ordine che fa
       meno strada partendo dall'ultima tenuta. Se una e' presa male (oltre
       RICALCO_PREC) resta la regola di prima. */
    const buone = Number(p[3]) <= RICALCO_PREC && Number(q[3]) <= RICALCO_PREC;
    const prima = fuori[fuori.length - 1];
    /* ...MA LA GEMELLA CHE SI RIPETE UGUALE E' QUELLA FERMA. Il 03/10 mamma e'
       gia' a 800 m da casa e il telefono infila, ogni dieci secondi, la stessa
       identica posizione di casa (stesse coordinate al decimillesimo, stessa
       precisione: un fix Wi-Fi rimasto in pancia) in mezzo alle letture vere.
       Erano tutte e due "buone", quindi si tenevano entrambe, e lo sbalzo non
       le isolava perche' arrivavano a coppie: la scia tornava a casa e
       ripartiva due volte, giri da 900 e 1500 m. Una posizione VERA non si
       ripete identica a distanza di secondi mentre si e' in marcia; quella
       che ha una copia esatta entro mezzo minuto e' la ferma, e si butta. */
    const copia = (x, k) => {
      for (let j = Math.max(0, k - 12); j < Math.min(punti.length, k + 12); j++) {
        const y = punti[j];
        if (y === x || Math.abs((y[2] || 0) - (x[2] || 0)) > 30000) continue;
        if (y[0] === x[0] && y[1] === x[1] && y[3] === x[3]) return true;
      }
      return false;
    };
    const pCopia = copia(p, i);
    const qCopia = copia(q, i + 1);
    if (pCopia !== qCopia) {
      fuori.push(pCopia ? q : p);
      i += 2;
      continue;
    }
    if (buone && prima) {
      if (mappaDistanza(prima, q) < mappaDistanza(prima, p)) fuori.push(q, p);
      else fuori.push(p, q);
    } else {
      fuori.push(mappaDistanza(q, dopo) < mappaDistanza(p, dopo) ? q : p);
    }
    i += 2;
  }
  return fuori;
}

/**
 * GLI SBALZI. Ogni tanto il telefono spara UNA lettura a centinaia di metri e
 * quella dopo torna dov'era: fra le due ci sarebbero trecento all'ora. La scia
 * ci va dietro, il calcolatore cerca una strada per arrivarci e ne sceglie una
 * sbagliata - la circonvallazione invece della via del paese.
 * Si butta solo la lettura che, tolta di mezzo, rimette il pezzo dentro il
 * possibile: se il salto resta impossibile anche senza di lei, allora non e'
 * uno sbalzo ma un buco vero, e quella lettura e' l'unica cosa che abbiamo.
 */
function sbalzi(punti) {
  if (punti.length < 3) return punti;
  const andatura = (a, b) => {
    const sec = Math.max(0.5, ((b[2] || 0) - (a[2] || 0)) / 1000);
    return (mappaDistanza(a, b) / sec) * 3.6;
  };
  const fuori = [punti[0]];
  for (let i = 1; i < punti.length - 1; i++) {
    const a = fuori[fuori.length - 1];
    const b = punti[i];
    const c = punti[i + 1];
    if (Math.max(andatura(a, b), andatura(b, c)) > TELETRASPORTO
      && andatura(a, c) <= TELETRASPORTO) continue;
    fuori.push(b);
  }
  fuori.push(punti[punti.length - 1]);
  return fuori;
}

/*
 * LE LETTURE IMPRECISE NON GUIDANO LA VIA. Una posizione con cento metri di
 * precisione dichiarata puo' cadere sulla strada accanto, e il calcolatore la
 * prende sul serio: il 15/09 a Bolzano una lettura da 110 m messa su via Galilei
 * trasformava 630 m di via Arginale in un giro di 2975 m, la via veniva scartata
 * perche' troppo lunga e restava una riga dritta che tagliava tutto. Senza quella
 * lettura il calcolatore da' 749 m sulla strada giusta.
 * Si tolgono dal CALCOLO (i pallini restano tutti) quelle oltre PREC_VIA metri,
 * ma mai la prima e l'ultima, e mai se ne resterebbero meno di due.
 */
const PREC_VIA = MAPPA_PREC_VIA;
const COERENZA = 50;             /* metri: una lettura mezza-precisa (fra RICALCO_PREC e
                                    PREC_VIA) guida la via solo se sta entro tanto dal
                                    filo fra le vicine precise */
function senzaImprecise(punti) {
  const fuori = punti.filter((p, i) => i === 0 || i === punti.length - 1
    || !(Number(p[3]) > PREC_VIA));
  if (fuori.length < 2) return punti;
  /* LA MEZZA-PRECISA DEVE ESSERE COERENTE CON LE VICINE. Il 06/10 mamma riparte
     dal casello di Bolzano Sud con una lettura da 52 m presa sotto la pensilina,
     150 m piu' a est della strada: sotto il limite dei 60, quindi tenuta, e il
     viaggio ripartiva in mezzo ai capannoni con le rette per tornare sulla via.
     Abbassare il limite a 40 butterebbe 49 letture buone per toglierne 6
     (misurato su 102 viaggi). Quindi: fra 41 e 60 m si tiene solo se sta entro
     COERENZA metri dal filo che unisce le vicine precise; se ne e' lontana e'
     un pallino vuoto, come quelle oltre i 60. I capi del viaggio restano. */
  const precisa = (p) => !(Number(p[3]) > RICALCO_PREC);
  const dalFilo = (p, a, b) => {
    const ab = mappaDistanza(a, b);
    if (ab < 1) return mappaDistanza(p, a);
    const k = Math.cos((a[0] * Math.PI) / 180);
    const ax = (b[1] - a[1]) * k;
    const ay = b[0] - a[0];
    const px = (p[1] - a[1]) * k;
    const py = p[0] - a[0];
    const t = Math.max(0, Math.min(1, (px * ax + py * ay) / (ax * ax + ay * ay)));
    return mappaDistanza(p, [a[0] + t * ay, a[1] + (t * ax) / k]);
  };
  const tenute = fuori.filter((p, i) => {
    if (precisa(p)) return true;
    /* Anche i capi: al casello la lettura da 52 m era il PRIMO punto del
       viaggio (l'ultimo della sosta), e i capi passavano senza controllo. Un
       capo impreciso si tiene solo se la lettura precisa piu' vicina sta
       entro COERENZA piu' la sua precisione: cosi' il viaggio riparte dalla
       prima lettura buona invece che dai capannoni. */
    if (i === 0 || i === fuori.length - 1) {
      const vicina = fuori.find((q, j) => j !== i && precisa(q) && mappaDistanza(p, q) <= COERENZA + Number(p[3]));
      if (vicina) return true;
      if (!fuori.some((q, j) => j !== i && precisa(q))) return true;
      /* ...MA IL CAPO UNICO TESTIMONE DI UN TRATTO LUNGO SI TIENE. Il 16/12
         l'orologio di mattia tace 42 minuti e si sveglia in marcia con una
         lettura da 56 m, a 1,2 km dalla successiva: era l'unico testimone di
         quel pezzo, e buttarla cancellava la prima gamba dalla scia e dai
         chilometri (viaggio delle 17:06: "1,1 km" invece di 2,3, linea che
         partiva dalla circonvallazione). Se fra un capo impreciso e la lettura
         tenuta accanto c'e' piu' strada di DIECI VOLTE la sua incertezza,
         l'errore che puo' portare e' spiccioli rispetto al pezzo che si
         perderebbe: si tiene. Al casello del 06/10 la lettura dopo era a poche
         centinaia di metri, ben sotto il decuplo di 52: resta buttata. */
      const dentro = i === 0 ? fuori[i + 1] : fuori[i - 1];
      return !!dentro && mappaDistanza(p, dentro) > Number(p[3]) * 10;
    }
    let a = i - 1;
    while (a > 0 && !precisa(fuori[a])) a -= 1;
    let b = i + 1;
    while (b < fuori.length - 1 && !precisa(fuori[b])) b += 1;
    if (!precisa(fuori[a]) || !precisa(fuori[b])) return true;
    return dalFilo(p, fuori[a], fuori[b]) <= COERENZA;
  });
  return tenute.length >= 2 ? tenute : fuori;
}

/** una lettura ogni venticinque metri, e niente di quello che manda da fermo */
/**
 * LA LETTURA FERMA IN MEZZO AL MOVIMENTO. Il telefono ogni tanto rimanda piu'
 * volte, a distanza di secondi, la STESSA identica posizione (coordinate al
 * decimillesimo e precisione uguali) di un posto dove era prima - casa, di
 * solito - mentre le letture vere lo danno gia' a centinaia di metri. Il
 * 12/10 mamma parte da casa: sette copie della lettura di casa in trenta
 * secondi, infilate fra le letture vere a 120, 140, 280 e 400 metri. La
 * gemella ne prende solo le coppie nello stesso secondo, lo sbalzo solo i
 * salti sopra i 200 km/h, e quelle restavano: la scia tornava a casa e
 * ripartiva, con un giro di 388 m su strada Colterenzio che nessuno ha fatto.
 * Regola: se una lettura ha una copia identica entro due minuti e in mezzo ci
 * sono almeno due letture a piu' di 100 metri, tutte le copie sono ferme e si
 * buttano. Chi sta fermo davvero non ha letture a cento metri in mezzo.
 */
const FERMA_FINESTRA = 120000;
const FERMA_LONTANO = 100;
function ferme(punti) {
  if (punti.length < 4) return punti;
  const via = new Set();
  for (let i = 0; i < punti.length; i++) {
    if (via.has(i)) continue;
    const p = punti[i];
    const copie = [i];
    for (let j = i + 1; j < punti.length && (punti[j][2] || 0) - (p[2] || 0) <= FERMA_FINESTRA; j++) {
      const q = punti[j];
      if (q[0] === p[0] && q[1] === p[1] && q[3] === p[3]) copie.push(j);
    }
    if (copie.length < 2) continue;
    let lontane = 0;
    for (let j = i + 1; j < copie[copie.length - 1]; j++) {
      if (!copie.includes(j) && mappaDistanza(punti[j], p) > FERMA_LONTANO) lontane += 1;
    }
    if (lontane >= 2) copie.forEach((k) => via.add(k));
  }
  if (!via.size) return punti;
  const fuori = punti.filter((p, i) => !via.has(i));
  return fuori.length >= 2 ? fuori : punti;
}

/*
 * LA GITA INVENTATA. Il 17/12 alle 13:58 telefono e orologio di mamma, ferma
 * al lavoro, riportano nello stesso secondo la STESSA posizione a un chilometro,
 * fra i vigneti verso il fiume: una posizione Wi-Fi sbagliata del provider di
 * Google, condivisa dai due apparecchi. Tre letture da 70, 71 e 49 m, e dopo
 * sessanta secondi di nuovo al lavoro con 14 m. La pulizia buttava le prime due,
 * ma la terza passava: era una mezza-precisa senza nessuna lettura PRECISA prima
 * di lei (al chiuso il telefono stava sugli 87-105 m), e il controllo del filo
 * scatta solo con vicine precise da entrambe le parti. Bastava lei: il
 * calcolatore disegnava un anello di 2,8 km mai percorso.
 * Regola: chi se ne va a piu' di DIECI VOLTE la propria incertezza e entro due
 * minuti e' di nuovo dov'era, senza nemmeno una lettura precisa in mezzo, non
 * e' mai partito: la gita si butta tutta. E' la faccia opposta della regola del
 * capo unico testimone (3.3.130): la' il viaggio prosegue e il capo lontano e'
 * l'unica traccia di un pezzo vero; qui si torna al punto di partenza in due
 * minuti, e il pezzo non e' mai esistito. Stesse soglie delle ferme: due minuti
 * di finestra, 100 m per dire "dov'era".
 */
function gite(punti) {
  if (punti.length < 3) return punti;
  const precisa = (p) => !(Number(p[3]) > RICALCO_PREC);
  const lontana = (p, q) => {
    const d = mappaDistanza(p, q);
    return d > COERENZA + Number(p[3]) && d > Number(p[3]) * 10;
  };
  const fuori = [punti[0]];
  let i = 1;
  while (i < punti.length) {
    const qui = fuori[fuori.length - 1];
    let salto = 0;
    if (!precisa(punti[i]) && lontana(punti[i], qui)) {
      for (let j = i + 1; j < punti.length
        && (punti[j][2] || 0) - (qui[2] || 0) <= FERMA_FINESTRA; j++) {
        if (mappaDistanza(punti[j], qui) > FERMA_LONTANO) continue;
        /* e' tornato dov'era: la gita e' finta solo se in mezzo
           non c'e' nemmeno una lettura precisa o vicina */
        let tutte = true;
        for (let k = i; k < j; k++) {
          if (precisa(punti[k]) || !lontana(punti[k], qui)) { tutte = false; break; }
        }
        if (tutte) salto = j;
        break;
      }
    }
    if (salto) { i = salto; continue; }
    fuori.push(punti[i]);
    i += 1;
  }
  return fuori.length >= 2 ? fuori : punti;
}

function sfoltisci(grezzi) {
  const punti = grezzi.length > 2 ? dietrofront(sbalzi(gemelle(senzaImprecise(gite(ferme(grezzi)))))) : grezzi;
  const fuori = [punti[0]];
  let daFermo = false;   // l'ultimo punto scartato lo era per l'andatura, non per la distanza
  for (let i = 1; i < punti.length; i++) {
    const u = fuori[fuori.length - 1];
    const m = mappaDistanza(u, punti[i]);
    if (m < SFOLTISCI) { daFermo = false; continue; }
    const sec = Math.max(1, ((punti[i][2] || 0) - (u[2] || 0)) / 1000);
    if ((m / sec) * 3.6 < FERMO) { daFermo = true; continue; }
    daFermo = false;
    fuori.push(punti[i]);
  }
  /* L'ultimo punto si rimette, per non tagliare la fine del viaggio, MA NON se
     era stato scartato per l'andatura. Il 02/10 mamma arriva in cortile alle
     08:18, il telefono tace sette minuti e alle 08:25 manda un fix a 136 m da
     casa (quattro posizioni identiche, via Wi-Fi): 0,99 km/h, cioe' nessuno si
     e' mosso. Rimesso come ultima tappa, il tratto fino a li' andava descritto
     al calcolatore, che per passare dal cortile senza inversione faceva il giro
     del parcheggio: 391 m di scia dove non c'era nessuna posizione. Se chi si
     e' fermato dove e' arrivato, il viaggio finisce li'; il fix resta un
     pallino senza scia. */
  const ultimo = punti[punti.length - 1];
  if (fuori[fuori.length - 1] !== ultimo && !daFermo) fuori.push(ultimo);
  return fuori;
}

/* -------------------------------------------------------- le due richieste */

/** la traccia agganciata alla via, a pezzi da cento punti */
async function aggancia(punti, profilo, giro, esito) {
  if (IN_USO.senzaAggancio) return agganciaConPercorsi(punti, profilo, giro, esito);
  try {
    return await agganciaConTraccia(punti, profilo);
  } catch (e) {
    /* IL PIANO GRATUITO NON HA L'AGGANCIO. Dal 29/09/2026 Stadia risponde 403
       a `map_match` ("Account does not have access to this endpoint"): i primi
       quattordici giorni di un account nuovo sono una prova del piano
       Professional con tutte le API, poi si resta sul gratuito, che ha solo i
       percorsi. La scheda funzionava e un giorno ha smesso, senza che nessuno
       avesse toccato niente: i tratti fitti erano diventati corde dritte.
       Quindi al primo 403 si passa ai percorsi per tutta la pagina: si descrive
       il tratto come una fila di tappe di passaggio, e il calcolatore lo mette
       sulla strada quasi come faceva l'aggancio. Misurato sul giro del 27/09:
       pallini precisi a 8 m di mediana in tutti e due i modi, 16 richieste per
       20 km. Chi ha un piano con l'aggancio continua a usarlo. */
    if (!/403/.test(String(e && e.message))) throw e;
    IN_USO.senzaAggancio = true;
    return agganciaConPercorsi(punti, profilo, giro, esito);
  }
}

/**
 * I tratti fitti descritti come tappe di passaggio, per chi non ha map_match.
 * OGNI FETTA SI CONTROLLA DA SOLA. Una tappa "di passaggio" vieta l'inversione:
 * il 29/09 mamma in fondo a via Cornaiano si e' girata per tornare, e la fetta
 * di 417 metri intorno a quel punto e' tornata lunga 1736 - il giro
 * dell'isolato per la circonvallazione e via Stazione. Il freno sul totale
 * della corsa non l'ha preso (5,5 km contro 4,1 = 136%), perche' il giro si
 * nascondeva dentro. Quindi il tetto si applica fetta per fetta; la fetta che
 * sfora si richiede con tappe normali, dove l'inversione e' permessa, e se
 * sfora ancora resta la riga fra le sue letture: al massimo si perde una fetta,
 * non si inventa un giro.
 */
function tappeDiCorsa(punti) {
  /* Le tappe si contano LUNGO LA STRADA FATTA, non in linea d'aria dall'ultima
     tappa: dove si va e si torna (il 29/09 mamma fino al tabacchino e indietro)
     la linea d'aria non cresce mai - il ritorno "sta vicino" alla tappa
     precedente - e il punto piu' lontano veniva saltato: la scia si fermava
     250 metri prima del negozio. La distanza percorsa invece cresce sempre. */
  /* E il punto in cui si TORNA INDIETRO e' sempre una tappa, anche se cade a
     meta' fra due: e' l'unica cosa che il calcolatore non puo' indovinare. Con
     le tappe a 150 m il negozio - 130 m oltre l'ultima tappa dell'andata -
     restava fuori, e la scia si girava prima. Si riconosce dalla bussola: se
     fra il passo che arriva e quello che riparte c'e' piu' di un angolo retto e
     mezzo, li' ci si e' girati. */
  const tappe = [punti[0]];
  let percorsi = 0;
  for (let i = 1; i < punti.length - 1; i++) {
    percorsi += mappaDistanza(punti[i - 1], punti[i]);
    const giroSuSe = Math.abs(((bussola(punti[i - 1], punti[i]) - bussola(punti[i], punti[i + 1]) + 540) % 360) - 180) > 135;
    if (percorsi >= TAPPA_OGNI || giroSuSe) {
      tappe.push(punti[i]);
      percorsi = 0;
    }
  }
  if (tappe[tappe.length - 1] !== punti[punti.length - 1]) tappe.push(punti[punti.length - 1]);
  return tappe;
}

function unisci(g) {
  const l = [];
  (g || []).forEach((tratta) => { if (tratta) tratta.forEach((c) => l.push(c)); });
  return l;
}

/**
 * UNA FETTA DI CORSA, CONTROLLATA. La via deve stare sotto il tetto del filo
 * delle sue tappe; se sfora si richiede con tappe normali (l'inversione e'
 * permessa), e se sfora ancora resta la riga fra le tappe.
 */
async function fettaBuona(fetta, profilo, linea, giro, esito) {
  const tappe = fetta.map((p) => [p[0], p[1]]);
  const filo = lunghezza(tappe);
  const tetto = filo * (CORSA_GIRO / 100) + CORSA_EXTRA;
  /* `rotto` dice se la riga finale nasce da un ERRORE DI RETE e non da un
     rifiuto vero del calcolatore: in quel caso il chiamante deve sapere che
     il viaggio e' guasto, se no finiva in dispensa per tre giorni con i
     fili fra i pallini (revisore 9/12) */
  let rotto = false;
  if (!linea || linea.length < 2 || lunghezza(linea) > tetto) {
    try {
      linea = unisci(await rotte(fetta, profilo, null, false));
      rotto = false;
    } catch (e) {
      linea = null;
      rotto = true;
    }
  }
  /* e prima della riga, da pullman: vedi il ripescaggio dei buchi */
  if (profilo === 'auto' && (!linea || linea.length < 2 || lunghezza(linea) > tetto)) {
    try {
      linea = unisci(await rotte(fetta, 'bus', null, false));
      rotto = false;
    } catch (e) {
      linea = null;
      rotto = true;
    }
  }
  /* LA SECONDA CHANCE: il tetto dei buchi. Il 09/10 il pullman di Mattia
     scende alla rotonda bassa di piazza Stazione, la gira e risale: 571 m per
     300 di filo, e il tetto stretto delle fette (525) lo buttava per 46 metri,
     fili fra i pallini. Una fetta che ha gia' passato il ritentativo a tappe
     normali e sta sotto il tetto dei BUCHI (via_giro + BUCO_EXTRA, qui 850)
     si tiene: il giro dell'isolato del tabacchino (1736 per 417) resta fuori
     anche cosi' (1084), e gli speroni senza letture li toglie senzaSperoni. */
  if (linea && linea.length >= 2 && lunghezza(linea) > tetto && giro
    && lunghezza(linea) <= filo * (giro / 100) + BUCO_EXTRA) return linea;
  if (!linea || linea.length < 2 || lunghezza(linea) > tetto) {
    if (rotto && esito) esito.guasto = true;
    linea = tappe;
  }
  return linea;
}

async function agganciaConPercorsi(punti, profilo, giro, esito) {
  const tappe = tappeDiCorsa(punti);
  const fuori = [];
  for (let i = 0; i < tappe.length - 1; i += TAPPE - 1) {
    const fetta = tappe.slice(i, i + TAPPE);
    if (fetta.length < 2) break;
    let linea = null;
    try {
      linea = unisci(await rotte(fetta, profilo, null, true));
    } catch (e) {
      linea = null;
    }
    linea = await fettaBuona(fetta, profilo, linea, giro, esito);
    linea.forEach((c) => fuori.push(c));
  }
  return fuori.length > 1 ? fuori : null;
}

const RACCORDO_MIN = 15;        /* metri: sotto questo due gambe consecutive si considerano attaccate,
                                   sopra si chiede il raccordo. Tutti i raccordi di una richiesta si
                                   chiedono INSIEME, in una richiesta sola: a una per raccordo erano 7
                                   in due viaggi di papa' */
const SPERONE_MAX = 600;        // metri: una deviazione chiusa piu' lunga e' un giro vero
const SPERONE_PUNTA = 70;       /* metri: la deviazione si toglie solo se la sua punta e'
                                   almeno cosi' lontana da dove comincia. Settanta, non
                                   quaranta: il 06/10 il giro della rotonda di via Stazione
                                   (punta a 50 m) veniva tagliato dritto quando la lettura
                                   sulla rotonda era stata scartata dai filtri. Una rotonda
                                   non e' mai una deviazione inventata, e nessuna qui
                                   intorno sporge piu' di sessanta metri. */
const SPERONE_MICRO = 12;       /* metri: sotto questa punta un'uscita-e-rientro esatta e' sempre un
                                   appoggio sbagliato. Dodici e non di piu': le inversioni vere in fondo
                                   ai vicoli (via Caldaro 22 m, tabacchino 34 m) devono restare */
const SPERONE_RIENTRO = 60;     /* metri: la deviazione puo' rientrare sulla via anche un
                                   po' piu' avanti di dove e' uscita (il triangolo del
                                   03/10 a Cornaiano rientrava 46 m dopo, 520 m di giro
                                   per via Molino e via del Capitello senza una lettura),
                                   purche' sia lunga almeno il triplo di quel salto */
const SPERONE_VICINA = 60;      /* metri: la deviazione si tiene se una lettura del viaggio
                                   sta entro questa distanza dalla sua punta. Sessanta e
                                   non quaranta: in fondo a via Caldaro (02/10) la lettura
                                   stava nel parcheggio, 52 m fuori dalla strada, e a 40
                                   l'andata e ritorno vera veniva tolta. Il parcheggio
                                   sotto casa (66 m), Cornaiano (113 m) e il 26/09 (151 m)
                                   restano fuori. Misurato, non scelto. */

/**
 * GLI SPERONI SENZA LETTURE. Una tappa di passaggio che cade fuori strada - un
 * cortile, un piazzale - il calcolatore la appoggia al vialetto piu' vicino, e
 * siccome da una tappa di passaggio non si puo' tornare indietro, entra, gira e
 * esce: il 02/10 mamma arriva in cortile e la scia fa il giro del parcheggio li'
 * sotto, 391 m dove nessuna posizione e' mai stata. Il segno e' questo: la via
 * esce da un punto, va fino a una punta e TORNA nello stesso punto, e vicino
 * alla punta non c'e' nessuna lettura. Una deviazione vera - il vicolo cieco in
 * fondo a cui si e' andati davvero - ha sempre una lettura sulla punta, perche'
 * e' la lettura che ce l'ha portata. Le rotonde restano: la punta sta sotto i
 * quaranta metri.
 */
/**
 * LA ROTONDA NON E' UNA DEVIAZIONE. Il 16/10 mamma torna da Bolzano per la
 * circonvallazione di Appiano e prende via Cornaiano: le due strade si toccano
 * in una rotondina dove si entra e si esce dallo STESSO moncone, quindi la via
 * del calcolatore scende il moncone, fa quasi tutto il giro dell'anello e
 * risale il moncone: 240 m di strada per 60 m in linea d'aria, nessuna lettura
 * in mezzo (il telefono aveva saltato 75 secondi). Per la regola delle
 * deviazioni era uno sperone inventato, e al suo posto restava una riga dritta
 * attraverso il triangolo fra le due strade. Un anello si riconosce: la via
 * torna ESATTAMENTE sul vertice da cui e' entrata senza ripassare da nessun
 * altro vertice (un'andata e ritorno su una strada chiusa ripassa dagli stessi
 * vertici, un anello no), ed e' corto E TONDO: il calcolatore disegna una
 * rotonda come un cerchio a tanti vertici, tutti alla stessa distanza dal
 * centro. Un rettangolo di quattro vertici in fondo a una strada chiusa (il
 * piazzale di via Ronco, 29/09 e 30/09) e' un anello ma non una rotonda, e lo
 * sperone che ci porta deve continuare a sparire come prima. I metri di una
 * rotonda non contano come strada in piu' e i suoi vertici non fanno punta:
 * resta solo quello che c'e' intorno.
 */
const ANELLO_MAX = 200;         // metri: oltre non e' una rotonda, e' un giro
const ANELLO_VERTICI = 8;       // vertici: meno di cosi' non e' un cerchio
const ANELLO_TONDO = 1.5;       // raggio massimo / raggio minimo: oltre non e' tonda
function tonda(linea, a, b) {
  if (b - a < ANELLO_VERTICI) return false;
  let la = 0;
  let lo = 0;
  for (let k = a; k < b; k++) { la += linea[k][0]; lo += linea[k][1]; }
  const centro = [la / (b - a), lo / (b - a)];
  let rMin = Infinity;
  let rMax = 0;
  for (let k = a; k < b; k++) {
    const r = mappaDistanza(centro, linea[k]);
    if (r < rMin) rMin = r;
    if (r > rMax) rMax = r;
  }
  return rMin > 0 && rMax / rMin <= ANELLO_TONDO;
}

function anelli(linea) {
  const dentro = new Set();
  for (let a = 0; a + 3 < linea.length; a++) {
    let l = 0;
    for (let b = a + 1; b < linea.length; b++) {
      l += mappaDistanza(linea[b - 1], linea[b]);
      if (l > ANELLO_MAX) break;
      if (b - a < 3 || mappaDistanza(linea[a], linea[b]) > 1) continue;
      let ripassa = false;
      for (let x = a + 1; x < b && !ripassa; x++) {
        for (let y = x + 1; y < b; y++) {
          if (mappaDistanza(linea[x], linea[y]) <= 1) { ripassa = true; break; }
        }
      }
      if (!ripassa && tonda(linea, a, b)) {
        for (let k = a + 1; k <= b; k++) dentro.add(k);
        a = b - 1;
      }
      break;
    }
  }
  return dentro;
}

function senzaSperoni(linea, letture) {
  if (!linea || linea.length < 4) return linea;
  const fuori = linea.slice();
  let dentro = anelli(fuori);

  /* UNA CHIUSURA DA i, SE C'E' DA TOGLIERE. Si guardano TUTTE le chiusure,
     dalla piu' lontana alla piu' vicina, e si toglie la prima senza letture
     in punta: prima si teneva solo la piu' lontana, e se quella aveva la
     punta su una lettura non si toglieva niente, nemmeno un anello interno
     senza letture. Con `soloEsatte` contano solo le chiusure che tornano
     sullo stesso identico punto (vedi sotto). Restituisce true se ha tolto. */
  const prova = (i, soloEsatte) => {
    let l = 0;
    const chiusure = [];
    for (let j = i + 1; j < fuori.length; j++) {
      if (dentro.has(j)) continue;   // i metri della rotonda non sono strada in piu'
      l += mappaDistanza(fuori[j - 1], fuori[j]);
      if (l > SPERONE_MAX) break;
      if (j - i < 2) continue;
      const salto = mappaDistanza(fuori[i], fuori[j]);
      if (soloEsatte) {
        if (salto <= 3) chiusure.push(j);
      } else if (salto <= RICALCO || (salto <= SPERONE_RIENTRO && l >= Math.max(100, salto * 3))) {
        chiusure.push(j);
      }
    }
    for (let c = chiusure.length - 1; c >= 0; c--) {
      const chiude = chiusure[c];
      let punta = fuori[i];
      let sporge = 0;
      for (let k = i + 1; k < chiude; k++) {
        if (dentro.has(k)) continue;   // la rotonda non fa punta
        const d = mappaDistanza(fuori[i], fuori[k]);
        if (d > sporge) { sporge = d; punta = fuori[k]; }
      }
      /* UNA LETTURA SOSTIENE LA PUNTA SE STA PIU' VICINA ALLA PUNTA CHE
         ALLA BASE. Con la sola distanza (60 m) una lettura all'incrocio
         "sosteneva" anche la punta di un moncone di 40 m che partiva da li':
         il 16/10 sull'imbocco di strada Colterenzio restava un'uscita-e-
         rientro di 40 m senza nessuna lettura dentro. Chi va davvero in fondo
         a una stradina ci lascia una lettura, e quella sta piu' vicina al
         fondo che all'imbocco. */
      const base = fuori[i];
      const conLettura = letture.some((p) => {
        const dp = mappaDistanza(p, punta);
        return dp <= SPERONE_VICINA && dp < mappaDistanza(p, base);
      });
      /* LO SPECCHIO: un'uscita che torna sui suoi stessi passi, vertice per
         vertice, e' la forma esatta dell'inversione che il calcolatore
         inventa quando fra due tappe "di passaggio" bisogna girarsi. Quella
         si toglie anche se corta (ma non micro, che ha la sua regola), purche'
         nessuna lettura ne sostenga la punta. */
      let specchio = mappaDistanza(base, fuori[chiude]) <= 3;
      for (let k = 1; specchio && i + k < chiude - k; k++) {
        if (mappaDistanza(fuori[i + k], fuori[chiude - k]) > 3) specchio = false;
      }
      const punta_min = specchio ? SPERONE_MICRO : SPERONE_PUNTA;
      if (sporge >= punta_min && !conLettura) {
        /* si tolgono i vertici in mezzo; se il rientro e' piu' avanti resta
           anche il punto di rientro, e i due si uniscono con un tratto dritto
           di al massimo SPERONE_RIENTRO metri sulla stessa via */
        const tieniRientro = mappaDistanza(fuori[i], fuori[chiude]) > RICALCO;
        fuori.splice(i + 1, chiude - i - (tieniRientro ? 1 : 0));
        dentro = anelli(fuori);
        return true;
      }
    }
    return false;
  };

  /* 1) PRIMA GLI ANELLI ESATTI, DALLA FINE. Un anello dentro un altro
     comincia DOPO: andando a ritroso si giudica prima quello interno. Il
     16/10 mamma rientra a casa: la via scende da incrocio a casa, fa il giro
     del piazzale in fondo a via Ronco per invertire (nessuna lettura la' in
     fondo) e risale all'incrocio. Guardando prima la chiusura grande,
     incrocio-incrocio, la punta era il piazzale, senza letture, e spariva
     TUTTA la discesa a casa, letture comprese. Tolto prima il piazzale, la
     punta della chiusura grande e' casa, a casa le letture ci sono, e la
     discesa resta. Vale anche al contrario: l'uscita inventata su strada
     Colterenzio era 930 m, troppo lunga per essere uno sperone, finche' non
     e' sparito il suo tratto finale, che tornava sullo stesso punto; i 360 m
     rimasti erano uno sperone pulito. Solo gli anelli esatti qui, perche'
     a ritroso una chiusura larga puo' lasciare un moncone: il resto lo fa
     il passaggio dopo, che parte dall'inizio. */
  for (let i = fuori.length - 1; i >= 0; i--) {
    if (dentro.has(i)) continue;
    while (prova(i, true)) { /* finche' da i c'e' da togliere */ }
  }

  /* 2) POI TUTTO, DALL'INIZIO, ricominciando da capo dopo ogni taglio: un
     taglio puo' rendere riconoscibile una chiusura che comincia prima. La
     via puo' solo accorciarsi, quindi finisce sempre. */
  let i = 0;
  while (i < fuori.length) {
    if (dentro.has(i)) { i += 1; continue; }
    /* IL MICRO-SPERONE: la via esce di pochi metri in una laterale e rientra
       nello stesso identico punto. Il 09/10 mamma ferma venti secondi allo
       stop di via San Martino: la lettura appoggiata all'imbocco di via
       Cornaiano, sei metri dentro, e sulla mappa un triangolino. A questa
       scala nessuna lettura puo' dire se ci e' andata davvero, e nessuno fa
       sei metri in una laterale per tornare indietro: si toglie sempre.
       Prima il caso micro, sul rientro PIU' VICINO: se si cercasse insieme
       al resto, un rientro piu' lontano lo coprirebbe e il triangolino
       resterebbe. */
    let microFine = -1;
    let lMicro = 0;
    for (let j = i + 1; j < fuori.length && j <= i + 6; j++) {
      lMicro += mappaDistanza(fuori[j - 1], fuori[j]);
      if (lMicro > SPERONE_MICRO * 2 + 6) break;
      if (j - i >= 2 && mappaDistanza(fuori[i], fuori[j]) <= 3) { microFine = j; break; }
    }
    if (microFine > 0) {
      fuori.splice(i + 1, microFine - i);
      dentro = anelli(fuori);
      continue;
    }
    if (prova(i, false)) { i = 0; continue; }
    i += 1;
  }
  return fuori;
}

/**
 * IL VIAGGIO INTERO IN UN FLUSSO SOLO. Prima ogni pezzo del viaggio - un tratto
 * fitto, un buco, un altro tratto fitto - era una richiesta a se': il 26/09
 * mamma ne ha fatte 65 per 77 km, 34 delle quali buchi da due tappe e 28 tratti
 * da tre o quattro. Qui si mettono tutte le tappe del viaggio in fila, i capi
 * dei buchi come fermate (`break`) e le tappe dei tratti fitti come passaggi
 * (`through`), e si manda TAPPE posizioni per volta. Il calcolatore risponde
 * gia' diviso in gambe, una fra una fermata e la prossima: quindi una gamba
 * per buco e una per tratto fitto, e ognuna passa dallo STESSO controllo di
 * prima (tetto sui buchi con ripescaggio di direzione, tetto sui tratti fitti
 * con richiesta a tappe normali). Cambia solo il numero di giri di rete: da 65
 * a una decina.
 *
 * Se una richiesta viene bocciata in blocco (una tappa da cui non parte nessuna
 * strada boccia tutte e quaranta) si torna a chiedere gamba per gamba, cosi'
 * un rifiuto solo non porta via mezzo viaggio.
 *
 * Restituisce true se qualcosa non ha risposto: il viaggio non va in dispensa.
 */
async function inFlusso(fare, profilo, letture, giro) {
  const flusso = [];
  const metti = (p, seg, passaggio) => {
    const u = flusso[flusso.length - 1];
    if (u && u.p === p) {
      /* la stessa lettura chiude un pezzo e apre il prossimo: e' una fermata,
         e la gamba che parte da qui appartiene al pezzo che segue */
      u.seg = seg;
      u.passaggio = false;
      return;
    }
    flusso.push({ p: p, seg: seg, passaggio: passaggio });
  };
  fare.forEach((s, k) => {
    if (s.tipo === 'buco') {
      metti(s.a, k, false);
      metti(s.b, k, false);
    } else {
      const t = tappeDiCorsa(s.punti);
      t.forEach((p, i) => metti(p, k, i > 0 && i < t.length - 1));
    }
  });

  let guasto = false;
  const gambeDi = new Map();   // pezzo -> le sue gambe, in ordine
  for (let i = 0; i + 1 < flusso.length; i += TAPPE - 1) {
    const fetta = flusso.slice(i, i + TAPPE);
    const passaggi = fetta.map((t, j) => j > 0 && j < fetta.length - 1 && t.passaggio);
    const gambe = [];
    let da = 0;
    for (let j = 1; j < fetta.length; j++) {
      if (passaggi[j]) continue;
      gambe.push({ seg: fetta[da].seg, tappe: fetta.slice(da, j + 1).map((t) => t.p), via: null });
      da = j;
    }
    let g = null;
    try {
      g = await rotte(fetta.map((t) => t.p), profilo, null, passaggi);
    } catch (e) {
      g = null;
    }
    if (g && g.length === gambe.length) {
      /* LE GAMBE DEVONO TOCCARSI. Con `rank_candidates: false` una fermata puo'
         venire appoggiata a DUE punti diversi, uno per la gamba che arriva e
         uno per quella che riparte: l'11/10 papa' sulla rotonda di via
         Stazione, arrivo sul lato ovest, ripartenza sul lato est, e l'arco
         della rotonda sparito, sostituito da una riga dritta attraverso
         l'aiuola. Se due gambe consecutive non si toccano si chiede il
         raccordo fra le due estremita', con l'aggancio classico. */
      const raccordi = [];
      for (let n = 0; n + 1 < g.length; n++) {
        const prima = g[n];
        const dopo = g[n + 1];
        if (!prima || !dopo || prima.length < 1 || dopo.length < 1) continue;
        const buco = mappaDistanza(prima[prima.length - 1], dopo[0]);
        if (buco > RACCORDO_MIN) raccordi.push({ n: n, da: prima[prima.length - 1], a: dopo[0], buco: buco });
      }
      if (raccordi.length) {
        /* una richiesta sola con tutte le coppie: le gambe pari (0, 2, 4...)
           sono i raccordi, quelle dispari uniscono un raccordo al prossimo e
           si buttano. Il costo e' lo stesso di una richiesta a due tappe. */
        const tappe = [];
        raccordi.forEach((rc) => { tappe.push(rc.da, rc.a); });
        let r = null;
        try {
          r = await rotte(tappe, profilo, null, false, true);
        } catch (e) {
          r = null;
        }
        raccordi.forEach((rc, k) => {
          const pezzo = r && r[k * 2];
          if (pezzo && pezzo.length > 1 && lunghezza(pezzo) <= rc.buco * 4 + 100) {
            pezzo.forEach((c) => g[rc.n].push(c));
          }
        });
      }
      gambe.forEach((gamba, n) => { gamba.via = g[n]; });
    } else {
      for (const gamba of gambe) {
        try {
          const uno = await rotte(gamba.tappe, profilo, null, gamba.tappe.length > 2);
          gamba.via = uno ? (gamba.tappe.length > 2 ? unisci(uno) : uno[0]) : null;
        } catch (e) {
          gamba.via = null;
          guasto = true;
        }
      }
    }
    for (const gamba of gambe) {
      if (!gambeDi.has(gamba.seg)) gambeDi.set(gamba.seg, []);
      gambeDi.get(gamba.seg).push(gamba);
    }
  }

  /* Le letture che fanno da prova sono TUTTE quelle del viaggio, anche quelle
     che i filtri hanno scartato per il calcolo della via. Il 06/10 papa' e la
     Seat passano dalla rotonda di via Stazione: la lettura sulla rotonda c'era
     per tutti e due, ma per papa' era uno sbalzo e per la Seat un'inversione
     senza frenata, e con le sole letture "buone" il giro della rotonda
     risultava senza letture e veniva tagliato dritto. Una lettura scartata non
     guida la via, ma dice lo stesso dove si e' stati. */
  gambeDi.forEach((gambe) => gambe.forEach((gamba) => { gamba.via = senzaSperoni(gamba.via, letture); }));
  for (let k = 0; k < fare.length; k++) {
    const s = fare[k];
    const gambe = gambeDi.get(k) || [];
    if (s.tipo === 'buco') {
      s.via = gambe.length && gambe[0].via && gambe[0].via.length > 1 ? gambe[0].via : null;
      if (!s.via) guasto = true;
      continue;
    }
    const linea = [];
    for (const gamba of gambe) {
      const esito = { guasto: false };
      (await fettaBuona(gamba.tappe, profilo, gamba.via && gamba.via.length > 1 ? gamba.via : null, giro, esito)).forEach((c) => linea.push(c));
      if (esito.guasto) guasto = true;
    }
    s.via = linea.length > 1 ? linea : null;
  }
  return guasto;
}

async function agganciaConTraccia(punti, profilo) {
  const fuori = [];
  for (let i = 0; i < punti.length - 1; i += PEZZO - 1) {
    const fetta = punti.slice(i, i + PEZZO);
    if (fetta.length < 2) break;
    const r = await chiedi(indirizzo('trace_route'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shape: fetta.map((p) => ({
          lat: p[0],
          lon: p[1],
          radius: Math.round(Math.min(50, Math.max(15, p[3] || 20))),
        })),
        costing: profilo,
        shape_match: 'map_snap',
      }),
    });
    const j = await r.json();
    (j.trip && j.trip.legs ? j.trip.legs : []).forEach((l) => {
      decomprimi(l.shape).forEach((c) => fuori.push(c));
    });
  }
  return fuori.length > 1 ? fuori : null;
}

/**
 * GLI STESSI PERCORSI, MA IN UNA RICHIESTA SOLA. Quando i buchi sono uno in fila
 * all'altro (con papa' che manda una posizione ogni mezzo chilometro sono quasi
 * tutti cosi'), invece di chiedere N volte il percorso fra due punti si manda una
 * richiesta con N+1 tappe e si riceve una tratta per ogni coppia.
 *
 * Non cambia NIENTE di quello che si chiede: verificato tratta per tratta contro
 * le richieste singole, stesso numero di punti, stessa lunghezza al metro, scarto
 * zero. Ogni tappa e' `type: 'break'`, che e' quello che sono gia' i due capi di
 * una richiesta a due punti. Cambia solo quanti giri di rete si fanno: da nove a
 * uno.
 *
 * Il `radius: 30` conta e resta: senza, lo stesso tratto veniva tre volte piu'
 * lungo del vero, perche' il calcolatore partiva dalla strada sbagliata.
 */
async function rotte(punti, profilo, bussole, passaggio, vicina) {
  /*
   * IL FILTRO SULLE STRADINE. Una lettura presa male cade spesso a una ventina
   * di metri dalla strada, e li' dietro c'e' quasi sempre una corsia di
   * servizio: il piazzale di un magazzino, l'accesso a un cortile. Il
   * calcolatore aggancia la lettura a QUELLA, perche' e' la piu' vicina, e
   * allora deve entrarci e uscirne: viene fuori un cappio di duecento metri
   * attaccato alla strada, e la scia sembra aver fatto un giro che non ha fatto.
   * Chiedendo di agganciare solo a strade di paese o meglio il cappio sparisce.
   * Vale solo per l'auto: a piedi i vialetti e i passaggi sono la strada giusta,
   * e togliere quelli sarebbe peggio del male.
   */
  /* `rank_candidates: false`: tutte le strade entro il raggio valgono alla
     pari, e il calcolatore sceglie quella che da' il percorso migliore invece
     della PIU' VICINA alla lettura. Il 09/10 il pullman di Mattia sulla
     circonvallazione: la lettura a 14 m di precisione veniva appoggiata alla
     stradina parallela, e per passarci la via usciva per via Monticolo e
     rientrava (330 m invece di 230). E' la stessa radice del triangolino allo
     stop e del triangolo di Cornaiano: una lettura buona appoggiata alla
     strada sbagliata fra due vicine. */
  /* NIENTE PIU' FILTRO SULLE STRADINE (il vecchio `search_filter
     min_road_class residential`, 3.0.5 - tolto il 07/11/2026). Era nato
     contro i cappi delle corsie di servizio, ma vietava l'aggancio anche
     dove la strada vera E' di servizio: il tratto di strada Madonna del
     Riposo della destinazione e' `service` su OSM, e la tappa - pure con
     una lettura precisa sopra - veniva appoggiata 73 m piu' in la', sulla
     Circonvallazione: da li' il giro sulla parallela che nessuno ha fatto
     (14:26 e giro di prova delle 19:52; Mattia, da bus senza filtro, era
     giusto). I cappi oggi li tengono a bada `rank_candidates: false` (la
     scelta alla pari, 3.3.58) e il raggio dalla precisione (3.3.60), piu'
     senzaSperoni a valle: misurato sulla giornata intera, senza filtro
     cambia solo cio' che doveva cambiare. */
  const tappa = { radius: 30, type: 'break', rank_candidates: !!vicina };
  /* la direzione di marcia, dove si e' riusciti a ricavarla (vedi versoDiMarcia) */
  const conRotta = (p, i) => {
    const l = Object.assign({ lat: p[0], lon: p[1] }, tappa);
    /* IL RAGGIO SEGUE LA PRECISIONE. Con la scelta alla pari (rank_candidates
       false) tutte le strade entro il raggio valgono uguale: con 30 m fissi la
       sosta di papa' sul vialetto del maso (precisione 4 m) veniva spostata su
       strada Colterenzio, 28 m piu' in la', e la scia faceva un'andata e
       ritorno inventata. Una lettura da 4 m non puo' stare a 28 m: il raggio
       e' una volta e mezza la precisione dichiarata, mai meno di 10 ne' piu'
       di 30. Il pullman sulla circonvallazione (precisione 14, raggio 21)
       resta sulla strada giusta lo stesso. */
    const prec = Number(p[3]);
    if (!vicina && prec > 0) l.radius = Math.round(Math.max(10, Math.min(30, prec * 1.5)));
    /* una tappa "di passaggio" e' un punto per cui si transita senza fermarsi
       ne' girarsi: e' come si descrive una traccia, non una consegna */
    const passa = Array.isArray(passaggio) ? passaggio[i] : passaggio;
    if (passa && i > 0 && i < punti.length - 1) l.type = 'through';
    const g = bussole && bussole[i];
    if (g !== null && g !== undefined) {
      l.heading = g;
      l.heading_tolerance = ROTTA_APERTURA;
    }
    return l;
  };
  const r = await chiedi(indirizzo('route'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      locations: punti.map(conRotta),
      costing: profilo,
      directions_options: { units: 'kilometers' },
    }),
  });
  const j = await r.json();
  if (!j.trip || !j.trip.legs) return null;
  return j.trip.legs.map((l) => {
    const g = decomprimi(l.shape);
    return g.length > 1 ? g : null;
  });
}


/**
 * LA STRADA E LE SUE ALTERNATIVE, per il buco grande: la principale piu' fino a
 * ALTERNATE varianti, tutte in una richiesta sola. Le tappe sono fatte come in
 * `rotte()` (stesso raggio dalla precisione, stesso filtro sulle stradine),
 * perche' il punto di appoggio deve essere lo stesso che avrebbe avuto il buco.
 */
async function vieDelBuco(a, b, profilo, bussole) {
  /* `bussole`: la direzione di marcia ai due capi, come in rotte(). La passa il
     buco MEDIO (la prova dell'orologio): senza, su una strada a due carreggiate
     il calcolatore appoggia il capo alla carreggiata sbagliata e propone il
     cappio fino allo svincolo - proprio l'invenzione che l'orologio potrebbe
     poi scambiare per vera. Il buco grande non le passa: la geografia dei
     chilometri funziona cosi' da 3.3.68 e non si tocca. */
  const tappa = (p, g) => {
    const l = { lat: p[0], lon: p[1], type: 'break', radius: 30, rank_candidates: false };
    const prec = Number(p[3]);
    if (prec > 0) l.radius = Math.round(Math.max(10, Math.min(30, prec * 1.5)));
    if (g !== null && g !== undefined) {
      l.heading = g;
      l.heading_tolerance = ROTTA_APERTURA;
    }
    return l;
  };
  const r = await chiedi(indirizzo('route'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      locations: [tappa(a, bussole && bussole[0]), tappa(b, bussole && bussole[1])],
      costing: profilo,
      directions_options: { units: 'kilometers' },
      alternates: ALTERNATE,
    }),
  });
  const j = await r.json();
  const vie = [];
  const metti = (trip) => {
    if (!trip || !trip.legs) return;
    const g = [];
    trip.legs.forEach((l) => decomprimi(l.shape).forEach((c) => g.push(c)));
    if (g.length > 1) vie.push({ linea: g, tempo: (trip.summary && trip.summary.time) || 0 });
  };
  metti(j.trip);
  (j.alternates || []).forEach((alt) => metti(alt && alt.trip));
  return vie;
}

/**
 * IL CONTROLLO CHE SALVA TUTTO: la via ricostruita deve COPRIRE la traccia, non
 * solo essere corta. Tre cose: non troppo lunga, ed e' li' che si beccano i giri
 * inventati; non troppo corta, che l'aggancio a volte restituisce un moncone; e
 * i due capi vicini ai capi veri.
 */
function copre(g, punti, giro) {
  if (!g || g.length < 2) return false;
  const grezza = lunghezza(punti.map((p) => [p[0], p[1]]));
  const lunga = lunghezza(g);
  if (lunga > grezza * (giro / 100) + 200) return false;
  if (lunga < grezza * 0.6) return false;
  if (mappaDistanza(g[0], punti[0]) > 150) return false;
  if (mappaDistanza(g[g.length - 1], punti[punti.length - 1]) > 150) return false;
  return true;
}

/* --------------------------------------------------------------- il lavoro */

/**
 * IL RICALCO. Due tratte calcolate una dopo l'altra si toccano in una lettura.
 * Quando quella lettura e' caduta cento metri piu' in la' SULLA STESSA STRADA -
 * una presa male, con quaranta metri di precisione, succede spesso - la prima
 * tratta ci va e la seconda torna indietro dalla stessa via: sulla mappa esce
 * uno sperone che nessuno ha percorso, e sembra che uno abbia fatto un giro.
 * Se la coda di quello che c'e' gia' e la testa del pezzo nuovo sono lo stesso
 * cammino al contrario, quel tratto si cancella da tutte e due e resta il punto
 * dove si separano davvero. Si cancella al massimo RICALCO_MAX, se no si
 * butterebbe via anche la strada di chi in fondo a un vicolo ci e' andato sul
 * serio e poi e' tornato indietro.
 */
function ricalco(linea, pezzo) {
  let n = 0;
  let quanto = 0;
  while (n + 1 < pezzo.length && n + 1 < linea.length) {
    if (mappaDistanza(linea[linea.length - 1 - n], pezzo[n]) > RICALCO) break;
    if (n > 0) quanto += mappaDistanza(pezzo[n - 1], pezzo[n]);
    if (quanto > RICALCO_MAX) break;
    n += 1;
  }
  return n > 1 ? n - 1 : 0;
}

/* metri di andirivieni che si accetta di cancellare: oltre, non e' una lettura
   consegnata in ritardo, e' un giro che qualcuno ha fatto davvero */
const DIETRO_MAX = 200;

/* Quanto deve essere FUORI CADENZA la consegna perche' si possa dire che quella
   lettura e' arrivata in ritardo: almeno venticinque secondi di buco prima, e
   almeno il triplo del buco che viene dopo. */
const RITARDO_MIN = 25;
const RITARDO_VOLTE = 3;

/**
 * IL DIETROFRONT. Ogni tanto il telefono consegna una posizione VECCHIA dopo una
 * nuova - la tiene in pancia e la manda col gruppo dopo. Nella fila diventa un
 * andirivieni: avanti, indietro, e avanti di nuovo. Il calcolatore lo prende sul
 * serio e, per passare da tutte e tre, infila le stradine di servizio e i cortili:
 * il 17/09 mamma risultava girare dentro un cortile fra via dell'Olmo e via
 * Stazione per UNA lettura delle 07:55:58 arrivata in ritardo di quaranta secondi.
 * Regola: se togliendo la lettura di mezzo il cammino si accorcia di parecchio, e
 * quella lettura non e' piu' precisa delle due vicine, si butta. Il taglio si
 * ferma a DIETRO_MAX, se no si cancellerebbe anche l'inversione di chi in fondo a
 * una via ci e' andato e poi e' tornato indietro sul serio.
 *
 * E si butta in DUE casi, perche' i modi di sbagliare sono due:
 * 1. la consegna e' fuori cadenza (vedi sotto): il telefono ha tenuto in pancia
 *    una posizione vecchia e l'ha mandata dopo una nuova;
 * 2. l'inversione e' IMPOSSIBILE: per tornare indietro bisogna fermarsi, e se
 *    l'andatura non scende mai sotto GIRO_LENTO nessuno ha girato niente. Il
 *    27/09 mamma risultava fare avanti-indietro-avanti due volte in tre minuti
 *    restando fra i 31 e i 42 km/h. Serve perche' il caso 1 spesso NON si vede:
 *    l'app manda la posizione senza l'ora del rilevamento, quindi quello che
 *    arriva a Home Assistant e' l'ora di ARRIVO e una lettura vecchia sembra
 *    puntualissima.
 * Misurato su sei giornate: le inversioni vere scendono sotto i 10 km/h (la
 * rotonda di mattia: 25 -> 10 e poi ottanta secondi fermo), quelle impossibili
 * restano sopra i 17.
 */
function dietrofront(punti) {
  if (punti.length < 3) return punti;
  const fuori = [punti[0]];
  for (let i = 1; i + 1 < punti.length; i++) {
    const a = fuori[fuori.length - 1];
    const b = punti[i];
    const c = punti[i + 1];
    const giro = mappaDistanza(a, b) + mappaDistanza(b, c);
    const dritto = mappaDistanza(a, c);
    const suo = Number(b[3]) || 0;
    const vicine = Math.min(Number(a[3]) || 0, Number(c[3]) || 0);
    const storto = giro > dritto * 1.5 + 30 && giro - dritto <= DIETRO_MAX;
    /* ...MA DEVE ANCHE ESSERE ARRIVATA IN RITARDO. La forma da sola non basta:
       il 25/09 mattia scende cento metri lungo la circonvallazione e torna
       indietro, e le due letture del dietrofront erano le piu' precise del
       viaggio (5 e 8 metri) - buttate tutte e due, la scia tirava dritto e
       saltava i pallini. Una lettura tenuta in pancia dal telefono si riconosce
       dalla CONSEGNA, non dal disegno: arriva fuori cadenza, con un buco lungo
       prima e la successiva subito dietro (mamma il 17/09: quaranta secondi
       prima, dieci dopo), mentre chi il giro l'ha fatto davvero manda alla sua
       solita cadenza (mattia: dodici secondi prima, dieci dopo). */
    const prima = (((b[2] || 0) - ((punti[i - 1] || b)[2] || 0)) / 1000);
    const dopo = (((c[2] || 0) - (b[2] || 0)) / 1000);
    const inRitardo = prima >= RITARDO_MIN && prima >= dopo * RITARDO_VOLTE;
    const kmh = (x, y) => (mappaDistanza(x, y) / Math.max(0.5, ((y[2] || 0) - (x[2] || 0)) / 1000)) * 3.6;
    const senzaFrenata = Math.min(kmh(a, b), kmh(b, c)) >= GIRO_LENTO;
    /* ...TRANNE L'ANDATA E RITORNO FATTA DAVVERO. Il 30/09 il pullman di mattia
       scende alla rotonda in fondo a piazza Stazione, la gira a 25 km/h e
       risale per la stessa strada: nessuna frenata, e la lettura sulla rotonda
       (13 m di precisione) veniva buttata come inversione impossibile. Una
       rotonda pero' si gira senza fermarsi. La differenza con la lettura
       sballata si vede DOPO: chi e' tornato indietro davvero ripassa da dove e'
       venuto, cioe' la lettura dopo il giro ricade su `a` e quella dopo ancora
       e' gia' piu' indietro di `a`, verso la lettura di prima. Lo sbalzo del
       26/09 a Bolzano tornava su `a` e poi girava a sinistra, 287 metri da
       un'altra parte: quello resta buttato. Provata su tutte le giornate
       registrate: cambia solo la rotonda del 30/09. */
    const prec = fuori.length > 1 ? fuori[fuori.length - 2] : null;
    const poi = punti[i + 2];
    const andataERitorno = !!prec && !!poi
      && mappaDistanza(c, a) <= 30
      && mappaDistanza(poi, prec) + 20 < mappaDistanza(a, prec);
    if (storto && (inRitardo || (senzaFrenata && !andataERitorno)) && suo >= vicine) continue;
    fuori.push(b);
  }
  fuori.push(punti[punti.length - 1]);
  return fuori;
}

/**
 * LA CUCITURA ALL'INDIETRO. Due pezzi di seguito nascono dalla STESSA lettura, ma
 * uno la fa agganciare alla via dal calcolatore e l'altro gliela da' come tappa:
 * i due la appoggiano sulla strada in due punti diversi, anche a decine di metri.
 * Cosi' il pezzo nuovo comincia PIU' INDIETRO di dove finisce la scia, ripassa da
 * li' e prosegue; e la riga che cuce i due capi taglia dritta quello che c'e' in
 * mezzo. Il 17/09 era una casa vicino alla scuola: 63 m di linea dentro
 * l'edificio, e via dell'Olmo disegnata due volte.
 * Quindi: del pezzo nuovo si buttano i vertici iniziali finche' si AVVICINANO
 * alla coda della scia, cioe' si riparte da dove i due pezzi si toccano davvero.
 * Il tetto e' quello del ricalco: oltre, non e' una cucitura storta, e' un giro
 * che qualcuno ha fatto per davvero, e non si tocca.
 */
function cuci(linea, pezzo) {
  const coda = linea[linea.length - 1];
  if (!coda || pezzo.length < 3) return pezzo;
  const salto = mappaDistanza(coda, pezzo[0]);
  if (salto <= RICALCO || salto > RICALCO_MAX) return pezzo;
  let k = 0;
  let quanto = 0;
  while (k + 1 < pezzo.length
    && mappaDistanza(coda, pezzo[k + 1]) < mappaDistanza(coda, pezzo[k])) {
    quanto += mappaDistanza(pezzo[k], pezzo[k + 1]);
    if (quanto > RICALCO_MAX) return pezzo;
    k += 1;
  }
  return k ? pezzo.slice(k) : pezzo;
}

function attacca(linea, pezzo, giunto) {
  /* IL RICALCO SI TOGLIE SOLO SE LA LETTURA DI GIUNZIONE E' IMPRECISA. E' nato
     per la lettura presa male, cento metri piu' in la' sulla stessa strada: con
     quaranta metri di precisione, succede. Ma il 02/10 Mattia esce da scuola,
     va 427 m in fondo a via Caldaro, UNA lettura precisa a 8 m, e torna
     indietro: andata e ritorno veri, due pezzi che si ricalcano per forza, e il
     taglio gli mangiava 250 m - la scia si fermava a meta' strada mentre i
     pallini stavano in fondo. Mamma, con le letture fitte, non lo subiva: il
     suo era un tratto solo. Stessa soglia della fusione (RICALCO_PREC): una
     lettura precisa sta dove dice, e il va e torna e' successo davvero. */
  const sospetta = !giunto || (Number(giunto[3]) || 0) > RICALCO_PREC;
  let doppio = ricalco(linea, pezzo);
  /* ...MA UN RICALCO DI POCHI METRI SI TOGLIE SEMPRE. Il 09/10 mamma ferma
     venti secondi allo stop di via San Martino, lettura precisa: appoggiata
     all'imbocco di via Cornaiano, sei metri dentro, e i due pezzi entravano e
     uscivano dalla laterale. Un va e torna vero non e' lungo sei metri. */
  if (doppio && !sospetta) {
    let quanto = 0;
    for (let k = 1; k <= doppio; k++) quanto += mappaDistanza(linea[linea.length - k], linea[linea.length - k - 1]);
    if (quanto > SPERONE_MICRO) doppio = 0;
  }
  if (doppio) linea.length -= doppio;
  cuci(linea, doppio ? pezzo.slice(doppio) : pezzo).forEach((c) => {
    const u = linea[linea.length - 1];
    if (!u || u[0] !== c[0] || u[1] !== c[1]) linea.push(c);
  });
}

/**
 * LA CARTA D'IDENTITA' DI UN VIAGGIO. Se e' la stessa, la via e' la stessa: le
 * impostazioni con cui si chiede, quante posizioni ha, quando comincia e quando
 * finisce, e da dove parte. Un viaggio finito ieri ha sempre la stessa carta,
 * quindi si ritrova in dispensa; quello in corso ne prende una nuova a ogni
 * posizione che arriva, quindi si richiede, ed e' giusto cosi'.
 */
function chiaveViaggio(blocco, o) {
  const g = blocco.punti;
  /* Dentro la chiave ci va anche la VERSIONE della scheda. Un viaggio finito non
     cambia piu', vero, ma il MODO DI DISEGNARLO si'. La chiave si calcola sulle
     letture GREZZE, prima di qualunque pulizia: quindi correggendo la pulizia la
     chiave resta identica, la scia sbagliata viene ripescata dalla dispensa tale
     e quale, e sembra che la correzione non sia servita a niente. E' successo
     davvero, due volte. Col numero di versione dentro, il primo giro dopo un
     aggiornamento si ricalcola e poi si torna a pescare come sempre. */
  return [
    MAPPA_CALCOLO, o.motore, o.profilo, o.salto, o.giro, o.fermo, o.pausa,
    g.length, g[0][2] || 0, g[g.length - 1][2] || 0,
    g[0][0].toFixed(5), g[0][1].toFixed(5),
  ].join(':');
}

/** un viaggio solo: fermo si tira una riga, se no si aggancia alla via */
async function pezzoDaBlocco(blocco, o) {
  const gamba = blocco.punti;
  if (gamba.length < 2) return null;

  /* Fermo: nessuna via da agganciare, e le sue letture ballano di qualche metro
     in tutte le direzioni. Disegnarle tutte lascia un ricamo di linee che non
     c'entrano niente, quindi si tira una riga dal primo all'ultimo punto: la
     scia resta continua, il ricamo sparisce, e le posizioni vere si vedono lo
     stesso perche' i pallini ci sono tutti. */
  if (blocco.fermo) {
    // a zero la sosta non si disegna proprio: restano i pallini, che sono le
    // posizioni vere, senza i fili che le uniscono
    if (o.sostaLinea === 0) return null;
    const a = gamba[0];
    const b = gamba[gamba.length - 1];
    /* Una sosta e' un posto, non un percorso, e al calcolatore non si manda:
       tornerebbero decine di "nessun percorso trovato", la fila si intasa e le
       scie degli altri arrivano minuti dopo. Si disegnano le posizioni vere,
       tenute una ogni venticinque metri: chi e' stato davvero fermo si riduce a
       un puntino, e chi in quella sosta ha fatto due passi si vede dove li ha
       fatti. Nessuna riga dritta che taglia l'isolato. */
    /* Quanto fitta si disegna la sosta lo decide la persona: un telefono fermo
       manda posizioni che ballano di decine di metri, e unite tutte fanno una
       ragnatela. Alzando la misura si tengono meno posizioni; molto in alto
       resta una riga sola dal primo all'ultimo punto. */
    const passo = Number(o.sostaLinea) > 0 ? Number(o.sostaLinea) : SFOLTISCI;
    const radi = [gamba[0]];
    for (let i = 1; i < gamba.length; i++) {
      if (mappaDistanza(radi[radi.length - 1], gamba[i]) >= passo) radi.push(gamba[i]);
    }
    if (radi[radi.length - 1] !== b) radi.push(b);
    return {
      p: radi.map((p) => [p[0], p[1]]),
      da: a[2] || 0,
      a: b[2] || 0,
      fermo: true,
    };
  }

  const usati = sfoltisci(gamba);
  if (usati.length < 2) return null;
  /* 'bus' NON e' fisso: e' "lo riconosce da solo, ma il mezzo a motore e' un
     autobus". Il 09/10 Mattia torna da scuola in pullman per via Stazione,
     che per le auto e' senso unico al contrario: il calcolatore da auto faceva
     il giro per via Caldaro e via dell'Olmo, 950 m contro 460, sotto il tetto
     e quindi accettato senza il ripescaggio da pullman. Col profilo fisso
     'bus' invece anche i suoi tratti a piedi sarebbero stati calcolati da
     autobus. Quindi: a piedi e in bici come sempre, e dove sarebbe 'auto'
     e' 'bus'. */
  const indovinato = mezzo(usati);
  const profilo = o.profilo === 'automatico' ? indovinato
    : o.profilo === 'bus' ? (indovinato === 'auto' ? 'bus' : indovinato)
      : (COSTI[o.profilo] || 'auto');

  /* Prima si GUARDA la traccia e si segna cosa serve, poi si CHIEDE. I tratti
     dove le letture sono vicine si agganciano alla via; dove il telefono ha
     saltato un pezzo si chiede il percorso fra quei due punti. Le misure sono le
     stesse di sempre, non si tocca una soglia: cambia solo che i buchi uno in
     fila all'altro si chiedono in una richiesta sola invece che uno per uno. */
  /* a che punto della traccia sta ogni lettura: serve per ricavare la direzione
     di marcia ai capi dei buchi (versoDiMarcia) */
  const dove = new Map();
  usati.forEach((p, i) => dove.set(p, i));
  const verso = (p, ruolo) => (dove.has(p) ? versoDiMarcia(usati, dove.get(p), ruolo) : null);

  const fare = [];
  let corsa = [usati[0]];
  /* Un ripiego nasce da due cose diverse. O il calcolatore ha RISPOSTO e la sua
     via e' stata scartata perche' troppo lunga: quella e' una decisione delle
     impostazioni, domani sarebbe uguale. Oppure non ha risposto affatto: quello
     e' un guasto di passaggio, e un viaggio che ne contiene uno NON si mette in
     dispensa, se no la linea dritta resta li' per giorni. */
  let guasto = false;
  for (let i = 1; i < usati.length; i++) {
    const d = mappaDistanza(usati[i - 1], usati[i]);
    if (d > o.salto) {
      if (corsa.length > 1) fare.push({ tipo: 'corsa', punti: corsa });
      fare.push({ tipo: 'buco', a: usati[i - 1], b: usati[i], d: d });
      corsa = [usati[i]];
    } else {
      corsa.push(usati[i]);
    }
  }
  if (corsa.length > 1) fare.push({ tipo: 'corsa', punti: corsa });

  /* Si prova l'aggancio una volta per pagina, sul primo tratto fitto: chi ha un
     piano con `map_match` continua a usarlo, agli altri il 403 apre il flusso
     unico (vedi inFlusso). */
  if (!IN_USO.senzaAggancio) {
    const prima = fare.find((s) => s.tipo === 'corsa');
    if (prima) {
      try {
        await agganciaConTraccia(prima.punti, profilo);
      } catch (e) {
        if (/403/.test(String(e && e.message))) IN_USO.senzaAggancio = true;
      }
    }
  }
  if (IN_USO.senzaAggancio) {
    if (await inFlusso(fare, profilo, gamba, o.giro)) guasto = true;
  }

  /* I buchi che si toccano - la fine di uno e' l'inizio del prossimo - stanno
     uno accanto all'altro nell'elenco: si mettono insieme, nove per volta. */
  const mucchi = [];
  let k = 0;
  while (k < fare.length && !IN_USO.senzaAggancio) {
    if (fare[k].tipo !== 'buco') { k += 1; continue; }
    let quanti = 1;
    while (quanti < TAPPE - 1 && fare[k + quanti] && fare[k + quanti].tipo === 'buco') quanti += 1;
    mucchi.push({ da: k, quanti: quanti });
    k += quanti;
  }

  for (const mucchio of mucchi) {
    const primo = fare[mucchio.da];
    const tappe = [primo.a];
    for (let n = 0; n < mucchio.quanti; n++) tappe.push(fare[mucchio.da + n].b);
    let g = null;
    try {
      g = await rotte(tappe, profilo);
    } catch (e) {
      g = null;
    }
    if (g) {
      for (let n = 0; n < mucchio.quanti; n++) {
        fare[mucchio.da + n].via = g[n] || null;
        if (!g[n]) guasto = true;
      }
    } else {
      // il mucchio non e' passato: si torna a chiederli uno per uno, cosi' un
      // rifiuto solo non porta via nove tratte insieme
      for (let n = 0; n < mucchio.quanti; n++) {
        const b = fare[mucchio.da + n];
        try {
          const uno = await rotte([b.a, b.b], profilo);
          b.via = uno ? uno[0] : null;
        } catch (e2) {
          b.via = null;
        }
        if (!b.via) guasto = true;
      }
    }
  }

  /*
   * SE DUE TRATTE CALCOLATE SI RICALCANO, LA LETTURA IN MEZZO E' SBAGLIATA.
   * Succede quando cade cento metri piu' in la' sulla stessa strada: la prima
   * tratta ci va, la seconda torna indietro. Cancellare il ricalco dal disegno
   * non basta, perche' quello che resta e' una svolta che li' e' vietata: le due
   * tratte sono calcolate una per una, e il divieto sta nel punto dove si
   * attaccano, che nessuna delle due ha guardato. Meglio buttare la lettura e
   * chiedere UN pezzo solo da prima a dopo: cosi' il divieto ricade dentro il
   * calcolo, e il calcolatore lo rispetta.
   */
  for (let k = 0; k + 1 < fare.length; k++) {
    const uno = fare[k];
    const due = fare[k + 1];
    if (uno.tipo !== 'buco' || due.tipo !== 'buco' || !uno.via || !due.via) continue;
    if (!ricalco(uno.via, due.via)) continue;
    // si butta solo una lettura IMPRECISA: una buona sta dove dice, e allora il
    // va e torna e' successo davvero (in fondo a un vicolo, dentro un piazzale)
    const prec = Number(uno.b[3]);
    if (prec && prec <= RICALCO_PREC) continue;
    const quanto = mappaDistanza(uno.a, due.b);
    let g = null;
    try {
      g = await rotte([uno.a, due.b], profilo);
    } catch (e) {
      g = null;
    }
    const via = g && g[0];
    if (!via || lunghezza(via) > quanto * (o.giro / 100) + BUCO_EXTRA) continue;
    /*
     * ...MA LA STRADA NUOVA DEVE PASSARE DI LI'. Buttare la lettura di mezzo ha
     * senso solo se il pezzo unico ripassa piu' o meno dove il telefono diceva
     * di essere. Il 24/09 non era cosi': una lettura da 51 m di precisione (buona
     * per il filtro generale, che scarta oltre i 60) veniva buttata da questa
     * regola, che invece scarta oltre i 40, e la strada scelta al suo posto
     * passava 222 metri piu' in la', su un'altra via: i pallini restavano su via
     * Bolzano e la scia saliva per via Artigiani. La lettura sara' anche
     * imprecisa, ma non di duecento metri: si accetta il doppio della sua
     * incertezza, e mai meno di ottanta metri. Piu' lontano di cosi' la fusione
     * non si fa, e restano le due tratte, che almeno toccano la lettura.
     */
    const lontano = Math.max(80, (Number(uno.b[3]) || 0) * 2);
    let vicino = Infinity;
    for (const c of via) vicino = Math.min(vicino, mappaDistanza(c, uno.b));
    if (vicino > lontano) continue;
    fare.splice(k, 2, { tipo: 'buco', a: uno.a, b: due.b, d: quanto, via: via });
  }

  /*
   * IL RIPESCAGGIO CON LA DIREZIONE DI MARCIA. Un percorso piu' lungo del tetto
   * sta per essere buttato e al suo posto resterebbe una riga dritta: prima di
   * arrendersi lo si richiede dicendo al calcolatore DA CHE PARTE si andava ai
   * due capi. Su una strada a due carreggiate e' quello che gli manca: senza,
   * mette il punto sulla carreggiata sbagliata e per arrivarci prosegue fino
   * allo svincolo, gira e torna indietro.
   * Si chiede solo per i buchi che verrebbero buttati - il 26/09 furono 17 su
   * 247 - e si tiene la risposta nuova solo se sta sotto il tetto: quello che
   * gia' funziona non si tocca, e una direzione sbagliata non puo' peggiorare
   * niente. Su quei 17: 14 ripresi, e la galleria della MeBo da 4778 m a 2020.
   */
  for (const pezzo of fare) {
    if (pezzo.tipo !== 'buco') continue;
    const limite = pezzo.d * (o.giro / 100) + BUCO_EXTRA;
    if (pezzo.via && lunghezza(pezzo.via) <= limite) continue;
    const bussole = [verso(pezzo.a, 'arrivo'), verso(pezzo.b, 'partenza')];
    if (bussole[0] === null && bussole[1] === null) continue;
    try {
      const g = await rotte([pezzo.a, pezzo.b], profilo, bussole);
      const via = g && g[0];
      if (via && lunghezza(via) <= limite) pezzo.via = via;
    } catch (e) {
      /* si tiene quello che c'era: al massimo resta la riga dritta */
    }
  }

  /*
   * L'ULTIMO RIPESCAGGIO: DA PULLMAN. Il 30/09 Mattia torna da scuola in
   * pullman e davanti alla scuola la scia tira una riga dritta di 168 metri.
   * Quel pezzo di via Stazione e' a senso unico per le auto ma i pullman lo
   * fanno anche al contrario (`oneway:bus=no`): da auto il calcolatore non puo'
   * passare, propone un giro di 694 metri, e il tetto giustamente lo butta.
   * Chiesto da pullman viene 173 metri, sulla via giusta. Si chiede solo per i
   * buchi che stanno per diventare una riga, e si tiene solo se sta sotto il
   * tetto: come per la direzione di marcia, non puo' peggiorare niente.
   */
  if (profilo === 'auto') {
    for (const pezzo of fare) {
      if (pezzo.tipo !== 'buco') continue;
      const limite = pezzo.d * (o.giro / 100) + BUCO_EXTRA;
      if (pezzo.via && lunghezza(pezzo.via) <= limite) continue;
      try {
        const g = await rotte([pezzo.a, pezzo.b], 'bus');
        const via = g && g[0];
        if (via && lunghezza(via) <= limite) pezzo.via = via;
      } catch (e) {
        /* resta la riga dritta */
      }
    }
  }

  /*
   * LA GEOGRAFIA VINCE SUI BUCHI GRANDI, E LE LETTURE SCARTATE VOTANO. Il 06/11
   * mamma e Mattia rientrano da Bolzano coi telefoni muti per tutto il viaggio:
   * un buco solo, 4,7 km in linea d'aria. La strada vera - la stessa che papa',
   * con le letture fitte, disegna per intero - fa 10 km: piu' del doppio
   * dell'aria, sopra il tetto, e al posto del viaggio restava una riga dritta
   * attraverso i campi. Il tetto esiste per buttare i giri INVENTATI dal
   * calcolatore, che sono cose LOCALI - un aggancio alla strada sbagliata, un
   * cappio su uno svincolo, una rotonda - mai di chilometri: su un buco cosi'
   * grande non distingue piu' niente, boccia la geografia. Quindi da
   * BUCO_GEOGRAFIA in su una via si disegna comunque. QUALE via, lo decidono
   * in due:
   * 1. le letture del viaggio dentro il buco, anche quelle che i filtri hanno
   *    scartato: non guidano la via ma dicono dove si e' stati (lo stesso
   *    principio di senzaSperoni). Si chiedono anche le strade ALTERNATIVE e
   *    ogni lettura vota la variante che le passa piu' vicino: il fix da 104 m
   *    delle 21:45 stava a 12 m dalla statale di Frangarto e ha bocciato da
   *    solo la variante per la collina;
   * 2. il TEMPO: fra le varianti rimaste si scartano quelle piu' lente della
   *    migliore oltre TEMPO_PARI (la collina di Colterenzio: +39 s da bus,
   *    +84 da auto - chi guida non la prende). Mattia aveva una sola lettura
   *    nel buco, vicino alla partenza, che non bocciava niente: senza questo
   *    filtro finiva sulla collina;
   * 3. fra le varianti a pari voto e pari tempo vince la PIU' CORTA: e' quella
   *    che la gente prende. Non il percorso con `shortest`: quello e' stato
   *    provato (3.3.66) e sceglieva stradine che nessuno fa; qui si sceglie
   *    solo fra strade che il calcolatore considera gia' sensate.
   * Sotto il chilometro, dai 500 m in su, c'e' la PROVA DELL'OROLOGIO (16/11:
   * mamma, buco di 722 m, telefono muto 119 secondi; la strada vera fa 1829 m
   * - il 253% dell'aria, bocciata dal tetto per 135 metri da tutti e tre i
   * ripescaggi - e si percorre in 115 secondi previsti. L'orologio la
   * conferma). Un buco medio bocciato dal tetto fa la stessa selezione del
   * buco grande (varianti, voti, tempo, piu' corta), ma la scelta si accetta
   * SOLO SE il suo tempo previsto ci sta nel silenzio reale (OROLOGIO_TETTO)
   * e se in aria si andava ad andatura da strada (OROLOGIO_ARIA): chi
   * attraversa un piazzale a piedi resta una riga, come deve. Alle tappe del
   * buco medio si danno anche le direzioni di marcia, per non farsi proporre
   * il cappio di carreggiata che il ripescaggio 1 aveva gia' evitato.
   * Sotto i 500 metri tutto come sempre: rotonde, sensi unici e speroni li
   * giudica il tetto.
   *
   * MA L'OROLOGIO VALE ANCHE PER LA GEOGRAFIA (27/12). Mamma va da Villarosa
   * a Sant'Anna, 13 km di filo, col telefono che dorme: buchi di 5 e 6 km
   * senza una lettura dentro a votare. Il calcolatore non offre la strada
   * vera (il capo appoggiato male, o una via che per lui e' chiusa) e
   * propone solo giri dallo svincolo di Caltanissetta: la geografia, che
   * fin qui prometteva "una via c'e' comunque", ha promosso 46 km mai
   * percorsi in 34 minuti di viaggio - nel silenzio di 10 minuti quel giro
   * si farebbe a 200 all'ora. La geografia era nata (06/11) perche' sui
   * buchi grandi il tetto boccia anche le strade vere; ma una via che NON
   * CI STA nel silenzio reale non puo' essere quella percorsa, qualunque
   * geografia abbia. Quindi anche il buco grande fa la prova dell'orologio:
   * fra le varianti si promuove la prima che ci sta nel silenzio
   * (OROLOGIO_TETTO); se nessuna ci sta resta la riga dritta, che almeno
   * non inventa. Il rientro del 06/11 passa uguale: 10 km di strada vera
   * in un silenzio ben piu' largo. Solo con gli orari rotti (capi senza
   * timestamp) resta la vecchia regola, perche' senza orologio non si
   * giudica nessuno. E il ripiego senza varianti - la via dei ripescaggi
   * promossa quando la richiesta delle alternative e' andata a vuoto - si
   * tiene solo se percorribile nel silenzio a GEOGRAFIA_VOLO.
   */
  for (const pezzo of fare) {
    if (pezzo.tipo !== 'buco' || pezzo.d < BUCO_OROLOGIO) continue;
    const limite = pezzo.d * (o.giro / 100) + BUCO_EXTRA;
    if (pezzo.via && lunghezza(pezzo.via) <= limite) continue;
    const grande = pezzo.d >= BUCO_GEOGRAFIA;
    /* l'orologio vale solo se e' sano: capi senza orario, o letture arrivate
       in ordine invertito, e il silenzio non si puo' misurare */
    const durata = (Number(pezzo.b[2]) - Number(pezzo.a[2])) / 1000;
    if (!grande) {
      if (!(durata > 0)) continue;
      if ((pezzo.d / durata) * 3.6 < OROLOGIO_ARIA) continue;
    }
    let scelta = null;   // la via, solo se l'orologio (o gli orari rotti) la promuove
    let mute = true;     // nessuna variante da giudicare: richiesta a vuoto o rete muta
    try {
      let vie = await vieDelBuco(pezzo.a, pezzo.b, profilo,
        grande ? null : [verso(pezzo.a, 'arrivo'), verso(pezzo.b, 'partenza')]);
      if (vie.length) {
        mute = false;
        // il voto delle letture dentro il buco, scartate comprese
        const dentro = gamba.filter((q) => q[2] > (pezzo.a[2] || 0) && q[2] < (pezzo.b[2] || Infinity));
        if (vie.length > 1 && dentro.length) {
          const nota = (linea) => {
            let somma = 0;
            for (const q of dentro) somma += Math.min(VOTO_TETTO, dallaLinea(q, linea));
            return somma / dentro.length;
          };
          vie.forEach((v) => { v.voto = nota(v.linea); });
          let meglio = Infinity;
          vie.forEach((v) => { if (v.voto < meglio) meglio = v.voto; });
          vie = vie.filter((v) => v.voto <= meglio + VOTO_MARGINE);
        }
        // il tempo: le varianti chiaramente piu' lente non le ha prese nessuno
        let rapido = Infinity;
        vie.forEach((v) => { if (v.tempo && v.tempo < rapido) rapido = v.tempo; });
        if (rapido < Infinity) vie = vie.filter((v) => !v.tempo || v.tempo <= rapido + TEMPO_PARI);
        // fra le rimaste, la piu' corta
        vie.sort((x, y) => lunghezza(x.linea) - lunghezza(y.linea));
        if (vie.length) {
          if (grande && !(durata > 0)) {
            // orari rotti: senza orologio non si giudica nessuno, geografia
            // come da 3.3.68
            scelta = vie[0].linea;
          } else if (grande) {
            /* la prova dell'orologio anche qui (27/12, vedi sopra): si
               promuove la prima variante che ci sta nel silenzio. Un tempo
               ignoto (0) non si accetta mai. */
            for (const v of vie) {
              const t = Number(v.tempo);
              if (t > 0 && t <= durata * OROLOGIO_TETTO) { scelta = v.linea; break; }
            }
          } else {
            /* la prova dell'orologio: il tempo previsto della scelta deve
               starci nel silenzio. Un tempo ignoto (0) non si accetta mai. */
            const t = Number(vie[0].tempo);
            if (t > 0 && t <= durata * OROLOGIO_TETTO) scelta = vie[0].linea;
          }
        }
      }
    } catch (e) {
      /* si tiene quello che c'era */
    }
    /* la promozione oltre il tetto: SOLO la via che l'orologio ha promosso
       (o, con gli orari rotti, la migliore variante come da 3.3.68) - mai
       quella gia' bocciata dai ripescaggi, mai dopo un errore di rete.
       L'eccezione e' il buco grande rimasto MUTO, senza varianti da
       giudicare: li' la via dei ripescaggi e' l'unica geografia che c'e',
       e si tiene purche' percorribile nel silenzio a velocita' da strada
       (GEOGRAFIA_VOLO) - il giro da 200 all'ora del 27/12 non passa piu'
       nemmeno da questa porta. */
    if (scelta && scelta.length > 1) {
      pezzo.via = scelta;
      pezzo.geografia = true;
    } else if (grande && mute && pezzo.via && pezzo.via.length > 1
      && (!(durata > 0) || lunghezza(pezzo.via) <= durata * GEOGRAFIA_VOLO)) {
      pezzo.geografia = true;
    }
  }

  const linea = [];
  for (const pezzo of fare) {
    if (pezzo.tipo === 'buco') {
      // lo stesso freno di sempre: un percorso piu' lungo del vero oltre la
      // percentuale detta piu' duecento metri si butta e resta la linea grezza
      // - a meno che la prova della geografia non l'abbia promosso
      const limite = pezzo.d * (o.giro / 100) + BUCO_EXTRA;
      attacca(linea, pezzo.via && (pezzo.geografia || lunghezza(pezzo.via) <= limite)
        ? pezzo.via
        : [[pezzo.a[0], pezzo.a[1]], [pezzo.b[0], pezzo.b[1]]], pezzo.a);
      continue;
    }
    const grezzi = pezzo.punti.map((q) => [q[0], q[1]]);
    let g = null;
    if (IN_USO.senzaAggancio) {
      g = pezzo.via || null;
    } else {
      try {
        /* anche il guasto SILENZIOSO conta: una fetta ripiegata sulla riga
           per un errore di rete dentro fettaBuona non lanciava niente, e il
           viaggio finiva in dispensa come buono (revisore 9/12) */
        const esito = { guasto: false };
        g = await aggancia(pezzo.punti, profilo, o.giro, esito);
        if (esito.guasto) guasto = true;
      } catch (e) {
        g = null;
        guasto = true;
      }
    }
    attacca(linea, copre(g, pezzo.punti, o.giro) ? g : grezzi, pezzo.punti[0]);
  }

  if (linea.length < 2) return null;
  // gli orari: senza i silenzi ai bordi ma mai sotto il minimo onesto
  // (vedi rifilaBordi); la linea resta intera
  const orari = rifilaBordi(gamba);
  return {
    p: linea,
    da: orari.da,
    a: orari.a,
    guasto: guasto,
  };
}

/**
 * Le vie di questa persona: un elenco di pezzi, uno per viaggio.
 * `o` sono le sue impostazioni:
 * { chi, motore, profilo, salto, giro, fermo, pausa, sostaLinea }.
 *
 * I viaggi si fanno uno per volta (vedi INSIEME), e appena uno e' pronto si
 * chiama `quandoPronto` con quello che c'e' finora: cosi' la mappa si riempie
 * mano a mano invece di restare grezza finche' non e' finito tutto.
 */
export async function agganciaStrade(punti, o, quandoPronto) {
  if (!punti || punti.length < 2) return null;
  if (o.motore !== 'stadia') return null;
  /* PRIMA si controlla, POI si tocca la chiave di pagina. Il 16/12 una card
     con aggancio acceso ma SENZA chiave azzerava IN_USO.chiave qui sotto e
     solo dopo rinunciava: le richieste ancora in volo delle ALTRE card (la
     chiave si legge al momento della partenza, vedi indirizzo()) uscivano con
     api_key vuota, Stadia rifiutava, e il viaggio lungo di mamma ripiegava
     sulla riga dritta - su un rifiuto 403, poi, senzaAggancio spegneva le
     strade per tutta la pagina. I viaggi corti di Mattia sgusciavano fra un
     azzeramento e l'altro: per questo "Mattia calcola e mamma no". */
  if (!o.chiave) return null;
  IN_USO.chiave = o.chiave;
  /*
   * LA CHIAVE DELLA MEMORIA DI PAGINA. Ci vanno DUE cose che prima mancavano, e
   * mancavano tutte e due per lo stesso motivo: si era guardato solo a cosa
   * serve per CALCOLARE una scia, non a cosa la fa venire DIVERSA.
   *
   * 1. `chi`. La chiave era fatta solo di impostazioni, numero di letture e i
   *    due capi: niente diceva DI CHI fosse quella scia. Due persone con le
   *    stesse impostazioni che partono e arrivano nello stesso posto - due che
   *    vivono in casa insieme - potevano cascare sulla stessa chiave e ritrovarsi
   *    la scia dell'altro.
   * 2. `sostaLinea`. Non cambia il calcolo di un viaggio, e infatti in dispensa
   *    non serve, ma decide come si disegnano le SOSTE, e qui dentro ci sta il
   *    risultato intero, soste comprese. Senza, si muoveva il cursore "Linea
   *    dentro le soste" e non cambiava niente: la chiave restava identica e
   *    tornava indietro il disegno di prima. Poi arrivava una posizione nuova,
   *    il numero di letture cambiava, la chiave cambiava e la modifica compariva
   *    da sola dopo minuti - su una persona si', sull'altra non ancora.
   */
  const chiave = [
    o.chi || '?', o.motore, o.profilo, o.salto, o.giro, o.fermo, o.pausa,
    o.sostaLinea, punti.length,
    punti[0][0].toFixed(5), punti[0][1].toFixed(5),
    punti[punti.length - 1][0].toFixed(5), punti[punti.length - 1][1].toFixed(5),
  ].join(':');
  if (MEMORIA.has(chiave)) return MEMORIA.get(chiave);

  const blocchi = viaggi(punti, o.fermo, o.pausa);
  const risultati = new Array(blocchi.length).fill(null);
  let prossimo = 0;
  let rotta = false;   // un blocco e' saltato del tutto: giro incompleto

  const lavora = async () => {
    while (prossimo < blocchi.length) {
      const i = prossimo;
      prossimo += 1;
      /* Le soste non si chiedono a nessuno, si disegnano qui: non serve
         tenerle da parte. Si conservano i viaggi veri, e solo se sono venuti
         bene. */
      const k = blocchi[i].fermo ? null : chiaveViaggio(blocchi[i], o);
      const gia = k && ricordo(k);
      if (gia) {
        risultati[i] = gia;
      } else {
        try {
          risultati[i] = await pezzoDaBlocco(blocchi[i], o);
          if (k && risultati[i] && !risultati[i].guasto) ricorda(k, risultati[i]);
        } catch (e) {
          console.warn('[mappa-persone] aggancio non riuscito:', e);
          rotta = true;
        }
      }
      if (quandoPronto) quandoPronto(risultati.filter(Boolean));
    }
  };

  const mani = [];
  for (let k = 0; k < Math.min(INSIEME, blocchi.length); k++) mani.push(lavora());
  await Promise.all(mani);

  const pezzi = risultati.filter(Boolean);
  const fuori = pezzi.length ? pezzi : null;
  /* in MEMORIA solo i giri VENUTI BENE: un guasto o un blocco saltato
     restavano appesi alla chiave (stabile a viaggio finito) fino al
     ricaricamento della pagina, senza mai un nuovo tentativo. E un tetto
     come RISPOSTE: la chiave cambia a ogni lettura nuova in movimento, e
     ogni voce contiene le polilinee di tutta la giornata - su una plancia
     accesa tutto il giorno la memoria cresceva senza limite (revisore 9/12) */
  if (!rotta && !pezzi.some((z) => z && z.guasto)) {
    MEMORIA.set(chiave, fuori);
    if (MEMORIA.size > 60) MEMORIA.delete(MEMORIA.keys().next().value);
  }
  return fuori;
}
