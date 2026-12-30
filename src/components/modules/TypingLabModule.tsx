import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Gauge, RotateCcw, Target, Timer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TYPING_PASSAGES } from '../../data/sampleData';
import type { Language, TypingSession } from '../../types/career';
import { createRecordId } from '../../services/careerService';
import { formatDateBD, localizeDigits } from '../../utils/formatters';
import { SectionHeader } from '../ui/SectionHeader';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { SampleNotice } from '../ui/SampleNotice';

export function TypingLabModule() {
  const { t, language, data, updateData } = useApp();
  const [practiceLang, setPracticeLang] = useState<Language>(language);
  const [passageIdx, setPassageIdx] = useState(0);
  const [input, setInput] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finished, setFinished] = useState(false);

  const passages = TYPING_PASSAGES[practiceLang];
  const passage = passages[passageIdx % passages.length];

  useEffect(() => {
    if (!startedAt || finished) return;
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.max(1, Math.floor((Date.now() - startedAt) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [startedAt, finished]);

  const metrics = useMemo(() => {
    const target = passage.text;
    let correct = 0;
    let errors = 0;
    for (let i = 0; i < input.length; i += 1) {
      if (input[i] === target[i]) correct += 1;
      else errors += 1;
    }
    const accuracy = input.length > 0 ? Math.round((correct / input.length) * 100) : 100;
    const minutes = Math.max(elapsedSeconds, 1) / 60;
    const words = correct / 5;
    const wpm = startedAt ? Math.round(words / minutes) : 0;
    return { correct, errors, accuracy, wpm };
  }, [input, passage.text, elapsedSeconds, startedAt]);

  const resetSession = (nextLang?: Language, nextIdx?: number) => {
    if (nextLang) setPracticeLang(nextLang);
    if (typeof nextIdx === 'number') setPassageIdx(nextIdx);
    setInput('');
    setStartedAt(null);
    setElapsedSeconds(0);
    setFinished(false);
  };

  const handleInputChange = (value: string) => {
    if (finished) return;
    if (!startedAt && value.length > 0) {
      setStartedAt(Date.now());
      setElapsedSeconds(1);
    }
    setInput(value);

    if (value.length >= passage.text.length) {
      const durationSeconds = Math.max(1, Math.floor((Date.now() - (startedAt ?? Date.now())) / 1000));
      let correct = 0;
      let errors = 0;
      for (let i = 0; i < value.length; i += 1) {
        if (value[i] === passage.text[i]) correct += 1;
        else errors += 1;
      }
      const wpm = Math.round(correct / 5 / (durationSeconds / 60));
      const accuracy = Math.round((correct / Math.max(1, value.length)) * 100);

      setElapsedSeconds(durationSeconds);
      setFinished(true);

      const session: TypingSession = {
        id: createRecordId('typing'),
        origin: 'user',
        language: practiceLang,
        passageTitle: passage.title,
        wpm,
        accuracy,
        durationSeconds,
        errors,
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      updateData((prev) => ({
        ...prev,
        typingSessions: [session, ...prev.typingSessions],
      }));
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <SectionHeader
        moduleId="typing"
        title={t.modules.typing.title}
        subtitle={t.modules.typing.subtitle}
        action={
          <SegmentedControl
            ariaLabel={t.common.language}
            value={practiceLang}
            onChange={(lang) => resetSession(lang, 0)}
            options={[
              { value: 'bn', label: 'বাংলা' },
              { value: 'en', label: 'English' },
            ]}
          />
        }
      />

      {/* Live metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card
          hoverable
          className="bg-gradient-to-br from-teal-50/90 via-white to-emerald-50/40 dark:from-teal-500/12 dark:via-[#131C2E] dark:to-emerald-500/5 border-teal-200/80 dark:border-teal-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">{t.typing.wpm}</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300">
                {localizeDigits(metrics.wpm, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Gauge className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-emerald-50/90 via-white to-green-50/40 dark:from-emerald-500/12 dark:via-[#131C2E] dark:to-green-500/5 border-emerald-200/80 dark:border-emerald-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {t.typing.accuracy}
              </p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {localizeDigits(metrics.accuracy, language)}%
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Target className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-blue-50/90 via-white to-indigo-50/40 dark:from-blue-500/12 dark:via-[#131C2E] dark:to-indigo-500/5 border-blue-200/80 dark:border-blue-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">{t.typing.time}</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                {localizeDigits(elapsedSeconds, language)}s
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm flex items-center justify-center shrink-0">
              <Timer className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
        <Card
          hoverable
          className="bg-gradient-to-br from-orange-50/90 via-white to-amber-50/40 dark:from-orange-500/12 dark:via-[#131C2E] dark:to-amber-500/5 border-orange-200/80 dark:border-orange-500/25"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">{t.typing.errors}</p>
              <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-orange-700 dark:text-orange-300">
                {localizeDigits(metrics.errors, language)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-sm flex items-center justify-center shrink-0">
              <AlertCircle className="h-[18px] w-[18px]" />
            </div>
          </div>
        </Card>
      </div>

      {/* Practice area */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#334155] dark:text-[#CBD5E1] min-w-0 leading-[1.5]">
            <span className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{passage.title}</span>
            <span aria-hidden="true">·</span>
            <span>{t.typing.targetSpeed}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => resetSession(practiceLang, (passageIdx + 1) % passages.length)}
            >
              {t.common.next}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => resetSession()}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.typing.restart}</span>
            </Button>
          </div>
        </div>

        {/* Highlighted target text */}
        <div className="p-4 sm:p-5 rounded-xl bg-[#F8FAFE] dark:bg-[#0E1626] border border-[#E4E9F2] dark:border-[#233047] text-base sm:text-lg leading-relaxed tracking-wide select-none break-words">
          {passage.text.split('').map((char, idx) => {
            let colorClass = 'text-[#64748B] dark:text-[#64748B]';
            if (idx < input.length) {
              colorClass =
                input[idx] === char
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-rose-600 dark:text-rose-400 underline decoration-rose-600 dark:decoration-rose-400 underline-offset-4';
            }
            return (
              <span key={idx} className={colorClass}>
                {char}
              </span>
            );
          })}
        </div>

        <textarea
          rows={3}
          value={input}
          disabled={finished}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={t.typing.placeholder}
          spellCheck={false}
          className="w-full rounded-xl bg-white dark:bg-[#0E1626] border border-[#DDE3EE] dark:border-[#2A3A56] px-4 py-3 text-sm sm:text-base text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-teal-600 dark:focus:border-teal-400 focus:ring-2 focus:ring-teal-500/15 disabled:opacity-70"
        />

        <p className="text-[13px] font-medium text-[#334155] dark:text-[#CBD5E1]">
          {finished ? (
            <span className="text-emerald-700 dark:text-emerald-400">
              {t.typing.finished} — {t.typing.savedToHistory}
            </span>
          ) : (
            t.typing.startTyping
          )}
        </p>
      </Card>

      {/* Recent sessions history */}
      <Card padded={false} className="overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-[#DDE4F0] dark:border-[#273651]">
          <h2 className="text-[15.5px] font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-[1.45]">
            {t.typing.recentSessions}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[500px]">
            <thead>
              <tr className="border-b border-[#DDE4F0] dark:border-[#273651] bg-[#F5F8FE] dark:bg-[#0E1626]/80 text-[13px] font-semibold text-[#334155] dark:text-[#CBD5E1]">
                <th className="py-3.5 px-4 sm:px-5">{t.typing.passageLabel}</th>
                <th className="py-3.5 px-4">{t.common.language}</th>
                <th className="py-3.5 px-4 text-right">{t.typing.wpm}</th>
                <th className="py-3.5 px-4 text-right">{t.typing.accuracy}</th>
                <th className="py-3.5 px-4 sm:px-5 text-right">{t.common.date}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE4F0] dark:divide-[#273651]">
              {data.typingSessions.slice(0, 8).map((s) => (
                <tr
                  key={s.id}
                  className="hover:bg-[#F5F8FD] dark:hover:bg-[#19243A] transition-colors duration-150"
                >
                  <td className="py-3.5 px-4 sm:px-5 text-[14.5px] font-medium text-[#0F172A] dark:text-[#F8FAFC] leading-[1.5]">
                    {s.passageTitle}
                    {s.origin === 'sample' && (
                      <span className="ml-2 text-xs text-[#475569] dark:text-[#94A3B8] font-normal">
                        · {t.common.sampleLabel}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[13px] text-[#334155] dark:text-[#CBD5E1]">
                    {s.language === 'bn' ? 'বাংলা' : 'English'}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[14.5px] font-mono tabular-nums font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {localizeDigits(s.wpm, language)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-[14px] font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1]">
                    {localizeDigits(s.accuracy, language)}%
                  </td>
                  <td className="py-3.5 px-4 sm:px-5 text-right text-[13px] font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                    {formatDateBD(s.date, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <SampleNotice hasSampleItems={data.typingSessions.some((s) => s.origin === 'sample')} />
    </div>
  );
}
