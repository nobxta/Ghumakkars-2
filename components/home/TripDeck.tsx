'use client';

import { useEffect, useRef, useState } from 'react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y, Autoplay, EffectCoverflow } from 'swiper/modules';
import { prefersStill } from './useWorld';
import { TripCard, type Card } from './TripCarousel';
import styles from './home.module.css';

/** The 3D slider. Loaded by TripCarousel once the page is running. */
export default function TripDeck({ cards, children }: { cards: Card[]; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [swiper, setSwiper] = useState<SwiperInstance | null>(null);
  // Looping needs more slides than fit on the widest screen, so a short list repeats.
  const slides = Array.from({ length: Math.ceil(12 / cards.length) }, () => cards).flat();

  // Moves by itself only while it is on screen, and never for visitors who prefer less motion.
  useEffect(() => {
    if (!swiper || !box.current || prefersStill()) return;
    const seen = new IntersectionObserver(([e]) => {
      if (swiper.destroyed) return;
      if (e.isIntersecting) swiper.autoplay.start();
      else swiper.autoplay.stop();
    });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [swiper]);

  return (
    <>
    {/* Once touched, it waits: nobody wants a card to leave while they play with its snow. */}
    <div ref={box} className={styles.deck} onPointerDownCapture={() => swiper?.autoplay.stop()}>
      <Swiper
        onSwiper={(s) => { s.autoplay.stop(); setSwiper(s); }}
        modules={[A11y, Autoplay, EffectCoverflow]}
        effect="coverflow"
        coverflowEffect={{ rotate: 0, stretch: 0, depth: 120, modifier: 1.2, slideShadows: false }}
        autoplay={{ delay: 4200, disableOnInteraction: false, pauseOnMouseEnter: true }}
        grabCursor
        centeredSlides
        loop
        speed={900}
        slidesPerView="auto"
        spaceBetween={14}
        breakpoints={{ 640: { spaceBetween: 22 }, 1024: { spaceBetween: 32 } }}
      >
        {slides.map((card, i) => (
          <SwiperSlide key={i}>
            <TripCard card={card} />
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
    <div className={styles.controls}>
      <button type="button" aria-label="Back one trip" className={styles.turn} onClick={() => swiper?.slidePrev()}>Back</button>
      {children}
      <button type="button" aria-label="Next trip" className={styles.turn} onClick={() => swiper?.slideNext()}>Next</button>
    </div>
    </>
  );
}
