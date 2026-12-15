import React, { useEffect, useMemo, useState } from "react";
import { getEdgeAuthHeaders } from "../../../adapters/cloudflareEdgeClient";
import { publishSharedResourceUseCase } from "../../../application/use-cases/examAndClassroomUseCases";
import type { FeatureAccessEvaluation, FeatureKey } from "../../../core/feature-entitlements";
import type { LessonPlan5512, SharedResourceRecord } from "../../../domain/ports";
import { isValidQuestionContent } from "../../vinatest/vinatest-importer";
import type {
  AssignmentGradingMode,
  CanonicalQuestionDoc,
  ClassroomDoc,
  DifficultyLevel,
  ExamQuestionFormat,
  MultipleChoiceQuestion,
  QuestionOption,
  TargetStudentGroup,
  TrueFalseStatement,
} from "../../vinatest/vinatest-types";
import {
  approveCanonicalQuestion,
  createClassAssignment,
  generateShortId,
  saveQuestionToCanonicalBank,
} from "../../../services/firestoreEcosystem";

export const STUDIO_FORMAT_LABELS: Record<ExamQuestionFormat, string> = {
  mcq: "Phần I · Trắc nghiệm 4 lựa chọn",
  true_false: "Phần II · Đúng/Sai 4 ý",
  short_answer: "Phần III · Trả lời ngắn",
};

export const STUDIO_DIFFICULTY_LABELS: Record<DifficultyLevel, string> = {
  nhan_biet: "Nhận biết",
  thong_hieu: "Thông hiểu",
  van_dung: "Vận dụng",
  van_dung_cao: "Vận dụng cao",
};

export const STUDIO_SUBJECT_LABELS: Record<string, string> = {
  math: "Toán học",
  physics: "Vật Lý",
  chemistry: "Hóa học",
  biology: "Sinh học",
  english: "Tiếng Anh",
};

export function createEmptyStudioDraft(uid: string, displayName: string): CanonicalQuestionDoc {
  return {
    id: generateShortId("q"),
    authorId: uid,
    authorName: displayName,
    subjectId: "math",
    topicId: "giai-tich-12",
    trackIds: ["track-thpt-qg"],
    format: "mcq",
    questionType: "calculation",
    difficulty: "thong_hieu",
    grade: "GRADE_12",
    chapter: "Ứng dụng đạo hàm",
    topic: "Cực trị & Đơn điệu hàm số",
    questionCategory: "Tìm cực trị hàm đa thức",
    crossTopics: [],
    parentQuestionId: "",
    content: "Cho hàm số $y = x^3 - 3x + 2$. Điểm cực tiểu của hàm số là",
    options: [
      { id: "A", text: "$x = 1$" },
      { id: "B", text: "$x = -1$" },
      { id: "C", text: "$x = 2$" },
      { id: "D", text: "$x = 0$" },
    ],
    correctOptionId: "A",
    statements: [
      { id: "a", text: "Đạo hàm $y' = 3x^2 - 3$.", isTrue: true, explanation: "Tính đúng đạo hàm bậc nhất." },
      { id: "b", text: "Hàm số đạt cực đại tại $x = 1$.", isTrue: false, explanation: "Tại $x=1$, $y''=6>0$ nên là cực tiểu." },
      { id: "c", text: "Giá trị cực đại bằng $4$.", isTrue: true, explanation: "$y(-1) = -1 + 3 + 2 = 4$." },
      { id: "d", text: "Đồ thị hàm số cắt trục tung tại điểm $(0; 2)$.", isTrue: true, explanation: "Thay $x=0$ ta được $y=2$." },
    ],
    shortAnswerValue: "1",
    explanation: "Ta có $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$. Vì $y''(1) = 6 > 0$ nên $x=1$ là điểm cực tiểu.",
    structuredExplanation: {
      givenInfo: "Hàm bậc ba $y = x^3 - 3x + 2$.",
      conceptHint: "Tính $y'$, lập bảng xét dấu hoặc dùng dấu $y''$ để phân biệt cực đại và cực tiểu.",
      stepByStep: "Bước 1: $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = 1$ hoặc $x = -1$.\nBước 2: $y''(1) = 6 > 0 \\Rightarrow x = 1$ là điểm cực tiểu.",
      commonTrap: "Nhầm lẫn giữa hoành độ điểm cực tiểu ($x_{CT}$) và giá trị cực tiểu ($y_{CT}$).",
    },
    approvalStatus: "draft",
    approvedBy: "",
  };
}

export function toCanonicalStudioDraft(
  q: MultipleChoiceQuestion | CanonicalQuestionDoc,
  uid: string,
  displayName: string,
  asNewCopy = false,
): CanonicalQuestionDoc {
  const existing = q as CanonicalQuestionDoc;
  const defaultOptions: QuestionOption[] =
    q.options && q.options.length === 4
      ? q.options
      : [
          { id: "A", text: "" },
          { id: "B", text: "" },
          { id: "C", text: "" },
          { id: "D", text: "" },
        ];
  const defaultStatements: TrueFalseStatement[] =
    q.statements && q.statements.length === 4
      ? q.statements
      : [
          { id: "a", text: "", isTrue: true, explanation: "" },
          { id: "b", text: "", isTrue: false, explanation: "" },
          { id: "c", text: "", isTrue: true, explanation: "" },
          { id: "d", text: "", isTrue: false, explanation: "" },
        ];

  return {
    id: asNewCopy ? generateShortId("q") : q.id,
    authorId: asNewCopy ? uid : existing.authorId || uid,
    authorName: asNewCopy ? displayName : existing.authorName || displayName,
    subjectId: q.subjectId || "math",
    topicId: q.topicId || "general",
    trackIds: q.trackIds || ["track-thpt-qg"],
    format: q.format || "mcq",
    questionType: q.questionType || "calculation",
    difficulty: q.difficulty || "thong_hieu",
    grade: q.grade || "GRADE_12",
    chapter: q.chapter || "",
    topic: q.topic || "",
    questionCategory: q.questionCategory || "",
    crossTopics: existing.crossTopics || [],
    parentQuestionId: asNewCopy ? q.id : existing.parentQuestionId || "",
    content: q.content || "",
    options: defaultOptions,
    correctOptionId: q.correctOptionId || "A",
    statements: defaultStatements,
    shortAnswerValue: q.shortAnswerValue || "",
    explanation: q.explanation || "",
    structuredExplanation: q.structuredExplanation || {
      givenInfo: "",
      conceptHint: "",
      stepByStep: q.explanation || "",
      commonTrap: "",
    },
    approvalStatus: asNewCopy ? "draft" : existing.approvalStatus || "draft",
    approvedBy: asNewCopy ? "" : existing.approvedBy || "",
  };
}

interface UseTeacherStudioParams {
  uid: string | null;
  displayName: string;
  canonicalQuestions: CanonicalQuestionDoc[];
  seedQuestions: MultipleChoiceQuestion[];
  teacherClassrooms: ClassroomDoc[];
  initialStudioMode?: "exam_bank" | "lesson_5512" | "standard_library" | "matrix_builder";
  remixedLessonPlan?: LessonPlan5512 | null;
  remixedExamSeed?: { title: string; questionIds: string[]; nonce: number } | null;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export function useTeacherStudio({
  uid,
  displayName,
  canonicalQuestions,
  seedQuestions,
  teacherClassrooms,
  initialStudioMode,
  remixedLessonPlan,
  remixedExamSeed,
  checkFeature,
}: UseTeacherStudioParams) {
  const validSeeds = useMemo(
    () => seedQuestions.filter((q) => isValidQuestionContent(q)),
    [seedQuestions],
  );

  const [studioMode, setStudioMode] = useState<
    "exam_bank" | "lesson_5512" | "standard_library" | "matrix_builder"
  >(initialStudioMode || "exam_bank");
  const [showUniversalImporter, setShowUniversalImporter] = useState(false);
  const [cbtModeTt89, setCbtModeTt89] = useState<boolean>(false);
  const [khoiChungPreset, setKhoiChungPreset] = useState<
    "none" | "khoi_5" | "khoi_9" | "khoi_12"
  >("none");
  const [shareModalResource, setShareModalResource] = useState<SharedResourceRecord | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  const [searchKw, setSearchKw] = useState("");
  const [filterSubject, setFilterSubject] = useState<string>("all");
  const [filterSource, setFilterSource] = useState<"all" | "approved" | "draft" | "seed">("all");
  const [filterFormat, setFilterFormat] = useState<"all" | ExamQuestionFormat>("all");

  const [draft, setDraft] = useState<CanonicalQuestionDoc>(() =>
    createEmptyStudioDraft(uid || "guest", displayName || "Giáo viên"),
  );
  const [remixMode, setRemixMode] = useState<
    "parameter_variant" | "cross_topic_synthesis" | "format_transform"
  >("parameter_variant");
  const [targetFormat, setTargetFormat] = useState<ExamQuestionFormat>("mcq");
  const [targetDifficulty, setTargetDifficulty] = useState<DifficultyLevel>("van_dung");
  const [secondTopic, setSecondTopic] = useState<string>("Xác suất & Tổ hợp / Tích phân");
  const [teacherNote, setTeacherNote] = useState<string>("");
  const [crossTopicInput, setCrossTopicInput] = useState<string>("");

  const [isRemixing, setIsRemixing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  const [selectedIdsForExam, setSelectedIdsForExam] = useState<string[]>([]);
  const [examTitle, setExamTitle] = useState<string>("Đề kiểm tra chuyên đề · Toán Khai Sáng");
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const [assignTargetGroup, setAssignTargetGroup] = useState<"all" | TargetStudentGroup>("all");
  const [assignDuration, setAssignDuration] = useState<number>(45);
  const [assignDueDate, setAssignDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [assignGradingMode, setAssignGradingMode] =
    useState<AssignmentGradingMode>("hybrid_ai_teacher");
  const [isAssigning, setIsAssigning] = useState(false);
  const [showExamPreview, setShowExamPreview] = useState(false);

  useEffect(() => {
    if (initialStudioMode) setStudioMode(initialStudioMode);
  }, [initialStudioMode]);

  useEffect(() => {
    if (remixedLessonPlan) setStudioMode("lesson_5512");
  }, [remixedLessonPlan]);

  useEffect(() => {
    if (remixedExamSeed && remixedExamSeed.questionIds.length > 0) {
      setStudioMode("exam_bank");
      setExamTitle(remixedExamSeed.title);
      setSelectedIdsForExam(remixedExamSeed.questionIds);
      setStatusMessage({
        type: "ok",
        text: `Đã nhân bản "${remixedExamSeed.title}" (${remixedExamSeed.questionIds.length} câu) vào Giỏ đề của Thầy/Cô!`,
      });
    }
  }, [remixedExamSeed]);

  const combinedWarehouse = useMemo(() => {
    const bankMap = new Map<string, CanonicalQuestionDoc>();
    for (const q of canonicalQuestions) bankMap.set(q.id, q);
    const items: Array<{
      question: MultipleChoiceQuestion | CanonicalQuestionDoc;
      origin: "approved" | "draft" | "seed";
    }> = [];
    for (const q of bankMap.values()) {
      items.push({ question: q, origin: q.approvalStatus === "approved" ? "approved" : "draft" });
    }
    for (const sq of validSeeds) {
      if (!bankMap.has(sq.id)) items.push({ question: sq, origin: "seed" });
    }
    return items.filter(({ question, origin }) => {
      if (filterSource !== "all" && origin !== filterSource) return false;
      if (filterSubject !== "all" && question.subjectId !== filterSubject) return false;
      if (filterFormat !== "all" && (question.format || "mcq") !== filterFormat) return false;
      if (searchKw.trim()) {
        const kw = searchKw.trim().toLowerCase();
        const hay = `${question.content} ${question.chapter || ""} ${question.topic || ""} ${
          question.questionCategory || ""
        }`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [canonicalQuestions, validSeeds, filterSource, filterSubject, filterFormat, searchKw]);

  const curatedQuestionsList = useMemo(() => {
    const map = new Map<string, MultipleChoiceQuestion>();
    for (const q of validSeeds) map.set(q.id, q);
    for (const q of canonicalQuestions) map.set(q.id, q);
    return selectedIdsForExam
      .map((id) => map.get(id))
      .filter((x): x is MultipleChoiceQuestion => Boolean(x));
  }, [selectedIdsForExam, validSeeds, canonicalQuestions]);

  const bgdMatrixStats = useMemo(() => {
    const mcqCount = curatedQuestionsList.filter((q) => (q.format || "mcq") === "mcq").length;
    const tfCount = curatedQuestionsList.filter((q) => q.format === "true_false").length;
    const shortCount = curatedQuestionsList.filter((q) => q.format === "short_answer").length;
    const projectedPoints = Number((mcqCount * 0.25 + tfCount * 1.0 + shortCount * 0.5).toFixed(2));
    return {
      mcqCount,
      tfCount,
      shortCount,
      projectedPoints,
      isCompleteBgd: mcqCount === 12 && tfCount === 4 && shortCount === 6,
    };
  }, [curatedQuestionsList]);

  const handleLoadIntoEditor = (
    q: MultipleChoiceQuestion | CanonicalQuestionDoc,
    asRemixCopy = false,
  ) => {
    const loaded = toCanonicalStudioDraft(q, uid || "guest", displayName, asRemixCopy);
    setDraft(loaded);
    setTargetFormat(loaded.format || "mcq");
    setTargetDifficulty(loaded.difficulty || "thong_hieu");
    setCrossTopicInput((loaded.crossTopics || []).join(", "));
    setStatusMessage(null);
  };

  const requireGate = (key: FeatureKey): boolean => {
    if (!checkFeature) return true;
    const ev = checkFeature(key);
    if (!ev.allowed) {
      setStatusMessage({ type: "err", text: ev.reason });
      return false;
    }
    return true;
  };

  const handleAiRemix = async () => {
    if (!uid || !requireGate("teacher_ai_remix")) return;
    setIsRemixing(true);
    setStatusMessage(null);
    try {
      const resp = await fetch("/api/ai-remix-question", {
        method: "POST",
        headers: await getEdgeAuthHeaders(),
        body: JSON.stringify({
          sourceQuestion: {
            subjectId: draft.subjectId,
            grade: draft.grade,
            chapter: draft.chapter,
            topic: draft.topic,
            questionCategory: draft.questionCategory,
            difficulty: draft.difficulty,
            format: draft.format,
            content: draft.content,
            options: draft.options,
            correctOptionId: draft.correctOptionId,
            statements: draft.statements,
            shortAnswerValue: draft.shortAnswerValue,
            explanation: draft.structuredExplanation?.stepByStep || draft.explanation,
          },
          remixMode,
          targetFormat,
          targetDifficulty,
          secondTopic: remixMode === "cross_topic_synthesis" ? secondTopic : undefined,
          teacherNote: teacherNote.trim() || undefined,
        }),
      });
      const payload = (await resp.json()) as {
        remixedQuestion?: {
          content: string;
          questionCategory?: string;
          crossTopics?: string[];
          options?: QuestionOption[];
          correctOptionId?: "A" | "B" | "C" | "D";
          statements?: TrueFalseStatement[];
          shortAnswerValue?: string;
          structuredExplanation?: {
            givenInfo: string;
            conceptHint: string;
            stepByStep: string;
            commonTrap: string;
          };
        };
        error?: string;
      };
      if (!resp.ok || !payload.remixedQuestion) {
        throw new Error(payload.error || "Không thể tái tạo câu hỏi bằng AI.");
      }

      const r = payload.remixedQuestion;
      const newCross = r.crossTopics || [];
      setDraft((prev) => ({
        ...prev,
        id: generateShortId("q"),
        authorId: uid,
        authorName: displayName,
        parentQuestionId: prev.id,
        format: targetFormat,
        difficulty: targetDifficulty,
        content: r.content || prev.content,
        questionCategory: r.questionCategory || prev.questionCategory,
        crossTopics: newCross,
        options:
          targetFormat === "mcq" && Array.isArray(r.options) && r.options.length === 4
            ? r.options
            : prev.options,
        correctOptionId:
          targetFormat === "mcq" && r.correctOptionId ? r.correctOptionId : prev.correctOptionId,
        statements:
          targetFormat === "true_false" &&
          Array.isArray(r.statements) &&
          r.statements.length === 4
            ? r.statements
            : prev.statements,
        shortAnswerValue:
          targetFormat === "short_answer" && r.shortAnswerValue !== undefined
            ? r.shortAnswerValue
            : prev.shortAnswerValue,
        structuredExplanation: r.structuredExplanation || prev.structuredExplanation,
        explanation: r.structuredExplanation?.stepByStep || prev.explanation,
        approvalStatus: "draft",
        approvedBy: "",
      }));
      setCrossTopicInput(newCross.join(", "));
      setStatusMessage({
        type: "ok",
        text: "AI đã tái tạo câu hỏi mới kèm lời giải 4 bước. Thầy/Cô kiểm tra lại rồi bấm Lưu hoặc Phê duyệt chuẩn!",
      });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi khi gọi AI tái tạo câu hỏi.",
      });
    } finally {
      setIsRemixing(false);
    }
  };

  const handleSaveBank = async (status: "draft" | "approved") => {
    if (!uid) return;
    if (!draft.content.trim()) {
      setStatusMessage({ type: "err", text: "Nội dung câu hỏi không được để trống." });
      return;
    }
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const parsedCross = crossTopicInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const savedId = await saveQuestionToCanonicalBank({
        ...draft,
        authorId: uid,
        authorName: displayName,
        crossTopics: parsedCross,
        explanation: draft.structuredExplanation?.stepByStep || draft.explanation || "",
        approvalStatus: status,
        approvedBy: status === "approved" ? displayName : "",
      });

      setDraft((prev) => ({
        ...prev,
        id: savedId,
        crossTopics: parsedCross,
        approvalStatus: status,
        approvedBy: status === "approved" ? displayName : "",
      }));
      if (!selectedIdsForExam.includes(savedId)) {
        setSelectedIdsForExam((prev) => [savedId, ...prev]);
      }
      setStatusMessage({
        type: "ok",
        text:
          status === "approved"
            ? "Đã phê duyệt câu hỏi vào Kho Đáp án Chuẩn (toàn bộ AI chấm bài sẽ tham chiếu câu này)."
            : "Đã lưu bản nháp câu hỏi vào thư viện cá nhân trên Cloud.",
      });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu câu hỏi.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleApproveExisting = async (questionId: string) => {
    try {
      await approveCanonicalQuestion(questionId, displayName);
      setStatusMessage({ type: "ok", text: "Đã phê duyệt câu hỏi vào Kho Đáp án Chuẩn." });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể phê duyệt câu hỏi.",
      });
    }
  };

  const toggleExamBasket = (id: string) => {
    setSelectedIdsForExam((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleAssignToClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) return;
    const targetClsId = selectedClassroomId || teacherClassrooms[0]?.id;
    if (!targetClsId) {
      setStatusMessage({
        type: "err",
        text: "Bạn chưa có lớp học nào. Hãy tạo lớp ở tab Lớp Học & Chấm Bài trước.",
      });
      return;
    }
    if (selectedIdsForExam.length === 0) {
      setStatusMessage({
        type: "err",
        text: "Hãy tích chọn ít nhất 1 câu hỏi trong Kho hoặc lưu câu đang soạn để thêm vào đề.",
      });
      return;
    }
    setIsAssigning(true);
    setStatusMessage(null);
    try {
      await createClassAssignment({
        classroomId: targetClsId,
        teacherId: uid,
        title: examTitle.trim() || "Bài tập chuyên đề mới",
        subjectId: draft.subjectId || "math",
        targetGroup: assignTargetGroup,
        questionIds: selectedIdsForExam,
        durationMinutes: assignDuration,
        dueDate: assignDueDate,
        gradingMode: assignGradingMode,
      });
      setStatusMessage({
        type: "ok",
        text: `Đã phát hành đề "${examTitle}" (${selectedIdsForExam.length} câu) tới lớp học!`,
      });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể giao đề cho lớp.",
      });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleAutoPickBgdMatrix = () => {
    const pool = combinedWarehouse.map((item) => item.question);
    const pickedMcq = pool.filter((q) => (q.format || "mcq") === "mcq").slice(0, 12);
    const pickedTf = pool.filter((q) => q.format === "true_false").slice(0, 4);
    const pickedShort = pool.filter((q) => q.format === "short_answer").slice(0, 6);
    const ids = [...pickedMcq, ...pickedTf, ...pickedShort].map((q) => q.id);
    if (ids.length === 0) {
      setStatusMessage({
        type: "err",
        text: "Không tìm thấy câu hỏi phù hợp trong bộ lọc hiện tại. Hãy chuyển bộ lọc về 'Tất cả'.",
      });
      return;
    }
    setSelectedIdsForExam(ids);
    setAssignDuration(90);
    if (examTitle.includes("chuyên đề")) {
      setExamTitle("Đề thi thử Tốt nghiệp THPT Chuẩn BGD 2025–2026 (12–4–6)");
    }
    setStatusMessage({
      type: "ok",
      text: `Đã tự động chọn ${pickedMcq.length}/12 câu Phần I, ${pickedTf.length}/4 câu Phần II Đúng/Sai và ${pickedShort.length}/6 câu Phần III Trả lời ngắn (thời lượng 90 phút).`,
    });
  };

  const handleShareExamMatrix = async (workspaceResultUrl?: string) => {
    if (curatedQuestionsList.length === 0) {
      setStatusMessage({
        type: "err",
        text: "Vui lòng chọn ít nhất 1 câu hỏi vào Giỏ đề trước khi chia sẻ cho đồng nghiệp.",
      });
      return;
    }
    setShareBusy(true);
    setStatusMessage(null);
    try {
      const created = await publishSharedResourceUseCase({
        resourceType: "exam_matrix",
        title: examTitle.trim() || "Đề thi chuẩn BGD Toán Khai Sáng",
        subjectName: STUDIO_SUBJECT_LABELS[draft.subjectId] || "Toán học",
        gradeLevel:
          khoiChungPreset === "khoi_5"
            ? "Lớp 5 (Đề chung Sở)"
            : khoiChungPreset === "khoi_9"
              ? "Lớp 9 (Đề chung Sở)"
              : khoiChungPreset === "khoi_12"
                ? "Lớp 12 (Tốt nghiệp THPT)"
                : draft.grade || "THPT",
        summary: `Gồm ${curatedQuestionsList.length} câu (${bgdMatrixStats.mcqCount} TN · ${bgdMatrixStats.tfCount} Đ/S · ${bgdMatrixStats.shortCount} TLN · ${assignDuration} phút)${
          cbtModeTt89 ? " · Chế độ Thi máy tính CBT (TT 89/2026)" : ""
        }.`,
        payload: {
          title: examTitle.trim() || "Đề thi Toán Khai Sáng",
          durationMinutes: assignDuration,
          cbtModeTt89,
          khoiChungPreset,
          questions: curatedQuestionsList,
        },
        googleDriveUrl: workspaceResultUrl,
        allowRemix: true,
      });
      setShareModalResource(created);
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo link chia sẻ đề thi.",
      });
    } finally {
      setShareBusy(false);
    }
  };

  return {
    studioMode,
    setStudioMode,
    showUniversalImporter,
    setShowUniversalImporter,
    cbtModeTt89,
    setCbtModeTt89,
    khoiChungPreset,
    setKhoiChungPreset,
    shareModalResource,
    setShareModalResource,
    shareBusy,
    searchKw,
    setSearchKw,
    filterSubject,
    setFilterSubject,
    filterSource,
    setFilterSource,
    filterFormat,
    setFilterFormat,
    draft,
    setDraft,
    remixMode,
    setRemixMode,
    targetFormat,
    setTargetFormat,
    targetDifficulty,
    setTargetDifficulty,
    secondTopic,
    setSecondTopic,
    teacherNote,
    setTeacherNote,
    crossTopicInput,
    setCrossTopicInput,
    isRemixing,
    isSaving,
    statusMessage,
    setStatusMessage,
    selectedIdsForExam,
    setSelectedIdsForExam,
    examTitle,
    setExamTitle,
    selectedClassroomId,
    setSelectedClassroomId,
    assignTargetGroup,
    setAssignTargetGroup,
    assignDuration,
    setAssignDuration,
    assignDueDate,
    setAssignDueDate,
    assignGradingMode,
    setAssignGradingMode,
    isAssigning,
    showExamPreview,
    setShowExamPreview,
    combinedWarehouse,
    curatedQuestionsList,
    bgdMatrixStats,
    approvedCount: canonicalQuestions.filter((q) => q.approvalStatus === "approved").length,
    draftCount: canonicalQuestions.filter((q) => q.approvalStatus !== "approved").length,
    handleLoadIntoEditor,
    requireGate,
    handleAiRemix,
    handleSaveBank,
    handleApproveExisting,
    toggleExamBasket,
    handleAssignToClass,
    handleAutoPickBgdMatrix,
    handleShareExamMatrix,
  };
}
