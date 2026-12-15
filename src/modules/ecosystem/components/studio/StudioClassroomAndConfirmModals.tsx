import React from "react";
import { GraduationCap, ShieldAlert, X } from "lucide-react";
import type {
  GoogleClassroomCourse,
  GoogleClassroomStudent,
} from "../../../../services/googleWorkspace";

interface StudioClassroomAndConfirmModalsProps {
  showClassroomPublishModal: boolean;
  onCloseClassroomPublishModal: () => void;
  workspaceBusy: boolean;
  gcCourses: GoogleClassroomCourse[];
  selectedGcCourseId: string;
  onSelectGcCourseInStudio: (courseId: string) => Promise<void>;
  gcAttachFormUrl: string;
  setGcAttachFormUrl: (val: string) => void;
  gcAssigneeMode: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS";
  setGcAssigneeMode: (val: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS") => void;
  gcStudents: GoogleClassroomStudent[];
  gcSelectedStudentIds: string[];
  setGcSelectedStudentIds: React.Dispatch<React.SetStateAction<string[]>>;
  onRequestPublishToGoogleClassroom: () => void;
  pendingWorkspaceConfirm: {
    title: string;
    detail: string;
    onConfirm: () => Promise<void>;
  } | null;
  onClosePendingWorkspaceConfirm: () => void;
  onConfirmPendingWorkspaceAction: () => Promise<void>;
}

export const StudioClassroomAndConfirmModals: React.FC<StudioClassroomAndConfirmModalsProps> = ({
  showClassroomPublishModal,
  onCloseClassroomPublishModal,
  workspaceBusy,
  gcCourses,
  selectedGcCourseId,
  onSelectGcCourseInStudio,
  gcAttachFormUrl,
  setGcAttachFormUrl,
  gcAssigneeMode,
  setGcAssigneeMode,
  gcStudents,
  gcSelectedStudentIds,
  setGcSelectedStudentIds,
  onRequestPublishToGoogleClassroom,
  pendingWorkspaceConfirm,
  onClosePendingWorkspaceConfirm,
  onConfirmPendingWorkspaceAction,
}) => (
  <>
    {showClassroomPublishModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Phát đề lên Google Classroom"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-emerald-700" />
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Phát đề lên Google Classroom (Toàn lớp / Từng học sinh)
                </h3>
                <p className="text-xs text-slate-500">
                  Bài giao từ Toán Khai Sáng hỗ trợ đẩy điểm ngược 2 chiều về sổ điểm Classroom
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseClassroomPublishModal}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Chọn lớp trên Google Classroom
              </label>
              {gcCourses.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  Không tìm thấy lớp Google Classroom nào (hoặc đang tải...). Hãy đảm bảo tài khoản Gmail của bạn đang giảng dạy ít nhất 1 lớp trên Classroom.
                </div>
              ) : (
                <select
                  value={selectedGcCourseId}
                  onChange={(e) => void onSelectGcCourseInStudio(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  {gcCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.section ? `(${c.section})` : ""}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Link đính kèm (Mặc định mở Phòng thi Toán Khai Sáng hoặc link Google Form vừa tạo)
              </label>
              <input
                value={gcAttachFormUrl}
                onChange={(e) => setGcAttachFormUrl(e.target.value)}
                placeholder="Để trống để tự động gắn link Phòng thi Toán Khai Sáng..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-600">
                Đối tượng nhận bài trên Classroom
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setGcAssigneeMode("ALL_STUDENTS")}
                  className={`flex-1 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                    gcAssigneeMode === "ALL_STUDENTS"
                      ? "border-blue-600 bg-blue-50 text-blue-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  Toàn bộ lớp ({gcStudents.length} HS)
                </button>
                <button
                  type="button"
                  onClick={() => setGcAssigneeMode("INDIVIDUAL_STUDENTS")}
                  className={`flex-1 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                    gcAssigneeMode === "INDIVIDUAL_STUDENTS"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  Chọn từng học sinh cụ thể
                </button>
              </div>

              {gcAssigneeMode === "INDIVIDUAL_STUDENTS" && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                  {gcStudents.length === 0 ? (
                    <div className="text-slate-500 p-2">Lớp này chưa có học sinh nào.</div>
                  ) : (
                    gcStudents.map((st) => (
                      <label
                        key={st.userId}
                        className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-slate-200 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 font-bold text-slate-800">
                          <input
                            type="checkbox"
                            checked={gcSelectedStudentIds.includes(st.userId)}
                            onChange={() =>
                              setGcSelectedStudentIds((prev) =>
                                prev.includes(st.userId)
                                  ? prev.filter((id) => id !== st.userId)
                                  : [...prev, st.userId],
                              )
                            }
                            className="accent-emerald-600"
                          />
                          <span>{st.fullName}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">{st.emailAddress || ""}</span>
                      </label>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 text-xs">
            <button
              type="button"
              onClick={onCloseClassroomPublishModal}
              className="rounded-xl border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={workspaceBusy || !selectedGcCourseId}
              onClick={onRequestPublishToGoogleClassroom}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Tiếp tục &amp; Xác nhận phát đề
            </button>
          </div>
        </div>
      </div>
    )}

    {pendingWorkspaceConfirm && (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Xác nhận thao tác Google Workspace"
      >
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900">
                {pendingWorkspaceConfirm.title}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {pendingWorkspaceConfirm.detail}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 text-xs">
            <button
              type="button"
              disabled={workspaceBusy}
              onClick={onClosePendingWorkspaceConfirm}
              className="rounded-xl border border-slate-300 px-3.5 py-2 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={workspaceBusy}
              onClick={() => void onConfirmPendingWorkspaceAction()}
              className="rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {workspaceBusy ? "Đang thực thi..." : "Xác nhận thực hiện"}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
