import type { Metadata } from "next";
import Link from "next/link";
import { CAPS, FACTORS, POINTS, VERDICT_AT, WEAK_FACTOR_LIMITS } from "@/lib/scoring/config";
import { factorIds, factorTotal } from "@/lib/scoring/explain";
import { goodMeasurements, goodObservations } from "@/lib/scoring/fixtures";
import { buildReport } from "@/lib/scoring/score";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "How scoring works" };

const CAP_TEXT: Record<keyof typeof CAPS, string> = {
  unsafe: "Unsafe content, or a child in focus",
  noFace: "No visible face",
  notAPhoto: "A drawing, render or object",
  faceHidden: "Face mostly hidden",
  privateInfo: "Phone number, address or ID in view",
  blurry: "Blurry face",
  severalPeople: "Several people share the foreground",
  tooDark: "Whole photo too dark",
  eyesHidden: "Sunglasses, or eyes hidden another way",
  faceSize: "Face far too small or far too close",
};

const SOURCES = [
  {
    title: "Photofeeler, 800 photos and 60,000 ratings",
    url: "https://www.marketingprofs.com/charts/2015/27361/the-keys-to-an-effective-profile-photo",
    text: "Sunglasses and photos that were too dark both lowered likeability. This is why face visibility and lighting matter so much here.",
  },
  {
    title: "Hinge photo data, as reported by The Courier",
    url: "https://www.thecourier.co.uk/fp/news/2544146/men-not-show-teeth-dating-app-according-research/",
    text: "Photos with sunglasses and filters did worse. We limit sunglasses to 6.5 and take points off for filters.",
  },
  {
    title: "Bryan, Perona and Adolphs, PLoS ONE, 2012",
    url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3448657",
    text: "Faces photographed from very close were rated less trustworthy, competent and attractive. This is why a face can be too big in the frame.",
  },
  {
    title: "Jones and others, Psychological Science, 2006",
    url: "https://pureportal.strath.ac.uk/en/publications/integrating-gaze-direction-and-expression-in-preferences-for-attr/",
    text: "The effect of a smile depends on whether the person looks at the viewer, so we score the two side by side.",
  },
  {
    title: "OkCupid’s photo myths, 2010, and Photofeeler’s later rerun",
    url: "https://gwern.net/doc/psychology/okcupid/the4bigmythsofprofilepictures.html",
    text: `OkCupid found men did better without a smile or eye contact. Photofeeler could not repeat it. Because the evidence conflicts, and we never score by gender, a calm face looking away still keeps ${POINTS.expression.relaxed + POINTS.eyes.looking_away} of ${POINTS.expression.warm + POINTS.eyes.to_camera} points.`,
  },
];

export default function ScoringPage() {
  // Built from the live rules, so this page can never disagree with the app.
  const { checks } = buildReport(goodMeasurements, goodObservations);

  return (
    <main className={styles.page}>
      <h1>The AI describes. Our rules decide.</h1>
      <p className={styles.lead}>
        Gemini never gives a score. It picks from fixed answers such as “backlit” or “sunglasses”. Your browser measures
        the light, focus, face size and number of faces itself. Where the two disagree, the report says so and shows which
        one we used.
      </p>

      <section className={styles.sheet}>
        <h2>What 100 points are made of</h2>
        <ul className={styles.factors}>
          {factorIds.map((id) => {
            const { max } = factorTotal(checks, id);
            return (
              <li key={id}>
                <span className={styles.weight}>{max}</span>
                <div>
                  <h3>{FACTORS[id].label}</h3>
                  <span className={styles.bar} style={{ width: `${max * 4}%` }} aria-hidden="true" />
                  <p>{FACTORS[id].why}</p>
                  <p className={styles.parts}>
                    {checks
                      .filter((c) => c.factor === id)
                      .map((c) => `${c.label} ${c.max}`)
                      .join(", ")}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <p>
          The total divided by ten is the rating. {VERDICT_AT.use / 10} or more means use it, {VERDICT_AT.fix / 10} to{" "}
          {(VERDICT_AT.use - 1) / 10} means fix it first, and anything lower means don’t use it.
        </p>
      </section>

      <section className={styles.sheet}>
        <h2>Problems that limit the rating</h2>
        <p>Good light can’t make up for sunglasses. These set a ceiling whatever the points add up to, and the lowest one counts.</p>
        <table className={styles.caps}>
          <tbody>
            {(Object.keys(CAPS) as (keyof typeof CAPS)[]).map((id) => (
              <tr key={id}>
                <th scope="row">{CAP_TEXT[id]}</th>
                <td>{CAPS[id].limit / 10} at most</td>
              </tr>
            ))}
            {WEAK_FACTOR_LIMITS.slice(1).map((limit, i) => (
              <tr key={i}>
                <th scope="row">
                  {["One area", "Two areas", "Three or more areas"][i]} below half {i === 0 ? "its" : "their"} points
                </th>
                <td>{limit / 10} at most</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={styles.sheet}>
        <h2>How we keep it fair</h2>
        <ul className={styles.plain}>
          <li>We rate the photo. Looks, body, age, gender, skin tone and religion are never asked for and never scored.</li>
          <li>
            Brightness is judged from the brightest parts of the whole scene. If the AI calls the light dim but the scene
            measures bright, we ignore the AI, because that mistake is more likely with darker skin.
          </li>
          <li>Focus is measured relative to contrast, so a darker face isn’t read as a blurrier one.</li>
          <li>Turbans, hijabs, glasses, beards, medical devices and mobility aids cost nothing.</li>
          <li>If the AI says your eyes are closed but they measure open, we believe the measurement.</li>
          <li>Comments the AI makes about the person, instead of the photo, are filtered out.</li>
          <li>There is no face recognition. We find where a face is, never whose it is, even when you add three photos.</li>
        </ul>
      </section>

      <section className={styles.sheet}>
        <h2>What it can’t tell you</h2>
        <p>
          It can’t prove a photo is real or recent. We check for filters, screenshots and the camera’s date, and give that
          only 5 points. The rating estimates how well the photo presents you. It doesn’t predict matches. Most dating photo
          data comes from companies, not peer-reviewed studies, so the weights are our judgement based on it.
        </p>
      </section>

      <section className={styles.sheet}>
        <h2>What shaped the weights</h2>
        <ul className={styles.sources}>
          {SOURCES.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer">
                {source.title}
              </a>
              <p>{source.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <Link href="/" className="button">
        Check a photo
      </Link>
    </main>
  );
}
