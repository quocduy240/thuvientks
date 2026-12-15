import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  LayoutGrid,
  LineChart,
  Loader2,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  fetchOnlineExamRoomEdge,
  solveQuestionNowEdge,
  submitOnlineExamRoomEdge,
  type AiQuestionSolutionRecord,
  type PublicOnlineExamRoom,
} from "../adapters/cloudflareEdgeClient";
import type { MoetQuestionGradeDetail } from "../core/moet-matrix-engine";
import { MathRenderer } from "../modules/vinatest/MathRenderer";
import type { MultipleChoiceQuestion } from "../modules/vinatest/vinatest-types";
import { useThemeMode } from "./ThemeAndPwaControls";
import { ExamFocusToolbar } from "./exam/ExamFocusToolbar";
import { MathScratchpadDrawer } from "./exam/MathScratchpadDrawer";
import { ZpdRemedialCard, type ZpdWrongSignal } from "./exam/ZpdRemedialCard";

const LazyInteractiveGraphLab = React.lazy(() =>
  import("./exam/InteractiveGraphLab").then((m) => ({
    default: m.InteractiveGraphLab,
  })),
);

export interface OnlineExamRoomViewProps {
  accessCode: string;
  uid: string | null;
  displayName: string;
  fallbackQuestionPool?: MultipleChoiceQuestion[];
  onExitToHome: () => void;
  onFallbackToCatalog?: (codeOrSlug: string) => void;
}

const QUICK_MATH_SYMBOLS = ["-", ",", ".", "/", "√", "π", "^"] as const;

interface CbtDraftPayload {
  answers: Record<string, unknown>;
  studentName?: string;
  studentClass?: string;
  tabSwitchCount?: number;
  savedAt: number;
}

function getDraftStorageKey(accessCode: string, variantCode: string): string {
  return `tks_cbt_draft_${accessCode.trim().toUpperCase()}_${variantCode || "101"}`;
}

function countDraftAnswers(ans: Record<string, unknown>): number {
  return Object.values(ans).filter((val) => {
    if (val === undefined || val === null || val === "") return false;
    if (typeof val === "object") return Object.keys(val as Record<string, unknown>).length > 0;
    return true;
  }).length;
}

function formatClockSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export const OnlineExamRoomView: React.FC<OnlineExamRoomViewProps> = ({
  accessCode,
  uid,
  displayName,
  fallbackQuestionPool = [],
  onExitToHome,
  onFallbackToCatalog,
}) => {
  const { theme, setTheme } = useThemeMode();
  const [loading, setLoading] = useState(true);
  const [room, setRoom] = useState<PublicOnlineExamRoom | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>("");
  const [studentName, setStudentName] = useState<string>(
    uid && displayName && displayName !== "Học viên Khai Sáng" ? displayName : "",
  );
  const [studentClass, setStudentClass] = useState<string>("12A1");
  const [phase, setPhase] = useState<"gate" | "taking" | "submitted">("gate");
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [showScratchpad, setShowScratchpad] = useState<boolean>(false);
  const [openGraphUid, setOpenGraphUid] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [restoredDraftCount, setRestoredDraftCount] = useState<number>(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [result, setResult] = useState<{
    submissionId: string;
    submittedAt: string;
    score10: number;
    totalEarned: number;
    totalPossible: number;
    details: MoetQuestionGradeDetail[];
  } | null>(null);

  const [aiSolutions, setAiSolutions] = useState<Record<string, AiQuestionSolutionRecord>>({});
  const [solvingIds, setSolvingIds] = useState<Record<string, boolean>>({});
  const [solveErrors, setSolveErrors] = useState<Record<string, string>>({});

  const startedAtRef = useRef<number>(Date.now());
  const idempotencyKeyRef = useRef<string>(
    `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
  );

  const activeVariantCode = room?.variant?.variantCode || selectedVariant || "101";

  const restoreDraftForVariant = useCallback(
    (code: string, variantCode: string) => {
      try {
        const raw = window.localStorage.getItem(getDraftStorageKey(code, variantCode));
        if (!raw) {
          setRestoredDraftCount(0);
          return;
        }
        const parsed = JSON.parse(raw) as CbtDraftPayload;
        if (parsed && parsed.answers && typeof parsed.answers === "object") {
          const cnt = countDraftAnswers(parsed.answers);
          if (cnt > 0) {
            setAnswers(parsed.answers);
            setRestoredDraftCount(cnt);
          } else {
            setRestoredDraftCount(0);
          }
          if (parsed.studentName && !studentName) setStudentName(parsed.studentName);
          if (parsed.studentClass) setStudentClass(parsed.studentClass);
          if (typeof parsed.tabSwitchCount === "number") setTabSwitchCount(parsed.tabSwitchCount);
        }
      } catch {
        setRestoredDraftCount(0);
      }
    },
    [studentName],
  );

  const loadRoom = useCallback(
    async (variantOverride?: string) => {
      setLoading(true);
      setErrorMsg(null);
      const data = await fetchOnlineExamRoomEdge(accessCode, variantOverride);
      setRoom(data);
      const resolvedVar =
        data?.variant?.variantCode || data?.availableVariantCodes?.[0] || variantOverride || "101";
      setSelectedVariant(resolvedVar);
      if (data?.durationMinutes) {
        setRemainingSeconds(Math.max(60, data.durationMinutes * 60));
      }
      if (data) {
        restoreDraftForVariant(data.accessCode, resolvedVar);
      }
      setLoading(false);
    },
    [accessCode, restoreDraftForVariant],
  );

  useEffect(() => {
    void loadRoom();
  }, [loadRoom]);

  // Persist localStorage draft automatically while taking exam
  useEffect(() => {
    if (phase !== "taking" || !room) return;
    try {
      const payload: CbtDraftPayload = {
        answers,
        studentName: studentName.trim(),
        studentClass: studentClass.trim(),
        tabSwitchCount,
        savedAt: Date.now(),
      };
      window.localStorage.setItem(
        getDraftStorageKey(room.accessCode, activeVariantCode),
        JSON.stringify(payload),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [phase, room, activeVariantCode, answers, studentName, studentClass, tabSwitchCount]);

  const clearSavedDraft = () => {
    if (!room) return;
    try {
      window.localStorage.removeItem(getDraftStorageKey(room.accessCode, activeVariantCode));
    } catch {
      // ignore
    }
    setAnswers({});
    setRestoredDraftCount(0);
  };

  const questions = useMemo(() => room?.variant?.questions || [], [room]);

  const executeSubmit = useCallback(async () => {
    if (!room || submitting || phase === "submitted") return;
    setSubmitting(true);
    setConfirmSubmitOpen(false);
    setMobileSheetOpen(false);
    setErrorMsg(null);
    try {
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      const res = await submitOnlineExamRoomEdge(room.accessCode, {
        studentName: studentName.trim() || displayName || "Thí sinh tự do",
        studentClass: studentClass.trim() || "Tự do",
        variantCode: room.variant?.variantCode || selectedVariant || "101",
        answers,
        tabSwitchCount,
        timeSpentSeconds: elapsedSec,
        idempotencyKey: idempotencyKeyRef.current,
      });
      try {
        window.localStorage.removeItem(
          getDraftStorageKey(room.accessCode, room.variant?.variantCode || selectedVariant || "101"),
        );
      } catch {
        // ignore
      }
      setResult(res);
      setPhase("submitted");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể nộp bài thi.");
    } finally {
      setSubmitting(false);
    }
  }, [
    room,
    submitting,
    phase,
    studentName,
    displayName,
    studentClass,
    selectedVariant,
    answers,
    tabSwitchCount,
  ]);

  // Countdown timer during exam
  useEffect(() => {
    if (phase !== "taking") return;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void executeSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase, executeSubmit]);

  // Anti-cheat tab switch tracking
  useEffect(() => {
    if (phase !== "taking" || !room?.antiCheat?.trackTabSwitch) return;
    const onVisibility = () => {
      if (document.hidden) {
        setTabSwitchCount((c) => c + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [phase, room?.antiCheat?.trackTabSwitch]);

  const handleVariantSwitch = async (code: string) => {
    setAnswers({});
    setRestoredDraftCount(0);
    setSelectedVariant(code);
    await loadRoom(code);
  };

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setErrorMsg("Vui lòng nhập Họ và tên học sinh trước khi vào phòng thi.");
      return;
    }
    setErrorMsg(null);
    startedAtRef.current = Date.now();
    setPhase("taking");
  };

  const handleSolveQuestionWithAi = async (
    q: NonNullable<PublicOnlineExamRoom["variant"]>["questions"][number],
    detail?: MoetQuestionGradeDetail,
  ) => {
    if (!room || solvingIds[q.uid]) return;
    setSolvingIds((prev) => ({ ...prev, [q.uid]: true }));
    setSolveErrors((prev) => ({ ...prev, [q.uid]: "" }));
    try {
      const res = await solveQuestionNowEdge({
        questionId: q.originalQuestionId || q.uid,
        assignmentAccessCode: room.accessCode,
        content: q.stem,
        format: q.questionType,
        options: q.options,
        statements: q.statements,
        teacherAnswerKey: detail?.correctAnswer || undefined,
        grade: 12,
        topic: q.topic || q.chapter || room.title,
      });
      setAiSolutions((prev) => ({ ...prev, [q.uid]: res.solution }));
    } catch (err) {
      setSolveErrors((prev) => ({
        ...prev,
        [q.uid]: err instanceof Error ? err.message : "Chưa thể gọi AI giải câu hỏi này.",
      }));
    } finally {
      setSolvingIds((prev) => ({ ...prev, [q.uid]: false }));
    }
  };

  const isQuestionAnswered = (qUid: string): boolean => {
    const val = answers[qUid];
    if (val === undefined || val === null || val === "") return false;
    if (typeof val === "object") {
      return Object.keys(val as Record<string, unknown>).length > 0;
    }
    return true;
  };

  const scrollToQuestionIndex = (idx: number) => {
    setMobileSheetOpen(false);
    const el = document.getElementById(`room-q-${idx + 1}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const answeredCount = questions.filter((q) => isQuestionAnswered(q.uid)).length;

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950 p-6">
        <div className="flex items-center gap-2.5 text-sm font-bold text-slate-600 dark:text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-blue-700" />
          <span>Đang kết nối Phòng thi Trực tuyến mã {accessCode}...</span>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 flex items-center justify-center">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
            MÃ PHÒNG THI: {accessCode}
          </div>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Không tìm thấy phòng thi trực tuyến hoặc mã đã hết hạn
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Nếu đây là mã đề trong Kho Đề 2.067 của Toán Khai Sáng, bạn có thể chuyển sang Kho Đề để tìm và luyện thi ngay.
          </p>
          <div className="flex flex-wrap gap-2 pt-2 text-xs">
            <button
              type="button"
              onClick={onExitToHome}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Về Trang chủ</span>
            </button>
            {onFallbackToCatalog && (
              <button
                type="button"
                onClick={() => onFallbackToCatalog(accessCode)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
              >
                <span>Tìm trong Kho Đề 2.067 →</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onCopy={(e) => {
        if (phase === "taking" && room.antiCheat?.blockCopy) {
          e.preventDefault();
        }
      }}
      className={`min-h-screen bg-[var(--tks-bg)] text-[var(--tks-text)] ${
        theme === "paper" ? "math-notebook-bg" : ""
      }`}
    >
      {/* Top Bar */}
      {!(phase === "taking" && isZenMode) && (
        <header className="sticky top-0 z-30 border-b border-[var(--tks-border)] bg-[var(--tks-surface)]/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-3 sm:px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExitToHome}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Thoát</span>
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900 dark:text-slate-100">
                {room.title}
              </div>
              <div className="truncate text-[11px] font-mono text-slate-500">
                Mã {room.accessCode} · Đề {activeVariantCode} · {room.teacherName}
              </div>
            </div>
          </div>

          {phase === "taking" && (
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {room.antiCheat?.trackTabSwitch && tabSwitchCount > 0 && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-700 dark:text-amber-400">
                  <EyeOff className="h-3.5 w-3.5" />
                  Rời tab: {tabSwitchCount}
                </span>
              )}
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1.5 font-mono text-sm font-extrabold tabular-nums ${
                  remainingSeconds <= 180
                    ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                    : "border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                }`}
              >
                <Clock className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <span>{formatClockSeconds(remainingSeconds)}</span>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(true)}
                className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{submitting ? "Đang nộp..." : "Nộp bài"}</span>
              </button>
            </div>
          )}
        </div>
      </header>
      )}

      <main
        className={`mx-auto max-w-6xl px-3 sm:px-4 pt-5 ${
          phase === "taking" ? "pb-24 lg:pb-8" : "pb-8"
        }`}
      >
        {errorMsg && (
          <div className="mb-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs font-bold text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {/* PHASE 1: PRE-START GATE */}
        {phase === "gate" && (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
            <div className="space-y-1.5 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="text-[11px] font-mono font-bold text-blue-700 dark:text-blue-400">
                Phòng thi trực tuyến chuẩn BGD 2025 · thuvien.toankhaisang.app
              </div>
              <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                {room.title}
              </h1>
              <div className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {questions.length} câu hỏi · {room.durationMinutes} phút · Giáo viên: {room.teacherName}
              </div>
            </div>

            {restoredDraftCount > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200">
                <span className="font-semibold">
                  Đã khôi phục {restoredDraftCount}/{questions.length} câu đã làm từ phiên trước trên máy này.
                </span>
                <button
                  type="button"
                  onClick={clearSavedDraft}
                  className="font-extrabold text-blue-700 dark:text-blue-300 underline cursor-pointer"
                >
                  Làm mới từ đầu
                </button>
              </div>
            )}

            <form onSubmit={handleStartExam} className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Họ và tên học sinh *
                  </label>
                  <input
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm sm:text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Lớp / Đơn vị
                  </label>
                  <input
                    value={studentClass}
                    onChange={(e) => setStudentClass(e.target.value)}
                    placeholder="12A1"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm sm:text-xs font-semibold"
                  />
                </div>
              </div>

              {room.availableVariantCodes.length > 1 && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Chọn mã đề thi
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {room.availableVariantCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => void handleVariantSwitch(code)}
                        className={`min-h-[44px] rounded-lg border px-3.5 py-2 font-mono font-bold cursor-pointer ${
                          activeVariantCode === code
                            ? "border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200"
                            : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        Mã {code}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(room.antiCheat?.blockCopy || room.antiCheat?.trackTabSwitch) && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-[11px] text-amber-950 dark:text-amber-200 space-y-1">
                  <div className="font-extrabold">Quy chế phòng thi đang bật:</div>
                  <p>
                    {room.antiCheat.trackTabSwitch
                      ? "Hệ thống ghi nhận số lần chuyển tab trình duyệt. "
                      : ""}
                    {room.antiCheat.blockCopy
                      ? "Chế độ chống sao chép nội dung đề được kích hoạt."
                      : ""}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={questions.length === 0}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-4 w-4" />
                <span>
                  {restoredDraftCount > 0
                    ? `Tiếp tục làm bài (${restoredDraftCount}/${questions.length} câu)`
                    : `Bắt đầu làm bài (${room.durationMinutes} phút)`}
                </span>
              </button>
            </form>
          </div>
        )}

        {/* PHASE 2: TAKING EXAM */}
        {phase === "taking" && (
          <div className="space-y-4">
            <ExamFocusToolbar
              isZenMode={isZenMode}
              onToggleZenMode={() => setIsZenMode((v) => !v)}
              isScratchpadOpen={showScratchpad}
              onToggleScratchpad={() => setShowScratchpad((v) => !v)}
              remainingSeconds={remainingSeconds}
              showTimer={true}
              isPaperTheme={theme === "paper"}
              onTogglePaperTheme={() =>
                setTheme(theme === "paper" ? "daylight" : "paper")
              }
              statusNote={`${answeredCount}/${questions.length} câu`}
            />

            {showScratchpad && (
              <MathScratchpadDrawer onClose={() => setShowScratchpad(false)} />
            )}

            <div className="grid gap-5 lg:grid-cols-12 items-start">
              <div className="lg:col-span-9 space-y-4 min-w-0">
                {questions.map((q, idx) => {
                  const picked = answers[q.uid];
                  const supportsGraph = /hàm số|cực trị|đồ thị|tiệm cận|parabol|f\(x\)|y\s*=|x\^3|x\^2/i.test(
                    `${q.stem} ${q.topic || ""} ${q.chapter || ""}`,
                  );
                  const isGraphOpen = openGraphUid === q.uid;
                  return (
                    <div
                      key={q.uid}
                      id={`room-q-${idx + 1}`}
                      className="rounded-2xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-4 space-y-3 min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-extrabold text-blue-800 dark:text-blue-300">
                          Câu {idx + 1} ·{" "}
                          {q.questionType === "true_false"
                            ? "Phần II (Đúng/Sai 4 ý)"
                            : q.questionType === "short_answer"
                              ? "Phần III (Trả lời ngắn)"
                              : q.questionType === "essay"
                                ? "Phần IV (Tự luận)"
                                : "Phần I (Trắc nghiệm 4 chọn 1)"}
                        </span>
                        <div className="flex items-center gap-2">
                          {supportsGraph && (
                            <button
                              type="button"
                              onClick={() =>
                                setOpenGraphUid((prev) => (prev === q.uid ? null : q.uid))
                              }
                              className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                isGraphOpen
                                  ? "border-blue-600 bg-blue-700 text-white"
                                  : "border-[var(--tks-border)] bg-[var(--tks-surface-muted)] text-[var(--tks-text)] hover:border-blue-500"
                              }`}
                            >
                              <LineChart className="h-3.5 w-3.5" />
                              <span>{isGraphOpen ? "Ẩn Đồ thị" : "Đồ thị tham số"}</span>
                            </button>
                          )}
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {q.points}đ · {q.cognitiveLevel}
                          </span>
                        </div>
                      </div>

                      <div className="tks-math-prose tks-math-scroll text-sm font-semibold text-[var(--tks-text)] leading-relaxed">
                        <MathRenderer text={q.stem} />
                      </div>

                      {isGraphOpen && (
                        <Suspense
                          fallback={
                            <div className="rounded-xl border border-[var(--tks-border)] p-4 text-xs text-[var(--tks-text-muted)]">
                              Đang tải đồ thị Mafs...
                            </div>
                          }
                        >
                          <LazyInteractiveGraphLab
                            defaultFamily={
                              /tiệm cận|phân thức|\//.test(q.stem.toLowerCase())
                                ? "rational"
                                : /parabol|bậc hai/.test(q.stem.toLowerCase())
                                  ? "quadratic"
                                  : "cubic"
                            }
                            caption={q.topic || q.chapter || `Câu ${idx + 1}`}
                          />
                        </Suspense>
                      )}

                    {/* Part I: MCQ */}
                    {q.questionType === "mcq" && Array.isArray(q.options) && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt) => {
                          const active = String(picked || "") === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [q.uid]: opt.id }))
                              }
                              className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border p-3 text-left text-xs transition cursor-pointer ${
                                active
                                  ? "border-blue-600 bg-blue-50 text-blue-950 font-bold dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100"
                                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-blue-400"
                              }`}
                            >
                              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-current font-mono font-extrabold">
                                {opt.id}
                              </span>
                              <span className="tks-math-scroll min-w-0 flex-1 leading-relaxed">
                                <MathRenderer text={opt.text} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Part II: True/False 4 statements — Responsive Smartphone Cards + Desktop Table */}
                    {q.questionType === "true_false" && Array.isArray(q.statements) && (
                      <>
                        {/* Smartphone Touch Cards (< 768px) */}
                        <div className="space-y-2.5 md:hidden">
                          {q.statements.map((st) => {
                            const tfMap = (picked as Record<string, string>) || {};
                            const val = tfMap[st.id];
                            const setStmtVal = (choice: "T" | "F") =>
                              setAnswers((prev) => ({
                                ...prev,
                                [q.uid]: {
                                  ...((prev[q.uid] as Record<string, string>) || {}),
                                  [st.id]: choice,
                                },
                              }));
                            return (
                              <div
                                key={st.id}
                                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5"
                              >
                                <div className="tks-math-scroll text-xs font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                                  <strong className="mr-1.5 font-mono text-blue-700 dark:text-blue-400">
                                    {st.id})
                                  </strong>
                                  <MathRenderer text={st.text} />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setStmtVal("T")}
                                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                                      val === "T"
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                                    }`}
                                  >
                                    {val === "T" && <Check className="h-3.5 w-3.5" />}
                                    <span>ĐÚNG</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setStmtVal("F")}
                                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-extrabold transition cursor-pointer ${
                                      val === "F"
                                        ? "border-rose-600 bg-rose-600 text-white"
                                        : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                                    }`}
                                  >
                                    {val === "F" && <X className="h-3.5 w-3.5" />}
                                    <span>SAI</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop & Tablet Table (>= 768px) */}
                        <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                          <table className="w-full text-xs">
                            <thead className="bg-slate-100 dark:bg-slate-800 font-extrabold text-slate-700 dark:text-slate-200">
                              <tr>
                                <th className="p-2.5 text-left">MỆNH ĐỀ</th>
                                <th className="p-2.5 text-center w-20">ĐÚNG</th>
                                <th className="p-2.5 text-center w-20">SAI</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                              {q.statements.map((st) => {
                                const tfMap = (picked as Record<string, string>) || {};
                                const val = tfMap[st.id];
                                return (
                                  <tr key={st.id}>
                                    <td className="p-2.5">
                                      <strong className="mr-1.5 text-blue-700 dark:text-blue-400">
                                        {st.id})
                                      </strong>
                                      <MathRenderer text={st.text} />
                                    </td>
                                    <td className="p-2.5 text-center">
                                      <input
                                        type="radio"
                                        name={`tf_${q.uid}_${st.id}`}
                                        checked={val === "T"}
                                        onChange={() =>
                                          setAnswers((prev) => ({
                                            ...prev,
                                            [q.uid]: {
                                              ...((prev[q.uid] as Record<string, string>) || {}),
                                              [st.id]: "T",
                                            },
                                          }))
                                        }
                                      />
                                    </td>
                                    <td className="p-2.5 text-center">
                                      <input
                                        type="radio"
                                        name={`tf_${q.uid}_${st.id}`}
                                        checked={val === "F"}
                                        onChange={() =>
                                          setAnswers((prev) => ({
                                            ...prev,
                                            [q.uid]: {
                                              ...((prev[q.uid] as Record<string, string>) || {}),
                                              [st.id]: "F",
                                            },
                                          }))
                                        }
                                      />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}

                    {/* Part III: Short answer + Smartphone Quick Math Keypad */}
                    {q.questionType === "short_answer" && (
                      <div className="space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="font-bold text-slate-700 dark:text-slate-300">
                            Đáp số:
                          </label>
                          <input
                            inputMode="text"
                            value={String(picked || "")}
                            onChange={(e) =>
                              setAnswers((prev) => ({ ...prev, [q.uid]: e.target.value }))
                            }
                            placeholder="VD: 12 hoặc -2.5"
                            className="w-full sm:w-52 min-h-[44px] rounded-xl border border-blue-400 dark:border-blue-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm font-bold"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500 mr-1">
                            Ký hiệu nhanh:
                          </span>
                          {QUICK_MATH_SYMBOLS.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({
                                  ...prev,
                                  [q.uid]: `${String(prev[q.uid] || "")}${sym}`,
                                }))
                              }
                              className="min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 font-mono text-sm font-bold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
                            >
                              {sym}
                            </button>
                          ))}
                          <button
                            type="button"
                            aria-label="Xóa 1 ký tự"
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [q.uid]: String(prev[q.uid] || "").slice(0, -1),
                              }))
                            }
                            className="min-h-[40px] min-w-[44px] sm:min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 font-mono text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                          >
                            ⌫
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Part IV: Essay */}
                    {q.questionType === "essay" && (
                      <textarea
                        rows={4}
                        value={String(picked || "")}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.uid]: e.target.value }))
                        }
                        placeholder="Nhập lời giải tóm tắt hoặc phương pháp giải của em..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm sm:text-xs"
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Sticky Question Navigator */}
            <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-extrabold">
                <span>Phiếu trả lời</span>
                <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                  {answeredCount}/{questions.length} câu
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((q, idx) => {
                  const done = isQuestionAnswered(q.uid);
                  return (
                    <a
                      key={q.uid}
                      href={`#room-q-${idx + 1}`}
                      className={`grid h-9 place-items-center rounded-lg border font-mono text-xs font-bold tabular-nums ${
                        done
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400"
                      }`}
                    >
                      {idx + 1}
                    </a>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(true)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Nộp bài &amp; Chấm điểm</span>
              </button>
            </aside>
            </div>
          </div>
        )}

        {/* PHASE 3: SUBMITTED RESULTS + ON-DEMAND AI SOLVE */}
        {phase === "submitted" && result && (
          <div className="space-y-5">
            <section className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Đã nộp bài thành công · Chấm chuẩn thang điểm BGD 2025</span>
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                  {studentName} ({studentClass}) · Mã đề {activeVariantCode}
                </h2>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Mã bài nộp: {result.submissionId} · Tổng điểm đạt: {result.totalEarned}/
                  {result.totalPossible} · Rời tab: {tabSwitchCount}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold uppercase text-slate-500">
                  Điểm quy đổi (Hệ 10)
                </div>
                <div className="font-mono text-4xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {result.score10.toFixed(2)}
                </div>
              </div>
            </section>

            {(() => {
              const wrongSignals: ZpdWrongSignal[] = result.details
                .filter((d) => !d.isFullCredit)
                .map((d) => {
                  const matched = questions.find((q) => q.uid === d.questionId);
                  return {
                    questionId: d.questionId,
                    subjectId: "math",
                    topic: matched?.topic || matched?.chapter || room.title,
                    difficulty: matched?.cognitiveLevel || "thong_hieu",
                  };
                });
              if (wrongSignals.length === 0) return null;
              const mappedRoomPool: MultipleChoiceQuestion[] = questions.map((q) => ({
                id: q.originalQuestionId || q.uid,
                subjectId: "math",
                topicId: q.topic || "math-topic",
                trackIds: ["thpt-toan-12"],
                grade: "Lớp 12",
                chapter: q.chapter || "",
                topic: q.topic || room.title,
                questionType: "calculation",
                difficulty:
                  (q.cognitiveLevel as MultipleChoiceQuestion["difficulty"]) || "thong_hieu",
                content: q.stem,
                options: Array.isArray(q.options)
                  ? q.options.map((o) => ({
                      id: (o.id as "A" | "B" | "C" | "D") || "A",
                      text: o.text,
                    }))
                  : [],
                correctOptionId: "A",
                explanation: "",
              }));
              const mergedCandidatePool =
                fallbackQuestionPool.length > 0
                  ? [...fallbackQuestionPool, ...mappedRoomPool]
                  : mappedRoomPool;
              return (
                <ZpdRemedialCard
                  wrongSignals={wrongSignals}
                  candidatePool={mergedCandidatePool}
                />
              );
            })()}

            <div className="space-y-4">
              {questions.map((q, idx) => {
                const detail = result.details.find((d) => d.questionId === q.uid);
                const aiSol = aiSolutions[q.uid];
                const isSolving = Boolean(solvingIds[q.uid]);
                const solveErr = solveErrors[q.uid];

                return (
                  <div
                    key={q.uid}
                    className="rounded-2xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-4 space-y-3 min-w-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2 text-xs">
                      <span className="font-mono font-extrabold text-slate-900 dark:text-slate-100">
                        Câu {idx + 1} · {q.chapter || q.topic}
                      </span>
                      {detail && (
                        <span
                          className={`font-mono font-extrabold tabular-nums ${
                            detail.isFullCredit
                              ? "text-emerald-700 dark:text-emerald-400"
                              : detail.earnedPoints > 0
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-red-700 dark:text-red-400"
                          }`}
                        >
                          +{detail.earnedPoints}/{detail.maxPoints}đ · {detail.detail}
                        </span>
                      )}
                    </div>

                    <div className="tks-math-prose tks-math-scroll text-sm text-[var(--tks-text)] leading-relaxed">
                      <MathRenderer text={q.stem} />
                    </div>

                    {detail && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3">
                        <div className="font-mono">
                          Bài làm: <strong>{detail.studentAnswer || "Bỏ trống"}</strong> · Đáp án chuẩn:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            {detail.correctAnswer || "Chấm tự luận"}
                          </strong>
                        </div>
                        <button
                          type="button"
                          disabled={isSolving}
                          onClick={() => void handleSolveQuestionWithAi(q, detail)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-extrabold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {isSolving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isSolving
                              ? "AI đang giải..."
                              : aiSol
                                ? "Giải lại bằng AI"
                                : "Giải ngay bằng AI"}
                          </span>
                        </button>
                      </div>
                    )}

                    {solveErr && (
                      <div className="text-xs font-semibold text-red-700 dark:text-red-400">
                        {solveErr}
                      </div>
                    )}

                    {aiSol && (
                      <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 p-3.5 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-indigo-900 dark:text-indigo-200">
                          <span className="inline-flex items-center gap-1.5">
                            <Bot className="h-4 w-4" />
                            <span>Lời giải chi tiết từ Thư viện AI</span>
                          </span>
                          <span className="font-mono text-[11px]">
                            Đáp án AI: {aiSol.aiAnswerKey} · {aiSol.modelUsed}
                          </span>
                        </div>
                        <div className="tks-math-scroll text-slate-800 dark:text-slate-200 leading-relaxed">
                          <MathRenderer text={aiSol.solutionMarkdown} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Smartphone Thumb-Zone Sticky Bottom Bar (< 1024px) */}
      {phase === "taking" && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-3 pt-2 tks-mobile-bottom-bar">
          <div className="mx-auto flex max-w-6xl items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <span className="font-mono tabular-nums">
                Phiếu câu ({answeredCount}/{questions.length})
              </span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmSubmitOpen(true)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{submitting ? "Đang nộp..." : "Nộp bài"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Smartphone Bottom-Sheet Question Navigator Drawer */}
      {phase === "taking" && mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 flex items-end bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setMobileSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Phiếu câu hỏi"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 pt-2.5 tks-mobile-bottom-bar space-y-4"
          >
            <div className="mx-auto h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  Phiếu trả lời ({answeredCount}/{questions.length} câu)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Chạm số câu để cuộn nhanh đến câu hỏi cần làm hoặc kiểm tra.
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng phiếu câu hỏi"
                onClick={() => setMobileSheetOpen(false)}
                className="min-h-[44px] min-w-[44px] grid place-items-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const done = isQuestionAnswered(q.uid);
                return (
                  <button
                    key={q.uid}
                    type="button"
                    onClick={() => scrollToQuestionIndex(idx)}
                    className={`min-h-[44px] rounded-xl border font-mono text-xs font-extrabold tabular-nums cursor-pointer ${
                      done
                        ? "border-blue-600 bg-blue-600 text-white"
                        : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setMobileSheetOpen(false);
                setConfirmSubmitOpen(true);
              }}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Nộp bài &amp; Chấm điểm ngay</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirm Submit Dialog */}
      {confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  Xác nhận nộp bài thi?
                </h3>
                <p className="text-slate-600 dark:text-slate-300">
                  Bạn đã trả lời{" "}
                  <strong className="font-mono tabular-nums">
                    {answeredCount}/{questions.length}
                  </strong>{" "}
                  câu hỏi. Sau khi nộp hệ thống sẽ chấm điểm ngay lập tức.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 text-xs pt-1">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-bold cursor-pointer"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeSubmit()}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                {submitting ? "Đang nộp..." : "Nộp bài ngay"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
