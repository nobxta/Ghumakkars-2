-- Customers can now delete their own account. Bookings that hold money must
-- survive that (accounting / refunds), so deleting the auth user detaches the
-- booking instead of cascading the delete. Each booking keeps its own
-- primary_passenger_* / contact_* details, so it stays identifiable.
-- (bookings.user_id is already nullable; payment_transactions.user_id is
-- already ON DELETE SET NULL.)
alter table public.bookings drop constraint if exists bookings_user_id_fkey;
alter table public.bookings
  add constraint bookings_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete set null;
