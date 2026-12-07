import React, { useEffect, useMemo, useRef, useState } from "react";
import { Download, Plus, Printer, Save, Sparkles, Trash2 } from "lucide-react";
import {
  calculateSlotsTotalPoints,
  COGNITIVE_LEVEL_META,
  CV7991_PRESET_TEMPLATES,
  EXAM_PERIODS,
  GRADE_LEVELS,
  MATH_STRAND_META,
  PART_DEFINITIONS,
  validateCv7991TotalPoints,
} from "../../shared/constants";
import type {
  AssembledQuestionItem,
  AssembleMatrixResult,
  CognitiveLevel,
  GradeLevel,
  MathStrand,
  MatrixSlotInput,
  MatrixTemplateRecord,
  PartCode,
} from "../../shared/types";
import {
  assembleMatrix,
  exportMatrixDocument,
  fetchMatrixTemplates,
  saveMatrixTemplateApi,
} from "../cv7991ApiClient";
import { MatrixGrid } from "../components/MatrixGrid";
import { SpecTable } from "../components/SpecTable";

export const BuilderPage: React.FC = () => {
  const defaultPreset = CV7991_PRESET_TEMPLATES[0];
  const [name, setName] = useState(defaultPreset.label);
  const [grade, setGrade] = useState<GradeLevel>(defaultPreset.grade);
  const [examPeriod, setExamPeriod] = useState(defaultPreset.exam_period);
  const [durationMinutes, setDurationMinutes] = useState(defaultPreset.duration_minutes);
  const [slots, setSlots] = useState<MatrixSlotInput[]>(defaultPreset.slots);

  const [assembling, setAssembling] = useState(false);
  const [swappingId, setSwappingId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<AssembleMatrixResult | null>(null);
  const [excludedIds, setExcludedIds] = useState<number[]>([]);
  const [savedTemplates, setSavedTemplates] = useState<MatrixTemplateRecord[]>([]);

  const printFrameRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    fetchMatrixTemplates()
      .then((list) => setSavedTemplates(list))
      .catch(() => {});
  }, []);

  const validation = useMemo(() => validateCv7991TotalPoints(slots), [slots]);
  const totalPoints = useMemo(() => calculateSlotsTotalPoints(slots), [slots]);

  const liveRatios = useMemo(() => {
    const totals: Record<CognitiveLevel, number> = {
      Biet: 0,
      Hieu: 0,
      "Van dung": 0,
    };
    for (const s of slots) {
      const pts = Math.max(0, Number(s.question_count) || 0) * Math.max(0, Number(s.points_per_question) || 0);
      totals[s.cognitive_level] = (totals[s.cognitive_level] || 0) + pts;
    }
    const base = totalPoints > 0 ? totalPoints : 10;
    return {
      Biet: Math.round((totals.Biet / base) * 1000) / 10,
      Hieu: Math.round((totals.Hieu / base) * 1000) / 10,
      "Van dung": Math.round((totals["Van dung"] / base) * 1000) / 10,
    };
  }, [slots, totalPoints]);

  const applyPreset = (presetId: string) => {
    const found = CV7991_PRESET_TEMPLATES.find((p) => p.id === presetId);
    if (!found) return;
    setName(found.label);
    setGrade(found.grade);
    setExamPeriod(found.exam_period);
    setDurationMinutes(found.duration_minutes);
    setSlots(found.slots.map((s) => ({ ...s })));
    setResult(null);
    setExcludedIds([]);
    setError(null);
    setNotice(`Đã nạp "${found.label}".`);
  };

  const handleLoadSavedTemplate = (tplId: number) => {
    const tpl = savedTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    setName(tpl.name);
    setGrade(tpl.grade);
    setExamPeriod(tpl.exam_period);
    setDurationMinutes(tpl.duration_minutes);
    setSlots(
      tpl.slots.map((s) => ({
        strand: s.strand,
        topic: s.topic,
        part_code: s.part_code,
        cognitive_level: s.cognitive_level,
        question_count: s.question_count,
        points_per_question: s.points_per_question,
      })),
    );
    setResult(null);
    setExcludedIds([]);
    setNotice(`Đã nạp mẫu "${tpl.name}".`);
  };

  const updateSlot = (index: number, patch: Partial<MatrixSlotInput>) => {
    setSlots((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.strand && patch.strand !== row.strand) {
          next.topic = MATH_STRAND_META[patch.strand].topics[0] || "";
        }
        if (patch.part_code && patch.part_code !== row.part_code) {
          next.points_per_question = PART_DEFINITIONS[patch.part_code].defaultPoints;
        }
        return next;
      }),
    );
  };

  const addSlot = () => {
    setSlots((prev) => [
      ...prev,
      {
        strand: "So, Dai so va Giai tich",
        topic: "Ham so & Dao ham",
        part_code: "PART_1_MCQ",
        cognitive_level: "Biet",
        question_count: 1,
        points_per_question: 0.25,
      },
    ]);
  };

  const removeSlot = (index: number) => {
    setSlots((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAssemble = async () => {
    setError(null);
    setNotice(null);
    if (!validation.valid) {
      setError(validation.message || "Tổng điểm ma trận phải bằng 10,0.");
      return;
    }
    setAssembling(true);
    try {
      const assembled = await assembleMatrix({
        name,
        grade,
        exam_period: examPeriod,
        duration_minutes: durationMinutes,
        slots,
      });
      setExcludedIds([]);
      setResult(assembled);
      setNotice(
        `Đã lắp ráp ${assembled.questions.length} đặc tả câu hỏi chuẩn 10,0 điểm theo CV 7991.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể bốc câu hỏi từ ngân hàng.");
    } finally {
      setAssembling(false);
    }
  };

  const handleSwapQuestion = async (targetItem: AssembledQuestionItem) => {
    if (!result) return;
    setError(null);
    setNotice(null);
    setSwappingId(targetItem.blueprint.id);

    const nextExcluded = Array.from(new Set([...excludedIds, targetItem.blueprint.id]));
    const pinMap = new Map<number, number[]>();
    for (const q of result.questions) {
      if (q.blueprint.id === targetItem.blueprint.id) continue;
      const arr = pinMap.get(q.slotIndex) || [];
      arr.push(q.blueprint.id);
      pinMap.set(q.slotIndex, arr);
    }

    try {
      const assembled = await assembleMatrix({
        name,
        grade,
        exam_period: examPeriod,
        duration_minutes: durationMinutes,
        slots,
        exclude_blueprint_ids: nextExcluded,
        pin_slot_selections: Array.from(pinMap.entries()).map(([slotIndex, blueprintIds]) => ({
          slotIndex,
          blueprintIds,
        })),
      });
      setExcludedIds(nextExcluded);
      setResult(assembled);
      setNotice(`Đã thay thế câu #${targetItem.orderIndex} bằng đặc tả khác từ ngân hàng.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đổi câu hỏi.");
    } finally {
      setSwappingId(null);
    }
  };

  const handleSaveTemplate = async () => {
    if (!validation.valid) {
      setError(validation.message || "Chỉ được lưu mẫu ma trận có tổng điểm đúng bằng 10,0.");
      return;
    }
    setSavingTemplate(true);
    setError(null);
    setNotice(null);
    try {
      const selectedBySlot = new Map<number, number[]>();
      if (result) {
        for (const q of result.questions) {
          const list = selectedBySlot.get(q.slotIndex) || [];
          list.push(q.blueprint.id);
          selectedBySlot.set(q.slotIndex, list);
        }
      }
      await saveMatrixTemplateApi({
        name,
        grade,
        exam_period: examPeriod,
        duration_minutes: durationMinutes,
        total_points: 10.0,
        ratio_json: JSON.stringify(liveRatios),
        slots: slots.map((s, idx) => ({
          ...s,
          selected_blueprint_ids: selectedBySlot.get(idx) || [],
        })),
      });
      const updated = await fetchMatrixTemplates();
      setSavedTemplates(updated);
      setNotice("Đã lưu mẫu ma trận vào Cloudflare D1 để tái sử dụng.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu mẫu ma trận.");
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleExportCsv = async () => {
    if (!result) return;
    setExporting(true);
    setError(null);
    try {
      const csv = await exportMatrixDocument("csv", result);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ma-tran-dac-ta-cv7991.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xuất CSV thất bại.");
    } finally {
      setExporting(false);
    }
  };

  const handlePrintHtml = async () => {
    if (!result) return;
    setExporting(true);
    setError(null);
    try {
      const html = await exportMatrixDocument("html", result);
      const iframe = printFrameRef.current;
      if (iframe) {
        iframe.srcdoc = html;
        iframe.onload = () => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        };
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể chuẩn bị bản in HTML.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <iframe
        ref={printFrameRef}
        title="Bản in Ma trận & Đặc tả CV 7991"
        className="hidden"
      />

      {/* Quick Presets & Metadata */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Nạp nhanh Khung Ma trận Chuẩn Công văn 7991
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tổng điểm toàn đề bắt buộc đạt chính xác 10,00 điểm trước khi bốc câu hỏi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {CV7991_PRESET_TEMPLATES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Metadata inputs */}
        <div className="grid gap-3 md:grid-cols-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Tên đề / Ma trận kiểm tra
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Khối lớp
            </label>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value as GradeLevel)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              {GRADE_LEVELS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Kỳ thi / Thời gian (phút)
            </label>
            <div className="flex gap-2">
              <select
                value={examPeriod}
                onChange={(e) => setExamPeriod(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                {EXAM_PERIODS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={15}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 90)}
                className="w-16 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono tabular-nums text-center text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Saved Templates Selector if any */}
        {savedTemplates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold">Mẫu đã lưu trên D1:</span>
            {savedTemplates.slice(0, 6).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleLoadSavedTemplate(tpl.id)}
                className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                {tpl.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live 10.0 Points & Cognitive % Ratio Indicator */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Kiểm tra Thang điểm 10,0 &amp; Tỷ lệ Mức độ Nhận thức (Chuẩn tham chiếu 40% – 30% – 30%)
            </div>
            <div className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              Tổng điểm hiện tại:{" "}
              <span
                className={
                  validation.valid
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              >
                {totalPoints.toFixed(2)} / 10,00 điểm ({validation.valid ? "Hợp lệ CV 7991" : "Chưa đủ / Vượt 10,0"})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
            <span>Biết: {liveRatios.Biet}%</span>
            <span>Hiểu: {liveRatios.Hieu}%</span>
            <span>Vận dụng: {liveRatios["Van dung"]}%</span>
          </div>
        </div>

        {/* Visual Ratio Bar */}
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
          <div
            style={{ width: `${Math.min(100, liveRatios.Biet)}%` }}
            className="bg-emerald-600 transition-all duration-200"
            title={`Biết ${liveRatios.Biet}%`}
          />
          <div
            style={{ width: `${Math.min(100, liveRatios.Hieu)}%` }}
            className="bg-sky-600 transition-all duration-200"
            title={`Hiểu ${liveRatios.Hieu}%`}
          />
          <div
            style={{ width: `${Math.min(100, liveRatios["Van dung"])}%` }}
            className="bg-amber-600 transition-all duration-200"
            title={`Vận dụng ${liveRatios["Van dung"]}%`}
          />
        </div>
      </div>

      {/* Editable Slot Configuration Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="border-b border-slate-200 dark:border-slate-700 px-5 py-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Cấu hình các ô Ma trận ({slots.length} dòng)
          </h3>
          <button
            type="button"
            onClick={addSlot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Thêm ô ma trận</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200">
                <th className="px-3 py-2.5 font-semibold">Mạch kiến thức</th>
                <th className="px-3 py-2.5 font-semibold">Chuyên đề</th>
                <th className="px-3 py-2.5 font-semibold">Dạng thức</th>
                <th className="px-3 py-2.5 font-semibold">Mức độ</th>
                <th className="px-3 py-2.5 font-semibold text-right w-20">Số câu</th>
                <th className="px-3 py-2.5 font-semibold text-right w-24">Điểm/câu</th>
                <th className="px-3 py-2.5 font-semibold text-right w-24">Thành tiền điểm</th>
                <th className="px-3 py-2.5 text-right w-14">Xóa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {slots.map((slot, idx) => {
                const topics = MATH_STRAND_META[slot.strand]?.topics || [];
                const subtotal =
                  Math.round(
                    Math.max(0, Number(slot.question_count) || 0) *
                      Math.max(0, Number(slot.points_per_question) || 0) *
                      1000,
                  ) / 1000;
                return (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <select
                        value={slot.strand}
                        onChange={(e) => updateSlot(idx, { strand: e.target.value as MathStrand })}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        {Object.values(MATH_STRAND_META).map((m) => (
                          <option key={m.code} value={m.code}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={slot.topic || ""}
                        onChange={(e) => updateSlot(idx, { topic: e.target.value })}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        <option value="">Bất kỳ trong mạch</option>
                        {topics.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={slot.part_code}
                        onChange={(e) => updateSlot(idx, { part_code: e.target.value as PartCode })}
                        className="w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        {Object.values(PART_DEFINITIONS).map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.shortLabel}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2">
                      <select
                        value={slot.cognitive_level}
                        onChange={(e) =>
                          updateSlot(idx, { cognitive_level: e.target.value as CognitiveLevel })
                        }
                        className="w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs"
                      >
                        {Object.values(COGNITIVE_LEVEL_META).map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={slot.question_count}
                        onChange={(e) =>
                          updateSlot(idx, {
                            question_count: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-16 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-right font-mono tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        step="0.05"
                        min={0.05}
                        max={5}
                        value={slot.points_per_question}
                        onChange={(e) =>
                          updateSlot(idx, {
                            points_per_question: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 px-2 py-1.5 text-right font-mono tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {subtotal.toFixed(2)}đ
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeSlot(idx)}
                        aria-label={`Xóa dòng ${idx + 1}`}
                        className="rounded-md p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Action Toolbar */}
        <div className="border-t border-slate-200 dark:border-slate-700 px-5 py-4 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={assembling || !validation.valid}
              onClick={handleAssemble}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{assembling ? "Đang bốc câu hỏi..." : "Bốc câu hỏi từ ngân hàng"}</span>
            </button>

            <button
              type="button"
              disabled={savingTemplate || !validation.valid}
              onClick={handleSaveTemplate}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingTemplate ? "Đang lưu..." : "Lưu mẫu ma trận"}</span>
            </button>
          </div>

          {result && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Xuất CSV (Excel)</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handlePrintHtml}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Xuất Ma trận &amp; Đặc tả (In A4)</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Status Messages */}
      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Shortage Advisory if bank needs more imports for some slots */}
      {result && result.shortages.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-300 space-y-1">
          <div className="font-bold">
            Lưu ý nguồn dữ liệu cho {result.shortages.length} ô ma trận:
          </div>
          <p>
            Một số ô cần thêm đặc tả trong kho D1 (đã lấy tối đa số câu hiện có). Bạn có thể nạp thêm tệp JSON 4.362+ đặc tả ở mục Quản trị Import &amp; R2 để bốc đủ 100% số câu.
          </p>
        </div>
      )}

      {/* Assembled Output: 2D Matrix Grid + Spec Table */}
      {result && (
        <div className="space-y-6">
          <MatrixGrid rows={result.matrix_grid} ratios={result.ratios} />
          <SpecTable
            questions={result.questions}
            swappingQuestionId={swappingId}
            onSwapQuestion={handleSwapQuestion}
          />
        </div>
      )}
    </div>
  );
};
