import { scrollToPage } from '../scrollBus'

const SPECS: [string, string][] = [
  ['MTOW', '2.4 kg'],
  ['ENDURANCE', '41 min'],
  ['WIND TOLERANCE', '12 m/s'],
  ['INGRESS RATING', 'IP55'],
  ['C2 LINK RANGE', '8 km'],
  ['RTK ACCURACY', '±2 cm'],
  ['CHARGE TIME', '35 min'],
  ['ACOUSTIC SIGNATURE', '58 dB(A)'],
]

export default function Interface() {
  return (
    <div className="interface">
      {/* 0 — Hero */}
      <section className="section section--hero">
        <p className="tagline">AERO A-1 · INDUSTRIAL INSPECTION UAS</p>
        <h1 className="hero-title">
          Inspect the
          <br />
          <span className="accent">uninspectable.</span>
        </h1>
        <p className="hero-sub">
          A 2.4 kg autonomous airframe that climbs flare stacks, hugs turbine blades and reads
          bridge decks to ±2 cm — while your crew keeps both feet on the ground.
        </p>
        <button className="cta" onClick={() => scrollToPage(1)}>
          Begin flight check ↓
        </button>
        <div className="scroll-hint">
          <span className="scroll-hint__line" />
          <span className="scroll-hint__label">scroll</span>
        </div>
      </section>

      {/* 1 — Mission */}
      <section className="section section--left" data-num="01">
        <p className="kicker">01 — Mission</p>
        <h2>
          Bridges. Turbines.
          <br />
          Flare stacks.
        </h2>
        <p className="body">
          Places people shouldn't dangle. Every year, crews rope into confined stacks, ride
          baskets along bridge fascia and rappel down blades to look for cracks a camera could
          have found. The A-1 takes the rope team out of the equation: it locks onto the target,
          holds station in gusts, and brings back evidence — not anecdotes.
        </p>
        <p className="hint">→ hover the targets</p>
      </section>

      {/* 2 — Airframe */}
      <section className="section section--left" data-num="02">
        <p className="kicker">02 — Airframe</p>
        <h2>
          Built to be
          <br />
          taken apart.
        </h2>
        <p className="body">
          Carbon monocoque arms, 920KV brushless motors and 9-inch quick-lock props — every
          line-replaceable unit swaps in under ninety seconds with zero tools. IP55 sealing
          keeps the drizzle, dust and flare soot outside where they belong.
        </p>
        <p className="hint">→ scroll holds the exploded view · hover the drone</p>
      </section>

      {/* 3 — Sensors */}
      <section className="section section--right" data-num="03">
        <p className="kicker">03 — Sensor payload</p>
        <h2>
          Three eyes.
          <br />
          One gimbal.
        </h2>
        <div className="hud-cards">
          <div className="hud-card">
            <span className="hud-card__id">PAY-01</span>
            <strong>48MP RGB</strong>
            <p>1-inch CMOS · mechanical shutter · 4× lossless zoom for sub-millimetre crack mapping.</p>
          </div>
          <div className="hud-card">
            <span className="hud-card__id">PAY-02</span>
            <strong>LWIR THERMAL</strong>
            <p>640×512 radiometric core · 30 Hz · −20 °C to +550 °C for delamination and hot spots.</p>
          </div>
          <div className="hud-card">
            <span className="hud-card__id">PAY-03</span>
            <strong>LiDAR 905nm</strong>
            <p>120 m range · 240k pts/s · point clouds fused with RTK to ±2 cm absolute.</p>
          </div>
        </div>
      </section>

      {/* 4 — Autonomy */}
      <section className="section section--left" data-num="04">
        <p className="kicker">04 — Autonomy</p>
        <h2>
          Plans its
          <br />
          own path.
        </h2>
        <p className="body">
          Feed it a structure model and a no-fly buffer; the A-1 computes its own scan orbit,
          spaces its waypoints for full overlap and flies the route with centimetre discipline.
          If the wind argues, it re-plans mid-air. You watch the feed.
        </p>
        <div className="stat-row">
          <div>
            <strong>41</strong>
            <span>min endurance</span>
          </div>
          <div>
            <strong>±2</strong>
            <span>cm RTK hold</span>
          </div>
          <div>
            <strong>0</strong>
            <span>joysticks required</span>
          </div>
        </div>
      </section>

      {/* 5 — Specs */}
      <section className="section section--left" data-num="05">
        <p className="kicker">05 — Specifications</p>
        <h2>Numbers, not adjectives.</h2>
        <table className="specs">
          <tbody>
            {SPECS.map(([k, v]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 6 — Footer + landing */}
      <section className="section section--footer" data-num="06">
        <a className="demo-btn" href="mailto:demo@aero.systems">
          REQUEST A DEMO<span className="demo-btn__arrow">→</span>
        </a>

        <div className="datasheet">
          <div className="datasheet__col">
            <p className="datasheet__doc">AERO-A1-WEB-r2.6 · 2026-06</p>
            <p>CE — EN 4709-002 CLASS C2</p>
            <p>FCC PART 15 SUBPART B</p>
            <p>EASA C2 / OPEN A2 COMPLIANT</p>
          </div>
          <div className="datasheet__col datasheet__col--right">
            <p className="datasheet__doc">AERO SYSTEMS GMBH</p>
            <p>HALLE 7 · REIHERSTIEG 14</p>
            <p>21107 HAMBURG · GERMANY</p>
            <p>
              <a href="mailto:partners@aero.systems">DISTRIBUTOR INQUIRIES → partners@aero.systems</a>
            </p>
          </div>
        </div>

        <div className="footer-rule" aria-hidden="true" />
        <p className="microtext">
          © AERO Systems 2026 — flight logs available on request
          <span className="blink-block" aria-hidden="true" />
        </p>
      </section>
    </div>
  )
}
