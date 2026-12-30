import type { Metadata } from 'next';
import { absoluteUrl, breadcrumbJsonLd, jsonLdString, pageMetadata } from '@/lib/seo';
import { redirect } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import TripCard from '@/components/trips/TripCard';
import tripStyles from '@/components/trips/TripCard.module.css';
import { destinationsData, getDestination, nearbySlug } from '@/lib/destinations';
import { photoCredits } from '@/lib/photo-credits';
import { regionOf } from '@/lib/regions';
import { colourOf } from '../colours';
import Live, { TopPhotos, type Photo } from './Live';
import { tripsFor } from './trips';
import styles from './guide.module.css';

// Every guide is built ahead of time. Only its trips change, so it is refreshed every 10 minutes.
export const revalidate = 600;

function destinationJsonLd(d: NonNullable<ReturnType<typeof getDestination>>) {
  const url = absoluteUrl(`/destinations/${d.slug}`);
  const graph: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'TouristDestination',
      '@id': `${url}#place`,
      name: d.name,
      description: d.description,
      url,
      image: absoluteUrl(d.image),
      address: { '@type': 'PostalAddress', addressRegion: d.location, addressCountry: 'IN' },
      ...(d.topPlaces?.length
        ? {
            includesAttraction: d.topPlaces.map((p) => ({
              '@type': 'TouristAttraction',
              name: p.name,
              description: p.description,
            })),
          }
        : {}),
    },
    breadcrumbJsonLd([{ name: 'Travel guides', path: '/destinations' }, { name: d.name, path: `/destinations/${d.slug}` }]),
  ];
  if (d.faqs?.length) {
    graph.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: d.faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    });
  }
  return graph;
}

export function generateStaticParams() {
  return Object.keys(destinationsData).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const dest = getDestination(params.slug);
  if (!dest) return {};
  const also = dest.also?.split(' and ') ?? [];
  return pageMetadata({
    title: also.length && dest.plan
      ? `${[dest.name, ...also].join(', ').replace(/, ([^,]*)$/, ' & $1')} Travel Guide: ${dest.plan.days.length} Day Plan & Cost`
      : dest.plan && dest.cost
      ? `${dest.name} Travel Guide: Places to Visit, ${dest.plan.days.length} Day Plan & Cost`
      : `${dest.name} Travel Guide — Best Time, Places to Visit & Tips`,
    description: `${dest.name} travel guide: best time to visit (${dest.bestTime}), top places, food, culture and tips. ${dest.description}`,
    path: `/destinations/${dest.slug}`,
    image: dest.image,
    imageAlt: `${dest.name}, ${dest.location}`,
    type: 'article',
    keywords: [
      `${dest.name} travel guide`,
      `${dest.name} tourist places`,
      `best time to visit ${dest.name}`,
      `things to do in ${dest.name}`,
      `${dest.name} group trip`,
      `${dest.name} trip package`,
      ...(dest.plan ? [`${dest.name} itinerary`, `${dest.name} ${dest.plan.days.length} day trip`] : []),
      ...also.map((a) => `${a} travel guide`),
      ...(dest.trek ? [`${dest.trek.name} trek`, `${dest.trek.name} trek distance`] : []),
      ...(dest.trek?.pair ? [`${dest.trek.pair.name} trek`] : []),
      ...(dest.cost ? [`${dest.name} trip cost`] : []),
      ...(dest.reach ? [`${dest.reach.from} to ${dest.name}`] : []),
    ],
  });
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "March to June, October to February" → for each month, whether it is in there. */
function monthsIn(text: string): boolean[] {
  const on = MONTHS.map(() => false);
  for (const [, from, to] of text.matchAll(/([A-Z][a-z]+)(?: to ([A-Z][a-z]+))?/g)) {
    const a = MONTHS.indexOf(from), b = to ? MONTHS.indexOf(to) : a;
    if (a < 0 || b < 0) continue;
    for (let m = a; ; m = (m + 1) % 12) { on[m] = true; if (m === b) break; }
  }
  return on;
}

/** "~2,050 m" → "About 2,050 m" */
const about = (text: string) => text.replace(/~/g, 'about ').replace(/(\d) (k?m)\b/g, '$1\u00a0$2').replace(/^a/, 'A');

/** How many of the first cards are wide, so that rows of three always come out full. */
const wides = (n: number) => (n % 3 === 1 ? (n === 1 ? 0 : 4) : n % 3 === 2 ? 2 : 0);

const order = (i: number) => ({ '--i': i } as React.CSSProperties);

function Arrow() {
  return <svg viewBox="0 0 20 12" width="20" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6h17M13 1l5 5-5 5" /></svg>;
}

/** Udaipur's own look: the shapes its photos are cut to. The rest is under "Udaipur" in the CSS. */
function PalaceArches() {
  return (
    <svg width="0" height="0" aria-hidden="true" className={styles.shapes}>
      <clipPath id="arch" clipPathUnits="objectBoundingBox"><path d="M0.0000 1.0000V0.3763Q0.0000 0.3025 0.0347 0.2578Q0.0173 0.1764 0.1187 0.1656Q0.1430 0.0767 0.2522 0.0997Q0.3181 0.0033 0.4350 0.0602Q0.4450 0.0188 0.5000 0.0000Q0.5550 0.0188 0.5650 0.0602Q0.6819 0.0033 0.7478 0.0997Q0.8570 0.0767 0.8812 0.1656Q0.9827 0.1764 0.9653 0.2578Q1.0000 0.3025 1.0000 0.3763V1.0000Z" /></clipPath>
      <clipPath id="arches" clipPathUnits="objectBoundingBox"><path d="M0.0000 1.0000V0.3641Q0.0000 0.3162 0.0110 0.2866Q0.0047 0.2343 0.0378 0.2263Q0.0449 0.1696 0.0803 0.1832Q0.1009 0.1222 0.1385 0.1573Q0.1416 0.1303 0.1591 0.1179Q0.1766 0.1303 0.1798 0.1573Q0.2174 0.1222 0.2380 0.1832Q0.2733 0.1696 0.2805 0.2263Q0.3136 0.2343 0.3072 0.2866Q0.3183 0.3162 0.3183 0.3641V1.0000ZM0.3409 1.0000V0.2667Q0.3409 0.2155 0.3519 0.1827Q0.3439 0.1279 0.3787 0.1173Q0.3846 0.0589 0.4211 0.0707Q0.4411 0.0086 0.4793 0.0427Q0.4825 0.0133 0.5000 0.0000Q0.5175 0.0133 0.5207 0.0427Q0.5589 0.0086 0.5789 0.0707Q0.6154 0.0589 0.6213 0.1173Q0.6561 0.1279 0.6481 0.1827Q0.6591 0.2155 0.6591 0.2667V1.0000ZM0.6817 1.0000V0.3641Q0.6817 0.3162 0.6928 0.2866Q0.6864 0.2343 0.7195 0.2263Q0.7267 0.1696 0.7620 0.1832Q0.7826 0.1222 0.8202 0.1573Q0.8234 0.1303 0.8409 0.1179Q0.8584 0.1303 0.8615 0.1573Q0.8991 0.1222 0.9197 0.1832Q0.9551 0.1696 0.9622 0.2263Q0.9953 0.2343 0.9890 0.2866Q1.0000 0.3162 1.0000 0.3641V1.0000Z" /></clipPath>
    </svg>
  );
}

/** Dharamshala's own look: strings of prayer flags across the sky. Each hangs in a curve; the CSS does the wind. */
const FLAGS = Array.from({ length: 11 }, (_, i) => {
  const t = (i + 0.5) / 11;
  return { x: t * 512, y: 8 + 4 * 30 * t * (1 - t), turn: Math.atan((4 * 30 * (1 - 2 * t)) / 512) };
});

function PrayerFlags() {
  return (
    <div className={styles.flags} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((n) => (
        <div key={n}>
          <svg viewBox="0 0 512 60" width="512" height="60" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M0 8Q256 68 512 8" /></svg>
          {FLAGS.map((f, i) => (
            <i key={i} style={{ ...order(n * 11 + i), left: `${f.x.toFixed(1)}px`, top: `${f.y.toFixed(1)}px`, rotate: `${f.turn.toFixed(3)}rad` } as React.CSSProperties} />
          ))}
        </div>
      ))}
    </div>
  );
}

export default async function DestinationDetailPage({ params }: { params: { slug: string } }) {
  const d = getDestination(params.slug);

  // Unknown slug → home, preserving the previous router.push('/') behaviour.
  if (!d) redirect('/');
  // Old or alternative spelling → canonical URL.
  if (params.slug !== d.slug) redirect(`/destinations/${d.slug}`);

  const { title: tripsTitle, here, trips } = await tripsFor(d.slug, d.name, d.location);

  const places = d.topPlaces ?? [];
  const pictured = places.filter((p) => p.image);
  const others = places.filter((p) => !p.image);
  const top: Photo[] = (d.cardPhotos ?? [[d.name, d.image]]).map(([alt, src]) => ({ src, alt }));

  // Every photo on the page once, for the full-screen viewer.
  const photos: Photo[] = [...d.gallery, ...top, ...(d.trek ? [d.trek.photo, ...(d.trek.pair ? [d.trek.pair.photo] : [])] : []), ...pictured.map((p) => ({ src: p.image!, alt: p.name }))]
    .filter((p, i, all) => all.findIndex((q) => q.src === p.src) === i);
  const credits = photos.filter((p) => p.src in photoCredits).map((p) => ({ alt: p.alt, ...photoCredits[p.src] }));

  // Guides to read next: the ones named as nearby, then others in the same state.
  const all = Object.values(destinationsData);
  const near = d.nearbyDestinations.map(nearbySlug).filter((s): s is string => !!s);
  const next = [...near.map((s) => destinationsData[s]), ...all.filter((g) => regionOf(g.location) === regionOf(d.location)), ...all]
    .filter((g, i, list) => g.slug !== d.slug && list.indexOf(g) === i).slice(0, 4);
  const alsoNear = d.nearbyDestinations.filter((n) => !nearbySlug(n));

  const best = monthsIn(d.bestTime);
  const facts = [
    ['Best time', d.bestTime],
    ['How long', d.idealDuration],
    ['Height', d.altitude && about(d.altitude)],
    ['Nearest airport', d.nearestAirport && about(d.nearestAirport)],
  ].filter((f): f is [string, string] => !!f[1]);
  const menu = [
    places.length && ['places', 'Places'],
    d.trek && ['trek', d.trek.pair ? 'Treks' : `${d.trek.name} trek`],
    d.seasons?.length && ['when', 'Best time'],
    d.plan && ['plan', `${d.plan.days.length} day plan`],
    d.reach && ['reach', `From ${d.reach.from}`],
    d.cost && ['cost', 'Cost'],
    ['do', 'Things to do'],
    d.dayTrips?.length && ['around', 'Day trips'],
    d.food && ['food', 'Food'],
    ['culture', 'Culture'],
    d.gallery.length && ['photos', 'Photos'],
    ['tips', 'Tips'],
    d.faqs?.length && ['questions', 'Questions'],
    trips.length && ['trips', 'Trips'],
  ].filter((m): m is [string, string] => Array.isArray(m));

  return (
    <div data-guide className={`${styles.page} ${d.theme ? styles[d.theme] : ''} bk-app pt-16 md:pt-20`} style={{ '--colour': colourOf(d.slug) } as React.CSSProperties}>
      {/* Structured data: the place itself, breadcrumbs and FAQ rich results */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(destinationJsonLd(d)) }} />

      {d.theme === 'udaipur' && <PalaceArches />}

      <header className={styles.hero}>
        {d.theme === 'dharamshala' && <PrayerFlags />}
        <div className={`${styles.wrap} ${styles.heroIn}`}>
          <div className={styles.title}>
            <Link href="/destinations" className={styles.back}><Arrow />All travel guides</Link>
            <h1 style={{ '--n': Math.max(...d.name.split(' ').map((w) => w.length)), '--most': d.name.includes(' ') ? '6.5rem' : '9rem' } as React.CSSProperties}>{d.name}{d.also && <span className={styles.also}> with {d.also}</span>}</h1>
            <p>{d.location}</p>
            <Link href={trips.length ? '#trips' : '/trips'} className={styles.button}>{here ? `See ${tripsTitle.replace('Trips', 'trips')}` : 'See upcoming trips'}<Arrow /></Link>
          </div>
          <TopPhotos photos={top} />
          <div className={styles.ground}>
            {d.theme && <div className={styles.scene} aria-hidden="true">{Array.from({ length: d.theme === 'jibhi' ? 8 : 4 }, (_, i) => <i key={i} />)}</div>}
            <dl className={styles.facts}>
              {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </div>
        </div>
      </header>

      <nav className={styles.menu} aria-label="On this page">
        <div data-menu className={styles.wrap}>
          {menu.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </div>
      </nav>

      <section className={`${styles.wrap} ${styles.part} ${styles.intro}`}>
        <div className={styles.lead} data-rise>
          {(d.intro ?? [d.description]).map((p) => <p key={p}>{p}</p>)}
        </div>
        {d.whyVisit && (
          <div className={styles.why} data-rise style={order(1)}>
            <h2>Why visit {d.name}?</h2>
            <p>{d.whyVisit.text}</p>
            <ul className={styles.ticks}>{d.whyVisit.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
          </div>
        )}
      </section>

      {places.length > 0 && (
        <section id="places" className={`${styles.wrap} ${styles.part}`}>
          <h2 className={styles.heading}>Top places to visit</h2>
          {pictured.length > 0 && (
            <ul className={`${styles.grid} ${styles.places}`} data-wide={wides(pictured.length)}>
              {pictured.map((p, i) => (
                <li key={p.name} data-rise style={order(i % 3)}>
                  <button type="button" data-view={p.image} data-photo className={styles.photo} aria-label={`See the photo of ${p.name} in full`}>
                    <Image src={p.image!} alt={p.name} fill sizes="(min-width: 1000px) 600px, (min-width: 640px) 50vw, 80vw" />
                  </button>
                  <h3>{p.name}</h3>
                  {p.facts && <p className={styles.fact}>{p.facts}</p>}
                  <p>{p.description}</p>
                </li>
              ))}
            </ul>
          )}
          {others.length > 0 && (
            <ul className={styles.others}>
              {others.map((p, i) => <li key={p.name} data-rise style={order(i)}><h3>{p.name}</h3><p>{p.description}</p></li>)}
            </ul>
          )}
        </section>
      )}

      {d.trek && (
        <section id="trek" className={styles.trek}>
          <div className={`${styles.wrap} ${styles.part}`}>
            {d.trek.pair ? (
              <>
                <h2 className={styles.heading}>{d.trek.pair.title}</h2>
                <p className={styles.sub}>{d.trek.pair.choose}</p>
                <div className={styles.pair}>
                  {[d.trek, d.trek.pair].map((t, i) => (
                    <div key={t.name} data-rise style={order(i)}>
                      <button type="button" data-view={t.photo.src} data-photo className={styles.photo} aria-label={`See this photo in full: ${t.photo.alt}`}>
                        <Image src={t.photo.src} alt={t.photo.alt} fill sizes="(min-width: 640px) 600px, 100vw" />
                      </button>
                      <h3>{t.name}</h3>
                      {t.text.map((p) => <p key={p}>{p}</p>)}
                      <dl>
                        {t.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                      </dl>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className={styles.about}>
                <div>
                  <h2 className={styles.heading}>The {d.trek.name} trek</h2>
                  {d.trek.text.map((t) => <p key={t}>{t}</p>)}
                  <dl>
                    {d.trek.facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                  </dl>
                </div>
                <button type="button" data-view={d.trek.photo.src} data-photo data-rise className={styles.photo} aria-label={`See this photo in full: ${d.trek.photo.alt}`}>
                  <Image src={d.trek.photo.src} alt={d.trek.photo.alt} fill sizes="(min-width: 1000px) 600px, 100vw" />
                </button>
              </div>
            )}

            <div className={styles.climb}>
              <h3>{d.trek.pair ? `The walk to ${d.trek.name}` : 'The way up'}, part by part</h3>
              <ol style={{ '--steps': d.trek.stages.length } as React.CSSProperties}>
                {d.trek.stages.map((t, i) => <li key={t.name} data-rise style={order(i)}><h4>{t.name}</h4><p>{t.text}</p></li>)}
              </ol>
            </div>

            <div className={styles.rule} data-rise>
              <h3>{d.trek.rule.title}</h3>
              <ul className={styles.ticks}>{d.trek.rule.points.map((t) => <li key={t}>{t}</li>)}</ul>
              <p>{d.trek.rule.camping}</p>
            </div>

            <div className={styles.lists}>
              <div data-rise>
                <h3>What to carry</h3>
                <ul>{d.trek.carry.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
              <div data-rise style={order(1)} className={styles.single}>
                <h3>Stay safe</h3>
                <ul>{d.trek.safety.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            </div>
          </div>
        </section>
      )}

      {d.seasons && d.seasons.length > 0 && (
        <section id="when" className={styles.tinted}>
          <div className={`${styles.wrap} ${styles.part}`}>
            <h2 className={styles.heading}>Best time to visit</h2>
            <p className={styles.sub}>{d.bestTime}. The tall {d.theme === 'jibhi' ? 'trees' : 'bars'} are the best months.</p>
            <ol className={styles.months} data-rise>
              {MONTHS.map((m, i) => (
                <li key={m} data-best={best[i] || undefined} style={order(i)}>
                  <i aria-hidden="true" />
                  <span aria-hidden="true">{m.slice(0, 3)}</span>
                  <span className="sr-only">{m}{best[i] ? ', a good time to go' : ''}</span>
                </li>
              ))}
            </ol>
            <ul className={styles.seasons}>
              {d.seasons.map((s, i) => (
                <li key={s.name} data-rise style={order(i)}>
                  <h3>{s.name}</h3>
                  <p>{s.months}</p>
                  <ul className={styles.ticks}>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {d.plan && (
        <section id="plan" className={`${styles.wrap} ${styles.part}`}>
          <h2 className={styles.heading}>{d.plan.days.length} days in {d.name}</h2>
          <p className={styles.sub}>{d.plan.text}</p>
          <ol className={styles.days}>
            {d.plan.days.map((day, i) => (
              <li key={day.title} data-rise style={order(i)}>
                <h3><span>Day {i + 1}</span>{day.title}</h3>
                <dl>
                  {day.parts.map(([when, what]) => (
                    <div key={when}><dt>{when}</dt>{what.map((w) => <dd key={w}>{w}</dd>)}</div>
                  ))}
                </dl>
              </li>
            ))}
          </ol>
          {d.plan.note && <p className={styles.sub}>{d.plan.note}</p>}
        </section>
      )}

      {(d.reach || d.cost) && (
        <div className={styles.tinted}>
          {d.reach && (
            <section id="reach" className={`${styles.wrap} ${styles.part}`}>
              <h2 className={styles.heading}>{d.reach.from} to {d.name}</h2>
              <ul className={styles.rows}>
                {d.reach.ways.map((w) => (
                  <li key={w.name} data-rise>
                    <h3>{w.name}</h3>
                    <p><b>{w.time}</b><br />{w.fare}</p>
                    <p>{w.text} <b>Best for:</b> {w.best.charAt(0).toLowerCase() + w.best.slice(1)}.</p>
                  </li>
                ))}
              </ul>
              <p className={styles.sub}>{d.reach.tip}</p>
            </section>
          )}
          {d.cost && (
            <section id="cost" className={`${styles.wrap} ${styles.part} ${styles.cost}`}>
              <div>
                <h2 className={styles.heading}>What it costs</h2>
                <p className={styles.sub}>{d.cost.text}</p>
                <h3>Ways to spend less</h3>
                <ul className={styles.ticks}>{d.cost.tips.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
              <table data-rise>
                <thead><tr><th scope="col">Per person</th><th scope="col">Budget</th><th scope="col">Mid-range</th></tr></thead>
                <tbody>{d.cost.rows.map(([what, low, mid]) => <tr key={what}><th scope="row">{what}</th><td>{low}</td><td>{mid}</td></tr>)}</tbody>
                <tfoot><tr><th scope="row">Total</th><td>{d.cost.total[0]}</td><td>{d.cost.total[1]}</td></tr></tfoot>
              </table>
            </section>
          )}
        </div>
      )}

      <section id="do" className={`${styles.wrap} ${styles.part}`}>
        <h2 className={styles.heading}>Things to do</h2>
        {d.adventure && <p className={styles.sub}>{d.adventure.text}</p>}
        <ul className={styles.things}>
          {d.bestThings.items.map((t, i) => <li key={t.name} data-rise style={order(i)}><h3>{t.name}</h3><p>{t.description}</p></li>)}
        </ul>
        {d.adventure && (
          <div className={styles.lists}>
            <div data-rise>
              <h3>Activities</h3>
              <ul>{d.adventure.activities.map((a) => <li key={a}>{a}</li>)}</ul>
            </div>
            {!!d.adventure.treks?.length && (
              <div data-rise style={order(1)}>
                <h3>Popular treks</h3>
                <ul>{d.adventure.treks.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            )}
          </div>
        )}
      </section>

      {!!d.dayTrips?.length && (
        <section id="around" className={`${styles.wrap} ${styles.part}`}>
          <h2 className={styles.heading}>Day trips from {d.name}</h2>
          <p className={styles.sub}>Distances and driving times are one way.</p>
          <ul className={styles.rows}>
            {d.dayTrips.map((t) => <li key={t.name} data-rise><h3>{t.name}</h3><p><b>{t.distance}</b></p><p>{t.text}</p></li>)}
          </ul>
        </section>
      )}

      {d.food && (
        <section id="food" className={styles.food}>
          <div className={`${styles.wrap} ${styles.part}`}>
            <h2 className={styles.heading}>Food to try</h2>
            <p className={styles.sub}>{d.food.text}</p>
            <ul data-rise>{d.food.dishes.map((f, i) => <li key={f} style={order(i)}>{f}</li>)}</ul>
          </div>
        </section>
      )}

      <div className={styles.dark}>
        <section id="culture" className={`${styles.wrap} ${styles.part} ${styles.culture}`}>
          <div data-rise>
            <h2 className={styles.heading}>{d.culture.title}</h2>
            <p>{d.culture.description}</p>
          </div>
          <ul className={styles.ticks} data-rise style={order(1)}>{d.culture.highlights.map((h) => <li key={h}>{h}</li>)}</ul>
        </section>

        {d.gallery.length > 0 && (
          <section id="photos" className={`${styles.wrap} ${styles.part}`}>
            <h2 className={styles.heading}>Photos</h2>
            <ul className={`${styles.grid} ${styles.gallery}`}>
              {d.gallery.map((g, i) => (
                <li key={g.src} data-rise style={order(i)}>
                  <button type="button" data-view={g.src} data-photo className={styles.photo} aria-label={`See this photo in full: ${g.alt}`}>
                    <Image src={g.src} alt="" fill sizes="(min-width: 1000px) 400px, 60vw" />
                  </button>
                  <p>{g.alt}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className={`${styles.wrap} ${styles.part} ${styles.help}`}>
        <section id="tips">
          <h2 className={styles.heading}>Travel tips</h2>
          <ol className={styles.tips}>{d.tips.map((t) => <li key={t} data-rise>{t}</li>)}</ol>
        </section>
        {!!d.faqs?.length && (
          <section id="questions">
            <h2 className={styles.heading}>Questions people ask</h2>
            {d.faqs.map((f, i) => (
              <details key={f.q} className={styles.question} open={i === 0} data-rise>
                <summary>{f.q}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12" /></svg></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </section>
        )}
      </div>

      <section id="trips" className={styles.tinted}>
        <div className={`${styles.wrap} ${styles.part} ${trips.length && trips.length < 3 ? styles.few : ''}`}>
          <h2 className={styles.heading}>{trips.length ? tripsTitle : `Ready to see ${d.name}?`}</h2>
          <p className={styles.sub}>{trips.length ? (here ? 'Open for booking now.' : `No trip to ${d.name} is open right now. These are close by.`) : 'See where we are going next.'}</p>
          {trips.length > 0 && <ul className={`${tripStyles.list} ${styles.trips}`}>{trips.map((t) => <li key={t.id}><TripCard trip={t} /></li>)}</ul>}
          <div className={styles.buttons}>
            <Link href="/trips" className={styles.button}>See all trips<Arrow /></Link>
            <Link href="/auth/signup" className={styles.second}>Create an account</Link>
          </div>
        </div>
      </section>

      <section className={`${styles.wrap} ${styles.part}`}>
        <h2 className={styles.heading}>Where to go next</h2>
        {alsoNear.length > 0 && <p className={styles.sub}>Also near {d.name}: {alsoNear.join(', ')}.</p>}
        <ul className={styles.next}>
          {next.map((g, i) => (
            <li key={g.slug} data-rise style={{ ...order(i), '--colour': colourOf(g.slug) } as React.CSSProperties}>
              <span data-photo className={styles.photo}><Image src={g.cardPhotos?.[0][1] ?? g.image} alt="" fill sizes="(min-width: 1000px) 300px, 60vw" /></span>
              <h3><Link href={`/destinations/${g.slug}`}>{g.name}</Link></h3>
              <p>{g.idealDuration}<Arrow /></p>
            </li>
          ))}
        </ul>

        {credits.length > 0 && (
          <details className={styles.credits}>
            <summary>Photo credits</summary>
            <p>
              Photos via Wikimedia Commons:{' '}
              {credits.map((c, i) => (
                <span key={c.source}>
                  {i > 0 && ' · '}
                  {c.alt} by <a href={c.source} target="_blank" rel="noopener noreferrer">{c.author}</a> ({c.license})
                </span>
              ))}
            </p>
          </details>
        )}
      </section>

      <Live photos={photos} />
    </div>
  );
}
