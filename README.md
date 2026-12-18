# DatePe Photo Check

Upload a profile photo and find out whether it belongs on a dating profile. You get:

1. A verdict: use it, fix it first, or don't use it
2. A rating out of 10
3. The reasons, with every one of the 100 points listed
4. Fixes you can tick to see the rating change before you retake the photo

Add two or three photos and each one is scored separately, then ranked with the most likeable first.

Built for the DatePe engineer assignment.

## Run it

You need Node 20.9 or newer and a free Gemini key from [Google AI Studio](https://aistudio.google.com/apikey).

```bash
npm install
cp .env.example .env.local    # then paste your key after GEMINI_API_KEY=
npm run dev
```

Open http://localhost:3000.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start locally with live reload |
| `npm test` | Run the tests |
| `npm run typecheck` | Check the types |
| `npm run build` | Build for production |

## Use it

1. Choose a photo or drop it on the page. JPG, PNG or WebP, up to 20 MB.
2. Read the verdict and rating at the top, then what holds the photo back.
3. Tick fixes under "How to get from…" and watch the rating move. If a crop would help, it is drawn on your photo.
4. "Save report as PDF" opens the print window. Pick "Save as PDF" there.

To rank photos, select up to three at once. Click any of them to open its full report.

## How it works

```mermaid
flowchart TD
    A[Photo chosen] --> B[Browser shrinks it and drops location data]
    B --> C[Browser measures<br/>light, focus, size, face position, number of faces]
    B --> D["/api/analyze sends it to Gemini"]
    D --> E[Gemini picks from fixed answers<br/>expression, background, sunglasses, safety]
    C --> F{Do they agree?}
    E --> F
    F -->|yes| G[Give points]
    F -->|no| H[Our rule picks, and the report says why]
    H --> G
    G --> I[Add up 100 points]
    I --> J{Serious problem?}
    J -->|yes| K[Limit the rating]
    J -->|no| L[Verdict, rating, reasons, fixes]
    K --> L
    L --> M[More than one photo: rank them]
```

Gemini never sees a request for a score and has no field to put one in. It describes the photo, and the rules in `src/lib/scoring` turn that into points.

The measuring and the Gemini request run at the same time. Measuring happens in a web worker, so the page doesn't freeze.

## Scoring

| Factor | Points |
| --- | --- |
| Face visibility | 25 |
| Lighting | 15 |
| Sharpness | 15 |
| Expression and eyes | 15 |
| Framing and pose | 15 |
| Background | 10 |
| Authenticity | 5 |

Rating = points ÷ 10. From 7 up the verdict is "use", from 4.5 to 6.9 "fix it first", below that "don't use".

Some problems limit the rating however good the rest is:

| Problem | Highest rating |
| --- | --- |
| Unsafe content, or a child in focus | 1 |
| No face | 2 |
| Not a real photo | 3 |
| Face mostly hidden, or blurry | 4 |
| Private information in view | 4.5 |
| Several people, or the whole photo too dark | 6 |
| Sunglasses, or eyes hidden another way | 6.5 |
| Face far too small or far too close | 7 |
| One factor below half its points | 6.5 |
| Two factors below half | 5.5 |
| Three or more below half | 4 |

The last three rows stop strong areas from hiding a weak one. Without them, a small off-centre face on a busy background still scored 8.7.

All of these numbers are in [`src/lib/scoring/config.ts`](src/lib/scoring/config.ts). The research behind them is on the `/scoring` page of the app.

### Fairness

- Looks, body, age, gender, skin tone and religion are not scored.
- Brightness comes from the whole scene, not the face. If Gemini says "dim" and the scene measures bright, Gemini is overruled.
- Focus is measured relative to contrast, so a darker face doesn't count as blurrier.
- Head coverings, glasses and mobility aids cost nothing.
- Faces are located, never recognised. Photos in a set are not compared to check it's the same person.

## Where things are

```
src/
  app/
    page.tsx              the analyzer
    scoring/              the "How scoring works" page
    api/analyze/          receives the photo, calls Gemini
  components/             upload, darkroom, report, fixes, ledger, ranking
  lib/
    analyze.ts            runs one photo from file to report
    photo/                measuring in the browser (web worker, pixels, EXIF date)
    vision/               Gemini request, prompt, allowed answers, errors
    scoring/
      config.ts           weights, limits, thresholds
      rules.ts            one function per factor
      framing.ts          face size, position, crop suggestion
      score.ts            totals, limits, fix order
      explain.ts          the "why" text
      rank.ts             ordering and comparing photos
```

Two common changes:

- **Change a weight:** edit the number in `config.ts`. Keep the total at 100 or a test fails.
- **Add a check:** add its points to `config.ts`, then a `line({...})` in the right function in `rules.ts`. The report, fixes and scoring page pick it up.

## Deploy on Vercel

1. Import the repo in Vercel. No build settings to change.
2. Add `GEMINI_API_KEY` under Settings, Environment Variables.
3. Deploy.

Photos aren't stored, so there is no database or storage to set up. The built-in request limit is per server instance, which is fine for sharing a demo link but not for a public launch.

## Limits

- It can't prove that a photo is real or recent.
- Faces smaller than about 10% of the photo's height may not be found by the face reader. Gemini's answer is used instead.
- The focus thresholds were tuned on one portrait blurred by different amounts, so they need more real photos.
- On Gemini's free plan Google may use submitted photos to improve its products. The upload page says so.
- The weights are a judgement based on published data, not a model trained on real matches.

## Built with

Next.js, React, TypeScript, CSS Modules, MediaPipe Face Landmarker, Gemini, Zod and Vitest. Type is set in Anek Latin and Kalam.
