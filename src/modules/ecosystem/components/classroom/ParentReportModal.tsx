import React from "react";
import { Check, Eye, Mail, MessageCircle, MessageSquare } from "lucide-react";
import type { ClassRosterMemberDoc } from "../../../vinatest/vinatest-types";

interface ParentReportModalProps {
  reportTargetMember: ClassRosterMemberDoc | null;
  reportStrengths: string;
  setReportStrengths: (v: string) => void;
  reportWeaknesses: string;
  setReportWeaknesses: (v: string) => void;
  reportComment: string;
  setReportComment: (v: string) => void;
  dispatchResult: {
    reportId: string;
    reportUrl: string;
    emailDispatched: boolean;
    mailtoUrl: string;
    zaloMessage: string;
    messengerMessage: string;
  } | null;
  copiedChannel: string | null;
  onClose: () => void;
  onCreateAndDispatch: (e: React.FormEvent) => void;
  onCopyChannelText: (channel: "zalo" | "messenger" | "web_link", text: string) => void;
  onPreviewReport: (reportId: string) => void;
}

export const ParentReportModal: React.FC<ParentReportModalProps> = (p) => {
  if (!p.reportTargetMember) return null;
  const member = p.reportTargetMember;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Phiếu Báo Cáo Phụ Huynh — {member.studentName}
            </h3>
            <p className="text-[11px] text-slate-500">
              Gửi trực tiếp qua Email, Zalo hoặc Messenger kèm liên kết phiếu online
            </p>
          </div>
          <button
            type="button"
            onClick={p.onClose}
            className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {!p.dispatchResult ? (
          <form onSubmit={p.onCreateAndDispatch} className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Điểm mạnh nổi bật</label>
              <input
                value={p.reportStrengths}
                onChange={(e) => p.setReportStrengths(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Kiến thức cần rèn thêm</label>
              <input
                value={p.reportWeaknesses}
                onChange={(e) => p.setReportWeaknesses(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Nhận xét chi tiết của Giáo viên
              </label>
              <textarea
                rows={3}
                required
                value={p.reportComment}
                onChange={(e) => p.setReportComment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-3"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-700 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
            >
              Tạo Phiếu &amp; Khởi tạo Kênh Gửi Phụ Huynh
            </button>
          </form>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-bold text-emerald-900">
              {p.dispatchResult.emailDispatched
                ? "Đã tự động gửi Email qua hệ thống tới phụ huynh!"
                : "Phiếu báo cáo đã sẵn sàng! Chọn kênh bên dưới để gửi tới Phụ huynh ngay:"}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <a
                href={p.dispatchResult.mailtoUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-extrabold text-slate-800 hover:bg-slate-50"
              >
                <Mail className="h-4 w-4 text-rose-600" />
                <span>Gửi qua Email ({member.parentEmail || "Chọn người nhận"})</span>
              </a>

              <button
                type="button"
                onClick={() => p.onCopyChannelText("zalo", p.dispatchResult!.zaloMessage)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2.5 font-extrabold text-white hover:bg-sky-700 cursor-pointer"
              >
                {p.copiedChannel === "zalo" ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <MessageCircle className="h-4 w-4" />
                )}
                <span>
                  {p.copiedChannel === "zalo"
                    ? "Đã chép tin nhắn Zalo!"
                    : `Chép tin nhắn gửi Zalo ${member.parentZalo ? `(${member.parentZalo})` : ""}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => p.onCopyChannelText("messenger", p.dispatchResult!.messengerMessage)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
              >
                {p.copiedChannel === "messenger" ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <MessageSquare className="h-4 w-4" />
                )}
                <span>
                  {p.copiedChannel === "messenger"
                    ? "Đã chép tin nhắn Messenger!"
                    : "Chép tin nhắn gửi Messenger"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => p.onPreviewReport(p.dispatchResult!.reportId)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-300 bg-blue-50 px-3 py-2.5 font-extrabold text-blue-800 hover:bg-blue-100 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                <span>Xem trước Phiếu online</span>
              </button>
            </div>

            {member.parentMessenger && (
              <a
                href={`https://m.me/${encodeURIComponent(member.parentMessenger)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-[11px] font-bold text-indigo-700 underline"
              >
                Mở khung chat Messenger của Phụ huynh (m.me/{member.parentMessenger}) →
              </a>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 whitespace-pre-line">
              {p.dispatchResult.zaloMessage}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
