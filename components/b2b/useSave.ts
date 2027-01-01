'use client';

import { useState } from 'react';

/** Sends something to the panel's API. `save` answers the data, or null after putting the problem in `error`. */
export function useSave() {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const save = async (what: string, method: 'POST' | 'PATCH' | 'DELETE', url: string, body?: unknown): Promise<any> => {
    setBusy(what);
    setError('');
    try {
      const res = await fetch(url, {
        method,
        ...(body instanceof FormData ? { body } : body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      setError(data.error || 'Something went wrong. Please try again.');
    } catch {
      setError('No connection. Check your internet and try again.');
    } finally {
      setBusy('');
    }
    return null;
  };
  return { busy, error, save };
}
