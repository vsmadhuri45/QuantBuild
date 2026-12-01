# QuantBuild

Photo-based estimates for construction materials.

- **Check a delivery**: photograph delivered hollow blocks, bricks, cement bags, steel, sand or aggregate, enter what you ordered, and see whether the delivery looks short.
- **Estimate a wall**: photograph a wall, enter its length and height, and get the bricks/blocks, cement bags and sand used.

All results are estimates. The app says so on every result and shows how each number was worked out.

## How it works

| Step | Who does it |
| --- | --- |
| Reading the photo (counting rows/layers of a stack, identifying the block type, counting brick courses, finding doors and windows) | Claude vision model (`claude-opus-5-5`), server-side, with structured JSON output |
| Turning measurements into quantities (bricks per m², mortar, cement bags, sand, heap volume) | Plain formulas in `lib/materials.ts`, unit-tested |

Keeping the maths out of the AI makes results reproducible and lets the user see the assumptions (mortar mix 1:6, 10 mm joints, 5% brick wastage, dry-volume factor 1.33, 50 kg cement bags, 1 brass = 100 cft).

Accuracy depends on what the user can give as a reference. Measured wall length/height or heap dimensions are used in preference to the photo guess.

## Run locally

```bash
npm install
cp .env.example .env.local   # add your ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
```

No key yet? Set `MOCK_AI=1` in `.env.local` to click through the app with sample results.

```bash
npm test          # formula tests
npm run typecheck
npm run build
```

## Deploy

Any Node host works. On Vercel: import the repo, add `ANTHROPIC_API_KEY` as an environment variable, deploy. The API key is only read in server routes (`app/api/*`) and is never sent to the browser.

## Mobile app later

The site is mobile-first and installable as a PWA ("Add to Home Screen"), with a camera button that opens the phone's rear camera. To ship to the app stores later, the simplest path is wrapping it with Capacitor, or moving the screens to React Native / Expo and reusing the same `/api/count` and `/api/wall` endpoints and `lib/materials.ts`.

## Project layout

```
app/
  page.tsx            home
  count/page.tsx      delivery check
  wall/page.tsx       wall estimate
  api/count/route.ts  photo -> quantity, compares with ordered amount
  api/wall/route.ts   photo + size -> materials
components/PhotoPicker.tsx   camera/gallery upload, shrinks photos before upload
lib/ai.ts             Claude calls and output schemas
lib/materials.ts      quantity formulas
```
