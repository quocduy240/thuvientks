import React from "react";
import { Bot, Database, HardDrive, RefreshCw, Sparkles } from "lucide-react";
import { LiveWorkspaceClassroomHub } from "../../../../components/LiveWorkspaceClassroomHub";
import type { AiLibraryStatsResponse } from "../../../../adapters/cloudflareEdgeClient";
import type { CloudflareEdgeSnapshot } from "../../../../core/edu-types";
import type { ClassroomDoc } from "../../../vinatest/vinatest-types";
import { AdminQrAndEmbedSection } from "./AdminQrAndEmbedSection";
import type { useAdminCloudflareSync } from "../../hooks/useAdminCloudflareSync";

type CloudflareSyncState = ReturnType<typeof useAdminCloudflareSync>;

interface AdminCloudflareTabProps {
  uid: string;
  displayName: string;
  metricsSummary: Record<string, unknown>;
  classroomRows: Array<{
    classroom: ClassroomDoc;
    submissionsCount: number;
    avgScore: number | null;
  }>;
  sync: CloudflareSyncState;
}

export const AdminCloudflareTab: React.FC<AdminCloudflareTabProps> = ({
  uid,
  displayName,
  metricsSummary,
  classroomRows,
  sync,
}) => {
  const {
    edgeSnapshot,
    edgeBusy,
    mirroredSampleAssets,
    aiLibraryStats,
    aiSolverBusy,
    aiQuotaCapDraft,
    setAiQuotaCapDraft,
    aiBatchSizeDraft,
    setAiBatchSizeDraft,
    handleRefreshEdgeSnapshot,
    handleSeedD1,
    handleMirrorMediaR2,
    handleToggleAiSolverEnabled,
    handleRunAiSolverBatch,
    handleSaveAiSolverBudget,
  } = sync;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Đồng bộ Dữ liệu Chính thức &amp; Tệp Đa phương tiện Đám mây
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Môi trường vận hành:{" "}
              <strong className="font-mono text-blue-700 dark:text-blue-400">
                {edgeSnapshot?.mode === "cloudflare_worker"
                  ? "Hệ thống Đám mây (Production)"
                  : "Máy chủ Nội bộ (Local)"}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={edgeBusy !== null}
              onClick={() => void handleRefreshEdgeSnapshot()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              disabled={edgeBusy !== null}
              onClick={() => void handleSeedD1()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{edgeBusy === "seed" ? "Đang đồng bộ..." : "Đồng bộ Thư viện lên Đám mây"}</span>
            </button>
            <button
              type="button"
              disabled={edgeBusy !== null}
              onClick={() => void handleMirrorMediaR2()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>{edgeBusy === "mirror" ? "Đang tải tệp..." : "Đồng bộ Ảnh/Audio lên Kho Media"}</span>
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
            <div className="text-slate-500 dark:text-slate-400 font-bold">Kho Thư viện Đám mây</div>
            <div className="text-xl font-black font-mono tabular-nums">
              {edgeSnapshot?.examsCount ?? 0} đề · {edgeSnapshot?.questionsCount ?? 0} câu
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {edgeSnapshot?.tenantsCount ?? 1} đơn vị · {edgeSnapshot?.learnersCount ?? 0} hồ sơ HS
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
            <div className="text-slate-500 dark:text-slate-400 font-bold">Kho Tệp Đa phương tiện</div>
            <div className="text-xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              {edgeSnapshot?.mediaMirroredCount ?? 0} tệp đã lưu
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              Chờ đồng bộ từ nguồn ngoài: {edgeSnapshot?.mediaExternalPendingCount ?? 0} URL
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
            <div className="text-slate-500 dark:text-slate-400 font-bold">Bộ nhớ Tối ưu Phản hồi AI</div>
            <div className="text-xl font-black text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
              {edgeSnapshot?.aiCache.totalHits ?? 0} lượt tái sử dụng
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              Tiết kiệm ~{(edgeSnapshot?.aiCache.estimatedTokensSaved ?? 0).toLocaleString("vi-VN")} tokens
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
            <div className="text-slate-500 dark:text-slate-400 font-bold">Lớp học Meet / Zoom Live</div>
            <div className="text-xl font-black text-blue-700 dark:text-blue-400 font-mono tabular-nums">
              {edgeSnapshot?.liveSessionsCount ?? 0} phòng học
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Google Workspace + Zoom URL
            </div>
          </div>
        </div>

        {mirroredSampleAssets.length > 0 && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 p-3 text-xs space-y-1.5">
            <div className="font-extrabold text-emerald-900 dark:text-emerald-300">
              Các tài nguyên vừa đồng bộ thành công vào kho lưu trữ:
            </div>
            {mirroredSampleAssets.map((a, i) => (
              <div key={i} className="font-mono text-[11px] truncate">
                {a.r2Url} ← {a.sourceUrl}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-slate-100">
              <Bot className="h-4.5 w-4.5 text-indigo-600 dark:text-indigo-400" />
              <span>AI Giải Đề Tự Động Chạy Ngầm &amp; Thư Viện Lời Giải Riêng (D1 + KV + R2)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tự động ưu tiên giải đề phổ biến nhất trong thư viện, tiết kiệm quota Free-Tier, gắn kết đề gốc để đối chiếu đáp án Thầy/Cô và quay vòng cập nhật cách giải mới.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiSolverBusy || !aiLibraryStats}
              onClick={() => void handleToggleAiSolverEnabled()}
              className={`rounded-xl px-3 py-2 text-xs font-extrabold cursor-pointer ${
                aiLibraryStats?.config.enabled
                  ? "border border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {aiLibraryStats?.config.enabled ? "Cron 15p: Đang BẬT" : "Cron 15p: Đang TẮT"}
            </button>
            <button
              type="button"
              disabled={aiSolverBusy}
              onClick={() => void handleRunAiSolverBatch("auto")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{aiSolverBusy ? "AI đang giải..." : "Chạy AI giải lô ưu tiên ngay"}</span>
            </button>
            <button
              type="button"
              disabled={aiSolverBusy}
              onClick={() => void handleRunAiSolverBatch("popular_refresh")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Bổ sung cách giải mới (Đề Hot)</span>
            </button>
          </div>
        </div>

        {aiLibraryStats && (
          <AiSolverStatsBody
            stats={aiLibraryStats}
            aiSolverBusy={aiSolverBusy}
            aiQuotaCapDraft={aiQuotaCapDraft}
            setAiQuotaCapDraft={setAiQuotaCapDraft}
            aiBatchSizeDraft={aiBatchSizeDraft}
            setAiBatchSizeDraft={setAiBatchSizeDraft}
            onSaveBudget={handleSaveAiSolverBudget}
          />
        )}
      </section>

      <AdminQrAndEmbedSection
        edgeBusy={sync.edgeBusy}
        qrStudentCode={sync.qrStudentCode}
        setQrStudentCode={sync.setQrStudentCode}
        qrClassHash={sync.qrClassHash}
        setQrClassHash={sync.setQrClassHash}
        qrStudentName={sync.qrStudentName}
        setQrStudentName={sync.setQrStudentName}
        qrTenantId={sync.qrTenantId}
        setQrTenantId={sync.setQrTenantId}
        generatedQrInvite={sync.generatedQrInvite}
        onCreateQrInvite={sync.handleCreateQrInvite}
        embedTenantId={sync.embedTenantId}
        setEmbedTenantId={sync.setEmbedTenantId}
        embedModule={sync.embedModule}
        setEmbedModule={sync.setEmbedModule}
        embedTargetOrigin={sync.embedTargetOrigin}
        setEmbedTargetOrigin={sync.setEmbedTargetOrigin}
        generatedEmbed={sync.generatedEmbed}
        onGenerateEmbed={sync.handleGenerateEmbed}
      />

      <LiveWorkspaceClassroomHub
        tenantId="tks-national"
        classroomId="cls-global-live"
        classroomName="Hệ thống Lớp học Trực tuyến & Livestream Toàn trường"
        canManage={true}
        currentUser={{ uid, displayName }}
        sheetsExportData={{
          spreadsheetTitle: `Toán Khai Sáng — Báo cáo Điều hành ${new Date().toLocaleDateString("vi-VN")}`,
          sheetTitle: "LopHoc",
          headers: ["Mã lớp", "Tên lớp", "Năm học", "Học kỳ", "Giáo viên", "Sĩ số", "Bài nộp", "Điểm TB"],
          rows: classroomRows.map((r) => [
            r.classroom.code,
            r.classroom.name,
            r.classroom.academicYear,
            r.classroom.semester,
            r.classroom.teacherName,
            r.classroom.memberCount,
            r.submissionsCount,
            r.avgScore ?? 0,
          ]),
        }}
        driveBackupData={{
          filename: `toankhaisang-executive-snapshot-${new Date().toISOString().slice(0, 10)}.json`,
          mimeType: "application/json",
          content: JSON.stringify(
            { exportedAt: new Date().toISOString(), metrics: metricsSummary, edgeSnapshot: edgeSnapshot as CloudflareEdgeSnapshot | null },
            null,
            2,
          ),
        }}
      />
    </div>
  );
};

interface AiSolverStatsBodyProps {
  stats: AiLibraryStatsResponse;
  aiSolverBusy: boolean;
  aiQuotaCapDraft: number;
  setAiQuotaCapDraft: (val: number) => void;
  aiBatchSizeDraft: number;
  setAiBatchSizeDraft: (val: number) => void;
  onSaveBudget: () => Promise<void>;
}

const AiSolverStatsBody: React.FC<AiSolverStatsBodyProps> = ({
  stats,
  aiSolverBusy,
  aiQuotaCapDraft,
  setAiQuotaCapDraft,
  aiBatchSizeDraft,
  setAiBatchSizeDraft,
  onSaveBudget,
}) => (
  <>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 space-y-1">
        <div className="text-slate-500 dark:text-slate-400 font-bold">Độ phủ Kho Lời Giải AI</div>
        <div className="text-xl font-black font-mono tabular-nums text-indigo-700 dark:text-indigo-300">
          {stats.coverage.solvedQuestionsCount}/{stats.coverage.totalQuestionsInLibrary} câu ({stats.coverage.coveragePercent}%)
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          Còn chờ giải: {stats.coverage.unsolvedQuestionsCount} câu
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 space-y-1">
        <div className="text-slate-500 dark:text-slate-400 font-bold">Đối chiếu Đáp Án Thầy/Cô</div>
        <div className="text-xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
          {stats.coverage.alignmentRatePercent}% khớp
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          {stats.coverage.alignedCount} khớp · {stats.coverage.mismatchCount} cần rà soát
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 space-y-1">
        <div className="text-slate-500 dark:text-slate-400 font-bold">Ngân sách Free-Tier Hôm nay</div>
        <div className="text-xl font-black font-mono tabular-nums text-blue-700 dark:text-blue-400">
          {stats.quota.usedToday} / {stats.quota.dailyCap}
        </div>
        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          Còn {stats.quota.remainingToday} lượt · Model {stats.config.primaryModel}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 space-y-2">
        <div className="text-slate-500 dark:text-slate-400 font-bold">Điều chỉnh Tiết kiệm Quota</div>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={10}
            max={2000}
            value={aiQuotaCapDraft}
            onChange={(e) => setAiQuotaCapDraft(Number(e.target.value) || 180)}
            className="w-20 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 font-mono font-bold"
            aria-label="Giới hạn lượt AI miễn phí mỗi ngày"
          />
          <input
            type="number"
            min={1}
            max={15}
            value={aiBatchSizeDraft}
            onChange={(e) => setAiBatchSizeDraft(Number(e.target.value) || 5)}
            className="w-16 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 font-mono font-bold"
            aria-label="Số câu mỗi lô"
          />
          <button
            type="button"
            disabled={aiSolverBusy}
            onClick={() => void onSaveBudget()}
            className="rounded-lg bg-slate-900 dark:bg-blue-700 px-2.5 py-1 font-bold text-white cursor-pointer"
          >
            Lưu
          </button>
        </div>
      </div>
    </div>

    <div className="grid gap-4 lg:grid-cols-2 text-xs">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
        <div className="font-extrabold text-slate-800 dark:text-slate-200">
          Top Đề Thi Được Làm Nhiều Nhất (Ưu tiên giải trước &amp; làm mới cách giải)
        </div>
        {stats.topPopularExams.length === 0 ? (
          <div className="text-slate-500 py-3">Chưa có đề thi trong D1. Hãy bấm Đồng bộ Thư viện lên Đám mây.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.topPopularExams.slice(0, 6).map((ex) => (
              <div key={ex.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{ex.title}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Khối {ex.grade} · {ex.attemptCount} lượt làm · {ex.questionCount} câu
                  </div>
                </div>
                <div className="shrink-0 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  AI {ex.aiSolvedCount}/{ex.questionCount} ({ex.aiAlignedCount} khớp)
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
        <div className="font-extrabold text-slate-800 dark:text-slate-200">
          Nhật Ký Chạy Ngầm Gần Đây (D1 Runs)
        </div>
        {stats.recentRuns.length === 0 ? (
          <div className="text-slate-500 py-3">Chưa có phiên chạy AI ngầm nào. Hãy bấm Chạy AI giải lô ưu tiên ngay.</div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {stats.recentRuns.slice(0, 6).map((run) => (
              <div key={run.id} className="py-2 space-y-0.5">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-bold text-indigo-700 dark:text-indigo-300">
                    {run.triggerSource} · {run.runPhase}
                  </span>
                  <span className="text-slate-500">
                    {run.processedCount} câu ({run.alignedCount} khớp) · {run.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{run.summary}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  </>
);
