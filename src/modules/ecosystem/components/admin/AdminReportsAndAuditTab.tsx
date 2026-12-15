import React from "react";
import { FileSpreadsheet, FileText } from "lucide-react";
import type { AdminAuditLogDoc } from "../../../vinatest/vinatest-types";
import { formatTimestampVi } from "../../hooks/useAdminGovernance";

interface AdminReportsAndAuditTabProps {
  allUsersCount: number;
  classroomRowsCount: number;
  sortedAuditLogs: AdminAuditLogDoc[];
  onPrintExecutiveReport: () => Promise<void>;
  onExportUsersCsv: () => Promise<void>;
  onExportClassroomsCsv: () => Promise<void>;
}

export const AdminReportsAndAuditTab: React.FC<AdminReportsAndAuditTabProps> = ({
  allUsersCount,
  classroomRowsCount,
  sortedAuditLogs,
  onPrintExecutiveReport,
  onExportUsersCsv,
  onExportClassroomsCsv,
}) => (
  <div className="space-y-5">
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Xuất Báo Cáo Hiệu Quả Định Kỳ Cho Ban Giám Hiệu / Giám Đốc Trung Tâm
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Mọi thao tác xuất báo cáo đều được ghi nhận tự động vào Nhật ký Quản trị Bất biến.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => void onPrintExecutiveReport()}
          className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 p-4 text-left hover:border-blue-400 transition space-y-2 cursor-pointer"
        >
          <FileText className="h-5 w-5 text-blue-700 dark:text-blue-400" />
          <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Báo cáo Tổng hợp Ban Điều hành (In / PDF A4)
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Gồm 4 chỉ số KPI cốt lõi, Ma trận phủ sóng Bloom và Bảng tổng kết lớp học.
          </p>
        </button>

        <button
          type="button"
          onClick={() => void onExportUsersCsv()}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 text-left hover:border-slate-400 transition space-y-2 cursor-pointer"
        >
          <FileSpreadsheet className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Xuất CSV Nhân sự &amp; Phân quyền ({allUsersCount})
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Bảng dữ liệu đầy đủ UID, vai trò, quyền Admin, trạng thái, XP, Sao và Mentor XP.
          </p>
        </button>

        <button
          type="button"
          onClick={() => void onExportClassroomsCsv()}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 text-left hover:border-slate-400 transition space-y-2 cursor-pointer"
        >
          <FileSpreadsheet className="h-5 w-5 text-indigo-700 dark:text-indigo-400" />
          <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
            Xuất CSV Hiệu suất Lớp học ({classroomRowsCount})
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Tổng hợp năm học, học kỳ, sĩ số, thông lượng chấm bài và số báo cáo phụ huynh.
          </p>
        </button>
      </div>
    </section>

    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            Nhật Ký Quản Trị Bất Biến (Admin Audit Trail)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mọi quyết định phân quyền, khóa tài khoản, kiểm định đề và điều phối hỗ trợ đều được lưu vĩnh viễn để truy xuất minh bạch.
          </p>
        </div>
        <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
          {sortedAuditLogs.length} bản ghi
        </span>
      </div>

      {sortedAuditLogs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
          Chưa có nhật ký quản trị nào được ghi nhận.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 font-bold">Thời gian</th>
                <th className="py-2 px-3 font-bold">Người thực hiện</th>
                <th className="py-2 px-3 font-bold">Loại tác vụ</th>
                <th className="py-2 pl-3 font-bold">Nội dung chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sortedAuditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                    {formatTimestampVi(log.createdAt)}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900 dark:text-slate-100">{log.actorName}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {log.actorEmail || log.actorId}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] font-bold text-blue-700 dark:text-blue-400">
                    {log.actionType}
                  </td>
                  <td className="py-2.5 pl-3 text-slate-800 dark:text-slate-200">{log.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  </div>
);
