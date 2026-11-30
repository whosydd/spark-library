# Spark Library

Spark Library is a searchable directory of curated design and frontend resources.

## Run locally

```sh
npm install
npm run dev
```

Open `http://localhost:3000`.

## Run integration tests

```sh
npx playwright install chromium
npm test
```

The tests start the Vite dev server automatically and block remote preview screenshots for deterministic runs.

## Catalog data

The catalog is stored in `src/data/sites.json`. Each entry includes its name, URL, category, description, suggested use, feature tags, and whether key features are paid. Search queries, category filters, and selected tags are reflected in the page URL.

The initial catalog was imported from the Spark Skill site collection and deduplicated by URL. Card screenshots are generated on demand by Thum.io and loaded lazily; if a screenshot cannot be fetched, the card falls back to its category illustration. To add or update an entry, edit the JSON catalog and keep the existing field shape.
