# mappa-persone

A Home Assistant Lovelace card that shows **where people are now and where they have been**,
with the trail snapped onto the real roads instead of cutting across fields.

> 🇮🇹 Questo documento è disponibile anche **[in italiano](README.it.md)**.
> The card itself speaks Italian when Home Assistant does, and English everywhere else.

![How the card works](immagini/come-funziona.svg)

---

## What it does

* Draws people, device trackers and zones on an OpenStreetMap map.
* Shows the **trail of the past hours**: one dot for every position the phone actually
  reported, and a line joining them.
* Optionally **snaps that line onto the real roads**, respecting one-way streets, and fills
  the gaps left when the phone goes quiet.
* Tells **outbound from return** and draws them side by side like two lanes, each with its
  own direction arrows.
* Recognises **stops**: standing still is not a trip, so it is not turned into a route.
* Zones get their real radius, an icon or a photo of the place, and a readable name.
* People standing close together collapse into one badge that **fans out** when you tap it.
* A **panel** on the map lists people and zones, like the Home Assistant map; on phones it
  becomes a bottom sheet you drag with your finger.
* Every person has a **journal of the day**: stops with place names, trips with minutes and
  kilometres, phone silences declared for what they are, up to ten days back.

Nothing is stored outside your Home Assistant. The only requests that leave your network are
the map tiles and, if you turn it on, the road routing — see [Privacy](#privacy).

---

## Install

### Through HACS (custom repository)

1. HACS → three dots → **Custom repositories**
2. Repository: `https://github.com/cash83/mappa-persone`, category **Dashboard**
3. Install, then reload your browser.

### By hand

1. Download the latest release and copy the contents of **`dist/`** into
   `config/www/community/mappa-persone/` (all the `.js` files plus `leaflet.js`
   and `leaflet.css`, side by side, no subfolders).
2. Settings → Dashboards → three dots → **Resources** → add
   `/local/community/mappa-persone/mappa-persone.js` as a **JavaScript module**.
3. Reload your browser with ctrl+shift+R.

---

## Minimal configuration

```yaml
type: custom:mappa-persone
entities:
  - entity: person.anna
  - entity: zone.home
```

That is enough. Everything else has a sensible default, and the whole card can be configured
from the visual editor — every field has its own explanation underneath.

A fuller example:

```yaml
type: custom:mappa-persone
ore: 12                 # hours of trail to show
sfondo: satellite       # map background
ingrandimento: 16       # how far it may zoom in when framing itself
aggancio: stadia        # who works out the roads: no | stadia
stadia_chiave: xxx      # your Stadia Maps key, when snapping is on
entities:
  - entity: person.anna
    colore: deep-purple
    via_salto: 120      # beyond 120 m, compute the road instead of snapping
    fermo_m: 100        # below 100 m of displacement they are stopped
    sosta_linea: 0      # no line inside stops, only dots
  - entity: person.marco
    colore: green
    scosto: 20          # how far apart to draw outbound and return
  - entity: zone.home
    foto: /local/casa.jpg
    opacita: 50
```

---

## How the trail is rebuilt

This is the part worth understanding, because one setting decides everything.

A phone does not report a continuous line. It reports **points**, a few metres off the road,
and every so often it goes quiet for minutes. To draw a trail the card has to fill the space
between one point and the next, and it can do it in two different ways.

![Snapping versus routing](immagini/aggancio-o-percorso.svg)

* **Below `via_salto`** the points are close enough to describe the road themselves, so the
  card *snaps the trace* onto the road network.
* **Above `via_salto`** there is a real gap, so the card *computes a route* between the two
  points.

The difference matters more than it looks: **computing a route respects one-way streets and
access restrictions, snapping a trace does not**. A snapped trace occasionally lands on a
private lane or sends the trail around a roundabout. So if you see wrong turns, **lower
`via_salto`** — at 120 m more stretches get computed and the trail obeys the rules of the road.

Every computed route then passes a brake: if it comes out much longer than the straight line
(`via_giro`, default 200%), it is thrown away and a straight line is drawn instead. Better an
honest straight line than an invented detour.

Before giving up and drawing the straight line the card makes two more attempts, for that
stretch only: it asks again telling the router **which way the person was heading** (on a dual
carriageway this avoids the detour to the next junction), and then **as a bus** (a one-way
street that public transport may use against the flow, a reserved lane). The answer is kept
only if it passes the brake, so it can never make things worse.

### What it costs on Stadia

The **free plan** of Stadia Maps is enough (200,000 credits a month, 20 per request). That
plan has routing only, not real trace snapping (`map_match`), so the card describes dense
stretches as a row of waypoints too; if your plan does include snapping the card notices and
keeps using it.

A whole trip is sent as one stream, forty positions per request: an 80 km outing is about
fifteen requests, a home-to-school run one or two. You pay **once per browser**: finished
trips are kept for three days and reopening the map costs nothing. A trip watched while it
happens costs about one request every five minutes. With four tracked people you stay around
a tenth of the free plan.

### Stops, lanes and arrows

![Lanes and stops](immagini/corsie-e-soste.svg)

A stationary phone still reports hundreds of positions that wander by tens of metres. If over
a whole stretch it never gets further than `fermo_m`, that is a **stop**, not a trip: it keeps
its dots but is never turned into a route. Otherwise you would get a cobweb of lines across
the courtyard.

Outbound and return are drawn side by side, each on the right of its own direction of travel,
with their own row of arrows, so the two never overlap even on the same road.

### Readings delivered late

Every so often a phone holds a position back and sends it **after** a newer one. In the queue
that looks like a there-and-back — forward, back, forward — and the router, trying to visit all
three, threads through courtyards and service lanes. The card spots it and drops it from the
routing, but only when it really arrived **out of cadence**: a long gap before it, the next one
right behind. Someone who genuinely doubled back reports at their usual cadence, and the trail
follows them. Either way **every dot stays on the map**: what gets dropped is only the hint
about where to run the line.

---

## The journal of the day

![The journal of the day](immagini/il-diario.svg)

Tap a person — in the panel or on their face on the map — and their **journal** opens: the
day told as entries. **Stops** carry the name of the place (your Home Assistant zones, or
the street found by Stadia's geocoder), **trips** carry minutes and kilometres, and a phone
that stayed silent for long is declared for what it is. The arrows page up to **ten days
back**, as far as the recorder keeps history.

Meanwhile the map cleans itself up and tells **only that person**: the day's trail, outbound
and return on two lanes with their arrows, and **numbered stops** matching the list. Tap a
trip and only that one stays lit — the other becomes a shadow — and its **raw GPS dots**
appear, the true positions: each one tells the time the phone sent it, and offers "take me
there" on tap. Tap a stop, and you get its dots.

The second sub-tab, **Info**, is the familiar card: street, accuracy, distance from home,
the Maps links and the **extra sensors** you pick for that person (`sensori`, the phone
battery for instance).

With `scie: diario` the everyday map stays clean — faces and zones, no trails — and routes
are computed **only when you open a journal**: the routing engine works on demand and your
Stadia credits last much longer.

---

## Options

### Card

| Option | Default | What it does |
|---|---|---|
| `entities` | — | The list of people, trackers and zones to draw |
| `ore` | `12` | How many hours of trail to show. `0` = only where they are now |
| `sfondo` | `satellite` | `stradale`, `scuro`, `chiaro`, `satellite`, `topografico` |
| `ingrandimento` | `16` | How far it may zoom in when framing itself |
| `gruppo_opacita` | `100` | How visible the group badge is |
| `scie` | `sempre` | `sempre` = everyone's trails, all the time. `diario` = clean map, routes appear only when you open someone's journal |
| `pannello` | on | `false` turns the panel off: tapping a face opens the map popup again |
| `aggancio` | `stadia` | Who works out the roads: `no` or `stadia`. Applies to everyone. Without a key you get straight lines |
| `stadia_chiave` | — | Your [Stadia Maps](https://stadiamaps.com) key, free for non-commercial use |

### Per person or tracker

| Option | Default | What it does |
|---|---|---|
| `colore` | theme colour | Trail and icon colour |
| `dim` | `40` | Icon size in pixels |
| `opacita` | `100` | How solid the icon is |
| `foto` | — | A photo for the icon, instead of the one from Home Assistant |
| `profilo` | `automatico` | `automatico`, `piedi`, `bici`, `auto`, `bus` (with bus, walking stretches are still detected) |
| `via_salto` | `160` | Beyond this distance (m), compute the road instead of snapping |
| `via_giro` | `200` | How much longer (%) a computed route may be before it is rejected |
| `usa_indirizzo` | `false` | Also use the geocoded location sensor as a source |
| `fermo_m` | `100` | Below this displacement (m) it is a stop, not a trip |
| `pausa_min` | `5` | Minutes stopped that close a trip |
| `andata_ritorno` | `true` | Tell outbound from return |
| `scosto` | `8` | How far from the road **their** lane sits (px), on the right of their direction of travel: each person their own number. Anyone who leaves it empty picks a free spot on the 8 scale. Zoomed out the lane never exceeds twice that in metres |
| `spessore` | `4` | Trail thickness |
| `alone` | `true` | Draw the GPS accuracy halo |
| `frecce` | `true` | Direction arrows |
| `frecce_colore` | white | Arrow colour |
| `pallini` | `true` | Mark every position received |
| `pallini_dim` | `9` | Dot size |
| `passo_pallini` | `10` | Keep dots at least this far apart (m). `0` = all of them |
| `sosta_linea` | `0` | Line inside stops (m). `0` = none, `100` = one short segment |
| `sfuma` | `true` | Fade the older parts |
| `sensori` | — | Extra entities to show on the person's page (phone battery, Wi-Fi...) |

### Per zone

| Option | Default | What it does |
|---|---|---|
| `mostra` | `true` | Draw this zone at all |
| `nome` | from HA | Name written inside the circle |
| `icona` | from HA | Icon inside the circle |
| `foto` | — | A photo of the place, filling the whole circle |
| `colore` | grey | Circle and border colour |
| `dim` | `40` | Icon size (a photo always fills the circle) |
| `opacita` | `100` | How solid it is |

The zone circle always uses the **real radius** set in Home Assistant.

---

## Tips

* **Trail looks like straight chords.** Your phone is reporting too rarely. Check the
  Home Assistant companion app: location permission on *Allow all the time*, battery
  optimisation off. On several Android phones background location is throttled hard by the
  system; the app's own *high accuracy mode* is the documented workaround.
* **Wrong turns near junctions.** Lower `via_salto` (try 120).
* **Invented detours.** Lower `via_giro`. Too many straight lines instead? Raise it.
* **A cobweb of lines where someone parks.** Set `sosta_linea` to `0`, or to `100` for a
  single short segment linking the way in to the way out.
* **The trail skips a dot.** If the dot stands alone and the line passes well clear of it, it
  is usually a position that arrived late and was dropped on purpose (see above). If instead
  the skipped dots line up and describe a real road, that is a bug: open an issue with the
  time — the readings for that stretch are what's needed.
* **Dots where the person has never been.** Turn `usa_indirizzo` off: on some phones the
  geocoded sensor always answers with the same two or three fixed points.
* **Nothing updates after an upgrade.** Reload with ctrl+shift+R — the browser caches the card.

---

## Privacy

* Map tiles come from Esri, so the tiles you look at are requested from them. The
  default background does NOT use the volunteer OpenStreetMap servers: those ask whoever queries them to identify itself, and a
  card running in a browser cannot.
* The **Map** button inside a person's popup opens a small map using the same Esri tiles, and
  sends the position to nobody else. Only the *Open in Google Maps* link, if you press it,
  opens Google with **that person's current position**.
* Road snapping, when enabled, sends the **coordinates of the trail** to
  [Stadia Maps](https://stadiamaps.com), under your own account. With `aggancio: no` nothing
  ever leaves your network and trails stay straight lines.
* Computed trails are cached in your browser for three days so the same trip is not requested
  again. Nothing is sent anywhere else, and nothing is stored outside your Home Assistant.

---

## Credits

Street, satellite, dark and topographic tiles © Esri.
Routing by [Valhalla](https://valhalla.readthedocs.io), served by
[Stadia Maps](https://stadiamaps.com), on data © [OpenStreetMap](https://www.openstreetmap.org/copyright)
contributors: when snapping is on both are credited on the map itself, next to Esri.
Map rendering by [Leaflet](https://leafletjs.com) 1.9.4, bundled in `leaflet/` under its own
BSD-2 licence (`leaflet/LICENSE`).

Released under the [MIT licence](LICENSE).
