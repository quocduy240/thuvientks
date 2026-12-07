import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Copy,
  FileDown,
  Grid,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  Shuffle,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  buildAndPublishMatrixExamEdge,
  fetchMatrixAnalyticsEdge,
  type MatrixAnalyticsResponse,
} from "../adapters/cloudflareEdgeClient";
import {
  calculateMatrixTotalPoints,
  createPresetMatrix,
  generateShuffledExamVariants,
  type GeneratedExamVariant,
  type MatrixCellSpec,
  type MatrixMissingCell,
  type MoetMatrixBlueprint,
  type MoetPartNumber,
} from "../core/moet-matrix-engine";
import type {
  CognitiveLevel,
  MoetQuestionType,
  NormalizedQuestionV2,
} from "../core/universal-exam-importer";
import { MathRenderer } from "../modules/vinatest/MathRenderer";
import {
  downloadExamAsWordFile,
  openExamPrintablePdfWindow,
} from "../modules/vinatest/vinatest-importer";
import type { CanonicalQuestionDoc, MultipleChoiceQuestion } from "../modules/vinatest/vinatest-types";
import { buildQrSvgDataUrl } from "../utils/qrSvgGenerator";

export interface MoetMatrixExamBuilderProps {
  uid: string | null;
  canonicalQuestions?: CanonicalQuestionDoc[];
  seedQuestions?: MultipleChoiceQuestion[];
  onRequireSignIn?: () => void;
  onOpenOnlineRoom?: (accessCode: string) => void;
}

const TYPE_LABEL: Record<MoetQuestionType, string> = {
  mcq: "Phần I · Trắc nghiệm 4 chọn 1",
  true_false: "Phần II · Đúng / Sai 4 ý",
  short_answer: "Phần III · Trả lời ngắn",
  essay: "Phần IV · Tự luận",
};

function toNormalizedPool(
  canonical: CanonicalQuestionDoc[] = [],
  seeds: MultipleChoiceQuestion[] = [],
): NormalizedQuestionV2[] {
  const combined: MultipleChoiceQuestion[] = [...canonical, ...seeds];
  const seen = new Set<string>();
  const out: NormalizedQuestionV2[] = [];

  for (let i = 0; i < combined.length; i++) {
    const q = combined[i];
    if (!q?.id || seen.has(q.id)) continue;
    seen.add(q.id);
    const fmt: MoetQuestionType =
      q.format === "true_false"
        ? "true_false"
        : q.format === "short_answer"
          ? "short_answer"
          : "mcq";
    const diff = String(q.difficulty || "thong_hieu");
    const cognitiveLevel: CognitiveLevel =
      diff === "nhan_biet"
        ? "NB"
        : diff === "van_dung"
          ? "VD"
          : diff === "van_dung_cao"
            ? "VDC"
            : "TH";
    out.push({
      uid: q.id,
      orderIndex: out.length + 1,
      questionType: fmt,
      stem: q.content,
      options:
        fmt === "mcq"
          ? (q.options || []).map((o) => ({
              id: o.id,
              text: o.text,
              isCorrect: o.id === q.correctOptionId,
            }))
          : undefined,
      statements:
        fmt === "true_false"
          ? (q.statements || []).slice(0, 4).map((s) => ({
              id: s.id,
              text: s.text,
              isCorrect: Boolean(s.isTrue),
            }))
          : undefined,
      correctAnswer:
        fmt === "true_false"
          ? (q.statements || [])
              .slice(0, 4)
              .map((s) => (s.isTrue ? "Đ" : "S"))
              .join("-")
          : fmt === "short_answer"
            ? String(q.shortAnswerValue || "0")
            : String(q.correctOptionId || "A"),
      solutionMarkdown: q.explanation,
      grade: String(q.grade || "12").replace(/\D/g, "") || "12",
      subject: "Toán học",
      chapter: q.chapter || "Tổng hợp",
      topic: q.topic || q.chapter || "Tổng hợp",
      cognitiveLevel,
      points: fmt === "mcq" ? 0.25 : fmt === "true_false" ? 1.0 : 0.5,
      sourcePlatform: "tks_json_v2",
      contentHash: q.id,
    });
  }
  return out;
}

function toExportableMcqList(questions: NormalizedQuestionV2[]): MultipleChoiceQuestion[] {
  return questions.map((q) => ({
    id: q.uid,
    subjectId: "math",
    topicId: q.chapter || "math",
    trackIds: ["track-thpt-qg"],
    format: q.questionType === "essay" ? "short_answer" : q.questionType,
    questionType: "calculation",
    difficulty:
      q.cognitiveLevel === "NB"
        ? "nhan_biet"
        : q.cognitiveLevel === "VD"
          ? "van_dung"
          : q.cognitiveLevel === "VDC"
            ? "van_dung_cao"
            : "thong_hieu",
    grade: `GRADE_${q.grade || "12"}`,
    chapter: q.chapter,
    topic: q.topic,
    questionCategory: q.topic,
    content: q.stem,
    options: (q.options || []).map((o) => ({
      id: (o.id as "A" | "B" | "C" | "D") || "A",
      text: o.text,
    })),
    correctOptionId: (q.correctAnswer as "A" | "B" | "C" | "D") || "A",
    statements: (q.statements || []).map((s) => ({
      id: s.id,
      text: s.text,
      isTrue: s.isCorrect,
    })),
    shortAnswerValue: q.questionType === "short_answer" ? q.correctAnswer : undefined,
    explanation: q.solutionMarkdown || "",
  }));
}

export const MoetMatrixExamBuilder: React.FC<MoetMatrixExamBuilderProps> = ({
  uid,
  canonicalQuestions = [],
  seedQuestions = [],
  onRequireSignIn,
  onOpenOnlineRoom,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [matrix, setMatrix] = useState<MoetMatrixBlueprint>(() => createPresetMatrix("thpt_2025", "12"));
  const [selectedQuestions, setSelectedQuestions] = useState<NormalizedQuestionV2[]>([]);
  const [missingCells, setMissingCells] = useState<MatrixMissingCell[]>([]);
  const [variants, setVariants] = useState<GeneratedExamVariant[]>([]);
  const [activeVariantCode, setActiveVariantCode] = useState("101");
  const [shuffleMode, setShuffleMode] = useState<"full" | "keep_parts" | "none">("full");
  const [allowGuestRoster, setAllowGuestRoster] = useState(true);
  const [trackTabSwitch, setTrackTabSwitch] = useState(true);

  const [publishedRoom, setPublishedRoom] = useState<{
    assignmentId: string;
    accessCode: string;
    shareUrl: string;
  } | null>(null);
  const [analytics, setAnalytics] = useState<MatrixAnalyticsResponse | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const localPool = useMemo(
    () => toNormalizedPool(canonicalQuestions, seedQuestions),
    [canonicalQuestions, seedQuestions],
  );

  const totalPoints = useMemo(() => calculateMatrixTotalPoints(matrix.cells), [matrix.cells]);
  const totalQuestionsCount = useMemo(
    () => matrix.cells.reduce((acc, c) => acc + Math.max(0, Number(c.quantity) || 0), 0),
    [matrix.cells],
  );

  const cognitiveTotals = useMemo(() => {
    const counts: Record<CognitiveLevel, number> = { NB: 0, TH: 0, VD: 0, VDC: 0 };
    for (const c of matrix.cells) {
      counts[c.cognitiveLevel] = (counts[c.cognitiveLevel] || 0) + (Number(c.quantity) || 0);
    }
    return counts;
  }, [matrix.cells]);

  const activeVariant = useMemo(
    () => variants.find((v) => v.variantCode === activeVariantCode) || variants[0] || null,
    [variants, activeVariantCode],
  );

  const qrDataUrl = useMemo(() => {
    if (!publishedRoom?.shareUrl) return "";
    return buildQrSvgDataUrl(publishedRoom.shareUrl, "#0f2d52", "#ffffff");
  }, [publishedRoom]);

  const updateCell = (cellId: string, patch: Partial<MatrixCellSpec>) => {
    setMatrix((prev) => ({
      ...prev,
      cells: prev.cells.map((c) => {
        if (c.id !== cellId) return c;
        const next = { ...c, ...patch };
        if (patch.questionType) {
          next.part =
            patch.questionType === "mcq"
              ? 1
              : patch.questionType === "true_false"
                ? 2
                : patch.questionType === "short_answer"
                  ? 3
                  : 4;
          if (!patch.pointsPerQuestion) {
            next.pointsPerQuestion =
              patch.questionType === "mcq" ? 0.25 : patch.questionType === "true_false" ? 1.0 : 0.5;
          }
        }
        return next;
      }),
    }));
  };

  const addCellRow = () => {
    const nextRow: MatrixCellSpec = {
      id: `cell-${Date.now().toString(36)}`,
      part: 1,
      chapter: "Chuyên đề mới",
      topic: "Kiến thức trọng tâm",
      cognitiveLevel: "TH",
      questionType: "mcq",
      quantity: 2,
      pointsPerQuestion: 0.25,
    };
    setMatrix((prev) => ({ ...prev, cells: [...prev.cells, nextRow] }));
  };

  const removeCellRow = (cellId: string) => {
    setMatrix((prev) => ({
      ...prev,
      cells: prev.cells.filter((c) => c.id !== cellId),
    }));
  };

  const handleAssembleFromBank = async (autoFillAi = false) => {
    if (!uid) {
      onRequireSignIn?.();
      return;
    }
    setBusy(autoFillAi ? "ai_fill" : "assemble");
    setNotice(null);
    try {
      const res = await buildAndPublishMatrixExamEdge({
        action: "assemble_only",
        matrix: { ...matrix, totalPoints },
        extraPool: localPool.slice(0, 120),
        autoGenerateMissingWithAi: autoFillAi,
      });
      const qs = res.selectedQuestions || [];
      setSelectedQuestions(qs);
      setMissingCells(res.missingCells || []);
      if (qs.length > 0) {
        const shuffled = generateShuffledExamVariants(qs, ["101", "102", "103", "104"], shuffleMode, matrix.id);
        setVariants(shuffled);
        setActiveVariantCode("101");
      }
      setStep(2);
      setNotice({
        type: "ok",
        text: autoFillAi
          ? `Đã lắp ráp ${qs.length} câu (AI sinh bổ sung ${res.aiGeneratedCount || 0} câu còn thiếu).`
          : `Đã bốc ${qs.length} câu từ Kho chuẩn (${res.totalMatchedPoints ?? 0} điểm).`,
      });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Lỗi lắp ráp ma trận đề." });
    } finally {
      setBusy(null);
    }
  };

  const handleReshuffleVariants = () => {
    if (selectedQuestions.length === 0) return;
    const shuffled = generateShuffledExamVariants(
      selectedQuestions,
      ["101", "102", "103", "104"],
      shuffleMode,
      `${matrix.id}-${Date.now().toString(36)}`,
    );
    setVariants(shuffled);
    setActiveVariantCode("101");
    setNotice({ type: "ok", text: "Đã trộn lại 4 mã đề chuẩn (101, 102, 103, 104) giữ nguyên thứ tự Phần I → II → III." });
  };

  const handlePublishRoom = async () => {
    if (!uid) {
      onRequireSignIn?.();
      return;
    }
    if (selectedQuestions.length === 0) {
      setNotice({ type: "err", text: "Vui lòng bốc câu hỏi ở Bước 2 trước khi phát hành phòng thi." });
      return;
    }
    setBusy("publish");
    setNotice(null);
    try {
      const res = await buildAndPublishMatrixExamEdge({
        action: "publish",
        matrix: { ...matrix, totalPoints },
        selectedQuestions,
        variantCodes: ["101", "102", "103", "104"],
        shuffleMode,
        allowGuestRoster,
        antiCheat: { blockCopy: true, trackTabSwitch },
      });
      if (res.variants?.length) setVariants(res.variants);
      if (res.accessCode && res.assignmentId && res.shareUrl) {
        setPublishedRoom({
          assignmentId: res.assignmentId,
          accessCode: res.accessCode,
          shareUrl: res.shareUrl,
        });
        setStep(3);
        const freshAnalytics = await fetchMatrixAnalyticsEdge(res.accessCode);
        if (freshAnalytics) setAnalytics(freshAnalytics);
      }
      setNotice({
        type: "ok",
        text: `Đã phát hành Phòng thi Online mã ${res.accessCode}! Học sinh có thể quét QR hoặc truy cập link để thi ngay.`,
      });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Không thể phát hành phòng thi." });
    } finally {
      setBusy(null);
    }
  };

  const handleRefreshAnalytics = async () => {
    if (!publishedRoom?.accessCode) return;
    setBusy("analytics");
    try {
      const data = await fetchMatrixAnalyticsEdge(publishedRoom.accessCode);
      if (data) setAnalytics(data);
    } finally {
      setBusy(null);
    }
  };

  const handleCreateRemedialExamFromWeak = () => {
    if (!analytics?.weakQuestions?.length) return;
    const weak = analytics.weakQuestions.map((q, idx) => ({ ...q, orderIndex: idx + 1 }));
    setMatrix({
      id: `mtx-remedial-${Date.now().toString(36)}`,
      title: `Đề ôn tập bổ trợ (${analytics.assignment.title})`,
      grade: matrix.grade,
      subject: matrix.subject,
      durationMinutes: 30,
      totalPoints: Number(weak.reduce((a, b) => a + (b.points || 0.25), 0).toFixed(2)),
      cells: weak.map((w, idx) => ({
        id: `rem-${idx}`,
        part: (w.questionType === "mcq" ? 1 : w.questionType === "true_false" ? 2 : 3) as MoetPartNumber,
        chapter: w.chapter,
        topic: w.topic,
        cognitiveLevel: w.cognitiveLevel,
        questionType: w.questionType,
        quantity: 1,
        pointsPerQuestion: w.points || 0.25,
      })),
    });
    setSelectedQuestions(weak);
    setVariants(generateShuffledExamVariants(weak, ["101", "102"], shuffleMode, "remedial"));
    setPublishedRoom(null);
    setStep(2);
    setNotice({
      type: "ok",
      text: `Đã tạo bộ đề ôn tập bổ trợ gồm ${weak.length} câu có tỷ lệ sai cao nhất trong lớp.`,
    });
  };

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
      {/* Header & 3-step Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div className="text-xs font-semibold text-blue-700 dark:text-blue-400">
            Công văn GDPT 2018 · Trộn 4 mã đề 101–104 · Chấm Đúng/Sai 0.1–0.25–0.5–1.0
          </div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Xưởng Ma Trận Đặc Tả &amp; Phát Hành Phòng Thi Online
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-extrabold">
          {[
            { id: 1 as const, label: "1. Thiết kế Ma trận" },
            { id: 2 as const, label: `2. Đề & Mã đề (${selectedQuestions.length})` },
            { id: 3 as const, label: "3. Phòng thi & Thống kê" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStep(tab.id)}
              className={`rounded-lg px-3 py-1.5 transition cursor-pointer ${
                step === tab.id
                  ? "bg-blue-700 text-white"
                  : "text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.type === "ok"
              ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200"
              : "border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200"
          }`}
        >
          {notice.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* STEP 1: MATRIX DESIGNER */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-600 dark:text-slate-400">Mẫu nhanh:</span>
              <button
                type="button"
                onClick={() => setMatrix(createPresetMatrix("thpt_2025", matrix.grade))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                THPT 2025 (12–4–6 · 90p)
              </button>
              <button
                type="button"
                onClick={() => setMatrix(createPresetMatrix("midterm_45", matrix.grade))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Giữa kỳ 45 phút
              </button>
              <button
                type="button"
                onClick={() => setMatrix(createPresetMatrix("quick_15", matrix.grade))}
                className="rounded-lg border border-slate-300 dark:border-slate-600 px-2.5 py-1 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Kiểm tra nhanh 15 phút
              </button>
            </div>
            <div className="font-mono tabular-nums text-xs font-extrabold">
              <span
                className={
                  Math.abs(totalPoints - 10) < 0.01
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-400"
                }
              >
                Tổng điểm: {totalPoints.toFixed(2)} / 10.00đ
              </span>
              <span className="mx-2 text-slate-400">·</span>
              <span className="text-slate-700 dark:text-slate-300">{totalQuestionsCount} câu</span>
              <span className="mx-2 text-slate-400">·</span>
              <span className="text-slate-600 dark:text-slate-400">
                NB {cognitiveTotals.NB} / TH {cognitiveTotals.TH} / VD {cognitiveTotals.VD} / VDC {cognitiveTotals.VDC}
              </span>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4 text-xs">
            <label className="sm:col-span-2 block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-400">Tên đề thi / Kỳ kiểm tra</span>
              <input
                type="text"
                value={matrix.title}
                onChange={(e) => setMatrix((prev) => ({ ...prev, title: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-400">Khối lớp</span>
              <select
                value={matrix.grade}
                onChange={(e) => setMatrix((prev) => ({ ...prev, grade: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-semibold"
              >
                {["12", "11", "10", "9", "8", "7", "6"].map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-bold text-slate-600 dark:text-slate-400">Thời gian (phút)</span>
              <input
                type="number"
                min={5}
                max={240}
                value={matrix.durationMinutes}
                onChange={(e) =>
                  setMatrix((prev) => ({ ...prev, durationMinutes: Number(e.target.value) || 90 }))
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 font-mono tabular-nums font-bold"
              />
            </label>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2.5 font-extrabold">Phần &amp; Dạng câu</th>
                  <th className="px-3 py-2.5 font-extrabold">Chương / Chủ đề</th>
                  <th className="px-3 py-2.5 font-extrabold">Mức độ</th>
                  <th className="px-3 py-2.5 font-extrabold text-right">Số câu</th>
                  <th className="px-3 py-2.5 font-extrabold text-right">Điểm/câu</th>
                  <th className="px-3 py-2.5 font-extrabold text-right">Tổng</th>
                  <th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {matrix.cells.map((cell) => (
                  <tr key={cell.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2">
                      <select
                        value={cell.questionType}
                        onChange={(e) =>
                          updateCell(cell.id, { questionType: e.target.value as MoetQuestionType })
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-semibold"
                      >
                        <option value="mcq">{TYPE_LABEL.mcq}</option>
                        <option value="true_false">{TYPE_LABEL.true_false}</option>
                        <option value="short_answer">{TYPE_LABEL.short_answer}</option>
                        <option value="essay">{TYPE_LABEL.essay}</option>
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={cell.chapter}
                        onChange={(e) => updateCell(cell.id, { chapter: e.target.value })}
                        className="w-full min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={cell.cognitiveLevel}
                        onChange={(e) =>
                          updateCell(cell.id, { cognitiveLevel: e.target.value as CognitiveLevel })
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold"
                      >
                        <option value="NB">Nhận biết</option>
                        <option value="TH">Thông hiểu</option>
                        <option value="VD">Vận dụng</option>
                        <option value="VDC">Vận dụng cao</option>
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={cell.quantity}
                        onChange={(e) =>
                          updateCell(cell.id, { quantity: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-16 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono tabular-nums font-bold"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        step="0.05"
                        min={0.1}
                        max={5}
                        value={cell.pointsPerQuestion}
                        onChange={(e) =>
                          updateCell(cell.id, {
                            pointsPerQuestion: Math.max(0.1, Number(e.target.value) || 0.25),
                          })
                        }
                        className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1 text-right font-mono tabular-nums font-bold"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-extrabold text-slate-900 dark:text-slate-100">
                      {(cell.quantity * cell.pointsPerQuestion).toFixed(2)}đ
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeCellRow(cell.id)}
                        aria-label="Xóa dòng ma trận"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={addCellRow}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm dòng ma trận</span>
            </button>

            <button
              type="button"
              disabled={busy !== null || matrix.cells.length === 0}
              onClick={() => void handleAssembleFromBank(false)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {busy === "assemble" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Grid className="h-4 w-4" />
              )}
              <span>1-Click Bốc đề từ Kho ({totalQuestionsCount} câu) →</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: ASSEMBLED QUESTIONS, SHUFFLED VARIANTS & WORD/PDF EXPORT */}
      {step === 2 && (
        <div className="space-y-4">
          {missingCells.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs">
              <div className="space-y-0.5 text-amber-900 dark:text-amber-200">
                <div className="font-extrabold">
                  Kho câu hỏi hiện thiếu {missingCells.reduce((a, b) => a + b.missingCount, 0)} câu theo đúng ô ma trận:
                </div>
                <div>
                  {missingCells.map((m) => `${m.cell.chapter} (${m.missingCount} câu ${m.cell.cognitiveLevel})`).join(" · ")}
                </div>
              </div>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleAssembleFromBank(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 py-1.5 font-extrabold text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
              >
                {busy === "ai_fill" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>AI Sinh bù câu còn thiếu</span>
              </button>
            </div>
          )}

          {/* Shuffle & Variant Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-600 dark:text-slate-400">Chế độ trộn:</span>
              <select
                value={shuffleMode}
                onChange={(e) => setShuffleMode(e.target.value as "full" | "keep_parts" | "none")}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold"
              >
                <option value="full">Trộn câu trong Phần + Trộn đáp án A-D</option>
                <option value="keep_parts">Chỉ trộn thứ tự câu trong từng Phần</option>
                <option value="none">Giữ nguyên đề gốc</option>
              </select>
              <button
                type="button"
                onClick={handleReshuffleVariants}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Shuffle className="h-3.5 w-3.5 text-blue-700" />
                <span>Trộn 4 mã đề 101–104</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(variants.length > 0 ? variants : []).map((v) => (
                <button
                  key={v.variantCode}
                  type="button"
                  onClick={() => setActiveVariantCode(v.variantCode)}
                  className={`rounded-lg px-2.5 py-1 font-mono font-extrabold cursor-pointer ${
                    activeVariant?.variantCode === v.variantCode
                      ? "bg-slate-900 dark:bg-blue-700 text-white"
                      : "border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  Mã {v.variantCode}
                </button>
              ))}
            </div>
          </div>

          {/* Export Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!activeVariant}
                onClick={() =>
                  activeVariant &&
                  downloadExamAsWordFile(
                    `${matrix.title} - Mã ${activeVariant.variantCode}`,
                    toExportableMcqList(activeVariant.questions),
                    false,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5 text-blue-700" />
                <span>Tải Word Đề Mã {activeVariant?.variantCode || "101"}</span>
              </button>
              <button
                type="button"
                disabled={!activeVariant}
                onClick={() =>
                  activeVariant &&
                  downloadExamAsWordFile(
                    `${matrix.title} - Đáp án Mã ${activeVariant.variantCode}`,
                    toExportableMcqList(activeVariant.questions),
                    true,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <FileDown className="h-3.5 w-3.5 text-emerald-700" />
                <span>Word Kèm Đáp án</span>
              </button>
              <button
                type="button"
                disabled={!activeVariant}
                onClick={() =>
                  activeVariant &&
                  openExamPrintablePdfWindow(
                    `${matrix.title} - Mã ${activeVariant.variantCode}`,
                    toExportableMcqList(activeVariant.questions),
                    false,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>In PDF A4</span>
              </button>
            </div>

            <button
              type="button"
              disabled={busy !== null || selectedQuestions.length === 0}
              onClick={() => void handlePublishRoom()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {busy === "publish" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>Phát hành Phòng thi Online →</span>
            </button>
          </div>

          {/* Room Security Options */}
          <div className="flex flex-wrap items-center gap-5 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={allowGuestRoster}
                onChange={(e) => setAllowGuestRoster(e.target.checked)}
              />
              <span>Cho phép học sinh nhập Họ tên &amp; Lớp để thi ngay (không bắt buộc đăng nhập)</span>
            </label>
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={trackTabSwitch}
                onChange={(e) => setTrackTabSwitch(e.target.checked)}
              />
              <span>Ghi nhận số lần chuyển tab chống gian lận</span>
            </label>
          </div>

          {/* Questions Preview */}
          <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            {(activeVariant?.questions || selectedQuestions).map((q, idx) => (
              <div key={`${q.uid}-${idx}`} className="p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span className="text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    Câu {idx + 1} · {TYPE_LABEL[q.questionType]} · {q.cognitiveLevel} · {q.points}đ
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-400">
                      Đáp án: {q.correctAnswer}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = selectedQuestions.filter((item) => item.uid !== q.uid);
                        setSelectedQuestions(filtered);
                        setVariants(generateShuffledExamVariants(filtered, ["101", "102", "103", "104"], shuffleMode, matrix.id));
                      }}
                      className="text-rose-600 hover:underline font-semibold cursor-pointer"
                    >
                      Bỏ câu này
                    </button>
                  </div>
                </div>
                <div className="tks-math-scroll text-sm text-slate-900 dark:text-slate-100">
                  <MathRenderer text={q.stem} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: PUBLISHED ONLINE ROOM & ANALYTICS */}
      {step === 3 && (
        <div className="space-y-5">
          {publishedRoom ? (
            <div className="grid gap-5 md:grid-cols-12 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
              <div className="md:col-span-8 space-y-3">
                <div className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                  Phòng thi trực tuyến đã sẵn sàng trên tên miền chính thức
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-2xl font-black font-mono tracking-widest text-slate-900 dark:text-slate-100">
                    {publishedRoom.accessCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(publishedRoom.shareUrl);
                      setCopiedUrl(true);
                      setTimeout(() => setCopiedUrl(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedUrl ? "Đã sao chép Link" : "Sao chép Link thi"}</span>
                  </button>
                  {onOpenOnlineRoom && (
                    <button
                      type="button"
                      onClick={() => onOpenOnlineRoom(publishedRoom.accessCode)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600 px-3 py-1.5 text-xs font-extrabold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                    >
                      <span>Mở thử giao diện làm bài →</span>
                    </button>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-700 dark:text-slate-300 break-all">
                  {publishedRoom.shareUrl}
                </div>
              </div>

              {qrDataUrl && (
                <div className="md:col-span-4 flex flex-col items-center justify-center rounded-xl bg-white p-3 border border-slate-200">
                  <img
                    src={qrDataUrl}
                    alt={`QR Phòng thi ${publishedRoom.accessCode}`}
                    className="h-32 w-32"
                  />
                  <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-slate-700">
                    <QrCode className="h-3 w-3" />
                    <span>Quét để vào phòng {publishedRoom.accessCode}</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-400">
              Hãy hoàn tất Bước 2 và bấm &ldquo;Phát hành Phòng thi Online&rdquo; để nhận mã phòng, mã QR và bảng thống kê nộp bài trực tiếp.
            </div>
          )}

          {publishedRoom && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  <BarChart3 className="h-4 w-4 text-blue-700" />
                  <span>Thống kê Điểm &amp; Tỷ lệ đúng theo Ma trận</span>
                </div>
                <div className="flex items-center gap-2">
                  {analytics && analytics.weakQuestions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCreateRemedialExamFromWeak}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-amber-800 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Tạo đề ôn tập bổ trợ từ {analytics.weakQuestions.length} câu sai nhiều nhất
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy === "analytics"}
                    onClick={() => void handleRefreshAnalytics()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busy === "analytics" ? "animate-spin" : ""}`} />
                    <span>Cập nhật bài nộp</span>
                  </button>
                </div>
              </div>

              {analytics && (
                <>
                  <div className="grid gap-3 sm:grid-cols-4 text-xs">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                      <div className="text-slate-500 dark:text-slate-400 font-semibold">Đã nộp bài</div>
                      <div className="mt-1 text-xl font-extrabold font-mono tabular-nums">
                        {analytics.summary.submissionCount}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                      <div className="text-slate-500 dark:text-slate-400 font-semibold">Điểm trung bình</div>
                      <div className="mt-1 text-xl font-extrabold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                        {analytics.summary.avgScore10}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                      <div className="text-slate-500 dark:text-slate-400 font-semibold">Điểm cao nhất</div>
                      <div className="mt-1 text-xl font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {analytics.summary.highestScore10}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                      <div className="text-slate-500 dark:text-slate-400 font-semibold">Cảnh báo chuyển tab</div>
                      <div className="mt-1 text-xl font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                        {analytics.summary.tabSwitchAlertCount}
                      </div>
                    </div>
                  </div>

                  {analytics.submissions.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/80">
                          <tr>
                            <th className="px-3 py-2 font-bold">Học sinh</th>
                            <th className="px-3 py-2 font-bold">Lớp</th>
                            <th className="px-3 py-2 font-bold">Mã đề</th>
                            <th className="px-3 py-2 font-bold text-right">Điểm (/10)</th>
                            <th className="px-3 py-2 font-bold text-right">Chuyển tab</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                          {analytics.submissions.map((s) => (
                            <tr key={s.id}>
                              <td className="px-3 py-2 font-bold">{s.studentName}</td>
                              <td className="px-3 py-2">{s.studentClass || "—"}</td>
                              <td className="px-3 py-2 font-mono">{s.variantCode}</td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums font-extrabold text-blue-700 dark:text-blue-400">
                                {s.score10.toFixed(2)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums">
                                {s.tabSwitchCount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
