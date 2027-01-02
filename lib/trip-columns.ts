/**
 * Every column of `trips` a browser or a public page may read. Use it instead of
 * `select('*')`: the WhatsApp group link is left out, and the database refuses it
 * to everyone but the server.
 */
export const TRIP_COLUMNS =
  'id, slug, title, description, short_description, full_description, destination, original_price, discounted_price, discount_percentage, seat_lock_price, payment_due_days_before, early_bird_price, early_bird_conditions, duration_days, duration_text, max_participants, current_participants, start_date, end_date, booking_deadline_date, is_recurring, recurrence_day, recurrence_weeks_ahead, custom_dates, date_settings, pickup_points, image_url, cover_image_url, gallery_images, highlights, free_perks, included_features, excluded_features, day_wise_itinerary, display_sections, addons_enabled, is_active, is_featured, status, booking_disabled, show_on_user_side, cancellation_reason, postponed_to_date, completed_at, actual_participants, scheduled_publish_at, published_at, created_at, updated_at';
