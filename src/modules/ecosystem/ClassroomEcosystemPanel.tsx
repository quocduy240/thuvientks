import React from "react";
import { Copy, LogIn, Users } from "lucide-react";
import { LiveWorkspaceClassroomHub } from "../../components/LiveWorkspaceClassroomHub";
import { AdminReportAndDigitalGradebookPanel } from "./AdminReportAndDigitalGradebookPanel";
import type {
  CanonicalQuestionDoc,
  ClassroomDoc,
  EnrolledClassRefDoc,
  ExamSubmissionDoc,
  MultipleChoiceQuestion,
  PersonaMode,
} from "../vinatest/vinatest-types";
import type { FeatureAccessEvaluation, FeatureKey } from "../../core/feature-entitlements";
import { useClassroomEcosystem, type ClassroomSubTab } from "./hooks/useClassroomEcosystem";
import { useClassroomGoogleSync } from "./hooks/useClassroomGoogleSync";
import {
  ClassroomHeaderAndJoinSection,
  ClassroomSidebarList,
} from "./components/classroom/ClassroomHeaderAndJoinSection";
import {
  ActiveAssignmentRunner,
  AssignmentsListTab,
} from "./components/classroom/AssignmentsAndRunnerTab";
import { GradingAndSubmissionsTab } from "./components/classroom/GradingAndSubmissionsTab";
import { DiscussionsTab, RosterTab } from "./components/classroom/RosterAndDiscussionsTab";
import { ParentReportModal } from "./components/classroom/ParentReportModal";
import { GoogleClassroomModals } from "./components/classroom/GoogleClassroomModals";

export interface ClassroomEcosystemPanelProps {
  uid: string | null;
  displayName: string;
  personaMode: PersonaMode;
  teacherClassrooms: ClassroomDoc[];
  enrolledClassRefs: EnrolledClassRefDoc[];
  submissions: ExamSubmissionDoc[];
  canonicalQuestions: CanonicalQuestionDoc[];
  seedQuestions: MultipleChoiceQuestion[];
  onRequireSignIn: () => void;
  onPreviewReport: (reportId: string) => void;
  onOpenHandbook?: () => void;
  initialSubTab?: ClassroomSubTab;
  subTabNonce?: number;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export const ClassroomEcosystemPanel: React.FC<ClassroomEcosystemPanelProps> = ({
  uid,
  displayName,
  personaMode,
  teacherClassrooms,
  enrolledClassRefs,
  submissions,
  canonicalQuestions,
  seedQuestions,
  onRequireSignIn,
  onPreviewReport,
  onOpenHandbook,
  initialSubTab,
  subTabNonce,
  checkFeature,
}) => {
  const eco = useClassroomEcosystem({
    uid,
    displayName,
    teacherClassrooms,
    enrolledClassRefs,
    submissions,
    canonicalQuestions,
    seedQuestions,
    initialSubTab,
    subTabNonce,
    checkFeature,
  });

  const gc = useClassroomGoogleSync({
    uid,
    displayName,
    activeClassId: eco.activeClassId,
    activeClassSummary: eco.activeClassSummary,
    teacherClassrooms,
    newClassYear: eco.newClassYear,
    newClassSemester: eco.newClassSemester,
    roster: eco.roster,
    classSubmissions: eco.classSubmissions,
    setSelectedClassId: eco.setSelectedClassId,
    setSubTab: eco.setSubTab,
    setBanner: eco.setBanner,
  });

  if (!uid) {
    return (
      <div className="mx-auto max-w-4xl p-4 pt-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-700">
            <Users className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Quản Lý Lớp Học Theo Năm Học · Chấm Bài &amp; Báo Cáo Phụ Huynh
          </h2>
          <p className="mx-auto max-w-xl text-sm text-slate-600 leading-relaxed">
            Đăng nhập bằng Google để tạo hoặc tham gia lớp học theo mã mời, làm bài tập phân luồng,
            yêu cầu AI/Thầy chấm bài và gửi phiếu báo cáo tiến độ qua Email, Zalo, Messenger.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-blue-800 cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>Đăng nhập Google để vào Lớp Học</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pt-5">
      <ClassroomHeaderAndJoinSection
        personaMode={personaMode}
        filterYear={eco.filterYear}
        setFilterYear={eco.setFilterYear}
        filterSemester={eco.filterSemester}
        setFilterSemester={eco.setFilterSemester}
        showCreateClass={eco.showCreateClass}
        setShowCreateClass={eco.setShowCreateClass}
        newClassName={eco.newClassName}
        setNewClassName={eco.setNewClassName}
        newClassYear={eco.newClassYear}
        setNewClassYear={eco.setNewClassYear}
        newClassSemester={eco.newClassSemester}
        setNewClassSemester={eco.setNewClassSemester}
        newClassGrade={eco.newClassGrade}
        setNewClassGrade={eco.setNewClassGrade}
        joinCodeInput={eco.joinCodeInput}
        setJoinCodeInput={eco.setJoinCodeInput}
        myParentEmail={eco.myParentEmail}
        setMyParentEmail={eco.setMyParentEmail}
        myParentZalo={eco.myParentZalo}
        setMyParentZalo={eco.setMyParentZalo}
        myParentMessenger={eco.myParentMessenger}
        setMyParentMessenger={eco.setMyParentMessenger}
        banner={eco.banner}
        onDismissBanner={() => eco.setBanner(null)}
        onOpenHandbook={onOpenHandbook}
        onOpenGcImporter={gc.handleOpenGcImporter}
        onCreateClassroom={eco.handleCreateClassroom}
        onJoinByCode={eco.handleJoinByCode}
      />

      <div className="grid gap-5 lg:grid-cols-12 items-start">
        <ClassroomSidebarList
          visibleClasses={eco.visibleClasses}
          activeClassId={eco.activeClassId}
          personaMode={personaMode}
          onSelectClass={(id) => {
            eco.setSelectedClassId(id);
            eco.setActiveAssignment(null);
          }}
        />

        <section className="lg:col-span-8 space-y-4">
          {!eco.activeClassSummary ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
              Hãy chọn hoặc tạo một lớp học ở cột bên trái để bắt đầu làm việc.
            </div>
          ) : eco.activeAssignment ? (
            <ActiveAssignmentRunner
              activeClassName={eco.activeClassSummary.name}
              activeAssignment={eco.activeAssignment}
              questionLookup={eco.questionLookup}
              answersMap={eco.answersMap}
              setAnswersMap={eco.setAnswersMap}
              tfAnswersMap={eco.tfAnswersMap}
              setTfAnswersMap={eco.setTfAnswersMap}
              shortAnswersMap={eco.shortAnswersMap}
              setShortAnswersMap={eco.setShortAnswersMap}
              essayExplanation={eco.essayExplanation}
              setEssayExplanation={eco.setEssayExplanation}
              onExit={() => eco.setActiveAssignment(null)}
              onSubmit={eco.handleSubmitAssignment}
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {eco.activeClassSummary.name}
                  </h2>
                  <div className="text-xs text-slate-500">
                    {eco.activeClassSummary.academicYear} · {eco.activeClassSummary.semester} · GV:{" "}
                    {eco.activeClassSummary.teacherName}
                  </div>
                </div>
                {eco.activeClassSummary.code && (
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(eco.activeClassSummary!.code)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 font-mono text-xs font-extrabold text-blue-800 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Mã mời: {eco.activeClassSummary.code}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 text-xs">
                {[
                  { id: "assignments", label: `Bài giao (${eco.visibleAssignments.length})` },
                  { id: "submissions", label: `Bài nộp & Chấm điểm (${eco.classSubmissions.length})` },
                  { id: "roster", label: `Danh sách & Phụ huynh (${eco.roster.length})` },
                  { id: "discussions", label: `Trao đổi 2 chiều (${eco.discussions.length})` },
                  { id: "live_workspace", label: "Lớp Live & Workspace" },
                  ...(eco.isClassTeacher
                    ? [{ id: "gradebook_reports", label: "Sổ Điểm Số & Báo Cáo BGH" }]
                    : []),
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => eco.setSubTab(t.id as ClassroomSubTab)}
                    className={`rounded-lg px-3 py-1.5 font-bold transition cursor-pointer ${
                      eco.subTab === t.id
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {eco.subTab === "assignments" && (
                <AssignmentsListTab
                  isClassTeacher={eco.isClassTeacher}
                  activeLinkedGcCourse={gc.activeLinkedGcCourse}
                  showQuickAssign={eco.showQuickAssign}
                  setShowQuickAssign={eco.setShowQuickAssign}
                  quickAssignTitle={eco.quickAssignTitle}
                  setQuickAssignTitle={eco.setQuickAssignTitle}
                  quickAssignTarget={eco.quickAssignTarget}
                  setQuickAssignTarget={eco.setQuickAssignTarget}
                  quickAssignCount={eco.quickAssignCount}
                  setQuickAssignCount={eco.setQuickAssignCount}
                  visibleAssignments={eco.visibleAssignments}
                  onOpenGcShareModal={gc.handleOpenGcShareModal}
                  onQuickCreateAssignment={eco.handleQuickCreateAssignment}
                  onStartAssignment={(asg) => eco.setActiveAssignment(asg)}
                />
              )}

              {eco.subTab === "submissions" && (
                <GradingAndSubmissionsTab
                  uid={uid}
                  isClassTeacher={eco.isClassTeacher}
                  rosterCount={eco.roster.length}
                  classSubmissions={eco.classSubmissions}
                  pendingGradingQueue={eco.pendingGradingQueue}
                  batchGradingMode={eco.batchGradingMode}
                  setBatchGradingMode={eco.setBatchGradingMode}
                  aiGradingId={eco.aiGradingId}
                  teacherScoreDraft={eco.teacherScoreDraft}
                  setTeacherScoreDraft={eco.setTeacherScoreDraft}
                  teacherFeedbackDraft={eco.teacherFeedbackDraft}
                  setTeacherFeedbackDraft={eco.setTeacherFeedbackDraft}
                  onExportSheets={gc.requestExportGradebookToSheets}
                  onOpenGcGradePushback={gc.handleOpenGcGradePushback}
                  onRequestAiGrading={eco.handleRequestAiGrading}
                  onRequestTeacherOfficialGrade={eco.handleRequestTeacherOfficialGrade}
                  onTeacherFinalizeGrade={eco.handleTeacherFinalizeGrade}
                />
              )}

              {eco.subTab === "roster" && (
                <RosterTab
                  uid={uid}
                  activeClassId={eco.activeClassId}
                  activeClassName={eco.activeClassSummary.name}
                  activeClassCode={eco.activeClassSummary.code}
                  isClassTeacher={eco.isClassTeacher}
                  roster={eco.roster}
                  activeClassReports={eco.activeClassReports}
                  reportRepliesMap={eco.reportRepliesMap}
                  batchReportBusy={eco.batchReportBusy}
                  editingMemberId={eco.editingMemberId}
                  setEditingMemberId={eco.setEditingMemberId}
                  memberDraft={eco.memberDraft}
                  setMemberDraft={eco.setMemberDraft}
                  onBatchWeeklyReports={eco.handleBatchWeeklyReports}
                  onOpenReportModal={eco.handleOpenReportModal}
                />
              )}

              {eco.subTab === "discussions" && (
                <DiscussionsTab
                  isClassTeacher={eco.isClassTeacher}
                  discussionInput={eco.discussionInput}
                  setDiscussionInput={eco.setDiscussionInput}
                  discussionAnonymous={eco.discussionAnonymous}
                  setDiscussionAnonymous={eco.setDiscussionAnonymous}
                  discussions={eco.discussions}
                  repliesMap={eco.repliesMap}
                  replyDrafts={eco.replyDrafts}
                  setReplyDrafts={eco.setReplyDrafts}
                  onPostDiscussion={eco.handlePostDiscussion}
                  onLoadReplies={eco.handleLoadReplies}
                  onSendReply={eco.handleSendReply}
                />
              )}

              {eco.subTab === "live_workspace" &&
                (() => {
                  const wsGate = checkFeature
                    ? checkFeature("teacher_workspace_sync")
                    : { allowed: true, reason: "" };
                  if (eco.isClassTeacher && !wsGate.allowed) {
                    return (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-xs font-bold text-amber-900 dark:text-amber-200">
                        {wsGate.reason}
                      </div>
                    );
                  }
                  return (
                    <LiveWorkspaceClassroomHub
                      tenantId="tks-national"
                      classroomId={eco.activeClassSummary.id}
                      classroomName={`${eco.activeClassSummary.name} (${eco.activeClassSummary.academicYear} · ${eco.activeClassSummary.semester})`}
                      canManage={eco.isClassTeacher}
                      currentUser={{ uid, displayName }}
                      sheetsExportData={
                        eco.isClassTeacher && (eco.roster.length > 0 || eco.classSubmissions.length > 0)
                          ? {
                              spreadsheetTitle: `Toán Khai Sáng — Bảng điểm ${eco.activeClassSummary.name}`,
                              sheetTitle: "BangDiemLop",
                              headers: ["Họ và tên", "Nhóm học tập", "Số bài đã nộp", "Điểm TB (/10)", "Email Phụ huynh"],
                              rows: eco.roster.map((m) => {
                                const stuSubs = eco.classSubmissions.filter((s) => s.studentId === m.studentId);
                                const avg =
                                  stuSubs.length > 0
                                    ? Number((stuSubs.reduce((acc, s) => acc + s.finalScore10, 0) / stuSubs.length).toFixed(2))
                                    : 0;
                                return [m.studentName, m.targetGroup, stuSubs.length, avg, m.parentEmail || ""];
                              }),
                            }
                          : undefined
                      }
                      driveBackupData={
                        eco.isClassTeacher
                          ? {
                              filename: `baocao-${eco.activeClassSummary.code || eco.activeClassSummary.id}-${new Date().toISOString().slice(0, 10)}.json`,
                              mimeType: "application/json",
                              content: JSON.stringify(
                                {
                                  classroom: eco.activeClassSummary,
                                  rosterCount: eco.roster.length,
                                  submissionsCount: eco.classSubmissions.length,
                                  exportedAt: new Date().toISOString(),
                                },
                                null,
                                2,
                              ),
                            }
                          : undefined
                      }
                    />
                  );
                })()}

              {eco.subTab === "gradebook_reports" &&
                eco.isClassTeacher &&
                (() => {
                  const rptGate = checkFeature
                    ? checkFeature("teacher_ai_admin_report")
                    : { allowed: true, reason: "" };
                  if (!rptGate.allowed) {
                    return (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 text-xs font-bold text-amber-900 dark:text-amber-200">
                        {rptGate.reason}
                      </div>
                    );
                  }
                  return (
                    <AdminReportAndDigitalGradebookPanel
                      classroomId={eco.activeClassId}
                      classroomName={eco.activeClassSummary.name}
                      academicYear={eco.activeClassSummary.academicYear}
                      semester={eco.activeClassSummary.semester}
                      teacherName={displayName}
                      roster={eco.roster}
                      submissions={eco.classSubmissions}
                      linkedGcCourseId={gc.activeLinkedGcCourse?.courseId}
                    />
                  );
                })()}
            </div>
          )}
        </section>
      </div>

      <ParentReportModal
        reportTargetMember={eco.reportTargetMember}
        reportStrengths={eco.reportStrengths}
        setReportStrengths={eco.setReportStrengths}
        reportWeaknesses={eco.reportWeaknesses}
        setReportWeaknesses={eco.setReportWeaknesses}
        reportComment={eco.reportComment}
        setReportComment={eco.setReportComment}
        dispatchResult={eco.dispatchResult}
        copiedChannel={eco.copiedChannel}
        onClose={() => eco.setReportTargetMember(null)}
        onCreateAndDispatch={eco.handleCreateAndDispatchReport}
        onCopyChannelText={eco.handleCopyChannelText}
        onPreviewReport={onPreviewReport}
      />

      <GoogleClassroomModals
        gcBusy={gc.gcBusy}
        setGcBusy={gc.setGcBusy}
        teacherClassrooms={teacherClassrooms}
        gcCoursesList={gc.gcCoursesList}
        showGcImportModal={gc.showGcImportModal}
        setShowGcImportModal={gc.setShowGcImportModal}
        gcImportCourseId={gc.gcImportCourseId}
        gcImportTargetLocalId={gc.gcImportTargetLocalId}
        setGcImportTargetLocalId={gc.setGcImportTargetLocalId}
        gcImportCreateDriveFolder={gc.gcImportCreateDriveFolder}
        setGcImportCreateDriveFolder={gc.setGcImportCreateDriveFolder}
        gcImportPreviewStudents={gc.gcImportPreviewStudents}
        onSelectImportCourse={gc.handleSelectImportCourse}
        onRequestConfirmGcImport={gc.requestConfirmGcImport}
        showGcShareModal={gc.showGcShareModal}
        setShowGcShareModal={gc.setShowGcShareModal}
        gcShareKind={gc.gcShareKind}
        setGcShareKind={gc.setGcShareKind}
        gcShareCourseId={gc.gcShareCourseId}
        setGcShareCourseId={gc.setGcShareCourseId}
        gcShareTitle={gc.gcShareTitle}
        setGcShareTitle={gc.setGcShareTitle}
        gcShareDesc={gc.gcShareDesc}
        setGcShareDesc={gc.setGcShareDesc}
        gcShareLinkUrl={gc.gcShareLinkUrl}
        setGcShareLinkUrl={gc.setGcShareLinkUrl}
        gcShareStudents={gc.gcShareStudents}
        setGcShareStudents={gc.setGcShareStudents}
        gcShareAssigneeMode={gc.gcShareAssigneeMode}
        setGcShareAssigneeMode={gc.setGcShareAssigneeMode}
        gcShareSelectedIds={gc.gcShareSelectedIds}
        setGcShareSelectedIds={gc.setGcShareSelectedIds}
        onRequestConfirmGcShare={gc.requestConfirmGcShare}
        showGcGradeModal={gc.showGcGradeModal}
        setShowGcGradeModal={gc.setShowGcGradeModal}
        gcGradeCourseId={gc.gcGradeCourseId}
        setGcGradeCourseId={gc.setGcGradeCourseId}
        gcCourseWorks={gc.gcCourseWorks}
        setGcCourseWorks={gc.setGcCourseWorks}
        gcGradeWorkId={gc.gcGradeWorkId}
        setGcGradeWorkId={gc.setGcGradeWorkId}
        gcGradeShouldReturn={gc.gcGradeShouldReturn}
        setGcGradeShouldReturn={gc.setGcGradeShouldReturn}
        gcMatchedRows={gc.gcMatchedRows}
        setGcMatchedRows={gc.setGcMatchedRows}
        onBuildMatchedGradeRows={gc.buildMatchedGradeRows}
        onRequestConfirmPushGrades={gc.requestConfirmPushGradesToClassroom}
        pendingGcConfirm={gc.pendingGcConfirm}
        setPendingGcConfirm={gc.setPendingGcConfirm}
        setBanner={eco.setBanner}
      />
    </div>
  );
};
