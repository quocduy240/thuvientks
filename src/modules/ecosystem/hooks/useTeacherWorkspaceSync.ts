import { useState } from "react";
import {
  connectGoogleWorkspacePopup,
  getWorkspaceAccessToken,
} from "../../../lib/firebase";
import {
  createGoogleClassroomCourseWork,
  createGoogleDocReport,
  createGoogleFormQuiz,
  ensureDriveFolder,
  listGoogleClassroomCourses,
  listGoogleClassroomStudents,
  listRecentWorkspaceFiles,
  moveDriveFileToFolder,
  parseExamQuestionsFromText,
  readGoogleDocFull,
  type GoogleClassroomCourse,
  type GoogleClassroomStudent,
  type ParsedExamQuestionDraft,
  type WorkspaceDriveFile,
} from "../../../services/googleWorkspace";
import { generateShortId, saveQuestionToCanonicalBank } from "../../../services/firestoreEcosystem";
import type {
  CanonicalQuestionDoc,
  ExamQuestionFormat,
  MultipleChoiceQuestion,
} from "../../vinatest/vinatest-types";
import { STUDIO_FORMAT_LABELS } from "./useTeacherStudio";

interface UseTeacherWorkspaceSyncParams {
  uid: string | null;
  displayName: string;
  draft: CanonicalQuestionDoc;
  examTitle: string;
  assignDuration: number;
  curatedQuestionsList: MultipleChoiceQuestion[];
  bgdMatrixStats: {
    mcqCount: number;
    tfCount: number;
    shortCount: number;
    projectedPoints: number;
    isCompleteBgd: boolean;
  };
  setSelectedIdsForExam: React.Dispatch<React.SetStateAction<string[]>>;
  setStatusMessage: (msg: { type: "ok" | "err"; text: string } | null) => void;
}

export function useTeacherWorkspaceSync({
  uid,
  displayName,
  draft,
  examTitle,
  assignDuration,
  curatedQuestionsList,
  bgdMatrixStats,
  setSelectedIdsForExam,
  setStatusMessage,
}: UseTeacherWorkspaceSyncParams) {
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() =>
    Boolean(getWorkspaceAccessToken()),
  );
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceResultLink, setWorkspaceResultLink] = useState<{
    label: string;
    url: string;
  } | null>(null);

  const [showDocsImportModal, setShowDocsImportModal] = useState(false);
  const [driveDocsList, setDriveDocsList] = useState<WorkspaceDriveFile[]>([]);
  const [docIdInput, setDocIdInput] = useState("");
  const [parsedDocTitle, setParsedDocTitle] = useState("");
  const [parsedDrafts, setParsedDrafts] = useState<ParsedExamQuestionDraft[]>([]);
  const [selectedParsedIdx, setSelectedParsedIdx] = useState<number[]>([]);

  const [showClassroomPublishModal, setShowClassroomPublishModal] = useState(false);
  const [gcCourses, setGcCourses] = useState<GoogleClassroomCourse[]>([]);
  const [selectedGcCourseId, setSelectedGcCourseId] = useState("");
  const [gcStudents, setGcStudents] = useState<GoogleClassroomStudent[]>([]);
  const [gcAssigneeMode, setGcAssigneeMode] = useState<"ALL_STUDENTS" | "INDIVIDUAL_STUDENTS">(
    "ALL_STUDENTS",
  );
  const [gcSelectedStudentIds, setGcSelectedStudentIds] = useState<string[]>([]);
  const [gcAttachFormUrl, setGcAttachFormUrl] = useState("");

  const [pendingWorkspaceConfirm, setPendingWorkspaceConfirm] = useState<{
    title: string;
    detail: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const ensureWorkspaceReady = async (): Promise<string | null> => {
    const existing = getWorkspaceAccessToken();
    if (existing) {
      setWorkspaceConnected(true);
      return existing;
    }
    const res = await connectGoogleWorkspacePopup();
    setWorkspaceConnected(Boolean(res.accessToken));
    return res.accessToken || null;
  };

  const handleConnectWorkspace = async () => {
    try {
      await ensureWorkspaceReady();
      setStatusMessage({
        type: "ok",
        text: "Đã kết nối Google Workspace trong RAM phiên hiện tại!",
      });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Chưa kết nối được Workspace.",
      });
    }
  };

  const handleOpenDocsImporter = async () => {
    setShowDocsImportModal(true);
    setStatusMessage(null);
    if (getWorkspaceAccessToken()) {
      try {
        setWorkspaceBusy(true);
        const docs = await listRecentWorkspaceFiles(
          undefined,
          "application/vnd.google-apps.document",
        );
        setDriveDocsList(docs);
      } catch (err) {
        setStatusMessage({
          type: "err",
          text: err instanceof Error ? err.message : "Không thể tải danh sách Google Docs.",
        });
      } finally {
        setWorkspaceBusy(false);
      }
    }
  };

  const handleRefreshDriveDocs = async () => {
    try {
      setWorkspaceBusy(true);
      const token = await ensureWorkspaceReady();
      if (!token) return;
      const docs = await listRecentWorkspaceFiles(
        token,
        "application/vnd.google-apps.document",
      );
      setDriveDocsList(docs);
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không tải được Drive Docs.",
      });
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleReadAndParseGoogleDoc = async (docId: string) => {
    const cleanId = docId.trim();
    if (!cleanId) {
      setStatusMessage({ type: "err", text: "Vui lòng chọn hoặc nhập Document ID." });
      return;
    }
    setWorkspaceBusy(true);
    setStatusMessage(null);
    try {
      const token = await ensureWorkspaceReady();
      if (!token) throw new Error("Chưa kết nối Google Workspace.");
      const res = await readGoogleDocFull(cleanId, token);
      const parsed = parseExamQuestionsFromText(res.fullText);
      setParsedDocTitle(res.title);
      setParsedDrafts(parsed);
      setSelectedParsedIdx(parsed.map((_, i) => i));
      if (parsed.length === 0) {
        setStatusMessage({
          type: "err",
          text: `Đã đọc file "${res.title}" nhưng chưa nhận diện được mẫu 'Câu 1:', 'Câu 2:'. Hãy xem Cẩm nang cách định dạng file Docs.`,
        });
      }
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể đọc Google Doc.",
      });
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleImportParsedDraftsToBank = async () => {
    if (!uid) return;
    const chosen = selectedParsedIdx.map((i) => parsedDrafts[i]).filter(Boolean);
    if (chosen.length === 0) return;
    setWorkspaceBusy(true);
    try {
      const importedIds: string[] = [];
      for (const item of chosen) {
        const savedId = await saveQuestionToCanonicalBank({
          id: generateShortId("qdoc"),
          authorId: uid,
          authorName: displayName,
          subjectId: draft.subjectId || "math",
          topicId: draft.topicId || "general",
          trackIds: ["track-thpt-qg"],
          format: item.format,
          questionType: "calculation",
          difficulty: "thong_hieu",
          grade: draft.grade || "GRADE_12",
          chapter: parsedDocTitle || draft.chapter || "Nhập từ Google Docs",
          topic: parsedDocTitle || "Đề Google Docs",
          questionCategory: "Câu hỏi nhập từ Google Docs",
          crossTopics: [],
          parentQuestionId: "",
          content: item.content,
          options: item.options,
          correctOptionId: item.correctOptionId,
          statements: item.statements,
          shortAnswerValue: item.shortAnswerValue,
          explanation: item.explanation || "Nhập tự động từ Google Docs.",
          structuredExplanation: {
            givenInfo: "",
            conceptHint: "",
            stepByStep: item.explanation || "Kiểm tra lại lời giải chuẩn trước khi phê duyệt.",
            commonTrap: "",
          },
          approvalStatus: "draft",
          approvedBy: "",
        });
        importedIds.push(savedId);
      }
      setSelectedIdsForExam((prev) => [...importedIds, ...prev]);
      setShowDocsImportModal(false);
      setParsedDrafts([]);
      setStatusMessage({
        type: "ok",
        text: `Đã nhập ${importedIds.length} câu hỏi từ "${parsedDocTitle}" vào Bản nháp Cloud & tự động thêm vào Giỏ đề!`,
      });
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi khi lưu câu hỏi nhập từ Docs.",
      });
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const requestExportExamToGoogleDocs = () => {
    if (curatedQuestionsList.length === 0) return;
    setPendingWorkspaceConfirm({
      title: "Xác nhận xuất Đề thi + Đáp án lên Google Docs & Drive",
      detail: `Hệ thống sẽ tạo 1 tài liệu Google Docs mới gồm ${curatedQuestionsList.length} câu hỏi chuẩn 3 phần BGD kèm đáp án chi tiết, đồng thời đặt vào thư mục "Toán Khai Sáng / Kho Đề" trên Google Drive của bạn.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceReady();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const rootFolder = await ensureDriveFolder("Toán Khai Sáng", undefined, token);
        const bankFolder = await ensureDriveFolder("Kho Đề", rootFolder.folderId, token);

        const sections: Array<{ heading: string; body: string }> = [
          {
            heading: "THÔNG TIN ĐỀ THI · CHUẨN BỘ GD&ĐT 2025–2026",
            body: `Tên đề: ${examTitle}\nGiáo viên biên soạn: ${displayName}\nSố câu: ${curatedQuestionsList.length} (Phần I: ${bgdMatrixStats.mcqCount}/12 · Phần II: ${bgdMatrixStats.tfCount}/4 · Phần III: ${bgdMatrixStats.shortCount}/6)\nThời lượng: ${assignDuration} phút · Thang điểm dự kiến: ${bgdMatrixStats.projectedPoints}/10`,
          },
        ];

        (["mcq", "true_false", "short_answer"] as ExamQuestionFormat[]).forEach((fmt) => {
          const group = curatedQuestionsList.filter((q) => (q.format || "mcq") === fmt);
          if (group.length === 0) return;
          const bodyLines = group.map((q, idx) => {
            if (fmt === "mcq") {
              const opts = (q.options || []).map((o) => `${o.id}. ${o.text}`).join("\n");
              return `Câu ${idx + 1}: ${q.content}\n${opts}`;
            }
            if (fmt === "true_false") {
              const sts = (q.statements || []).map((s) => `${s.id}) ${s.text}`).join("\n");
              return `Câu ${idx + 1}: ${q.content}\n${sts}`;
            }
            return `Câu ${idx + 1}: ${q.content}\nĐáp số: ..................`;
          });
          sections.push({ heading: STUDIO_FORMAT_LABELS[fmt].toUpperCase(), body: bodyLines.join("\n\n") });
        });

        const keyLines = curatedQuestionsList.map((q, idx) => {
          const fmt = q.format || "mcq";
          const ans =
            fmt === "mcq"
              ? q.correctOptionId || "A"
              : fmt === "true_false"
                ? (q.statements || []).map((s) => `${s.id}:${s.isTrue ? "Đ" : "S"}`).join(" ")
                : q.shortAnswerValue || "";
          return `Câu ${idx + 1} (${fmt}): Đáp án ${ans}\nGiải thích: ${
            q.structuredExplanation?.stepByStep || q.explanation || ""
          }`;
        });
        sections.push({ heading: "BẢNG ĐÁP ÁN & HƯỚNG DẪN GIẢI CHI TIẾT", body: keyLines.join("\n\n") });

        const created = await createGoogleDocReport({ title: examTitle, sections }, token);
        await moveDriveFileToFolder(created.documentId, bankFolder.folderId, token);
        setWorkspaceResultLink({ label: "Mở đề trên Google Docs (Kho Đề Drive)", url: created.documentUrl });
        setStatusMessage({
          type: "ok",
          text: `Đã lưu thành công đề "${examTitle}" vào Google Drive / Toán Khai Sáng / Kho Đề!`,
        });
      },
    });
  };

  const requestExportExamToGoogleForms = () => {
    if (curatedQuestionsList.length === 0) return;
    const quizItems = curatedQuestionsList.map((q, idx) => {
      const fmt = q.format || "mcq";
      if (fmt === "mcq") {
        const opts = (q.options || []).map((o) => `${o.id}. ${o.text}`);
        const cIdx = ["A", "B", "C", "D"].indexOf(q.correctOptionId || "A");
        return { prompt: `Câu ${idx + 1} [Phần I]: ${q.content}`, options: opts, correctIndex: cIdx >= 0 ? cIdx : 0 };
      }
      if (fmt === "true_false") {
        const summary = (q.statements || []).map((s) => `${s.id}) ${s.text}`).join(" | ");
        return {
          prompt: `Câu ${idx + 1} [Phần II Đúng/Sai - Chọn số ý Đúng]: ${q.content} (${summary})`,
          options: ["Đúng 4 ý (1.0đ)", "Đúng 3 ý (0.5đ)", "Đúng 2 ý (0.25đ)", "Đúng 0-1 ý"],
          correctIndex: 0,
        };
      }
      const correctAns = q.shortAnswerValue || "0";
      return {
        prompt: `Câu ${idx + 1} [Phần III Trả lời ngắn]: ${q.content}`,
        options: [correctAns, `${correctAns} (khác dấu)`, "Đáp số khác", "Chưa xác định"],
        correctIndex: 0,
      };
    });

    setPendingWorkspaceConfirm({
      title: "Xác nhận tạo Google Forms Quiz tự chấm",
      detail: `Hệ thống sẽ khởi tạo 1 biểu mẫu Google Forms ở chế độ Quiz gồm ${quizItems.length} câu hỏi và lưu vào Google Drive của bạn.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceReady();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const created = await createGoogleFormQuiz(
          {
            title: examTitle,
            description: `Đề thi Toán Khai Sáng (${curatedQuestionsList.length} câu · ${assignDuration} phút) · GV: ${displayName}`,
            isQuiz: true,
            questions: quizItems,
          },
          token,
        );
        setGcAttachFormUrl(created.responderUri);
        setWorkspaceResultLink({ label: "Mở biểu mẫu Quiz Google Forms", url: created.editUrl });
        setStatusMessage({
          type: "ok",
          text: `Đã tạo Google Forms Quiz (${quizItems.length} câu)! Bạn có thể gửi link cho học sinh hoặc đính kèm lên Google Classroom.`,
        });
      },
    });
  };

  const handleOpenClassroomPublisher = async () => {
    setShowClassroomPublishModal(true);
    setStatusMessage(null);
    try {
      setWorkspaceBusy(true);
      const token = await ensureWorkspaceReady();
      if (!token) return;
      const courses = await listGoogleClassroomCourses(token);
      setGcCourses(courses);
      if (courses.length > 0 && !selectedGcCourseId) {
        const firstId = courses[0].id;
        setSelectedGcCourseId(firstId);
        const students = await listGoogleClassroomStudents(firstId, token);
        setGcStudents(students);
      }
    } catch (err) {
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải lớp từ Google Classroom.",
      });
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleSelectGcCourseInStudio = async (courseId: string) => {
    setSelectedGcCourseId(courseId);
    setGcSelectedStudentIds([]);
    if (!courseId) return;
    try {
      setWorkspaceBusy(true);
      const students = await listGoogleClassroomStudents(courseId);
      setGcStudents(students);
    } catch {
      setGcStudents([]);
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const requestPublishToGoogleClassroom = () => {
    const course = gcCourses.find((c) => c.id === selectedGcCourseId);
    if (!course) {
      setStatusMessage({ type: "err", text: "Vui lòng chọn 1 lớp Google Classroom." });
      return;
    }
    if (gcAssigneeMode === "INDIVIDUAL_STUDENTS" && gcSelectedStudentIds.length === 0) {
      setStatusMessage({
        type: "err",
        text: "Vui lòng tích chọn ít nhất 1 học sinh để giao bài cá nhân hóa.",
      });
      return;
    }
    const targetDesc =
      gcAssigneeMode === "INDIVIDUAL_STUDENTS"
        ? `${gcSelectedStudentIds.length} học sinh đã chọn`
        : "Toàn bộ học sinh trong lớp";
    const originUrl =
      typeof window !== "undefined" ? window.location.origin : "https://thuvien.toankhaisang.app";
    const attachUrl = gcAttachFormUrl.trim() || `${originUrl}/?embed=eureka_exam`;

    setPendingWorkspaceConfirm({
      title: "Xác nhận Phát đề lên Google Classroom",
      detail: `Hệ thống sẽ đăng bài tập "${examTitle}" (thang 10 điểm) lên lớp "${course.name}" giao cho ${targetDesc}.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceReady();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const res = await createGoogleClassroomCourseWork(
          {
            courseId: course.id,
            title: examTitle,
            description: `Đề kiểm tra ${curatedQuestionsList.length} câu (${assignDuration} phút) chuẩn Bộ GD&ĐT 2025–2026 từ Toán Khai Sáng.\nPhần I: ${bgdMatrixStats.mcqCount} câu | Phần II Đ/S: ${bgdMatrixStats.tfCount} câu | Phần III TLN: ${bgdMatrixStats.shortCount} câu.`,
            linkUrl: attachUrl,
            maxPoints: 10,
            assigneeMode: gcAssigneeMode,
            studentIds: gcAssigneeMode === "INDIVIDUAL_STUDENTS" ? gcSelectedStudentIds : undefined,
          },
          token,
        );
        setShowClassroomPublishModal(false);
        setWorkspaceResultLink({ label: "Mở bài tập vừa đăng trên Google Classroom", url: res.alternateLink });
        setStatusMessage({
          type: "ok",
          text: `Đã phát đề "${examTitle}" lên Google Classroom (${course.name}) thành công! Bài tập này hỗ trợ đẩy điểm ngược 2 chiều.`,
        });
      },
    });
  };

  const handleConfirmPendingWorkspaceAction = async () => {
    if (!pendingWorkspaceConfirm) return;
    const action = pendingWorkspaceConfirm;
    setWorkspaceBusy(true);
    try {
      await action.onConfirm();
      setPendingWorkspaceConfirm(null);
    } catch (err) {
      setPendingWorkspaceConfirm(null);
      setStatusMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Thao tác Workspace thất bại.",
      });
    } finally {
      setWorkspaceBusy(false);
    }
  };

  return {
    workspaceConnected,
    workspaceBusy,
    workspaceResultLink,
    showDocsImportModal,
    setShowDocsImportModal,
    driveDocsList,
    docIdInput,
    setDocIdInput,
    parsedDocTitle,
    parsedDrafts,
    selectedParsedIdx,
    setSelectedParsedIdx,
    showClassroomPublishModal,
    setShowClassroomPublishModal,
    gcCourses,
    selectedGcCourseId,
    gcStudents,
    gcAssigneeMode,
    setGcAssigneeMode,
    gcSelectedStudentIds,
    setGcSelectedStudentIds,
    gcAttachFormUrl,
    setGcAttachFormUrl,
    pendingWorkspaceConfirm,
    setPendingWorkspaceConfirm,
    handleConnectWorkspace,
    handleOpenDocsImporter,
    handleRefreshDriveDocs,
    handleReadAndParseGoogleDoc,
    handleImportParsedDraftsToBank,
    requestExportExamToGoogleDocs,
    requestExportExamToGoogleForms,
    handleOpenClassroomPublisher,
    handleSelectGcCourseInStudio,
    requestPublishToGoogleClassroom,
    handleConfirmPendingWorkspaceAction,
  };
}
