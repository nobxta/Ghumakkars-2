import { H, W, near, range } from '@/components/home/Ridge';
import s from './b2b.module.css';

const back = range(4, 236, 330), front = range(7.7, 150, 230), ground = near(3);

/** The homepage's mountains at night, along the bottom of a dark card. */
export default function Peaks() {
  return (
    <svg className={s.peaks} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path d={back.rock} fill="#33206b" /><path d={back.snow} fill="#fff" fillOpacity={0.16} />
      <path d={front.rock} fill="#2b1a5e" /><path d={front.snow} fill="#fff" fillOpacity={0.1} />
      <path d={ground} fill="#1b1036" />
    </svg>
  );
}
