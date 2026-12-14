# SparkDot

SparkDot is a searchable directory of curated design and frontend resources.

## Run locally

```sh
npm install
npm run dev
```

Open `http://localhost:3000`. The dev server runs the app in the Cloudflare Workers runtime, so behaviour matches a deployed Worker.

## Run integration tests

```sh
npx playwright install chromium
npm test
```

The tests start the Vite dev server automatically and block remote preview screenshots for deterministic runs.

## Deploy to Cloudflare Workers

The app is built and deployed as a single Cloudflare Worker: the Worker renders the app on the server and serves the client assets.

```sh
npm run build            # build the Worker and client assets into .cloudflare/output
npm run preview          # preview the production build in the local Workers runtime
npm run deploy           # build and deploy the production Worker
npm run deploy:preview   # build and deploy the preview Worker
```

Worker names are selected by build mode in `cloudflare.config.ts`:

| Mode | Worker | How it is built |
| --- | --- | --- |
| `production` | `sparkdot` | `npm run deploy` |
| `preview` | `sparkdot-preview` | `npm run deploy:preview` |
| `development` | `sparkdot-dev` | `npm run dev`, local only |

Sign in once with `npx cf auth login` before deploying. Account-specific configuration and secrets come from the deployment environment, never from the repository: keep them in `.dev.vars` locally (ignored by git) and in the deployment environment or CI secrets when deploying. `.cloudflare/` holds generated build output, local state and Worker types, and is ignored by git as well.

To check that a build deploys without uploading anything, run `npx cf deploy --dry-run`.

## Catalog data

The catalog is stored in `src/data/sites.json`. Each entry includes its name, URL, category, description, suggested use, feature tags, and whether key features are paid. Search queries, category filters, and selected tags are reflected in the page URL.

The initial catalog was imported from the Spark Skill site collection and deduplicated by URL. Card screenshots are generated on demand by Thum.io and loaded lazily; if a screenshot cannot be fetched, the card falls back to its category illustration. To add or update an entry, edit the JSON catalog and keep the existing field shape.
