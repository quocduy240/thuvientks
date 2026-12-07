import React, { useEffect, useState } from "react";
import { Mafs, Coordinates, Plot } from "mafs";
import {
  BarChart3,
  BookOpen,
  Box,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  LineChart,
  Loader2,
  MonitorPlay,
  Plus,
  Presentation,
  QrCode,
  Save,
  Share2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import type {
  LessonInteractiveEmbed,
  LessonPlan5512,
  LessonPlanQuickQuizSeed,
  SharedResourceRecord,
} from "../../domain/ports";
import {
  deleteTeacherLessonPlanUseCase,
  generateCv5512LessonPlanUseCase,
  listTeacherLessonPlansUseCase,
  publishSharedResourceUseCase,
  saveTeacherLessonPlanUseCase,
} from "../../application/use-cases/examAndClassroomUseCases";
import {
  buildAndPublishMatrixExamEdge,
  fetchMatrixAnalyticsEdge,
  type MatrixAnalyticsResponse,
} from "../../adapters/cloudflareEdgeClient";
import type { MoetMatrixBlueprint } from "../../core/moet-matrix-engine";
import type { NormalizedQuestionV2 } from "../../core/universal-exam-importer";
import {
  createGoogleDocReport,
  createGoogleSlidesLesson,
  ensureDriveFolder,
  moveDriveFileToFolder,
} from "../../services/googleWorkspace";
import { connectGoogleWorkspacePopup, getWorkspaceAccessToken } from "../../lib/firebase";
import { MathRenderer } from "../vinatest/MathRenderer";
import { ResourceShareQrModal } from "../../components/ResourceShareQrModal";
import { SpatialGeometry3DCanvas } from "../../components/SpatialGeometry3DCanvas";
import {
  DEFAULT_SPATIAL_GEOMETRY_STATE,
  type SpatialSolidKind,
} from "../../types/spatialGeometry";
import {
  escapeHtml,
  evaluateSafeMathExpression,
} from "../../utils/examExportAndPrint";
import { buildQrSvgDataUrl } from "../../utils/qrSvgGenerator";
import type { CanonicalQuestionDoc } from "../vinatest/vinatest-types";
import { generateShortId, saveQuestionToCanonicalBank } from "../../services/firestoreEcosystem";

function mapPresetToSolidKind(
  preset?: LessonInteractiveEmbed["spatialPreset"],
): SpatialSolidKind {
  switch (preset) {
    case "pyramid_regular":
      return "pyramid_square";
    case "pyramid_right":
      return "pyramid_perp";
    case "prism_right":
      return "prism_tri";
    case "cone":
      return "cone";
    case "cylinder":
      return "cylinder";
    case "sphere":
      return "sphere";
    default:
      return "pyramid_perp";
  }
}

const SPATIAL_PRESET_LABELS: Array<{
  id: NonNullable<LessonInteractiveEmbed["spatialPreset"]>;
  label: string;
}> = [
  { id: "pyramid_right", label: "Chóp SA ⊥ đáy" },
  { id: "pyramid_regular", label: "Chóp tứ giác đều" },
  { id: "prism_right", label: "Lăng trụ tam giác" },
  { id: "cone", label: "Hình nón" },
  { id: "cylinder", label: "Hình trụ" },
  { id: "sphere", label: "Mặt cầu" },
];

export interface LessonPlan5512PanelProps {
  uid: string;
  displayName: string;
  initialRemixedLesson?: LessonPlan5512 | null;
  onConvertSeedsToExamBasket: (
    examTitle: string,
    savedQuestionIds: string[],
  ) => void;
}

const SUBJECT_OPTIONS = [
  "Toán học",
  "Ngữ văn",
  "Tiếng Anh",
  "Vật lý",
  "Hóa học",
  "Sinh học",
  "Khoa học tự nhiên",
  "Lịch sử & Địa lý",
  "Tin học",
];

const GRADE_OPTIONS = [
  "Lớp 1",
  "Lớp 2",
  "Lớp 3",
  "Lớp 4",
  "Lớp 5 (Đề chung Sở)",
  "Lớp 6",
  "Lớp 7",
  "Lớp 8",
  "Lớp 9 (Đề chung Sở)",
  "Lớp 10",
  "Lớp 11",
  "Lớp 12 (Tốt nghiệp THPT)",
];

const TEXTBOOK_OPTIONS = [
  "Kết nối tri thức với cuộc sống",
  "Chân trời sáng tạo",
  "Cánh diều",
];

export const LessonPlan5512Panel: React.FC<LessonPlan5512PanelProps> = ({
  uid,
  displayName,
  initialRemixedLesson,
  onConvertSeedsToExamBasket,
}) => {
  const [subjectName, setSubjectName] = useState("Toán học");
  const [gradeLevel, setGradeLevel] = useState("Lớp 12 (Tốt nghiệp THPT)");
  const [textbookSeries, setTextbookSeries] = useState("Kết nối tri thức với cuộc sống");
  const [lessonTitle, setLessonTitle] = useState("Tính đơn điệu và cực trị của hàm số");
  const [durationPeriods, setDurationPeriods] = useState<number>(2);
  const [teacherNote, setTeacherNote] = useState("");

  const [currentPlan, setCurrentPlan] = useState<LessonPlan5512 | null>(
    initialRemixedLesson || null,
  );
  const [savedPlans, setSavedPlans] = useState<LessonPlan5512[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [convertingQuiz, setConvertingQuiz] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);

  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [shareModalResource, setShareModalResource] = useState<SharedResourceRecord | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    detail: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [publishingQuiz5Min, setPublishingQuiz5Min] = useState(false);
  const [projectorCode, setProjectorCode] = useState<string | null>(null);
  const [projectorAnalytics, setProjectorAnalytics] = useState<MatrixAnalyticsResponse | null>(
    null,
  );
  const [copiedQuizUrl, setCopiedQuizUrl] = useState(false);
  const [newSeedOpen, setNewSeedOpen] = useState(false);
  const [newSeedStem, setNewSeedStem] = useState("");
  const [newSeedOptA, setNewSeedOptA] = useState("");
  const [newSeedOptB, setNewSeedOptB] = useState("");
  const [newSeedOptC, setNewSeedOptC] = useState("");
  const [newSeedOptD, setNewSeedOptD] = useState("");
  const [newSeedKey, setNewSeedKey] = useState<"A" | "B" | "C" | "D">("A");

  useEffect(() => {
    if (initialRemixedLesson) {
      setCurrentPlan(initialRemixedLesson);
      setSubjectName(initialRemixedLesson.subjectName);
      setGradeLevel(initialRemixedLesson.gradeLevel);
      setTextbookSeries(initialRemixedLesson.textbookSeries);
      setLessonTitle(initialRemixedLesson.lessonTitle);
      setDurationPeriods(initialRemixedLesson.durationPeriods || 2);
    }
  }, [initialRemixedLesson]);

  useEffect(() => {
    let active = true;
    void listTeacherLessonPlansUseCase().then((list) => {
      if (active) setSavedPlans(list);
    });
    return () => {
      active = false;
    };
  }, [uid]);

  // Live poll classroom QR Quiz analytics while projector modal is open
  useEffect(() => {
    if (!projectorCode) return;
    let active = true;
    const poll = () => {
      void fetchMatrixAnalyticsEdge(projectorCode).then((data) => {
        if (active && data) setProjectorAnalytics(data);
      });
    };
    poll();
    const timer = window.setInterval(poll, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [projectorCode]);

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    const existing = getWorkspaceAccessToken();
    if (existing) return existing;
    const res = await connectGoogleWorkspacePopup();
    return res.accessToken || null;
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonTitle.trim()) return;
    setGenerating(true);
    setStatus(null);
    try {
      const plan = await generateCv5512LessonPlanUseCase({
        subjectName,
        gradeLevel,
        textbookSeries,
        lessonTitle: lessonTitle.trim(),
        durationPeriods,
        teacherNote: teacherNote.trim() || undefined,
      });
      plan.authorUid = uid;
      plan.authorName = displayName;
      setCurrentPlan(plan);
      setStatus({
        type: "ok",
        text: plan.cached
          ? "Đã tải Giáo án CV 5512 tức thì từ Edge Curriculum Cache (0đ token AI)!"
          : "AI đã soạn xong Giáo án chuẩn Phụ lục IV (Công văn 5512) kèm 3 câu trắc nghiệm kiểm tra nhanh!",
      });
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể soạn giáo án bằng AI.",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToLibrary = async () => {
    if (!currentPlan) return;
    setSaving(true);
    setStatus(null);
    try {
      const saved = await saveTeacherLessonPlanUseCase({
        ...currentPlan,
        authorUid: uid,
        authorName: displayName,
      });
      setCurrentPlan(saved);
      setSavedPlans((prev) => [saved, ...prev.filter((p) => p.id !== saved.id)]);
      setStatus({
        type: "ok",
        text: `Đã lưu giáo án "${saved.lessonTitle}" lên kho lưu trữ đám mây để dùng lại và đồng bộ các thiết bị.`,
      });
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu giáo án.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      await deleteTeacherLessonPlanUseCase(id);
      setSavedPlans((prev) => prev.filter((p) => p.id !== id));
      if (currentPlan?.id === id) setCurrentPlan(null);
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể xóa giáo án.",
      });
    }
  };

  const requestExportGoogleDocs = () => {
    if (!currentPlan) return;
    setPendingConfirm({
      title: "Xác nhận xuất Giáo án CV 5512 sang Google Docs",
      detail: `Hệ thống sẽ tạo tệp Google Docs chuẩn Phụ lục IV cho bài "${currentPlan.lessonTitle}" và tự động lưu vào thư mục "Toán Khai Sáng / Giáo Án 5512" trên Google Drive.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const root = await ensureDriveFolder("Toán Khai Sáng", undefined, token);
        const folder = await ensureDriveFolder("Giáo Án 5512", root.folderId, token);

        const acts = currentPlan.activities;
        const formatStage = (idx: number, s: typeof acts.khoiDong) =>
          `Thời lượng dự kiến: ${s.durationMin} phút\nMục tiêu: ${s.goal}\nNội dung: ${s.content}\nSản phẩm dự kiến: ${s.expectedProduct}\nTổ chức thực hiện: ${s.organization}`;

        const doc = await createGoogleDocReport(
          {
            title: `KHBD CV 5512 · ${currentPlan.subjectName} ${currentPlan.gradeLevel} · ${currentPlan.lessonTitle}`,
            sections: [
              {
                heading: "I. THÔNG TIN CHUNG (PHỤ LỤC IV · CV 5512/BGDĐT)",
                body: `Môn: ${currentPlan.subjectName} | Khối: ${currentPlan.gradeLevel}\nBộ sách: ${currentPlan.textbookSeries} | Thời lượng: ${currentPlan.durationPeriods} tiết\nGiáo viên thực hiện: ${displayName}`,
              },
              {
                heading: "II. MỤC TIÊU BÀI HỌC",
                body: `1. Kiến thức: ${currentPlan.objectives.knowledge}\n2. Năng lực: ${currentPlan.objectives.competencies}\n3. Phẩm chất: ${currentPlan.objectives.qualities}`,
              },
              {
                heading: "III. THIẾT BỊ DẠY HỌC & HỌC LIỆU",
                body: currentPlan.equipment,
              },
              {
                heading: `IV. HOẠT ĐỘNG 1: ${acts.khoiDong.title}`,
                body: formatStage(1, acts.khoiDong),
              },
              {
                heading: `HOẠT ĐỘNG 2: ${acts.hinhThanhKienThuc.title}`,
                body: formatStage(2, acts.hinhThanhKienThuc),
              },
              {
                heading: `HOẠT ĐỘNG 3: ${acts.luyenTap.title}`,
                body: formatStage(3, acts.luyenTap),
              },
              {
                heading: `HOẠT ĐỘNG 4: ${acts.vanDung.title}`,
                body: formatStage(4, acts.vanDung),
              },
              {
                heading: "V. HƯỚNG DẪN TỰ HỌC & DẶN DÒ",
                body: currentPlan.homework,
              },
            ],
          },
          token,
        );
        await moveDriveFileToFolder(doc.documentId, folder.folderId, token);

        const updated: LessonPlan5512 = {
          ...currentPlan,
          googleDocUrl: doc.documentUrl,
          authorUid: uid,
          authorName: displayName,
        };
        setCurrentPlan(updated);
        await saveTeacherLessonPlanUseCase(updated).catch(() => {});
        setStatus({
          type: "ok",
          text: `Đã xuất Giáo án "${currentPlan.lessonTitle}" vào Google Drive / Toán Khai Sáng / Giáo Án 5512!`,
        });
      },
    });
  };

  const requestExportGoogleSlides = () => {
    if (!currentPlan) return;
    setPendingConfirm({
      title: "Xác nhận tạo Bộ Slide Giảng Dạy trên Google Slides",
      detail: `Tạo ngay bộ trình chiếu 6 slide từ Giáo án "${currentPlan.lessonTitle}" (Mục tiêu + 4 Hoạt động trên lớp + Câu hỏi củng cố nhanh).`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const acts = currentPlan.activities;
        const pres = await createGoogleSlidesLesson(
          {
            title: `Bài giảng ${currentPlan.subjectName} · ${currentPlan.lessonTitle}`,
            slides: [
              {
                heading: "Mục tiêu bài học",
                bullets: [
                  `Kiến thức: ${currentPlan.objectives.knowledge}`,
                  `Năng lực: ${currentPlan.objectives.competencies}`,
                  `Thiết bị: ${currentPlan.equipment}`,
                ],
              },
              {
                heading: `1. ${acts.khoiDong.title} (${acts.khoiDong.durationMin}p)`,
                bullets: [acts.khoiDong.goal, acts.khoiDong.content, acts.khoiDong.expectedProduct],
              },
              {
                heading: `2. ${acts.hinhThanhKienThuc.title} (${acts.hinhThanhKienThuc.durationMin}p)`,
                bullets: [
                  acts.hinhThanhKienThuc.goal,
                  acts.hinhThanhKienThuc.content,
                  acts.hinhThanhKienThuc.expectedProduct,
                ],
              },
              {
                heading: `3. ${acts.luyenTap.title} (${acts.luyenTap.durationMin}p)`,
                bullets: [acts.luyenTap.goal, acts.luyenTap.content],
              },
              {
                heading: `4. ${acts.vanDung.title} & Dặn dò`,
                bullets: [acts.vanDung.content, `Về nhà: ${currentPlan.homework}`],
              },
            ],
          },
          token,
        );
        const updated: LessonPlan5512 = {
          ...currentPlan,
          googleSlidesUrl: pres.presentationUrl,
          authorUid: uid,
          authorName: displayName,
        };
        setCurrentPlan(updated);
        await saveTeacherLessonPlanUseCase(updated).catch(() => {});
        setStatus({
          type: "ok",
          text: `Đã tạo bài giảng Google Slides cho "${currentPlan.lessonTitle}"!`,
        });
      },
    });
  };

  const handleConvertToQuickExam = async () => {
    if (!currentPlan || !currentPlan.quickQuizSeeds.length) return;
    setConvertingQuiz(true);
    setStatus(null);
    try {
      const savedIds: string[] = [];
      for (const seed of currentPlan.quickQuizSeeds) {
        const docPayload: CanonicalQuestionDoc = {
          id: generateShortId("q5512"),
          authorId: uid,
          authorName: displayName,
          subjectId: currentPlan.subjectName.toLowerCase().includes("lý")
            ? "physics"
            : currentPlan.subjectName.toLowerCase().includes("hóa")
              ? "chemistry"
              : currentPlan.subjectName.toLowerCase().includes("anh")
                ? "english"
                : "math",
          topicId: "cv5512-quiz",
          trackIds: ["track-thpt-qg"],
          format: "mcq",
          questionType: "calculation",
          difficulty: "thong_hieu",
          grade: "GRADE_12",
          chapter: currentPlan.lessonTitle,
          topic: currentPlan.lessonTitle,
          questionCategory: `Kiểm tra nhanh · ${currentPlan.lessonTitle}`,
          crossTopics: [],
          parentQuestionId: "",
          content: seed.content,
          options:
            seed.options.length === 4
              ? seed.options
              : [
                  { id: "A", text: seed.options[0]?.text || "A" },
                  { id: "B", text: seed.options[1]?.text || "B" },
                  { id: "C", text: seed.options[2]?.text || "C" },
                  { id: "D", text: seed.options[3]?.text || "D" },
                ],
          correctOptionId: seed.correctOptionId || "A",
          explanation: seed.explanation,
          structuredExplanation: {
            givenInfo: currentPlan.lessonTitle,
            conceptHint: currentPlan.objectives.knowledge,
            stepByStep: seed.explanation,
            commonTrap: "Kiểm tra lại điều kiện xác định của bài toán.",
          },
          approvalStatus: "approved",
          approvedBy: displayName,
        };
        const id = await saveQuestionToCanonicalBank(docPayload);
        savedIds.push(id);
      }
      onConvertSeedsToExamBasket(
        `Kiểm tra 15 phút: ${currentPlan.lessonTitle}`,
        savedIds,
      );
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể chuyển câu hỏi sang giỏ đề.",
      });
    } finally {
      setConvertingQuiz(false);
    }
  };

  const handleShareLessonToColleagues = async () => {
    if (!currentPlan) return;
    setStatus(null);
    try {
      const resource = await publishSharedResourceUseCase({
        resourceType: "lesson_plan",
        title: `Giáo án CV 5512: ${currentPlan.lessonTitle}`,
        subjectName: currentPlan.subjectName,
        gradeLevel: currentPlan.gradeLevel,
        summary: `${currentPlan.textbookSeries} · ${currentPlan.durationPeriods} tiết · ${currentPlan.objectives.knowledge}`,
        payload: currentPlan as unknown as Record<string, unknown>,
        googleDriveUrl: currentPlan.googleDocUrl || currentPlan.googleSlidesUrl,
        allowRemix: true,
      });
      setShareModalResource(resource);
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo liên kết chia sẻ.",
      });
    }
  };

  const handleAddInteractiveEmbed = (kind: "mafs_2d" | "three_3d") => {
    if (!currentPlan) return;
    const nextItem: LessonInteractiveEmbed =
      kind === "mafs_2d"
        ? {
            id: generateShortId("emb2d"),
            kind: "mafs_2d",
            title: `Đồ thị hàm số minh họa · ${currentPlan.lessonTitle}`,
            caption: "Kéo/cuộn chuột trên đồ thị để khảo sát sự biến thiên và cực trị trực tiếp trên lớp.",
            mafsExpression: "x^3 - 3*x + 2",
            mafsSecondExpression: "",
            mafsDomain: [-4, 4],
          }
        : {
            id: generateShortId("emb3d"),
            kind: "three_3d",
            title: `Mô hình Hình học Không gian 3D · ${currentPlan.lessonTitle}`,
            caption: "Xoay trực tiếp khối đa diện trên bảng chiếu để học sinh quan sát đường cao & góc.",
            spatialPreset: "pyramid_right",
            spatialHeight: 3.8,
            spatialBaseSize: 3.6,
          };
    setCurrentPlan((prev) =>
      prev
        ? { ...prev, interactiveEmbeds: [...(prev.interactiveEmbeds || []), nextItem] }
        : prev,
    );
  };

  const handleUpdateEmbed = (id: string, patch: Partial<LessonInteractiveEmbed>) => {
    setCurrentPlan((prev) =>
      prev
        ? {
            ...prev,
            interactiveEmbeds: (prev.interactiveEmbeds || []).map((em) =>
              em.id === id ? { ...em, ...patch } : em,
            ),
          }
        : prev,
    );
  };

  const handleRemoveEmbed = (id: string) => {
    setCurrentPlan((prev) =>
      prev
        ? {
            ...prev,
            interactiveEmbeds: (prev.interactiveEmbeds || []).filter((em) => em.id !== id),
          }
        : prev,
    );
  };

  const handleAddQuickQuizSeed = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPlan || !newSeedStem.trim()) return;
    const seed: LessonPlanQuickQuizSeed = {
      content: newSeedStem.trim(),
      options: [
        { id: "A", text: newSeedOptA.trim() || "Phương án A" },
        { id: "B", text: newSeedOptB.trim() || "Phương án B" },
        { id: "C", text: newSeedOptC.trim() || "Phương án C" },
        { id: "D", text: newSeedOptD.trim() || "Phương án D" },
      ],
      correctOptionId: newSeedKey,
      explanation: `Đáp án đúng là ${newSeedKey}.`,
    };
    setCurrentPlan((prev) =>
      prev
        ? { ...prev, quickQuizSeeds: [...prev.quickQuizSeeds, seed] }
        : prev,
    );
    setNewSeedStem("");
    setNewSeedOptA("");
    setNewSeedOptB("");
    setNewSeedOptC("");
    setNewSeedOptD("");
    setNewSeedOpen(false);
  };

  const handleLaunch5MinQrQuiz = async () => {
    if (!currentPlan || currentPlan.quickQuizSeeds.length === 0) return;
    setPublishingQuiz5Min(true);
    setStatus(null);
    try {
      const seeds = currentPlan.quickQuizSeeds.slice(0, 10);
      const ptsPerQ = Number((10 / Math.max(1, seeds.length)).toFixed(2));
      const normalizedQuestions: NormalizedQuestionV2[] = seeds.map((s, idx) => ({
        uid: `qz5_${currentPlan.id}_${idx + 1}`,
        orderIndex: idx + 1,
        questionType: "mcq",
        cognitiveLevel: "TH",
        grade: currentPlan.gradeLevel,
        subject: currentPlan.subjectName,
        chapter: currentPlan.lessonTitle,
        topic: currentPlan.lessonTitle,
        points: ptsPerQ,
        stem: s.content,
        options: s.options.map((o) => ({ id: o.id, text: o.text })),
        correctAnswer: s.correctOptionId,
        explanation: s.explanation || "",
        sourcePlatform: "tks_json_v2",
        contentHash: `qz5_${idx}_${s.content.slice(0, 24)}`,
      }));

      const matrix: MoetMatrixBlueprint = {
        id: `mtx_lp5_${currentPlan.id}`,
        title: `Quiz củng cố 5 phút: ${currentPlan.lessonTitle}`,
        grade: currentPlan.gradeLevel,
        subject: currentPlan.subjectName,
        durationMinutes: 5,
        totalPoints: 10,
        cells: [
          {
            id: "lp5_cell",
            part: 1,
            chapter: currentPlan.lessonTitle,
            topic: currentPlan.lessonTitle,
            cognitiveLevel: "TH",
            questionType: "mcq",
            quantity: normalizedQuestions.length,
            pointsPerQuestion: ptsPerQ,
          },
        ],
      };

      const published = await buildAndPublishMatrixExamEdge({
        action: "publish",
        matrix,
        selectedQuestions: normalizedQuestions,
        variantCodes: ["101"],
        shuffleMode: "none",
        allowGuestRoster: true,
        antiCheat: { blockCopy: false, trackTabSwitch: false },
      });

      const code = published.accessCode;
      if (!code) {
        throw new Error("Không nhận được mã phòng Quiz 5 phút.");
      }

      const updatedPlan: LessonPlan5512 = {
        ...currentPlan,
        quickQuizExamId: published.assignmentId || currentPlan.quickQuizExamId,
        quickQuizAccessCode: code,
        authorUid: uid,
        authorName: displayName,
      };
      setCurrentPlan(updatedPlan);
      await saveTeacherLessonPlanUseCase(updatedPlan).catch(() => {});
      setProjectorAnalytics(null);
      setProjectorCode(code);
      setStatus({
        type: "ok",
        text: `Đã mở Phòng Quiz củng cố 5 phút mã ${code}! Chiếu mã QR lên bảng để học sinh quét làm bài ngay.`,
      });
    } catch (err) {
      setStatus({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể trình chiếu Quiz 5 phút.",
      });
    } finally {
      setPublishingQuiz5Min(false);
    }
  };

  const handleDownloadCv5512Word = () => {
    if (!currentPlan) return;
    const acts = currentPlan.activities;
    const stageRow = (label: string, s: typeof acts.khoiDong) => `
      <tr>
        <td style="border:1px solid #334155;padding:8px;vertical-align:top;width:30%;font-weight:bold;">
          ${escapeHtml(label)}<br/>
          <span style="font-weight:normal;color:#475569;">(${s.durationMin} phút)</span><br/><br/>
          <em>Mục tiêu:</em> ${escapeHtml(s.goal)}<br/><br/>
          <em>Nội dung:</em> ${escapeHtml(s.content)}<br/><br/>
          <em>Sản phẩm:</em> ${escapeHtml(s.expectedProduct)}
        </td>
        <td style="border:1px solid #334155;padding:8px;vertical-align:top;">
          <strong>Tổ chức thực hiện (GV &amp; HS):</strong><br/>
          ${escapeHtml(s.organization).replace(/\n/g, "<br/>")}
        </td>
      </tr>`;

    const quizRows = currentPlan.quickQuizSeeds
      .map(
        (q, i) => `
      <p style="margin:6px 0;"><strong>Câu ${i + 1}:</strong> ${escapeHtml(q.content)}<br/>
      ${q.options.map((o) => `${o.id}. ${escapeHtml(o.text)}`).join(" &nbsp;&nbsp; ")}<br/>
      <em>Đáp án: ${escapeHtml(q.correctOptionId)}</em></p>`,
      )
      .join("");

    const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="vi">
<head><meta charset="utf-8"/><title>${escapeHtml(currentPlan.lessonTitle)}</title>
<style>body{font-family:"Times New Roman",serif;font-size:13pt;line-height:1.45;color:#0f172a;}table{border-collapse:collapse;width:100%;margin-top:8px;}h1{font-size:15pt;text-align:center;text-transform:uppercase;margin:4px 0;}h2{font-size:13pt;margin:12px 0 4px;}</style>
</head>
<body>
  <p style="text-align:center;font-weight:bold;margin:0;">KẾ HOẠCH BÀI DẠY (PHỤ LỤC IV · CÔNG VĂN 5512/BGDĐT)</p>
  <h1>${escapeHtml(currentPlan.lessonTitle)}</h1>
  <p style="text-align:center;">
    Môn học: <strong>${escapeHtml(currentPlan.subjectName)}</strong> · Khối lớp: <strong>${escapeHtml(currentPlan.gradeLevel)}</strong> · Bộ sách: <strong>${escapeHtml(currentPlan.textbookSeries)}</strong><br/>
    Thời lượng: ${currentPlan.durationPeriods} tiết · Giáo viên: ${escapeHtml(displayName)}
  </p>
  <h2>I. MỤC TIÊU</h2>
  <p><strong>1. Kiến thức:</strong> ${escapeHtml(currentPlan.objectives.knowledge)}</p>
  <p><strong>2. Năng lực:</strong> ${escapeHtml(currentPlan.objectives.competencies)}</p>
  <p><strong>3. Phẩm chất:</strong> ${escapeHtml(currentPlan.objectives.qualities)}</p>
  <h2>II. THIẾT BỊ DẠY HỌC VÀ HỌC LIỆU</h2>
  <p>${escapeHtml(currentPlan.equipment)}</p>
  <h2>III. TIẾN TRÌNH DẠY HỌC</h2>
  <table>
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="border:1px solid #334155;padding:8px;">Hoạt động &amp; Mục tiêu/Nội dung/Sản phẩm</th>
        <th style="border:1px solid #334155;padding:8px;">Tổ chức thực hiện</th>
      </tr>
    </thead>
    <tbody>
      ${stageRow(`Hoạt động 1: ${acts.khoiDong.title}`, acts.khoiDong)}
      ${stageRow(`Hoạt động 2: ${acts.hinhThanhKienThuc.title}`, acts.hinhThanhKienThuc)}
      ${stageRow(`Hoạt động 3: ${acts.luyenTap.title}`, acts.luyenTap)}
      ${stageRow(`Hoạt động 4: ${acts.vanDung.title}`, acts.vanDung)}
    </tbody>
  </table>
  <h2>IV. HƯỚNG DẪN TỰ HỌC &amp; CÂU HỎI CỦNG CỐ</h2>
  <p>${escapeHtml(currentPlan.homework)}</p>
  ${quizRows}
</body>
</html>`;

    const blob = new Blob(["\ufeff", html], { type: "application/msword" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `KHBD_5512_${currentPlan.lessonTitle.replace(/[^a-zA-Z0-9\u00C0-\u1EF9]+/g, "_")}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {status && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            status.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {status.text}
        </div>
      )}

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400">
              CÔNG VĂN 5512/BGDĐT (PHỤ LỤC IV) · TỐI GIẢN GIẤY TỜ HÀNH CHÍNH
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
              AI Soạn Giáo Án 4 Hoạt Động Trong 30 Giây
            </h2>
          </div>
          <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            Trợ lý Soạn giảng AI
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-12 text-xs">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Môn học
            </label>
            <select
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
            >
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Khối lớp (Hỗ trợ Khối 5–9–12 TT89)
            </label>
            <select
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
            >
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Bộ sách giáo khoa GDPT 2018
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
              {TEXTBOOK_OPTIONS.map((t) => {
                const shortLabel = t.startsWith("Kết nối")
                  ? "KNTT"
                  : t.startsWith("Chân trời")
                    ? "CTST"
                    : "Cánh diều";
                const active = textbookSeries === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTextbookSeries(t)}
                    title={t}
                    className={`rounded-lg px-2 py-1.5 text-[11px] font-extrabold transition cursor-pointer ${
                      active
                        ? "bg-blue-700 text-white shadow-xs"
                        : "text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700"
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Số tiết
            </label>
            <input
              type="number"
              min={1}
              max={6}
              value={durationPeriods}
              onChange={(e) => setDurationPeriods(Number(e.target.value) || 2)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-mono font-bold"
            />
          </div>

          <div className="sm:col-span-7">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Tên bài học / Chủ đề giảng dạy
            </label>
            <input
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              placeholder="VD: Nguyên hàm và Tích phân · Hoặc Bài toán tối ưu thực tế..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Trọng tâm lớp thầy/cô muốn nhấn mạnh (tùy chọn)
            </label>
            <input
              value={teacherNote}
              onChange={(e) => setTeacherNote(e.target.value)}
              placeholder="VD: Lớp mất gốc cần nhiều ví dụ dễ, hoặc lồng ghép STEM..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-slate-500">
            Tự động tái sử dụng khung giáo án chuẩn theo từng bài SGK để tăng tốc phản hồi.
          </span>
          <button
            type="submit"
            disabled={generating}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2 text-xs font-extrabold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            <Wand2 className={`h-4 w-4 ${generating ? "animate-spin" : ""}`} />
            <span>
              {generating ? "AI đang soạn giáo án CV 5512..." : "Soạn Giáo Án CV 5512 (30 giây)"}
            </span>
          </button>
        </div>
      </form>

      {/* Active Lesson Plan Workspace */}
      {currentPlan && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
            <div>
              <div className="text-[11px] font-extrabold text-indigo-700 dark:text-indigo-300">
                {currentPlan.subjectName} · {currentPlan.gradeLevel} · {currentPlan.textbookSeries} ·{" "}
                <span className="font-mono">{currentPlan.durationPeriods} tiết</span>
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                {currentPlan.lessonTitle}
              </h3>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveToLibrary}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5 text-blue-700" />
                <span>{saving ? "Đang lưu..." : "Lưu Kho Giáo án"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCv5512Word}
                className="inline-flex items-center gap-1 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/40 px-3 py-2 font-bold text-blue-900 dark:text-blue-200 hover:bg-blue-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Xuất Giáo án Word (.doc)</span>
              </button>
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={requestExportGoogleDocs}
                className="inline-flex items-center gap-1 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 font-bold text-sky-900 hover:bg-sky-100 cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Xuất Google Docs</span>
              </button>
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={requestExportGoogleSlides}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <Presentation className="h-3.5 w-3.5" />
                <span>Tạo Google Slides</span>
              </button>
              <button
                type="button"
                disabled={convertingQuiz || currentPlan.quickQuizSeeds.length === 0}
                onClick={handleConvertToQuickExam}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-700 px-3 py-2 font-extrabold text-white hover:bg-indigo-800 cursor-pointer"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span>
                  {convertingQuiz
                    ? "Đang tạo đề..."
                    : `Chuyển thành Đề 15p (${currentPlan.quickQuizSeeds.length} câu)`}
                </span>
              </button>
              <button
                type="button"
                onClick={handleShareLessonToColleagues}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Chia sẻ Đồng nghiệp (QR)</span>
              </button>
            </div>
          </div>

          {(currentPlan.googleDocUrl || currentPlan.googleSlidesUrl) && (
            <div className="flex flex-wrap gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs font-bold text-emerald-900">
              {currentPlan.googleDocUrl && (
                <a
                  href={currentPlan.googleDocUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Mở Giáo án Google Docs</span>
                </a>
              )}
              {currentPlan.googleSlidesUrl && (
                <a
                  href={currentPlan.googleSlidesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Mở Slide Giảng dạy Google Slides</span>
                </a>
              )}
            </div>
          )}

          {/* Objectives & Equipment */}
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 p-4 space-y-2">
              <div className="font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <BookOpen className="h-4 w-4 text-blue-700" />
                <span>I. Mục tiêu (Chuẩn GDPT 2018)</span>
              </div>
              <div className="space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                <div>
                  <strong>• Kiến thức: </strong>
                  <MathRenderer text={currentPlan.objectives.knowledge} />
                </div>
                <div>
                  <strong>• Năng lực: </strong>
                  <MathRenderer text={currentPlan.objectives.competencies} />
                </div>
                <div>
                  <strong>• Phẩm chất: </strong>
                  <MathRenderer text={currentPlan.objectives.qualities} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 p-4 space-y-2">
              <div className="font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-emerald-700" />
                <span>II. Thiết bị, Học liệu &amp; Tự học</span>
              </div>
              <div className="space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                <div>
                  <strong>• Thiết bị &amp; học liệu: </strong>
                  <MathRenderer text={currentPlan.equipment} />
                </div>
                <div>
                  <strong>• Dặn dò về nhà: </strong>
                  <MathRenderer text={currentPlan.homework} />
                </div>
              </div>
            </div>
          </div>

          {/* 4 Stages CV 5512 */}
          <div className="grid gap-3 md:grid-cols-2 text-xs">
            {(
              [
                ["Hoạt động 1 · Khởi động", currentPlan.activities.khoiDong],
                ["Hoạt động 2 · Hình thành kiến thức", currentPlan.activities.hinhThanhKienThuc],
                ["Hoạt động 3 · Luyện tập", currentPlan.activities.luyenTap],
                ["Hoạt động 4 · Vận dụng & Mở rộng", currentPlan.activities.vanDung],
              ] as const
            ).map(([stageTitle, stage]) => (
              <div
                key={stageTitle}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="font-extrabold text-blue-800 dark:text-blue-300">
                    {stageTitle}: {stage.title}
                  </span>
                  <span className="font-mono font-bold text-slate-500 tabular-nums">
                    {stage.durationMin} phút
                  </span>
                </div>
                <div>
                  <strong className="text-slate-800 dark:text-slate-200">Mục tiêu: </strong>
                  <MathRenderer text={stage.goal} />
                </div>
                <div>
                  <strong className="text-slate-800 dark:text-slate-200">Nội dung: </strong>
                  <MathRenderer text={stage.content} />
                </div>
                <div>
                  <strong className="text-slate-800 dark:text-slate-200">Sản phẩm dự kiến: </strong>
                  <MathRenderer text={stage.expectedProduct} />
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-2.5 text-slate-700 dark:text-slate-300">
                  <strong>Tổ chức thực hiện: </strong>
                  <MathRenderer text={stage.organization} />
                </div>
              </div>
            ))}
          </div>

          {/* Interactive 2D (Mafs) & 3D (Three.js) Visual Embeds for Hoạt động 2 */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-slate-900 dark:text-slate-100">
                  Học liệu Trực quan Tương tác · Hoạt động 2 (Hình thành kiến thức mới)
                </div>
                <div className="text-[11px] text-slate-500">
                  Chèn đồ thị hàm số 2D hoặc mô hình hình học không gian 3D xoay trực tiếp ngay trong giáo án.
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleAddInteractiveEmbed("mafs_2d")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 font-extrabold text-rose-800 hover:bg-rose-100 cursor-pointer"
                >
                  <LineChart className="h-3.5 w-3.5" />
                  <span>Chèn đồ thị 2D (Mafs)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddInteractiveEmbed("three_3d")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300 bg-cyan-50 px-3 py-1.5 font-extrabold text-cyan-900 hover:bg-cyan-100 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5" />
                  <span>Chèn hình không gian 3D (Three.js)</span>
                </button>
              </div>
            </div>

            {(currentPlan.interactiveEmbeds || []).length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {(currentPlan.interactiveEmbeds || []).map((emb) => (
                  <div
                    key={emb.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={emb.title}
                        onChange={(e) => handleUpdateEmbed(emb.id, { title: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveEmbed(emb.id)}
                        className="rounded-lg p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Xóa học liệu tương tác"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {emb.kind === "mafs_2d" && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Hàm chính f(x)
                            </label>
                            <input
                              value={emb.mafsExpression || "x^3 - 3*x + 2"}
                              onChange={(e) =>
                                handleUpdateEmbed(emb.id, { mafsExpression: e.target.value })
                              }
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                              Hàm phụ g(x) (tùy chọn)
                            </label>
                            <input
                              value={emb.mafsSecondExpression || ""}
                              onChange={(e) =>
                                handleUpdateEmbed(emb.id, {
                                  mafsSecondExpression: e.target.value,
                                })
                              }
                              placeholder="VD: 2*x"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 font-mono text-xs"
                            />
                          </div>
                        </div>
                        <div className="tks-interactive-canvas overflow-hidden rounded-lg border border-slate-200 bg-white">
                          <Mafs
                            height={240}
                            viewBox={{
                              x: emb.mafsDomain || [-4, 4],
                              y: [-5, 6],
                            }}
                            preserveAspectRatio={false}
                          >
                            <Coordinates.Cartesian />
                            <Plot.OfX
                              y={(x) =>
                                evaluateSafeMathExpression(
                                  emb.mafsExpression || "x^3 - 3*x + 2",
                                  x,
                                )
                              }
                              color="#C8102E"
                              weight={2.5}
                            />
                            {emb.mafsSecondExpression?.trim() && (
                              <Plot.OfX
                                y={(x) =>
                                  evaluateSafeMathExpression(emb.mafsSecondExpression || "", x)
                                }
                                color="#0284C7"
                                weight={2}
                              />
                            )}
                          </Mafs>
                        </div>
                      </div>
                    )}

                    {emb.kind === "three_3d" && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={emb.spatialPreset || "pyramid_right"}
                            onChange={(e) =>
                              handleUpdateEmbed(emb.id, {
                                spatialPreset: e.target
                                  .value as LessonInteractiveEmbed["spatialPreset"],
                              })
                            }
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs font-semibold"
                          >
                            {SPATIAL_PRESET_LABELS.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                          <label className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            h={(emb.spatialHeight ?? 3.8).toFixed(1)}
                            <input
                              type="range"
                              min={1.8}
                              max={5.5}
                              step={0.2}
                              value={emb.spatialHeight ?? 3.8}
                              onChange={(e) =>
                                handleUpdateEmbed(emb.id, {
                                  spatialHeight: Number(e.target.value),
                                })
                              }
                              className="ml-1.5 w-20 align-middle"
                            />
                          </label>
                          <label className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                            đáy={(emb.spatialBaseSize ?? 3.6).toFixed(1)}
                            <input
                              type="range"
                              min={2.0}
                              max={5.2}
                              step={0.2}
                              value={emb.spatialBaseSize ?? 3.6}
                              onChange={(e) =>
                                handleUpdateEmbed(emb.id, {
                                  spatialBaseSize: Number(e.target.value),
                                })
                              }
                              className="ml-1.5 w-20 align-middle"
                            />
                          </label>
                        </div>
                        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                          <SpatialGeometry3DCanvas
                            height={240}
                            state={{
                              ...DEFAULT_SPATIAL_GEOMETRY_STATE,
                              solidKind: mapPresetToSolidKind(emb.spatialPreset),
                              height: emb.spatialHeight ?? 3.8,
                              baseSize: emb.spatialBaseSize ?? 3.6,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Quiz Seeds Ready for 5-min Classroom Projector QR Quiz or 15-min Test */}
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                <span>
                  Bộ {currentPlan.quickQuizSeeds.length} câu hỏi Kiểm tra nhanh &amp; Củng cố cuối tiết
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setNewSeedOpen((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold text-indigo-800 dark:text-indigo-200 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Thêm câu củng cố</span>
                </button>
                {currentPlan.quickQuizAccessCode && (
                  <button
                    type="button"
                    onClick={() => setProjectorCode(currentPlan.quickQuizAccessCode || null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 bg-emerald-50 px-3 py-1.5 font-extrabold text-emerald-800 cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>Chiếu lại QR ({currentPlan.quickQuizAccessCode})</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={publishingQuiz5Min || currentPlan.quickQuizSeeds.length === 0}
                  onClick={() => void handleLaunch5MinQrQuiz()}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {publishingQuiz5Min ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MonitorPlay className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {publishingQuiz5Min
                      ? "Đang mở phòng QR..."
                      : "Trình chiếu Quiz củng cố 5 phút"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={convertingQuiz || currentPlan.quickQuizSeeds.length === 0}
                  onClick={handleConvertToQuickExam}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-3 py-1.5 font-extrabold text-white hover:bg-indigo-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Đưa vào Giỏ Đề 15 phút →</span>
                </button>
              </div>
            </div>

            {newSeedOpen && (
              <form
                onSubmit={handleAddQuickQuizSeed}
                className="rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 p-3 space-y-2"
              >
                <input
                  required
                  value={newSeedStem}
                  onChange={(e) => setNewSeedStem(e.target.value)}
                  placeholder="Nội dung câu hỏi (hỗ trợ $LaTeX$)..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
                />
                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    value={newSeedOptA}
                    onChange={(e) => setNewSeedOptA(e.target.value)}
                    placeholder="Đáp án A"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1"
                  />
                  <input
                    value={newSeedOptB}
                    onChange={(e) => setNewSeedOptB(e.target.value)}
                    placeholder="Đáp án B"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1"
                  />
                  <input
                    value={newSeedOptC}
                    onChange={(e) => setNewSeedOptC(e.target.value)}
                    placeholder="Đáp án C"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1"
                  />
                  <input
                    value={newSeedOptD}
                    onChange={(e) => setNewSeedOptD(e.target.value)}
                    placeholder="Đáp án D"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold">
                    Đáp án đúng:
                    <select
                      value={newSeedKey}
                      onChange={(e) => setNewSeedKey(e.target.value as "A" | "B" | "C" | "D")}
                      className="ml-2 rounded-lg border border-slate-300 px-2 py-1 font-mono"
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                      <option value="D">D</option>
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-extrabold text-white cursor-pointer"
                  >
                    Lưu vào bộ Quiz
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-2 md:grid-cols-3">
              {currentPlan.quickQuizSeeds.map((q, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between font-extrabold text-blue-700">
                    <span>
                      Câu {idx + 1} (Đáp án: {q.correctOptionId})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentPlan((prev) =>
                          prev
                            ? {
                                ...prev,
                                quickQuizSeeds: prev.quickQuizSeeds.filter((_, i) => i !== idx),
                              }
                            : prev,
                        )
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Xóa câu hỏi củng cố"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-slate-800 dark:text-slate-200 line-clamp-3">
                    <MathRenderer text={q.content} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Saved Lesson Plans Shelf */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-blue-700" />
            <span>Kho Giáo Án CV 5512 Đã Lưu ({savedPlans.length})</span>
          </h3>
        </div>

        {savedPlans.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-5 text-center text-xs text-slate-500">
            Chưa có giáo án nào được lưu. Thầy/Cô hãy nhập tên bài học ở trên để AI soạn giáo án CV 5512 chỉ trong 30 giây.
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {savedPlans.map((lp) => (
              <div
                key={lp.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-xs"
              >
                <button
                  type="button"
                  onClick={() => setCurrentPlan(lp)}
                  className="flex-1 text-left cursor-pointer min-w-0"
                >
                  <div className="font-extrabold text-slate-900 dark:text-slate-100 truncate">
                    {lp.lessonTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {lp.subjectName} · {lp.gradeLevel} · {lp.durationPeriods} tiết
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPlan(lp);
                      void publishSharedResourceUseCase({
                        resourceType: "lesson_plan",
                        title: `Giáo án CV 5512: ${lp.lessonTitle}`,
                        subjectName: lp.subjectName,
                        gradeLevel: lp.gradeLevel,
                        summary: `${lp.textbookSeries} · ${lp.durationPeriods} tiết`,
                        payload: lp as unknown as Record<string, unknown>,
                        googleDriveUrl: lp.googleDocUrl || lp.googleSlidesUrl,
                        allowRemix: true,
                      }).then(setShareModalResource);
                    }}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    Chia sẻ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePlan(lp.id)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-red-600 cursor-pointer"
                    aria-label="Xóa giáo án"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ResourceShareQrModal
        open={Boolean(shareModalResource)}
        resource={shareModalResource}
        onClose={() => setShareModalResource(null)}
      />

      {/* Classroom Projector Modal for 5-min QR Quiz */}
      {projectorCode && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/90 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  TRÌNH CHIẾU LỚP HỌC · QUIZ CỦNG CỐ 5 PHÚT
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                  {currentPlan?.lessonTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setProjectorCode(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng màn hình trình chiếu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-6 md:grid-cols-12 items-center">
              <div className="md:col-span-5 flex flex-col items-center space-y-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-5">
                <img
                  src={buildQrSvgDataUrl(
                    `https://thuvien.toankhaisang.app/?exam=${encodeURIComponent(projectorCode)}`,
                  )}
                  alt={`QR Quiz ${projectorCode}`}
                  className="h-56 w-56 rounded-xl border border-slate-200 bg-white p-2"
                />
                <div className="text-center space-y-1">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    Mã phòng thi trực tiếp
                  </div>
                  <div className="font-mono text-3xl font-extrabold tracking-widest text-blue-700 dark:text-blue-400">
                    {projectorCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        `https://thuvien.toankhaisang.app/?exam=${encodeURIComponent(projectorCode)}`,
                      );
                      setCopiedQuizUrl(true);
                      window.setTimeout(() => setCopiedQuizUrl(false), 2000);
                    } catch {
                      // ignore clipboard error
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{copiedQuizUrl ? "Đã sao chép link!" : "Sao chép link phòng Quiz"}</span>
                </button>
              </div>

              <div className="md:col-span-7 space-y-4">
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                    <div className="text-[11px] font-bold text-slate-500">Học sinh đã nộp</div>
                    <div className="font-mono text-2xl font-extrabold text-blue-700 dark:text-blue-400 tabular-nums">
                      {projectorAnalytics?.summary.submissionCount ?? 0}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                    <div className="text-[11px] font-bold text-slate-500">Điểm TB lớp</div>
                    <div className="font-mono text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {(projectorAnalytics?.summary.avgScore10 ?? 0).toFixed(2)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                    <div className="text-[11px] font-bold text-slate-500">Điểm cao nhất</div>
                    <div className="font-mono text-2xl font-extrabold text-indigo-700 dark:text-indigo-400 tabular-nums">
                      {(projectorAnalytics?.summary.highestScore10 ?? 0).toFixed(2)}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 max-h-60 overflow-y-auto">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      <BarChart3 className="h-4 w-4 text-blue-700" />
                      <span>Bảng xếp hạng nộp bài trực tiếp (tự cập nhật mỗi 5s)</span>
                    </span>
                  </div>
                  {(projectorAnalytics?.submissions || []).length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500">
                      Đang chờ học sinh quét mã QR bằng điện thoại để nộp bài...
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {(projectorAnalytics?.submissions || []).slice(0, 12).map((sub, i) => (
                        <div key={sub.id} className="flex items-center justify-between py-1.5">
                          <span className="font-semibold">
                            #{i + 1} · {sub.studentName} ({sub.studentClass})
                          </span>
                          <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {sub.score10.toFixed(2)}đ
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Workspace Mutations */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/65 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                  {pendingConfirm.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pendingConfirm.detail}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-2 text-xs">
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={() => setPendingConfirm(null)}
                className="rounded-xl border border-slate-300 px-3.5 py-2 font-bold text-slate-700 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={workspaceBusy}
                onClick={async () => {
                  const job = pendingConfirm;
                  setWorkspaceBusy(true);
                  try {
                    await job.onConfirm();
                    setPendingConfirm(null);
                  } catch (err) {
                    setPendingConfirm(null);
                    setStatus({
                      type: "err",
                      text: err instanceof Error ? err.message : "Thao tác Google Workspace thất bại.",
                    });
                  } finally {
                    setWorkspaceBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{workspaceBusy ? "Đang tạo tệp..." : "Xác nhận thực hiện"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
