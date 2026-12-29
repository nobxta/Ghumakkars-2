const bone = 'rounded-lg bg-gray-200';
const card = 'rounded-2xl border border-gray-200 bg-white';

/** Same places and sizes as the real page, so nothing jumps when it arrives. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading the trip" className="min-h-screen bg-gray-50/60 pb-10 pt-14 sm:pt-16 md:pt-20">
      <div className="mx-auto grid max-w-[1200px] animate-pulse gap-3 px-4 pt-3 motion-reduce:animate-none sm:gap-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_344px] lg:px-8 lg:pt-6">
        <div>
          <div className="aspect-[16/10] max-h-[60vh] w-full rounded-[20px] bg-gray-200 sm:rounded-[24px] lg:aspect-[16/9]" />
          <div className="mt-3 grid grid-flow-col auto-cols-[calc((100%-32px)/5)] gap-2 overflow-hidden sm:auto-cols-[calc((100%-48px)/7)]">{[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="aspect-[4/3] rounded-xl bg-gray-200" />)}</div>
          <div className={`${bone} mt-4 h-7 w-3/5 sm:mt-6`} />
          <div className={`${bone} mt-2.5 h-4 w-2/5`} />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className={`${card} h-[58px] sm:h-[72px]`} />)}</div>
        </div>
        <div className={`${card} h-[340px] p-5`}>
          <div className={`${bone} h-8 w-1/2`} />
          <div className={`${bone} mt-6 h-[72px] w-full`} />
          <div className={`${bone} mt-6 h-12 w-full`} />
        </div>
      </div>
    </div>
  );
}
