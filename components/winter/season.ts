/**
 * SEASONAL: the winter design switches itself off after this moment.
 * To end sooner or later, change only this line. It is Indian time.
 */
const WINTER_ENDS = '2027-02-28T23:59:59+05:30';

export const isWinter = () => Date.now() <= Date.parse(WINTER_ENDS);
