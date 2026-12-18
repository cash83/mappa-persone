import { MAPPA_ICONA_CASA, MAPPA_ICONA_CENTRA, MAPPA_ICONA_PUNTO, MAPPA_ICONA_SLEGA, MAPPA_ICONA_STRATI } from './costanti.js?v=3.3.135';

/**
 * Il vestito della scheda. Va messo NELLO shadow DOM insieme a quello di
 * Leaflet: il CSS di document.head non attraversa lo shadow, e senza il suo
 * foglio i tasselli restano in position:static, cioe' mappa vuota.
 */
export const MAPPA_STILE = `
  :host { display: block; height: 100%; min-height: 400px; }
  ha-card {
    height: 100%;
    min-height: 400px;
    overflow: hidden;
    padding: 0;
  }
  .carta { width: 100%; height: 100%; min-height: 400px; }

  /* la punta del senso di marcia: un triangolino fatto coi bordi, cosi' non
     serve nessuna immagine e prende il colore della persona */
  .freccia { width: 20px; height: 20px; }
  .freccia svg { width: 20px; height: 20px; display: block; }
  .freccia path {
    fill: #fff;
    stroke: rgba(0, 0, 0, .75);
    stroke-width: 1.4;
    stroke-linejoin: round;
    filter: drop-shadow(0 1px 1.5px rgba(0, 0, 0, .45));
  }

  /* il nome della zona: scritto DENTRO il suo cerchio, senza riquadro */
  .leaflet-tooltip.nome-zona {
    /* Il riquadro di Leaflet sparisce: la pillola scura e' la SCRITTA STESSA
       (vedi .pillola), cosi' si stringe e si allarga insieme al testo. Tenendo
       il fondo qui, con la misura fissa, sulle zone piccole la pillola restava
       larga uguale e usciva dal cerchio. */
    background: none;
    border: none;
    box-shadow: none;
    text-shadow: none;
    padding: 0;
    white-space: nowrap;
  }

  .leaflet-tooltip.nome-zona .pillola {
    display: inline-block;
    background: rgba(0, 0, 0, .72);
    border-radius: 999px;
    /* misurati in em: crescono e calano insieme al corpo della scritta */
    padding: .24em .85em;
    color: #fff;
    font-family: var(--paper-font-body1_-_font-family, sans-serif);
    font-weight: 700;
    line-height: 1.25;
  }
  .leaflet-tooltip.nome-zona::before { display: none; }

  /* la foto di una zona: filo bianco sottile, non l'anello grosso e colorato
     delle persone - li' il colore serve a dire di chi e' la scia, qui no */
  .segno.segno-foto {
    /* il colore lo mette chi disegna: bianco se non se n'e' scelto uno */
    border: 2px solid rgba(255, 255, 255, .95);
    box-shadow: 0 1px 6px rgba(0, 0, 0, .45);
  }

  /* la zona senza foto: solo la sua icona, nel colore della zona */
  .segno-zona {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    font: 700 18px/1 var(--paper-font-body1_-_font-family, sans-serif);
    filter: drop-shadow(0 1px 2px rgba(255, 255, 255, .9));
  }
  /* toccando una scia il browser le disegna intorno il suo riquadro di
     selezione, che sulla mappa sembra un rettangolo comparso dal nulla */
  .leaflet-interactive:focus,
  .leaflet-container svg path:focus { outline: none; }

  /* I TASTI DELLA MAPPA vestono di scuro traslucido con le icone bianche,
     come sull'app HAWatch dell'orologio (18/12: prima la minimappa, poi
     "anche questi devi modificare" per quelli della mappa grande): valgono
     per TUTTE le barre di Leaflet della scheda - ingrandimento, mirino,
     pallini dei gruppi, casetta, e i tasti della minimappa. */
  .leaflet-bar {
    border: none;
    box-shadow: 0 1px 4px rgba(0, 0, 0, .4);
  }
  .leaflet-bar a {
    background: rgba(28, 28, 28, .78);
    color: #fff;
    border-bottom: 1px solid rgba(255, 255, 255, .14);
  }
  .leaflet-bar a:last-child { border-bottom: none; }
  .leaflet-bar a:hover { background: rgba(58, 58, 58, .9); }
  .leaflet-bar a.leaflet-disabled {
    background: rgba(28, 28, 28, .55);
    color: rgba(255, 255, 255, .35);
  }

  /* il tasto degli sfondi, in alto a destra: chiuso e' scuro come gli
     altri; aperto resta un foglietto del colore della scheda, che
     l'elenco degli sfondi si deve leggere in tutti i temi */
  .leaflet-control-layers {
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color, #212121);
    border: none;
    border-radius: 8px;
    box-shadow: 0 2px 6px rgba(0, 0, 0, .35);
  }
  .leaflet-control-layers:not(.leaflet-control-layers-expanded) {
    background: rgba(28, 28, 28, .78);
  }
  .leaflet-control-layers:not(.leaflet-control-layers-expanded) .leaflet-control-layers-toggle::after {
    background-color: #fff;
  }
  /* Il tasto va centrato con flex, non con un margine: Leaflet, quando il
     browser dice di avere il tocco, aggiunge la classe leaflet-touch e porta
     il tasto da 36 a 44 pixel. Con un margine fisso l'icona restava schiacciata
     in alto a sinistra. Le due regole insieme perche' quella col tocco vince. */
  .leaflet-control-layers-toggle,
  .leaflet-touch .leaflet-control-layers-toggle {
    width: 40px;
    height: 40px;
    background-image: none !important;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .leaflet-control-layers-toggle::after {
    content: '';
    display: block;
    width: 22px;
    height: 22px;
    margin: 0;
    background-color: var(--primary-text-color, #212121);
    -webkit-mask-image: ${MAPPA_ICONA_STRATI};
    mask-image: ${MAPPA_ICONA_STRATI};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }
  .leaflet-control-layers-expanded {
    padding: 8px 12px 8px 8px;
    font: 400 14px/1.6 var(--paper-font-body1_-_font-family, sans-serif);
  }
  .leaflet-control-layers-expanded .leaflet-control-layers-toggle { display: none; }
  .leaflet-control-layers-selector { margin-right: 6px; accent-color: var(--primary-color, #2196f3); }

  /* l'interruttore dei gruppi, gemello del mirino: tre pallini; acceso si
     colora del colore principale, cosi' si vede che i gruppi sono sciolti */
  .mappa-slega { margin-top: 8px !important; }
  .mappa-slega a {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mappa-slega a::after {
    content: '';
    display: block;
    width: 18px;
    height: 18px;
    background-color: currentColor;
    -webkit-mask-image: ${MAPPA_ICONA_SLEGA};
    mask-image: ${MAPPA_ICONA_SLEGA};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
  }
  .mappa-slega.acceso a { color: var(--primary-color, #2196f3); }

  /* la casetta: compare sotto gli altri tasti solo col diario acceso, e
     lo spegne ridando la mappa di tutti (2/12: "clicco home che manca") */
  .mappa-casa { margin-top: 8px !important; }
  .mappa-casa a {
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--primary-color, #2196f3);
  }
  .mappa-casa a::after {
    content: '';
    display: block;
    width: 18px;
    height: 18px;
    background-color: currentColor;
    -webkit-mask-image: ${MAPPA_ICONA_CASA};
    mask-image: ${MAPPA_ICONA_CASA};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
  }

  /* IL PANNELLO delle persone e delle zone, come la mappa di HA 2026:
     galleggia in alto a destra del tasto +, fondo scheda, due linguette. */
  .pannello {
    position: absolute;
    top: 10px;
    left: 56px;
    z-index: 900;
    width: 232px;
    max-width: calc(100% - 68px);
    max-height: calc(100% - 20px);
    display: flex;
    flex-direction: column;
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color, #212121);
    border-radius: 14px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, .4);
    font: 400 13px/1.3 var(--paper-font-body1_-_font-family, sans-serif);
    overflow: hidden;
  }
  .pannello-linguette {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 8px 4px;
  }
  .pannello .linguetta {
    flex: 1;
    border: 0;
    padding: 6px 0;
    border-radius: 999px;
    background: transparent;
    color: var(--secondary-text-color, #727272);
    font: 700 12px/1 var(--paper-font-body1_-_font-family, sans-serif);
    cursor: pointer;
  }
  .pannello .linguetta.scelta {
    background: var(--secondary-background-color, #e5e5e5);
    color: var(--primary-text-color, #212121);
  }
  .pannello-chiudi {
    border: 0;
    background: transparent;
    color: var(--secondary-text-color, #727272);
    font: 700 16px/1 sans-serif;
    cursor: pointer;
    padding: 4px 8px;
  }
  .pannello-corpo { overflow-y: auto; padding: 4px 8px 8px; }
  .pannello.largo { width: 300px; }

  /* SUI TELEFONI IL PANNELLO SI STRINGE (1/12, dal Fold: "non ridimensiona
     bene"): sullo schermo stretto copriva mezza mappa. Piu' snello, scritte
     un filo piu' piccole, e mai oltre la mappa meno il bordo. */
  @media (max-width: 820px) {
    .pannello { left: 50px; top: 8px; width: 210px; }
    .pannello.largo { width: 264px; }
    .pannello-corpo { padding: 2px 6px 6px; }
    .pannello-capo .ritrattino { width: 38px; height: 38px; }
    .diario-voce { padding: 6px 8px; gap: 7px; }
    .diario-voce .cosa { font-size: 12px; }
  }
  /* E SOTTO I 600 DIVENTA UN FOGLIO DAL BASSO (1/12, approvato da
     Gabriele): tutta larghezza, angoli tondi sopra, la mappa libera sopra
     di lui. Ridotto arriva al 42 per cento dello schermo, tirato su col
     dito al 78. La maniglia e' il manico: si vede solo qui. */
  .pannello-maniglia { display: none; }
  @media (max-width: 600px) {
    .pannello, .pannello.largo {
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      max-width: none;
      max-height: 42%;
      border-radius: 16px 16px 0 0;
      transition: max-height .25s ease;
    }
    .pannello.alto { max-height: 78%; }
    /* giu': resta il trattino solo, la mappa e' tutta libera. Quaranta
       pixel, non ventidue: sul Fold "cliccare cosi' e' troppo ristretta" */
    .pannello.giu { max-height: 40px; overflow: hidden; }
    .pannello.giu .pannello-maniglia { padding: 15px 0 21px; }
    .pannello-maniglia {
      display: block;
      flex: none;
      padding: 7px 0 3px;
      cursor: grab;
      touch-action: none;
    }
    .pannello-maniglia span {
      display: block;
      width: 38px;
      height: 4px;
      margin: 0 auto;
      border-radius: 2px;
      background: rgba(127, 127, 127, .55);
    }
  }

  /* IL DIARIO: la testata con le facce e il giorno, poi le voci in colonna.
     I fondi sono veli traslucidi come nel dettaglio: i colori del tema qui
     si confondevano col fondo del pannello. */
  .diario-giorno {
    display: flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
  }
  .diario-giorno.solo {
    margin: 0 auto 8px;
    justify-content: center;
  }

  /* le due sotto-linguette della pagina persona: Diario e Info */
  .sotto-linguette {
    display: flex;
    gap: 6px;
    padding: 2px 0 8px;
  }
  .sotto-linguette button {
    flex: 1;
    border: 0;
    padding: 5px 0;
    border-radius: 999px;
    background: rgba(127, 127, 127, .14);
    color: var(--secondary-text-color, #727272);
    font: 700 11.5px/1 var(--paper-font-body1_-_font-family, sans-serif);
    cursor: pointer;
  }
  .sotto-linguette button.scelta {
    background: rgba(127, 127, 127, .3);
    color: var(--primary-text-color, #212121);
  }
  .diario-giorno b {
    font-size: 12px;
    font-weight: 500;
  }
  .diario-fr {
    border: 0;
    background: transparent;
    color: var(--primary-text-color, #212121);
    font: 700 15px/1 sans-serif;
    cursor: pointer;
    padding: 2px 6px;
  }
  .diario-fr:disabled { opacity: .25; cursor: default; }
  /* il confronto: le faccine degli altri, spente a mezza luce */
  .conf-riga {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 8px 9px;
  }
  .conf-riga > span {
    font-size: 11px;
    color: var(--secondary-text-color, #727272);
    margin-right: 2px;
  }
  .conf-chip {
    width: 26px;
    height: 26px;
    flex: none;
    border-radius: 50%;
    border: 2px solid transparent;
    padding: 0;
    cursor: pointer;
    background-color: #888;
    background-size: cover;
    background-position: center;
    color: #fff;
    font: 500 12px/22px Roboto, sans-serif;
    opacity: .35;
  }
  .conf-chip.scelta {
    opacity: 1;
    border-color: var(--primary-text-color, #fff);
  }

  .diario-voci {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .diario-voce {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 7px 9px;
    border-radius: 11px;
    background: rgba(127, 127, 127, .14);
    cursor: pointer;
    min-width: 0;
  }
  .diario-voce.viaggio { background: rgba(127, 127, 127, .08); }
  .diario-voce.scelta { background: rgba(127, 127, 127, .24); }
  .diario-voce.buco {
    background: rgba(240, 160, 40, .12);
    cursor: default;
  }
  .diario-voce .quando {
    font-size: 11px;
    color: var(--secondary-text-color, #727272);
  }
  .diario-voce .cosa {
    font-size: 12.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .diario-voce .cosa b { font-weight: 500; }
  .diario-voce > div { min-width: 0; }
  .diario-voce ha-icon {
    --mdc-icon-size: 16px;
    vertical-align: -3px;
  }
  .diario-palla {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: #1d9e75;
    color: #fff;
    text-align: center;
    font: 600 11px/22px Roboto, sans-serif;
  }
  .diario-palla.mezzo, .diario-palla.muto {
    background: transparent;
    font-size: 0;
  }
  .diario-palla.muto { color: #efa027; }
  .diario-nota {
    padding: 14px 6px;
    text-align: center;
    font-size: 12px;
    color: var(--secondary-text-color, #727272);
  }
  .diario-totale {
    margin-top: 2px;
    padding: 7px 4px 2px;
    border-top: 1px solid rgba(127, 127, 127, .25);
    font-size: 11.5px;
    color: var(--secondary-text-color, #727272);
    text-align: center;
  }

  /* DUE O PIU' MENU DI FIANCO (9/12: "si dovrebbe aprire anche per la
     seconda persona il menu... 2 menu di fianco, ma tieni in considerazione
     che si deve adattare anche ai cellulari"): le colonne stanno affiancate
     finche' c'e' posto, poi si impilano da sole. Sotto i 600 il pannello
     resta il foglio dal basso a tutta larghezza, e li' le colonne vanno
     una sopra l'altra sui telefoni stretti, di fianco sui pieghevoli. */
  .diario-colonne {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-start;
  }
  .diario-colonne .diario-col {
    flex: 1 1 200px;
    min-width: 0;
  }
  .diario-col-capo {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 2px 6px;
  }
  .diario-col-capo .col-faccia {
    flex: none;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background-color: #888;
    background-size: cover;
    background-position: center;
    color: #fff;
    font: 600 10px/18px Roboto, sans-serif;
    text-align: center;
  }
  .diario-col-capo b {
    font-size: 12px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* il pannello si allarga solo coi menu doppi, e solo sui veri schermi */
  @media (min-width: 601px) {
    .pannello.doppio { width: 464px; }
  }
  @media (min-width: 601px) and (max-width: 820px) {
    .pannello.doppio { width: 432px; }
  }

  /* la tappa sulla mappa: il numero verde col bordo bianco, come i diari di
     viaggio; sta nel piano 'veri', sopra le icone */
  .diario-tappa {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #1d9e75;
    border: 2.5px solid #fff;
    box-sizing: border-box;
    color: #fff;
    text-align: center;
    font: 700 11px/19px Roboto, sans-serif;
    box-shadow: 0 1px 4px rgba(0, 0, 0, .45);
  }
  .pannello-riga {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 4px;
    border-radius: 10px;
    cursor: pointer;
  }
  .pannello-riga:hover { background: var(--secondary-background-color, #eee); }
  .pannello .ritrattino {
    width: 34px;
    height: 34px;
    flex: none;
    border-radius: var(--ha-picture-border-radius, 50%);
    border: 2px solid #fff;
    background-size: cover;
    background-position: center;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font: 700 14px/1 var(--paper-font-body1_-_font-family, sans-serif);
    box-sizing: border-box;
  }
  .pannello .dicitura { min-width: 0; }
  .pannello .dicitura b {
    display: block;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pannello .dicitura span {
    color: var(--secondary-text-color, #727272);
    font-size: 12px;
  }

  /* IL DETTAGLIO dentro il pannello, moderno: una griglia di riquadrini con
     l'etichetta piccola sopra e il valore grande sotto, lo stato come
     pillolina colorata accanto al nome, due bottoni azzurrati con l'icona.
     I fondi sono un velo grigio mezzo trasparente, non il colore secondario
     del tema: su parecchi temi scuri quello e' uguale al fondo della scheda
     e i riquadri sparivano. Il velo si vede su qualunque fondo. */
  .pannello-dettaglio { padding: 2px 2px 4px; }
  .pannello-capo {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 2px 12px;
  }
  .pannello-capo .ritrattino { width: 44px; height: 44px; font-size: 17px; }
  .pannello-capo .dicitura b { font-size: 15px; }
  .pannello-capo .sotto {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 3px;
  }
  .pannello-stato {
    background: rgba(127, 127, 127, .18);
    border-radius: 999px;
    padding: 2px 8px;
    font-size: 11px;
    font-weight: 500;
    color: var(--primary-text-color, #212121);
  }
  .pannello-stato.casa {
    background: color-mix(in srgb, var(--success-color, #4caf50) 22%, transparent);
    color: var(--success-color, #4caf50);
  }
  .pannello-torna {
    flex: none;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 50%;
    background: rgba(127, 127, 127, .18);
    color: var(--primary-text-color, #212121);
    font: 700 16px/1 sans-serif;
    cursor: pointer;
    padding: 0;
  }
  .pannello-griglia {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .pannello-tile {
    background: rgba(127, 127, 127, .14);
    border-radius: 12px;
    padding: 8px 10px;
    min-width: 0;
  }
  .pannello-tile.largo { grid-column: 1 / -1; }
  .pannello-tile > span {
    display: block;
    font-size: 11px;
    letter-spacing: .4px;
    color: var(--secondary-text-color, #727272);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pannello-tile > b {
    display: block;
    font-size: 14px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pannello-tile.piccolo > b { font-size: 12px; }
  .pannello-tile ha-icon { --mdc-icon-size: 15px; vertical-align: -3px; }
  /* la minimappa nella linguetta Info: stessa mappina del cartellino,
     in un riquadro coi bordi tondi sopra i tasti di Maps */
  .pannello-minimappa {
    height: 180px;
    margin-top: 10px;
    border-radius: 12px;
    overflow: hidden;
  }
  .pannello-tasti {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }
  .pannello-tasti a {
    flex: 1;
    text-align: center;
    background: color-mix(in srgb, var(--primary-color, #2196f3) 16%, transparent);
    border-radius: 12px;
    padding: 9px 0;
    color: var(--primary-color, #2196f3);
    text-decoration: none;
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pannello-tasti ha-icon { --mdc-icon-size: 14px; vertical-align: -3px; }
  /* il bottoncino per riaprire il pannello quando e' stato nascosto */
  .pannello-apri {
    position: absolute;
    top: 10px;
    left: 56px;
    z-index: 900;
    width: 34px;
    height: 34px;
    border: 0;
    border-radius: 50%;
    background: var(--card-background-color, #fff);
    box-shadow: 0 2px 8px rgba(0, 0, 0, .4);
    cursor: pointer;
  }
  .pannello-apri::after {
    content: '';
    display: block;
    margin: auto;
    width: 18px;
    height: 18px;
    background-color: var(--primary-text-color, #212121);
    -webkit-mask-image: ${MAPPA_ICONA_SLEGA};
    mask-image: ${MAPPA_ICONA_SLEGA};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-position: center;
    mask-position: center;
  }

  /* il mirino sotto i tasti dell'ingrandimento: torna sulle entita' */
  .mappa-mirino { margin-top: 8px !important; }
  .mappa-mirino a {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mappa-mirino a::after {
    content: '';
    display: block;
    width: 18px;
    height: 18px;
    background-color: currentColor;
    -webkit-mask-image: ${MAPPA_ICONA_CENTRA};
    mask-image: ${MAPPA_ICONA_CENTRA};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }

  .mappa-punto { margin-top: 8px !important; }
  .mappa-punto a {
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .mappa-punto a::after {
    content: '';
    display: block;
    width: 16px;
    height: 16px;
    background-color: currentColor;
    -webkit-mask-image: ${MAPPA_ICONA_PUNTO};
    mask-image: ${MAPPA_ICONA_PUNTO};
    -webkit-mask-size: contain;
    mask-size: contain;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }

  /* il cartellino che si apre toccando una persona */
  .mappa-cart .leaflet-popup-content-wrapper {
    background: var(--card-background-color, #fff);
    color: var(--primary-text-color, #212121);
    border-radius: 12px;
    box-shadow: 0 4px 16px rgba(0, 0, 0, .4);
  }
  .mappa-cart .leaflet-popup-tip { background: var(--card-background-color, #fff); }
  .mappa-cart .leaflet-popup-content { margin: 10px 12px; font: 400 13px/1.35 var(--paper-font-body1_-_font-family, sans-serif); }
  .mappa-cart a.leaflet-popup-close-button { color: var(--secondary-text-color, #727272); }
  .cartellino .capo { display: flex; align-items: center; gap: 10px; }
  .cartellino .ritratto {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background-size: cover;
    background-position: center;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-weight: 600;
    flex: 0 0 auto;
  }
  .cartellino .nome { font-weight: 600; font-size: 14px; }
  .cartellino .sotto { color: var(--secondary-text-color, #727272); font-size: 12px; }
  .cartellino .tasti { display: flex; gap: 6px; margin: 8px 0 0; }
  .cartellino .tasti button {
    flex: 1;
    padding: 5px 6px;
    white-space: nowrap;
    border: 1px solid var(--divider-color, #e0e0e0);
    border-radius: 8px;
    background: none;
    color: var(--primary-color, #2196f3);
    font: inherit;
    cursor: pointer;
  }
  .cartellino .dettagli { margin-top: 8px; }
  .cartellino .rg {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 2px 0;
    border-top: 1px solid var(--divider-color, #e0e0e0);
  }
  .cartellino .rg span { color: var(--secondary-text-color, #727272); }
  .cartellino .rg b { text-align: right; max-width: 62%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cartellino .mappina { margin-top: 8px; }
  .cartellino .telaio { border-radius: 8px; overflow: hidden; }
  .cartellino .telaio { height: 120px; }
  .cartellino .telaio .leaflet-container { width: 100%; height: 100%; background: #ddd; }
  .cartellino .telaio .leaflet-control-attribution { font-size: 9px; padding: 0 4px; }
  /* quando il cartellino e' piu' alto della scheda, Leaflet lo fa scorrere:
     via il bordo che ci mette di suo, che sembra un errore */
  .mappa-cart .leaflet-popup-scrolled { border-bottom: none; border-top: none; }
  /* vale anche per i cartellini piccoli di scie e pallini (il salto su Maps) */
  .cartellino .fuori, .mappa-cart .fuori { display: block; margin-top: 8px; color: var(--primary-color, #2196f3); text-decoration: none; }

  /* IL PIN DELLA PERSONA, come la mappa di Home Assistant 2026: colonna con
     il riquadro della faccia sopra e la punta a rombo sotto. L'ombra sta qui
     sull'involucro (filter, come da loro), cosi' e' UNA per tutto il pin e il
     riquadro non la proietta sulla punta. */
  .segno-pin {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    height: 100%;
    filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .35));
  }
  /* dentro il pin il riquadro e' quadrato coi bordi arrotondati DEL TEMA
     (--ha-picture-border-radius, la stessa variabile della mappa di HA: sul
     tema di serie e' il quadratino smussato, su un tema tondo torna tondo);
     l'altezza lascia gli 8px della punta, e l'ombra propria se ne va. */
  /* Il numeretto del gruppo chiuso: quante facce ci sono dentro il pin.
     Attaccato all'angolo della foto, del COLORE DELLA PERSONA (inline, da
     entita.js) col numero e il bordo bianchi: cosi' e' parte del pin, non
     un pallino sperso. Il bianco fisso staccato non piaceva. */
  .segno-pin .segno-conta {
    position: absolute;
    top: -6px;
    right: -6px;
    z-index: 2;   /* sopra la foto: il bordo del riquadro lo copriva */
    min-width: 20px;
    height: 20px;
    padding: 0 4px;
    border-radius: 10px;
    color: #fff;
    border: 2px solid #fff;
    font: 700 11px/16px Roboto, sans-serif;
    text-align: center;
    box-sizing: border-box;
    box-shadow: 0 1px 3px rgba(0, 0, 0, .4);
  }
  .segno-pin .segno {
    height: calc(100% - 8px);
    border-radius: var(--ha-picture-border-radius, 50%);
    box-shadow: none;
    position: relative;
    z-index: 1;
  }
  /* la pillola del mucchio: le facce affiancate su fondo scheda, come la
     cluster-bubble della mappa di HA (suo anche il raggio di 14px) */
  .mucchio-pillola {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    background: var(--card-background-color, #fff);
    border-radius: 14px;
    position: relative;
    z-index: 1;
  }
  .mucchio-faccia {
    cursor: pointer;
    box-sizing: border-box;
    border: 2px solid #fff;
    border-radius: var(--ha-picture-border-radius, 50%);
    background-size: cover;
    background-position: center;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font: 700 13px/1 var(--paper-font-body1_-_font-family, sans-serif);
    flex: none;
  }
  /* il segnaposto "+N" quando le facce sono piu' di cinque */
  .mucchio-resto {
    background: var(--secondary-background-color, #e0e0e0);
    color: var(--primary-text-color, #212121);
  }

  /* la punta: un quadrato da 12px ruotato di 45 gradi con gli angoli a 2px,
     identico al loro; il colore glielo mette chi disegna (quello del bordo) */
  .segno-coda {
    width: 12px;
    height: 12px;
    margin-top: -6px;
    border-radius: 2px;
    transform: rotate(45deg);
  }

  /* l'icona con la foto della persona */
  .segno {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    /* il colore lo mette chi disegna: e' quello della persona o della zona */
    border: 3px solid #fff;
    /* niente filo bianco intorno: il colore scelto deve essere il cerchio piu'
       esterno, se no sopra il colore restava sempre un anello bianco */
    box-shadow: 0 1px 4px rgba(0, 0, 0, .5);
    background-size: cover;
    background-position: center;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font: 600 14px/1 var(--paper-font-body1_-_font-family, sans-serif);
    box-sizing: border-box;
  }
`;
