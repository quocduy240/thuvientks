import React, { useEffect, useState } from "react";
import { AlertTriangle, Crosshair, Play, RefreshCw, Sparkles } from "lucide-react";
import {
  fetchZpdWeaknessesEdge,
  generateZpd15mDrillEdge,
  type ZpdWeaknessEntry,
} from "../../adapters/cloudflareEdgeClient";
import type { MultipleChoiceQuestion } from "../vinatest/vinatest-types";

interface ZpdWeaknessRadarCardProps {
  uid?: string | null;
  localWeakTopics?: string[];
  localQuestionPool?: MultipleChoiceQuestion[];
  onStart15mDrill?: (title: string, questions: MultipleChoiceQuestion[]) => void;
}

const LEVEL_LABELS: Record<string, string> = {
  nhan_biet: "Nhận biết",
  thong_hieu: "Thông hiểu",
  van_dung: "Vận dụng",
  van_dung_cao: "Vận dụng cao",
};

export const ZpdWeaknessRadarCard: React.FC<ZpdWeaknessRadarCardProps> = ({
  uid,
  localWeakTopics = [],
  localQuestionPool = [],
  onStart15mDrill,
}) => {
  const [weaknesses, setWeaknesses] = useState<ZpdWeaknessEntry[]>([]);
  const [targetMastery, setTargetMastery] = useState<number>(0.75);
  const [loading, setLoading] = useState<boolean>(true);
  const [launching, setLaunching] = useState<boolean>(false);
  const [notice, setNotice] = useState<string>("");

  const loadWeaknesses = async () => {
    setLoading(true);
    const res = await fetchZpdWeaknessesEdge(uid || undefined);
    if (res) {
      setWeaknesses(res.weaknesses);
      setTargetMastery(res.targetMastery);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadWeaknesses();
  }, [uid]);

  const handleLaunchDrill = async () => {
    if (launching) return;
    setLaunching(true);
    setNotice("");
    try {
      const mergedTopics = Array.from(
        new Set([...weaknesses.map((w) => w.topicCode), ...localWeakTopics].filter(Boolean)),
      ).slice(0, 4);
      const res = await generateZpd15mDrillEdge({
        clientSessionId: uid || undefined,
        weakTopics: mergedTopics,
      });
      let drillQuestions = res.questions;
      if (drillQuestions.length === 0 && localQuestionPool.length > 0) {
        drillQuestions = localQuestionPool
          .filter((q) => q.difficulty === "nhan_biet" || q.difficulty === "thong_hieu")
          .slice(0, 10);
        if (drillQuestions.length === 0) {
          drillQuestions = localQuestionPool.slice(0, 10);
        }
      }
      if (drillQuestions.length === 0) {
        setNotice("Chưa đủ câu hỏi nền tảng cho bộ đề chữa hổng. Hãy làm thêm 1 bài luyện tập trước.");
        return;
      }
      onStart15mDrill?.(res.title, drillQuestions);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Không thể tạo đề chữa hổng 15 phút.");
    } finally {
      setLaunching(false);
    }
  };

  const displayItems: Array<{
    key: string;
    topic: string;
    level: string;
    masteryPct: number;
    wrongCount: number;
    attemptsCount: number;
  }> =
    weaknesses.length > 0
      ? weaknesses.map((w, idx) => ({
          key: `${w.topicCode}-${w.cognitiveLevel}-${idx}`,
          topic: w.topicCode,
          level: LEVEL_LABELS[w.cognitiveLevel] || w.cognitiveLevel,
          masteryPct: Math.round(w.masteryScore * 100),
          wrongCount: w.wrongCount,
          attemptsCount: w.attemptsCount,
        }))
      : localWeakTopics.slice(0, 5).map((topic, idx) => ({
          key: `local-${idx}-${topic}`,
          topic,
          level: "Cần củng cố",
          masteryPct: 42,
          wrongCount: 1,
          attemptsCount: 1,
        }));

  return (
    <div className="rounded-3xl border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-rose-700 dark:text-rose-400">
            <Crosshair className="h-4 w-4" />
            <span>Radar Lỗ Hổng Kiến Thức (ZPD Error Radar)</span>
          </div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Vùng kiến thức cần bồi đắp ngay để đạt ngưỡng {Math.round(targetMastery * 100)}%
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadWeaknesses()}
            disabled={loading}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
          {onStart15mDrill && (
            <button
              type="button"
              onClick={() => void handleLaunchDrill()}
              disabled={launching}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{launching ? "Đang lắp ráp đề 15p..." : "Làm ngay đề chữa hổng 15 phút"}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
          {notice}
        </div>
      )}

      {displayItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 p-4 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
          <Sparkles className="h-4 w-4 text-indigo-500 shrink-0" />
          <span>
            Chưa ghi nhận lỗ hổng chuyên đề nào. Khi bạn làm đề trên Đấu Trường, Radar ZPD sẽ tự động đo mức độ thành thạo từng dạng toán và gợi ý đề bù 15 phút.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {displayItems.map((item) => {
            const targetPct = Math.round(targetMastery * 100);
            const isCritical = item.masteryPct < 55;
            return (
              <div key={item.key} className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                    {isCritical && <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
                    <span>{item.topic}</span>
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {item.level}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums font-extrabold text-slate-700 dark:text-slate-200">
                    {item.masteryPct}% / mục tiêu {targetPct}% · Sai {item.wrongCount}/{item.attemptsCount}
                  </span>
                </div>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isCritical ? "bg-rose-600" : item.masteryPct < targetPct ? "bg-amber-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${Math.max(6, Math.min(100, item.masteryPct))}%` }}
                  />
                  <div
                    className="absolute inset-y-0 w-0.5 bg-slate-900/60 dark:bg-white/70"
                    style={{ left: `${targetPct}%` }}
                    title={`Mục tiêu thành thạo ${targetPct}%`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
