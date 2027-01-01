import s from '@/components/b2b/b2b.module.css';

/** The shape of a page while it is on its way, so a press answers at once. */
export default function Loading() {
  return (
    <div className={`${s.wrap} ${s.ghost}`} role="status">
      <span className="sr-only">Loading</span>
      <div className={s.head}><i style={{ width: 210, height: 36 }} /></div>
      <div className={s.overview}>
        <div className={s.card}><i style={{ width: '38%' }} /><i style={{ width: '92%' }} /><i style={{ width: '84%' }} /><i style={{ width: '64%' }} /></div>
        <div className={s.card}><i style={{ width: '52%' }} /><i style={{ width: '88%' }} /><i style={{ width: '70%' }} /></div>
      </div>
      <div className={`${s.card} mt-4`}><i style={{ width: '24%' }} /><i /><i style={{ width: '94%' }} /><i style={{ width: '78%' }} /></div>
    </div>
  );
}
