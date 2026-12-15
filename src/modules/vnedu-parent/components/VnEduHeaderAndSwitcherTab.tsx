import React from "react";
import {
  Bell,
  Download,
  GraduationCap,
  QrCode,
  RefreshCw,
  Users,
  X,
} from "lucide-react";
import { exportVnEduParentDatabaseJson } from "../vnedu-parent-engine";
import type {
  LinkedChildProfile,
  SubjectGradeRecord,
  VnEduParentLocalDatabase,
} from "../vnedu-parent-types";
import type { VnEduScreenTab } from "../hooks/useVnEduPortal";

interface VnEduFloatingAiPopoverProps {
  activeChild: LinkedChildProfile;
  childGrades: SubjectGradeRecord[];
  onClose: () => void;
  onAssignPractice: () => void;
  onViewGrades: () => void;
}

export const VnEduFloatingAiPopover: React.FC<VnEduFloatingAiPopoverProps> = ({
  activeChild,
  childGrades,
  onClose,
  onAssignPractice,
  onViewGrades,
}) => (
  <div className="fixed right-4 bottom-36 md:bottom-20 z-40 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-blue-200 dark:border-blue-800 overflow-hidden print:hidden">
    <div className="bg-blue-700 text-white px-4 py-3 flex items-center justify-between">
      <div>
        <div className="text-xs font-extrabold">Tổng hợp Học tập &amp; Lộ trình Bù lỗ hổng</div>
        <div className="text-[10px] text-blue-100">
          {activeChild.fullName} ({activeChild.className})
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="text-white/80 hover:text-white p-1 cursor-pointer"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
    <div className="p-4 space-y-3 text-xs text-slate-700 dark:text-slate-300">
      <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-900 space-y-1">
        <p>
          • Chuyên cần:{" "}
          <strong className="font-mono tabular-nums">{activeChild.attendanceRatePct}%</strong>
        </p>
        <p>
          • Điểm trung bình:{" "}
          <strong className="font-mono tabular-nums">{activeChild.overallGpa10}/10</strong> (
          {activeChild.conductTitle})
        </p>
        <p>
          • Gợi ý trọng tâm: Ôn tập lại chủ đề{" "}
          <strong>{childGrades[0]?.weakMicroSkills?.[0] || "Cực trị & Ứng dụng"}</strong> trong 10
          phút.
        </p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onAssignPractice}
          className="flex-1 min-h-[40px] py-2 px-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
        >
          Giao con ôn tập ngay
        </button>
        <button
          type="button"
          onClick={onViewGrades}
          className="min-h-[40px] py-2 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-bold cursor-pointer"
        >
          Xem điểm
        </button>
      </div>
    </div>
  </div>
);

interface VnEduHeaderProps {
  displayName?: string | null;
  db: VnEduParentLocalDatabase;
  activeChild?: LinkedChildProfile;
  isPreschoolTheme: boolean;
  activeTab: VnEduScreenTab;
  setActiveTab: (tab: VnEduScreenTab) => void;
  childMessagesCount: number;
  onSyncWithAzota: () => void;
}

export const VnEduHeader: React.FC<VnEduHeaderProps> = ({
  displayName,
  db,
  activeChild,
  isPreschoolTheme,
  activeTab,
  setActiveTab,
  childMessagesCount,
  onSyncWithAzota,
}) => (
  <header
    className={`${
      isPreschoolTheme
        ? "bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 text-slate-950"
        : "bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white"
    } px-4 pt-4 pb-5 shadow-md print:hidden`}
  >
    <div className="max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-base shadow-sm ${
              isPreschoolTheme
                ? "bg-white text-amber-700"
                : "bg-white/15 text-white border border-white/25"
            }`}
          >
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold opacity-95">
              <span>Xin chào, {displayName || db.parentAccount.fullName}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                  isPreschoolTheme
                    ? "bg-amber-950/15 text-amber-950"
                    : "bg-emerald-400/20 text-emerald-100 border border-emerald-300/30"
                }`}
              >
                Xác thực Gmail / Mã QR (Zero-OTP)
              </span>
            </div>
            <h1 className="text-base sm:text-xl font-black tracking-tight">
              Sổ Liên Lạc Điện Tử K-12 &amp; Mầm Non · Toán Khai Sáng
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSyncWithAzota}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
              isPreschoolTheme
                ? "bg-white/90 hover:bg-white text-slate-900 shadow-xs"
                : "bg-white/15 hover:bg-white/25 text-white border border-white/20"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Đồng bộ Eureka LMS</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("messages_inbox")}
            aria-label="Hộp thư thông báo"
            className={`relative min-h-[40px] min-w-[40px] p-2.5 rounded-xl cursor-pointer flex items-center justify-center ${
              isPreschoolTheme
                ? "bg-white/90 text-slate-900"
                : "bg-white/15 text-white border border-white/20"
            }`}
          >
            <Bell className="h-4 w-4" />
            {activeChild && activeChild.unreadMessagesCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center font-mono tabular-nums">
                {activeChild.unreadMessagesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeChild && (
        <div className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-2xl p-4 shadow-lg border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-xs shrink-0 ${
                activeChild.cardTheme === "teal"
                  ? "bg-teal-600"
                  : activeChild.cardTheme === "purple"
                    ? "bg-purple-600"
                    : activeChild.cardTheme === "amber"
                      ? "bg-amber-600"
                      : "bg-blue-700"
              }`}
            >
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black">{activeChild.fullName}</h2>
                <span className="text-xs px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono font-bold border border-blue-200 dark:border-blue-800">
                  {activeChild.studentCode}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold">
                  {activeChild.conductTitle}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                <strong>{activeChild.className}</strong> ({activeChild.schoolYear}) ·{" "}
                {activeChild.schoolName} · GVCN: <strong>{activeChild.homeroomTeacherName}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right hidden md:block pr-3 border-r border-slate-200 dark:border-slate-700">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Điểm TB · Chuyên cần
              </div>
              <div className="text-sm font-black text-blue-700 dark:text-blue-400 font-mono tabular-nums">
                {activeChild.overallGpa10.toFixed(2)}đ · {activeChild.attendanceRatePct}%
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("multi_child_switcher")}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold shadow-xs cursor-pointer flex items-center gap-1.5"
            >
              <Users className="h-4 w-4" />
              <span>Chọn con ({db.children.length})</span>
            </button>
          </div>
        </div>
      )}

      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {[
          { id: "home_dashboard" as VnEduScreenTab, label: "Trang chủ" },
          { id: "multi_child_switcher" as VnEduScreenTab, label: `Hồ sơ con (${db.children.length})` },
          { id: "gradebook" as VnEduScreenTab, label: "Bảng điểm" },
          { id: "messages_inbox" as VnEduScreenTab, label: `Tin nhắn (${childMessagesCount})` },
          { id: "attendance_timetable" as VnEduScreenTab, label: "Lịch học & Lớp Live" },
          { id: "tuition_payment" as VnEduScreenTab, label: "Học phí VietQR" },
          { id: "preschool_suite" as VnEduScreenTab, label: "Bán trú & Mầm non" },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition cursor-pointer whitespace-nowrap ${
                active
                  ? "bg-slate-900 text-white shadow-sm"
                  : isPreschoolTheme
                    ? "bg-white/80 text-slate-900 hover:bg-white"
                    : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  </header>
);

interface VnEduChildSwitcherTabProps {
  db: VnEduParentLocalDatabase;
  activeChild?: LinkedChildProfile;
  linkMode: "qr_token" | "manual_code";
  setLinkMode: (m: "qr_token" | "manual_code") => void;
  qrInviteInput: string;
  setQrInviteInput: (v: string) => void;
  linkStudentCode: string;
  setLinkStudentCode: (v: string) => void;
  linkClassCode: string;
  setLinkClassCode: (v: string) => void;
  linkStudentName: string;
  setLinkStudentName: (v: string) => void;
  linkingBusy: boolean;
  onSwitchChild: (child: LinkedChildProfile) => void;
  onLinkByQrToken: () => void;
  onLinkChildByCode: () => void;
}

export const VnEduChildSwitcherTab: React.FC<VnEduChildSwitcherTabProps> = ({
  db,
  activeChild,
  linkMode,
  setLinkMode,
  qrInviteInput,
  setQrInviteInput,
  linkStudentCode,
  setLinkStudentCode,
  linkClassCode,
  setLinkClassCode,
  linkStudentName,
  setLinkStudentName,
  linkingBusy,
  onSwitchChild,
  onLinkByQrToken,
  onLinkChildByCode,
}) => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
      <div>
        <h2 className="text-lg font-extrabold">Chọn hồ sơ học sinh đang theo dõi</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hỗ trợ liên thông đầy đủ 4 cấp học: Mầm non, Tiểu học (TT27), THCS &amp; THPT (TT22).
        </p>
      </div>

      <div className="space-y-3">
        {db.children.map((child) => {
          const isSelected = child.id === activeChild?.id;
          const bgMap: Record<LinkedChildProfile["cardTheme"], string> = {
            teal: "from-teal-600 to-emerald-700",
            purple: "from-purple-600 to-indigo-700",
            amber: "from-amber-500 to-orange-600",
            blue: "from-blue-600 to-indigo-700",
          };
          return (
            <div
              key={child.id}
              onClick={() => onSwitchChild(child)}
              className={`p-4 rounded-2xl bg-gradient-to-r ${bgMap[child.cardTheme]} text-white shadow-md cursor-pointer transition hover:-translate-y-0.5 flex items-center justify-between gap-4 ${
                isSelected ? "ring-4 ring-slate-900/30 dark:ring-white/40" : ""
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base font-black">{child.fullName}</h3>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/20 font-mono font-bold">
                    {child.studentCode}
                  </span>
                </div>
                <p className="text-xs text-white/90 font-medium">
                  {child.className} · {child.schoolName}
                </p>
                <div className="text-[11px] text-white/90 flex items-center gap-3 font-mono tabular-nums">
                  <span>ĐTB: <strong>{child.overallGpa10}</strong></span>
                  <span>Chuyên cần: <strong>{child.attendanceRatePct}%</strong></span>
                  <span>{child.conductTitle}</span>
                </div>
              </div>

              <span className="shrink-0 px-3 py-1.5 rounded-xl bg-white text-slate-900 text-xs font-extrabold shadow-xs">
                {isSelected ? "✓ Đang xem" : "Chọn xem"}
              </span>
            </div>
          );
        })}
      </div>
    </div>

    <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold">
          Xác thực Zero-OTP · Không tốn phí SMS
        </span>
        <h3 className="text-base font-extrabold mt-1.5">Liên kết thêm hồ sơ con mới</h3>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
        <button
          type="button"
          onClick={() => setLinkMode("qr_token")}
          className={`min-h-[38px] rounded-lg font-extrabold cursor-pointer flex items-center justify-center gap-1.5 ${
            linkMode === "qr_token"
              ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs"
              : "text-slate-600 dark:text-slate-300"
          }`}
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>Mã mời QR Giáo viên</span>
        </button>
        <button
          type="button"
          onClick={() => setLinkMode("manual_code")}
          className={`min-h-[38px] rounded-lg font-extrabold cursor-pointer ${
            linkMode === "manual_code"
              ? "bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs"
              : "text-slate-600 dark:text-slate-300"
          }`}
        >
          Mã HS + Mã Lớp
        </button>
      </div>

      {linkMode === "qr_token" ? (
        <div className="space-y-3 text-xs">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            Dán mã mời QR do Giáo viên chủ nhiệm hoặc Quản trị trường cấp từ hệ thống để liên kết
            tức thì mà không cần xác thực OTP.
          </p>
          <input
            type="text"
            value={qrInviteInput}
            onChange={(e) => setQrInviteInput(e.target.value)}
            placeholder="VD: QR-INV-..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 font-mono font-bold"
          />
          <button
            type="button"
            disabled={linkingBusy}
            onClick={onLinkByQrToken}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
          >
            {linkingBusy ? "Đang xác thực mã mời..." : "Xác thực Mã QR & Liên kết Con"}
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">Mã Học Sinh</label>
            <input
              type="text"
              value={linkStudentCode}
              onChange={(e) => setLinkStudentCode(e.target.value)}
              placeholder="VD: HS12A02, HS11A01..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono font-bold"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Mã Lớp Học (hashId)</label>
            <input
              type="text"
              value={linkClassCode}
              onChange={(e) => setLinkClassCode(e.target.value)}
              placeholder="VD: ryo9xp"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">Họ và tên học sinh</label>
            <input
              type="text"
              value={linkStudentName}
              onChange={(e) => setLinkStudentName(e.target.value)}
              placeholder="Nhập họ và tên học sinh..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
            />
          </div>
          <button
            type="button"
            onClick={onLinkChildByCode}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer"
          >
            Liên kết hồ sơ con ngay
          </button>
        </div>
      )}

      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
        <div className="font-bold">Sao lưu dữ liệu Sổ liên lạc</div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => exportVnEduParentDatabaseJson(db)}
            className="flex-1 min-h-[38px] py-1.5 px-3 rounded-lg bg-slate-900 dark:bg-blue-700 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Tải bản sao JSON</span>
          </button>
        </div>
      </div>
    </div>
  </div>
);
