import type { Metadata } from 'next';
import Link from 'next/link';
import When from '@/components/home/When';
import { CONTACT } from '@/lib/contact';
import { getDepartures } from '@/lib/home';
import { cldOptimize } from '@/lib/image';
import { photoCredits } from '@/lib/photo-credits';
import { formatDeparture } from '@/lib/recurrence';
import { ORG_ID, WEBSITE_ID, absoluteUrl, breadcrumbJsonLd, jsonLdString, pageMetadata } from '@/lib/seo';
import Lines from './Lines';
import Motion from './Motion';
import styles from './about.module.css';

export const metadata: Metadata = pageMetadata({
  title: 'About Us — The Team Behind Ghumakkars Group Trips',
  description:
    'Ghumakkars is a community of travellers running curated, safe and budget-friendly group trips across India. See why we started, who comes along and what we take care of.',
  path: '/about',
  ogHeadline: 'Travel that feels like family',
});

export const revalidate = 600; // same as /trips, so the next departure agrees

const aboutJsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: 'About Ghumakkars',
    url: absoluteUrl('/about'),
    about: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
  },
  breadcrumbJsonLd([{ name: 'About', path: '/about' }]),
];

/** Real Ghumakkars groups only, from the galleries of our own trips. No stock photos here. */
const CLOUD = 'https://res.cloudinary.com/dumhqc5k6/image/upload';
const GROUPS = {
  palace: `${CLOUD}/v1783008205/trips/xgcy0kyyr3ceagwqmhb0.jpg`,
  steps: `${CLOUD}/v1783008194/trips/j6baxduz0ihwt9r1l679.jpg`,
  valley: `${CLOUD}/v1794333454/trips/zi68m9mr8hqaeqq49kve.jpg`,
  snowline: `${CLOUD}/v1794331602/trips/az9ie7q0j8sdqi92btko.jpg`,
  hotel: `${CLOUD}/v1794333421/trips/xt9atc25yitnd1owtlji.jpg`,
  manikaran: `${CLOUD}/v1794333709/trips/wntq4yqgn1dz9sjlk14b.jpg`,
  camp: `${CLOUD}/v1794422421/trips/u8yioepu78jcfzrxakcl.jpg`,
  jibhi: `${CLOUD}/v1794397594/trips/mfkequr7mzsyz4pu7jks.png`,
};

const WALL = [
  { src: GROUPS.valley, place: 'Manali and Kasol', alt: 'Eleven travellers in a row with bare mountains and cloud behind them', big: true },
  { src: GROUPS.steps, place: 'Udaipur', alt: 'A group sitting together on the steps of a painted palace doorway', big: false },
  { src: GROUPS.camp, place: 'McLeodganj and Triund', alt: 'A group holding the Ghumakkars banner in front of camp tents', big: false },
  { src: GROUPS.hotel, place: 'Manali and Kasol', alt: 'A group with the Ghumakkars banner outside their hotel', big: false },
  { src: GROUPS.jibhi, place: 'Jibhi and Tirthan', alt: 'A group with the Ghumakkars banner outside a stone and wood guesthouse', big: false },
  { src: GROUPS.snowline, place: 'Manali and Kasol', alt: 'Six travellers below a slope with fresh snow on top', big: false },
  { src: GROUPS.manikaran, place: 'Manikaran, on the Kasol trip', alt: 'A group in front of the white arches of Manikaran Sahib', big: true },
];

const SWAPS = [
  ['Overpriced packages', 'One honest price', 'Each trip page lists what’s included and what’s not, and checkout shows the full total before you pay.'],
  ['Operators you can’t trust', 'Stays we check first', 'Our team vets each hotel and homestay before adding it. If we wouldn’t sleep there, you won’t either.'],
  ['Group chats that never decide', 'A plan that’s ready', 'The stays, the transport, the itinerary, the local contacts. You pick a trip and a date, and show up.'],
  ['Going alone and feeling it', 'Company from day one', 'About half of our bookings are for one person, so you’re unlikely to be the only one who came alone.'],
];

/** [the job, ours, yours]. Keep in line with what most trip pages list as included. */
const JOBS: [string, boolean, boolean][] = [
  ['Planning the route', true, false],
  ['Finding and checking the stays', true, false],
  ['The bus, the tolls, the parking', true, false],
  ['Breakfast and dinner on the days listed', true, false],
  ['A new plan when a road closes', true, false],
  ['Bringing a valid ID', false, true],
  ['Packing a bag', false, true],
  ['Making friends', true, true],
];

/** Road distance from Delhi, rounded (it varies a little by route). Nearest first; the furthest sets the scale in the CSS. */
const IMAGES = '/images/destinations';
const ROADS = [
  { name: 'Rishikesh', slug: 'rishikesh', km: 240, photo: `${IMAGES}/rishikesh/triveni-ghat-aarti.webp` },
  { name: 'Mussoorie', slug: 'mussorie', km: 280, photo: `${IMAGES}/landour/mussoorie-from-landour.webp` },
  { name: 'McLeodganj', slug: 'dharamshala', km: 480, photo: cldOptimize(GROUPS.camp, 800) },
  { name: 'Jibhi', slug: 'jibhi', km: 500, photo: cldOptimize(GROUPS.jibhi, 800) },
  { name: 'Kasol', slug: 'kasol', km: 520, photo: `${IMAGES}/kasol/tosh.webp` },
  { name: 'Manali', slug: 'manali', km: 540, photo: `${IMAGES}/solang/solang-snow.webp` },
  { name: 'Udaipur', slug: 'udaipur', km: 660, photo: cldOptimize(GROUPS.steps, 800) },
  { name: 'Spiti', slug: 'spiti', km: 730, photo: `${IMAGES}/spiti/key-monastery.webp` },
];

const Rules = () => (
  <div className={styles.rules} data-cells aria-hidden="true">
    {Array.from({ length: 12 }, (_, i) => <i key={i} />)}
  </div>
);

function Photo({ src, alt, sizes, eager, drift }: { src: string; alt: string; sizes: string; eager?: boolean; drift?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={cldOptimize(src, 900)}
      srcSet={[480, 900, 1400].map((w) => `${cldOptimize(src, w)} ${w}w`).join(', ')}
      sizes={sizes}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      {...(drift ? { 'data-drift': '' } : {})}
    />
  );
}

export default async function AboutPage() {
  const next = (await getDepartures())[0];

  return (
    <div className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(aboutJsonLd) }} />
      <Motion photos={ROADS.map((r) => r.photo)} />

      {/* ── Opening ── */}
      <section data-sec className={`${styles.sec} ${styles.hero}`}>
        <Rules />
        <div className={`${styles.wrap} ${styles.grid} ${styles.heroGrid}`}>
          <h1><span>Travel that </span><span>feels like </span><span>family.</span></h1>
          <p className={`${styles.heroText} ${styles.lede}`}>
            Curated, budget-friendly group trips across India, for people who want the real experience without the hassle of planning it.
          </p>
          <div className={styles.heroPhoto}>
            <Photo src={GROUPS.palace} alt="A Ghumakkars group under the carved ceiling of a palace on the Udaipur trip" sizes="(min-width: 900px) 30vw, 70vw" eager />
          </div>
        </div>
        <Lines
          paper="#e8dfff" from="167 139 250" to="67 20 150"
          peaks={[[0.55, 0.16, 0.16, 0.5], [0.46, 0.5, 0.13, 0.27], [0.67, 0.5, 0.13, 0.27], [0.98, 0.4, 0.12, 0.36], [0.02, 0.5, 0.11, 0.3], [0.25, 0.85, 0.14, 0.13], [0.84, 0.82, 0.15, 0.15]]}
        />
      </section>

      {/* ── The name ── */}
      <section data-sec className={`${styles.sec} ${styles.name}`}>
        <Rules />
        <div className={styles.wrap}>
          <h2 className="sr-only">What Ghumakkars means</h2>
          <span lang="hi" data-word className={styles.word}>घुमक्कड़</span>
          <dl className={`${styles.grid} ${styles.entry}`}>
            <dt>ghumakkar<small>noun, Hindi</small></dt>
            <dd>Someone who loves to wander and can’t stay in one place for long. From <i>ghoomna</i>, to roam.</dd>
            <dd>We added an “s”, because it’s better with company.</dd>
          </dl>
        </div>
      </section>

      {/* ── Why we started ── */}
      <section data-sec className={`${styles.sec} ${styles.why}`}>
        <Rules />
        <div className={styles.wrap}>
          <div className={`${styles.grid} ${styles.intro}`}>
            <h2>Why we started</h2>
            <div>
              <p className={styles.lede}>
                We grew up loving the mountains, the deserts and the coast. Getting there was the hard part: it was either expensive, or chaotic, or lonely. So we set out to fix four things.
              </p>
            </div>
          </div>
          <ul className={styles.swaps}>
            {SWAPS.map(([before, after, text]) => (
              <li key={before} data-show className={`${styles.grid} ${styles.swap}`}>
                <s>{before}<i aria-hidden="true"><span>{before}</span></i></s>
                <div><h3>{after}</h3><p>{text}</p></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Our groups ── */}
      <section data-sec className={`${styles.sec} ${styles.people}`}>
        <Rules />
        <div className={`${styles.wrap} ${styles.grid} ${styles.wall}`}>
          <div className={styles.wallText}>
            <h2>These are our own groups</h2>
            <p className={styles.lede}>Every photo here is from one of our trips. Solo travellers, couples, friends and families, on the same bus.</p>
            <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer" className={`${styles.btn} ${styles.solid} mt-6`}>See more on Instagram</a>
          </div>
          {WALL.map((p, i) => (
            <figure key={p.src} className={styles[`p${i + 1}`]}>
              <div data-show data-tilt className={styles.print}>
                <Photo src={p.src} alt={p.alt} sizes={p.big ? '(min-width: 900px) 55vw, 100vw' : '(min-width: 900px) 32vw, 70vw'} />
              </div>
              <figcaption>{p.place}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ── Who does what ── */}
      <section data-sec className={`${styles.sec} ${styles.split}`}>
        <Rules />
        <div className={`${styles.wrap} ${styles.grid}`}>
          <div className={styles.splitHead}>
            <h2><span className="block">You bring a bag. </span><span className="block">We do the rest.</span></h2>
            <p className={`${styles.lede} mt-5 max-w-md`}>Most trips also travel with a trip captain, and during a trip you can reach us on WhatsApp day and night in an emergency.</p>
          </div>
          <table className={styles.jobs}>
            <thead><tr><th><span className="sr-only">Job</span></th><th scope="col">Us</th><th scope="col">You</th></tr></thead>
            <tbody>
              {JOBS.map(([job, us, you]) => (
                <tr key={job} data-show className={styles.job}>
                  <th scope="row">{job}</th>
                  <td>{us ? <><i className={styles.dot} /><span className="sr-only">Yes</span></> : <i className={styles.none} />}</td>
                  <td>{you ? <><i className={`${styles.dot} ${styles.you}`} /><span className="sr-only">Yes</span></> : <i className={styles.none} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── How far we go ── */}
      <section data-sec className={`${styles.sec} ${styles.far}`}>
        <Rules />
        <div className={styles.wrap}>
          <div className={`${styles.grid} ${styles.intro}`}>
            <h2>How far we go</h2>
            <div>
              <p className={styles.lede}>By road from Delhi, where most trips start. Some also pick up in other cities, such as Chandigarh or Jaipur. Each line is ten kilometres.</p>
            </div>
          </div>
          <ul className={styles.roads}>
            {ROADS.map((r, i) => (
              <li key={r.slug}>
                <Link href={`/destinations/${r.slug}`} data-show data-peek={i} className={styles.road} style={{ '--km': r.km } as React.CSSProperties}>
                  <b>{r.name}</b>
                  <span>{r.km} km</span>
                  <i className={styles.bar} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── What to expect ── */}
      <section data-sec className={`${styles.sec} ${styles.expect}`}>
        <Rules />
        <div className={styles.wrap}>
          <div className={`${styles.grid} ${styles.intro}`}>
            <h2>What to expect from us</h2>
            <div><p className={styles.lede}>The good parts, and the parts we’d rather you hear from us before you pay.</p></div>
          </div>
          <ul className={`${styles.grid} ${styles.cards}`}>
            <li data-show className={styles.card} style={{ '--colour': '#8fcdf2' } as React.CSSProperties}>
              <svg viewBox="0 0 560 170" preserveAspectRatio="xMinYMid slice" className={styles.wind} aria-hidden="true">
                {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                  <path key={i} d={`M-120 ${20 + i * 22}${`q30 ${-26 + i * 3} 60 0t60 0`.repeat(8)}`} />
                ))}
              </svg>
              <h3>The weather has the last word</h3>
              <p>If a road or a trail turns unsafe, we may change the plan. If a trip can’t run, we first offer a safe alternative, a new date or trip credit.</p>
            </li>
            <li data-show className={styles.card} style={{ '--colour': '#ff9f8c' } as React.CSSProperties}>
              <svg viewBox="0 0 320 170" aria-hidden="true">
                <path d="M10 0V172M310 0V172" strokeWidth="8" />
                {[0, 1, 2].map((i) => (
                  <g key={i} transform={`translate(0 ${i * 58})`}>
                    <g className={styles.sleeper}>
                      <rect x="26" y="31" width="46" height="12" rx="6" />
                      <circle cx="54" cy="19" r="11" fill="currentColor" stroke="none" />
                      {[0, 1, 2, 3].map((n) => <path key={n} d={`M${76 + n * 9} 44c4 ${-24 + n * 6} 26 ${-32 + n * 8} 58 ${-29 + n * 7}S${206 - n * 6} ${28 + n * 3} ${262 - n * 10} ${20 + n * 6}q12 2 14 ${24 - n * 6}`} />)}
                    </g>
                    <path d="M10 49H310" strokeWidth="7" />
                  </g>
                ))}
              </svg>
              <h3>Rooms are shared</h3>
              <p>Usually two, three or four to a room. Each trip page shows the sharing on offer and what it costs.</p>
            </li>
            <li data-show className={styles.card} style={{ '--colour': '#74c9a0' } as React.CSSProperties}>
              <svg viewBox="0 0 280 170" className={styles.turn} aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <path key={i} d={`M8 ${12 + i * 14}H200a${73 - i * 14} ${73 - i * 14} 0 0 1 0 ${146 - i * 28}H48`} strokeWidth="5" />
                ))}
                <g fill="currentColor" stroke="none"><polygon points="8,137 50,104 50,170" /></g>
              </svg>
              <h3>If we cancel, it all comes back</h3>
              <p>When we call off a trip for our own reasons, such as too few travellers, you get 100% of what you paid us. <Link href="/refund-policy">Read the policy</Link></p>
            </li>
            <li data-show className={styles.card} style={{ '--colour': '#c6abf7' } as React.CSSProperties}>
              <svg viewBox="0 0 280 170" aria-hidden="true">
                <path className={styles.shackle} d="M102 82V44a38 38 0 0 1 76 0v38" strokeWidth="13" />
                <rect x="70" y="80" width="140" height="88" rx="10" fill="#c6abf7" strokeWidth="5" />
                {[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} d={`M82 ${92 + i * 11}H198`} />)}
              </svg>
              <h3>Seat-lock money stays with us</h3>
              <p>It holds a place someone else could have booked, so it’s non-refundable once your seat is confirmed.</p>
            </li>
            <li data-show className={styles.card} style={{ '--colour': '#ffb648' } as React.CSSProperties}>
              <svg viewBox="0 0 280 170" className={styles.plate} aria-hidden="true">
                {[78, 60, 42, 24].map((r) => <circle key={r} cx="140" cy="85" r={r} />)}
                <path d="M28 12v44M38 12v44M48 12v44M38 56v104M28 56h20" strokeWidth="5" />
                <path d="M242 160V12c-18 14-20 48-16 74h16" strokeWidth="5" />
              </svg>
              <h3>Local guides, family dhabas</h3>
              <p>We work with people who live there, so more of your money stays in the places we visit.</p>
            </li>
          </ul>
        </div>
      </section>

      {/* ── Business information ── */}
      <section data-sec className={`${styles.sec} ${styles.info}`}>
        <Rules />
        <div className={`${styles.wrap} ${styles.grid}`}>
          <h2>Business information</h2>
          <dl className={styles.facts}>
            <div><dt>Public merchant name</dt><dd>{CONTACT.brandName}</dd></div>
            <div><dt>Service category</dt><dd>Travel bookings and group trips</dd></div>
            <div><dt>Operating location</dt><dd>{CONTACT.address}</dd></div>
            <div><dt>Support</dt><dd><a href={`mailto:${CONTACT.supportEmail}`}>{CONTACT.supportEmail}</a></dd></div>
            <div><dt>Phone and WhatsApp</dt><dd><a href={CONTACT.phoneLink}>{CONTACT.phoneDisplay}</a></dd></div>
            <div><dt>Support hours</dt><dd>Mon to Sat, 9 AM to 9 PM<br />Sunday, 10 AM to 6 PM</dd></div>
          </dl>
        </div>
      </section>

      {/* ── Closing ── */}
      <section data-sec className={`${styles.sec} ${styles.end}`}>
        <Rules />
        <div className={styles.wrap}>
          <h2>Ready for your next trip?</h2>
          <p className={`${styles.endText} ${styles.lede}`}>
            {next
              ? <>The next group leaves <When date={next.dates[0]}>on {formatDeparture(next.dates[0], { weekday: 'long', day: 'numeric', month: 'long' })}</When>. Find a trip that fits your dates, or ask us anything first.</>
              : <>Find a trip that fits your dates, or ask us anything first.</>}
          </p>
          <div className={styles.pair}>
            <Link href="/trips" className={`${styles.btn} ${styles.sun}`}>Explore Trips</Link>
            <a href={CONTACT.whatsappLink} target="_blank" rel="noopener noreferrer" className={`${styles.btn} ${styles.clear}`}>Ask on WhatsApp</a>
          </div>
        </div>
        <Lines
          rise paper="#5419b5" from="140 92 240" to="255 217 79"
          peaks={[[0.2, 0.3, 0.17, 0.4], [0.4, 0.5, 0.14, 0.3], [0.63, 0.25, 0.16, 0.52], [0.8, 0.55, 0.13, 0.36], [0.96, 0.3, 0.13, 0.42], [0.05, 0.62, 0.13, 0.26], [0.52, 0.8, 0.13, 0.15]]}
        />
      </section>

      <p className={styles.credits}>
        Place photos from Wikimedia Commons:{' '}
        {ROADS.filter((r) => photoCredits[r.photo]).map((r, i) => {
          const c = photoCredits[r.photo];
          return <span key={r.slug}>{i > 0 && ', '}<a href={c.source} target="_blank" rel="noopener noreferrer">{c.author}</a> ({c.license})</span>;
        })}
        . Some are cropped.
      </p>
    </div>
  );
}
