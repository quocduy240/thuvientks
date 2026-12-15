import React from "react";
import { BookOpen, CheckCircle2, FolderOpen, Plus, Share2 } from "lucide-react";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import type {
  CanonicalQuestionDoc,
  ClassAssignmentDoc,
  MultipleChoiceQuestion,
  TargetStudentGroup,
} from "../../../vinatest/vinatest-types";

interface ActiveAssignmentRunnerProps {
  activeClassName: string;
  activeAssignment: ClassAssignmentDoc;
  questionLookup: Map<string, MultipleChoiceQuestion | CanonicalQuestionDoc>;
  answersMap: Record<string, string>;
  setAnswersMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  tfAnswersMap: Record<string, Record<string, boolean>>;
  setTfAnswersMap: React.Dispatch<React.SetStateAction<Record<string, Record<string, boolean>>>>;
  shortAnswersMap: Record<string, string>;
  setShortAnswersMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  essayExplanation: string;
  setEssayExplanation: (v: string) => void;
  onExit: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const ActiveAssignmentRunner: React.FC<ActiveAssignmentRunnerProps> = (p) => (
  <form
    onSubmit={p.onSubmit}
    className="rounded-2xl border border-blue-200 bg-white p-5 space-y-5"
  >
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
      <div>
        <div className="text-[11px] font-extrabold text-blue-700">
          ĐANG LÀM BÀI ĐƯỢC GIAO · {p.activeClassName}
        </div>
        <h2 className="text-base font-extrabold text-slate-900">{p.activeAssignment.title}</h2>
      </div>
      <button
        type="button"
        onClick={p.onExit}
        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
      >
        Quay lại danh sách
      </button>
    </div>

    <div className="space-y-4">
      {p.activeAssignment.questionIds.map((qid, idx) => {
        const q = p.questionLookup.get(qid);
        if (!q) return null;
        const fmt = q.format || "mcq";
        return (
          <div
            key={qid}
            className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-blue-800">
                Câu {idx + 1} (
                {fmt === "mcq" ? "Phần I" : fmt === "true_false" ? "Phần II Đúng/Sai" : "Phần III Trả lời ngắn"})
              </span>
              <span className="text-[11px] text-slate-500">{q.questionCategory || q.topic}</span>
            </div>
            <div className="text-sm text-slate-900 leading-relaxed">
              <MathRenderer text={q.content} />
            </div>

            {fmt === "mcq" && (
              <div className="grid gap-2 sm:grid-cols-2">
                {(q.options || []).map((opt) => {
                  const chosen = p.answersMap[q.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => p.setAnswersMap((prev) => ({ ...prev, [q.id]: opt.id }))}
                      className={`flex items-start gap-2 rounded-xl border p-2.5 text-left text-xs transition cursor-pointer ${
                        chosen
                          ? "border-blue-600 bg-blue-50 text-blue-950 font-bold"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <span className="font-mono font-extrabold">{opt.id}.</span>
                      <span>
                        <MathRenderer text={opt.text} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {fmt === "true_false" && (
              <div className="space-y-2">
                {(q.statements || []).map((st) => {
                  const cur = p.tfAnswersMap[q.id]?.[st.id];
                  return (
                    <div
                      key={st.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 text-xs"
                    >
                      <div className="flex-1 min-w-[200px]">
                        <strong className="font-mono">{st.id}) </strong>
                        <MathRenderer text={st.text} />
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            p.setTfAnswersMap((prev) => ({
                              ...prev,
                              [q.id]: { ...(prev[q.id] || {}), [st.id]: true },
                            }))
                          }
                          className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                            cur === true ? "bg-emerald-600 text-white" : "border border-slate-200 text-slate-700"
                          }`}
                        >
                          Đúng
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            p.setTfAnswersMap((prev) => ({
                              ...prev,
                              [q.id]: { ...(prev[q.id] || {}), [st.id]: false },
                            }))
                          }
                          className={`rounded-lg px-3 py-1 font-bold cursor-pointer ${
                            cur === false ? "bg-rose-600 text-white" : "border border-slate-200 text-slate-700"
                          }`}
                        >
                          Sai
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {fmt === "short_answer" && (
              <input
                value={p.shortAnswersMap[q.id] || ""}
                onChange={(e) =>
                  p.setShortAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                placeholder="Nhập đáp số của em (VD: 12.5 hoặc -4)..."
                className="w-60 rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold"
              />
            )}
          </div>
        );
      })}
    </div>

    <div className="space-y-1.5">
      <label className="block text-xs font-extrabold text-slate-800">
        Trình bày tóm tắt lời giải / Gửi câu hỏi nhờ AI &amp; Thầy chấm thêm (tùy chọn)
      </label>
      <textarea
        rows={3}
        value={p.essayExplanation}
        onChange={(e) => p.setEssayExplanation(e.target.value)}
        placeholder="Em có thể ghi các bước giải tự luận hoặc nêu phần em còn phân vân để AI và Thầy/Cô góp ý sát nhất..."
        className="w-full rounded-xl border border-slate-300 p-3 text-xs"
      />
    </div>

    <div className="flex justify-end gap-2">
      <button
        type="submit"
        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
      >
        <CheckCircle2 className="h-4 w-4" />
        <span>Nộp bài &amp; Chấm điểm</span>
      </button>
    </div>
  </form>
);

interface AssignmentsListTabProps {
  isClassTeacher: boolean;
  activeLinkedGcCourse?: { courseId: string; courseName: string; driveFolderUrl?: string };
  showQuickAssign: boolean;
  setShowQuickAssign: React.Dispatch<React.SetStateAction<boolean>>;
  quickAssignTitle: string;
  setQuickAssignTitle: (v: string) => void;
  quickAssignTarget: "all" | TargetStudentGroup;
  setQuickAssignTarget: (v: "all" | TargetStudentGroup) => void;
  quickAssignCount: number;
  setQuickAssignCount: (v: number) => void;
  visibleAssignments: ClassAssignmentDoc[];
  onOpenGcShareModal: (kind: "courseWork" | "material") => void;
  onQuickCreateAssignment: (e: React.FormEvent) => void;
  onStartAssignment: (asg: ClassAssignmentDoc) => void;
}

export const AssignmentsListTab: React.FC<AssignmentsListTabProps> = (p) => (
  <div className="space-y-3">
    {p.activeLinkedGcCourse && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs">
        <span className="font-bold text-emerald-900">
          Đã liên kết Google Classroom: <strong>{p.activeLinkedGcCourse.courseName}</strong>
        </span>
        {p.activeLinkedGcCourse.driveFolderUrl && (
          <a
            href={p.activeLinkedGcCourse.driveFolderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-extrabold text-blue-700 underline"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Mở thư mục Drive lớp</span>
          </a>
        )}
      </div>
    )}

    {p.isClassTeacher && (
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => p.onOpenGcShareModal("material")}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>Chia sẻ Học liệu / Đề (Cả lớp / Từng HS)</span>
        </button>
        <button
          type="button"
          onClick={() => p.setShowQuickAssign((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-indigo-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Giao đề nhanh cho lớp</span>
        </button>
      </div>
    )}

    {p.showQuickAssign && p.isClassTeacher && (
      <form
        onSubmit={p.onQuickCreateAssignment}
        className="grid gap-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 sm:grid-cols-12 text-xs items-end"
      >
        <div className="sm:col-span-5">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Tên bài giao</label>
          <input
            value={p.quickAssignTitle}
            onChange={(e) => p.setQuickAssignTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Nhóm học sinh</label>
          <select
            value={p.quickAssignTarget}
            onChange={(e) => p.setQuickAssignTarget(e.target.value as "all" | TargetStudentGroup)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-semibold"
          >
            <option value="all">Toàn lớp</option>
            <option value="Chính khóa">Chính khóa</option>
            <option value="Bù lỗ hổng">Bù lỗ hổng</option>
            <option value="Bứt phá 9+">Bứt phá 9+</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600 mb-1">Số câu</label>
          <input
            type="number"
            min={2}
            max={20}
            value={p.quickAssignCount}
            onChange={(e) => p.setQuickAssignCount(Number(e.target.value) || 5)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono font-bold"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-700 py-2 font-extrabold text-white cursor-pointer"
          >
            Phát hành
          </button>
        </div>
      </form>
    )}

    {p.visibleAssignments.length === 0 ? (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        Lớp học chưa có bài giao nào phù hợp với nhóm của bạn.
      </div>
    ) : (
      p.visibleAssignments.map((asg) => (
        <div
          key={asg.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-800">
                Nhóm: {asg.targetGroup === "all" ? "Cả lớp" : asg.targetGroup}
              </span>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                {asg.questionIds.length} câu · {asg.durationMinutes} phút
              </span>
              {asg.dueDate && <span className="text-[11px] text-slate-500">Hạn: {asg.dueDate}</span>}
            </div>
            <div className="text-sm font-extrabold text-slate-900">{asg.title}</div>
          </div>

          <button
            type="button"
            onClick={() => p.onStartAssignment(asg)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{p.isClassTeacher ? "Xem / Làm thử" : "Làm bài ngay"}</span>
          </button>
        </div>
      ))
    )}
  </div>
);
