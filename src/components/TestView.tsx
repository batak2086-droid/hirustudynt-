import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ClipboardList,
  Flag,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AppView } from '../types';

interface TestViewProps {
  courseId: number;
  contentId: number;
  initialTitle?: string;
  onNavigate: (view: AppView) => void;
}

interface QuestionItem {
  id: string | number;
  question: string;
  options: string[];
  correctIndex?: number;
}

interface TestPayload {
  title?: string;
  durationMinutes?: number;
  totalMarks?: number;
  questions?: QuestionItem[];
}

export function TestView({ courseId, contentId, initialTitle, onNavigate }: TestViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [test, setTest] = useState<TestPayload | null>(null);

  const [phase, setPhase] = useState<'intro' | 'active' | 'result'>('intro');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [secondsLeft, setSecondsLeft] = useState(1800);
  const [submitting, setSubmitting] = useState(false);
  const [scoreSummary, setScoreSummary] = useState<{
    correct: number;
    wrong: number;
    unanswered: number;
    total: number;
  } | null>(null);

  const fetchTest = useCallback(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/test?courseId=${courseId}&contentId=${contentId}`)
      .then((r) => r.json())
      .then((json) => {
        if (!json?.ok || !json?.test) {
          setError(
            json?.reason ||
              'This mock test paper is currently locked or unavailable on the upstream server.'
          );
          setTest(null);
        } else {
          setTest(json.test);
          setSecondsLeft((json.test.durationMinutes || 30) * 60);
        }
      })
      .catch(() => {
        setError('Unable to reach the test server right now.');
        setTest(null);
      })
      .finally(() => setLoading(false));
  }, [courseId, contentId]);

  useEffect(() => {
    fetchTest();
  }, [fetchTest]);

  // Countdown timer
  useEffect(() => {
    if (phase !== 'active') return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const questions = test?.questions || [];

  const handleSubmit = async () => {
    setSubmitting(true);
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    questions.forEach((q, idx) => {
      const pick = answers[idx];
      if (pick === undefined) unanswered++;
      else if (q.correctIndex !== undefined && pick === q.correctIndex) correct++;
      else wrong++;
    });

    try {
      await fetch('/api/test/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId, contentId, answers }),
      });
    } catch {
      // fallback to local calculation
    }

    setScoreSummary({ correct, wrong, unanswered, total: questions.length });
    setPhase('result');
    setSubmitting(false);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="relative z-10 mx-auto w-full max-w-4xl px-4 pt-6 pb-14 sm:px-6">
      <button
        type="button"
        onClick={() => onNavigate({ name: 'batch', courseId, tab: 'content' })}
        className="mb-5 inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-[#111114] px-3.5 text-xs font-medium text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Batch</span>
      </button>

      {loading ? (
        <div className="hiru-surface flex flex-col items-center justify-center rounded-2xl p-14 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-zinc-200" />
          <p className="mt-3 text-sm text-zinc-400">Loading mock test paper...</p>
        </div>
      ) : error || !test || questions.length === 0 ? (
        <div className="hiru-surface rounded-2xl p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-400">
            <ClipboardList className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-bold text-white">
            {initialTitle || `Mock Test #${contentId}`}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            {error || 'No interactive questions were returned for this test paper.'}
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={fetchTest}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-100 px-5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Test</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'batch', courseId, tab: 'content' })}
              className="inline-flex h-10 items-center rounded-lg border border-white/15 bg-zinc-900 px-5 text-xs font-medium text-zinc-200 hover:text-white cursor-pointer"
            >
              Return to Folder
            </button>
          </div>
        </div>
      ) : phase === 'intro' ? (
        <div className="hiru-surface rounded-2xl p-8">
          <p className="text-xs text-zinc-500">HIRU STYDY · Mock Assessment</p>
          <h1 className="font-display mt-1 text-2xl font-bold text-white">
            {test.title || initialTitle}
          </h1>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/[0.08] bg-[#16161a] p-4">
              <p className="text-xs text-zinc-500">Questions</p>
              <p className="font-mono mt-1 text-xl font-semibold text-white tabular-nums">
                {questions.length}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#16161a] p-4">
              <p className="text-xs text-zinc-500">Duration</p>
              <p className="font-mono mt-1 text-xl font-semibold text-white tabular-nums">
                {test.durationMinutes || 30} min
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#16161a] p-4">
              <p className="text-xs text-zinc-500">Total Marks</p>
              <p className="font-mono mt-1 text-xl font-semibold text-white tabular-nums">
                {test.totalMarks || questions.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPhase('active')}
            className="mt-8 inline-flex h-11 items-center justify-center rounded-lg bg-zinc-100 px-6 text-sm font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            Begin Mock Test
          </button>
        </div>
      ) : phase === 'active' ? (
        <div className="hiru-surface rounded-2xl p-6">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <span className="font-mono text-xs text-zinc-400 tabular-nums">
              Question {currentIdx + 1} of {questions.length}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-white tabular-nums">
              <Clock className="h-4 w-4 text-zinc-400" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
          </div>

          <div className="mt-6">
            <p className="text-base font-medium leading-relaxed text-zinc-100">
              {questions[currentIdx]?.question}
            </p>
            <div className="mt-5 space-y-2.5">
              {questions[currentIdx]?.options?.map((opt, idx) => {
                const selected = answers[currentIdx] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [currentIdx]: idx }))}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left text-sm transition-colors cursor-pointer ${
                      selected
                        ? 'border-white bg-zinc-800 text-white'
                        : 'border-white/10 bg-[#151519] text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <span className="font-mono text-xs text-zinc-400">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-5">
            <button
              type="button"
              onClick={() => {
                setMarked((prev) => {
                  const next = new Set(prev);
                  if (next.has(currentIdx)) next.delete(currentIdx);
                  else next.add(currentIdx);
                  return next;
                });
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium cursor-pointer ${
                marked.has(currentIdx)
                  ? 'border-white/40 bg-zinc-800 text-white'
                  : 'border-white/10 bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              <span>{marked.has(currentIdx) ? 'Marked' : 'Mark for Review'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="h-9 rounded-lg border border-white/10 bg-zinc-900 px-4 text-xs font-medium text-zinc-200 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => i + 1)}
                  className="h-9 rounded-lg bg-zinc-100 px-4 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="h-9 rounded-lg bg-zinc-100 px-5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  {submitting ? 'Grading...' : 'Submit Test'}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="hiru-surface rounded-2xl p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-zinc-100" />
          <h2 className="font-display mt-3 text-2xl font-bold text-white">Test Completed</h2>
          <div className="mt-6 grid grid-cols-3 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#151519] p-4">
              <p className="text-xs text-zinc-500">Correct</p>
              <p className="font-mono mt-1 text-2xl font-semibold text-white tabular-nums">
                {scoreSummary?.correct ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#151519] p-4">
              <p className="text-xs text-zinc-500">Incorrect</p>
              <p className="font-mono mt-1 text-2xl font-semibold text-zinc-300 tabular-nums">
                {scoreSummary?.wrong ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#151519] p-4">
              <p className="text-xs text-zinc-500">Skipped</p>
              <p className="font-mono mt-1 text-2xl font-semibold text-zinc-400 tabular-nums">
                {scoreSummary?.unanswered ?? 0}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'batch', courseId, tab: 'content' })}
            className="mt-7 inline-flex h-10 items-center rounded-lg bg-zinc-100 px-6 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            Return to Batch
          </button>
        </div>
      )}
    </div>
  );
}
