export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="v2-cq grid gap-4">
      <div className="v2-sk h-10 w-56" />
      <div className="v2-kpis">{[0, 1, 2, 3].map((i) => <div key={i} className="v2-sk h-[134px] !rounded-[22px]" />)}</div>
      <div className="v2-sk h-[360px] !rounded-[22px]" />
    </div>
  );
}
