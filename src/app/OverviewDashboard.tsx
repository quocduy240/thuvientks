import React from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  HeartHandshake,
  Repeat,
  Trophy,
  Users,
  Wand2,
} from "lucide-react";
import { PersonalizedProgressDashboard } from "../components/PersonalizedProgressDashboard";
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
  onLaunchPractice5,
  onLaunchDueSpacedRepetition,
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
        <section className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 md:p-7">
          <div className="grid gap-6 md:grid-cols-12 items-center">
            <div className="md:col-span-7 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                Hôm nay em làm gì? · Mục tiêu {summaryGoalScore}/10
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100 leading-tight text-balance">
                Chào {displayName}, chỉ 10 phút mỗi ngày để giữ nhịp học
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Hoàn thành {dailyGoalTarget} câu trọng tâm hôm nay để giữ chuỗi{" "}
                <strong>{summaryStreak} ngày</strong> và củng cố chắc các dạng toán thường gặp.
              </p>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-700 dark:text-slate-300">Tiến độ hôm nay</span>
                  <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400">
                    {todayQuestionsDone}/{dailyGoalTarget} câu ({dailyProgressPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${Math.max(8, dailyProgressPct)}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onLaunchPractice5}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  <span>Luyện 5 câu ngay</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSetActiveTab("arena")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  <span>Mở Kho 2.067 Đề</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSetActiveTab("classrooms")}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  <Users className="h-4 w-4 text-emerald-600" />
                  <span>Lớp học ({enrolledClassRefs.length})</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-5 space-y-3">
              <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-900 dark:text-indigo-200">
                    <Repeat className="h-4 w-4 text-indigo-600" />
                    <span>Ôn tập giãn cách đến hạn</span>
                  </span>
                  <span className="font-mono text-xs font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                    {dueVaultItems.length} câu
                  </span>
                </div>
                {dueVaultItems.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Chưa có câu lỗi sai đến hạn hôm nay. Khi làm bài, bấm{" "}
                    <strong>Lưu vào Thư viện</strong> để hệ thống nhắc ôn theo chu kỳ 1 · 3 · 7 · 14 · 30 ngày.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {dueVaultItems.slice(0, 2).map((it) => (
                      <div
                        key={it.id}
                        className="truncate rounded-lg bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-800 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                      >
                        • {it.title}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={onLaunchDueSpacedRepetition}
                      className="w-full min-h-[40px] rounded-xl bg-indigo-700 py-2 text-xs font-extrabold text-white hover:bg-indigo-800 cursor-pointer"
                    >
                      Ôn ngay {dueVaultItems.length} câu đến hạn →
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Ví Sao</div>
                  <div className="mt-0.5 text-lg font-extrabold text-amber-600 font-mono tabular-nums">
                    {summaryStars}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Kinh nghiệm</div>
                  <div className="mt-0.5 text-lg font-extrabold text-indigo-700 dark:text-indigo-300 font-mono tabular-nums">
                    {summaryXp}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">Chuỗi ngày</div>
                  <div className="mt-0.5 text-lg font-extrabold text-orange-600 font-mono tabular-nums">
                    {summaryStreak}d
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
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
