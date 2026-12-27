'use client';

/**
 * SEASONAL: tells every winter effect inside it whether to show.
 *
 * `on` is decided on the server so the page arrives complete, then checked again
 * in the browser in case the visitor was sent a copy saved before the end date.
 */
import { createContext, useContext, useEffect, useState } from 'react';
import { isWinter } from './season';

const WinterContext = createContext(false);
export const useWinter = () => useContext(WinterContext);

export default function WinterSeason({ on, children }: { on: boolean; children: React.ReactNode }) {
  const [winter, setWinter] = useState(on);
  useEffect(() => setWinter(isWinter()), []);
  return <WinterContext.Provider value={winter}>{children}</WinterContext.Provider>;
}
