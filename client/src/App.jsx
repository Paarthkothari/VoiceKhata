import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import Header from './components/Header.jsx';
import LedgerSummary from './components/LedgerSummary.jsx';
import CustomerList from './components/CustomerList.jsx';
import MicButton from './components/MicButton.jsx';
import ConfirmationCard from './components/ConfirmationCard.jsx';
import TranscriptBar from './components/TranscriptBar.jsx';
import ManualEntry from './components/ManualEntry.jsx';
import SummaryCard from './components/SummaryCard.jsx';
import ReminderCard from './components/ReminderCard.jsx';
import { useLedger } from './hooks/useLedger.js';
import { useVoiceSession } from './hooks/useVoiceSession.js';
import {
  getCustomerBalance,
  getDailySummary,
  getTotalOutstanding,
} from './services/ledger.js';
import { SAMPLE_COMMANDS, t } from './data/translations.js';

const LANG_KEY = 'voicekhata:lang';

function Notice({ tone = 'info', children, onDismiss }) {
  const isWarning = tone === 'warning';
  return (
    <div
      className={`mx-4 mt-3 flex items-start gap-2 rounded-2xl border px-3 py-2 text-[11px] leading-snug ${
        isWarning
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-stone-200 bg-white text-stone-600'
      }`}
    >
      {isWarning ? (
        <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
      ) : (
        <Info size={14} className="mt-0.5 shrink-0 text-stone-400" />
      )}
      <p className="flex-1">{children}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="grid h-4 w-4 shrink-0 place-items-center text-stone-400"
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}

export default function App() {
  const { ledger, getLedger, commit, warning, clearWarning } = useLedger();

  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem(LANG_KEY) || 'hi';
    } catch {
      return 'hi';
    }
  });

  const [apiStatus, setApiStatus] = useState({
    loading: true,
    voiceConfigured: false,
    unreachable: false,
  });

  const voice = useVoiceSession({
    getLedger,
    commitLedger: commit,
    lang,
    voiceConfigured: apiStatus.voiceConfigured,
  });

  useEffect(() => {
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Language preference is optional.
    }
  }, [lang]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/status')
      .then((response) => {
        if (!response.ok) throw new Error('Status unavailable');
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        setApiStatus({
          loading: false,
          voiceConfigured: Boolean(data.voiceConfigured),
          unreachable: false,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setApiStatus({
          loading: false,
          voiceConfigured: false,
          unreachable: true,
        });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const totalOutstandingPaise = useMemo(
    () => getTotalOutstanding(ledger),
    [ledger]
  );
  const daily = useMemo(() => getDailySummary(ledger, new Date()), [ledger]);
  const customers = useMemo(
    () =>
      ledger.customers.map((customer) => ({
        ...customer,
        balancePaise: getCustomerBalance(ledger, customer.id),
      })),
    [ledger]
  );

  const pending = voice.session.pending;
  const pendingCustomer = pending?.customerId
    ? ledger.customers.find((customer) => customer.id === pending.customerId)
    : null;
  const currentBalancePaise = pending?.customerId
    ? getCustomerBalance(ledger, pending.customerId)
    : 0;
  const expectedBalancePaise =
    pending?.kind === 'TRANSACTION' && pending.amountPaise
      ? pending.intent === 'ADD_CREDIT'
        ? currentBalancePaise + pending.amountPaise
        : currentBalancePaise - pending.amountPaise
      : 0;

  const controlsDisabled =
    Boolean(pending) ||
    voice.busy ||
    ['RECORDING', 'TRANSCRIBING', 'PROCESSING', 'EXECUTING'].includes(
      voice.session.status
    );

  useEffect(() => {
    const reminder = voice.session.reminder;
    if (reminder?.autoOpen && reminder.url) {
      window.open(reminder.url, '_blank', 'noopener,noreferrer');
      voice.markReminderOpened();
    }
  }, [voice.session.reminder?.id, voice.session.reminder?.autoOpen]);

  const voiceNoticeText = t(lang, 'voiceNotConfigured');
  const extraNotice =
    voice.notice && voice.notice !== voiceNoticeText ? voice.notice : null;

  return (
    <div className="min-h-dvh bg-cream">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col">
        <Header
          lang={lang}
          onLangChange={setLang}
          voiceConfigured={apiStatus.voiceConfigured}
          loading={apiStatus.loading}
        />

        <main className="flex-1 pb-[440px]">
          <LedgerSummary
            totalOutstandingPaise={totalOutstandingPaise}
            todayCreditPaise={daily.creditPaise}
            todayPaymentPaise={daily.paymentPaise}
          />

          {warning && (
            <Notice tone="warning" onDismiss={clearWarning}>
              {warning}
            </Notice>
          )}

          {!apiStatus.loading && !apiStatus.voiceConfigured && (
            <Notice tone="info">{voiceNoticeText}</Notice>
          )}

          {apiStatus.unreachable && (
            <Notice tone="info">
              Server status check failed. Sample commands and manual entry still
              work in this browser.
            </Notice>
          )}

          {extraNotice && (
            <Notice tone="warning" onDismiss={voice.clearNotice}>
              {extraNotice}
            </Notice>
          )}

          <CustomerList
            customers={customers}
            ledger={ledger}
            highlightCustomerId={voice.session.highlightCustomerId}
          />
        </main>

        <div className="fixed inset-x-0 bottom-0 z-30">
          <div className="mx-auto max-w-md border-t border-stone-200/80 bg-cream/95 px-4 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5 backdrop-blur">
            <div className="no-scrollbar max-h-[78dvh] space-y-2 overflow-y-auto">
              <SummaryCard
                summary={voice.session.summary}
                onDismiss={voice.dismissSummary}
              />

              <ReminderCard
                reminder={voice.session.reminder}
                onPhoneSubmit={voice.setReminderPhone}
                onDismiss={voice.dismissReminder}
                disabled={controlsDisabled}
              />

              <ConfirmationCard
                pending={pending}
                customerName={pendingCustomer?.name}
                currentBalancePaise={currentBalancePaise}
                expectedBalancePaise={expectedBalancePaise}
                onConfirm={voice.confirm}
                onCancel={voice.cancel}
                disabled={voice.busy}
              />

              <div aria-live="polite">
                <TranscriptBar
                  transcript={voice.session.lastTranscript}
                  response={voice.session.lastResponse?.text}
                  speaking={voice.speaking}
                />
              </div>

              <MicButton
                status={voice.session.status}
                speaking={voice.speaking}
                disabled={voice.busy}
                voiceConfigured={apiStatus.voiceConfigured}
                onClick={voice.toggleMic}
              />

              <div>
                <p className="mb-1 text-center text-[9px] font-semibold uppercase tracking-[0.13em] text-stone-400">
                  Sample commands
                </p>
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
                  {SAMPLE_COMMANDS.map((command) => (
                    <button
                      key={command.text}
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() =>
                        voice.submitText(command.text, 'sample')
                      }
                      className="shrink-0 rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] font-medium text-stone-600 active:bg-stone-50 disabled:opacity-40"
                    >
                      {command.text}
                    </button>
                  ))}
                </div>
              </div>

              <ManualEntry
                customers={customers}
                onCommand={(text) => voice.submitText(text, 'typed')}
                onManual={voice.submitManual}
                disabled={controlsDisabled}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
