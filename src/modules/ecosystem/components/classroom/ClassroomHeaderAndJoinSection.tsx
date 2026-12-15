import React from "react";
import { BookOpen, CloudDownload, GraduationCap, Plus, UserPlus } from "lucide-react";
import type { AcademicSemester, PersonaMode } from "../../../vinatest/vinatest-types";

interface VisibleClassSummary {
  id: string;
  name: string;
  code: string;
  academicYear: string;
  semester: string;
  teacherName: string;
  isTeacherOwner: boolean;
  memberCount?: number;
}

interface ClassroomHeaderAndJoinSectionProps {
  personaMode: PersonaMode;
  filterYear: string;
  setFilterYear: (v: string) => void;
  filterSemester: string;
  setFilterSemester: (v: string) => void;
  showCreateClass: boolean;
  setShowCreateClass: React.Dispatch<React.SetStateAction<boolean>>;
  newClassName: string;
  setNewClassName: (v: string) => void;
  newClassYear: string;
  setNewClassYear: (v: string) => void;
  newClassSemester: AcademicSemester;
  setNewClassSemester: (v: AcademicSemester) => void;
  newClassGrade: number;
  setNewClassGrade: (v: number) => void;
  joinCodeInput: string;
  setJoinCodeInput: (v: string) => void;
  myParentEmail: string;
  setMyParentEmail: (v: string) => void;
  myParentZalo: string;
  setMyParentZalo: (v: string) => void;
  myParentMessenger: string;
  setMyParentMessenger: (v: string) => void;
  banner: { type: "ok" | "err"; text: string } | null;
  onDismissBanner: () => void;
  onOpenHandbook?: () => void;
  onOpenGcImporter: () => void;
  onCreateClassroom: (e: React.FormEvent) => void;
  onJoinByCode: (e: React.FormEvent) => void;
}

export const ClassroomHeaderAndJoinSection: React.FC<ClassroomHeaderAndJoinSectionProps> = (p) => (
  <>
    <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 text-[11px] font-extrabold text-blue-800 dark:text-blue-200">
            <GraduationCap className="h-3.5 w-3.5" />
            <span>TRỤ CỘT 2, 3, 4 · LỚP HỌC THẬT, CHẤM BÀI &amp; GOOGLE CLASSROOM</span>
          </div>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900 dark:text-slate-100">
            Quản lý Lớp học, Đồng bộ Classroom &amp; Chấm điểm Hybrid
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {p.onOpenHandbook && (
            <button
              type="button"
              onClick={p.onOpenHandbook}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-blue-600" />
              <span>Cẩm nang</span>
            </button>
          )}
          <select
            value={p.filterYear}
            onChange={(e) => p.setFilterYear(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-700 dark:text-slate-100"
          >
            <option value="all">Tất cả năm học</option>
            <option value="2025-2026">Năm học 2025-2026</option>
            <option value="2026-2027">Năm học 2026-2027</option>
          </select>
          <select
            value={p.filterSemester}
            onChange={(e) => p.setFilterSemester(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 font-bold text-slate-700 dark:text-slate-100"
          >
            <option value="all">Tất cả học kỳ</option>
            <option value="HK1">Học kỳ 1</option>
            <option value="HK2">Học kỳ 2</option>
            <option value="Ôn thi THPT">Ôn thi THPT</option>
          </select>

          {p.personaMode === "teacher" && (
            <>
              <button
                type="button"
                onClick={p.onOpenGcImporter}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                <span>Nhập từ Google Classroom</span>
              </button>
              <button
                type="button"
                onClick={() => p.setShowCreateClass((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tạo lớp học mới</span>
              </button>
            </>
          )}
        </div>
      </div>

      {p.showCreateClass && (
        <form
          onSubmit={p.onCreateClassroom}
          className="grid gap-3 rounded-2xl border border-blue-200 bg-blue-50/40 p-4 sm:grid-cols-12 text-xs items-end"
        >
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Tên lớp học tùy biến
            </label>
            <input
              required
              value={p.newClassName}
              onChange={(e) => p.setNewClassName(e.target.value)}
              placeholder="VD: Lớp 12A1 Chuyên Toán · Bứt phá 9+"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Năm học</label>
            <select
              value={p.newClassYear}
              onChange={(e) => p.setNewClassYear(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
            >
              <option value="2025-2026">2025-2026</option>
              <option value="2026-2027">2026-2027</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Học kỳ</label>
            <select
              value={p.newClassSemester}
              onChange={(e) => p.setNewClassSemester(e.target.value as AcademicSemester)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
            >
              <option value="HK1">HK1</option>
              <option value="HK2">HK2</option>
              <option value="Ôn thi THPT">Ôn thi THPT</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Khối lớp</label>
            <select
              value={p.newClassGrade}
              onChange={(e) => p.setNewClassGrade(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
            >
              <option value={12}>Lớp 12</option>
              <option value={11}>Lớp 11</option>
              <option value={10}>Lớp 10</option>
              <option value={9}>Lớp 9</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full rounded-xl bg-blue-700 py-2 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
            >
              Lưu &amp; Tạo mã
            </button>
          </div>
        </form>
      )}

      <form
        onSubmit={p.onJoinByCode}
        className="grid gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-12 text-xs items-end"
      >
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Tham gia lớp bằng Mã mời
          </label>
          <input
            value={p.joinCodeInput}
            onChange={(e) => p.setJoinCodeInput(e.target.value)}
            placeholder="VD: KS12A4B9"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono font-bold uppercase"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Email Phụ huynh (tùy chọn)
          </label>
          <input
            type="email"
            value={p.myParentEmail}
            onChange={(e) => p.setMyParentEmail(e.target.value)}
            placeholder="phuhuynh@gmail.com"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            SĐT / Zalo PH
          </label>
          <input
            value={p.myParentZalo}
            onChange={(e) => p.setMyParentZalo(e.target.value)}
            placeholder="09xxxxxxxx"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">
            Facebook / m.me PH
          </label>
          <input
            value={p.myParentMessenger}
            onChange={(e) => p.setMyParentMessenger(e.target.value)}
            placeholder="ten.phuhuynh"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 font-extrabold text-white hover:bg-slate-800 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Vào lớp</span>
          </button>
        </div>
      </form>
    </section>

    {p.banner && (
      <div
        className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
          p.banner.type === "ok"
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-red-200 bg-red-50 text-red-900"
        }`}
      >
        <span>{p.banner.text}</span>
        <button type="button" onClick={p.onDismissBanner} className="underline cursor-pointer">
          Đóng
        </button>
      </div>
    )}
  </>
);

export const ClassroomSidebarList: React.FC<{
  visibleClasses: VisibleClassSummary[];
  activeClassId: string;
  personaMode: PersonaMode;
  onSelectClass: (id: string) => void;
}> = ({ visibleClasses, activeClassId, personaMode, onSelectClass }) => (
  <aside className="lg:col-span-4 space-y-2.5">
    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 px-1">
      Danh sách lớp học ({visibleClasses.length})
    </div>
    {visibleClasses.length === 0 ? (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600 space-y-2">
        <p className="font-bold text-slate-800">Chưa có lớp học nào trong bộ lọc này.</p>
        <p>
          {personaMode === "teacher"
            ? "Bấm 'Tạo lớp học mới' ở trên để mở lớp và lấy mã mời gửi học sinh."
            : "Nhập mã mời lớp từ Thầy/Cô vào ô 'Tham gia lớp bằng Mã mời' phía trên."}
        </p>
      </div>
    ) : (
      visibleClasses.map((cls) => {
        const selected = cls.id === activeClassId;
        return (
          <button
            key={cls.id}
            type="button"
            onClick={() => onSelectClass(cls.id)}
            className={`w-full rounded-2xl border p-4 text-left transition space-y-2 cursor-pointer ${
              selected
                ? "border-blue-600 bg-blue-50/50"
                : "border-slate-200 bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-extrabold text-sm text-slate-900">{cls.name}</div>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-extrabold ${
                  cls.isTeacherOwner ? "bg-indigo-100 text-indigo-800" : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {cls.isTeacherOwner ? "Giáo viên" : "Học viên"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
              <span className="font-mono font-bold text-slate-800">{cls.academicYear}</span>
              <span>·</span>
              <span>{cls.semester}</span>
              {cls.code && (
                <>
                  <span>·</span>
                  <span className="font-mono font-bold text-blue-700">Mã: {cls.code}</span>
                </>
              )}
            </div>
            <div className="text-[11px] text-slate-500">
              GV phụ trách: {cls.teacherName}
              {cls.memberCount !== undefined ? ` · ${cls.memberCount} học sinh` : ""}
            </div>
          </button>
        );
      })
    )}
  </aside>
);
