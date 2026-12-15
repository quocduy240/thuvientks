import React, { useEffect, useState } from "react";
import {
  createQrInviteToken,
  fetchAiLibraryStatsEdge,
  fetchEdgeSnapshot,
  generateSignedEmbedConfig,
  previewOrCommitLibraryImportEdge,
  saveAiSolverConfigEdge,
  triggerAdminMirrorMediaR2,
  triggerAdminSeedD1,
  triggerAiSolverBatchEdge,
  type AiLibraryStatsResponse,
} from "../../../adapters/cloudflareEdgeClient";
import type {
  CloudflareEdgeSnapshot,
  EmbedWidgetConfig,
  QrInviteTokenPayload,
} from "../../../core/edu-types";

interface UseAdminCloudflareSyncParams {
  uid: string | null;
  displayName: string;
  isAdmin: boolean;
  setNotice: (notice: { type: "ok" | "err"; text: string } | null) => void;
}

export function useAdminCloudflareSync({
  uid,
  displayName,
  isAdmin,
  setNotice,
}: UseAdminCloudflareSyncParams) {
  const [aiLibraryStats, setAiLibraryStats] = useState<AiLibraryStatsResponse | null>(null);
  const [aiSolverBusy, setAiSolverBusy] = useState(false);
  const [aiQuotaCapDraft, setAiQuotaCapDraft] = useState<number>(180);
  const [aiBatchSizeDraft, setAiBatchSizeDraft] = useState<number>(5);

  const [edgeSnapshot, setEdgeSnapshot] = useState<CloudflareEdgeSnapshot | null>(null);
  const [edgeBusy, setEdgeBusy] = useState<string | null>(null);
  const [mirroredSampleAssets, setMirroredSampleAssets] = useState<
    Array<{ sourceUrl: string; r2Url: string; objectKey: string }>
  >([]);

  const [qrStudentCode, setQrStudentCode] = useState("");
  const [qrClassHash, setQrClassHash] = useState("");
  const [qrStudentName, setQrStudentName] = useState("");
  const [qrTenantId, setQrTenantId] = useState("tks-national");
  const [generatedQrInvite, setGeneratedQrInvite] = useState<QrInviteTokenPayload | null>(null);

  const [embedTenantId, setEmbedTenantId] = useState("tks-national");
  const [embedModule, setEmbedModule] = useState<EmbedWidgetConfig["module"]>("vnedu_parent");
  const [embedTargetOrigin, setEmbedTargetOrigin] = useState("https://portal.truonghoc.edu.vn");
  const [generatedEmbed, setGeneratedEmbed] = useState<EmbedWidgetConfig | null>(null);

  useEffect(() => {
    if (!uid || !isAdmin) return;
    fetchEdgeSnapshot().then(setEdgeSnapshot).catch(() => {});
    fetchAiLibraryStatsEdge()
      .then((stats) => {
        if (stats) {
          setAiLibraryStats(stats);
          setAiQuotaCapDraft(stats.config.dailyFreeQuotaCap);
          setAiBatchSizeDraft(stats.config.batchSizePerRun);
        }
      })
      .catch(() => {});
  }, [uid, isAdmin]);

  const handleRunAiSolverBatch = async (
    mode: "auto" | "initial_coverage" | "popular_refresh",
  ) => {
    setAiSolverBusy(true);
    setNotice(null);
    try {
      const res = await triggerAiSolverBatchEdge({ maxItems: aiBatchSizeDraft, mode });
      const stats = await fetchAiLibraryStatsEdge();
      if (stats) setAiLibraryStats(stats);
      setNotice({
        type: "ok",
        text: res.message || res.run?.summary || "AI Solver đã hoàn tất lô xử lý ưu tiên.",
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi chạy AI Background Solver.",
      });
    } finally {
      setAiSolverBusy(false);
    }
  };

  const handleToggleAiSolverEnabled = async () => {
    if (!aiLibraryStats) return;
    setAiSolverBusy(true);
    try {
      await saveAiSolverConfigEdge({
        enabled: !aiLibraryStats.config.enabled,
        dailyFreeQuotaCap: aiQuotaCapDraft,
        batchSizePerRun: aiBatchSizeDraft,
      });
      const stats = await fetchAiLibraryStatsEdge();
      if (stats) setAiLibraryStats(stats);
      setNotice({
        type: "ok",
        text: !aiLibraryStats.config.enabled
          ? "Đã BẬT tiến trình AI chạy ngầm giải đề theo lịch Cloudflare Cron."
          : "Đã TẠM DỪNG tiến trình AI chạy ngầm tự động.",
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu cấu hình AI Solver.",
      });
    } finally {
      setAiSolverBusy(false);
    }
  };

  const handleSaveAiSolverBudget = async () => {
    setAiSolverBusy(true);
    try {
      await saveAiSolverConfigEdge({
        dailyFreeQuotaCap: aiQuotaCapDraft,
        batchSizePerRun: aiBatchSizeDraft,
      });
      const stats = await fetchAiLibraryStatsEdge();
      if (stats) setAiLibraryStats(stats);
      setNotice({
        type: "ok",
        text: `Đã cập nhật ngân sách Free-Tier (${aiQuotaCapDraft} lượt/ngày · lô ${aiBatchSizeDraft} câu).`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi cập nhật ngân sách AI.",
      });
    } finally {
      setAiSolverBusy(false);
    }
  };

  const handleRefreshEdgeSnapshot = async () => {
    setEdgeBusy("snapshot");
    try {
      const snap = await fetchEdgeSnapshot();
      setEdgeSnapshot(snap);
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải trạng thái Edge.",
      });
    } finally {
      setEdgeBusy(null);
    }
  };

  const handleSeedD1 = async () => {
    setEdgeBusy("seed");
    setNotice({
      type: "ok",
      text: "Đang đọc & chuẩn hóa dữ liệu từ Eureka LMS, Toán Khai Sáng và Danh mục 2.067 đề...",
    });
    try {
      const [azotaMod, vinatestMod, catalogMod] = await Promise.all([
        import("../../azota-lms/azota-seed-data.json"),
        import("../../vinatest/vinatest-seed-data.json"),
        import("../../vinatest/exam-catalog-2067.json"),
      ]);
      const azotaData = (azotaMod.default || azotaMod) as Record<string, unknown>;
      const tksQuestionBankData = (vinatestMod.default || vinatestMod) as Record<string, unknown>;
      const catalogData = (catalogMod.default || catalogMod) as {
        thptExams?: Array<Record<string, unknown>>;
        dgnlExams?: Array<Record<string, unknown>>;
      };

      const urlSet = new Set<string>();
      const collectUrls = (val: unknown) => {
        if (!val) return;
        if (typeof val === "string") {
          const matches = val.match(
            /https:\/\/[^\s"'<>)]+\.(?:png|jpe?g|webp|gif|mp3|wav|ogg|m4a)(?:\?[^\s"'<>)]*)?/gi,
          );
          if (matches) matches.forEach((u) => urlSet.add(u));
          return;
        }
        if (Array.isArray(val)) {
          val.forEach(collectUrls);
          return;
        }
        if (typeof val === "object") {
          Object.values(val as Record<string, unknown>).forEach(collectUrls);
        }
      };
      collectUrls(azotaData.examLibrary);
      collectUrls(tksQuestionBankData.questions);

      let addedExams = 0;
      let addedQuestions = 0;
      let skippedExams = 0;

      try {
        const [azRes, vtRes] = await Promise.all([
          previewOrCommitLibraryImportEdge({
            format: "azota_json",
            rawPayload: azotaData,
            defaults: {
              grade: 12,
              subjectId: "math",
              purposeCode: "THPT_QG",
              year: 2026,
              examTitle: "Kho Đề Toán THPT Chuẩn Hóa",
              sourceName: "Kho Đề Toán Khai Sáng (Eureka LMS)",
              visibilityScope: "federated_global",
              authorName: displayName || "Ban Quản trị Toán Khai Sáng",
            },
            mode: "commit",
            archiveToR2: true,
          }),
          previewOrCommitLibraryImportEdge({
            format: "vinatest_json",
            rawPayload: tksQuestionBankData,
            defaults: {
              grade: 12,
              subjectId: "math",
              purposeCode: "THPT_QG",
              year: 2026,
              examTitle: "Ngân Hàng Câu Hỏi Chuẩn Toán Khai Sáng",
              sourceName: "Kho Học Liệu Toán Khai Sáng",
              visibilityScope: "federated_global",
              authorName: displayName || "Ban Quản trị Toán Khai Sáng",
            },
            mode: "commit",
            archiveToR2: true,
          }),
        ]);
        addedExams += (azRes.examsAdded || 0) + (vtRes.examsAdded || 0);
        skippedExams += (azRes.examsSkipped || 0) + (vtRes.examsSkipped || 0);
        addedQuestions += (azRes.questionsAdded || 0) + (vtRes.questionsAdded || 0);
      } catch {
        // Continue with catalog sync if base seed already partially exists
      }

      const catalogEntries = [
        ...(Array.isArray(catalogData.thptExams) ? catalogData.thptExams : []),
        ...(Array.isArray(catalogData.dgnlExams) ? catalogData.dgnlExams : []),
      ];
      const CHUNK_SIZE = 400;
      const totalChunks = Math.ceil(catalogEntries.length / CHUNK_SIZE);
      for (let i = 0; i < catalogEntries.length; i += CHUNK_SIZE) {
        const batchIdx = Math.floor(i / CHUNK_SIZE) + 1;
        const slice = catalogEntries.slice(i, i + CHUNK_SIZE);
        setNotice({
          type: "ok",
          text: `Đang đồng bộ danh mục 2.067 đề lên Cloudflare D1 & R2 (lô ${batchIdx}/${totalChunks})...`,
        });
        const catRes = await previewOrCommitLibraryImportEdge({
          format: "catalog_2067_json",
          rawPayload: slice,
          defaults: {
            grade: 12,
            subjectId: "math",
            visibilityScope: "federated_global",
            authorName: displayName || "Thư viện Toán Khai Sáng",
            sourceName: `Danh mục đề Toán Khai Sáng (${batchIdx}/${totalChunks})`,
          },
          mode: "commit",
          archiveToR2: true,
        });
        addedExams += catRes.examsAdded || 0;
        skippedExams += catRes.examsSkipped || 0;
      }

      const res = await triggerAdminSeedD1(Array.from(urlSet));
      const snap = await fetchEdgeSnapshot().catch(() => null);
      if (snap) setEdgeSnapshot(snap);
      setNotice({
        type: "ok",
        text: `${res.message} · Đã nạp mới ${addedExams} đề, ${addedQuestions} câu hỏi (bỏ qua ${skippedExams} đề đã tồn tại).`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi đồng bộ dữ liệu thư viện lên đám mây.",
      });
    } finally {
      setEdgeBusy(null);
    }
  };

  const handleMirrorMediaR2 = async () => {
    setEdgeBusy("mirror");
    setNotice(null);
    try {
      let totalMirrored = 0;
      let totalSkipped = 0;
      let totalFailed = 0;
      let remaining = 0;
      const collectedSamples: Array<{ sourceUrl: string; r2Url: string; objectKey: string }> = [];

      for (let round = 0; round < 10; round++) {
        const res = await triggerAdminMirrorMediaR2();
        totalMirrored += res.mirroredCount || 0;
        totalSkipped += res.skippedCount || 0;
        totalFailed += res.failedCount || 0;
        remaining = res.remainingPending ?? 0;
        for (const s of res.sampleAssets || []) {
          if (collectedSamples.length < 8) collectedSamples.push(s);
        }
        setNotice({
          type: "ok",
          text: `Đang đồng bộ Media vào R2 (đợt ${round + 1}): đã lưu ${totalMirrored} tệp, còn ${remaining} URL chờ...`,
        });
        if (remaining <= 0 || (res.mirroredCount === 0 && res.skippedCount === 0)) {
          break;
        }
      }

      setMirroredSampleAssets(collectedSamples);
      const snap = await fetchEdgeSnapshot().catch(() => null);
      if (snap) setEdgeSnapshot(snap);
      setNotice({
        type: "ok",
        text: `Hoàn tất đồng bộ R2: đã lưu ${totalMirrored} tệp mới (bỏ qua ${totalSkipped}, lỗi ${totalFailed}${remaining > 0 ? `, còn ${remaining} URL cần kiểm tra lại` : ""}).`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi đồng bộ tệp đa phương tiện.",
      });
    } finally {
      setEdgeBusy(null);
    }
  };

  const handleCreateQrInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setEdgeBusy("qr");
    setNotice(null);
    try {
      const invite = await createQrInviteToken({
        tenantId: qrTenantId.trim() || "tks-national",
        studentCode: qrStudentCode.trim().toUpperCase(),
        classCodeHash: qrClassHash.trim().toLowerCase(),
        studentName: qrStudentName.trim(),
      });
      setGeneratedQrInvite(invite);
      setNotice({
        type: "ok",
        text: `Đã phát hành mã mời Zero-OTP cho học sinh ${invite.studentName} (${invite.studentCode}).`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo mã mời QR.",
      });
    } finally {
      setEdgeBusy(null);
    }
  };

  const handleGenerateEmbed = async (e: React.FormEvent) => {
    e.preventDefault();
    setEdgeBusy("embed");
    setNotice(null);
    try {
      const cfg = await generateSignedEmbedConfig({
        tenantId: embedTenantId.trim() || "tks-national",
        module: embedModule,
        targetOrigin: embedTargetOrigin.trim(),
      });
      setGeneratedEmbed(cfg);
      setNotice({ type: "ok", text: "Đã ký token nhúng Embed SDK an toàn (hạn 7 ngày)." });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo cấu hình nhúng.",
      });
    } finally {
      setEdgeBusy(null);
    }
  };

  return {
    aiLibraryStats,
    aiSolverBusy,
    aiQuotaCapDraft,
    setAiQuotaCapDraft,
    aiBatchSizeDraft,
    setAiBatchSizeDraft,
    edgeSnapshot,
    edgeBusy,
    mirroredSampleAssets,
    qrStudentCode,
    setQrStudentCode,
    qrClassHash,
    setQrClassHash,
    qrStudentName,
    setQrStudentName,
    qrTenantId,
    setQrTenantId,
    generatedQrInvite,
    embedTenantId,
    setEmbedTenantId,
    embedModule,
    setEmbedModule,
    embedTargetOrigin,
    setEmbedTargetOrigin,
    generatedEmbed,
    handleRunAiSolverBatch,
    handleToggleAiSolverEnabled,
    handleSaveAiSolverBudget,
    handleRefreshEdgeSnapshot,
    handleSeedD1,
    handleMirrorMediaR2,
    handleCreateQrInvite,
    handleGenerateEmbed,
  };
}
