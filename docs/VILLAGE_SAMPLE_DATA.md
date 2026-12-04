# Village sample data (15 villages)

Real-world data for 15 Palestinian villages, covering all eight sections: population, history, heritage,
landmarks, agriculture, economy, facilities, and geographic location (plus alternative names and name origin).

**Reliability: not verified.** The data was collected from public web pages (mostly Arabic/English Wikipedia,
plus a few search-result summaries). Every record carries a source URL or an "unverified web source" note.
Treat it as a starting point for editors to check and correct, not as authoritative.

Villages: Arraba, Deir Yassin, Ein Karem, Sebastia, Attil, Battir, Birzeit, Taybeh (Ramallah), Bil'in,
Aboud, Artas, Burqin, Beita, Zababdeh, Sinjil.

## Load it

The loader goes through the public API, so validation, RBAC and the audit log apply. It needs a running API and an
ADMIN or EDITOR account (see `npm run admin:bootstrap`).

```bash
QARYATI_API_URL=http://localhost:8090/api/v1 \
QARYATI_ADMIN_EMAIL=admin@example.org \
QARYATI_ADMIN_PASSWORD='<password>' \
npm run data:villages          # skips villages that already have heritage data; add -- --force to reload
```

Files: `data/village-sample/` (data), `scripts/load-village-data.js` (loader).

## Known gaps and caveats

- Burqin's elevation (372 m) is borrowed from a different village (Bruqin, Salfit); it is marked as such and should be replaced.
- Ein Karem's coordinates are an OpenStreetMap point; other sources differ by up to ~2 km.
- Bil'in and Zababdeh agriculture is partly regional or anecdotal; some facilities (schools, clinics, municipality) come from search summaries only.
- Areas are 1945 land-survey areas, not current municipal areas.
- Name origins for Bil'in, Aboud and Zababdeh are competing, unconfirmed explanations.
