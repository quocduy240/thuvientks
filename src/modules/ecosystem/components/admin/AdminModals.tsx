import React from "react";
import { Printer } from "lucide-react";
import type {
  IdentityVerificationStatus,
  MemberAccessStatus,
  MemberPlanTier,
  PersonaMode,
  UserPrivateContactDoc,
  UserProfileDoc,
} from "../../../vinatest/vinatest-types";
import { ADMIN_PERSONA_LABELS } from "../../hooks/useAdminGovernance";

interface AdminModalsProps {
  showExecPrintModal: boolean;
  onCloseExecPrintModal: () => void;
  displayName: string;
  email: string | null;
  metrics: {
    totalUsers: number;
    totalBankQuestions: number;
    totalSubs: number;
    avgPlatformScore: number;
    ticketResolutionRate: number;
  };
  inspectEvidence: {
    user: UserProfileDoc;
    contact: UserPrivateContactDoc | null;
    loading: boolean;
  } | null;
  onCloseInspectEvidence: () => void;
  onReviewMemberAccess: (
    user: UserProfileDoc,
    patch: {
      accessStatus?: MemberAccessStatus;
      planTier?: MemberPlanTier;
      identityStatus?: IdentityVerificationStatus;
      personaMode?: PersonaMode;
    },
    successMsg: string,
  ) => Promise<void>;
}

export const AdminModals: React.FC<AdminModalsProps> = ({
  showExecPrintModal,
  onCloseExecPrintModal,
  displayName,
  email,
  metrics,
  inspectEvidence,
  onCloseInspectEvidence,
  onReviewMemberAccess,
}) => (
  <>
    {showExecPrintModal && (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-white print:p-0"
      >
        <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl space-y-5 print:max-h-none print:overflow-visible print:border-none print:shadow-none">
          <div className="flex items-start justify-between border-b-2 border-blue-800 pb-3">
            <div>
              <h2 className="text-lg font-black uppercase text-blue-900">
                BÁO CÁO HIỆU QUẢ VẬN HÀNH &amp; HỌC THUẬT — TOÁN KHAI SÁNG
              </h2>
              <p className="text-xs text-slate-600">
                Ngày lập: {new Date().toLocaleDateString("vi-VN")} · Người lập: {displayName} (
                {email || "Admin"})
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseExecPrintModal}
              className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer print:hidden"
            >
              Đóng
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl border border-slate-300 p-3">
              <div className="text-slate-500">Tổng tài khoản</div>
              <div className="text-lg font-black font-mono tabular-nums">{metrics.totalUsers}</div>
            </div>
            <div className="rounded-xl border border-slate-300 p-3">
              <div className="text-slate-500">Kho câu hỏi</div>
              <div className="text-lg font-black font-mono tabular-nums">{metrics.totalBankQuestions}</div>
            </div>
            <div className="rounded-xl border border-slate-300 p-3">
              <div className="text-slate-500">Bài nộp / Điểm TB</div>
              <div className="text-lg font-black font-mono tabular-nums">
                {metrics.totalSubs} ({metrics.avgPlatformScore}/10)
              </div>
            </div>
            <div className="rounded-xl border border-slate-300 p-3">
              <div className="text-slate-500">SLA Hỗ trợ</div>
              <div className="text-lg font-black font-mono tabular-nums">{metrics.ticketResolutionRate}%</div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 print:hidden">
            <button
              type="button"
              onClick={onCloseExecPrintModal}
              className="min-h-[40px] rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] rounded-xl bg-blue-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5"
            >
              <Printer className="h-4 w-4" />
              <span>In / Lưu PDF</span>
            </button>
          </div>
        </div>
      </div>
    )}

    {inspectEvidence && (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      >
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                Hồ sơ Xác minh Danh tính Thật
              </h3>
              <div className="text-[11px] text-slate-500">
                {inspectEvidence.user.displayName} · {inspectEvidence.user.email || inspectEvidence.user.uid}
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseInspectEvidence}
              className="rounded-lg px-2.5 py-1 font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              Đóng
            </button>
          </div>

          {inspectEvidence.loading ? (
            <div className="py-6 text-center text-slate-500">Đang tải thông tin minh chứng...</div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">Vai trò đăng ký</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {ADMIN_PERSONA_LABELS[inspectEvidence.user.personaMode] || inspectEvidence.user.personaMode}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">Trường / Đơn vị</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {inspectEvidence.user.schoolName || "Chưa cập nhật"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">Khối / Môn phụ trách</div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {inspectEvidence.user.gradeOrSubject || "—"}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5">
                  <div className="text-[10px] font-bold text-slate-500">SĐT / Liên hệ (Private)</div>
                  <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {inspectEvidence.contact?.phone || "Chưa cung cấp"}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-1">
                <div className="text-[10px] font-bold text-slate-500">Mã GV/HS hoặc Minh chứng</div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                  {inspectEvidence.contact?.nationalOrTeacherCode || "Không có mã"}
                </div>
                <div className="text-slate-700 dark:text-slate-300">
                  {inspectEvidence.contact?.verificationDetail || "Không có ghi chú thêm."}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => {
                const u = inspectEvidence.user;
                onCloseInspectEvidence();
                void onReviewMemberAccess(
                  u,
                  { accessStatus: "approved", identityStatus: "verified" },
                  `Đã xác minh danh tính & cấp quyền cho "${u.displayName}".`,
                );
              }}
              className="rounded-xl bg-emerald-700 px-3.5 py-2 font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
            >
              Xác minh &amp; Cấp quyền
            </button>
            <button
              type="button"
              onClick={() => {
                const u = inspectEvidence.user;
                onCloseInspectEvidence();
                void onReviewMemberAccess(
                  u,
                  { identityStatus: "rejected", accessStatus: "revoked" },
                  `Đã từ chối minh chứng & tạm thu hồi quyền của "${u.displayName}".`,
                );
              }}
              className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              Từ chối minh chứng
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
