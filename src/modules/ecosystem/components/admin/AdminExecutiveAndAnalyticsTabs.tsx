import React from "react";
import {
  AlertTriangle,
  Award,
  BookCheck,
  GraduationCap,
  HeartHandshake,
  Users,
} from "lucide-react";
import type { ClassroomDoc, UserProfileDoc } from "../../../vinatest/vinatest-types";
import { ADMIN_PERSONA_LABELS, ADMIN_SUBJECT_NAMES } from "../../hooks/useAdminGovernance";

interface AdminMetrics {
  totalUsers: number;
  studentCount: number;
  teacherCount: number;
  volunteerCount: number;
  suspendedCount: number;
  streakActive: number;
  streakFreeze: number;
  streakIdle: number;
  cloudApproved: number;
  cloudDraft: number;
  totalBankQuestions: number;
  totalSubs: number;
  gradedSubs: number;
  requestedSubs: number;
  aiGradedSubs: number;
  avgPlatformScore: number;
  openTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  ticketResolutionRate: number;
  avgHelperRating: number;
}

interface AdminExecutiveTabProps {
  metrics: AdminMetrics;
  classroomsCount: number;
  atRiskLearners: Array<{
    user: UserProfileDoc;
    avgScore: number | null;
    submissionCount: number;
    riskReasons: string[];
  }>;
  mentorCandidates: UserProfileDoc[];
}

export const AdminExecutiveTab: React.FC<AdminExecutiveTabProps> = ({
  metrics,
  classroomsCount,
  atRiskLearners,
  mentorCandidates,
}) => (
  <div className="space-y-5">
    <section className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
          <span>Hệ sinh thái Người dùng</span>
          <Users className="h-4 w-4 text-blue-600" />
        </div>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
          {metrics.totalUsers.toLocaleString("vi-VN")}
        </div>
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          {metrics.studentCount} HS · {metrics.teacherCount} GV · {metrics.volunteerCount} TNV
          {metrics.suspendedCount > 0 ? ` · ${metrics.suspendedCount} khóa` : ""}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
          <span>Ngân hàng Đáp án Chuẩn</span>
          <BookCheck className="h-4 w-4 text-emerald-600" />
        </div>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
          {metrics.totalBankQuestions.toLocaleString("vi-VN")} câu
        </div>
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          Cloud duyệt: {metrics.cloudApproved} · Chờ duyệt: {metrics.cloudDraft}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
          <span>Thông lượng Lớp &amp; Chấm bài</span>
          <GraduationCap className="h-4 w-4 text-indigo-600" />
        </div>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
          {classroomsCount} lớp · {metrics.avgPlatformScore}/10
        </div>
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          {metrics.totalSubs} bài nộp · {metrics.gradedSubs} chốt · {metrics.requestedSubs} chờ chấm
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
          <span>SLA Hỗ trợ Đồng đẳng</span>
          <HeartHandshake className="h-4 w-4 text-amber-600" />
        </div>
        <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
          {metrics.ticketResolutionRate}% xử lý
        </div>
        <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          {metrics.openTickets} mở · {metrics.inProgressTickets} đang kèm · ★ {metrics.avgHelperRating}/5
        </div>
      </div>
    </section>

    <section className="grid gap-4 lg:grid-cols-12">
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-slate-100">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>Cảnh báo Học sinh Cần Quan tâm (At-Risk Diagnostics)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Phát hiện sớm học sinh có điểm TB dưới 6.0 hoặc chuỗi học tập bị gián đoạn.
            </p>
          </div>
          <span className="font-mono text-xs font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
            {atRiskLearners.length} học sinh
          </span>
        </div>

        {atRiskLearners.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
            Hiện chưa ghi nhận học sinh nào nằm trong nhóm cảnh báo rủi ro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-bold">Học sinh</th>
                  <th className="py-2 px-3 font-bold">Streak</th>
                  <th className="py-2 px-3 font-bold">Bài nộp / TB</th>
                  <th className="py-2 pl-3 font-bold">Dấu hiệu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {atRiskLearners.map(({ user, avgScore, submissionCount, riskReasons }) => (
                  <tr key={user.uid}>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {user.displayName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">{user.uid}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {user.streakDays || 0}d · {user.todayStreakStatus || "NOT_STREAK"}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {submissionCount} bài · {avgScore !== null ? `${avgScore}/10` : "—"}
                    </td>
                    <td className="py-2.5 pl-3 text-amber-700 dark:text-amber-300 font-semibold">
                      {riskReasons.join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Sức khỏe Nhịp học Toàn hệ thống (Streak 3 trạng thái)
          </h2>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 p-2.5">
              <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">STREAK</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                {metrics.streakActive}
              </div>
            </div>
            <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/30 p-2.5">
              <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300">FREEZE</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-sky-700 dark:text-sky-300">
                {metrics.streakFreeze}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2.5">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400">NOT_STREAK</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-slate-700 dark:text-slate-300">
                {metrics.streakIdle}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-slate-100">
              <Award className="h-4 w-4 text-amber-600" />
              <span>Bảng Vinh Danh Cố Vấn &amp; Tình Nguyện Viên</span>
            </h2>
            <span className="font-mono text-[11px] font-bold text-slate-500">Top Mentor</span>
          </div>
          {mentorCandidates.length === 0 ? (
            <p className="text-xs text-slate-500">Chưa có cố vấn nào ghi nhận Mentor XP.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {mentorCandidates.slice(0, 5).map((m, idx) => (
                <div key={m.uid} className="flex items-center justify-between py-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-slate-400 mr-2">#{idx + 1}</span>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{m.displayName}</span>{" "}
                    <span className="text-[11px] text-slate-500">
                      · {ADMIN_PERSONA_LABELS[m.personaMode]}
                    </span>
                  </div>
                  <div className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                    {m.mentorXp || 0} XP · {m.helpedCount || 0} lượt
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  </div>
);

interface AdminAnalyticsTabProps {
  coverageMatrix: Array<{
    subjectId: string;
    total: number;
    mcq: number;
    tf: number;
    sa: number;
    nb: number;
    th: number;
    vd: number;
    vdc: number;
  }>;
  allClassroomsCount: number;
  academicYears: string[];
  yearFilter: string;
  setYearFilter: (year: string) => void;
  classroomRows: Array<{
    classroom: ClassroomDoc;
    submissionsCount: number;
    gradedCount: number;
    pendingCount: number;
    reportsCount: number;
    avgScore: number | null;
  }>;
}

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({
  coverageMatrix,
  allClassroomsCount,
  academicYears,
  yearFilter,
  setYearFilter,
  classroomRows,
}) => (
  <div className="space-y-5">
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Ma trận Phủ sóng Kho Câu hỏi theo Môn, Cấu trúc 3 Phần &amp; Thang Bloom
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Phân tích độ cân bằng học liệu (Kho chuẩn gốc + Ngân hàng Cloud) để định hướng giáo viên bổ sung câu hỏi ở các vùng còn mỏng.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-3 font-bold">Môn học</th>
              <th className="py-2 px-2 font-bold text-right">Tổng</th>
              <th className="py-2 px-2 font-bold text-right">Phần I (MCQ)</th>
              <th className="py-2 px-2 font-bold text-right">Phần II (Đ/S)</th>
              <th className="py-2 px-2 font-bold text-right">Phần III (Ngắn)</th>
              <th className="py-2 px-2 font-bold text-right">Nhận biết</th>
              <th className="py-2 px-2 font-bold text-right">Thông hiểu</th>
              <th className="py-2 px-2 font-bold text-right">Vận dụng</th>
              <th className="py-2 pl-2 font-bold text-right">VDC</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
            {coverageMatrix.map((row) => (
              <tr key={row.subjectId}>
                <td className="py-2.5 pr-3 font-sans font-bold text-slate-900 dark:text-slate-100">
                  {ADMIN_SUBJECT_NAMES[row.subjectId] || row.subjectId}
                </td>
                <td className="py-2.5 px-2 text-right font-extrabold text-blue-700 dark:text-blue-400">
                  {row.total}
                </td>
                <td className="py-2.5 px-2 text-right">{row.mcq}</td>
                <td className="py-2.5 px-2 text-right">{row.tf}</td>
                <td className="py-2.5 px-2 text-right">{row.sa}</td>
                <td className="py-2.5 px-2 text-right">{row.nb}</td>
                <td className="py-2.5 px-2 text-right">{row.th}</td>
                <td className="py-2.5 px-2 text-right">{row.vd}</td>
                <td className="py-2.5 pl-2 text-right font-bold text-indigo-700 dark:text-indigo-300">
                  {row.vdc}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Hiệu suất Vận hành Lớp học &amp; Tương tác Phụ huynh
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Theo dõi sĩ số, tiến độ chấm bài của giáo viên và số phiếu báo cáo phụ huynh đã gửi theo từng năm học.
          </p>
        </div>
        <select
          value={yearFilter}
          onChange={(e) => setYearFilter(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Mọi năm học ({allClassroomsCount} lớp)</option>
          {academicYears.map((y) => (
            <option key={y} value={y}>
              Năm học {y}
            </option>
          ))}
        </select>
      </div>

      {classroomRows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
          Chưa có lớp học Cloud nào được khởi tạo.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-bold">Lớp học</th>
                <th className="py-2 px-3 font-bold">Năm học · HK</th>
                <th className="py-2 px-3 font-bold">Giáo viên</th>
                <th className="py-2 px-2 font-bold text-right">Sĩ số</th>
                <th className="py-2 px-2 font-bold text-right">Bài nộp</th>
                <th className="py-2 px-2 font-bold text-right">Đã chấm / Chờ</th>
                <th className="py-2 px-2 font-bold text-right">Điểm TB</th>
                <th className="py-2 pl-2 font-bold text-right">Phiếu PH</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {classroomRows.map((r) => (
                <tr key={r.classroom.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{r.classroom.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      Mã: {r.classroom.code} · Khối {r.classroom.grade}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300">
                    {r.classroom.academicYear} · {r.classroom.semester}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                    {r.classroom.teacherName}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.classroom.memberCount}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">{r.submissionsCount}</td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">{r.gradedCount}</span>
                    {" / "}
                    <span className="text-amber-700 dark:text-amber-400 font-bold">{r.pendingCount}</span>
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-extrabold tabular-nums text-blue-700 dark:text-blue-400">
                    {r.avgScore !== null ? `${r.avgScore}/10` : "—"}
                  </td>
                  <td className="py-2.5 pl-2 text-right font-mono tabular-nums">{r.reportsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </div>
);
