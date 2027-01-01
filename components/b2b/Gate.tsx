import Link from 'next/link';
import BrandWordmark from '@/components/BrandWordmark';
import Peaks from './Peaks';
import s from './b2b.module.css';

/** Around the pages a seller sees before they are in: login, invite, new password. */
export default function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.gate}>
      <div className={s.view}>
        <Link href="/" className={s.brand} aria-label="Ghumakkars home"><BrandWordmark white priority className="h-6" /><span>Sellers</span></Link>
        <h2>Our trips, your price</h2>
        <p>You pay us one B2B price for each traveller, and sell at any price you like. We run the trip.</p>
        <Peaks />
      </div>
      <div className={s.door}><div>{children}</div></div>
    </div>
  );
}
