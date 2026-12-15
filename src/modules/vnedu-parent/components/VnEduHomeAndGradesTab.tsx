import React from "react";
import {
  BookOpen,
  Calendar,
  CreditCard,
  HeartPulse,
  MessageCircle,
} from "lucide-react";
import type {
  LinkedChildProfile,
  SchoolInboxMessage,
  SubjectGradeRecord,
} from "../vnedu-parent-types";
import type { VnEduPreschoolSubTab, VnEduScreenTab } from "../hooks/useVnEduPortal";

interface VnEduHomeDashboardTabProps {
  activeChild: LinkedChildProfile;
  childGrades: SubjectGradeRecord[];
  childMessages: SchoolInboxMessage[];
  setActiveTab: (tab: VnEduScreenTab) => void;
  setPreschoolSubTab: (sub: VnEduPreschoolSubTab) => void;
}

export const VnEduHomeDashboardTab: React.FC<VnEduHomeDashboardTabProps> = ({
  activeChild,
  childGrades,
  childMessages,
  setActiveTab,
  setPreschoolSubTab,
}) => (
  <div className="space-y-6">
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold">Tiện ích nổi bật cho Phụ huynh</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Đang xem: <strong>{activeChild.fullName}</strong> ({activeChild.className})
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
        {[
          {
            title: "Lịch học & Live",
            desc: "Meet / Zoom & Nghỉ phép",
            icon: Calendar,
            color:
              "bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800",
            onClick: () => setActiveTab("attendance_timetable"),
          },
          {
            title: "Tin nhắn đến",
            desc: `${activeChild.unreadMessagesCount} tin mới`,
            icon: MessageCircle,
            color:
              "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
            onClick: () => setActiveTab("messages_inbox"),
          },
          {
            title: activeChild.stage === "preschool" ? "Đón trả trẻ" : "Bảng điểm",
            desc:
              activeChild.stage === "preschool"
                ? "Đăng ký người đón"
                : `ĐTB: ${activeChild.overallGpa10}đ`,
            icon: BookOpen,
            color:
              "bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800",
            onClick: () =>
              activeChild.stage === "preschool"
                ? (setPreschoolSubTab("medicine_pickup"), setActiveTab("preschool_suite"))
                : setActiveTab("gradebook"),
          },
          {
            title: activeChild.stage === "preschool" ? "Sức khỏe & Thực đơn" : "Bán trú & BMI",
            desc: "Theo dõi WHO & 3 bữa",
            icon: HeartPulse,
            color:
              "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800",
            onClick: () => {
              setPreschoolSubTab(
                activeChild.stage === "preschool" ? "good_child" : "physical_growth",
              );
              setActiveTab("preschool_suite");
            },
          },
          {
            title: "Học phí VietQR",
            desc:
              activeChild.unpaidTuitionVnd > 0
                ? `${(activeChild.unpaidTuitionVnd / 1000).toLocaleString("vi-VN")}k chờ đóng`
                : "Đã hoàn tất",
            icon: CreditCard,
            color:
              "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800",
            onClick: () => setActiveTab("tuition_payment"),
          },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              type="button"
              onClick={item.onClick}
              className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-blue-500 bg-white dark:bg-slate-900 flex flex-col items-center text-center group cursor-pointer transition hover:-translate-y-0.5"
            >
              <div
                className={`w-12 h-12 rounded-2xl border ${item.color} flex items-center justify-center mb-2.5`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="font-extrabold text-xs sm:text-sm">{item.title}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
            </button>
          );
        })}
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-extrabold text-sm">Điểm số &amp; Đánh giá mới nhất</h4>
          <button
            type="button"
            onClick={() => setActiveTab("gradebook")}
            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Xem toàn bộ →
          </button>
        </div>
        <div className="space-y-2.5">
          {childGrades.slice(0, 3).map((g) => (
            <div
              key={g.id}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-extrabold text-xs sm:text-sm">{g.subjectName}</div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold">
                  {"★".repeat(g.starRating)} {g.ratingLabel}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {g.teacherComment}
                </p>
              </div>
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white font-black text-xs flex items-center justify-center shrink-0 font-mono tabular-nums">
                {g.averageScore}đ
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-extrabold text-sm">Thông báo OTT / SMS mới nhất</h4>
          <button
            type="button"
            onClick={() => setActiveTab("messages_inbox")}
            className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
          >
            Tất cả tin nhắn →
          </button>
        </div>
        <div className="space-y-2.5">
          {childMessages.slice(0, 3).map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-extrabold text-blue-700 dark:text-blue-400">
                  {m.senderName}
                </span>
                <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 font-bold font-mono tabular-nums">
                  {m.channel} · {m.timeLabel}
                </span>
              </div>
              <div className="text-xs font-bold">{m.title}</div>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{m.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface VnEduGradebookTabProps {
  activeChild: LinkedChildProfile;
  gradingStandard: string;
  selectedSemester: "HK1" | "HK2" | "CA_NAM";
  setSelectedSemester: (s: "HK1" | "HK2" | "CA_NAM") => void;
  showSemesterRetrospectiveModal: boolean;
  setShowSemesterRetrospectiveModal: React.Dispatch<React.SetStateAction<boolean>>;
  childGrades: SubjectGradeRecord[];
  showToast: (msg: string) => void;
  onOpenPracticeExamForChild?: (params: {
    child: LinkedChildProfile;
    examId?: string;
    weakSkill?: string;
  }) => void;
}

export const VnEduGradebookTab: React.FC<VnEduGradebookTabProps> = ({
  activeChild,
  gradingStandard,
  selectedSemester,
  setSelectedSemester,
  showSemesterRetrospectiveModal,
  setShowSemesterRetrospectiveModal,
  childGrades,
  showToast,
  onOpenPracticeExamForChild,
}) => (
  <div className="space-y-5">
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-extrabold text-blue-900 dark:text-blue-200">
          {activeChild.className} ({activeChild.schoolYear}) ·{" "}
          {gradingStandard === "tt27_competency"
            ? "Chuẩn TT27 Tiểu học"
            : gradingStandard === "preschool_milestone"
              ? "Đánh giá Mầm non"
              : "Chuẩn TT22 THCS/THPT"}
        </div>
        <select
          value={selectedSemester}
          onChange={(e) => setSelectedSemester(e.target.value as "HK1" | "HK2" | "CA_NAM")}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold"
        >
          <option value="HK1">Học kỳ 1</option>
          <option value="HK2">Học kỳ 2</option>
          <option value="CA_NAM">Cả năm</option>
        </select>
      </div>

      <button
        type="button"
        onClick={() => setShowSemesterRetrospectiveModal((p) => !p)}
        className="min-h-[40px] px-4 py-2 rounded-xl border-2 border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs font-extrabold cursor-pointer"
      >
        Nhìn lại học kỳ 1
      </button>
    </div>

    {showSemesterRetrospectiveModal && (
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black">
              TỔNG KẾT HỌC KỲ 1
            </span>
            <h3 className="text-xl font-black mt-1">
              Hành trình học tập của {activeChild.fullName} ({activeChild.className})
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowSemesterRetrospectiveModal(false)}
            className="text-white/80 hover:text-white text-sm font-bold cursor-pointer"
          >
            Đóng ✕
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="p-3.5 rounded-xl bg-white/10">
            <div className="text-xs text-blue-200">Điểm TB Học kỳ</div>
            <div className="text-2xl font-black text-amber-300 font-mono tabular-nums">
              {activeChild.overallGpa10.toFixed(2)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/10">
            <div className="text-xs text-blue-200">Tỷ lệ Chuyên cần</div>
            <div className="text-2xl font-black text-emerald-300 font-mono tabular-nums">
              {activeChild.attendanceRatePct}%
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/10">
            <div className="text-xs text-blue-200">Danh hiệu</div>
            <div className="text-base font-black text-white mt-1">{activeChild.conductTitle}</div>
          </div>
          <div className="p-3.5 rounded-xl bg-white/10">
            <div className="text-xs text-blue-200">Môn dẫn đầu</div>
            <div className="text-base font-black text-white mt-1">Toán học &amp; Tiếng Anh</div>
          </div>
        </div>
      </div>
    )}

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {childGrades.map((g) => (
        <div
          key={g.id}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col justify-between"
        >
          <div>
            <div className="bg-emerald-600 text-white px-4 py-2.5 flex items-center justify-between">
              <span className="font-extrabold text-sm">{g.subjectName}</span>
              <span className="text-xs bg-white/20 px-2.5 py-0.5 rounded-full font-bold">
                GV: {g.teacherName}
              </span>
            </div>

            <div className="p-4 flex items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                  <span className="text-amber-500">{"★".repeat(g.starRating)}</span>
                  <span>{g.ratingLabel}</span>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 space-y-0.5 pt-1 font-mono tabular-nums">
                  <div>
                    • Thường xuyên:{" "}
                    <strong>{g.regularScores.map((s) => `${s}đ`).join(" ; ")}</strong>
                  </div>
                  <div>
                    • Giữa kỳ: <strong>{g.midtermScore ?? "—"}đ</strong> · Cuối kỳ:{" "}
                    <strong>{g.finalScore ?? "—"}đ</strong>
                  </div>
                </div>
              </div>

              <div className="w-16 h-16 rounded-full border-4 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 flex flex-col items-center justify-center shrink-0">
                <span className="text-lg font-black leading-none font-mono tabular-nums">
                  {g.averageScore}đ
                </span>
                <span className="text-[10px] font-bold">ĐTBm</span>
              </div>
            </div>
          </div>

          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <strong>Nhận xét:</strong> &ldquo;{g.teacherComment}&rdquo;
            </div>

            {g.weakMicroSkills && g.weakMicroSkills.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 dark:border-slate-700">
                <div className="text-[11px] text-rose-700 dark:text-rose-400 font-semibold">
                  Cần ôn thêm: <strong>{g.weakMicroSkills.join(", ")}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenPracticeExamForChild?.({
                      child: activeChild,
                      examId: g.recommendedPracticeExamId,
                      weakSkill: g.weakMicroSkills?.[0],
                    });
                    showToast(
                      `Đã mở bài tập bổ trợ "${g.weakMicroSkills?.[0]}" cho ${activeChild.fullName}!`,
                    );
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  ⚡ Cho con luyện bù ngay
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
);
