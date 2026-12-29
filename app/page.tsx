import type { Metadata } from 'next';
import Link from 'next/link';
import AlpineHero from '@/components/home/AlpineHero';
import Ridge from '@/components/home/Ridge';
import Scroll from '@/components/home/Scroll';
import When from '@/components/home/When';
import TripCarousel, { type Card } from '@/components/home/TripCarousel';
import NewsletterForm from '@/components/home/NewsletterForm';
import styles from '@/components/home/home.module.css';
import Snow from '@/components/home/snow/Snow';
import WinterFinale from '@/components/winter/WinterFinale';
import WinterSeason from '@/components/winter/WinterSeason';
import { isWinter } from '@/components/winter/season';
import { CONTACT } from '@/lib/contact';
import { HOME_FAQS } from '@/lib/home-faqs';
import { IMG } from '@/lib/image';
import { CREDITED_PHOTOS, GROUP_PHOTOS, PLACES, REVIEWS, getDepartures, rupees, type Departure } from '@/lib/home';
import { photoCredits } from '@/lib/photo-credits';
import { formatDeparture } from '@/lib/recurrence';
import { absoluteUrl, jsonLdString, pageMetadata } from '@/lib/seo';

/**
 * The home page: a set of mountain ranges that rise over each other as you scroll
 * (components/home/Scroll.tsx). The snow ends by itself after winter (components/winter/season.ts).
 */
export async function generateMetadata(): Promise<Metadata> {
  const best = bestDeal(await getDepartures());
  return pageMetadata({
    title: best ? `Delhi Group Trips from ${rupees(best.perDay)} a Day | Ghumakkars` : 'Group Trips from Delhi | Ghumakkars',
    absoluteTitle: true,
    description: `${best ? `${best.title}: ${best.days} for ${rupees(best.price)}, stay and transport included. ` : ''}Small group trips to Manali, Kasol, Jibhi and Spiti. Come alone or with friends.`,
    path: '/',
    ogHeadline: best ? `Group trips from ${rupees(best.perDay)} a day` : 'Group trips from Delhi',
  });
}

export const revalidate = 600; // same as /trips, so dates and prices agree

/**
 * Every number on this page is worked out from the live trips, so it always matches checkout.
 * Keep it that way: a price nobody can book loses the visitor, and it is not legal to advertise.
 */
const bestDeal = (trips: Departure[]) => trips.filter((t) => t.perDay > 0).sort((a, b) => a.perDay - b.perDay || a.price - b.price)[0];

const TOSH = '/images/destinations/kasol/tosh.webp';
const BRIDGE = '/images/destinations/kasol/parvati-footbridge.webp';
const places = PLACES.map((p) => (p.photo === TOSH ? { ...p, photo: BRIDGE } : p)); // Tosh has its own place further down

export default async function Home() {
  const trips = await getDepartures();
  const next = trips[0];
  const best = bestDeal(trips);
  const saving = (t: Departure) => Math.max(0, t.original - t.price);
  const biggest = [...trips].sort((a, b) => saving(b) - saving(a))[0];
  const locks = trips.map((t) => t.seatLock).filter((n) => n > 0);
  const lock = locks.length ? rupees(Math.min(...locks)) : null;
  const sameLock = new Set(locks).size === 1; // otherwise say "from", as dearer trips hold more
  const day = (d: string, o: Intl.DateTimeFormatOptions) => formatDeparture(d, o);

  const cards: Card[] = trips.map((t) => ({
    href: t.href,
    title: t.title,
    days: t.days,
    perDay: t.perDay ? rupees(t.perDay) : '',
    save: saving(t) ? rupees(saving(t)) : '',
    date: t.dates[0],
    day: day(t.dates[0], { day: 'numeric' }),
    month: day(t.dates[0], { month: 'short' }),
    weekday: day(t.dates[0], { weekday: 'short' }),
    price: rupees(t.price),
    was: t.original > t.price ? rupees(t.original) : '',
    photo: t.photo,
  }));

  const upcoming = [...new Set(trips.flatMap((t) => t.dates))].sort().slice(0, 5);

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: HOME_FAQS.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Upcoming group trips',
      itemListElement: trips.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.title, url: absoluteUrl(t.href) })),
    },
  ];

  // The trip with the smallest seat lock, so the example ticket shows the same amount as the heading.
  const sample = trips.filter((t) => t.seatLock > 0).sort((a, b) => a.seatLock - b.seatLock)[0] || best;

  return (
    <div className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <WinterSeason on={isWinter()}>
        {/* ── Hero ── */}
        <section className={styles.hero}>
          <AlpineHero />
          <div data-away>
            <h1>Your next travel story <br />starts <em>this weekend.</em></h1>
            <p className={styles.heroText}>
              Group trips from Delhi{best && <> from <b>{rupees(best.perDay)} a day</b></>}, stay and transport included. Come alone, leave with friends.
            </p>
            <div className={`${styles.pair} mt-7 lg:mt-9 [@media(max-height:500px)]:!mt-4`}>
              <Link href="/trips" className={`${styles.btn} ${styles.solid}`}><Snow small />Explore Trips</Link>
              <a href="#how-it-works" className={`${styles.btn} ${styles.line}`}><Snow small />How It Works</a>
            </div>
          </div>
        </section>

        {/* ── From here each section is the next range, rising over the one before (Scroll.tsx) ── */}
        <div className="relative">
          <Scroll />

          {/* ── Trips ── */}
          <section id="trips" data-range className={`${styles.section} ${styles.first}`}>
            <div data-back>
            <div className={styles.wrap}>
              <div className={styles.head} data-in="up">
                <h2>Pick a date, <br />pack a bag</h2>
                <p className={styles.lede}>
                  {next && <>The next group leaves <When date={next.dates[0]}>on {day(next.dates[0], { weekday: 'long', day: 'numeric', month: 'long' })}</When>.</>}
                  {biggest && saving(biggest) > 0 && ` Save up to ${rupees(saving(biggest))}.`} Taxes are already in the price.
                </p>
              </div>
            </div>
            <div data-in="up" className="relative z-[2]">
              <TripCarousel cards={cards}>
                <Link href="/trips" className={`${styles.btn} ${styles.line}`}>View All Trips</Link>
              </TripCarousel>
              {isWinter() && cards.length > 0 && <p className={styles.psst}>Drag along the snow to roll a ball. Then stack two.</p>}
            </div>

            <div className={`${styles.wrap} mt-20 md:mt-32`}>
              <h3 className={styles.big} data-in="up">Or start with a place</h3>
              <ul className={styles.places}>
                {places.map((p, i) => (
                  <li key={p.slug} data-in="up" data-late={i * 26}>
                    <Link href={`/destinations/${p.slug}`} className={styles.place}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <span className={styles.placePhoto}><img src={p.photo} alt="" loading="lazy" decoding="async" /></span>
                      <b>{p.name}</b>
                      <small>{p.km} km from Delhi</small>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            </div>
          </section>

          {/* ── How it works ── */}
          <section id="how-it-works" data-range className={`${styles.section} ${styles.r1}`}>
            <Ridge seed={0.6} far="#cfc4f4" mid="#e2d9fb" />
            <div data-back className={styles.wrap}>
              <div className={styles.head} data-in="up">
                <h2>{lock ? <>Hold your seat <br />{sameLock ? 'for' : 'from'} <em>{lock}</em></> : <>You pick. <br />We plan.</>}</h2>
                <p className={styles.lede}>Pay the rest later. Three steps from here to the bus.</p>
              </div>
              <div className={styles.how} data-steps data-at="3">
                {sample && (
                  <div className={styles.ticket} aria-hidden="true">
                    <Snow />
                    <div className={styles.ticketTop}><span>Example booking</span><span>1 traveller</span></div>
                    <div className={styles.ticketTrip}>
                      <b>{sample.title}</b>
                      {day(sample.dates[0], { weekday: 'short', day: 'numeric', month: 'short' })}, {sample.days}
                      <span className={`${styles.fill} ${styles.stamp}`}>See you {day(sample.dates[0], { weekday: 'long' })}</span>
                    </div>
                    <div className={styles.ticketMoney}>
                      {sample.seatLock > 0
                        ? <><span>Pay now<b className={`${styles.fill} ${styles.fill2}`}>{rupees(sample.seatLock)}</b></span><span>Pay later<b className={`${styles.fill} ${styles.fill2}`}>{rupees(sample.price - sample.seatLock)}</b></span></>
                        : <span>Total<b className={`${styles.fill} ${styles.fill2}`}>{rupees(sample.price)}</b></span>}
                    </div>
                  </div>
                )}
                <ol>
                  {[
                    ['Pick a trip and a date', 'Most trips leave every Friday, with extra dates in the holidays. You see the full total before you pay.'],
                    ['Lock your seat', `Pay in full, or hold your place${lock ? ` from ${lock}` : ''} and pay the rest later, usually 5 days before you leave. The seat-lock amount is non-refundable.`],
                    ['Show up', 'Bring a valid ID and your bag. The stays, the transport and the plan are sorted.'],
                  ].map(([title, text], i) => (
                    <li key={title} data-step className={styles.step}>
                      <span aria-hidden="true">{i + 1}</span>
                      <div><h3>{title}</h3><p>{text}</p></div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          {/* ── What you get ── */}
          <section data-range className={`${styles.section} ${styles.r2}`}>
            <Ridge seed={2.1} far="#bfb0f0" mid="#d6caf9" />
            <div data-back className={styles.wrap}>
              <div className={styles.spread}>
                <div className={`${styles.photo} ${styles.wide}`} data-in="wipe">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-drift src={IMG.hero(GROUP_PHOTOS.jibhi)} alt="A Ghumakkars group holding their trip banner outside a guesthouse in Jibhi" loading="lazy" decoding="async" className="!object-[50%_85%]" />
                </div>
                <div data-in="up" data-late="60">
                  <h2>Come alone. About half our travellers do</h2>
                  <p className={`${styles.lede} mt-4 lg:mt-6`}>You’ll be in a group of 10 to 25. Big enough to have a good time, small enough to get to know people.</p>
                </div>
              </div>

              <ul className={styles.trio}>
                <li data-in="up">
                  <h3>We check every stay</h3>
                  <p>Our team vets each hotel and homestay before adding it. If we wouldn’t sleep there, you won’t either.</p>
                </li>
                <li data-in="up" data-late="40">
                  <h3>No surprise costs</h3>
                  <p>Each trip page lists what’s included and what’s not, and checkout shows the full total.</p>
                </li>
                <li data-in="up" data-late="80">
                  <h3>A group leaves nearly every week</h3>
                  {upcoming.length > 0 && (
                    <div className={styles.dates}>
                      {upcoming.map((d) => <time key={d} dateTime={d}>{day(d, { weekday: 'short' })}<b>{day(d, { day: 'numeric' })}</b>{day(d, { month: 'short' })}</time>)}
                    </div>
                  )}
                </li>
              </ul>

              <div className={`${styles.spread} ${styles.flip}`}>
                <div className="order-2 lg:order-1" data-in="up" data-late="60">
                  <h3 className={styles.big}>We go to where the road ends</h3>
                  <p className={`${styles.lede} mt-4`}>Think Tosh at the end of the valley road, not the same old Mall Road walk.</p>
                </div>
                <div className={`${styles.photo} ${styles.wide} order-1 lg:order-2`} data-in="wipe">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-drift src={TOSH} alt="Wooden houses in Tosh, at the end of the Parvati valley road" loading="lazy" decoding="async" />
                </div>
              </div>
            </div>
          </section>

          {/* ── Questions ── */}
          <section id="faq" data-range className={`${styles.section} ${styles.r3}`}>
            <Ridge seed={3.4} far="#ae9beb" mid="#c9b9f6" />
            <div data-back className={`${styles.wrap} ${styles.ask}`}>
              <div>
                <h2>Ask us anything</h2>
                <p className={`${styles.lede} mt-4 max-w-sm`}>Here’s what people usually ask before their first trip. For anything else, message us.</p>
                <a href={CONTACT.whatsappLink} target="_blank" rel="noopener noreferrer" className={`${styles.btn} ${styles.solid} mb-10 mt-6 lg:mb-0`}>Ask on WhatsApp</a>
              </div>
              <div className={styles.faq}>
                {HOME_FAQS.map((f) => (
                  <details key={f.id} name="faq" className={styles.qa}>
                    <summary>{f.question}</summary>
                    <div>
                      <p>{f.answer}</p>
                      {f.link && <Link href={f.link.href} className={`${styles.link} mt-2 inline-block py-2`}>{f.link.label}</Link>}
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </section>

          {/* ── Reviews: shows itself once lib/home.ts has some ── */}
          {REVIEWS.length > 0 && (
            <section data-range className={`${styles.section} ${styles.r3}`}>
              <div data-back className={styles.wrap}>
                <h2>From people who came</h2>
                <ul className={styles.trio}>
                  {REVIEWS.map((r) => (
                    <li key={r.name}>
                      <blockquote className="mb-4 text-lg leading-relaxed text-gray-800">“{r.quote}”</blockquote>
                      <h3>{r.name}</h3>
                      <p className="!mt-0">{r.trip}, {r.date}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* ── About, then the postcard ── */}
          <section id="about" data-range className={`${styles.section} ${styles.r4}`}>
            <Ridge seed={5.2} far="#9c84e6" mid="#bba7f3" />
            <div data-back className={styles.wrap}>
              <div className={`${styles.spread} ${styles.flip}`}>
                <div data-in="up">
                  <h2>Why we started</h2>
                  <div className={`${styles.lede} mt-5 max-w-xl space-y-4`}>
                    <p>We were tired of two things: overpriced tour packages that nickel-and-dime you, and the headache of planning a group trip where everyone has opinions but nobody wants to do the work.</p>
                    <p>So we handle everything. The stays, the transport, the itinerary, the local contacts. You pick a trip, pay, and show up. That’s it.</p>
                  </div>
                </div>
                <div className={`${styles.photo} ${styles.wide}`} data-in="wipe">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img data-drift src={IMG.hero(GROUP_PHOTOS.mcleodganj)} alt="A Ghumakkars group with their banner at camp near McLeodganj" loading="lazy" decoding="async" />
                </div>
              </div>

              <div className={`${styles.post} mt-20 md:mt-36`} data-in="up">
                <Snow />
                <div className={styles.card}>
                  <div>
                    <h2>We’ll write when new trips open</h2>
                    <p className={`${styles.lede} mt-3`}>No spam, just trip alerts. Unsubscribe whenever.</p>
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <span className={styles.postage} aria-hidden="true"><img src="/images/destinations/spiti/key-monastery.webp" alt="" loading="lazy" decoding="async" /></span>
                  <NewsletterForm />
                </div>
              </div>
            </div>
          </section>

          {/* ── The last stop ── */}
          <section data-range className={styles.ending}>
            <Ridge seed={7.3} far="#a184ee" mid="#8656e6" snow={0.55} />
            <WinterFinale />
            <div className={styles.wrap}>
              <h2>Where to next?</h2>
              <p className={`${styles.lede} mx-auto mt-6 max-w-xl text-white/90`}>
                {next && <>The next group leaves <When date={next.dates[0]}>on {day(next.dates[0], { weekday: 'long', day: 'numeric', month: 'long' })}</When>. </>}
                Creating an account takes 30 seconds. The memories? Those stick around.
              </p>
              <div className={`${styles.pair} mt-9`}>
                <Link href="/auth/signup" className={`${styles.btn} ${styles.white}`}><Snow small />Create Account</Link>
                <Link href="/trips" className={`${styles.btn} ${styles.clear}`}><Snow small />Browse Trips</Link>
              </div>
            </div>
          </section>
        </div>

        <p className="bg-white px-4 py-4 text-center text-xs leading-relaxed text-gray-500 [&_a]:underline">
          Destination photos from Wikimedia Commons:{' '}
          {[...CREDITED_PHOTOS, BRIDGE].map((src, i) => {
            const c = photoCredits[src];
            return c ? <span key={src}>{i > 0 && ', '}<a href={c.source} target="_blank" rel="noopener noreferrer">{c.author}</a> ({c.license})</span> : null;
          })}
          . Some are cropped.
        </p>
      </WinterSeason>
    </div>
  );
}
