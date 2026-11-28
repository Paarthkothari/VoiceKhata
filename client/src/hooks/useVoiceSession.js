import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelPending,
  confirmPending,
  createSession,
  handleManualEntry,
  handleReminderPhone,
  handleTimeout,
  handleTranscript,
  PENDING_TIMEOUT_MS,
} from '../services/dialog.js';
import { transcribeAudio } from '../services/transcription.js';
import { cancelSpeech, primeVoices, speak } from '../services/speech.js';
import { t } from '../data/translations.js';
import { useRecorder } from './useRecorder.js';

const RECORDING_LIMIT_MS = 15000;

function responseId() {
  return `resp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useVoiceSession({
  getLedger,
  commitLedger,
  lang,
  voiceConfigured,
}) {
  const recorder = useRecorder();
  const [session, setSession] = useState(createSession);
  const [speaking, setSpeaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  const sessionRef = useRef(session);
  const recorderRef = useRef(recorder);
  const langRef = useRef(lang);
  const voiceConfiguredRef = useRef(voiceConfigured);
  const getLedgerRef = useRef(getLedger);
  const commitRef = useRef(commitLedger);
  const busyRef = useRef(false);
  const timerRef = useRef(null);
  const mountedRef = useRef(true);

  sessionRef.current = session;
  recorderRef.current = recorder;
  langRef.current = lang;
  voiceConfiguredRef.current = voiceConfigured;
  getLedgerRef.current = getLedger;
  commitRef.current = commitLedger;

  useEffect(() => {
    primeVoices();
    const handler = () => primeVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.addEventListener?.('voiceschanged', handler);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', handler);
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimeout(timerRef.current);
      cancelSpeech();
      recorderRef.current?.stop?.();
    };
  }, []);

  const updateSession = useCallback((next) => {
    sessionRef.current = next;
    if (mountedRef.current) setSession(next);
  }, []);

  const speakResponse = useCallback(
    (response, status) => {
      if (!response) return;
      cancelSpeech();
      if (mountedRef.current) setSpeaking(true);
      speak(response.text, response.lang, {
        onEnd: () => {
          if (!mountedRef.current) return;
          setSpeaking(false);
          const current = sessionRef.current;
          if (
            status === 'RESPONDING' &&
            current.lastResponse?.id === response.id
          ) {
            updateSession({ ...current, status: 'IDLE' });
          }
        },
      });
    },
    [updateSession]
  );

  const applyResult = useCallback(
    (result, { sessionBefore }) => {
      const currentLedger = getLedgerRef.current();

      if (result.ledger !== currentLedger) {
        const save = commitRef.current(result.ledger);
        if (!save?.ok) {
          const language = langRef.current;
          const failed = {
            ...sessionBefore,
            status: sessionBefore.pending ? 'AWAITING_CONFIRMATION' : 'ERROR',
            lastResponse: {
              id: responseId(),
              text: t(language, 'storageError'),
              lang: language,
            },
            updatedAt: new Date().toISOString(),
          };
          updateSession(failed);
          setNotice(t(language, 'storageError'));
          speakResponse(failed.lastResponse, failed.status);
          return;
        }
      }

      updateSession(result.session);
      if (result.session.lastResponse) {
        speakResponse(result.session.lastResponse, result.session.status);
      }
    },
    [speakResponse, updateSession]
  );

  const runText = useCallback(
    (text, source = 'typed') => {
      if (
        busyRef.current ||
        recorderRef.current?.recording ||
        sessionRef.current.pending
      ) {
        return;
      }

      busyRef.current = true;
      if (mountedRef.current) setBusy(true);

      try {
        const sessionBefore = sessionRef.current;
        const ledger = getLedgerRef.current();
        cancelSpeech();
        if (mountedRef.current) setSpeaking(false);

        const result = handleTranscript({
          session: sessionBefore,
          ledger,
          text,
          now: new Date(),
          lang: langRef.current,
          source,
        });
        applyResult(result, { sessionBefore });
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applyResult]
  );

  const getDictionary = useCallback(() => {
    const ledger = getLedgerRef.current();
    const words = [];
    for (const customer of ledger.customers) {
      words.push(customer.name, ...(customer.aliases || []));
    }
    return [...new Set(words.filter(Boolean))].slice(0, 50);
  }, []);

  const finishListening = useCallback(async () => {
    clearTimeout(timerRef.current);
    const rec = recorderRef.current;
    if (!rec?.recording) return;

    updateSession({ ...sessionRef.current, status: 'TRANSCRIBING' });

    let blob = null;
    try {
      blob = await rec.stop();
    } catch {
      blob = null;
    }

    const language = langRef.current;

    if (!blob) {
      const failed = {
        ...sessionRef.current,
        status: 'ERROR',
        requestManual: true,
        lastResponse: {
          id: responseId(),
          text: t(language, 'empty'),
          lang: language,
        },
      };
      updateSession(failed);
      setNotice(t(language, 'empty'));
      speakResponse(failed.lastResponse, failed.status);
      return;
    }

    if (!voiceConfiguredRef.current) {
      const failed = {
        ...sessionRef.current,
        status: 'ERROR',
        requestManual: true,
        lastResponse: {
          id: responseId(),
          text: t(language, 'voiceNotConfigured'),
          lang: language,
        },
      };
      updateSession(failed);
      setNotice(t(language, 'voiceNotConfigured'));
      speakResponse(failed.lastResponse, failed.status);
      return;
    }

    try {
      const { transcript } = await transcribeAudio(blob, {
        language,
        dictionary: getDictionary(),
      });

      const sessionBefore = sessionRef.current;
      const result = handleTranscript({
        session: sessionBefore,
        ledger: getLedgerRef.current(),
        text: transcript,
        now: new Date(),
        lang: language,
        source: 'voice',
      });
      applyResult(result, { sessionBefore });
    } catch (error) {
      const key =
        error?.code === 'WISPR_KEY_NOT_SET'
          ? 'voiceNotConfigured'
          : 'networkError';
      const failed = {
        ...sessionRef.current,
        status: 'ERROR',
        requestManual: true,
        lastResponse: {
          id: responseId(),
          text: t(language, key),
          lang: language,
        },
      };
      updateSession(failed);
      setNotice(t(language, key));
      speakResponse(failed.lastResponse, failed.status);
    }
  }, [applyResult, getDictionary, speakResponse, updateSession]);

  const startListening = useCallback(async () => {
    if (busyRef.current || recorderRef.current?.recording) return;

    const language = langRef.current;
    if (!voiceConfiguredRef.current) {
      setNotice(t(language, 'voiceNotConfigured'));
      return;
    }

    cancelSpeech();
    if (mountedRef.current) setSpeaking(false);
    setNotice(null);

    updateSession({
      ...sessionRef.current,
      status: 'RECORDING',
      requestManual: false,
    });

    try {
      await recorderRef.current.start();
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        finishListening();
      }, RECORDING_LIMIT_MS);
    } catch (error) {
      const key =
        error?.code === 'PERMISSION_DENIED' ? 'micDenied' : 'networkError';
      const failed = {
        ...sessionRef.current,
        status: 'ERROR',
        requestManual: true,
        lastResponse: {
          id: responseId(),
          text: t(language, key),
          lang: language,
        },
      };
      updateSession(failed);
      setNotice(t(language, key));
      speakResponse(failed.lastResponse, failed.status);
    }
  }, [finishListening, speakResponse, updateSession]);

  const toggleMic = useCallback(() => {
    if (recorderRef.current?.recording) {
      finishListening();
    } else {
      startListening();
    }
  }, [finishListening, startListening]);

  const confirm = useCallback(() => {
    if (busyRef.current) return;
    busyRef.current = true;
    if (mountedRef.current) setBusy(true);

    try {
      cancelSpeech();
      if (mountedRef.current) setSpeaking(false);
      const sessionBefore = sessionRef.current;
      const ledger = getLedgerRef.current();
      const result = confirmPending({
        session: sessionBefore,
        ledger,
        now: new Date(),
        lang: langRef.current,
      });
      applyResult(result, { sessionBefore });
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }, [applyResult]);

  const cancel = useCallback(() => {
    if (busyRef.current) return;
    busyRef.current = true;
    if (mountedRef.current) setBusy(true);

    try {
      cancelSpeech();
      if (mountedRef.current) setSpeaking(false);
      const sessionBefore = sessionRef.current;
      const ledger = getLedgerRef.current();
      const result = cancelPending({
        session: sessionBefore,
        ledger,
        lang: langRef.current,
      });
      applyResult(result, { sessionBefore });
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }, [applyResult]);

  const submitManual = useCallback(
    (payload) => {
      if (busyRef.current) return;
      busyRef.current = true;
      if (mountedRef.current) setBusy(true);

      try {
        cancelSpeech();
        if (mountedRef.current) setSpeaking(false);
        const sessionBefore = sessionRef.current;
        const ledger = getLedgerRef.current();
        const result = handleManualEntry({
          session: sessionBefore,
          ledger,
          ...payload,
          now: new Date(),
          lang: langRef.current,
          source: 'manual',
        });
        applyResult(result, { sessionBefore });
      } finally {
        busyRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
    },
    [applyResult]
  );

  const setReminderPhone = useCallback(
    (phone) => {
      const sessionBefore = sessionRef.current;
      const ledger = getLedgerRef.current();
      const result = handleReminderPhone({
        session: sessionBefore,
        ledger,
        phone,
        now: new Date(),
        lang: langRef.current,
      });
      applyResult(result, { sessionBefore });
    },
    [applyResult]
  );

  const markReminderOpened = useCallback(() => {
    const current = sessionRef.current;
    if (!current.reminder?.autoOpen) return;
    updateSession({
      ...current,
      reminder: { ...current.reminder, autoOpen: false },
    });
  }, [updateSession]);

  const dismissSummary = useCallback(() => {
    updateSession({ ...sessionRef.current, summary: null });
  }, [updateSession]);

  const dismissReminder = useCallback(() => {
    updateSession({ ...sessionRef.current, reminder: null });
  }, [updateSession]);

  const clearNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    const pending = session.pending;
    if (!pending) return undefined;

    const createdAt = new Date(pending.createdAt).getTime();
    const elapsed = Number.isNaN(createdAt) ? 0 : Date.now() - createdAt;
    const remaining = Math.max(1000, PENDING_TIMEOUT_MS - elapsed);

    const id = setTimeout(() => {
      const sessionBefore = sessionRef.current;
      if (!sessionBefore.pending) return;
      const result = handleTimeout({
        session: sessionBefore,
        ledger: getLedgerRef.current(),
        now: new Date(),
        lang: langRef.current,
      });
      applyResult(result, { sessionBefore });
    }, remaining);

    return () => clearTimeout(id);
  }, [session.pending, applyResult]);

  return {
    session,
    speaking,
    busy,
    notice,
    clearNotice,
    toggleMic,
    submitText: runText,
    confirm,
    cancel,
    submitManual,
    setReminderPhone,
    markReminderOpened,
    dismissSummary,
    dismissReminder,
  };
}
