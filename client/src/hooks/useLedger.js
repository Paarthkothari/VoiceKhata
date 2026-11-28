import { useCallback, useRef, useState } from 'react';
import { loadLedger, saveLedger } from '../services/ledger.js';

export function useLedger() {
  const [initial] = useState(() => loadLedger());
  const [ledger, setLedger] = useState(initial.state);
  const [warning, setWarning] = useState(initial.warning || null);
  const ledgerRef = useRef(initial.state);
  ledgerRef.current = ledger;

  const getLedger = useCallback(() => ledgerRef.current, []);

  const commit = useCallback((next) => {
    const result = saveLedger(next);
    if (!result.ok) return result;
    ledgerRef.current = next;
    setLedger(next);
    return result;
  }, []);

  const clearWarning = useCallback(() => setWarning(null), []);

  return { ledger, getLedger, commit, warning, clearWarning };
}
