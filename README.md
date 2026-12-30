# Angelapp

Fangbuch für Angler als Progressive Web App (PWA): Fang fotografieren, Fischart und Größe eintragen, Statistik und persönliche Rekorde ansehen. Läuft offline und lässt sich auf dem Handy installieren.

**Stack:** TypeScript · React 19 · Vite 8 · vite-plugin-pwa · Tailwind CSS 4 · Dexie (IndexedDB)

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver, http://localhost:5173
npm run build      # Produktionsbuild nach dist/
npm run preview    # Build lokal ansehen (inkl. Service Worker)
```

Zum Testen auf dem Handy im selben WLAN: `npm run dev -- --host` und die angezeigte Netzwerk-Adresse öffnen. Kamera-Upload funktioniert so, für Standort und Installation braucht der Browser aber HTTPS (z. B. über GitHub Pages, Netlify oder Vercel).

## Funktionen

- **Start:** Fänge im laufenden Jahr und Monat, größter Fisch, persönlicher Rekord pro Fischart, Knopf „Fang erfassen“ öffnet direkt die Kamera, der Knopf daneben die Fotogalerie.
- **Fang erfassen:** Foto (Kamera oder Galerie), Fischart (Auswahl oder neue Art anlegen), Länge, optional Gewicht, Datum, Uhrzeit, Gewässer, aktueller Standort per GPS. Liegt ein früherer Fang in unter 1 km Entfernung, wird dessen Gewässername vorgeschlagen.
- **Arten:** Jede gefangene Art mit dem ersten Foto. Antippen zeigt alle Fänge dieser Art mit Rekord und Durchschnitt.
- **Turniere:** Turnier mit Zeitraum, Gewässer, zählenden Fischarten und Multiplikator je Art anlegen (Länge in cm × Multiplikator = Punkte). Gewertet werden alle Fänge zusammen oder nur der beste. Beim Erfassen eines Fangs wird ein passendes Turnier vorgeschlagen, vorhandene Fänge lassen sich nachträglich zuordnen. Ein Fang zählt für höchstens ein Turnier.
- **Fang-Detail:** großes Foto, alle Angaben, Fangplatz auf der Karte, bearbeiten und löschen.

## Daten

Alles liegt lokal im Browser (IndexedDB), Fotos werden auf 1600 px verkleinert gespeichert. Es gibt noch kein Konto und keinen Sync; wird die App bzw. der Browser-Speicher gelöscht, sind die Fänge weg.

## Aufbau

```
src/
  lib/db.ts          Datenbank (Fischarten, Fänge, Turniere)
  lib/stats.ts       Rekorde, Durchschnitt, Sortierung
  lib/tournament.ts  Turnierstatus, Punkte, Wertung
  lib/image.ts       Foto verkleinern
  screens/           Dashboard, CatchForm, CatchDetail, SpeciesList, SpeciesDetail,
                     TournamentList, TournamentForm, TournamentDetail, TournamentAssign
  components/        TabBar, CameraButton, Photo, Icons
```
