import { Loader2, Mic, Square } from 'lucide-react';

const LABELS = {
  IDLE: 'Tap to speak',
  RECORDING: 'Listening… tap to stop',
  TRANSCRIBING: 'Understanding…',
  PROCESSING: 'Thinking…',
  AWAITING_CONFIRMATION: 'Waiting for confirmation',
  AWAITING_SECOND_CONFIRMATION: 'Confirm again',
  AWAITING_CLARIFICATION: 'Need one more detail',
  EXECUTING: 'Saving…',
  RESPONDING: 'Ready',
  ERROR: 'Tap to try again',
};

export default function MicButton({
  status,
  speaking,
  disabled,
  voiceConfigured,
  onClick,
}) {
  const recording = status === 'RECORDING';
  const working = ['TRANSCRIBING', 'PROCESSING', 'EXECUTING'].includes(status);
  const isDisabled = disabled || working;

  let label = LABELS[status] || 'Tap to speak';
  if (speaking) label = 'Speaking…';
  if (!voiceConfigured && status === 'IDLE') {
    label = 'Voice off — use samples or type';
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={isDisabled}
        aria-label={recording ? 'Stop recording' : 'Start recording'}
        className={`relative grid h-[74px] w-[74px] place-items-center rounded-full text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
          recording
            ? 'mic-ring bg-red-600 shadow-red-600/25'
            : voiceConfigured
              ? 'bg-brand shadow-emerald-950/25'
              : 'bg-stone-400 shadow-stone-400/20'
        }`}
      >
        {working ? (
          <Loader2 size={28} className="animate-spin" />
        ) : recording ? (
          <Square size={24} fill="currentColor" />
        ) : (
          <Mic size={28} />
        )}
      </button>

      <p
        className={`text-[11px] font-medium ${
          recording ? 'text-red-600' : 'text-stone-500'
        }`}
      >
        {label}
      </p>
    </div>
  );
}
