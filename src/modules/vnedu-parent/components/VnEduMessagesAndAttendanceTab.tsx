import React from "react";
import { Send } from "lucide-react";
import { LiveWorkspaceClassroomHub } from "../../../components/LiveWorkspaceClassroomHub";
import type {
  DailyAttendanceAndTimetable,
  LeaveRequestTicket,
  LinkedChildProfile,
  MessageChannelType,
  SchoolInboxMessage,
} from "../vnedu-parent-types";

interface VnEduMessagesInboxTabProps {
  activeChild: LinkedChildProfile;
  childMessages: SchoolInboxMessage[];
  messageFilterChannel: "ALL" | MessageChannelType;
  setMessageFilterChannel: (ch: "ALL" | MessageChannelType) => void;
  chatMessageInput: string;
  setChatMessageInput: (v: string) => void;
  onMarkAllRead: () => void;
  onMarkMessageRead: (id: string) => void;
  onSendChatMessage: () => void;
}

export const VnEduMessagesInboxTab: React.FC<VnEduMessagesInboxTabProps> = ({
  activeChild,
  childMessages,
  messageFilterChannel,
  setMessageFilterChannel,
  chatMessageInput,
  setChatMessageInput,
  onMarkAllRead,
  onMarkMessageRead,
  onSendChatMessage,
}) => (
  <div className="max-w-4xl mx-auto space-y-5">
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "ALL", label: "Tất cả" },
          { id: "OTT", label: "OTT (App Push)" },
          { id: "SMS", label: "SMS Nhà mạng" },
          { id: "AI_ALERT", label: "Gia sư AI báo cáo" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMessageFilterChannel(tab.id as "ALL" | MessageChannelType)}
            className={`min-h-[36px] px-4 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              messageFilterChannel === tab.id
                ? "bg-blue-700 text-white"
                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={onMarkAllRead}
        className="text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
      >
        ✓ Đánh dấu đã đọc tất cả
      </button>
    </div>

    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
      {childMessages.map((msg) => (
        <div
          key={msg.id}
          onClick={() => onMarkMessageRead(msg.id)}
          className={`p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition cursor-pointer flex items-start gap-3 ${
            !msg.isRead ? "bg-blue-50/40 dark:bg-blue-950/20" : ""
          }`}
        >
          <span
            className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
              !msg.isRead ? "bg-blue-600" : "bg-slate-300 dark:bg-slate-600"
            }`}
          />
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-xs sm:text-sm">{msg.senderName}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-black ${
                  msg.channel === "OTT"
                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                    : msg.channel === "SMS"
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      : "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300"
                }`}
              >
                {msg.channel}
              </span>
              <span className="text-[11px] text-slate-400 font-mono">
                {msg.dateLabel} · {msg.timeLabel}
              </span>
            </div>
            <div className="text-xs font-bold">{msg.title}</div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {msg.content}
            </p>
          </div>
        </div>
      ))}
    </div>

    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      <div className="text-xs font-extrabold">
        Nhắn tin trực tiếp cho GVCN: {activeChild.homeroomTeacherName}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={chatMessageInput}
          onChange={(e) => setChatMessageInput(e.target.value)}
          placeholder="Nhập nội dung trao đổi với giáo viên chủ nhiệm..."
          className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs"
        />
        <button
          type="button"
          onClick={onSendChatMessage}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Gửi</span>
        </button>
      </div>
    </div>
  </div>
);

interface VnEduAttendanceAndTimetableTabProps {
  activeChild: LinkedChildProfile;
  tenantId: string;
  currentUserUid?: string;
  childTimetable?: DailyAttendanceAndTimetable;
  leaveRequests: LeaveRequestTicket[];
  leaveFromDate: string;
  setLeaveFromDate: (v: string) => void;
  leaveToDate: string;
  setLeaveToDate: (v: string) => void;
  leaveSession: "CA_NGAY" | "BUOI_SANG" | "BUOI_CHIEU";
  setLeaveSession: (v: "CA_NGAY" | "BUOI_SANG" | "BUOI_CHIEU") => void;
  leaveReasonCategory: LeaveRequestTicket["reasonCategory"];
  setLeaveReasonCategory: (v: LeaveRequestTicket["reasonCategory"]) => void;
  leaveReasonDetail: string;
  setLeaveReasonDetail: (v: string) => void;
  onSubmitLeaveRequest: () => void;
}

export const VnEduAttendanceAndTimetableTab: React.FC<VnEduAttendanceAndTimetableTabProps> = ({
  activeChild,
  tenantId,
  currentUserUid,
  childTimetable,
  leaveRequests,
  leaveFromDate,
  setLeaveFromDate,
  leaveToDate,
  setLeaveToDate,
  leaveSession,
  setLeaveSession,
  leaveReasonCategory,
  setLeaveReasonCategory,
  leaveReasonDetail,
  setLeaveReasonDetail,
  onSubmitLeaveRequest,
}) => (
  <div className="space-y-6">
    <LiveWorkspaceClassroomHub
      tenantId={activeChild.tenantId || tenantId}
      classroomId={activeChild.classId || "cls-global-live"}
      classroomName={`${activeChild.className} — ${activeChild.schoolName}`}
      canManage={false}
      compact
      currentUser={{
        uid: currentUserUid || activeChild.id,
        displayName: activeChild.fullName,
        studentCode: activeChild.studentCode,
      }}
    />

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-extrabold">Điểm danh &amp; Thời khóa biểu hàng ngày</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {childTimetable?.dayOfWeekLabel} · Học sinh: <strong>{activeChild.fullName}</strong>
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold font-mono tabular-nums">
            ✓ Có mặt ({childTimetable?.checkInTime} - {childTimetable?.checkOutTime})
          </span>
        </div>

        <div className="space-y-3">
          {childTimetable?.periods.map((p) => (
            <div
              key={p.periodIndex}
              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex items-start gap-3"
            >
              <div className="px-2.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-extrabold shrink-0 text-center">
                <div>Tiết {p.periodIndex}</div>
                <div className="text-[10px] font-mono opacity-90">{p.timeRange}</div>
              </div>
              <div>
                <div className="font-extrabold text-xs sm:text-sm">{p.subjectName}</div>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">{p.lessonTopic}</p>
                {p.roomOrNote && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {p.roomOrNote}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {childTimetable?.teacherDailyNote && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs space-y-1">
            <div className="font-extrabold text-amber-950 dark:text-amber-200">
              Nhận xét của giáo viên trong ngày:
            </div>
            <p className="text-amber-900 dark:text-amber-300 leading-relaxed">
              {childTimetable.teacherDailyNote}
            </p>
          </div>
        )}
      </div>

      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3.5">
          <h3 className="text-base font-extrabold">Gửi Đơn Xin Nghỉ Phép Trực Tuyến</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chuyển trực tiếp tới GVCN <strong>{activeChild.homeroomTeacherName}</strong>.
          </p>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">Từ ngày</label>
              <input
                type="date"
                value={leaveFromDate}
                onChange={(e) => setLeaveFromDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Đến ngày</label>
              <input
                type="date"
                value={leaveToDate}
                onChange={(e) => setLeaveToDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">Buổi nghỉ</label>
              <select
                value={leaveSession}
                onChange={(e) =>
                  setLeaveSession(e.target.value as "CA_NGAY" | "BUOI_SANG" | "BUOI_CHIEU")
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
              >
                <option value="CA_NGAY">Nghỉ cả ngày</option>
                <option value="BUOI_SANG">Chỉ buổi sáng</option>
                <option value="BUOI_CHIEU">Chỉ buổi chiều</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">Nhóm lý do</label>
              <select
                value={leaveReasonCategory}
                onChange={(e) =>
                  setLeaveReasonCategory(e.target.value as LeaveRequestTicket["reasonCategory"])
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
              >
                <option value="Ốm / Sốt / Khám bệnh">Ốm / Sốt / Khám bệnh</option>
                <option value="Việc gia đình">Việc gia đình</option>
                <option value="Tham gia kỳ thi / Sự kiện">Tham gia kỳ thi / Sự kiện</option>
                <option value="Lý do khác">Lý do khác</option>
              </select>
            </div>
          </div>

          <textarea
            rows={3}
            value={leaveReasonDetail}
            onChange={(e) => setLeaveReasonDetail(e.target.value)}
            placeholder="Nhập lý do chi tiết..."
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-600 text-xs"
          />

          <button
            type="button"
            onClick={onSubmitLeaveRequest}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer"
          >
            Gửi Đơn Xin Nghỉ Phép Cho GVCN
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
          <h4 className="text-xs font-extrabold uppercase text-slate-500">
            Lịch sử đơn xin nghỉ phép ({leaveRequests.length})
          </h4>
          {leaveRequests.map((lv) => (
            <div
              key={lv.id}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  {lv.childName} ({lv.fromDate})
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                    lv.approvalStatus === "approved"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  }`}
                >
                  {lv.approvalStatus === "approved" ? "✓ Đã duyệt" : "Đang chờ GVCN"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                {lv.reasonCategory}: {lv.reasonDetail}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);
