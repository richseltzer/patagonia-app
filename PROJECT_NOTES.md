# Patagonia travel app: project notes

## Decisions
- Web app added to iPhone home screen; must work offline
- Only the app code is hosted. Trip data and tickets are in a private trip file imported on the phone
- NEVER upload the trip file, backups or tickets to GitHub
- Alerts appear when the app is opened (no push or calendar alerts)
- Event times are local; the trip file sets one UTC offset (-3 for Chile and Buenos Aires in February, to be verified)

## Files
index.html, style.css, app.js, sw.js (bump CACHE version on every change), manifest.webmanifest, icon.png

## Done (version 1)
Today/next screen, day view, ticket viewer, walk-by time, notes, time changes,
added events and photos, packing and to-do lists, backup/restore, date preview

## To verify
- Offline on the iPhone in airplane mode
- Bus, boat and flight times shortly before departure
- Walking hours for Grey to Paine Grande

## Open items
Park entry passes, US flights (optional), inbound flight of travel companion
