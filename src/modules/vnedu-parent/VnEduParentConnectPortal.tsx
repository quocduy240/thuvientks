"use client";

import React from "react";
import { Bell, QrCode, Sparkles, Users } from "lucide-react";
import type { LinkedChildProfile } from "./vnedu-parent-types";
import { useVnEduPortal, type VnEduScreenTab } from "./hooks/useVnEduPortal";
import {
  VnEduChildSwitcherTab,
  VnEduFloatingAiPopover,
  VnEduHeader,
} from "./components/VnEduHeaderAndSwitcherTab";
import { VnEduGradebookTab, VnEduHomeDashboardTab } from "./components/VnEduHomeAndGradesTab";
import {
  VnEduAttendanceAndTimetableTab,
  VnEduMessagesInboxTab,
} from "./components/VnEduMessagesAndAttendanceTab";
import {
  VnEduReceiptModal,
  VnEduTuitionTab,
} from "./components/VnEduTuitionAndReceiptModal";
import { VnEduPreschoolSuiteTab } from "./components/VnEduPreschoolSuiteTab";

export type { VnEduScreenTab };

export interface VnEduParentConnectPortalProps {
  currentUser?: {
    uid?: string;
    displayName?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } | null;
  tenantId?: string;
  compactEmbed?: boolean;
  onOpenPracticeExamForChild?: (params: {
    child: LinkedChildProfile;
    examId?: string;
    weakSkill?: string;
  }) => void;
}

export const VnEduParentConnectPortal: React.FC<VnEduParentConnectPortalProps> = ({
  currentUser,
  tenantId = "tks-national",
  compactEmbed = false,
  onOpenPracticeExamForChild,
}) => {
  const portal = useVnEduPortal({ currentUser, tenantId });
  const { activeChild } = portal;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col relative">
      <div className={portal.receiptModalInvoice ? "print:hidden" : ""}>
        {portal.toastMsg && (
          <div className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-md bg-slate-900 dark:bg-slate-800 text-white px-4 py-3 rounded-2xl shadow-2xl border border-slate-700 flex items-center gap-3 print:hidden">
            <Bell className="h-4 w-4 text-amber-400 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold leading-snug">{portal.toastMsg}</p>
          </div>
        )}

        {!compactEmbed && (
          <button
            type="button"
            onClick={() => portal.setShowFloatingAiBot((p) => !p)}
            title="Phân tích nhanh học tập"
            className="fixed right-4 bottom-20 md:bottom-6 z-40 min-h-[44px] px-3.5 py-2 rounded-full bg-blue-700 hover:bg-blue-800 text-white shadow-xl border border-white/20 flex items-center gap-1.5 cursor-pointer print:hidden"
          >
            <Sparkles className="h-4 w-4" />
            <span className="text-xs font-extrabold">Gợi ý AI</span>
          </button>
        )}

        {portal.showFloatingAiBot && activeChild && (
          <VnEduFloatingAiPopover
            activeChild={activeChild}
            childGrades={portal.childGrades}
            onClose={() => portal.setShowFloatingAiBot(false)}
            onAssignPractice={() => {
              portal.setShowFloatingAiBot(false);
              onOpenPracticeExamForChild?.({
                child: activeChild,
                examId: portal.childGrades[0]?.recommendedPracticeExamId || "azt-doc-10279",
                weakSkill: portal.childGrades[0]?.weakMicroSkills?.[0] || "Toán thực tế",
              });
            }}
            onViewGrades={() => {
              portal.setShowFloatingAiBot(false);
              portal.setActiveTab("gradebook");
            }}
          />
        )}

        <VnEduHeader
          displayName={currentUser?.displayName}
          db={portal.db}
          activeChild={activeChild}
          isPreschoolTheme={portal.isPreschoolTheme}
          activeTab={portal.activeTab}
          setActiveTab={portal.setActiveTab}
          childMessagesCount={portal.childMessages.length}
          onSyncWithAzota={portal.handleManualSyncWithAzota}
        />

        <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-6">
          {portal.activeTab === "multi_child_switcher" && (
            <VnEduChildSwitcherTab
              db={portal.db}
              activeChild={activeChild}
              linkMode={portal.linkMode}
              setLinkMode={portal.setLinkMode}
              qrInviteInput={portal.qrInviteInput}
              setQrInviteInput={portal.setQrInviteInput}
              linkStudentCode={portal.linkStudentCode}
              setLinkStudentCode={portal.setLinkStudentCode}
              linkClassCode={portal.linkClassCode}
              setLinkClassCode={portal.setLinkClassCode}
              linkStudentName={portal.linkStudentName}
              setLinkStudentName={portal.setLinkStudentName}
              linkingBusy={portal.linkingBusy}
              onSwitchChild={portal.handleSwitchChild}
              onLinkByQrToken={portal.handleLinkByQrToken}
              onLinkChildByCode={portal.handleLinkChildByCode}
            />
          )}

          {!activeChild && portal.activeTab !== "multi_child_switcher" && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400">
                <Users className="h-6 w-6" />
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Chưa có hồ sơ học sinh nào được liên kết
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Phụ huynh vui lòng dán mã mời QR từ giáo viên chủ nhiệm hoặc nhập Mã học sinh để
                bắt đầu theo dõi bảng điểm, chuyên cần và học phí thực tế.
              </p>
              <button
                type="button"
                onClick={() => portal.setActiveTab("multi_child_switcher")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                <QrCode className="h-4 w-4" />
                <span>Liên kết hồ sơ con ngay</span>
              </button>
            </div>
          )}

          {portal.activeTab === "home_dashboard" && activeChild && (
            <VnEduHomeDashboardTab
              activeChild={activeChild}
              childGrades={portal.childGrades}
              childMessages={portal.childMessages}
              setActiveTab={portal.setActiveTab}
              setPreschoolSubTab={portal.setPreschoolSubTab}
            />
          )}

          {portal.activeTab === "gradebook" && activeChild && (
            <VnEduGradebookTab
              activeChild={activeChild}
              gradingStandard={portal.gradingStandard}
              selectedSemester={portal.selectedSemester}
              setSelectedSemester={portal.setSelectedSemester}
              showSemesterRetrospectiveModal={portal.showSemesterRetrospectiveModal}
              setShowSemesterRetrospectiveModal={portal.setShowSemesterRetrospectiveModal}
              childGrades={portal.childGrades}
              showToast={portal.showToast}
              onOpenPracticeExamForChild={onOpenPracticeExamForChild}
            />
          )}

          {portal.activeTab === "messages_inbox" && activeChild && (
            <VnEduMessagesInboxTab
              activeChild={activeChild}
              childMessages={portal.childMessages}
              messageFilterChannel={portal.messageFilterChannel}
              setMessageFilterChannel={portal.setMessageFilterChannel}
              chatMessageInput={portal.chatMessageInput}
              setChatMessageInput={portal.setChatMessageInput}
              onMarkAllRead={portal.handleMarkAllMessagesRead}
              onMarkMessageRead={portal.handleMarkMessageRead}
              onSendChatMessage={portal.handleSendChatMessage}
            />
          )}

          {portal.activeTab === "attendance_timetable" && activeChild && (
            <VnEduAttendanceAndTimetableTab
              activeChild={activeChild}
              tenantId={tenantId}
              currentUserUid={currentUser?.uid}
              childTimetable={portal.childTimetable}
              leaveRequests={portal.db.leaveRequests}
              leaveFromDate={portal.leaveFromDate}
              setLeaveFromDate={portal.setLeaveFromDate}
              leaveToDate={portal.leaveToDate}
              setLeaveToDate={portal.setLeaveToDate}
              leaveSession={portal.leaveSession}
              setLeaveSession={portal.setLeaveSession}
              leaveReasonCategory={portal.leaveReasonCategory}
              setLeaveReasonCategory={portal.setLeaveReasonCategory}
              leaveReasonDetail={portal.leaveReasonDetail}
              setLeaveReasonDetail={portal.setLeaveReasonDetail}
              onSubmitLeaveRequest={portal.handleSubmitLeaveRequest}
            />
          )}

          {portal.activeTab === "tuition_payment" && activeChild && (
            <VnEduTuitionTab
              childInvoices={portal.childInvoices}
              txRefDraftByInvoice={portal.txRefDraftByInvoice}
              setTxRefDraftByInvoice={portal.setTxRefDraftByInvoice}
              verifyingInvoiceId={portal.verifyingInvoiceId}
              onSelectReceiptInvoice={portal.setReceiptModalInvoice}
              onVerifyPayInvoice={portal.handleVerifyPayInvoice}
            />
          )}

          {portal.activeTab === "preschool_suite" && activeChild && (
            <VnEduPreschoolSuiteTab
              activeChild={activeChild}
              preschoolSubTab={portal.preschoolSubTab}
              setPreschoolSubTab={portal.setPreschoolSubTab}
              childAwards={portal.childAwards}
              childMenus={portal.childMenus}
              childGrowthRecords={portal.childGrowthRecords}
              medicineTickets={portal.db.medicineTickets}
              pickupRegistrations={portal.db.pickupRegistrations}
              newMeasureMonth={portal.newMeasureMonth}
              setNewMeasureMonth={portal.setNewMeasureMonth}
              newWeightKg={portal.newWeightKg}
              setNewWeightKg={portal.setNewWeightKg}
              newHeightCm={portal.newHeightCm}
              setNewHeightCm={portal.setNewHeightCm}
              onAddGrowthRecord={portal.handleAddGrowthRecord}
              medSymptoms={portal.medSymptoms}
              setMedSymptoms={portal.setMedSymptoms}
              medList={portal.medList}
              setMedList={portal.setMedList}
              medTime={portal.medTime}
              setMedTime={portal.setMedTime}
              onSubmitMedicineTicket={portal.handleSubmitMedicineTicket}
              pickupType={portal.pickupType}
              setPickupType={portal.setPickupType}
              pickupTime={portal.pickupTime}
              setPickupTime={portal.setPickupTime}
              pickupGuardianName={portal.pickupGuardianName}
              setPickupGuardianName={portal.setPickupGuardianName}
              pickupGuardianPhone={portal.pickupGuardianPhone}
              setPickupGuardianPhone={portal.setPickupGuardianPhone}
              onSubmitPickupRegistration={portal.handleSubmitPickupRegistration}
            />
          )}
        </main>
      </div>

      {portal.receiptModalInvoice && (
        <VnEduReceiptModal
          invoice={portal.receiptModalInvoice}
          onClose={() => portal.setReceiptModalInvoice(null)}
        />
      )}
    </div>
  );
};

export default VnEduParentConnectPortal;
