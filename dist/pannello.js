/**
 * IL PANNELLO delle persone e delle zone, come la mappa di Home Assistant
 * 2026 (chiesto da Gabriele il 22/11): una casella che galleggia sulla mappa
 * con due linguette. PERSONE: faccia, nome, dove sta e da quanto; il tocco
 * sposta la mappa su di lei e apre il suo dettaglio QUI DENTRO, con le voci
 * del cartellino e i sensori extra scelti nelle impostazioni. ZONE: icona o
 * foto,
 * nome e quante persone ci sono adesso; il tocco inquadra la zona.
 * Si nasconde con la freccetta e si riapre dal bottoncino; la scelta resta
 * nel browser. Si spegne del tutto con `pannello: false` nella scheda.
 */
import { daCasa, daQuanto, laCitta, laVia, minimappa, rilevatoDa } from './cartellino.js?v=3.3.134';
import { MAPPA_PRINCIPALE, MAPPA_SFONDO, MAPPA_SUE, MAPPA_ZONA_SPENTA } from './costanti.js?v=3.3.134';
import {
  DIARIO_GIORNI, centraDiario, datiDiario, disegnaConfronti, disegnaDiario,
  inquadraDiario, pulisciDiario,
} from './diario.js?v=3.3.134';
import { mappaColore, mappaMinutiFra, mappaOra, mappaRighe, mappaSalta, mappaSua } from './utili.js?v=3.3.134';

const CHIAVE = 'mappa-persone:pannello-chiuso';

function chiuso() {
  try { return localStorage.getItem(CHIAVE) === '1'; } catch (e) { return false; }
}

function ricorda(valore) {
  try { localStorage.setItem(CHIAVE, valore ? '1' : '0'); } catch (e) { /* pazienza */ }
}

/** l'icona di un sensore: la sua se ce l'ha, se no una sensata dal tipo */
function iconaSensore(s) {
  if (s.attributes.icon) return s.attributes.icon;
  const TIPI = {
    battery: 'mdi:battery',
    temperature: 'mdi:thermometer',
    humidity: 'mdi:water-percent',
    power: 'mdi:flash',
    energy: 'mdi:lightning-bolt',
    connectivity: 'mdi:wifi',
    illuminance: 'mdi:brightness-5',
    pressure: 'mdi:gauge',
    distance: 'mdi:map-marker-distance',
    speed: 'mdi:speedometer',
  };
  const dc = s.attributes.device_class;
  if (dc && TIPI[dc]) return TIPI[dc];
  return 'mdi:gauge';
}

/**
 * LA PAGINA DELLA PERSONA (ridisegnata il 30/11 su idea di Gabriele:
 * "persone puoi farlo diventare diario, ma anche una seconda opzione di
 * quello che c'e' adesso"). Toccando un nome - o una faccia sulla mappa -
 * si apre questa pagina: in cima la freccetta e la persona, sotto DUE
 * sotto-linguette. DIARIO (di serie): la giornata a voci, col giorno che si
 * sfoglia e la mappa che mostra solo lei. INFO: le voci del cartellino, i
 * sensori extra e i collegamenti di Maps, come il vecchio dettaglio.
 */
function vistaPersona(el, corpo, carta, hass, config, riga, D) {
  const P = (D && D.pannello) || {};
  const ent = riga.entity;
  const st = hass.states[ent];
  const nome = st.attributes.friendly_name || ent;
  const col = mappaColore(riga.colore, carta.dentro, MAPPA_PRINCIPALE);
  const foto = riga.foto || st.attributes.entity_picture;
  const dove = st.state === 'home' ? (D.cart && D.cart.aCasa) || 'A casa'
    : st.state === 'not_home' ? (D.cart && D.cart.fuori) || 'Fuori'
      : st.state;
  if (el.__sotto !== 'info') el.__sotto = 'diario';

  const capo = document.createElement('div');
  capo.className = 'pannello-capo';
  capo.innerHTML =
    '<button class="pannello-torna" title="' + mappaSalta(P.torna || 'Torna all\'elenco') + '">&#x2039;</button>'
    + '<div class="ritrattino" style="background-color:' + col + ';border-color:' + col + ';'
    + (foto ? "background-image:url('" + foto + "')" : '') + '">'
    + (foto ? '' : mappaSalta(nome.charAt(0).toUpperCase())) + '</div>'
    + '<div class="dicitura"><b>' + mappaSalta(nome) + '</b>'
    + '<span class="sotto"><span class="pannello-stato' + (st.state === 'home' ? ' casa' : '') + '">'
    + mappaSalta(dove) + '</span> ' + daQuanto(st.last_changed, D) + '</span></div>';
  capo.querySelector('.pannello-torna').addEventListener('click', () => {
    el.__vista = null;
    ridisegnaPannello(carta);
  });
  corpo.appendChild(capo);

  const scelte = document.createElement('div');
  scelte.className = 'sotto-linguette';
  [['diario', P.diario || 'Diario'], ['info', P.info || 'Info']].forEach((coppia) => {
    const b = document.createElement('button');
    b.textContent = coppia[1];
    if (el.__sotto === coppia[0]) b.className = 'scelta';
    b.addEventListener('click', () => {
      el.__sotto = coppia[0];
      ridisegnaPannello(carta);
    });
    scelte.appendChild(b);
  });
  corpo.appendChild(scelte);

  if (el.__sotto === 'info') infoPersona(corpo, carta, hass, config, riga, D, col);
  else diarioCorpo(el, corpo, carta, hass, config, riga, D, col);
}

/** la sotto-linguetta INFO: le voci del cartellino, la minimappa,
 *  i sensori extra e Maps */
function infoPersona(corpo, carta, hass, config, riga, D, col) {
  const ent = riga.entity;
  const st = hass.states[ent];
  const lat = Number(st.attributes.latitude);
  const lon = Number(st.attributes.longitude);
  const nome = st.attributes.friendly_name || ent;
  const prec = st.attributes.gps_accuracy;
  const coord = (!isNaN(lat) && !isNaN(lon)) ? lat.toFixed(5) + ', ' + lon.toFixed(5) : '';

  /* UN RIQUADRINO della griglia: etichetta piccola sopra, valore grande e
     pieno sotto. `classi` aggiunge ' largo' (tutta la riga) o ' piccolo'
     (valore in corpo minore, per le voci lunghe in fondo). Il valore arriva
     gia' scappato da chi chiama, perche' puo' contenere un'icona. */
  const tile = (etich, valoreHtml, classi) => (valoreHtml
    ? '<div class="pannello-tile' + (classi || '') + '"><span>' + mappaSalta(etich) + '</span>'
      + '<b>' + valoreHtml + '</b></div>'
    : '');

  /* I SENSORI EXTRA entrano nella stessa griglia: etichetta = il loro nome
     senza il nome della persona davanti, valore = icona + stato, colorati.
     La batteria e' verde se sta bene e rossa sotto il 20 per cento. */
  let sensori = '';
  const scelti = Array.isArray(riga.sensori) ? riga.sensori : [];
  scelti.forEach((id) => {
    const s = hass.states[id];
    if (!s) return;
    const unita = s.attributes.unit_of_measurement;
    const val = (s.state === 'unavailable' || s.state === 'unknown') ? '—'
      : s.state + (unita ? ' ' + unita : '');
    let chiamato = s.attributes.friendly_name || id;
    if (chiamato.toLowerCase().indexOf(nome.toLowerCase()) === 0) {
      const corto = chiamato.slice(nome.length).trim();
      if (corto) chiamato = corto;
    }
    let colIcona = 'var(--primary-color, #2196f3)';
    if (s.attributes.device_class === 'battery' && !isNaN(Number(s.state))) {
      colIcona = Number(s.state) <= 20
        ? 'var(--error-color, #db4437)' : 'var(--success-color, #4caf50)';
    }
    sensori += tile(chiamato,
      '<span class="tinta" style="color:' + colIcona + '">'
      + '<ha-icon icon="' + mappaSalta(iconaSensore(s)) + '"></ha-icon> '
      + mappaSalta(val) + '</span>');
  });

  /* via e comune insieme, e in fondo "rilevato da" e coordinate insieme:
     meno riquadri, piu' ordine */
  const viaTesto = [laVia(hass, ent), laCitta(hass, ent)].filter(Boolean).join(' · ');
  const fondoVal = [rilevatoDa(hass, st), coord].filter(Boolean).join(' · ');
  const fondoEt = [rilevatoDa(hass, st) ? D.cart.rilevatoDa : '', coord ? D.cart.coordinate : '']
    .filter(Boolean).join(' · ');

  const box = document.createElement('div');
  box.className = 'pannello-dettaglio';
  box.innerHTML =
    '<div class="pannello-griglia">'
    + tile(D.cart.via, mappaSalta(viaTesto), ' largo')
    + tile(D.cart.precisione, isNaN(Number(prec)) ? '' : Math.round(prec) + ' m')
    + tile(D.cart.daCasa, mappaSalta(daCasa(hass, st)))
    + sensori
    + tile(fondoEt, mappaSalta(fondoVal), ' largo piccolo')
    + '</div>'
    + (coord
      /* LA MINIMAPPA ANCHE QUI (18/12: "quando clicco sulla entita' mi
         dovrebbe dare le info mini mappa con la funzione della 2 foto"):
         la stessa mappina del cartellino, con lo sfondo scelto per la
         mappa grande, sopra i tasti di Maps. */
      ? '<div class="pannello-minimappa"></div><div class="pannello-tasti">'
        /* Street View, non la mappa piatta (16/12: "vorrei che maps mi
           aprisse la posizione con visuale come in foto"): map_action=pano
           apre il panorama piu' vicino alla coordinata */
        + '<a target="_blank" rel="noopener" href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + lat + ',' + lon + '">'
        + '<ha-icon icon="mdi:map-marker"></ha-icon> Maps</a>'
        + '<a target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lon + '">'
        + '<ha-icon icon="mdi:navigation-variant"></ha-icon> ' + mappaSalta(D.portamiMaps) + '</a>'
        + '</div>'
      : '');
  corpo.appendChild(box);

  /* Il pannello si ridisegna a ogni cambio di stato in casa: la minimappa
     va RIFATTA solo se cambia persona, posizione o sfondo, se no si
     riattacca quella di prima e si rimisura soltanto. Senza questo, a ogni
     lampadina che si accende la mappina lampeggiava e riscaricava i
     tasselli. Il telaio e' UNO per tutta la scheda (la minimappa e' unica,
     vedi cartellino.js): se nel frattempo il cartellino ne ha aperta
     un'altra, la sua ha preso il posto della nostra e si ricostruisce. */
  if (coord) {
    const posto = box.querySelector('.pannello-minimappa');
    const sfondo = (config && config.sfondo) || MAPPA_SFONDO;
    const chiave = ent + '|' + lat.toFixed(6) + ',' + lon.toFixed(6) + '|' + sfondo;
    let m = carta.__miniInfo;
    const viva = m && m.chiave === chiave && m.mappa
      && window.__mappaPersoneMinimappa === m.mappa;
    if (viva) {
      posto.replaceWith(m.telaio);
      setTimeout(() => { try { m.mappa.invalidateSize(); } catch (e) { /* via */ } }, 0);
    } else {
      m = { chiave, telaio: posto };
      carta.__miniInfo = m;
      m.mappa = minimappa(posto, lat, lon, col, sfondo, D.mirinoMini);
    }
  }
}

/**
 * Il ridisegno GIUSTO: tutta la scheda se la scheda ce lo lascia fare
 * (`carta.ridipingi`, mappa compresa), se no il solo pannello con gli
 * ARGOMENTI DELL'ULTIMO GIRO. I listener delle linguette nascono una volta
 * sola e si portavano dietro lo `hass` di quando la pagina si era aperta:
 * un tocco su "Diario" ore dopo leggeva stati vecchi di ore.
 */
function ridisegnaPannello(carta) {
  if (carta.ridipingi) {
    carta.ridipingi();
    return;
  }
  const a = carta.__pannArgs;
  if (a) disegnaPannello(a[0], a[1], a[2], a[3]);
}

/** "17 min" oppure "1 h 49 min": i minuti di mezzo, da orologio a orologio */
function durata(da, a) {
  const min = mappaMinutiFra(da, a);
  if (min < 60) return min + ' min';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h + ' h' + (m ? ' ' + m + ' min' : '');
}

/** l'icona del mezzo scelto nel profilo della persona */
function iconaMezzo(profilo) {
  if (profilo === 'piedi') return 'mdi:walk';
  if (profilo === 'bici') return 'mdi:bike';
  if (profilo === 'bus') return 'mdi:bus';
  return 'mdi:car';
}

/** quanti chilometri, scritti da cristiani: "8,2 km" oppure "17 km" */
function kmScritti(km) {
  if (km >= 10) return Math.round(km) + ' km';
  return String(Math.round(km * 10) / 10).replace('.', ',') + ' km';
}

/**
 * IL DIARIO DELLA PERSONA (chiesto da Gabriele il 30/11 guardando GeoPulse):
 * la sua giornata a voci - soste, viaggi, buchi - col giorno che si sfoglia
 * e la mappa che intanto mostra solo lei, scia e tappe numerate.
 * I giorni gia' letti restano in memoria di pagina; quello di oggi si
 * rilegge da solo ogni due minuti, perche' continua a crescere.
 */
function diarioCorpo(el, corpo, carta, hass, config, riga, D, col) {
  const P = (D && D.pannello) || {};
  const ent = riga.entity;
  if (!(el.__dGiorno >= 0)) el.__dGiorno = 0;
  if (!el.__dCache) el.__dCache = {};
  const giorno = el.__dGiorno;
  if (carta.modoDiario !== ent) {
    /* appena si apre il diario la mappa va pulita SUBITO: senza questo,
       gli altri restavano disegnati finche' HA non mandava un cambio */
    carta.modoDiario = ent;
    /* il giorno buono dell'ALTRA persona non vale piu': senza questo, chi
       chiudeva la tendina mentre il nuovo caricava si ritrovava la scia
       vecchia sotto la faccia nuova */
    carta.__dVivo = null;
    if (carta.ridipingi) setTimeout(carta.ridipingi, 0);
  }
  const rifai = () => ridisegnaPannello(carta);

  const nav = document.createElement('div');
  nav.className = 'diario-giorno solo';
  const quale = new Date();
  quale.setHours(12, 0, 0, 0);
  quale.setDate(quale.getDate() - giorno);
  const scritta = giorno === 0 ? (P.oggi || 'Oggi')
    : giorno === 1 ? (P.ieri || 'Ieri')
      : quale.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'numeric' });
  nav.innerHTML = '<button class="diario-fr" data-v="1">&#x2039;</button><b></b>'
    + '<button class="diario-fr" data-v="-1">&#x203A;</button>';
  nav.querySelector('b').textContent = scritta;
  nav.querySelectorAll('.diario-fr').forEach((b) => {
    const nuovo = giorno + Number(b.getAttribute('data-v'));
    if (nuovo < 0 || nuovo >= DIARIO_GIORNI) {
      b.disabled = true;
      return;
    }
    b.addEventListener('click', () => {
      el.__dGiorno = nuovo;
      el.__dScelta = null;
      el.__dConfScelta = {};
      rifai();
    });
  });
  corpo.appendChild(nav);

  /* nella chiave della memoria c'e' anche la MEZZANOTTE: su una plancia
     lasciata aperta, dopo mezzanotte "ieri" e' un altro giorno di
     calendario, e la voce vecchia deve morire da sola */
  const mezzanotte = new Date();
  mezzanotte.setHours(0, 0, 0, 0);
  /* le chiavi di ALTRE mezzanotti sono consultazioni di giorni passati:
     su una plancia sempre accesa restavano in memoria per sempre, coi
     loro array di punti GPS dentro (revisore 9/12) */
  Object.keys(el.__dCache).forEach((vecchia) => {
    if (vecchia.split('|')[2] !== String(mezzanotte.getTime())) delete el.__dCache[vecchia];
  });
  const k = ent + '|' + giorno + '|' + mezzanotte.getTime();

  /* IL CONFRONTO (2/12: "Mattia e mamma hanno fatto lo stesso tragitto e
     volevo fare un confronto"): le faccine degli altri, da accendere per
     vedere la loro giornata accanto a questa, ognuna sulla sua corsia.
     La giornata dell'altro va nella stessa dispensa del diario, cosi'
     aprire il suo non ricalcola niente. */
  if (!Array.isArray(el.__dConfronto)) el.__dConfronto = [];
  /* la voce scelta DI OGNUNO nel confronto (9/12: "selezionare il tracciato
     come il primo"): entita' -> partenza della voce toccata nel SUO elenco */
  if (!el.__dConfScelta) el.__dConfScelta = {};
  carta.__confAccesi = el.__dConfronto;   // le loro facce restano in mappa
  const altri = mappaRighe(config)
    .filter((r) => r.entity.indexOf('zone.') !== 0 && r.entity !== ent && hass.states[r.entity]);
  /* una COLONNA per ogni faccina accesa (9/12: "2 menu di fianco"): il suo
     elenco di voci accanto a quello del protagonista, con la sua scelta */
  const colonneConf = [];
  if (altri.length) {
    const rigaConf = document.createElement('div');
    rigaConf.className = 'conf-riga';
    const scritta = document.createElement('span');
    scritta.textContent = P.confronta || 'Confronta con';
    rigaConf.appendChild(scritta);
    altri.forEach((r) => {
      const stA = hass.states[r.entity];
      const nomeA = stA.attributes.friendly_name || r.entity;
      const colA = mappaColore(r.colore, carta.dentro, MAPPA_PRINCIPALE);
      const fotoA = r.foto || stA.attributes.entity_picture;
      const acceso = el.__dConfronto.indexOf(r.entity) !== -1;
      const chip = document.createElement('button');
      chip.className = 'conf-chip' + (acceso ? ' scelta' : '');
      chip.title = nomeA;
      chip.style.backgroundColor = colA;
      if (fotoA) chip.style.backgroundImage = "url('" + fotoA + "')";
      else chip.textContent = nomeA.charAt(0).toUpperCase();
      chip.addEventListener('click', () => {
        const dove = el.__dConfronto.indexOf(r.entity);
        if (dove === -1) el.__dConfronto.push(r.entity);
        else {
          el.__dConfronto.splice(dove, 1);
          delete el.__dConfScelta[r.entity];
        }
        // la faccia di chi e' nel confronto va accesa SUBITO sulla mappa,
        // prima del ridisegno delle entita'
        carta.__confAccesi = el.__dConfronto;
        rifai();
      });
      rigaConf.appendChild(chip);
      if (!acceso) return;
      const kA = r.entity + '|' + giorno + '|' + mezzanotte.getTime();
      let voceA = el.__dCache[kA];
      if (voceA && voceA.stato === 'guasto' && Date.now() - voceA.quando > 30000) voceA = null;
      if (!voceA) {
        el.__dCache[kA] = { stato: 'leggo' };
        datiDiario(hass, config, r, giorno).then((dati) => {
          el.__dCache[kA] = { stato: 'pronto', dati: dati, quando: Date.now() };
          rifai();
        }).catch((e) => {
          console.warn('[mappa-persone] confronto non letto:', e);
          el.__dCache[kA] = { stato: 'guasto', quando: Date.now() };
          rifai();
          // su una plancia ferma nessuno ridisegna: il ritentativo se lo
          // programma da solo, appena dopo i trenta secondi del guasto
          setTimeout(rifai, 31000);
        });
      } else if (voceA.stato === 'pronto') {
        if (giorno === 0 && !voceA.rileggo && Date.now() - voceA.quando > 120000) {
          // anche la giornata di OGGI dell'altro cresce: stessa rilettura
          // di nascosto del protagonista, col suo lucchetto
          voceA.rileggo = true;
          datiDiario(hass, config, r, giorno).then((dati) => {
            el.__dCache[kA] = { stato: 'pronto', dati: dati, quando: Date.now() };
            rifai();
          }).catch(() => { voceA.rileggo = false; });
        }
      }
      const vA = el.__dCache[kA];
      /* la voce scelta dell'altro deve esistere ancora (i suoi dati di
         oggi si rinnovano), come quella del protagonista */
      if (vA && vA.stato === 'pronto' && el.__dConfScelta[r.entity]
        && !vA.dati.voci.some((x) => x.tipo !== 'buco' && x.da === el.__dConfScelta[r.entity])) {
        delete el.__dConfScelta[r.entity];
      }
      colonneConf.push({
        ent: r.entity,
        nome: nomeA,
        foto: fotoA,
        col: colA,
        scosto: Number(mappaSua(r, 'scosto', MAPPA_SUE)),
        profilo: mappaSua(r, 'profilo', MAPPA_SUE),
        stato: vA ? vA.stato : 'leggo',
        dati: vA && vA.stato === 'pronto' ? vA.dati : null,
        scelta: el.__dConfScelta[r.entity] || null,
      });
    });
    corpo.appendChild(rigaConf);
  }
  /* al disegno sulla mappa vanno solo le giornate gia' lette */
  const confronti = colonneConf
    .filter((c) => c.stato === 'pronto' && c.dati)
    .map((c) => ({ dati: c.dati, col: c.col, scosto: c.scosto, scelta: c.scelta }));
  let voce = el.__dCache[k];
  // un guasto non e' per sempre: dopo mezzo minuto si riprova
  if (voce && voce.stato === 'guasto' && Date.now() - voce.quando > 30000) voce = null;
  if (!voce) {
    voce = { stato: 'leggo' };
    el.__dCache[k] = voce;
    datiDiario(hass, config, riga, giorno).then((dati) => {
      el.__dCache[k] = { stato: 'pronto', dati: dati, quando: Date.now() };
      rifai();
    }).catch((e) => {
      console.warn('[mappa-persone] diario non letto:', e);
      el.__dCache[k] = { stato: 'guasto', quando: Date.now() };
      rifai();
    });
  } else if (voce.stato === 'pronto' && giorno === 0 && !voce.rileggo
    && Date.now() - voce.quando > 120000) {
    /* il giorno di oggi continua a crescere: si rilegge di nascosto e si
       scambia solo quando il nuovo e' pronto. `rileggo` e' il lucchetto:
       senza, una lettura lenta ne faceva partire un'altra a ogni respiro */
    voce.rileggo = true;
    datiDiario(hass, config, riga, giorno).then((dati) => {
      el.__dCache[k] = { stato: 'pronto', dati: dati, quando: Date.now() };
      rifai();
    }).catch(() => { voce.rileggo = false; });
  }

  /* L'ELENCO, UNO PER COLONNA (9/12: "si dovrebbe aprire anche per la
     seconda persona il menu... quindi 2 menu di fianco"): la colonna del
     protagonista e una per ogni faccina accesa, ognuna col suo elenco e la
     sua voce scelta. Su uno schermo stretto le colonne si impilano da sole
     (flex-wrap nel CSS), cosi' sui telefoni restano leggibili. */
  const faCapo = (nome, colC, foto) => {
    const capo = document.createElement('div');
    capo.className = 'diario-col-capo';
    const faccia = document.createElement('span');
    faccia.className = 'col-faccia';
    faccia.style.backgroundColor = colC;
    if (foto) faccia.style.backgroundImage = "url('" + foto + "')";
    else faccia.textContent = (nome || '?').charAt(0).toUpperCase();
    const chi = document.createElement('b');
    chi.textContent = nome;
    capo.appendChild(faccia);
    capo.appendChild(chi);
    return capo;
  };
  const faNota = (testo) => {
    const n = document.createElement('div');
    n.className = 'diario-voci';
    n.innerHTML = '<div class="diario-nota">' + mappaSalta(testo) + '</div>';
    return n;
  };
  /* le voci di UNA giornata: `prendi` dice qual e' la voce scelta, `tocca`
     riceve il tocco. Il protagonista e le colonne del confronto riusano
     lo stesso disegno, ognuno col suo colore e il suo mezzo. */
  const faVoci = (dd, colV, profilo, prendi, tocca) => {
    const vl = document.createElement('div');
    vl.className = 'diario-voci';
    dd.voci.forEach((v) => {
      const rv = document.createElement('div');
      rv.className = 'diario-voce ' + v.tipo;
      if (v.tipo !== 'buco' && v.da === prendi()) {
        rv.classList.add('scelta');
        rv.style.boxShadow = 'inset 0 0 0 1.5px ' + colV;
      }
      const quando = mappaOra(v.da) + ' – ' + mappaOra(v.a);
      if (v.tipo === 'sosta') {
        rv.innerHTML = '<span class="diario-palla">' + mappaSalta(v.segno) + '</span>'
          + '<div><div class="quando">' + quando + '</div>'
          + '<div class="cosa"><b>' + mappaSalta(v.nome || P.sosta || 'Sosta') + '</b>'
          + ' &middot; ' + durata(v.da, v.a) + '</div></div>';
      } else if (v.tipo === 'viaggio') {
        rv.innerHTML = '<span class="diario-palla mezzo" style="color:' + colV + '">'
          + '<ha-icon icon="' + iconaMezzo(profilo) + '"></ha-icon></span>'
          + '<div><div class="quando">' + quando + '</div>'
          + '<div class="cosa">' + mappaSalta(P.viaggio || 'Viaggio')
          + ' &middot; ' + durata(v.da, v.a) + ' &middot; ' + kmScritti(v.km) + '</div></div>';
      } else {
        rv.innerHTML = '<span class="diario-palla muto"><ha-icon icon="mdi:cellphone-off"></ha-icon></span>'
          + '<div><div class="quando">' + quando + '</div>'
          + '<div class="cosa">' + mappaSalta(P.muto || 'Telefono muto')
          + ' &middot; ' + durata(v.da, v.a) + '</div></div>';
      }
      /* IL TOCCO ACCENDE LA VOCE DA SOLA: un viaggio resta l'unico pieno
         (gli altri diventano un'ombra) e mostra i suoi puntini GPS; una
         sosta mostra i suoi puntini e la mappa le va addosso. Un secondo
         tocco spegne e riaccende la giornata intera. */
      if (v.tipo !== 'buco') rv.addEventListener('click', () => tocca(v));
      vl.appendChild(rv);
    });
    if (dd.totale) {
      const t = dd.totale;
      const f = document.createElement('div');
      f.className = 'diario-totale';
      f.textContent = kmScritti(t.km) + ' · ' + t.minuti + ' min ' + (P.inViaggio || 'in viaggio')
        + ' · ' + (P.soste ? P.soste(t.soste) : t.soste + ' soste');
      vl.appendChild(f);
    }
    return vl;
  };

  const colonne = document.createElement('div');
  colonne.className = 'diario-colonne';
  const colProta = document.createElement('div');
  colProta.className = 'diario-col';
  if (colonneConf.length) {
    /* con due o piu' menu ogni colonna dice DI CHI e' (9/12): faccia e nome
       in testa, se no andata e ritorno di due persone si confondono */
    const stP = hass.states[ent];
    colProta.appendChild(faCapo(
      (stP && stP.attributes.friendly_name) || ent, col,
      riga.foto || (stP && stP.attributes.entity_picture)));
  }
  if (voce.stato === 'leggo') {
    colProta.appendChild(faNota(P.leggo || 'Leggo il giorno...'));
  } else if (voce.stato === 'guasto') {
    colProta.appendChild(faNota(P.nonLetto || 'Storico non letto'));
  } else if (!voce.dati.voci.length) {
    /* solo se c'e' davvero qualcosa da togliere: chiamata a ogni respiro
       di HA, azzerava anche la firma dei confronti e le loro corsie si
       smontavano e rimontavano di continuo (revisore 9/12) */
    if (carta.__diarioStrato) pulisciDiario(carta);
    colProta.appendChild(faNota(P.fermoTutto || 'Nessun movimento'));
  } else {
    // la voce scelta deve esistere ancora (i dati di oggi si rinnovano)
    if (el.__dScelta && !voce.dati.voci.some((v) => v.tipo !== 'buco' && v.da === el.__dScelta)) {
      el.__dScelta = null;
    }
    disegnaDiario(carta, voce.dati, col, el.__dScelta,
      Number(mappaSua(riga, 'scosto', MAPPA_SUE)), D);
    colProta.appendChild(faVoci(voce.dati, col, mappaSua(riga, 'profilo', MAPPA_SUE),
      () => el.__dScelta,
      (v) => {
        if (el.__dScelta === v.da) {
          el.__dScelta = null;
          inquadraDiario(carta);
        } else {
          el.__dScelta = v.da;
          centraDiario(carta, v);
        }
        rifai();
      }));
  }
  colonne.appendChild(colProta);
  colonneConf.forEach((c) => {
    const colonna = document.createElement('div');
    colonna.className = 'diario-col';
    colonna.appendChild(faCapo(c.nome, c.col, c.foto));
    if (c.stato === 'leggo') colonna.appendChild(faNota(P.leggo || 'Leggo il giorno...'));
    else if (c.stato === 'guasto') colonna.appendChild(faNota(P.nonLetto || 'Storico non letto'));
    else if (!c.dati.voci.length) colonna.appendChild(faNota(P.fermoTutto || 'Nessun movimento'));
    else {
      colonna.appendChild(faVoci(c.dati, c.col, c.profilo,
        () => el.__dConfScelta[c.ent],
        (v) => {
          if (el.__dConfScelta[c.ent] === v.da) {
            delete el.__dConfScelta[c.ent];
            inquadraDiario(carta);
          } else {
            el.__dConfScelta[c.ent] = v.da;
            centraDiario(carta, v);
          }
          rifai();
        }));
    }
    colonne.appendChild(colonna);
  });
  /* il pannello si allarga solo quando i menu sono due o piu' */
  el.classList.toggle('doppio', colonneConf.length > 0);
  corpo.appendChild(colonne);
  /* il confronto si disegna DOPO il diario, per ultimo: disegnato prima,
     la pulizia dentro disegnaDiario lo cancellava a ogni zoom o tocco
     (trovato dal revisore il 2/12) */
  const mioScosto = Number(mappaSua(riga, 'scosto', MAPPA_SUE));
  /* l'ultimo giro buono si mette da parte: e' quello che `tieniDiario`
     ridisegna quando la tendina si chiude o si torna all'elenco */
  if (voce.stato === 'pronto') {
    carta.__dVivo = {
      dati: voce.dati.voci.length ? voce.dati : null,
      col: col,
      scelta: el.__dScelta,
      scosto: mioScosto,
      confronti: confronti,
    };
  }
  disegnaConfronti(carta, confronti, mioScosto, D);
}

export function disegnaPannello(carta, hass, config, D) {
  const dentro = carta.dentro;
  const P = (D && D.pannello) || {};
  // gli argomenti freschi, per chi ridisegna da un listener nato tempo fa
  carta.__pannArgs = [carta, hass, config, D];
  let el = dentro.querySelector(':scope > .pannello');
  let bottone = dentro.querySelector(':scope > .pannello-apri');

  /* FUORI DAL DIARIO si esce SOLO da qui, cioe' dalla casetta sulla mappa
     o dal pannello spento del tutto: la mappa torna di tutti e si riquadra
     sul vivo. Chiudere la tendina o tornare all'elenco NON passa piu' di
     qua (2/12, Gabriele: "chiudo la tendina e la mappa rimane"). */
  const chiudiDiario = () => {
    if (!carta.modoDiario) return;
    carta.modoDiario = null;
    carta.__confAccesi = null;
    carta.__dVivo = null;
    pulisciDiario(carta);
    /* dimenticare il giorno inquadrato: rientrando nel diario la mappa
       deve riquadrarlo (e rimettere `mosso`), se no restava appesa al
       vivo. NON sta in pulisciDiario: li' scatterebbe a ogni zoom. */
    carta.__diarioBase = '';
    carta.mosso = false;
    carta.inquadra();
    /* le persone nascoste dal diario devono RICOMPARIRE SUBITO, non al
       prossimo cambio di stato di HA: si ridisegna tutto, ma fuori da
       questo giro (siamo in mezzo alla costruzione del pannello). Non
       rigira in tondo: al secondo passaggio modoDiario e' gia' null. */
    if (carta.ridipingi) setTimeout(carta.ridipingi, 0);
  };

  /* IL DIARIO CHE RESTA (2/12: "deve ricordare l'ultima entita' che ho
     selezionato"): a tendina chiusa, o tornati all'elenco, la giornata
     dell'ultima persona aperta resta disegnata. Qui la si RIDISEGNA con
     l'ultimo giro buono, perche' le corsie sono in pixel e a ogni zoom
     vanno rifatte - e a pannello chiuso non c'e' nessun diarioCorpo a
     farlo. Con la stessa firma non costa niente. */
  const tieniDiario = () => {
    const v = carta.__dVivo;
    if (!carta.modoDiario || !v) return;
    if (v.dati) disegnaDiario(carta, v.dati, v.col, v.scelta, v.scosto, D);
    disegnaConfronti(carta, v.confronti, v.scosto, D);
  };

  /* il tocco sulla casetta: via il diario, la mappa torna di tutti e il
     pannello, se e' aperto su una persona, torna all'elenco */
  carta.aCasa = () => {
    const ap = dentro.querySelector(':scope > .pannello');
    if (ap) ap.__vista = null;
    chiudiDiario();
  };
  if (carta.mostraCasa) carta.mostraCasa(!!carta.modoDiario);

  if (config.pannello === false) {
    if (el) el.remove();
    if (bottone) bottone.remove();
    carta.apriDettaglio = null;   // il tocco sulla faccia torna al cartellino
    chiudiDiario();
    return;
  }

  /* IL TOCCO SULLA FACCIA (chiesto da Gabriele il 22/11): niente piu'
     cartellino sulla mappa, si apre il dettaglio QUI nel pannello. Se il
     pannello era nascosto si riapre da solo: un primo giro lo ricrea, il
     secondo ci mette dentro la persona. `sotto` sceglie la sotto-linguetta:
     dalla mappa si arriva su INFO (18/12: "quando clicco sulla entita' mi
     dovrebbe dare le info mini mappa"), dall'elenco si resta sul diario. */
  carta.apriDettaglio = (ent, sotto) => {
    ricorda(false);
    disegnaPannello(carta, hass, config, D);
    const aperto = dentro.querySelector(':scope > .pannello');
    if (!aperto) return;
    aperto.__tab = 'persone';
    if (aperto.__vista !== ent) {
      aperto.__dGiorno = 0;
      aperto.__dScelta = null;
      aperto.__dConfronto = null;
      aperto.__dConfScelta = null;
    }
    aperto.__vista = ent;
    aperto.__sotto = sotto || 'diario';
    disegnaPannello(carta, hass, config, D);
  };

  if (chiuso()) {
    tieniDiario();
    if (el) el.remove();
    if (!bottone) {
      bottone = document.createElement('button');
      bottone.className = 'pannello-apri';
      bottone.title = P.apri || 'Apri il pannello';
      bottone.addEventListener('click', () => {
        ricorda(false);
        ridisegnaPannello(carta);
      });
      if (carta.L && carta.L.DomEvent) carta.L.DomEvent.disableClickPropagation(bottone);
      dentro.appendChild(bottone);
    }
    return;
  }
  if (bottone) bottone.remove();

  if (!el) {
    el = document.createElement('div');
    el.className = 'pannello';
    el.__tab = 'persone';
    el.innerHTML =
      '<div class="pannello-maniglia"><span></span></div>'
      + '<div class="pannello-linguette">'
      + '<button class="linguetta" data-t="persone"></button>'
      + '<button class="linguetta" data-t="zone"></button>'
      + '<button class="pannello-chiudi">&#x2039;</button>'
      + '</div><div class="pannello-corpo"></div>';
    el.querySelectorAll('.linguetta').forEach((b) => b.addEventListener('click', () => {
      el.__tab = b.getAttribute('data-t');
      el.__vista = null;
      ridisegnaPannello(carta);
    }));
    el.querySelector('.pannello-chiudi').addEventListener('click', () => {
      ricorda(true);
      ridisegnaPannello(carta);
    });
    /* LA MANIGLIA (1/12, dal Fold: "non ridimensiona bene"): sui telefoni
       il pannello e' un FOGLIO DAL BASSO a tutta larghezza con TRE gradini:
       giu' (resta solo il trattino, mappa tutta libera - chiesto 1/12:
       "clicchi nel trattino e si riduce fino in basso"), normale, alto.
       Il tocco secco va giu' e torna su; il trascinamento sale o scende di
       un gradino nel suo verso. Sul PC la maniglia non si vede. */
    const maniglia = el.querySelector('.pannello-maniglia');
    const foglio = () => {
      el.classList.toggle('alto', el.__foglio === 'alto');
      el.classList.toggle('giu', el.__foglio === 'giu');
    };
    /* E IL FOGLIO SEGUE IL DITO (1/12: "non deve andare a scatti"):
       durante il trascinamento l'altezza e' quella del dito, senza
       animazione; al rilascio si aggancia al gradino piu' vicino, e li'
       l'animazione torna. Il tocco secco resta l'altalena giu'/su. */
    let tiro = null;        // dove il dito ha cominciato
    let base = 0;           // quanto era alto il foglio in quel momento
    let trascino = false;   // ci si e' mossi davvero, non e' un tocco
    maniglia.addEventListener('pointerdown', (ev) => {
      tiro = ev.clientY;
      base = el.getBoundingClientRect().height;
      trascino = false;
      ev.preventDefault();
      // senza, il dito che trascina esce dalla maniglia e il rilascio si perde
      try { maniglia.setPointerCapture(ev.pointerId); } catch (e) { /* pazienza */ }
    });
    maniglia.addEventListener('pointermove', (ev) => {
      if (tiro === null) return;
      const corsa = tiro - ev.clientY;
      if (!trascino) {
        if (Math.abs(corsa) < 6) return;   // e' ancora un tocco
        trascino = true;
        // le classi mollano la presa: comanda il dito
        el.classList.remove('giu');
        el.classList.remove('alto');
      }
      const quadro = carta.dentro.clientHeight || window.innerHeight;
      const altezza = Math.max(40, Math.min(quadro * 0.78, base + corsa));
      el.style.transition = 'none';
      el.style.maxHeight = altezza + 'px';
    });
    maniglia.addEventListener('pointerup', (ev) => {
      if (tiro === null) return;
      const corsa = tiro - ev.clientY;
      tiro = null;
      el.style.transition = '';
      if (!trascino) {
        el.__foglio = el.__foglio === 'giu' ? 'normale' : 'giu';
        el.style.maxHeight = '';
        foglio();
        return;
      }
      // mollato: ci si aggancia al gradino piu' vicino a dove sta il dito
      const quadro = carta.dentro.clientHeight || window.innerHeight;
      const altezza = Math.max(40, Math.min(quadro * 0.78, base + corsa));
      el.__foglio = altezza < 90 ? 'giu' : (altezza > quadro * 0.55 ? 'alto' : 'normale');
      el.style.maxHeight = '';
      foglio();
    });
    maniglia.addEventListener('pointercancel', () => {
      tiro = null;
      el.style.transition = '';
      el.style.maxHeight = '';
      foglio();
    });
    /* i tocchi sul pannello non devono trascinare o ingrandire la mappa */
    if (carta.L && carta.L.DomEvent) {
      carta.L.DomEvent.disableClickPropagation(el);
      carta.L.DomEvent.disableScrollPropagation(el);
    }
    dentro.appendChild(el);
  }

  const linguette = el.querySelectorAll('.linguetta');
  linguette[0].textContent = P.persone || 'Persone';
  linguette[1].textContent = P.zone || 'Zone';
  linguette.forEach((b) => {
    b.classList.toggle('scelta', b.getAttribute('data-t') === el.__tab);
  });
  el.classList.toggle('largo', !!el.__vista && el.__tab === 'persone');
  /* la larghezza doppia e' solo della pagina Diario: fuori di li' (elenco,
     zone, Info) si torna normali; dentro, la rimette diarioCorpo */
  if (el.__tab !== 'persone' || !el.__vista || el.__sotto === 'info') el.classList.remove('doppio');
  el.classList.toggle('alto', el.__foglio === 'alto');
  el.classList.toggle('giu', el.__foglio === 'giu');
  /* fuori dalla pagina Diario (elenco, zone, Info) il diario NON si spegne
     piu': resta sulla mappa, ridisegnato qui, finche' la casetta non lo
     toglie (2/12: "apro la tendina, clicco mamma, chiudo: la mappa rimane") */
  if (el.__tab !== 'persone' || !el.__vista || el.__sotto === 'info') tieniDiario();
  el.querySelector('.pannello-chiudi').title = P.chiudi || 'Nascondi il pannello';

  const corpo = el.querySelector('.pannello-corpo');
  corpo.innerHTML = '';
  const righe = mappaRighe(config);

  /* il dettaglio di una persona: prende tutto il pannello, le linguette
     spariscono e si torna con la freccetta. Se la persona nel frattempo e'
     sparita dalla configurazione, si torna all'elenco da soli. */
  const testa = el.querySelector('.pannello-linguette');
  if (el.__tab === 'persone' && el.__vista) {
    const riga = righe.find((r) => r.entity === el.__vista);
    if (riga && hass.states[riga.entity]) {
      testa.style.display = 'none';
      vistaPersona(el, corpo, carta, hass, config, riga, D);
      return;
    }
    el.__vista = null;
  }
  testa.style.display = '';

  if (el.__tab === 'persone') {
    righe.forEach((riga) => {
      const ent = riga.entity;
      if (ent.indexOf('zone.') === 0) return;
      const st = hass.states[ent];
      if (!st) return;
      const lat = Number(st.attributes.latitude);
      const lon = Number(st.attributes.longitude);
      const nome = st.attributes.friendly_name || ent;
      const col = mappaColore(riga.colore, carta.dentro, MAPPA_PRINCIPALE);
      const foto = riga.foto || st.attributes.entity_picture;
      const dove = st.state === 'home' ? (D.cart && D.cart.aCasa) || 'A casa'
        : st.state === 'not_home' ? (D.cart && D.cart.fuori) || 'Fuori'
          : st.state;
      const r = document.createElement('div');
      r.className = 'pannello-riga';
      r.innerHTML =
        '<div class="ritrattino" style="background-color:' + col + ';border-color:' + col + ';'
        + (foto ? "background-image:url('" + foto + "')" : '') + '">'
        + (foto ? '' : mappaSalta(nome.charAt(0).toUpperCase())) + '</div>'
        + '<div class="dicitura"><b>' + mappaSalta(nome) + '</b>'
        + '<span>' + mappaSalta(dove) + ' &middot; ' + daQuanto(st.last_changed, D) + '</span></div>';
      /* il tocco apre il dettaglio QUI DENTRO, non piu' il cartellino sulla
         mappa; la mappa si sposta comunque sulla persona, senza ingrandire */
      r.addEventListener('click', () => {
        if (el.__vista !== ent) {
          el.__dGiorno = 0;
          el.__dScelta = null;
          el.__dConfronto = null;
          el.__dConfScelta = null;
        }
        el.__vista = ent;
        el.__sotto = 'diario';
        if (!isNaN(lat) && !isNaN(lon)) carta.mappa.panTo([lat, lon]);
        ridisegnaPannello(carta);
      });
      corpo.appendChild(r);
    });
    return;
  }

  // le zone: quelle scelte nella scheda, con quante persone dentro adesso
  righe.forEach((riga) => {
    const ent = riga.entity;
    if (ent.indexOf('zone.') !== 0) return;
    const st = hass.states[ent];
    if (!st) return;
    const lat = Number(st.attributes.latitude);
    const lon = Number(st.attributes.longitude);
    const nome = riga.nome || st.attributes.friendly_name || ent;
    const colz = mappaColore(riga.colore, carta.dentro, MAPPA_ZONA_SPENTA);
    const quanti = (st.attributes.persons || []).length;
    const scritta = quanti === 0
      ? (P.nessuno || 'Nessuno qui')
      : (P.persona ? P.persona(quanti) : quanti + ' persone');
    const r = document.createElement('div');
    r.className = 'pannello-riga';
    r.innerHTML =
      '<div class="ritrattino" style="background-color:' + colz + ';'
      + (riga.foto ? "background-image:url('" + riga.foto + "')" : '') + '">'
      + (riga.foto ? '' : mappaSalta(nome.charAt(0).toUpperCase())) + '</div>'
      + '<div class="dicitura"><b>' + mappaSalta(nome) + '</b>'
      + '<span>' + mappaSalta(scritta) + '</span></div>';
    if (!isNaN(lat) && !isNaN(lon)) {
      r.addEventListener('click', () => {
        carta.mappa.setView([lat, lon], Math.max(carta.mappa.getZoom(), 15));
      });
    }
    corpo.appendChild(r);
  });
}
