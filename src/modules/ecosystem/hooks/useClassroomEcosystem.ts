import React, { useEffect, useMemo, useState } from "react";
import { getEdgeAuthHeaders } from "../../../adapters/cloudflareEdgeClient";
import type {
  AcademicSemester,
  CanonicalQuestionDoc,
  ClassAssignmentDoc,
  ClassDiscussionDoc,
  ClassDiscussionReplyDoc,
  ClassroomDoc,
  ClassRosterMemberDoc,
  EnrolledClassRefDoc,
  ExamSubmissionDoc,
  MultipleChoiceQuestion,
  ParentReportDoc,
  ParentReportReplyDoc,
  TargetStudentGroup,
} from "../../vinatest/vinatest-types";
import {
  createClassAssignment,
  createExamSubmission,
  createParentReport,
  createTeacherClassroom,
  fetchClassroomById,
  fetchDiscussionReplies,
  gradeSubmissionByTeacher,
  joinClassroomByCode,
  markReportChannelSent,
  postClassroomDiscussion,
  postDiscussionReply,
  savePrivateContact,
  subscribeClassroomAssignments,
  subscribeClassroomDiscussions,
  subscribeClassroomRoster,
  subscribeParentReportReplies,
  subscribeTeacherParentReports,
  updateSubmissionByStudent,
} from "../../../services/firestoreEcosystem";
import type { FeatureAccessEvaluation, FeatureKey } from "../../../core/feature-entitlements";

export type ClassroomSubTab =
  | "assignments"
  | "roster"
  | "submissions"
  | "discussions"
  | "live_workspace"
  | "gradebook_reports";

function calcTrueFalsePoints(correctCount: number): number {
  if (correctCount >= 4) return 1.0;
  if (correctCount === 3) return 0.5;
  if (correctCount === 2) return 0.25;
  if (correctCount === 1) return 0.1;
  return 0;
}

function normalizeShortAns(val?: string): string {
  return (val || "").trim().replace(",", ".").toLowerCase();
}

export interface UseClassroomEcosystemParams {
  uid: string | null;
  displayName: string;
  teacherClassrooms: ClassroomDoc[];
  enrolledClassRefs: EnrolledClassRefDoc[];
  submissions: ExamSubmissionDoc[];
  canonicalQuestions: CanonicalQuestionDoc[];
  seedQuestions: MultipleChoiceQuestion[];
  initialSubTab?: ClassroomSubTab;
  subTabNonce?: number;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export function useClassroomEcosystem(p: UseClassroomEcosystemParams) {
  const [filterYear, setFilterYear] = useState<string>("all");
  const [filterSemester, setFilterSemester] = useState<string>("all");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [selectedClassroomObj, setSelectedClassroomObj] = useState<ClassroomDoc | null>(null);
  const [subTab, setSubTab] = useState<ClassroomSubTab>(p.initialSubTab || "assignments");

  useEffect(() => {
    if (p.initialSubTab) setSubTab(p.initialSubTab);
  }, [p.initialSubTab, p.subTabNonce]);

  const [roster, setRoster] = useState<ClassRosterMemberDoc[]>([]);
  const [assignments, setAssignments] = useState<ClassAssignmentDoc[]>([]);
  const [discussions, setDiscussions] = useState<ClassDiscussionDoc[]>([]);
  const [repliesMap, setRepliesMap] = useState<Record<string, ClassDiscussionReplyDoc[]>>({});

  const [showCreateClass, setShowCreateClass] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const [newClassYear, setNewClassYear] = useState("2025-2026");
  const [newClassSemester, setNewClassSemester] = useState<AcademicSemester>("HK2");
  const [newClassGrade, setNewClassGrade] = useState<number>(12);

  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [myParentEmail, setMyParentEmail] = useState("");
  const [myParentZalo, setMyParentZalo] = useState("");
  const [myParentMessenger, setMyParentMessenger] = useState("");

  const [showQuickAssign, setShowQuickAssign] = useState(false);
  const [quickAssignTitle, setQuickAssignTitle] = useState("Đề rèn luyện trọng tâm tuần");
  const [quickAssignTarget, setQuickAssignTarget] = useState<"all" | TargetStudentGroup>("all");
  const [quickAssignCount, setQuickAssignCount] = useState(5);

  const [activeAssignment, setActiveAssignment] = useState<ClassAssignmentDoc | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [tfAnswersMap, setTfAnswersMap] = useState<Record<string, Record<string, boolean>>>({});
  const [shortAnswersMap, setShortAnswersMap] = useState<Record<string, string>>({});
  const [essayExplanation, setEssayExplanation] = useState("");

  const [teacherScoreDraft, setTeacherScoreDraft] = useState<Record<string, string>>({});
  const [teacherFeedbackDraft, setTeacherFeedbackDraft] = useState<Record<string, string>>({});
  const [aiGradingId, setAiGradingId] = useState<string | null>(null);
  const [batchGradingMode, setBatchGradingMode] = useState<boolean>(false);

  const [discussionInput, setDiscussionInput] = useState("");
  const [discussionAnonymous, setDiscussionAnonymous] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [reportTargetMember, setReportTargetMember] = useState<ClassRosterMemberDoc | null>(null);
  const [reportStrengths, setReportStrengths] = useState("");
  const [reportWeaknesses, setReportWeaknesses] = useState("");
  const [reportComment, setReportComment] = useState("");
  const [dispatchResult, setDispatchResult] = useState<{
    reportId: string;
    reportUrl: string;
    emailDispatched: boolean;
    mailtoUrl: string;
    zaloMessage: string;
    messengerMessage: string;
  } | null>(null);
  const [copiedChannel, setCopiedChannel] = useState<string | null>(null);
  const [teacherReports, setTeacherReports] = useState<ParentReportDoc[]>([]);
  const [reportRepliesMap, setReportRepliesMap] = useState<Record<string, ParentReportReplyDoc[]>>({});
  const [batchReportBusy, setBatchReportBusy] = useState(false);

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberDraft, setMemberDraft] = useState<{
    targetGroup: TargetStudentGroup;
    parentEmail: string;
    parentZalo: string;
    parentMessenger: string;
  }>({
    targetGroup: "Chính khóa",
    parentEmail: "",
    parentZalo: "",
    parentMessenger: "",
  });
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const questionLookup = useMemo(() => {
    const map = new Map<string, MultipleChoiceQuestion | CanonicalQuestionDoc>();
    for (const q of p.seedQuestions) map.set(q.id, q);
    for (const q of p.canonicalQuestions) map.set(q.id, q);
    return map;
  }, [p.seedQuestions, p.canonicalQuestions]);

  const visibleClasses = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      code: string;
      academicYear: string;
      semester: string;
      teacherName: string;
      isTeacherOwner: boolean;
      memberCount?: number;
    }> = [];
    const seen = new Set<string>();
    for (const c of p.teacherClassrooms) {
      seen.add(c.id);
      list.push({
        id: c.id,
        name: c.name,
        code: c.code,
        academicYear: c.academicYear,
        semester: c.semester,
        teacherName: c.teacherName,
        isTeacherOwner: true,
        memberCount: c.memberCount,
      });
    }
    for (const ref of p.enrolledClassRefs) {
      if (seen.has(ref.classroomId)) continue;
      list.push({
        id: ref.classroomId,
        name: ref.className,
        code: ref.code || "",
        academicYear: ref.academicYear || "2025-2026",
        semester: ref.semester || "HK2",
        teacherName: ref.teacherName || "Giáo viên",
        isTeacherOwner: false,
      });
    }
    return list.filter((c) => {
      if (filterYear !== "all" && c.academicYear !== filterYear) return false;
      if (filterSemester !== "all" && c.semester !== filterSemester) return false;
      return true;
    });
  }, [p.teacherClassrooms, p.enrolledClassRefs, filterYear, filterSemester]);

  const activeClassId =
    selectedClassId && visibleClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : visibleClasses[0]?.id || "";
  const activeClassSummary = visibleClasses.find((c) => c.id === activeClassId) || null;
  const isClassTeacher = Boolean(
    activeClassSummary?.isTeacherOwner ||
      (selectedClassroomObj && p.uid && selectedClassroomObj.teacherId === p.uid),
  );

  useEffect(() => {
    if (!p.uid || !activeClassId) {
      setRoster([]);
      setAssignments([]);
      setDiscussions([]);
      setSelectedClassroomObj(null);
      return;
    }
    fetchClassroomById(activeClassId)
      .then((cls) => setSelectedClassroomObj(cls))
      .catch(() => setSelectedClassroomObj(null));
    const unsubRoster = subscribeClassroomRoster(activeClassId, setRoster);
    const unsubAssignments = subscribeClassroomAssignments(activeClassId, setAssignments);
    const unsubDiscussions = subscribeClassroomDiscussions(activeClassId, setDiscussions);
    return () => {
      unsubRoster();
      unsubAssignments();
      unsubDiscussions();
    };
  }, [p.uid, activeClassId]);

  useEffect(() => {
    if (!p.uid || !isClassTeacher) {
      setTeacherReports([]);
      return;
    }
    return subscribeTeacherParentReports(p.uid, setTeacherReports);
  }, [p.uid, isClassTeacher]);

  const activeClassReports = useMemo(
    () => teacherReports.filter((r) => r.classroomId === activeClassId),
    [teacherReports, activeClassId],
  );

  useEffect(() => {
    if (!p.uid || !isClassTeacher || activeClassReports.length === 0) return;
    const unsubs = activeClassReports.slice(0, 12).map((rep) =>
      subscribeParentReportReplies(rep.id, (replies) => {
        setReportRepliesMap((prev) => ({ ...prev, [rep.id]: replies }));
      }),
    );
    return () => {
      for (const u of unsubs) u();
    };
  }, [p.uid, isClassTeacher, activeClassReports]);

  const myRosterEntry = useMemo(
    () => roster.find((m) => m.studentId === p.uid) || null,
    [roster, p.uid],
  );

  const visibleAssignments = useMemo(() => {
    if (isClassTeacher) return assignments;
    const myGroup = myRosterEntry?.targetGroup || "Chính khóa";
    return assignments.filter((a) => a.targetGroup === "all" || a.targetGroup === myGroup);
  }, [assignments, isClassTeacher, myRosterEntry]);

  const classSubmissions = useMemo(
    () => p.submissions.filter((s) => s.classroomId === activeClassId),
    [p.submissions, activeClassId],
  );

  const pendingGradingQueue = useMemo(() => {
    return [...classSubmissions]
      .filter((s) => s.teacherReviewStatus !== "graded")
      .sort((a, b) => {
        if (a.teacherReviewStatus === "requested" && b.teacherReviewStatus !== "requested") return -1;
        if (b.teacherReviewStatus === "requested" && a.teacherReviewStatus !== "requested") return 1;
        return 0;
      });
  }, [classSubmissions]);

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.uid || !newClassName.trim()) return;
    setBanner(null);
    try {
      const created = await createTeacherClassroom({
        teacherId: p.uid,
        teacherName: p.displayName,
        name: newClassName.trim(),
        academicYear: newClassYear,
        semester: newClassSemester,
        grade: newClassGrade,
        subjects: ["math"],
      });
      setSelectedClassId(created.id);
      setNewClassName("");
      setShowCreateClass(false);
      setBanner({
        type: "ok",
        text: `Đã tạo lớp "${created.name}". Mã mời học sinh: ${created.code}`,
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể tạo lớp học." });
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (p.checkFeature) {
      const ev = p.checkFeature("student_classroom_join");
      if (!ev.allowed) {
        setBanner({ type: "err", text: ev.reason });
        return;
      }
    }
    if (!p.uid || !joinCodeInput.trim()) return;
    setBanner(null);
    try {
      const res = await joinClassroomByCode({
        code: joinCodeInput.trim(),
        studentId: p.uid,
        studentName: p.displayName,
        parentEmail: myParentEmail,
        parentZalo: myParentZalo,
        parentMessenger: myParentMessenger,
      });
      if (myParentEmail || myParentZalo || myParentMessenger) {
        await savePrivateContact(p.uid, {
          parentEmail: myParentEmail,
          parentZalo: myParentZalo,
          parentMessenger: myParentMessenger,
        });
      }
      setSelectedClassId(res.classroomId);
      setJoinCodeInput("");
      setBanner({ type: "ok", text: `Đã tham gia lớp "${res.className}" thành công!` });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Mã lớp không hợp lệ hoặc không thể tham gia.",
      });
    }
  };

  const handleQuickCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.uid || !activeClassId) return;
    const poolIds = [
      ...p.canonicalQuestions.filter((q) => q.approvalStatus === "approved").map((q) => q.id),
      ...p.seedQuestions.map((q) => q.id),
    ].slice(0, quickAssignCount);
    try {
      await createClassAssignment({
        classroomId: activeClassId,
        teacherId: p.uid,
        title: quickAssignTitle.trim() || "Bài tập luyện tập nhanh",
        subjectId: "math",
        targetGroup: quickAssignTarget,
        questionIds: poolIds,
        durationMinutes: 30,
        dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
        gradingMode: "hybrid_ai_teacher",
      });
      setShowQuickAssign(false);
      setBanner({ type: "ok", text: "Đã phát hành bài giao mới cho lớp học." });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể tạo bài giao." });
    }
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.uid || !activeAssignment || !selectedClassroomObj) return;
    const questions = activeAssignment.questionIds
      .map((id) => questionLookup.get(id))
      .filter((x): x is MultipleChoiceQuestion => Boolean(x));

    let totalPoints = 0;
    let correctCount = 0;
    for (const q of questions) {
      const fmt = q.format || "mcq";
      if (fmt === "mcq") {
        if (answersMap[q.id] && answersMap[q.id] === q.correctOptionId) {
          totalPoints += 1;
          correctCount += 1;
        }
      } else if (fmt === "true_false") {
        const userTf = tfAnswersMap[q.id] || {};
        const rightStatements = (q.statements || []).filter((st) => userTf[st.id] === st.isTrue).length;
        totalPoints += calcTrueFalsePoints(rightStatements);
        if (rightStatements === 4) correctCount += 1;
      } else if (fmt === "short_answer") {
        if (
          shortAnswersMap[q.id] &&
          normalizeShortAns(shortAnswersMap[q.id]) === normalizeShortAns(q.shortAnswerValue)
        ) {
          totalPoints += 1;
          correctCount += 1;
        }
      }
    }

    const totalQ = Math.max(1, questions.length);
    const autoScore10 = Number(((totalPoints / totalQ) * 10).toFixed(2));
    try {
      await createExamSubmission({
        classroomId: activeAssignment.classroomId,
        assignmentId: activeAssignment.id,
        studentId: p.uid,
        studentName: p.displayName,
        teacherId: selectedClassroomObj.teacherId,
        subjectId: activeAssignment.subjectId,
        title: activeAssignment.title,
        answersMap,
        tfAnswersMap,
        shortAnswersMap,
        essayExplanation,
        autoScore10,
        totalQuestions: totalQ,
        correctCount,
        aiGradingStatus: "none",
        teacherReviewStatus:
          activeAssignment.gradingMode === "teacher_official" ? "requested" : "none",
        finalScore10: autoScore10,
      });
      setActiveAssignment(null);
      setAnswersMap({});
      setTfAnswersMap({});
      setShortAnswersMap({});
      setEssayExplanation("");
      setSubTab("submissions");
      setBanner({
        type: "ok",
        text: `Đã nộp bài "${activeAssignment.title}" (Điểm tự động: ${autoScore10}/10). Bạn có thể bấm nhờ AI chấm hoặc gửi Thầy chấm chính thức!`,
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể nộp bài làm." });
    }
  };

  const handleRequestAiGrading = async (sub: ExamSubmissionDoc) => {
    if (p.checkFeature) {
      const ev = p.checkFeature("teacher_ai_grading");
      if (!ev.allowed) {
        setBanner({ type: "err", text: ev.reason });
        return;
      }
    }
    const asg = assignments.find((a) => a.id === sub.assignmentId);
    const qIds = asg?.questionIds || Object.keys(sub.answersMap || {});
    const questions = qIds
      .map((id) => questionLookup.get(id))
      .filter((x): x is MultipleChoiceQuestion => Boolean(x));
    const summary = (questions.length > 0 ? questions : p.seedQuestions.slice(0, 3)).map((q, idx) => {
      const fmt = q.format || "mcq";
      let studentAns = "Chưa trả lời";
      let canonicalAns: string = q.correctOptionId || "A";
      if (fmt === "mcq") {
        studentAns = sub.answersMap?.[q.id] || "Chưa chọn";
      } else if (fmt === "short_answer") {
        studentAns = sub.shortAnswersMap?.[q.id] || "Chưa điền";
        canonicalAns = q.shortAnswerValue || "";
      } else if (fmt === "true_false") {
        const tf = sub.tfAnswersMap?.[q.id] || {};
        studentAns = (q.statements || [])
          .map((s) => `${s.id}:${tf[s.id] === undefined ? "?" : tf[s.id] ? "Đ" : "S"}`)
          .join(", ");
        canonicalAns = (q.statements || []).map((s) => `${s.id}:${s.isTrue ? "Đ" : "S"}`).join(", ");
      }
      return {
        index: idx + 1,
        content: q.content,
        studentAnswer: studentAns,
        canonicalAnswer: canonicalAns,
        canonicalExplanation: q.structuredExplanation?.stepByStep || q.explanation || "",
      };
    });

    setAiGradingId(sub.id);
    setBanner(null);
    try {
      const resp = await fetch("/api/ai-grade-submission", {
        method: "POST",
        headers: await getEdgeAuthHeaders(),
        body: JSON.stringify({
          assignmentTitle: sub.title,
          studentName: sub.studentName,
          essayExplanation: sub.essayExplanation || "",
          autoScore10: sub.autoScore10,
          questionsSummary: summary,
        }),
      });
      const data = (await resp.json()) as {
        aiScore10?: number;
        feedbackMarkdown?: string;
        error?: string;
      };
      if (!resp.ok || data.feedbackMarkdown === undefined) {
        throw new Error(data.error || "AI chưa thể chấm bài này.");
      }
      await updateSubmissionByStudent(sub.id, {
        aiGradingStatus: "completed",
        aiScore10: Number((data.aiScore10 ?? sub.autoScore10).toFixed(2)),
        aiFeedback: data.feedbackMarkdown,
      });
      setBanner({
        type: "ok",
        text: "AI đã hoàn tất chấm bài & góp ý dựa trên Kho Đáp án Chuẩn Thầy duyệt!",
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Lỗi khi nhờ AI chấm bài." });
    } finally {
      setAiGradingId(null);
    }
  };

  const handleRequestTeacherOfficialGrade = async (subId: string) => {
    try {
      await updateSubmissionByStudent(subId, { teacherReviewStatus: "requested" });
      setBanner({
        type: "ok",
        text: "Đã gửi yêu cầu chấm chính thức lên hàng đợi của Giáo viên!",
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể gửi yêu cầu chấm." });
    }
  };

  const handleTeacherFinalizeGrade = async (sub: ExamSubmissionDoc) => {
    const rawScore = teacherScoreDraft[sub.id];
    const parsedScore = rawScore !== undefined ? Number(rawScore) : sub.aiScore10 ?? sub.autoScore10;
    const safeScore = Number.isFinite(parsedScore) ? parsedScore : sub.autoScore10;
    const fb =
      teacherFeedbackDraft[sub.id] ||
      "Thầy đã xem bài làm. Em chú ý đọc kỹ điều kiện và rèn thêm dạng câu vận dụng.";
    try {
      await gradeSubmissionByTeacher(sub.id, safeScore, fb);
      setBanner({
        type: "ok",
        text: `Đã chốt điểm chính thức (${safeScore}/10) cho em ${sub.studentName}.`,
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể lưu điểm giáo viên." });
    }
  };

  const handleOpenReportModal = (member: ClassRosterMemberDoc) => {
    const studentSubs = classSubmissions.filter((s) => s.studentId === member.studentId);
    const avg =
      studentSubs.length > 0
        ? Number((studentSubs.reduce((acc, s) => acc + s.finalScore10, 0) / studentSubs.length).toFixed(2))
        : 0;
    setReportTargetMember(member);
    setReportStrengths(
      avg >= 8
        ? "Nắm vững kiến thức nền tảng và xử lý tốt các câu tính toán."
        : "Có tinh thần tham gia làm bài đầy đủ trong lớp.",
    );
    setReportWeaknesses(
      avg >= 8
        ? "Cần rèn thêm tốc độ ở các câu Vận dụng cao."
        : "Cần ôn lại công thức cơ bản và cẩn thận ở phần Đúng/Sai 4 ý.",
    );
    setReportComment(
      `Em ${member.studentName} thuộc nhóm ${member.targetGroup}, hiện đạt điểm trung bình ${avg}/10 qua ${studentSubs.length} bài kiểm tra. Gia đình phối hợp nhắc em duy trì luyện tập đều mỗi ngày trên Toán Khai Sáng.`,
    );
    setDispatchResult(null);
  };

  const handleCreateAndDispatchReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.uid || !reportTargetMember || !activeClassSummary) return;
    const studentSubs = classSubmissions.filter((s) => s.studentId === reportTargetMember.studentId);
    const avg =
      studentSubs.length > 0
        ? Number((studentSubs.reduce((acc, s) => acc + s.finalScore10, 0) / studentSubs.length).toFixed(2))
        : 0;
    try {
      const reportId = await createParentReport({
        teacherId: p.uid,
        teacherName: p.displayName,
        classroomId: activeClassSummary.id,
        classroomName: activeClassSummary.name,
        studentId: reportTargetMember.studentId,
        studentName: reportTargetMember.studentName,
        academicYear: activeClassSummary.academicYear,
        semester: activeClassSummary.semester,
        avgScore10: avg,
        completedCount: studentSubs.length,
        strengths: reportStrengths,
        weaknesses: reportWeaknesses,
        teacherComment: reportComment,
        sentChannels: ["web_link"],
      });
      const reportUrl = `${window.location.origin}/?report=${reportId}`;
      const resp = await fetch("/api/parent-report/dispatch", {
        method: "POST",
        headers: await getEdgeAuthHeaders(),
        body: JSON.stringify({
          reportId,
          studentName: reportTargetMember.studentName,
          classroomName: activeClassSummary.name,
          avgScore10: avg,
          teacherComment: reportComment,
          strengths: reportStrengths,
          weaknesses: reportWeaknesses,
          parentEmail: reportTargetMember.parentEmail,
          parentZalo: reportTargetMember.parentZalo,
          parentMessenger: reportTargetMember.parentMessenger,
          reportUrl,
        }),
      });
      const payload = (await resp.json()) as {
        emailDispatched: boolean;
        mailtoUrl: string;
        zaloMessage: string;
        messengerMessage: string;
      };
      if (payload.emailDispatched) await markReportChannelSent(reportId, ["web_link", "email"]);
      setDispatchResult({ reportId, reportUrl, ...payload });
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tạo phiếu báo cáo phụ huynh.",
      });
    }
  };

  const handleCopyChannelText = async (channel: "zalo" | "messenger" | "web_link", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedChannel(channel);
      if (dispatchResult) {
        const nextChannels: Array<"email" | "zalo" | "messenger" | "web_link"> = ["web_link", channel];
        if (dispatchResult.emailDispatched) nextChannels.push("email");
        await markReportChannelSent(dispatchResult.reportId, [...new Set(nextChannels)]);
      }
      setTimeout(() => setCopiedChannel(null), 2500);
    } catch {
      /* ignore clipboard errors */
    }
  };

  const handleBatchWeeklyReports = async () => {
    if (!p.uid || !activeClassSummary || roster.length === 0) return;
    setBatchReportBusy(true);
    setBanner(null);
    try {
      let createdCount = 0;
      const summaryLines: string[] = [];
      for (const member of roster) {
        const studentSubs = classSubmissions.filter((s) => s.studentId === member.studentId);
        const avg =
          studentSubs.length > 0
            ? Number((studentSubs.reduce((acc, s) => acc + s.finalScore10, 0) / studentSubs.length).toFixed(2))
            : 0;
        const comment = `Em ${member.studentName} (${member.targetGroup}) đã hoàn thành ${studentSubs.length} bài kiểm tra, điểm TB ${avg}/10.`;
        const repId = await createParentReport({
          teacherId: p.uid,
          teacherName: p.displayName,
          classroomId: activeClassSummary.id,
          classroomName: activeClassSummary.name,
          studentId: member.studentId,
          studentName: member.studentName,
          academicYear: activeClassSummary.academicYear,
          semester: activeClassSummary.semester,
          avgScore10: avg,
          completedCount: studentSubs.length,
          strengths: avg >= 8 ? "Nắm chắc kiến thức trọng tâm trong tuần." : "Có tinh thần tham gia làm bài đầy đủ.",
          weaknesses: avg >= 8 ? "Luyện thêm các câu vận dụng cao để giữ phong độ." : "Cần ôn lại công thức cơ bản và đọc kỹ mệnh đề Đúng/Sai.",
          teacherComment: comment,
          sentChannels: ["web_link"],
        });
        createdCount += 1;
        summaryLines.push(`${member.studentName}: ${avg}/10 (${studentSubs.length} bài) -> ${window.location.origin}/?report=${repId}`);
      }
      try { await navigator.clipboard.writeText(summaryLines.join("\n")); } catch { /* ignore */ }
      setBanner({
        type: "ok",
        text: `Đã tạo hàng loạt ${createdCount} Phiếu Báo Cáo Phụ Huynh cho lớp ${activeClassSummary.name} và chép danh sách link gửi Zalo vào bộ nhớ tạm!`,
      });
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể tạo báo cáo hàng loạt." });
    } finally {
      setBatchReportBusy(false);
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.uid || !activeClassId || !discussionInput.trim()) return;
    try {
      await postClassroomDiscussion({
        classroomId: activeClassId,
        authorId: p.uid,
        authorAlias: discussionAnonymous ? "Học sinh Ẩn danh" : p.displayName,
        isAnonymous: discussionAnonymous,
        content: discussionInput.trim(),
      });
      setDiscussionInput("");
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể đăng thảo luận." });
    }
  };

  const handleLoadReplies = async (discussionId: string) => {
    if (!activeClassId) return;
    try {
      const list = await fetchDiscussionReplies(activeClassId, discussionId);
      setRepliesMap((prev) => ({ ...prev, [discussionId]: list }));
    } catch { /* handled */ }
  };

  const handleSendReply = async (discussionId: string) => {
    const content = (replyDrafts[discussionId] || "").trim();
    if (!p.uid || !activeClassId || !content) return;
    try {
      await postDiscussionReply({
        classroomId: activeClassId,
        discussionId,
        authorId: p.uid,
        authorName: p.displayName,
        isTeacher: isClassTeacher,
        content,
      });
      setReplyDrafts((prev) => ({ ...prev, [discussionId]: "" }));
      await handleLoadReplies(discussionId);
    } catch (err) {
      setBanner({ type: "err", text: err instanceof Error ? err.message : "Không thể gửi phản hồi." });
    }
  };

  return {
    filterYear, setFilterYear, filterSemester, setFilterSemester,
    selectedClassId, setSelectedClassId, subTab, setSubTab,
    roster, assignments, discussions, repliesMap,
    showCreateClass, setShowCreateClass, newClassName, setNewClassName,
    newClassYear, setNewClassYear, newClassSemester, setNewClassSemester,
    newClassGrade, setNewClassGrade,
    joinCodeInput, setJoinCodeInput, myParentEmail, setMyParentEmail,
    myParentZalo, setMyParentZalo, myParentMessenger, setMyParentMessenger,
    showQuickAssign, setShowQuickAssign, quickAssignTitle, setQuickAssignTitle,
    quickAssignTarget, setQuickAssignTarget, quickAssignCount, setQuickAssignCount,
    activeAssignment, setActiveAssignment, answersMap, setAnswersMap,
    tfAnswersMap, setTfAnswersMap, shortAnswersMap, setShortAnswersMap,
    essayExplanation, setEssayExplanation,
    teacherScoreDraft, setTeacherScoreDraft, teacherFeedbackDraft, setTeacherFeedbackDraft,
    aiGradingId, batchGradingMode, setBatchGradingMode,
    discussionInput, setDiscussionInput, discussionAnonymous, setDiscussionAnonymous,
    replyDrafts, setReplyDrafts,
    reportTargetMember, setReportTargetMember, reportStrengths, setReportStrengths,
    reportWeaknesses, setReportWeaknesses, reportComment, setReportComment,
    dispatchResult, copiedChannel, activeClassReports, reportRepliesMap, batchReportBusy,
    editingMemberId, setEditingMemberId, memberDraft, setMemberDraft,
    banner, setBanner, questionLookup, visibleClasses, activeClassId, activeClassSummary,
    isClassTeacher, visibleAssignments, classSubmissions, pendingGradingQueue,
    handleCreateClassroom, handleJoinByCode, handleQuickCreateAssignment, handleSubmitAssignment,
    handleRequestAiGrading, handleRequestTeacherOfficialGrade, handleTeacherFinalizeGrade,
    handleOpenReportModal, handleCreateAndDispatchReport, handleCopyChannelText,
    handleBatchWeeklyReports, handlePostDiscussion, handleLoadReplies, handleSendReply,
  };
}
