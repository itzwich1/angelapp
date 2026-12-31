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

Fänge werden immer zuerst im Browser gespeichert (IndexedDB), Fotos verkleinert auf 1600 px. Die App funktioniert deshalb ohne Netz und ohne Konto.

Wer sich im Reiter „Freunde“ anmeldet, dessen Fänge und Fotos werden zusätzlich online gesichert, sobald Netz da ist (`src/lib/sync.ts`). Auf einem neuen Gerät sind sie nach dem Anmelden wieder da. Turniere bleiben vorerst nur auf dem Gerät.

## Freunde

- **Anmeldung** mit Google; gespeichert wird nur Googles Kennung für das Konto, keine E-Mail-Adresse. Dazu wählt man Name und Benutzernamen.
- **Freunde** findet man über den genauen Benutzernamen. Erst wenn die Anfrage angenommen ist, sieht man die Fänge des anderen.
- **Fangplatz:** Die Koordinaten werden nur für den Besitzer gesichert. Freunde bekommen das Gewässer, nie die Koordinaten.

Der Server liegt in `server/` (Cloudflare Workers, D1 als Datenbank, R2 für Fotos). Ohne `VITE_API_URL` zeigt der Reiter „Freunde“ erfundene Beispiele (`src/lib/demo.ts`), ohne Anmeldung und ohne etwas hochzuladen.

### Server einrichten (einmalig)

1. Auf [dash.cloudflare.com](https://dash.cloudflare.com) ein Konto anlegen und unter „R2“ den kostenlosen Speicher freischalten.
2. „Workers & Pages“ → „Create application“ → GitHub-Repo auswählen. Name: `angelapp-server`, Root directory: `server`, Build command leer, Deploy command: `npx wrangler deploy`. Datenbank und Bilderspeicher legt der erste Deploy selbst an.
3. In der [Google Cloud Console](https://console.cloud.google.com/auth/clients) ein Projekt und einen OAuth-Client vom Typ „Webanwendung“ anlegen. Autorisierte Weiterleitungs-URI: `https://angelapp-server.<name>.workers.dev/auth/google/callback`. Die App unter „Zielgruppe“ veröffentlichen, sonst können sich nur eingetragene Testnutzer anmelden.
4. Im Worker unter „Settings“ → „Variables and Secrets“ `GOOGLE_CLIENT_ID` und `GOOGLE_CLIENT_SECRET` als Secret eintragen.
5. In `netlify.toml` unter `[build.environment]` `VITE_API_URL = "https://angelapp-server.<name>.workers.dev"` setzen.

Läuft die App unter einer anderen Adresse, muss diese in `server/wrangler.jsonc` bei `APP_ORIGINS` stehen. `MAX_USERS` begrenzt die Zahl der Konten.

### Server entwickeln

```bash
cd server
npm install
npm test           # startet den Server lokal mit leerer Datenbank und einem Google-Ersatz
npm run typecheck
```

## Aufbau

```
src/
  lib/db.ts          Datenbank (Fischarten, Fänge, Turniere)
  lib/api.ts         Anmeldung und Anfragen an den Server
  lib/sync.ts        Abgleich der eigenen Fänge mit dem Server
  lib/stats.ts       Rekorde, Durchschnitt, Sortierung
  lib/tournament.ts  Turnierstatus, Punkte, Wertung
  lib/image.ts       Foto verkleinern
  screens/           Dashboard, CatchForm, CatchDetail, SpeciesList, SpeciesDetail,
                     TournamentList, TournamentForm, TournamentDetail, TournamentAssign
  components/        TabBar, CameraButton, Photo, Icons
```
