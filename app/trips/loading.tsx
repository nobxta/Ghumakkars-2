import cardStyles from '@/components/trips/TripCard.module.css';
import styles from './trips.module.css';

// Shown the moment someone taps "Trips": the search bar and empty cards
// in their real places, so nothing jumps when the trips arrive.
export default function Loading() {
  return (
    <div className={`${styles.page} min-h-screen pb-16 pt-16 md:pb-24 md:pt-20`} aria-busy="true">
      <span className="sr-only" role="status">Loading trips</span>
      <div aria-hidden className="mx-auto max-w-[70rem] px-4 pt-5 sm:px-6 md:pt-8 lg:px-8">
        <div className={styles.bar} />
        <div className={`${cardStyles.list} animate-pulse motion-reduce:animate-none`}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className={cardStyles.card}>
              <div className={cardStyles.photo} />
              <div className={cardStyles.text}>
                <div className="h-5 w-4/5 rounded bg-[#ece6f8]" />
                <div className="mt-3 h-3.5 w-3/5 rounded bg-[#f3eff9]" />
                <div className="mt-2 h-3.5 w-1/2 rounded bg-[#f3eff9]" />
              </div>
              <div className={cardStyles.buy}>
                <div className={cardStyles.money}>
                  <div className="mt-2 h-6 w-24 rounded bg-[#ece6f8]" />
                  <div className="mt-2 h-3.5 w-28 rounded bg-[#f3eff9]" />
                </div>
                <div className={`${cardStyles.button} !bg-[#ece6f8]`}>&nbsp;</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
