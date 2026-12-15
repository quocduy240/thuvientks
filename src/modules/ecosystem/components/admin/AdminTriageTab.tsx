import React from "react";
import { CheckCircle2, Filter, Trash2 } from "lucide-react";
import { MathRenderer } from "../../../vinatest/MathRenderer";
import type {
  CanonicalQuestionDoc,
  PeerHelpTicketDoc,
  UserProfileDoc,
} from "../../../vinatest/vinatest-types";
import {
  ADMIN_PERSONA_LABELS,
  ADMIN_SUBJECT_NAMES,
  formatTimestampVi,
} from "../../hooks/useAdminGovernance";

interface AdminTriageTabProps {
  busyId: string | null;
  triageSubTab: "tickets" | "questions";
  setTriageSubTab: (tab: "tickets" | "questions") => void;
  helpTicketsCount: number;
  allQuestionsCount: number;
  openTickets: number;
  inProgressTickets: number;
  resolvedTickets: number;
  cloudDraft: number;
  cloudApproved: number;
  ticketStatusFilter: "all" | "open" | "in_progress" | "resolved";
  setTicketStatusFilter: (val: "all" | "open" | "in_progress" | "resolved") => void;
  filteredTickets: PeerHelpTicketDoc[];
  mentorCandidates: UserProfileDoc[];
  reassignHelperByTicket: Record<string, string>;
  setReassignHelperByTicket: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  questionSearch: string;
  setQuestionSearch: (val: string) => void;
  questionStatusFilter: "all" | "draft" | "approved";
  setQuestionStatusFilter: (val: "all" | "draft" | "approved") => void;
  filteredQuestions: CanonicalQuestionDoc[];
  confirmDeleteQId: string | null;
  setConfirmDeleteQId: (id: string | null) => void;
  onTriageTicket: (
    ticket: PeerHelpTicketDoc,
    nextStatus: "open" | "in_progress" | "resolved",
  ) => Promise<void>;
  onReviewQuestion: (q: CanonicalQuestionDoc, nextStatus: "approved" | "draft") => Promise<void>;
  onDeleteQuestion: (q: CanonicalQuestionDoc) => Promise<void>;
}

export const AdminTriageTab: React.FC<AdminTriageTabProps> = ({
  busyId,
  triageSubTab,
  setTriageSubTab,
  helpTicketsCount,
  allQuestionsCount,
  openTickets,
  inProgressTickets,
  resolvedTickets,
  cloudDraft,
  cloudApproved,
  ticketStatusFilter,
  setTicketStatusFilter,
  filteredTickets,
  mentorCandidates,
  reassignHelperByTicket,
  setReassignHelperByTicket,
  questionSearch,
  setQuestionSearch,
  questionStatusFilter,
  setQuestionStatusFilter,
  filteredQuestions,
  confirmDeleteQId,
  setConfirmDeleteQId,
  onTriageTicket,
  onReviewQuestion,
  onDeleteQuestion,
}) => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setTriageSubTab("tickets")}
        className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
          triageSubTab === "tickets"
            ? "bg-blue-700 text-white"
            : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        }`}
      >
        Điều phối Phiếu Trợ giúp ({helpTicketsCount})
      </button>
      <button
        type="button"
        onClick={() => setTriageSubTab("questions")}
        className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
          triageSubTab === "questions"
            ? "bg-blue-700 text-white"
            : "border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
        }`}
      >
        Kiểm định Kho Câu hỏi Cloud ({allQuestionsCount})
      </button>
    </div>

    {triageSubTab === "tickets" && (
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Điều phối Hàng đợi Hỗ trợ Học sinh 1-1
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phân công giáo viên / tình nguyện viên vào các phiếu chưa có người nhận hoặc đóng phiếu đã hoàn tất.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={ticketStatusFilter}
              onChange={(e) =>
                setTicketStatusFilter(e.target.value as "all" | "open" | "in_progress" | "resolved")
              }
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="all">Tất cả ({helpTicketsCount})</option>
              <option value="open">Đang chờ ({openTickets})</option>
              <option value="in_progress">Đang kèm ({inProgressTickets})</option>
              <option value="resolved">Đã xong ({resolvedTickets})</option>
            </select>
          </div>
        </div>

        {filteredTickets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
            Không có phiếu trợ giúp nào trong bộ lọc này.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((ticket) => (
              <div
                key={ticket.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    <span>{ticket.requesterName}</span>
                    <span className="text-slate-400"> · </span>
                    <span>{ADMIN_SUBJECT_NAMES[ticket.subjectId] || ticket.subjectId}</span>
                    <span className="text-slate-400"> · </span>
                    <span
                      className={`font-extrabold ${
                        ticket.status === "open"
                          ? "text-amber-700 dark:text-amber-400"
                          : ticket.status === "in_progress"
                            ? "text-blue-700 dark:text-blue-400"
                            : "text-emerald-700 dark:text-emerald-400"
                      }`}
                    >
                      {ticket.status === "open"
                        ? "Chờ điều phối"
                        : ticket.status === "in_progress"
                          ? `Đang kèm: ${ticket.assignedHelperName || "Cố vấn"}`
                          : "Đã hoàn tất"}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {formatTimestampVi(ticket.updatedAt || ticket.createdAt)}
                  </span>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-slate-800 dark:text-slate-200">
                  <MathRenderer text={ticket.questionContent} />
                  {ticket.studentAttemptNote && (
                    <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Ghi chú HS: {ticket.studentAttemptNote}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={reassignHelperByTicket[ticket.id] || ""}
                      onChange={(e) =>
                        setReassignHelperByTicket((prev) => ({
                          ...prev,
                          [ticket.id]: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <option value="">-- Chọn GV / TNV điều phối --</option>
                      {mentorCandidates.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.displayName} ({ADMIN_PERSONA_LABELS[m.personaMode]} · {m.mentorXp || 0} M-XP)
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busyId === ticket.id || !reassignHelperByTicket[ticket.id]}
                      onClick={() => void onTriageTicket(ticket, "in_progress")}
                      className="rounded-lg bg-blue-700 px-3 py-1.5 font-extrabold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
                    >
                      Phân công kèm
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {ticket.status !== "resolved" ? (
                      <button
                        type="button"
                        disabled={busyId === ticket.id}
                        onClick={() => void onTriageTicket(ticket, "resolved")}
                        className="rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 font-extrabold text-emerald-800 dark:text-emerald-200 cursor-pointer"
                      >
                        Đóng phiếu hoàn tất
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === ticket.id}
                        onClick={() => void onTriageTicket(ticket, "open")}
                        className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        Mở lại phiếu
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    )}

    {triageSubTab === "questions" && (
      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
              Kiểm định Chất lượng Kho Câu hỏi Chuẩn Hóa
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Phê duyệt câu hỏi từ giáo viên trước khi đưa vào Kho Đáp Án Chuẩn dùng cho AI chấm bài.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={questionSearch}
              onChange={(e) => setQuestionSearch(e.target.value)}
              placeholder="Lọc nội dung, tác giả, chuyên đề..."
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            <select
              value={questionStatusFilter}
              onChange={(e) => setQuestionStatusFilter(e.target.value as "all" | "draft" | "approved")}
              className="rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="all">Tất cả ({allQuestionsCount})</option>
              <option value="draft">Bản nháp chờ duyệt ({cloudDraft})</option>
              <option value="approved">Đã duyệt chuẩn ({cloudApproved})</option>
            </select>
          </div>
        </div>

        {filteredQuestions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 py-8 text-center text-xs text-slate-500">
            Chưa có câu hỏi Cloud nào phù hợp bộ lọc.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredQuestions.slice(0, 40).map((q) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-700 dark:text-slate-300">
                    <span className="text-slate-900 dark:text-slate-100">{q.authorName}</span>
                    {" · "}
                    <span>{ADMIN_SUBJECT_NAMES[q.subjectId] || q.subjectId}</span>
                    {" · "}
                    <span>{q.format || "mcq"}</span>
                    {" · "}
                    <span
                      className={
                        q.approvalStatus === "approved"
                          ? "text-emerald-700 dark:text-emerald-400 font-extrabold"
                          : "text-amber-700 dark:text-amber-400 font-extrabold"
                      }
                    >
                      {q.approvalStatus === "approved"
                        ? `Đã duyệt (${q.approvedBy || "GV"})`
                        : "Bản nháp"}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{q.id}</span>
                </div>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-3 text-slate-900 dark:text-slate-100">
                  <MathRenderer text={q.content} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-slate-500">
                    Chuyên đề: {q.questionCategory || q.topic || "Tổng hợp"} · Độ khó: {q.difficulty}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {q.approvalStatus === "draft" ? (
                      <button
                        type="button"
                        disabled={busyId === q.id}
                        onClick={() => void onReviewQuestion(q, "approved")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Phê duyệt chuẩn</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === q.id}
                        onClick={() => void onReviewQuestion(q, "draft")}
                        className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                      >
                        Thu hồi về Nháp
                      </button>
                    )}

                    {confirmDeleteQId === q.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === q.id}
                          onClick={() => void onDeleteQuestion(q)}
                          className="rounded-lg bg-red-600 px-2.5 py-1.5 font-extrabold text-white cursor-pointer"
                        >
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteQId(null)}
                          className="rounded-lg border border-slate-300 px-2 py-1.5 font-bold text-slate-600 cursor-pointer"
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteQId(q.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 font-bold text-red-700 dark:text-red-300 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    )}
  </div>
);
