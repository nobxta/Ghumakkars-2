import Link from 'next/link';
import { ArrowRight, ArrowUpRight, MapPin, MessageCircle } from 'lucide-react';
import BrandWordmark from '@/components/BrandWordmark';
import { CONTACT } from '@/lib/contact';
import styles from './Footer.module.css';

const destinationGuides = [
  { slug: 'manali', name: 'Manali' },
  { slug: 'kasol', name: 'Kasol' },
  { slug: 'rishikesh', name: 'Rishikesh' },
];

export default function Footer() {
  return (
    <footer id="site-footer" className={styles.footer}>
      <div className={`bk-safe-x mx-auto max-w-7xl lg:px-8 ${styles.inner}`}>
        <div className={styles.top}>
          <div>
            <Link href="/" aria-label="Ghumakkars home" className={styles.wordmark}>
              <BrandWordmark className="h-7 md:h-8" />
            </Link>
            <p className={styles.tagline}>Budget-friendly group trips across India.</p>
            <p className={styles.location}>
              <MapPin size={15} aria-hidden="true" />
              <span>{CONTACT.address}</span>
            </p>
          </div>
          <div className={styles.actions}>
            <Link href="/trips" className={styles.primary}>
              Browse trips <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <a className={styles.secondary} href={CONTACT.whatsappLink} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={17} aria-hidden="true" /> Chat on WhatsApp
            </a>
          </div>
        </div>

        <div className={styles.grid}>
          <nav aria-labelledby="footer-explore">
            <h2 id="footer-explore">Explore</h2>
            <ul className={styles.links}>
              <li><Link href="/about">About us</Link></li>
              <li><Link href="/referral">Refer &amp; earn</Link></li>
              <li>
                <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer">
                  Instagram <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-destinations">
            <h2 id="footer-destinations">Travel guides</h2>
            <ul className={styles.links}>
              {destinationGuides.map(({ slug, name }) => (
                <li key={slug}><Link href={`/destinations/${slug}`}>{name}</Link></li>
              ))}
              <li><Link href="/destinations">All travel guides</Link></li>
            </ul>
          </nav>
          <nav aria-labelledby="footer-support" className={styles.support}>
            <h2 id="footer-support">Trip support</h2>
            <ul className={styles.links}>
              <li><Link href="/#faq">Trip FAQs</Link></li>
              <li><Link href="/contact#support-hours">Contact &amp; support hours</Link></li>
              <li><a href={CONTACT.phoneLink}>Call {CONTACT.phoneDisplay}</a></li>
            </ul>
          </nav>
        </div>

        <div className={styles.legal}>
          <p>&copy; {new Date().getFullYear()} {CONTACT.brandName}</p>
          <nav aria-label="Policies">
            <ul className={styles.links}>
              <li><Link href="/terms">Terms</Link></li>
              <li><Link href="/privacy-policy">Privacy</Link></li>
              <li><Link href="/refund-policy">Refunds &amp; cancellations</Link></li>
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  );
}
