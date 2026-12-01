import Link from "next/link";

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Check your materials with a photo</h1>
        <p>Snap the delivered stack or heap and get an estimate of how much is really there. Or photograph a wall to see how much brick, cement and sand went into it.</p>
      </section>
      <div className="cards">
        <Link href="/count" className="card card-link">
          <span className="card-icon" aria-hidden>🧱</span>
          <h2>Check a delivery</h2>
          <p>Hollow blocks, bricks, sand, aggregate, cement bags. Enter what you ordered and see if the delivery looks short.</p>
          <span className="card-cta">Start →</span>
        </Link>
        <Link href="/wall" className="card card-link">
          <span className="card-icon" aria-hidden>🏗️</span>
          <h2>Estimate a wall</h2>
          <p>Bricks or blocks, cement bags and sand used in a wall, from a photo and its length and height.</p>
          <span className="card-cta">Start →</span>
        </Link>
      </div>
      <section className="card tips">
        <h2>For the best results</h2>
        <ul>
          <li>Stand back so the whole stack or wall is in the frame, in good daylight.</li>
          <li>Take 2 or 3 photos from different sides. Hidden rows are the biggest source of error.</li>
          <li>Enter any size you know: block size, wall length and height, heap dimensions. Known measurements make estimates far more accurate.</li>
        </ul>
      </section>
    </>
  );
}
