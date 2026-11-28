import { useCallback, useEffect, useRef, useState } from 'react';
import { getRecorderMimeType } from '../services/audio.js';

export class RecorderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RecorderError';
    this.code = code;
  }
}

export function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState(null);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const stopPromiseRef = useRef(null);
  const resolveRef = useRef(null);
  const mountedRef = useRef(true);

  const release = useCallback(() => {
    streamRef.current?.getTracks?.().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    if (mountedRef.current) setRecording(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore teardown errors.
        }
      }
      streamRef.current?.getTracks?.().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  const start = useCallback(async () => {
    if (recorderRef.current) return false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new RecorderError(
        'UNSUPPORTED',
        'Microphone recording is not supported in this browser.'
      );
    }
    if (typeof MediaRecorder === 'undefined') {
      throw new RecorderError(
        'UNSUPPORTED',
        'Audio recording is not supported in this browser.'
      );
    }

    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
    } catch (err) {
      const denied =
        err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
      throw new RecorderError(
        denied ? 'PERMISSION_DENIED' : 'MIC_UNAVAILABLE',
        denied
          ? 'Microphone permission was denied.'
          : 'No microphone is available.'
      );
    }

    try {
      const mimeType = getRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onerror = () => {
        const resolve = resolveRef.current;
        resolveRef.current = null;
        stopPromiseRef.current = null;
        release();
        resolve?.(null);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const resolve = resolveRef.current;
        resolveRef.current = null;
        stopPromiseRef.current = null;
        release();
        resolve?.(blob.size > 0 ? blob : null);
      };

      streamRef.current = stream;
      recorderRef.current = recorder;
      recorder.start();
      setError(null);
      setRecording(true);
      return true;
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      throw new RecorderError(
        'RECORDER_FAILED',
        'Could not start recording.'
      );
    }
  }, [release]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return Promise.resolve(null);
    if (stopPromiseRef.current) return stopPromiseRef.current;

    stopPromiseRef.current = new Promise((resolve) => {
      resolveRef.current = resolve;

      if (recorder.state === 'inactive') {
        resolveRef.current = null;
        stopPromiseRef.current = null;
        release();
        resolve(null);
        return;
      }

      try {
        recorder.stop();
      } catch {
        resolveRef.current = null;
        stopPromiseRef.current = null;
        release();
        resolve(null);
      }
    });

    return stopPromiseRef.current;
  }, [release]);

  return { recording, error, setError, start, stop };
}
