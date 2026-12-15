import React from "react";
import { CloudUpload, FileText, Layers, LogIn, Wand2 } from "lucide-react";
import { MoetMatrixExamBuilder } from "../../components/MoetMatrixExamBuilder";
import { ResourceShareQrModal } from "../../components/ResourceShareQrModal";
import { UniversalExamImporterModal } from "../../components/UniversalExamImporterModal";
import type { FeatureAccessEvaluation, FeatureKey } from "../../core/feature-entitlements";
import type { LessonPlan5512 } from "../../domain/ports";
import { StandardLibraryManager } from "../library/StandardLibraryManager";
import type {
  CanonicalQuestionDoc,
  ClassroomDoc,
  MultipleChoiceQuestion,
} from "../vinatest/vinatest-types";
import { LessonPlan5512Panel } from "./LessonPlan5512Panel";
import { StudioClassroomAndConfirmModals } from "./components/studio/StudioClassroomAndConfirmModals";
import { StudioEditorColumn } from "./components/studio/StudioEditorColumn";
import { StudioExamBasketForm } from "./components/studio/StudioExamBasketForm";
import {
  StudioBankColumn,
  StudioHeaderSection,
} from "./components/studio/StudioHeaderAndBankColumn";
import { StudioPreviewAndDocsModals } from "./components/studio/StudioPreviewAndDocsModals";
import { toCanonicalStudioDraft, useTeacherStudio } from "./hooks/useTeacherStudio";
import { useTeacherWorkspaceSync } from "./hooks/useTeacherWorkspaceSync";

export interface TeacherStudioPanelProps {
  uid: string | null;
  displayName: string;
  canonicalQuestions: CanonicalQuestionDoc[];
  seedQuestions: MultipleChoiceQuestion[];
  teacherClassrooms: ClassroomDoc[];
  onRequireSignIn: () => void;
  onNavigateToClassrooms?: () => void;
  onOpenHandbook?: () => void;
  onPracticeQuestions?: (title: string, questions: MultipleChoiceQuestion[]) => void;
  initialStudioMode?: "exam_bank" | "lesson_5512" | "standard_library" | "matrix_builder";
  remixedLessonPlan?: LessonPlan5512 | null;
  remixedExamSeed?: { title: string; questionIds: string[]; nonce: number } | null;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export const TeacherStudioPanel: React.FC<TeacherStudioPanelProps> = ({
  uid,
  displayName,
  canonicalQuestions,
  seedQuestions,
  teacherClassrooms,
  onRequireSignIn,
  onNavigateToClassrooms,
  onOpenHandbook,
  onPracticeQuestions,
  initialStudioMode,
  remixedLessonPlan,
  remixedExamSeed,
  checkFeature,
}) => {
  const studio = useTeacherStudio({
    uid,
    displayName,
    canonicalQuestions,
    seedQuestions,
    teacherClassrooms,
    initialStudioMode,
    remixedLessonPlan,
    remixedExamSeed,
    checkFeature,
  });

  const ws = useTeacherWorkspaceSync({
    uid,
    displayName,
    draft: studio.draft,
    examTitle: studio.examTitle,
    assignDuration: studio.assignDuration,
    curatedQuestionsList: studio.curatedQuestionsList,
    bgdMatrixStats: studio.bgdMatrixStats,
    setSelectedIdsForExam: studio.setSelectedIdsForExam,
    setStatusMessage: studio.setStatusMessage,
  });

  if (!uid) {
    return (
      <div className="mx-auto max-w-4xl p-4 pt-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-700">
            <Wand2 className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">
            Xưởng Biên Soạn Đề &amp; Kho Đáp Án Chuẩn Giáo Viên
          </h2>
          <p className="mx-auto max-w-xl text-sm text-slate-600 leading-relaxed">
            Đăng nhập bằng Google để mở khóa quyền biến đổi tham số, phối trộn liên chủ đề bằng AI,
            phê duyệt câu hỏi vào Kho Đáp án Chuẩn và giao bài trực tiếp cho lớp học của bạn.
          </p>
          <button
            type="button"
            onClick={onRequireSignIn}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-extrabold text-white hover:bg-blue-800 cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>Đăng nhập Google để vào Xưởng Đề</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
          <button
            type="button"
            onClick={() => studio.setStudioMode("exam_bank")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-extrabold transition cursor-pointer ${
              studio.studioMode === "exam_bank"
                ? "bg-blue-700 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Xưởng Đề &amp; Kho Đáp Án (12–4–6 / CBT)</span>
          </button>
          <button
            type="button"
            onClick={() => studio.setStudioMode("matrix_builder")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-extrabold transition cursor-pointer ${
              studio.studioMode === "matrix_builder"
                ? "bg-slate-900 dark:bg-blue-800 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Ma Trận &amp; Phòng Thi</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!studio.requireGate("teacher_ai_lesson_5512")) return;
              studio.setStudioMode("lesson_5512");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-extrabold transition cursor-pointer ${
              studio.studioMode === "lesson_5512"
                ? "bg-indigo-700 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Giáo Án CV 5512 (Phụ lục IV) &amp; Slide</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!studio.requireGate("teacher_import_legacy")) return;
              studio.setStudioMode("standard_library");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-extrabold transition cursor-pointer ${
              studio.studioMode === "standard_library"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 dark:text-slate-300 hover:text-slate-900"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Kho Chuẩn v2 &amp; Nạp Đề Cũ</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!studio.requireGate("teacher_import_legacy")) return;
            studio.setShowUniversalImporter(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 px-3 py-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 cursor-pointer"
        >
          <CloudUpload className="h-3.5 w-3.5" />
          <span>Nhập đề Azota / Word / QTI</span>
        </button>
      </div>

      <UniversalExamImporterModal
        open={studio.showUniversalImporter}
        onClose={() => studio.setShowUniversalImporter(false)}
        uid={uid}
        onRequireSignIn={onRequireSignIn}
        onImportedSuccess={(sum) => {
          studio.setStatusMessage({
            type: "ok",
            text: `Đã nhập "${sum.title}": thêm mới ${sum.addedCount} câu, cập nhật ${sum.updatedCount} câu (bỏ qua ${sum.skippedCount} câu trùng).`,
          });
        }}
      />

      {studio.studioMode === "matrix_builder" ? (
        <MoetMatrixExamBuilder
          uid={uid}
          canonicalQuestions={canonicalQuestions}
          seedQuestions={seedQuestions}
          onRequireSignIn={onRequireSignIn}
          onOpenOnlineRoom={(code) => {
            window.history.pushState({}, "", `/?exam=${encodeURIComponent(code)}`);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }}
        />
      ) : studio.studioMode === "standard_library" ? (
        <StandardLibraryManager
          uid={uid}
          displayName={displayName}
          onRequireSignIn={onRequireSignIn}
          onPracticeQuestions={onPracticeQuestions}
          onLoadQuestionIntoStudio={(q) => {
            studio.setDraft(toCanonicalStudioDraft(q, uid || "guest", displayName || "Giáo viên", true));
            studio.setStudioMode("exam_bank");
            studio.setStatusMessage({
              type: "ok",
              text: "Đã nạp câu hỏi chuẩn hóa vào trình biên soạn Xưởng Đề.",
            });
          }}
        />
      ) : studio.studioMode === "lesson_5512" ? (
        <LessonPlan5512Panel
          uid={uid}
          displayName={displayName}
          initialRemixedLesson={remixedLessonPlan}
          onConvertSeedsToExamBasket={(convertedTitle, savedIds) => {
            studio.setExamTitle(convertedTitle);
            studio.setSelectedIdsForExam((prev) => [...savedIds, ...prev]);
            studio.setAssignDuration(15);
            studio.setStudioMode("exam_bank");
            studio.setShowExamPreview(true);
            studio.setStatusMessage({
              type: "ok",
              text: `Đã chuyển ${savedIds.length} câu hỏi khởi động/luyện tập từ Giáo án thành "${convertedTitle}" (15 phút)!`,
            });
          }}
        />
      ) : (
        <>
          <StudioHeaderSection
            onOpenHandbook={onOpenHandbook}
            onOpenDocsImporter={() => void ws.handleOpenDocsImporter()}
            onConnectWorkspace={ws.handleConnectWorkspace}
            workspaceConnected={ws.workspaceConnected}
            approvedCount={studio.approvedCount}
            draftCount={studio.draftCount}
            selectedIdsForExam={studio.selectedIdsForExam}
            onClearBasket={() => studio.setSelectedIdsForExam([])}
            onAutoPickBgdMatrix={studio.handleAutoPickBgdMatrix}
            bgdMatrixStats={studio.bgdMatrixStats}
          />

          {ws.workspaceResultLink && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-900 flex items-center justify-between gap-2">
              <span>Thao tác Google Workspace thành công!</span>
              <a
                href={ws.workspaceResultLink.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 underline text-blue-800"
              >
                <span>{ws.workspaceResultLink.label}</span>
              </a>
            </div>
          )}

          {studio.statusMessage && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
                studio.statusMessage.type === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                  : "border-red-200 bg-red-50 text-red-900"
              }`}
            >
              <span>{studio.statusMessage.text}</span>
              <button
                type="button"
                onClick={() => studio.setStatusMessage(null)}
                className="underline cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12 items-start">
            <StudioBankColumn
              uid={uid}
              displayName={displayName}
              combinedWarehouse={studio.combinedWarehouse}
              selectedIdsForExam={studio.selectedIdsForExam}
              draftId={studio.draft.id}
              searchKw={studio.searchKw}
              setSearchKw={studio.setSearchKw}
              filterSubject={studio.filterSubject}
              setFilterSubject={studio.setFilterSubject}
              filterFormat={studio.filterFormat}
              setFilterFormat={studio.setFilterFormat}
              filterSource={studio.filterSource}
              setFilterSource={studio.setFilterSource}
              onNewDraft={studio.setDraft}
              onToggleExamBasket={studio.toggleExamBasket}
              onApproveExisting={studio.handleApproveExisting}
              onLoadIntoEditor={studio.handleLoadIntoEditor}
            />

            <section className="lg:col-span-7 space-y-5">
              <StudioEditorColumn
                displayName={displayName}
                draft={studio.draft}
                setDraft={studio.setDraft}
                remixMode={studio.remixMode}
                setRemixMode={studio.setRemixMode}
                targetFormat={studio.targetFormat}
                setTargetFormat={studio.setTargetFormat}
                targetDifficulty={studio.targetDifficulty}
                setTargetDifficulty={studio.setTargetDifficulty}
                secondTopic={studio.secondTopic}
                setSecondTopic={studio.setSecondTopic}
                teacherNote={studio.teacherNote}
                setTeacherNote={studio.setTeacherNote}
                crossTopicInput={studio.crossTopicInput}
                setCrossTopicInput={studio.setCrossTopicInput}
                isRemixing={studio.isRemixing}
                isSaving={studio.isSaving}
                onAiRemix={studio.handleAiRemix}
                onSaveBank={studio.handleSaveBank}
              />

              <StudioExamBasketForm
                curatedQuestionsList={studio.curatedQuestionsList}
                examTitle={studio.examTitle}
                setExamTitle={studio.setExamTitle}
                teacherClassrooms={teacherClassrooms}
                selectedClassroomId={studio.selectedClassroomId}
                setSelectedClassroomId={studio.setSelectedClassroomId}
                assignTargetGroup={studio.assignTargetGroup}
                setAssignTargetGroup={studio.setAssignTargetGroup}
                assignGradingMode={studio.assignGradingMode}
                setAssignGradingMode={studio.setAssignGradingMode}
                assignDuration={studio.assignDuration}
                setAssignDuration={studio.setAssignDuration}
                assignDueDate={studio.assignDueDate}
                setAssignDueDate={studio.setAssignDueDate}
                cbtModeTt89={studio.cbtModeTt89}
                setCbtModeTt89={studio.setCbtModeTt89}
                khoiChungPreset={studio.khoiChungPreset}
                setKhoiChungPreset={studio.setKhoiChungPreset}
                shareBusy={studio.shareBusy}
                workspaceBusy={ws.workspaceBusy}
                isAssigning={studio.isAssigning}
                requireGate={studio.requireGate}
                onShareExamMatrix={() => studio.handleShareExamMatrix(ws.workspaceResultLink?.url)}
                onShowExamPreview={() => studio.setShowExamPreview(true)}
                onExportGoogleDocs={ws.requestExportExamToGoogleDocs}
                onExportGoogleForms={ws.requestExportExamToGoogleForms}
                onOpenClassroomPublisher={ws.handleOpenClassroomPublisher}
                onNavigateToClassrooms={onNavigateToClassrooms}
                onAssignToClass={studio.handleAssignToClass}
              />
            </section>
          </div>

          <StudioPreviewAndDocsModals
            showExamPreview={studio.showExamPreview}
            onCloseExamPreview={() => studio.setShowExamPreview(false)}
            examTitle={studio.examTitle}
            assignDuration={studio.assignDuration}
            curatedQuestionsList={studio.curatedQuestionsList}
            showDocsImportModal={ws.showDocsImportModal}
            onCloseDocsImportModal={() => ws.setShowDocsImportModal(false)}
            workspaceBusy={ws.workspaceBusy}
            docIdInput={ws.docIdInput}
            setDocIdInput={ws.setDocIdInput}
            driveDocsList={ws.driveDocsList}
            parsedDocTitle={ws.parsedDocTitle}
            parsedDrafts={ws.parsedDrafts}
            selectedParsedIdx={ws.selectedParsedIdx}
            setSelectedParsedIdx={ws.setSelectedParsedIdx}
            onReadAndParseGoogleDoc={ws.handleReadAndParseGoogleDoc}
            onRefreshDriveDocs={ws.handleRefreshDriveDocs}
            onImportParsedDraftsToBank={ws.handleImportParsedDraftsToBank}
            setDraft={studio.setDraft}
          />

          <StudioClassroomAndConfirmModals
            showClassroomPublishModal={ws.showClassroomPublishModal}
            onCloseClassroomPublishModal={() => ws.setShowClassroomPublishModal(false)}
            workspaceBusy={ws.workspaceBusy}
            gcCourses={ws.gcCourses}
            selectedGcCourseId={ws.selectedGcCourseId}
            onSelectGcCourseInStudio={ws.handleSelectGcCourseInStudio}
            gcAttachFormUrl={ws.gcAttachFormUrl}
            setGcAttachFormUrl={ws.setGcAttachFormUrl}
            gcAssigneeMode={ws.gcAssigneeMode}
            setGcAssigneeMode={ws.setGcAssigneeMode}
            gcStudents={ws.gcStudents}
            gcSelectedStudentIds={ws.gcSelectedStudentIds}
            setGcSelectedStudentIds={ws.setGcSelectedStudentIds}
            onRequestPublishToGoogleClassroom={ws.requestPublishToGoogleClassroom}
            pendingWorkspaceConfirm={ws.pendingWorkspaceConfirm}
            onClosePendingWorkspaceConfirm={() => ws.setPendingWorkspaceConfirm(null)}
            onConfirmPendingWorkspaceAction={ws.handleConfirmPendingWorkspaceAction}
          />
        </>
      )}

      <ResourceShareQrModal
        open={Boolean(studio.shareModalResource)}
        resource={studio.shareModalResource}
        onClose={() => studio.setShareModalResource(null)}
      />
    </div>
  );
};
