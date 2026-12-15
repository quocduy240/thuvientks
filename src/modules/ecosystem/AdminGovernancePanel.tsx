import React, { useState } from "react";
import {
  Activity,
  BarChart3,
  ClipboardList,
  Cloud,
  Download,
  HeartHandshake,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  UserCheck,
} from "lucide-react";
import type { MultipleChoiceQuestion, PeerHelpTicketDoc } from "../vinatest/vinatest-types";
import { AdminCloudflareTab } from "./components/admin/AdminCloudflareTab";
import { AdminEntitlementsTab } from "./components/admin/AdminEntitlementsTab";
import {
  AdminAnalyticsTab,
  AdminExecutiveTab,
} from "./components/admin/AdminExecutiveAndAnalyticsTabs";
import { AdminModals } from "./components/admin/AdminModals";
import { AdminRbacTab } from "./components/admin/AdminRbacTab";
import { AdminReportsAndAuditTab } from "./components/admin/AdminReportsAndAuditTab";
import { AdminTriageTab } from "./components/admin/AdminTriageTab";
import { useAdminCloudflareSync } from "./hooks/useAdminCloudflareSync";
import { type AdminWorkspaceTab, useAdminGovernance } from "./hooks/useAdminGovernance";

export interface AdminGovernancePanelProps {
  uid: string | null;
  displayName: string;
  email: string | null;
  isAdmin: boolean;
  seedQuestions: MultipleChoiceQuestion[];
  helpTickets: PeerHelpTicketDoc[];
  onRequireSignIn: () => void;
}

export const AdminGovernancePanel: React.FC<AdminGovernancePanelProps> = ({
  uid,
  displayName,
  email,
  isAdmin,
  seedQuestions,
  helpTickets,
  onRequireSignIn,
}) => {
  const [workspace, setWorkspace] = useState<AdminWorkspaceTab>("executive");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const gov = useAdminGovernance({
    uid,
    displayName,
    email,
    isAdmin,
    seedQuestions,
    helpTickets,
    setNotice,
  });

  const sync = useAdminCloudflareSync({
    uid,
    displayName,
    isAdmin,
    setNotice,
  });

  if (!uid) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-4">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-900 dark:bg-blue-700 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
            Cổng Điều Hành &amp; Quản Trị Hệ Thống Toán Khai Sáng
          </h2>
          <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Vui lòng đăng nhập bằng tài khoản Quản trị viên được ủy quyền để truy cập bảng phân
            quyền, điều phối hỗ trợ, kiểm định kho đề và báo cáo điều hành.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-800 cursor-pointer"
          >
            Đăng nhập tài khoản Quản trị
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-3xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            Không đủ quyền truy cập Phân hệ Quản trị
          </h2>
          <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Tài khoản <strong>{email || displayName}</strong> chưa được cấp quyền Quản trị viên trong
            hệ thống bảo mật Firestore. Hãy liên hệ Quản trị viên Gốc để được phân quyền.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-20">
      <div className={gov.showExecPrintModal ? "print:hidden space-y-5" : "space-y-5"}>
        <section className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-slate-900 dark:bg-blue-700 text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Trung tâm Điều hành Giáo dục · Toán Khai Sáng
                </div>
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
                  Quản Trị Vận Hành, Phân Quyền &amp; Phân Tích Học Thuật
                </h1>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Điều hành viên: <strong className="text-slate-800 dark:text-slate-200">{displayName}</strong> ·{" "}
                  <span className="font-mono">{email}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void gov.handlePrintExecutiveReport()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                <Printer className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                <span>In Báo cáo A4</span>
              </button>
              <button
                type="button"
                onClick={() => void gov.handleExportUsersCsv()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-slate-800 dark:hover:bg-blue-600 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Xuất CSV Nhân sự</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-slate-200 dark:border-slate-800 pt-3">
            {[
              { id: "executive" as AdminWorkspaceTab, label: "Tổng quan Điều hành", icon: Activity },
              {
                id: "rbac" as AdminWorkspaceTab,
                label: `Thành viên & Duyệt quyền (${gov.metrics.totalUsers}${
                  gov.pendingMembersCount > 0 ? ` · ${gov.pendingMembersCount} chờ` : ""
                })`,
                icon: UserCheck,
              },
              {
                id: "entitlements" as AdminWorkspaceTab,
                label: "Cấu hình Miễn phí / Đóng phí",
                icon: Sliders,
              },
              {
                id: "triage" as AdminWorkspaceTab,
                label: `Điều phối & Kiểm định (${gov.metrics.openTickets + gov.metrics.cloudDraft})`,
                icon: HeartHandshake,
              },
              { id: "analytics" as AdminWorkspaceTab, label: "Phân tích Học thuật", icon: BarChart3 },
              {
                id: "reports" as AdminWorkspaceTab,
                label: `Báo cáo & Nhật ký (${gov.sortedAuditLogs.length})`,
                icon: ClipboardList,
              },
              {
                id: "cloudflare" as AdminWorkspaceTab,
                label: "Cloudflare, AI Solver & Live",
                icon: Cloud,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = workspace === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkspace(tab.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer ${
                    active
                      ? "bg-blue-700 text-white"
                      : "border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {notice && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-bold ${
                notice.type === "ok"
                  ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200"
                  : "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200"
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
                Đóng
              </button>
            </div>
          )}
        </section>

        {workspace === "executive" && (
          <AdminExecutiveTab
            metrics={gov.metrics}
            classroomsCount={gov.allClassrooms.length}
            atRiskLearners={gov.atRiskLearners}
            mentorCandidates={gov.mentorCandidates}
          />
        )}

        {workspace === "rbac" && (
          <AdminRbacTab
            uid={uid}
            email={email}
            busyId={gov.busyId}
            allUsersCount={gov.allUsers.length}
            allAdminsCount={gov.allAdmins.length}
            pendingMembersCount={gov.pendingMembersCount}
            filteredUsers={gov.filteredUsers}
            adminUidSet={gov.adminUidSet}
            adminEmailByUid={gov.adminEmailByUid}
            userSearch={gov.userSearch}
            setUserSearch={gov.setUserSearch}
            roleFilter={gov.roleFilter}
            setRoleFilter={gov.setRoleFilter}
            accessFilter={gov.accessFilter}
            setAccessFilter={gov.setAccessFilter}
            planFilter={gov.planFilter}
            setPlanFilter={gov.setPlanFilter}
            statusFilter={gov.statusFilter}
            setStatusFilter={gov.setStatusFilter}
            onRoleChange={gov.handleRoleChange}
            onToggleAccountStatus={gov.handleToggleAccountStatus}
            onToggleAdminGrant={gov.handleToggleAdminGrant}
            onReviewMemberAccess={gov.handleReviewMemberAccess}
            onOpenEvidenceModal={gov.handleOpenEvidenceModal}
          />
        )}

        {workspace === "entitlements" && (
          <AdminEntitlementsTab
            entitlementDraft={gov.entitlementDraft}
            setEntitlementDraft={gov.setEntitlementDraft}
            savingEntitlements={gov.savingEntitlements}
            onSaveEntitlementConfig={gov.handleSaveEntitlementConfig}
          />
        )}

        {workspace === "triage" && (
          <AdminTriageTab
            busyId={gov.busyId}
            triageSubTab={gov.triageSubTab}
            setTriageSubTab={gov.setTriageSubTab}
            helpTicketsCount={helpTickets.length}
            allQuestionsCount={gov.allQuestions.length}
            openTickets={gov.metrics.openTickets}
            inProgressTickets={gov.metrics.inProgressTickets}
            resolvedTickets={gov.metrics.resolvedTickets}
            cloudDraft={gov.metrics.cloudDraft}
            cloudApproved={gov.metrics.cloudApproved}
            ticketStatusFilter={gov.ticketStatusFilter}
            setTicketStatusFilter={gov.setTicketStatusFilter}
            filteredTickets={gov.filteredTickets}
            mentorCandidates={gov.mentorCandidates}
            reassignHelperByTicket={gov.reassignHelperByTicket}
            setReassignHelperByTicket={gov.setReassignHelperByTicket}
            questionSearch={gov.questionSearch}
            setQuestionSearch={gov.setQuestionSearch}
            questionStatusFilter={gov.questionStatusFilter}
            setQuestionStatusFilter={gov.setQuestionStatusFilter}
            filteredQuestions={gov.filteredQuestions}
            confirmDeleteQId={gov.confirmDeleteQId}
            setConfirmDeleteQId={gov.setConfirmDeleteQId}
            onTriageTicket={gov.handleTriageTicket}
            onReviewQuestion={gov.handleReviewQuestion}
            onDeleteQuestion={gov.handleDeleteQuestion}
          />
        )}

        {workspace === "analytics" && (
          <AdminAnalyticsTab
            coverageMatrix={gov.coverageMatrix}
            allClassroomsCount={gov.allClassrooms.length}
            academicYears={gov.academicYears}
            yearFilter={gov.yearFilter}
            setYearFilter={gov.setYearFilter}
            classroomRows={gov.classroomRows}
          />
        )}

        {workspace === "reports" && (
          <AdminReportsAndAuditTab
            allUsersCount={gov.allUsers.length}
            classroomRowsCount={gov.classroomRows.length}
            sortedAuditLogs={gov.sortedAuditLogs}
            onPrintExecutiveReport={gov.handlePrintExecutiveReport}
            onExportUsersCsv={gov.handleExportUsersCsv}
            onExportClassroomsCsv={gov.handleExportClassroomsCsv}
          />
        )}

        {workspace === "cloudflare" && (
          <AdminCloudflareTab
            uid={uid}
            displayName={displayName}
            metricsSummary={gov.metrics}
            classroomRows={gov.classroomRows}
            sync={sync}
          />
        )}
      </div>

      <AdminModals
        showExecPrintModal={gov.showExecPrintModal}
        onCloseExecPrintModal={() => gov.setShowExecPrintModal(false)}
        displayName={displayName}
        email={email}
        metrics={gov.metrics}
        inspectEvidence={gov.inspectEvidence}
        onCloseInspectEvidence={() => gov.setInspectEvidence(null)}
        onReviewMemberAccess={gov.handleReviewMemberAccess}
      />
    </div>
  );
};
