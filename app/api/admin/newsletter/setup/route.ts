import { loadPeople, loadTrips } from '@/lib/newsletter/data';
import { newsRoute } from '@/lib/newsletter/http';
import { listTemplates, todayInIndia } from '@/lib/newsletter/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Everything the "Create a mail" tab needs: the mails, the people and the trips. */
export async function GET() {
  return newsRoute(async (user) => {
    const [people, trips] = await Promise.all([loadPeople(), loadTrips()]);
    return { templates: listTemplates(), people, trips, today: todayInIndia(), me: user.email || '' };
  });
}
