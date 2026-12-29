'use client';

import { useEffect, useState, type ComponentType } from 'react';
import Link from 'next/link';
import Snow from './snow/Snow';
import styles from './home.module.css';

export type Card = { href: string; title: string; days: string; perDay: string; save: string; day: string; month: string; weekday: string; price: string; was: string; photo: string };

export function TripCard({ card }: { card: Card }) {
  return (
    <Link href={card.href} className={styles.trip}>
      <Snow />
      <span className={styles.tripPhoto}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={card.photo} alt="" loading="lazy" decoding="async" draggable={false} />
      </span>
      <span className={styles.tripDate}><span className="sr-only">Leaves </span>{card.weekday} <b>{card.day}</b> {card.month}</span>
      <span className={styles.tripText}>
        <h3>{card.title}</h3>
        <span className="mt-1 block">{card.days}{card.perDay && `, ${card.perDay} a day`}</span>
      </span>
      <span className={styles.tripPrice}>
        <b>{card.price}</b>
        {card.was && <><s>{card.was}</s> <i>Save {card.save}</i></>}
      </span>
    </Link>
  );
}

type Props = { cards: Card[]; children?: React.ReactNode };

/** A plain row of cards you can swipe, which turns into the 3D slider once its code has loaded. `children` sit under it. */
export default function TripCarousel({ cards, children }: Props) {
  const [Deck, setDeck] = useState<ComponentType<Props> | null>(null);
  useEffect(() => {
    import('./TripDeck').then((m) => setDeck(() => m.default)).catch(() => {});
  }, []);

  if (Deck && cards.length) return <Deck cards={cards}>{children}</Deck>;
  return (
    <>
      <div className={styles.row} hidden={!cards.length}>
        {cards.map((card) => <TripCard key={card.href} card={card} />)}
      </div>
      <div className={styles.controls}>{children}</div>
    </>
  );
}
