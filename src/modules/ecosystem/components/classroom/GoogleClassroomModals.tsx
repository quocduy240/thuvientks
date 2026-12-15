import React from "react";
import { ShieldAlert, X } from "lucide-react";
import type { ClassroomDoc } from "../../../vinatest/vinatest-types";
import {
  listGoogleClassroomCourseWork,
  listGoogleClassroomStudents,
  type GoogleClassroomCourse,
  type GoogleClassroomCourseWorkItem,
  type GoogleClassroomStudent,
} from "../../../../services/googleWorkspace";
import type {
  GcMatchedGradeRow,
  PendingGcConfirmState,
} from "../../hooks/useClassroomGoogleSync";

interface GoogleClassroomModalsProps {
  gcBusy: boolean;
  setGcBusy: (v: boolean) => void;
  teacherClassrooms: ClassroomDoc[];
  gcCoursesList: GoogleClassroomCourse[];
  showGcImportModal: boolean;
  setShowGcImportModal: (v: boolean) => void;
  gcImportCourseId: string;
  gcImportTargetLocalId: string;
  setGcImportTargetLocalId: (v: string) => void;
  gcImportCreateDriveFolder: boolean;
  setGcImportCreateDriveFolder: (v: boolean) => void;
  gcImportPreviewStudents: GoogleClassroomStudent[];
  onSelectImportCourse: (id: string) => void;
  onRequestConfirmGcImport: () => void;
  showGcShareModal: boolean;
  setShowGcShareModal: (v: boolean) => void;
  gcShareKind: "courseWork" | "material";
  setGcShareKind: (v: "courseWork" | "material") => void;
  gcShareCourseId: string;
  setGcShareCourseId: (v: string) => void;
  gcShareTitle: string;
  setGcShareTitle: (v: string) => void;
  gcShareDesc: string;
  setGcShareDesc: (v: string) => void;
  gcShareLinkUrl: string;
  setGcShareLinkUrl: (v: string) => void;
  gcShareStudents: GoogleClassroomStudent[];
  setGcShareStudents: (v: GoogleClassroomStudent[]) => void;
  gcShareAssigneeMode: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS";
  setGcShareAssigneeMode: (v: "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS") => void;
  gcShareSelectedIds: string[];
  setGcShareSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  onRequestConfirmGcShare: () => void;
  showGcGradeModal: boolean;
  setShowGcGradeModal: (v: boolean) => void;
  gcGradeCourseId: string;
  setGcGradeCourseId: (v: string) => void;
  gcCourseWorks: GoogleClassroomCourseWorkItem[];
  setGcCourseWorks: (v: GoogleClassroomCourseWorkItem[]) => void;
  gcGradeWorkId: string;
  setGcGradeWorkId: (v: string) => void;
  gcGradeShouldReturn: boolean;
  setGcGradeShouldReturn: (v: boolean) => void;
  gcMatchedRows: GcMatchedGradeRow[];
  setGcMatchedRows: (v: GcMatchedGradeRow[]) => void;
  onBuildMatchedGradeRows: (cId: string, w: GoogleClassroomCourseWorkItem) => Promise<void>;
  onRequestConfirmPushGrades: () => void;
  pendingGcConfirm: PendingGcConfirmState | null;
  setPendingGcConfirm: (v: PendingGcConfirmState | null) => void;
  setBanner: (b: { type: "ok" | "err"; text: string } | null) => void;
}

export const GoogleClassroomModals: React.FC<GoogleClassroomModalsProps> = (p) => (
  <>
    {p.showGcImportModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Nhập lớp từ Google Classroom"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Nhập Lớp Học &amp; Danh Sách Học Sinh từ Google Classroom
              </h3>
              <p className="text-xs text-slate-500">
                Đồng bộ 1 chạm sĩ số thật tại trường, giữ liên kết để giao đề &amp; trả điểm
              </p>
            </div>
            <button
              type="button"
              onClick={() => p.setShowGcImportModal(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Chọn lớp trên Google Classroom
                </label>
                {p.gcCoursesList.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-amber-900">
                    {p.gcBusy ? "Đang tải lớp học..." : "Không tìm thấy lớp Classroom nào."}
                  </div>
                ) : (
                  <select
                    value={p.gcImportCourseId}
                    onChange={(e) => p.onSelectImportCourse(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  >
                    {p.gcCoursesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Đích lưu trên Toán Khai Sáng
                </label>
                <select
                  value={p.gcImportTargetLocalId}
                  onChange={(e) => p.setGcImportTargetLocalId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  <option value="__new__">+ Tạo lớp mới theo tên Classroom</option>
                  {p.teacherClassrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      Gộp vào lớp: {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={p.gcImportCreateDriveFolder}
                onChange={(e) => p.setGcImportCreateDriveFolder(e.target.checked)}
                className="accent-blue-700"
              />
              <span>
                Tạo kèm thư mục Google Drive riêng ("Toán Khai Sáng / Tên lớp") để lưu đề &amp; bảng điểm
              </span>
            </label>

            <div className="space-y-1.5">
              <div className="font-extrabold text-slate-800">
                Xem trước danh sách học sinh ({p.gcImportPreviewStudents.length} em):
              </div>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                {p.gcImportPreviewStudents.length === 0 ? (
                  <div className="text-slate-500 p-2">
                    {p.gcBusy ? "Đang tải danh sách học sinh..." : "Lớp chưa có học sinh nào."}
                  </div>
                ) : (
                  p.gcImportPreviewStudents.map((st, idx) => (
                    <div
                      key={st.userId}
                      className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-slate-200"
                    >
                      <span className="font-bold text-slate-800">
                        {idx + 1}. {st.fullName}
                      </span>
                      <span className="text-[11px] text-slate-500">{st.emailAddress || "—"}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 text-xs">
            <button
              type="button"
              onClick={() => p.setShowGcImportModal(false)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={p.gcBusy || !p.gcImportCourseId || p.gcImportPreviewStudents.length === 0}
              onClick={p.onRequestConfirmGcImport}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Tiếp tục &amp; Xác nhận nhập lớp ({p.gcImportPreviewStudents.length} HS)
            </button>
          </div>
        </div>
      </div>
    )}

    {p.showGcShareModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Chia sẻ học liệu hoặc bài tập lên Google Classroom"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-base font-extrabold text-slate-900">
              Chia sẻ Thư viện / Học liệu / Đề lên Google Classroom
            </h3>
            <button
              type="button"
              onClick={() => p.setShowGcShareModal(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Loại nội dung gửi
                </label>
                <select
                  value={p.gcShareKind}
                  onChange={(e) => p.setGcShareKind(e.target.value as "courseWork" | "material")}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  <option value="material">Học liệu / Tài liệu Thư viện (Không chấm điểm)</option>
                  <option value="courseWork">Bài kiểm tra / Bài tập (Có cột điểm 10)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Lớp Google Classroom nhận
                </label>
                <select
                  value={p.gcShareCourseId}
                  onChange={async (e) => {
                    const nextId = e.target.value;
                    p.setGcShareCourseId(nextId);
                    p.setGcShareSelectedIds([]);
                    if (nextId) {
                      const stus = await listGoogleClassroomStudents(nextId).catch(() => []);
                      p.setGcShareStudents(stus);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  {p.gcCoursesList.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Tiêu đề bài / học liệu</label>
              <input
                value={p.gcShareTitle}
                onChange={(e) => p.setGcShareTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Hướng dẫn / Mô tả cho học sinh</label>
              <textarea
                rows={2}
                value={p.gcShareDesc}
                onChange={(e) => p.setGcShareDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Đường dẫn đính kèm (Google Docs / Slides / Forms / Phòng thi Toán Khai Sáng)
              </label>
              <input
                value={p.gcShareLinkUrl}
                onChange={(e) => p.setGcShareLinkUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-bold text-slate-600">Phạm vi chia sẻ trên Google Classroom</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => p.setGcShareAssigneeMode("ALL_STUDENTS")}
                  className={`flex-1 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                    p.gcShareAssigneeMode === "ALL_STUDENTS"
                      ? "border-blue-600 bg-blue-50 text-blue-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  Cả lớp ({p.gcShareStudents.length} HS)
                </button>
                <button
                  type="button"
                  onClick={() => p.setGcShareAssigneeMode("INDIVIDUAL_STUDENTS")}
                  className={`flex-1 rounded-xl border px-3 py-2 font-bold cursor-pointer ${
                    p.gcShareAssigneeMode === "INDIVIDUAL_STUDENTS"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  Chọn từng học sinh cụ thể
                </button>
              </div>
              {p.gcShareAssigneeMode === "INDIVIDUAL_STUDENTS" && (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                  {p.gcShareStudents.map((st) => (
                    <label key={st.userId} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 border border-slate-200 cursor-pointer">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-800">
                        <input
                          type="checkbox"
                          checked={p.gcShareSelectedIds.includes(st.userId)}
                          onChange={() =>
                            p.setGcShareSelectedIds((prev) =>
                              prev.includes(st.userId)
                                ? prev.filter((x) => x !== st.userId)
                                : [...prev, st.userId],
                            )
                          }
                          className="accent-emerald-600"
                        />
                        <span>{st.fullName}</span>
                      </span>
                      <span className="text-[11px] text-slate-500">{st.emailAddress || ""}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 text-xs">
            <button type="button" onClick={() => p.setShowGcShareModal(false)} className="rounded-xl border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer">
              Đóng
            </button>
            <button
              type="button"
              disabled={p.gcBusy || !p.gcShareCourseId}
              onClick={p.onRequestConfirmGcShare}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Tiếp tục &amp; Xác nhận chia sẻ
            </button>
          </div>
        </div>
      </div>
    )}

    {p.showGcGradeModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Trả điểm lên Google Classroom"
      >
        <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Đồng bộ &amp; Trả điểm về Sổ điểm Google Classroom
              </h3>
              <p className="text-xs text-slate-500">
                Khớp học sinh theo tên / Google User ID và đẩy điểm (quy đổi theo thang điểm bài tập Classroom)
              </p>
            </div>
            <button type="button" onClick={() => p.setShowGcGradeModal(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Lớp Google Classroom</label>
                <select
                  value={p.gcGradeCourseId}
                  onChange={async (e) => {
                    const nextCourseId = e.target.value;
                    p.setGcGradeCourseId(nextCourseId);
                    p.setGcMatchedRows([]);
                    if (nextCourseId) {
                      const works = await listGoogleClassroomCourseWork(nextCourseId).catch(() => []);
                      p.setGcCourseWorks(works);
                      const firstWork = works.find((w) => w.associatedWithDeveloper) || works[0];
                      if (firstWork) {
                        p.setGcGradeWorkId(firstWork.id);
                        await p.onBuildMatchedGradeRows(nextCourseId, firstWork).catch(() => {});
                      }
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  {p.gcCoursesList.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Bài tập Classroom nhận điểm</label>
                <select
                  value={p.gcGradeWorkId}
                  onChange={async (e) => {
                    const work = p.gcCourseWorks.find((w) => w.id === e.target.value);
                    p.setGcGradeWorkId(e.target.value);
                    if (work && p.gcGradeCourseId) await p.onBuildMatchedGradeRows(p.gcGradeCourseId, work).catch(() => {});
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  {p.gcCourseWorks.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title} {w.associatedWithDeveloper ? "(App-linked ✓)" : "(Tạo ngoài app)"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {p.gcCourseWorks.find((w) => w.id === p.gcGradeWorkId)?.associatedWithDeveloper === false && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                Lưu ý: Bài tập này được tạo thủ công trực tiếp trên Classroom (không phát từ Toán Khai Sáng). Theo chính sách Google Classroom API, ứng dụng chỉ ghi điểm trực tiếp được vào các bài tập <strong>App-linked</strong>. Với bài tạo ngoài app, hãy dùng nút <strong>Xuất Bảng điểm Sheets</strong>!
              </div>
            )}

            <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={p.gcGradeShouldReturn} onChange={(e) => p.setGcGradeShouldReturn(e.target.checked)} className="accent-emerald-600" />
              <span>Trả bài (Return) ngay trên Classroom để học sinh xem điểm chính thức</span>
            </label>

            <div className="space-y-1.5">
              <div className="font-extrabold text-slate-800">Bài làm khớp để đẩy điểm ({p.gcMatchedRows.length} học sinh):</div>
              {p.gcMatchedRows.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-slate-500">
                  Chưa tìm thấy học sinh nào khớp cả bài nộp Toán Khai Sáng và danh sách Classroom.
                </div>
              ) : (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1">
                  {p.gcMatchedRows.map((r) => (
                    <div key={r.classroomSubmissionId} className="flex items-center justify-between rounded-lg bg-white px-3 py-1.5 border border-slate-200">
                      <span className="font-bold text-slate-800">{r.studentName}</span>
                      <span className="font-mono font-extrabold text-emerald-700">{r.localScore10}/10 → Ghi {r.scaledGrade}đ</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3 text-xs">
            <button type="button" onClick={() => p.setShowGcGradeModal(false)} className="rounded-xl border border-slate-300 px-3 py-1.5 font-bold text-slate-700 cursor-pointer">
              Đóng
            </button>
            <button
              type="button"
              disabled={p.gcBusy || p.gcMatchedRows.length === 0}
              onClick={p.onRequestConfirmPushGrades}
              className="rounded-xl bg-emerald-600 px-4 py-1.5 font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              Tiếp tục &amp; Đẩy {p.gcMatchedRows.length} điểm lên Classroom
            </button>
          </div>
        </div>
      </div>
    )}

    {p.pendingGcConfirm && (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/65 p-4" role="dialog" aria-modal="true" aria-label="Xác nhận đồng bộ Google Workspace">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
          <div className="flex items-start gap-3">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900">{p.pendingGcConfirm.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{p.pendingGcConfirm.detail}</p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2 text-xs">
            <button type="button" disabled={p.gcBusy} onClick={() => p.setPendingGcConfirm(null)} className="rounded-xl border border-slate-300 px-3.5 py-2 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer">
              Hủy bỏ
            </button>
            <button
              type="button"
              disabled={p.gcBusy}
              onClick={async () => {
                const job = p.pendingGcConfirm!;
                p.setGcBusy(true);
                try {
                  await job.onConfirm();
                  p.setPendingGcConfirm(null);
                } catch (err) {
                  p.setPendingGcConfirm(null);
                  p.setBanner({ type: "err", text: err instanceof Error ? err.message : "Thao tác Google Classroom thất bại." });
                } finally {
                  p.setGcBusy(false);
                }
              }}
              className="rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {p.gcBusy ? "Đang đồng bộ..." : "Xác nhận thực hiện"}
            </button>
          </div>
        </div>
      </div>
    )}
  </>
);
