import { useEffect, useMemo, useState } from "react";
import {
  createDefaultFeatureEntitlementConfig,
  normalizeFeatureEntitlementConfig,
  type FeatureEntitlementConfig,
} from "../../../core/feature-entitlements";
import type {
  AdminAuditLogDoc,
  AdminRecordDoc,
  CanonicalQuestionDoc,
  ClassroomDoc,
  ExamSubmissionDoc,
  IdentityVerificationStatus,
  MemberAccessStatus,
  MemberPlanTier,
  MultipleChoiceQuestion,
  ParentReportDoc,
  PeerHelpTicketDoc,
  PersonaMode,
  UserPrivateContactDoc,
  UserProfileDoc,
} from "../../vinatest/vinatest-types";
import {
  adminReviewMemberAccessEdge,
  saveFeatureEntitlementConfigEdge,
} from "../../../adapters/cloudflareEdgeClient";
import {
  adminDeleteQuestionFromBank,
  adminReviewMemberAccess,
  adminSetAdminRole,
  adminTriageHelpTicket,
  adminUpdateQuestionApproval,
  adminUpdateUserGovernance,
  getPrivateContact,
  isRootAdminEmail,
  logAdminAction,
  saveFeatureEntitlementsConfig,
  subscribeAdminAuditLogs,
  subscribeAllAdminsForAdmin,
  subscribeAllCanonicalQuestionsForAdmin,
  subscribeAllClassroomsForAdmin,
  subscribeAllParentReportsForAdmin,
  subscribeAllSubmissionsForAdmin,
  subscribeAllUsersForAdmin,
  subscribeFeatureEntitlements,
  type AdminActorContext,
} from "../../../services/firestoreEcosystem";

export type AdminWorkspaceTab =
  | "executive"
  | "rbac"
  | "entitlements"
  | "triage"
  | "analytics"
  | "reports"
  | "cloudflare";

export const ADMIN_SUBJECT_NAMES: Record<string, string> = {
  math: "Toán học",
  physics: "Vật Lý",
  chemistry: "Hóa Học",
  biology: "Sinh Học",
  english: "Tiếng Anh",
};

export const ADMIN_PERSONA_LABELS: Record<PersonaMode, string> = {
  student: "Học sinh",
  teacher: "Giáo viên",
  volunteer: "Tình nguyện viên",
};

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (typeof ts === "object" && ts !== null && "toMillis" in ts) {
    const fn = (ts as { toMillis?: () => number }).toMillis;
    if (typeof fn === "function") return fn.call(ts);
  }
  if (typeof ts === "object" && ts !== null && "seconds" in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  return 0;
}

export function formatTimestampVi(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return "Vừa xong";
  return new Date(ms).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? "");
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join(
    "\n",
  );
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface UseAdminGovernanceParams {
  uid: string | null;
  displayName: string;
  email: string | null;
  isAdmin: boolean;
  seedQuestions: MultipleChoiceQuestion[];
  helpTickets: PeerHelpTicketDoc[];
  setNotice: (notice: { type: "ok" | "err"; text: string } | null) => void;
}

export function useAdminGovernance({
  uid,
  displayName,
  email,
  isAdmin,
  seedQuestions,
  helpTickets,
  setNotice,
}: UseAdminGovernanceParams) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const [allUsers, setAllUsers] = useState<UserProfileDoc[]>([]);
  const [allAdmins, setAllAdmins] = useState<AdminRecordDoc[]>([]);
  const [allClassrooms, setAllClassrooms] = useState<ClassroomDoc[]>([]);
  const [allSubmissions, setAllSubmissions] = useState<ExamSubmissionDoc[]>([]);
  const [allQuestions, setAllQuestions] = useState<CanonicalQuestionDoc[]>([]);
  const [allReports, setAllReports] = useState<ParentReportDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogDoc[]>([]);

  const [userSearch, setUserSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | PersonaMode | "admin">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [accessFilter, setAccessFilter] = useState<"all" | MemberAccessStatus>("all");
  const [planFilter, setPlanFilter] = useState<"all" | MemberPlanTier>("all");
  const [inspectEvidence, setInspectEvidence] = useState<{
    user: UserProfileDoc;
    contact: UserPrivateContactDoc | null;
    loading: boolean;
  } | null>(null);

  const [entitlementDraft, setEntitlementDraft] = useState<FeatureEntitlementConfig>(() =>
    createDefaultFeatureEntitlementConfig(),
  );
  const [savingEntitlements, setSavingEntitlements] = useState(false);

  const [triageSubTab, setTriageSubTab] = useState<"tickets" | "questions">("tickets");
  const [ticketStatusFilter, setTicketStatusFilter] = useState<
    "all" | "open" | "in_progress" | "resolved"
  >("all");
  const [reassignHelperByTicket, setReassignHelperByTicket] = useState<Record<string, string>>({});
  const [questionStatusFilter, setQuestionStatusFilter] = useState<"all" | "draft" | "approved">(
    "all",
  );
  const [questionSearch, setQuestionSearch] = useState("");
  const [confirmDeleteQId, setConfirmDeleteQId] = useState<string | null>(null);

  const [yearFilter, setYearFilter] = useState<string>("all");
  const [showExecPrintModal, setShowExecPrintModal] = useState(false);

  const actor: AdminActorContext | null = useMemo(() => {
    if (!uid || !isAdmin) return null;
    return { uid, displayName: displayName || "Quản trị viên", email: email || "" };
  }, [uid, isAdmin, displayName, email]);

  useEffect(() => {
    if (!uid || !isAdmin) return;
    const unsubs = [
      subscribeAllUsersForAdmin(setAllUsers),
      subscribeAllAdminsForAdmin(setAllAdmins),
      subscribeAllClassroomsForAdmin(setAllClassrooms),
      subscribeAllSubmissionsForAdmin(setAllSubmissions),
      subscribeAllCanonicalQuestionsForAdmin(setAllQuestions),
      subscribeAllParentReportsForAdmin(setAllReports),
      subscribeAdminAuditLogs(setAuditLogs),
      subscribeFeatureEntitlements((cfg) =>
        setEntitlementDraft(normalizeFeatureEntitlementConfig(cfg)),
      ),
    ];
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [uid, isAdmin]);

  const adminUidSet = useMemo(() => new Set(allAdmins.map((a) => a.uid)), [allAdmins]);
  const adminEmailByUid = useMemo(() => {
    const map = new Map<string, string>();
    allAdmins.forEach((a) => map.set(a.uid, a.email));
    return map;
  }, [allAdmins]);

  const mentorCandidates = useMemo(
    () =>
      allUsers
        .filter(
          (u) =>
            (u.accountStatus || "active") === "active" &&
            (u.personaMode === "teacher" ||
              u.personaMode === "volunteer" ||
              (u.mentorXp || 0) > 0),
        )
        .sort((a, b) => (b.mentorXp || 0) - (a.mentorXp || 0)),
    [allUsers],
  );

  const metrics = useMemo(() => {
    const totalUsers = allUsers.length;
    const studentCount = allUsers.filter((u) => u.personaMode === "student").length;
    const teacherCount = allUsers.filter((u) => u.personaMode === "teacher").length;
    const volunteerCount = allUsers.filter((u) => u.personaMode === "volunteer").length;
    const suspendedCount = allUsers.filter((u) => u.accountStatus === "suspended").length;

    const streakActive = allUsers.filter((u) => u.todayStreakStatus === "STREAK").length;
    const streakFreeze = allUsers.filter((u) => u.todayStreakStatus === "FREEZE").length;
    const streakIdle = Math.max(0, totalUsers - streakActive - streakFreeze);

    const cloudApproved = allQuestions.filter((q) => q.approvalStatus === "approved").length;
    const cloudDraft = allQuestions.filter((q) => q.approvalStatus === "draft").length;
    const totalBankQuestions = seedQuestions.length + allQuestions.length;

    const totalSubs = allSubmissions.length;
    const gradedSubs = allSubmissions.filter((s) => s.teacherReviewStatus === "graded").length;
    const requestedSubs = allSubmissions.filter((s) => s.teacherReviewStatus === "requested").length;
    const aiGradedSubs = allSubmissions.filter((s) => s.aiGradingStatus === "completed").length;
    const avgPlatformScore =
      totalSubs > 0
        ? Number(
            (
              allSubmissions.reduce((acc, s) => acc + (s.finalScore10 || 0), 0) / totalSubs
            ).toFixed(2),
          )
        : 0;

    const openTickets = helpTickets.filter((t) => t.status === "open").length;
    const inProgressTickets = helpTickets.filter((t) => t.status === "in_progress").length;
    const resolvedTickets = helpTickets.filter((t) => t.status === "resolved").length;
    const ticketResolutionRate =
      helpTickets.length > 0 ? Math.round((resolvedTickets / helpTickets.length) * 100) : 100;

    const ratedTickets = helpTickets.filter((t) => (t.helpfulRating || 0) > 0);
    const avgHelperRating =
      ratedTickets.length > 0
        ? Number(
            (
              ratedTickets.reduce((acc, t) => acc + (t.helpfulRating || 0), 0) /
              ratedTickets.length
            ).toFixed(1),
          )
        : 5.0;

    return {
      totalUsers,
      studentCount,
      teacherCount,
      volunteerCount,
      suspendedCount,
      streakActive,
      streakFreeze,
      streakIdle,
      cloudApproved,
      cloudDraft,
      totalBankQuestions,
      totalSubs,
      gradedSubs,
      requestedSubs,
      aiGradedSubs,
      avgPlatformScore,
      openTickets,
      inProgressTickets,
      resolvedTickets,
      ticketResolutionRate,
      avgHelperRating,
    };
  }, [allUsers, allQuestions, seedQuestions.length, allSubmissions, helpTickets]);

  const atRiskLearners = useMemo(() => {
    const scoreByStudent = new Map<string, { sum: number; count: number }>();
    for (const s of allSubmissions) {
      const prev = scoreByStudent.get(s.studentId) || { sum: 0, count: 0 };
      prev.sum += s.finalScore10 || 0;
      prev.count += 1;
      scoreByStudent.set(s.studentId, prev);
    }

    return allUsers
      .filter((u) => u.personaMode === "student")
      .map((u) => {
        const sc = scoreByStudent.get(u.uid);
        const avg = sc && sc.count > 0 ? Number((sc.sum / sc.count).toFixed(2)) : null;
        const streakBroken = u.todayStreakStatus === "NOT_STREAK" && (u.streakDays || 0) <= 1;
        const lowScore = avg !== null && avg < 6.0;
        const riskReasons: string[] = [];
        if (lowScore) riskReasons.push(`Điểm TB ${avg}/10 (< 6.0)`);
        if (streakBroken) riskReasons.push("Nhịp học gián đoạn");
        return { user: u, avgScore: avg, submissionCount: sc?.count || 0, riskReasons };
      })
      .filter((item) => item.riskReasons.length > 0)
      .slice(0, 12);
  }, [allUsers, allSubmissions]);

  const coverageMatrix = useMemo(() => {
    const combined: MultipleChoiceQuestion[] = [...allQuestions, ...seedQuestions];
    const bySubject = new Map<
      string,
      {
        subjectId: string;
        total: number;
        mcq: number;
        tf: number;
        sa: number;
        nb: number;
        th: number;
        vd: number;
        vdc: number;
      }
    >();

    for (const q of combined) {
      const sid = q.subjectId || "math";
      const cur = bySubject.get(sid) || {
        subjectId: sid,
        total: 0,
        mcq: 0,
        tf: 0,
        sa: 0,
        nb: 0,
        th: 0,
        vd: 0,
        vdc: 0,
      };
      cur.total += 1;
      const fmt = q.format || "mcq";
      if (fmt === "true_false") cur.tf += 1;
      else if (fmt === "short_answer") cur.sa += 1;
      else cur.mcq += 1;

      if (q.difficulty === "nhan_biet") cur.nb += 1;
      else if (q.difficulty === "van_dung") cur.vd += 1;
      else if (q.difficulty === "van_dung_cao") cur.vdc += 1;
      else cur.th += 1;

      bySubject.set(sid, cur);
    }

    return Array.from(bySubject.values()).sort((a, b) => b.total - a.total);
  }, [allQuestions, seedQuestions]);

  const classroomRows = useMemo(
    () =>
      allClassrooms
        .filter((c) => yearFilter === "all" || c.academicYear === yearFilter)
        .map((c) => {
          const subs = allSubmissions.filter((s) => s.classroomId === c.id);
          const graded = subs.filter((s) => s.teacherReviewStatus === "graded").length;
          const pending = subs.filter((s) => s.teacherReviewStatus === "requested").length;
          const reports = allReports.filter((r) => r.classroomId === c.id).length;
          const avg =
            subs.length > 0
              ? Number((subs.reduce((a, b) => a + (b.finalScore10 || 0), 0) / subs.length).toFixed(2))
              : null;
          return {
            classroom: c,
            submissionsCount: subs.length,
            gradedCount: graded,
            pendingCount: pending,
            reportsCount: reports,
            avgScore: avg,
          };
        }),
    [allClassrooms, allSubmissions, allReports, yearFilter],
  );

  const academicYears = useMemo(() => {
    const s = new Set<string>();
    allClassrooms.forEach((c) => {
      if (c.academicYear) s.add(c.academicYear);
    });
    return Array.from(s).sort().reverse();
  }, [allClassrooms]);

  const pendingMembersCount = useMemo(
    () =>
      allUsers.filter(
        (u) => !adminUidSet.has(u.uid) && (u.accessStatus || "approved") === "pending",
      ).length,
    [allUsers, adminUidSet],
  );

  const filteredUsers = useMemo(() => {
    const kw = userSearch.trim().toLowerCase();
    return allUsers.filter((u) => {
      const isUserAdmin =
        adminUidSet.has(u.uid) || (u.uid === uid && isRootAdminEmail(email));
      if (roleFilter === "admin" && !isUserAdmin) return false;
      if (roleFilter !== "all" && roleFilter !== "admin" && u.personaMode !== roleFilter)
        return false;
      const st = u.accountStatus || "active";
      if (statusFilter !== "all" && st !== statusFilter) return false;
      const acc = (u.accessStatus || "approved") as MemberAccessStatus;
      if (accessFilter !== "all" && acc !== accessFilter) return false;
      const plan = (u.planTier || "free") as MemberPlanTier;
      if (planFilter !== "all" && plan !== planFilter) return false;
      if (kw) {
        const hay = `${u.displayName} ${u.uid} ${u.email || ""} ${u.schoolName || ""} ${
          adminEmailByUid.get(u.uid) || ""
        }`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [
    allUsers,
    adminUidSet,
    adminEmailByUid,
    uid,
    email,
    userSearch,
    roleFilter,
    statusFilter,
    accessFilter,
    planFilter,
  ]);

  const filteredTickets = useMemo(
    () =>
      helpTickets
        .filter((t) => ticketStatusFilter === "all" || t.status === ticketStatusFilter)
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)),
    [helpTickets, ticketStatusFilter],
  );

  const filteredQuestions = useMemo(() => {
    const kw = questionSearch.trim().toLowerCase();
    return allQuestions
      .filter((q) => questionStatusFilter === "all" || q.approvalStatus === questionStatusFilter)
      .filter((q) => {
        if (!kw) return true;
        return `${q.content} ${q.topic || ""} ${q.questionCategory || ""} ${q.authorName}`
          .toLowerCase()
          .includes(kw);
      })
      .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  }, [allQuestions, questionStatusFilter, questionSearch]);

  const sortedAuditLogs = useMemo(
    () => [...auditLogs].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    [auditLogs],
  );

  const handleRoleChange = async (user: UserProfileDoc, nextRole: PersonaMode) => {
    if (!actor || user.personaMode === nextRole) return;
    setBusyId(user.uid);
    setNotice(null);
    try {
      await adminUpdateUserGovernance({
        targetUid: user.uid,
        targetName: user.displayName,
        personaMode: nextRole,
        actor,
      });
      setNotice({
        type: "ok",
        text: `Đã chuyển vai trò "${user.displayName}" sang ${ADMIN_PERSONA_LABELS[nextRole]}.`,
      });
    } catch (err) {
      setNotice({ type: "err", text: err instanceof Error ? err.message : "Lỗi phân quyền." });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAccountStatus = async (user: UserProfileDoc) => {
    if (!actor) return;
    if (user.uid === uid) {
      setNotice({ type: "err", text: "Không thể tự tạm khóa tài khoản đang đăng nhập." });
      return;
    }
    const nextStatus = (user.accountStatus || "active") === "active" ? "suspended" : "active";
    setBusyId(user.uid);
    setNotice(null);
    try {
      await adminUpdateUserGovernance({
        targetUid: user.uid,
        targetName: user.displayName,
        accountStatus: nextStatus,
        actor,
      });
      setNotice({
        type: "ok",
        text:
          nextStatus === "suspended"
            ? `Đã tạm khóa quyền thao tác của "${user.displayName}".`
            : `Đã kích hoạt lại tài khoản "${user.displayName}".`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể cập nhật trạng thái.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAdminGrant = async (user: UserProfileDoc, currentlyAdmin: boolean) => {
    if (!actor) return;
    const targetEmail =
      adminEmailByUid.get(user.uid) ||
      (user.uid === uid && email ? email : `${user.uid}@toankhaisang.app`);
    setBusyId(`adm-${user.uid}`);
    setNotice(null);
    try {
      await adminSetAdminRole({
        targetUid: user.uid,
        targetDisplayName: user.displayName,
        targetEmail,
        grant: !currentlyAdmin,
        actor,
      });
      setNotice({
        type: "ok",
        text: !currentlyAdmin
          ? `Đã cấp quyền Quản trị viên cho "${user.displayName}".`
          : `Đã thu hồi quyền Quản trị viên của "${user.displayName}".`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể thay đổi quyền Admin.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewMemberAccess = async (
    user: UserProfileDoc,
    patch: {
      accessStatus?: MemberAccessStatus;
      planTier?: MemberPlanTier;
      identityStatus?: IdentityVerificationStatus;
      personaMode?: PersonaMode;
    },
    successMsg: string,
  ) => {
    if (!actor) return;
    setBusyId(user.uid);
    setNotice(null);
    try {
      await adminReviewMemberAccess({
        targetUid: user.uid,
        targetName: user.displayName,
        accessStatus: patch.accessStatus,
        planTier: patch.planTier,
        identityStatus: patch.identityStatus,
        personaMode: patch.personaMode,
        actor,
      });
      await adminReviewMemberAccessEdge({
        targetUid: user.uid,
        targetName: user.displayName,
        targetEmail: user.email || adminEmailByUid.get(user.uid),
        accessStatus: patch.accessStatus,
        planTier: patch.planTier,
        identityStatus: patch.identityStatus,
        personaMode: patch.personaMode === "volunteer" ? "volunteer" : patch.personaMode,
      });
      setNotice({ type: "ok", text: successMsg });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể cập nhật quyền thành viên.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEvidenceModal = async (user: UserProfileDoc) => {
    setInspectEvidence({ user, contact: null, loading: true });
    try {
      const contact = await getPrivateContact(user.uid);
      setInspectEvidence({ user, contact, loading: false });
    } catch {
      setInspectEvidence({ user, contact: null, loading: false });
    }
  };

  const handleSaveEntitlementConfig = async (nextConfig: FeatureEntitlementConfig) => {
    if (!actor) return;
    setSavingEntitlements(true);
    setNotice(null);
    try {
      const savedFs = await saveFeatureEntitlementsConfig(nextConfig, actor);
      await saveFeatureEntitlementConfigEdge(savedFs);
      setEntitlementDraft(normalizeFeatureEntitlementConfig(savedFs));
      setNotice({
        type: "ok",
        text: "Đã lưu & đồng bộ cấu hình Miễn phí / Đóng phí lên Firestore & Cloudflare Edge.",
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể lưu cấu hình tính năng.",
      });
    } finally {
      setSavingEntitlements(false);
    }
  };

  const handleReviewQuestion = async (q: CanonicalQuestionDoc, nextStatus: "approved" | "draft") => {
    if (!actor) return;
    setBusyId(q.id);
    setNotice(null);
    try {
      await adminUpdateQuestionApproval({ questionId: q.id, approvalStatus: nextStatus, actor });
      setNotice({
        type: "ok",
        text:
          nextStatus === "approved"
            ? `Đã phê duyệt câu hỏi #${q.id} vào Kho Chuẩn.`
            : `Đã đưa câu hỏi #${q.id} về trạng thái Bản nháp.`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Lỗi kiểm định câu hỏi.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteQuestion = async (q: CanonicalQuestionDoc) => {
    if (!actor) return;
    setBusyId(q.id);
    setNotice(null);
    try {
      await adminDeleteQuestionFromBank({ questionId: q.id, actor });
      setConfirmDeleteQId(null);
      setNotice({ type: "ok", text: `Đã xóa câu hỏi #${q.id} khỏi Kho Cloud.` });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể xóa câu hỏi.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTriageTicket = async (
    ticket: PeerHelpTicketDoc,
    nextStatus: "open" | "in_progress" | "resolved",
  ) => {
    if (!actor) return;
    const chosenHelperId = reassignHelperByTicket[ticket.id];
    const chosenHelper = mentorCandidates.find((m) => m.uid === chosenHelperId);

    setBusyId(ticket.id);
    setNotice(null);
    try {
      await adminTriageHelpTicket({
        ticketId: ticket.id,
        status: nextStatus,
        assignedHelperId:
          chosenHelper?.uid ?? (nextStatus === "open" ? "" : ticket.assignedHelperId),
        assignedHelperName:
          chosenHelper?.displayName ?? (nextStatus === "open" ? "" : ticket.assignedHelperName),
        helpfulRating: nextStatus === "resolved" ? ticket.helpfulRating || 5 : undefined,
        actor,
      });
      setNotice({
        type: "ok",
        text: `Đã điều phối phiếu #${ticket.id} sang trạng thái "${nextStatus}".`,
      });
    } catch (err) {
      setNotice({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể điều phối phiếu.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handlePrintExecutiveReport = async () => {
    setShowExecPrintModal(true);
    if (actor) {
      await logAdminAction({
        actor,
        actionType: "report_export",
        targetType: "system",
        targetId: "executive-pdf",
        summary: `Mở Báo cáo Điều hành PDF tổng hợp (${metrics.totalUsers} users, ${classroomRows.length} lớp)`,
      }).catch(() => {});
    }
  };

  const handleExportUsersCsv = async () => {
    downloadCsvFile(
      `toankhaisang-nhan-su-${new Date().toISOString().slice(0, 10)}.csv`,
      ["UID", "Họ tên", "Vai trò", "Quản trị viên", "Trạng thái", "Sao", "XP", "Mentor XP", "Lượt hỗ trợ", "Streak"],
      allUsers.map((u) => [
        u.uid,
        u.displayName,
        ADMIN_PERSONA_LABELS[u.personaMode] || u.personaMode,
        adminUidSet.has(u.uid) || (u.uid === uid && isRootAdminEmail(email)) ? "Admin" : "Không",
        u.accountStatus || "active",
        u.stars || 0,
        u.xp || 0,
        u.mentorXp || 0,
        u.helpedCount || 0,
        u.streakDays || 0,
      ]),
    );
    if (actor) {
      await logAdminAction({
        actor,
        actionType: "report_export",
        targetType: "system",
        targetId: "users-csv",
        summary: `Xuất CSV danh sách nhân sự & phân quyền (${allUsers.length} hồ sơ)`,
      }).catch(() => {});
    }
  };

  const handleExportClassroomsCsv = async () => {
    downloadCsvFile(
      `toankhaisang-lop-hoc-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Mã lớp", "Tên lớp", "Năm học", "Học kỳ", "Khối", "Giáo viên", "Sĩ số", "Bài nộp", "Đã chấm", "Chờ chấm", "Điểm TB", "Báo cáo PH"],
      classroomRows.map((r) => [
        r.classroom.code,
        r.classroom.name,
        r.classroom.academicYear,
        r.classroom.semester,
        r.classroom.grade,
        r.classroom.teacherName,
        r.classroom.memberCount,
        r.submissionsCount,
        r.gradedCount,
        r.pendingCount,
        r.avgScore ?? "",
        r.reportsCount,
      ]),
    );
    if (actor) {
      await logAdminAction({
        actor,
        actionType: "report_export",
        targetType: "system",
        targetId: "classrooms-csv",
        summary: `Xuất CSV hiệu suất lớp học (${classroomRows.length} lớp)`,
      }).catch(() => {});
    }
  };

  return {
    busyId,
    allUsers,
    allAdmins,
    allClassrooms,
    allQuestions,
    adminUidSet,
    adminEmailByUid,
    mentorCandidates,
    metrics,
    atRiskLearners,
    coverageMatrix,
    classroomRows,
    academicYears,
    pendingMembersCount,
    filteredUsers,
    filteredTickets,
    filteredQuestions,
    sortedAuditLogs,
    userSearch,
    setUserSearch,
    roleFilter,
    setRoleFilter,
    statusFilter,
    setStatusFilter,
    accessFilter,
    setAccessFilter,
    planFilter,
    setPlanFilter,
    inspectEvidence,
    setInspectEvidence,
    entitlementDraft,
    setEntitlementDraft,
    savingEntitlements,
    triageSubTab,
    setTriageSubTab,
    ticketStatusFilter,
    setTicketStatusFilter,
    reassignHelperByTicket,
    setReassignHelperByTicket,
    questionStatusFilter,
    setQuestionStatusFilter,
    questionSearch,
    setQuestionSearch,
    confirmDeleteQId,
    setConfirmDeleteQId,
    yearFilter,
    setYearFilter,
    showExecPrintModal,
    setShowExecPrintModal,
    handleRoleChange,
    handleToggleAccountStatus,
    handleToggleAdminGrant,
    handleReviewMemberAccess,
    handleOpenEvidenceModal,
    handleSaveEntitlementConfig,
    handleReviewQuestion,
    handleDeleteQuestion,
    handleTriageTicket,
    handlePrintExecutiveReport,
    handleExportUsersCsv,
    handleExportClassroomsCsv,
  };
}
