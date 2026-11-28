import { Mic, Volume2 } from 'lucide-react';

export default function TranscriptBar({ transcript, response, speaking }) {
  const hasContent = Boolean(transcript || response);

  return (
    <div className="rounded-2xl border border-stone-200/80 bg-white/85 px-3 py-2.5">
      {!hasContent && (
        <p className="text-[11px] leading-relaxed text-stone-400">
          Try: “Ramesh ne 450 ka udhaar liya.” ya “Ramesh ka kitna baaki hai?”
        </p>
      )}

      {transcript && (
        <div className="flex items-start gap-2">
          <Mic size={13} className="mt-0.5 shrink-0 text-stone-400" />
          <p className="text-[11px] leading-snug text-stone-500">
            “{transcript}”
          </p>
        </div>
      )}

      {response && (
        <div
          className={`flex items-start gap-2 ${
            transcript ? 'mt-2 border-t border-stone-100 pt-2' : ''
          }`}
        >
          <Volume2
            size={14}
            className={`mt-0.5 shrink-0 ${
              speaking ? 'text-brand' : 'text-stone-400'
            }`}
          />
          <p className="text-[12.5px] font-medium leading-snug text-stone-800">
            {response}
          </p>
        </div>
      )}
    </div>
  );
}
