/**
 * IL DIARIO (chiesto da Gabriele il 30/11 guardando GeoPulse): la giornata di
 * una persona raccontata a voci - soste coi nomi dei posti, viaggi con minuti
 * e chilometri, buchi del telefono dichiarati - e la mappa che intanto si
 * pulisce e mostra solo lei: la scia del giorno e le tappe numerate, che si
 * richiamano con l'elenco nel pannello.
 *
 * I dati sono GLI STESSI delle scie: lo storico del registratore passato per
 * `agganciaStrade`, che gia' taglia i viaggi, butta le letture sporche e
 * aggancia alla strada. Qui si aggiungono solo i nomi dei posti e i conti.
 * Indietro si va finche' il registratore tiene (circa dieci giorni): per i
 * mesi serve un archivio vero, e non e' il mestiere di una scheda.
 */
import { MAPPA_PREC_VIA, MAPPA_SUE } from './costanti.js?v=3.3.133';
import { prestaVelocita, puntiDaStoria } from './entita.js?v=3.3.133';
import { agganciaStrade, BORDO_MS, viaggi } from './strade.js?v=3.3.133';
import { mappaAffianca, mappaDistanza, mappaMinutiFra, mappaOra, mappaSalta, mappaSua } from './utili.js?v=3.3.133';

export const DIARIO_GIORNI = 10;   // quanti giorni indietro si puo' sfogliare
/* un silenzio piu' lungo di cosi' diventa una voce "Telefono muto".
   Nato a 15 minuti; a 30 il 10/12 su ordine di Gabriele; a 35 la notte
   stessa insieme a SILENZIO_MAX, processato per la scia monca del 9/12
   sera e assolto: vedi la nota su SILENZIO_MAX in strade.js. Il 45,
   provato e bocciato il 10/12, resta bocciato. */
const BUCO_MS = 35 * 60000;
const POSTI = 'mappa-persone:posti';   // i nomi dei posti gia' chiesti

/** lo storico di UN GIORNO di calendario (0 = oggi, 1 = ieri...) */
async function leggiGiorno(hass, ent, indietro) {
  const inizio = new Date();
  inizio.setHours(0, 0, 0, 0);
  inizio.setDate(inizio.getDate() - indietro);
  /* la fine del giorno col calendario, non coi millisecondi: nei giorni del
     cambio d'ora le ore sono 23 o 25, e "inizio + 24 ore" tagliava o
     sconfinava di un'ora */
  const fineGiorno = new Date(inizio);
  fineGiorno.setDate(fineGiorno.getDate() + 1);
  const fine = new Date(Math.min(Date.now(), fineGiorno.getTime()));
  /* una persona la velocita' non la porta (la toglie Home Assistant, vedi
     leggiStoria): si chiede il giorno anche ai suoi tracciatori, solo per
     farsela prestare punto per punto */
  const ids = [ent];
  const suoi = ent.indexOf('person.') === 0
    ? ((hass.states[ent] && hass.states[ent].attributes.device_trackers) || [])
    : [];
  suoi.forEach((dt) => { if (ids.indexOf(dt) < 0) ids.push(dt); });
  const risposta = await hass.callWS({
    type: 'history/history_during_period',
    start_time: inizio.toISOString(),
    end_time: fine.toISOString(),
    entity_ids: ids,
    minimal_response: false,
    no_attributes: false,
    significant_changes_only: false,
  });
  const p = puntiDaStoria(risposta[ent]);
  if (suoi.length) prestaVelocita(p, suoi.map((dt) => risposta[dt] || []));
  return p;
}

/** la zona di Home Assistant che contiene il punto, se ce n'e' una */
function zonaDi(hass, lat, lon) {
  let nome = '';
  let dmin = Infinity;
  Object.keys(hass.states).forEach((id) => {
    if (id.indexOf('zone.') !== 0) return;
    const za = hass.states[id].attributes;
    const zlat = Number(za.latitude);
    const zlon = Number(za.longitude);
    if (isNaN(zlat) || isNaN(zlon)) return;
    const d = mappaDistanza([zlat, zlon], [lat, lon]);
    /* un po' d'aria oltre il raggio: la sosta e' il CENTRO delle letture,
       che davanti a una zona piccola puo' cascare appena fuori */
    if (d <= (Number(za.radius) || 100) + 40 && d < dmin) {
      dmin = d;
      nome = za.friendly_name || id.slice(5);
    }
  });
  return nome;
}

/**
 * Il nome di un posto: prima le zone di casa, poi il geocodificatore di
 * Stadia (stessa chiave delle strade), con la dispensa nel browser perche'
 * la stessa domanda non si rifa' - i posti non si spostano.
 */
async function nomePosto(hass, chiave, lat, lon) {
  const zona = zonaDi(hass, lat, lon);
  if (zona) return zona;
  if (!chiave) return '';
  const k = lat.toFixed(3) + ',' + lon.toFixed(3);
  let noti = {};
  try { noti = JSON.parse(localStorage.getItem(POSTI)) || {}; } catch (e) { /* vuota */ }
  if (typeof noti[k] === 'string') return noti[k];
  let nome = '';
  try {
    const r = await fetch('https://api.stadiamaps.com/geocoding/v1/reverse?api_key='
      + encodeURIComponent(chiave) + '&point.lat=' + lat + '&point.lon=' + lon + '&size=1');
    const d = await r.json();
    const f = d && d.features && d.features[0] && d.features[0].properties;
    if (f) {
      nome = f.name || f.street || '';
      if (f.locality && nome && nome.toLowerCase() !== String(f.locality).toLowerCase()) {
        nome += ', ' + f.locality;
      } else if (!nome) nome = f.locality || '';
    }
  } catch (e) {
    return '';   // niente in dispensa: alla prossima apertura si riprova
  }
  try {
    noti[k] = nome;
    const chiavi = Object.keys(noti);
    for (let i = 0; chiavi.length - i > 300; i++) delete noti[chiavi[i]];
    localStorage.setItem(POSTI, JSON.stringify(noti));
  } catch (e) { /* pazienza */ }
  return nome;
}

/**
 * La giornata di una persona, pronta per il pannello:
 * { firma, voci: [{tipo: 'sosta'|'viaggio'|'buco', ...}], totale }.
 * Una sosta ha nome, segno (C per la zona di casa, se no il numero), lat/lon
 * e durata; un viaggio ha minuti, chilometri e la sua linea; un buco solo gli
 * orari. `firma` dice al disegno se c'e' davvero qualcosa di nuovo.
 */
export async function datiDiario(hass, config, riga, indietro) {
  const ent = riga.entity;
  const punti = await leggiGiorno(hass, ent, indietro);
  const fuori = { firma: ent + ':' + indietro + ':' + punti.length, voci: [], totale: null };
  if (punti.length < 2) return fuori;

  const fermo = Number(mappaSua(riga, 'fermo_m', MAPPA_SUE));
  const pausa = Number(mappaSua(riga, 'pausa_min', MAPPA_SUE));
  /* la chiave buona per i NOMI dei posti solo se l'aggancio e' acceso: con
     l'aggancio su "No" si promette che non esce nessuna richiesta, e la
     promessa vale anche per il geocodificatore */
  const chiaveGeo = config.aggancio === 'stadia' ? (config.stadia_chiave || '') : '';
  let pezzi = null;
  if (config.aggancio === 'stadia' && config.stadia_chiave) {
    pezzi = await agganciaStrade(punti, {
      chi: ent,
      motore: 'stadia',
      chiave: config.stadia_chiave,
      profilo: mappaSua(riga, 'profilo', MAPPA_SUE),
      salto: Number(mappaSua(riga, 'via_salto', MAPPA_SUE)),
      giro: Number(mappaSua(riga, 'via_giro', MAPPA_SUE)),
      fermo: fermo,
      pausa: pausa,
      /* nel diario la sosta serve INTERA (orari e centro), anche se sulla
         mappa di tutti i giorni non si disegna: qui una riga sola basta */
      sostaLinea: 5000,
    });
  }
  if (!pezzi) {
    /* senza motore o senza chiave il diario funziona lo stesso: gli stessi
       viaggi, con le linee fra i punti registrati invece che sulla via */
    pezzi = viaggi(punti, fermo, pausa).map((b) => {
      let da = b.punti[0][2];
      let a = b.punti[b.punti.length - 1][2];
      /* come fa il motore (BORDO_MS in strade.js): il silenzio al bordo di un
         viaggio non entra nei suoi orari */
      if (!b.fermo && b.punti.length > 2) {
        if (b.punti[1][2] - da > BORDO_MS) da = b.punti[1][2];
        if (a - b.punti[b.punti.length - 2][2] > BORDO_MS) a = b.punti[b.punti.length - 2][2];
      }
      return {
        p: b.punti.map((q) => [q[0], q[1]]),
        da: da,
        a: a,
        fermo: !!b.fermo,
      };
    });
  }
  pezzi = (pezzi || []).filter((z) => z && z.p && z.p.length && z.da).slice()
    .sort((x, y) => x.da - y.da);
  if (!pezzi.length) return fuori;

  const grezze = [];
  let kmTot = 0;
  let minutiTot = 0;
  for (let i = 0; i < pezzi.length; i++) {
    const z = pezzi[i];
    if (z.fermo) {
      /* il centro e' la MEDIA delle posizioni della sosta: col motore acceso
         la linea della sosta si riduce a primo-e-ultimo punto, e "quello di
         mezzo" era in realta' l'uscita, decine di metri fuori */
      let la = 0;
      let lo = 0;
      z.p.forEach((q) => { la += q[0]; lo += q[1]; });
      const centro = [la / z.p.length, lo / z.p.length];
      const nome = await nomePosto(hass, chiaveGeo, centro[0], centro[1]);
      const casa = !!nome && zonaDi(hass, centro[0], centro[1]) === nome
        && hass.states['zone.home']
        && nome === (hass.states['zone.home'].attributes.friendly_name || 'home');
      grezze.push({
        tipo: 'sosta', da: z.da, a: z.a, lat: centro[0], lon: centro[1],
        nome: nome, casa: casa,
      });
    } else {
      let km = 0;
      for (let j = 1; j < z.p.length; j++) km += mappaDistanza(z.p[j - 1], z.p[j]);
      km /= 1000;
      grezze.push({ tipo: 'viaggio', da: z.da, a: z.a, km: km, p: z.p });
    }
    const dopo = pezzi[i + 1];
    if (dopo && dopo.da - z.a > BUCO_MS) {
      grezze.push({ tipo: 'buco', da: z.a, a: dopo.da });
    }
  }

  /* IL VIAGGIO CHE NON PORTA DA NESSUNA PARTE NON E' UN VIAGGIO. Le letture
     balorde fanno uscire l'orologio dalla zona per un minuto o due, la
     pulizia le butta (giustamente), e resta una voce "Viaggio · 0 km" fra
     due soste nello stesso posto (17/12: mamma ferma al lavoro, "Viaggio ·
     3 min · 0 km" alle 13:01 e "Viaggio · 2 min · 0 km" alle 13:09). Se la
     linea e' piu' corta del raggio del fermo e prima e dopo si era nello
     STESSO posto, la voce si toglie: le due soste si fondono da sole nel
     passo qui sotto. I totali si contano DOPO, sulle voci rimaste. */
  const tenute = grezze.filter((v, i) => {
    if (v.tipo !== 'viaggio' || v.km * 1000 >= fermo) return true;
    const u = grezze[i - 1];
    const d = grezze[i + 1];
    return !(u && d && u.tipo === 'sosta' && d.tipo === 'sosta'
      && u.nome === d.nome && u.casa === d.casa);
  });
  tenute.forEach((v) => {
    if (v.tipo !== 'viaggio') return;
    kmTot += v.km;
    /* il totale in fondo deve essere LA SOMMA delle durate scritte sulle
       voci, non un conto suo: contati allo stesso modo non litigano mai */
    minutiTot += mappaMinutiFra(v.da, v.a);
  });

  /* DUE SOSTE DI FILA NELLO STESSO POSTO SONO UNA SOSTA. Il setaccio dei
     viaggi spezza la giornata anche su movimenti poi scartati, e il diario
     di Mattia diceva "Casa 6 h 54" e subito sotto "Casa 2 min": voci vere
     ma inutili da leggere. Si fondono, e i numeri si danno DOPO. */
  const voci = [];
  let soste = 0;
  tenute.forEach((v) => {
    const u = voci[voci.length - 1];
    if (v.tipo === 'sosta' && u && u.tipo === 'sosta' && u.nome === v.nome
      && u.casa === v.casa && v.da - u.a < BUCO_MS) {
      u.a = v.a;
      return;
    }
    voci.push(v);
  });
  /* IL SILENZIO TOLTO AL VIAGGIO VA ALLA SOSTA ACCANTO. Col taglio dei bordi
     (BORDO_MS) fra una sosta e il viaggio resta un'aria di 10-30 minuti: e' il
     tempo in cui l'orologio dormiva al ritmo da fermo, quindi quasi sempre si
     era ancora li' (16/12: uscita vera 07:53:30, prima lettura in movimento
     07:54). Sotto BUCO_MS la sosta si allunga fino al viaggio; sopra c'e' gia'
     la voce "Telefono muto" e non si tocca niente. */
  for (let i = 1; i < voci.length; i++) {
    const u = voci[i - 1];
    const v = voci[i];
    const aria = v.da - u.a;
    if (aria <= 0 || aria > BUCO_MS) continue;
    if (u.tipo === 'sosta' && v.tipo === 'viaggio') u.a = v.da;
    else if (u.tipo === 'viaggio' && v.tipo === 'sosta') v.da = u.a;
  }
  voci.forEach((v) => {
    if (v.tipo !== 'sosta') return;
    soste += v.casa ? 0 : 1;
    v.segno = v.casa ? 'C' : String(soste);
  });

  /* I PUNTINI VERI (1/12: "vorrei avere i puntini dove ha inviato la
     posizione GPS, ma solo se clicco il viaggio o la sosta"): a ogni voce
     si attaccano le SUE letture grezze, diradate col passo dei pallini
     della persona e mai piu' di quattrocento. Si disegnano solo per la
     voce toccata: sempre accesi rifarebbero la ragnatela. */
  const passoP = Number(mappaSua(riga, 'passo_pallini', MAPPA_SUE)) || 0;
  voci.forEach((v) => {
    if (v.tipo === 'buco') return;
    const sue = [];
    let prima = null;
    for (let i = 0; i < punti.length; i++) {
      const q = punti[i];
      if (q[2] < v.da || q[2] > v.a) continue;
      if (prima && passoP > 0 && mappaDistanza(prima, q) < passoP) continue;
      // in coda anche la velocita' (q[5], m/s), per il fumetto del puntino
      sue.push([q[0], q[1], q[3] || 0, q[2], q[5]]);
      prima = q;
    }
    if (sue.length > 400) {
      const corte = [];
      for (let i = 0; i < 400; i++) corte.push(sue[Math.floor((i * sue.length) / 400)]);
      v.gps = corte;
    } else v.gps = sue;
  });
  fuori.voci = voci;
  fuori.firma = ent + ':' + indietro + ':' + voci.length + ':'
    + (voci.length ? voci[voci.length - 1].a : 0);
  if (kmTot || soste) {
    fuori.totale = { km: kmTot, minuti: minutiTot, soste: soste };
  }
  return fuori;
}

/**
 * LE FRECCE DEL SENSO DI MARCIA, come sulla mappa normale: ogni tot pixel
 * una punta bianca girata nel verso in cui si andava, sulla corsia GIA'
 * spostata di lato, cosi' andata e ritorno hanno ognuna le sue.
 */
function frecceSu(carta, strato, linea) {
  const L = carta.L;
  const px2 = linea.map((c) => carta.mappa.latLngToLayerPoint(c));
  const PASSO = 260;   // pixel fra una freccia e l'altra, come in entita.js
  let fatta = 0;
  let dove = PASSO * 0.6;
  let strada = 0;
  for (let i = 1; i < px2.length && fatta < 40; i++) {
    const a2 = px2[i - 1];
    const b2 = px2[i];
    const dx = b2.x - a2.x;
    const dy = b2.y - a2.y;
    const seg = Math.sqrt(dx * dx + dy * dy);
    if (seg < 0.001) continue;
    while (strada + seg >= dove && fatta < 40) {
      const t = (dove - strada) / seg;
      const q = carta.mappa.layerPointToLatLng(L.point(a2.x + dx * t, a2.y + dy * t));
      const giro = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI);
      strato.addLayer(L.marker(q, {
        pane: 'frecce',
        interactive: false,
        icon: L.divIcon({
          className: '',
          html: '<div class="freccia" style="transform:rotate(' + giro + 'deg)">'
            + '<svg viewBox="0 0 20 20"><path style="fill:#fff"'
            + ' d="M10 2.5 L16.5 10.5 L12.4 10.5'
            + ' L12.4 17 L7.6 17 L7.6 10.5 L3.5 10.5 Z"/></svg></div>',
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        }),
      }));
      fatta += 1;
      dove += PASSO;
    }
    strada += seg;
  }
}

/**
 * I puntini grezzi di UNA voce: pieni col bordo bianco, vuoti se la lettura
 * si dichiarava peggiore di MAPPA_PREC_VIA, come sulla mappa. Stanno nel
 * piano dei pallini: sopra la scia, sotto le tappe. Servono al protagonista
 * e, dal 9/12, anche alla voce scelta di chi e' nel confronto.
 */
function puntiniSu(carta, strato, voce, col, D) {
  if (!voce.gps) return;
  const L = carta.L;
  voce.gps.forEach((q) => {
    const vuoto = Number(q[2]) > MAPPA_PREC_VIA;
    const pallino = L.circleMarker([q[0], q[1]], {
      pane: 'pallini',
      bubblingMouseEvents: false,
      radius: 4,
      color: vuoto ? col : '#fff',
      opacity: vuoto ? 0.95 : 1,
      weight: vuoto ? 2 : 1.5,
      fillColor: col,
      fillOpacity: vuoto ? 0 : 0.9,
    });
    /* l'ora in cui il telefono ha mandato quella posizione (1/12: "vorrei
       vedere anche l'orario"): a passarci sopra col mouse e' un fumetto,
       col dito si apre il cartellino, con "portami qui" come sui pallini
       della mappa di sempre */
    // la velocita' accanto all'ora, dove la lettura la porta: come sulla mappa
    const kmh = Number.isFinite(q[4]) ? Math.round(q[4] * 3.6) : null;
    const detto = mappaOra(q[3])
      + (kmh === null ? '' : ' &middot; ' + kmh + ' km/h')
      + (vuoto ? '<br><small>&plusmn; ' + Math.round(q[2]) + ' m</small>' : '');
    pallino.bindTooltip(detto, { direction: 'top' });
    pallino.bindPopup(detto
      + '<br><a class="fuori" target="_blank" rel="noopener"'
      + ' href="https://www.google.com/maps/dir/?api=1&destination=' + q[0].toFixed(5) + ',' + q[1].toFixed(5) + '">'
      + mappaSalta((D && D.portamiMaps) || 'Portami qui') + ' &#8599;</a>',
    { className: 'mappa-cart', autoPan: false });
    strato.addLayer(pallino);
  });
}

/** toglie dalla mappa tutto quello che il diario ha disegnato */
export function pulisciDiario(carta) {
  if (carta.__diarioStrato) {
    carta.mappa.removeLayer(carta.__diarioStrato);
    carta.__diarioStrato = null;
  }
  carta.__diarioFirma = '';
  /* anche i punti del giorno: lasciati li', `inquadraDiario` su una
     giornata vuota riquadrava i bounds della giornata PRIMA (revisore 9/12) */
  carta.__diarioPunti = null;
  if (carta.__confStrato) {
    carta.mappa.removeLayer(carta.__confStrato);
    carta.__confStrato = null;
  }
  carta.__confFirma = '';
}

/**
 * IL CONFRONTO (chiesto il 2/12: "mettere a confronto 2 o piu' entita'...
 * Mattia e mamma hanno fatto lo stesso tragitto"): le giornate delle
 * faccine accese, ognuna nel suo colore e sulla SUA corsia, accanto a
 * quella della persona aperta.
 *
 * Ogni voce della lista puo' portare la SUA `scelta` (9/12: "si dovrebbe
 * aprire anche per la seconda persona il menu e selezionare il tracciato
 * come il primo"): il viaggio toccato nel suo elenco resta acceso coi
 * puntini, gli altri diventano un'ombra, come per il protagonista.
 */
export function disegnaConfronti(carta, lista, base, D) {
  const firma = lista.map((c) => c.dati.firma + '@' + c.col + '@' + c.scosto + '@' + (c.scelta || '')).join('|')
    + '|' + (base || 0) + '|' + carta.mappa.getZoom();
  if (carta.__confFirma === firma && (carta.__confStrato || !lista.length)) return;
  if (carta.__confStrato) {
    carta.mappa.removeLayer(carta.__confStrato);
    carta.__confStrato = null;
  }
  carta.__confFirma = firma;
  if (!lista.length) return;
  const L = carta.L;
  const strato = L.layerGroup();
  const c0 = carta.mappa.getCenter();
  const q0 = carta.mappa.latLngToLayerPoint(c0);
  const q100 = carta.mappa.layerPointToLatLng(L.point(q0.x + 100, q0.y));
  const metriPerPixel = carta.mappa.distance(c0, q100) / 100;
  /* L'ARIA FRA LE CORSIE E' GARANTITA A OGNI ZOOM (2/12: "si accavallano
     perche' dipende dallo zoom... devi fare in modo che siano accanto e
     non si sovrappongano"): il tetto in metri, da lontano, schiacciava
     tutte le corsie sugli stessi sedici metri e si ricoprivano. Quindi:
     prima il tetto, POI l'aria - ogni corsia sta ad almeno sette pixel
     da quella prima, costi quel che costi in metri. La prima corsia e'
     quella della persona aperta, col suo stesso tetto. */
  let preso = Math.max(4, Number(base) > 0 ? Number(base) : 8);
  if (preso * metriPerPixel > 16) preso = Math.max(3.5, 16 / metriPerPixel);
  lista.forEach((c) => {
    let sposta = Math.max(4, Number(c.scosto) > 0 ? Number(c.scosto) : 8);
    if (sposta * metriPerPixel > 16) sposta = Math.max(3.5, 16 / metriPerPixel);
    /* sei pixel d'aria, non sette: accostate che si leggono insieme, ma
       mai una sopra l'altra (2/12: "le scie piu' fitte") */
    if (sposta < preso + 6) sposta = preso + 6;
    preso = sposta;
    c.dati.voci.forEach((v) => {
      if (v.tipo !== 'viaggio' || v.p.length < 2) return;
      const ombra = c.scelta && v.da !== c.scelta;
      const linea = mappaAffianca(carta.mappa, v.p, sposta);
      strato.addLayer(L.polyline(linea, {
        pane: 'scie',
        color: c.col,
        weight: ombra ? 3 : 4,
        opacity: ombra ? 0.18 : 0.9,
        lineCap: 'round',
        lineJoin: 'round',
        bubblingMouseEvents: false,
      }));
      if (!ombra) frecceSu(carta, strato, linea);
    });
    const toccata = c.scelta
      ? c.dati.voci.find((v) => v.tipo !== 'buco' && v.da === c.scelta) : null;
    if (toccata) puntiniSu(carta, strato, toccata, c.col, D);
  });
  strato.addTo(carta.mappa);
  carta.__confStrato = strato;
}

/**
 * La giornata sulla mappa: la scia del giorno col colore della persona, una
 * linea sola e pulita, e sulle soste le tappe numerate come nell'elenco.
 * Si ridisegna solo quando la firma cambia, perche' il pannello ripassa di
 * qui a ogni respiro di Home Assistant.
 *
 * `scelta` e' il viaggio toccato nell'elenco (il suo orario di partenza):
 * lui resta acceso, gli altri diventano un'ombra. Senza, l'andata e il
 * ritorno sulla stessa strada sembravano un viaggio solo (30/11: "mi da il
 * tragitto di tutte e 2 i viaggi, invece deve essere separato").
 *
 * E OGNI VIAGGIO STA NELLA SUA CORSIA (30/11: "si puo' distanziare un po'
 * le linee?"): spostato di `scosto`/2 pixel alla destra del proprio senso
 * di marcia, come sulla mappa normale, cosi' andata e ritorno finiscono
 * dai due lati della strada anche qui. Lo scostamento e' in pixel, quindi
 * nella firma c'e' anche lo zoom: cambiandolo, le corsie si ricalcolano.
 */
export function disegnaDiario(carta, dati, col, scelta, scosto, D) {
  if (!dati) return;
  /* nella firma anche colore e scosto, come per i confronti: cambiati
     nelle impostazioni, la scia si ridisegna subito (revisore 9/12) */
  const firma = dati.firma + '|' + (scelta || '') + '|' + col + '|' + (scosto || 0)
    + '|' + carta.mappa.getZoom();
  if (carta.__diarioFirma === firma && carta.__diarioStrato) return;
  pulisciDiario(carta);
  const L = carta.L;
  const strato = L.layerGroup();
  const tutti = [];
  /* il tetto in metri, come sulla mappa normale: da lontano la corsia non
     si stacca dalla strada piu' di tanto, se no sembra un'altra via.
     Lo scosto intero per lato, mai meno di 4 pixel: con la meta' le due
     corsie si toccavano (30/11: "ancora un po'") */
  let sposta = Math.max(4, Number(scosto) > 0 ? Number(scosto) : 8);
  const c0 = carta.mappa.getCenter();
  const q0 = carta.mappa.latLngToLayerPoint(c0);
  const q100 = carta.mappa.layerPointToLatLng(L.point(q0.x + 100, q0.y));
  const metriPerPixel = carta.mappa.distance(c0, q100) / 100;
  /* il tetto in metri, ma MAI sotto i 3,5 pixel per lato: a mezzo zoom
     i sedici metri diventavano un niente e andata e ritorno sembravano
     una linea sola (2/12: "le scie si sovrappongono") */
  if (sposta * metriPerPixel > 16) sposta = Math.max(3.5, 16 / metriPerPixel);
  dati.voci.forEach((v) => {
    if (v.tipo === 'viaggio' && v.p.length > 1) {
      const ombra = scelta && v.da !== scelta;
      const linea = mappaAffianca(carta.mappa, v.p, sposta);
      strato.addLayer(L.polyline(linea, {
        pane: 'scie',
        color: col,
        weight: ombra ? 3 : 5,
        opacity: ombra ? 0.18 : 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        bubblingMouseEvents: false,
      }));
      if (!ombra) frecceSu(carta, strato, linea);
      v.p.forEach((q) => tutti.push(q));
    } else if (v.tipo === 'sosta') {
      strato.addLayer(L.marker([v.lat, v.lon], {
        pane: 'veri', interactive: false,
        icon: L.divIcon({
          className: '',
          html: '<div class="diario-tappa">' + v.segno + '</div>',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }));
      tutti.push([v.lat, v.lon]);
    }
  });
  /* i puntini grezzi della voce toccata, come sempre */
  const toccata = scelta ? dati.voci.find((v) => v.tipo !== 'buco' && v.da === scelta) : null;
  if (toccata) puntiniSu(carta, strato, toccata, col, D);
  strato.addTo(carta.mappa);
  carta.__diarioStrato = strato;
  carta.__diarioFirma = firma;
  carta.__diarioPunti = tutti;
  /* si inquadra il giorno intero SOLO quando cambia il giorno (o la
     persona), non quando si accende un viaggio: li' comanda il tocco */
  if (tutti.length && carta.__diarioBase !== dati.firma) {
    carta.__diarioBase = dati.firma;
    carta.mosso = true;
    carta.mappa.fitBounds(L.latLngBounds(tutti).pad(0.15), { maxZoom: 16 });
  }
}

/** di nuovo tutta la giornata in vista, quando si spegne il viaggio scelto */
export function inquadraDiario(carta) {
  const tutti = carta.__diarioPunti;
  if (!tutti || !tutti.length) return;
  carta.mosso = true;
  carta.mappa.fitBounds(carta.L.latLngBounds(tutti).pad(0.15), { maxZoom: 16 });
}

/** il tocco su una voce dell'elenco: la mappa va li' */
export function centraDiario(carta, voce) {
  carta.mosso = true;
  if (voce.tipo === 'sosta') {
    // 17, non 16: su una sosta toccata si guardano i puntini, e a 16 si
    // ammucchiano tutti nello stesso cortile
    carta.mappa.setView([voce.lat, voce.lon], Math.max(carta.mappa.getZoom(), 17));
  } else if (voce.tipo === 'viaggio' && voce.p && voce.p.length > 1) {
    carta.mappa.fitBounds(carta.L.latLngBounds(voce.p).pad(0.2), { maxZoom: 17 });
  }
}
