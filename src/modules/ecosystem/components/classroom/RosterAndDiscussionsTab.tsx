import React from "react";
import { Send, Share2 } from "lucide-react";
import { MathToolbar } from "../../../../components/MathToolbar";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import {
  acknowledgeParentReportReply,
  updateRosterMemberByTeacher,
} from "../../../../services/firestoreEcosystem";
import type {
  ClassDiscussionDoc,
  ClassDiscussionReplyDoc,
  ClassRosterMemberDoc,
  ParentReportDoc,
  ParentReportReplyDoc,
  TargetStudentGroup,
} from "../../../vinatest/vinatest-types";

interface RosterTabProps {
  uid: string;
  activeClassId: string;
  activeClassName: string;
  activeClassCode: string;
  isClassTeacher: boolean;
  roster: ClassRosterMemberDoc[];
  activeClassReports: ParentReportDoc[];
  reportRepliesMap: Record<string, ParentReportReplyDoc[]>;
  batchReportBusy: boolean;
  editingMemberId: string | null;
  setEditingMemberId: (id: string | null) => void;
  memberDraft: {
    targetGroup: TargetStudentGroup;
    parentEmail: string;
    parentZalo: string;
    parentMessenger: string;
  };
  setMemberDraft: React.Dispatch<
    React.SetStateAction<{
      targetGroup: TargetStudentGroup;
      parentEmail: string;
      parentZalo: string;
      parentMessenger: string;
    }>
  >;
  onBatchWeeklyReports: () => void;
  onOpenReportModal: (member: ClassRosterMemberDoc) => void;
}

export const RosterTab: React.FC<RosterTabProps> = (p) => (
  <div className="space-y-3">
    {p.isClassTeacher && p.roster.length > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-slate-800/70 px-4 py-2.5 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          Phát hành phiếu báo cáo tuần cho toàn bộ{" "}
          <strong className="font-mono">{p.roster.length}</strong> học sinh lớp {p.activeClassName}
        </span>
        <button
          type="button"
          disabled={p.batchReportBusy}
          onClick={p.onBatchWeeklyReports}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 font-extrabold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>{p.batchReportBusy ? "Đang tạo hàng loạt..." : "Tạo nhanh Báo cáo Cả lớp"}</span>
        </button>
      </div>
    )}

    {p.isClassTeacher &&
      p.activeClassReports.some((r) => (p.reportRepliesMap[r.id] || []).length > 0) && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/30 p-3.5 space-y-2 text-xs">
          <div className="font-extrabold text-emerald-900 dark:text-emerald-300">
            Phản hồi mới từ Phụ huynh
          </div>
          {p.activeClassReports.map((rep) =>
            (p.reportRepliesMap[rep.id] || []).map((reply) => (
              <div
                key={reply.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {reply.parentName} (HS: {rep.studentName})
                  </div>
                  <div className="text-slate-700 dark:text-slate-300 mt-0.5">{reply.message}</div>
                </div>
                {reply.acknowledgedByTeacher ? (
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    ✓ Đã tiếp nhận
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => acknowledgeParentReportReply(rep.id, reply.id)}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    Đánh dấu đã đọc
                  </button>
                )}
              </div>
            )),
          )}
        </div>
      )}

    {p.roster.length === 0 ? (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
        Chưa có học sinh nào tham gia lớp. Hãy chia sẻ mã lớp{" "}
        <strong className="font-mono text-blue-700">{p.activeClassCode}</strong> cho học sinh!
      </div>
    ) : (
      p.roster.map((m) => {
        const isEditing = p.editingMemberId === m.studentId;
        return (
          <div key={m.studentId} className="rounded-xl border border-slate-200 p-4 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-sm text-slate-900">{m.studentName}</div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                  <span className="rounded bg-blue-50 px-2 py-0.5 font-bold text-blue-800">
                    Nhóm: {m.targetGroup}
                  </span>
                  {(p.isClassTeacher || m.studentId === p.uid) && (
                    <>
                      {m.parentEmail && <span>Email PH: {m.parentEmail}</span>}
                      {m.parentZalo && <span>· Zalo: {m.parentZalo}</span>}
                      {m.parentMessenger && <span>· m.me/{m.parentMessenger}</span>}
                    </>
                  )}
                </div>
              </div>

              {p.isClassTeacher && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        p.setEditingMemberId(null);
                      } else {
                        p.setEditingMemberId(m.studentId);
                        p.setMemberDraft({
                          targetGroup: m.targetGroup,
                          parentEmail: m.parentEmail || "",
                          parentZalo: m.parentZalo || "",
                          parentMessenger: m.parentMessenger || "",
                        });
                      }
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {isEditing ? "Đóng" : "Phân nhóm / Sửa liên hệ"}
                  </button>
                  <button
                    type="button"
                    onClick={() => p.onOpenReportModal(m)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Gửi Báo cáo Phụ huynh</span>
                  </button>
                </div>
              )}
            </div>

            {isEditing && p.isClassTeacher && (
              <div className="grid gap-2 sm:grid-cols-12 border-t border-slate-100 pt-2.5">
                <select
                  value={p.memberDraft.targetGroup}
                  onChange={(e) =>
                    p.setMemberDraft({
                      ...p.memberDraft,
                      targetGroup: e.target.value as TargetStudentGroup,
                    })
                  }
                  className="sm:col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 font-semibold"
                >
                  <option value="Chính khóa">Chính khóa</option>
                  <option value="Bù lỗ hổng">Bù lỗ hổng</option>
                  <option value="Bứt phá 9+">Bứt phá 9+</option>
                </select>
                <input
                  value={p.memberDraft.parentEmail}
                  onChange={(e) => p.setMemberDraft({ ...p.memberDraft, parentEmail: e.target.value })}
                  placeholder="Email phụ huynh"
                  className="sm:col-span-3 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <input
                  value={p.memberDraft.parentZalo}
                  onChange={(e) => p.setMemberDraft({ ...p.memberDraft, parentZalo: e.target.value })}
                  placeholder="SĐT / Zalo"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                />
                <input
                  value={p.memberDraft.parentMessenger}
                  onChange={(e) =>
                    p.setMemberDraft({ ...p.memberDraft, parentMessenger: e.target.value })
                  }
                  placeholder="Messenger ID"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await updateRosterMemberByTeacher(p.activeClassId, m.studentId, {
                      studentName: m.studentName,
                      ...p.memberDraft,
                    });
                    p.setEditingMemberId(null);
                  }}
                  className="sm:col-span-2 rounded-lg bg-emerald-600 py-1.5 font-bold text-white cursor-pointer"
                >
                  Lưu
                </button>
              </div>
            )}
          </div>
        );
      })
    )}
  </div>
);

interface DiscussionsTabProps {
  isClassTeacher: boolean;
  discussionInput: string;
  setDiscussionInput: (v: string) => void;
  discussionAnonymous: boolean;
  setDiscussionAnonymous: (v: boolean) => void;
  discussions: ClassDiscussionDoc[];
  repliesMap: Record<string, ClassDiscussionReplyDoc[]>;
  replyDrafts: Record<string, string>;
  setReplyDrafts: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onPostDiscussion: (e: React.FormEvent) => void;
  onLoadReplies: (discussionId: string) => void;
  onSendReply: (discussionId: string) => void;
}

export const DiscussionsTab: React.FC<DiscussionsTabProps> = (p) => (
  <div className="space-y-4">
    <form onSubmit={p.onPostDiscussion} className="space-y-2 text-xs">
      <MathToolbar
        compact
        value={p.discussionInput}
        onInsert={(nextVal: string) => p.setDiscussionInput(nextVal)}
      />
      <textarea
        rows={2}
        value={p.discussionInput}
        onChange={(e) => p.setDiscussionInput(e.target.value)}
        placeholder="Đặt câu hỏi thảo luận bài học hoặc thông báo cho cả lớp (hỗ trợ LaTeX $...$)..."
        className="w-full rounded-xl border border-slate-300 p-3"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!p.isClassTeacher ? (
          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={p.discussionAnonymous}
              onChange={(e) => p.setDiscussionAnonymous(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-700"
            />
            <span>Đăng câu hỏi ẩn danh để tự tin trao đổi</span>
          </label>
        ) : (
          <span className="text-[11px] font-bold text-indigo-700">
            Đăng với tư cách Giáo viên phụ trách
          </span>
        )}
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Gửi lên lớp</span>
        </button>
      </div>
    </form>

    <div className="space-y-3">
      {p.discussions.map((d) => {
        const replies = p.repliesMap[d.id];
        return (
          <div key={d.id} className="rounded-xl border border-slate-200 p-4 text-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900">{d.authorAlias}</span>
              <button
                type="button"
                onClick={() => p.onLoadReplies(d.id)}
                className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
              >
                {replies ? `Phản hồi (${replies.length})` : "Xem & Trả lời"}
              </button>
            </div>
            <div className="text-slate-800 leading-relaxed">
              <MathRenderer text={d.content} />
            </div>

            {replies && (
              <div className="space-y-2 border-t border-slate-100 pt-2.5 pl-3">
                {replies.map((r) => (
                  <div key={r.id} className="rounded-lg bg-slate-50 p-2.5">
                    <span className={`font-extrabold ${r.isTeacher ? "text-blue-700" : "text-slate-900"}`}>
                      {r.authorName}
                      {r.isTeacher ? " (Giáo viên)" : ""}:{" "}
                    </span>
                    <MathRenderer text={r.content} />
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    value={p.replyDrafts[d.id] || ""}
                    onChange={(e) =>
                      p.setReplyDrafts((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder="Viết phản hồi..."
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => p.onSendReply(d.id)}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Gửi
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
);
