import { destinationsData } from '@/lib/destinations';

const COLOURS = ['#8fcdf2', '#ff9f8c', '#74c9a0', '#ffb648', '#b9e065', '#c6abf7', '#a5dfe6', '#ffd94f', '#f7966f', '#f79ac0', '#95aefa', '#f2c493'];

/** The colour of a guide: the same on its card and on its own page. */
export function colourOf(slug: string): string {
  return COLOURS[Math.max(0, Object.keys(destinationsData).indexOf(slug)) % COLOURS.length];
}
