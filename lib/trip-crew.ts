import type { SupabaseClient } from '@supabase/supabase-js';

/** Who runs one departure, and its bus. The admin's own record: never shown to travellers. */
export interface TripCrew {
  leader_name: string | null;
  leader_phone: string | null;
  bus_number: string | null;
  bus_note: string | null;
}

/** Server only. Null when nothing was filled in for that date. */
export async function crewOf(admin: SupabaseClient, tripId: string, date?: string | null): Promise<TripCrew | null> {
  if (!date) return null;
  const { data, error } = await admin.from('trip_departure_crew')
    .select('leader_name, leader_phone, bus_number, bus_note')
    .eq('trip_id', tripId).eq('departure_date', date.slice(0, 10)).maybeSingle();
  if (error) throw error;
  return data;
}
