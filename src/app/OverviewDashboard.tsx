import React from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  HeartHandshake,
  Wand2,
} from "lucide-react";
import { MathHubHeroBento } from "../components/home/MathHubHeroBento";
import { PersonalizedProgressDashboard } from "../components/PersonalizedProgressDashboard";
import type { ThemeMode } from "../components/ThemeAndPwaControls";
import type { FeatureEntitlementConfig } from "../core/feature-entitlements";
import type {
  CanonicalQuestionDoc,
  ClassroomDoc,
  EnrolledClassRefDoc,
  ExamSubmissionDoc,
  MultipleChoiceQuestion,
  PeerHelpTicketDoc,
  PersistedUserDatabase,
  PersonaMode,
  PersonalVaultItemDoc,
  UserProfileDoc,
} from "../modules/vinatest/vinatest-types";
import type { MainTab } from "./navigationConfig";
import { TeacherOverviewSection } from "./TeacherOverviewSection";

interface OverviewDashboardProps {
  uid: string | null;
  displayName: string;
  email: string | null;
  isAdmin: boolean;
  activePersona: PersonaMode;
  userProfile: UserProfileDoc | null;
  featureConfig: FeatureEntitlementConfig;
  userDb: Partial<PersistedUserDatabase> | null;
  submissions: ExamSubmissionDoc[];
  vaultItems: PersonalVaultItemDoc[];
  canonicalQuestions: CanonicalQuestionDoc[];
  teacherClassrooms: ClassroomDoc[];
  enrolledClassRefs: EnrolledClassRefDoc[];
  helpTickets: PeerHelpTicketDoc[];
  dueVaultItems: PersonalVaultItemDoc[];
  summaryStars: number;
  summaryXp: number;
  summaryStreak: number;
  summaryGoalScore: number;
  dailyGoalTarget: number;
  todayQuestionsDone: number;
  dailyProgressPct: number;
  teacherQuickQuery: string;
  setTeacherQuickQuery: (val: string) => void;
  teacherQuickSearchRef: React.RefObject<HTMLInputElement | null>;
  theme: ThemeMode;
  localQuestionPool: MultipleChoiceQuestion[];
  onTogglePaperMode: () => void;
  onLaunchDemoExam: () => void;
  onLaunchPractice5: () => void;
  onLaunchDueSpacedRepetition: () => void;
  onStartZpd15mDrill?: (title: string, questions: MultipleChoiceQuestion[]) => void;
  onSetActiveTab: (tab: MainTab) => void;
  onOpenRegistration: () => void;
  onOpenStudioMode: (mode: "exam_bank" | "lesson_5512" | "standard_library") => void;
  onOpenClassroomSubTab: (
    subTab: "submissions" | "gradebook_reports" | "live_workspace",
  ) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  uid,
  displayName,
  email,
  isAdmin,
  activePersona,
  userProfile,
  featureConfig,
  userDb,
  submissions,
  vaultItems,
  canonicalQuestions,
  teacherClassrooms,
  enrolledClassRefs,
  helpTickets,
  dueVaultItems,
  summaryStars,
  summaryXp,
  summaryStreak,
  summaryGoalScore,
  dailyGoalTarget,
  todayQuestionsDone,
  dailyProgressPct,
  teacherQuickQuery,
  setTeacherQuickQuery,
  teacherQuickSearchRef,
  theme,
  localQuestionPool,
  onTogglePaperMode,
  onLaunchDemoExam,
  onLaunchPractice5,
  onLaunchDueSpacedRepetition: _onLaunchDueSpacedRepetition,
  onStartZpd15mDrill,
  onSetActiveTab,
  onOpenRegistration,
  onOpenStudioMode,
  onOpenClassroomSubTab,
}) => {
  const openHelpTickets = helpTickets.filter((t) => t.status === "open");
  const myClaimedTickets = helpTickets.filter(
    (t) => t.status === "in_progress" && t.assignedHelperId === uid,
  );
  const pendingSubmissions = submissions.filter((s) => s.teacherReviewStatus !== "graded");
  const approvedBankCount = canonicalQuestions.filter(
    (q) => q.approvalStatus === "approved",
  ).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 pt-6">
      {activePersona === "student" && (
        <MathHubHeroBento
          uid={uid}
          displayName={displayName}
          theme={theme}
          summaryStars={summaryStars}
          summaryXp={summaryXp}
          summaryStreak={summaryStreak}
          summaryGoalScore={summaryGoalScore}
          dailyGoalTarget={dailyGoalTarget}
          todayQuestionsDone={todayQuestionsDone}
          dailyProgressPct={dailyProgressPct}
          enrolledClassCount={enrolledClassRefs.length}
          history={Array.isArray(userDb?.history) ? userDb.history : []}
          vaultItems={vaultItems}
          localQuestionPool={localQuestionPool}
          onTogglePaperMode={onTogglePaperMode}
          onLaunchDemoExam={onLaunchDemoExam}
          onStartZpd15mDrill={onStartZpd15mDrill}
          onOpenCatalog={() => onSetActiveTab("arena")}
          onOpenClassrooms={() => onSetActiveTab("classrooms")}
        />
      )}

      {activePersona === "volunteer" && (
        <section className="rounded-3xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-5">
          <div className="grid gap-6 md:grid-cols-12 items-center">
            <div className="md:col-span-7 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                Trực chiến Hỗ trợ Đồng đẳng · Chế độ Tình nguyện viên
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight text-balance">
                Chào {displayName}, đang có {openHelpTickets.length} câu hỏi cần bạn gỡ rối
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sử dụng gợi ý Socratic 3 bước và bộ gõ LaTeX nhanh để dẫn dắt các bạn học sinh tự tìm ra đáp án thay vì chép lời giải sẵn.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onSetActiveTab("vault_help")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <HeartHandshake className="h-4 w-4" />
                  <span>Mở Hàng đợi Trợ giúp ({openHelpTickets.length})</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSetActiveTab("arena")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  <span>Tra cứu Kho 2.067 Đề</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40 p-4">
                <div className="text-xs font-bold text-slate-600 dark:text-slate-300">Đang chờ nhận</div>
                <div className="mt-1 text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                  {openHelpTickets.length} phiếu
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Bạn đang kèm</div>
                <div className="mt-1 text-2xl font-extrabold text-blue-700 dark:text-blue-400 font-mono tabular-nums">
                  {myClaimedTickets.length} phiếu
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">Học sinh đã giúp</div>
                <div className="mt-1 text-2xl font-extrabold text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                  {userProfile?.helpedCount || 0} lượt
                </div>
              </div>
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/40 p-4">
                <div className="text-xs font-bold text-amber-800 dark:text-amber-300">Mentor XP</div>
                <div className="mt-1 flex items-center gap-1 text-2xl font-extrabold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                  <Award className="h-5 w-5" />
                  {userProfile?.mentorXp || 0}
                </div>
              </div>
            </div>
          </div>

          {openHelpTickets.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4 space-y-2">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-300">
                Phiếu mới nhất đang chờ hỗ trợ:
              </div>
              <div className="grid gap-2 md:grid-cols-3">
                {openHelpTickets.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSetActiveTab("vault_help")}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-left hover:border-emerald-400 cursor-pointer space-y-1"
                  >
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                      {t.requesterName} · {t.subjectId}
                    </div>
                    <div className="line-clamp-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {t.questionContent}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {activePersona === "teacher" && (
        <TeacherOverviewSection
          displayName={displayName}
          teacherClassrooms={teacherClassrooms}
          pendingSubmissionsCount={pendingSubmissions.length}
          approvedBankCount={approvedBankCount}
          teacherQuickQuery={teacherQuickQuery}
          setTeacherQuickQuery={setTeacherQuickQuery}
          teacherQuickSearchRef={teacherQuickSearchRef}
          onOpenStudioMode={onOpenStudioMode}
          onOpenClassroomSubTab={onOpenClassroomSubTab}
          onSetActiveTab={onSetActiveTab}
        />
      )}

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onSetActiveTab("vnedu_parent")}
          className="rounded-2xl border border-cyan-200 dark:border-cyan-800 bg-white dark:bg-slate-900 p-5 text-left hover:border-cyan-500 transition space-y-2 cursor-pointer"
        >
          <BookOpen className="h-5 w-5 text-cyan-600" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Sổ Liên Lạc K-12 &amp; Lớp Live
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Bảng điểm TT27/TT22, Mầm non, Google Meet / Zoom Live, Zero-OTP QR và VietQR.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab("studio")}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-left hover:border-indigo-400 transition space-y-2 cursor-pointer"
        >
          <Wand2 className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Biên Soạn Đề &amp; Kho Đáp Án Chuẩn
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Biến đổi tham số, phối trộn liên chủ đề, xem trước đề 3 phần chuẩn BGD và phê duyệt đáp án chuẩn cho AI chấm bài.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab("classrooms")}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-left hover:border-blue-400 transition space-y-2 cursor-pointer"
        >
          <CheckCircle2 className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Lớp Học 2 Chiều &amp; Báo Cáo Phụ Huynh
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Tổ chức lớp theo Năm học / Học kỳ, chấm bài liên hoàn và gửi báo cáo kèm phản hồi 1 chạm từ Phụ huynh.
          </p>
        </button>
        <button
          type="button"
          onClick={() => onSetActiveTab("vault_help")}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-left hover:border-emerald-400 transition space-y-2 cursor-pointer"
        >
          <HeartHandshake className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Thư Viện Ôn Tập &amp; Kèm Cặp Đồng Đẳng
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Tự lưu câu hỏi ôn theo chu kỳ giãn cách 1·3·7·14·30 ngày và nhận gợi ý từng bước từ bạn giỏi, TNV hoặc thầy cô.
          </p>
        </button>
      </section>

      <PersonalizedProgressDashboard
        uid={uid}
        displayName={displayName}
        email={email}
        isAdmin={isAdmin}
        activePersona={activePersona}
        userProfile={userProfile}
        featureConfig={featureConfig}
        userDb={userDb}
        submissions={submissions}
        vaultItems={vaultItems}
        canonicalQuestions={canonicalQuestions}
        teacherClassrooms={teacherClassrooms}
        onLaunchPractice5={onLaunchPractice5}
        onStartZpd15mDrill={onStartZpd15mDrill}
        onNavigateTab={(tab) => onSetActiveTab(tab)}
        onOpenRegistration={onOpenRegistration}
      />
    </div>
  );
};
