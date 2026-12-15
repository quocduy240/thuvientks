import React, { Suspense } from "react";
import type { User as FirebaseUser } from "firebase/auth";
import type { ThemeMode } from "../components/ThemeAndPwaControls";
import type { FeatureAccessEvaluation, FeatureKey } from "../core/feature-entitlements";
import type { VisualSolverPayload } from "../core/visual-solver-schema";
import type { LessonPlan5512 } from "../domain/ports";
import type {
  CanonicalQuestionDoc,
  ClassroomDoc,
  EnrolledClassRefDoc,
  ExamSubmissionDoc,
  MultipleChoiceQuestion,
  PeerHelpTicketDoc,
  PersistedUserDatabase,
  PersonaMode,
  PersonalVaultItemDoc,
} from "../modules/vinatest/vinatest-types";
import {
  AdminGovernancePanel,
  ClassroomEcosystemPanel,
  Cv7991PartitionWorkspace,
  EurekaTeacherClassroomLMS,
  PersonalVaultAndPeerHelpPanel,
  TeacherStudioPanel,
  ToanKhaiSangArenaModule,
  VnEduParentConnectPortal,
  type MainTab,
} from "./navigationConfig";

interface AppTabWorkspaceProps {
  activeTab: MainTab;
  firebaseUser: FirebaseUser | null;
  activeUid: string;
  displayName: string;
  activePersona: PersonaMode;
  isAdmin: boolean;
  mergedInitialDb: Partial<PersistedUserDatabase>;
  canonicalQuestions: CanonicalQuestionDoc[];
  seedQuestions: MultipleChoiceQuestion[];
  teacherClassrooms: ClassroomDoc[];
  enrolledClassRefs: EnrolledClassRefDoc[];
  submissions: ExamSubmissionDoc[];
  vaultItems: PersonalVaultItemDoc[];
  helpTickets: PeerHelpTicketDoc[];
  communityHelpers: import("../modules/vinatest/vinatest-types").UserProfileDoc[];
  externalCustomExam: { title: string; questions: MultipleChoiceQuestion[]; nonce: number } | null;
  studioInitialMode: "exam_bank" | "lesson_5512" | "standard_library";
  remixedLessonPlan: LessonPlan5512 | null;
  remixedExamSeed: { title: string; questionIds: string[]; nonce: number } | null;
  classroomInitialSubTab:
    | "assignments"
    | "roster"
    | "submissions"
    | "discussions"
    | "live_workspace"
    | "gradebook_reports";
  classroomSubTabNonce: number;
  allQuestionPool: MultipleChoiceQuestion[];
  theme?: ThemeMode;
  zenFocusMode?: boolean;
  onTogglePaperMode?: () => void;
  onToggleZenFocusMode?: () => void;
  checkFeature: (key: FeatureKey) => FeatureAccessEvaluation;
  onSetActiveTab: (tab: MainTab) => void;
  onShowToast: (msg: string) => void;
  onDatabaseChange: (db: PersistedUserDatabase) => void;
  onAskAiTutor: (
    prompt: string,
    question: MultipleChoiceQuestion,
    followUp?: { message: string; history: Array<{ role: "user" | "assistant"; text: string }> },
    onChunk?: (partialText: string) => void,
  ) => Promise<string | { reply: string; visual?: VisualSolverPayload }>;
  onSaveQuestionToVault: (q: MultipleChoiceQuestion) => Promise<void>;
  onRequestPeerHelp: (q: MultipleChoiceQuestion) => Promise<void>;
  onExamStateChange: (inExam: boolean) => void;
  onRequireSignIn: () => Promise<void>;
  onOpenHandbook: () => void;
  onPreviewReport: (id: string) => void;
  onLaunchCustomExam: (title: string, questions: MultipleChoiceQuestion[]) => void;
}

export const AppTabWorkspace: React.FC<AppTabWorkspaceProps> = ({
  activeTab,
  firebaseUser,
  activeUid,
  displayName,
  activePersona,
  isAdmin,
  mergedInitialDb,
  canonicalQuestions,
  seedQuestions,
  teacherClassrooms,
  enrolledClassRefs,
  submissions,
  vaultItems,
  helpTickets,
  communityHelpers,
  externalCustomExam,
  studioInitialMode,
  remixedLessonPlan,
  remixedExamSeed,
  classroomInitialSubTab,
  classroomSubTabNonce,
  allQuestionPool,
  theme,
  zenFocusMode,
  onTogglePaperMode,
  onToggleZenFocusMode,
  checkFeature,
  onSetActiveTab,
  onShowToast,
  onDatabaseChange,
  onAskAiTutor,
  onSaveQuestionToVault,
  onRequestPeerHelp,
  onExamStateChange,
  onRequireSignIn,
  onOpenHandbook,
  onPreviewReport,
  onLaunchCustomExam,
}) => {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl p-4 pt-6 space-y-4">
          <div className="h-24 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          <div className="grid gap-4 md:grid-cols-3">
            <div className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            <div className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            <div className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          </div>
        </div>
      }
    >
      {activeTab === "eureka_lms" && (
        <div className="pt-3">
          <EurekaTeacherClassroomLMS
            currentUser={{
              uid: activeUid,
              displayName,
              email: firebaseUser?.email,
              role: activePersona === "teacher" ? "teacher" : "student",
            }}
            onSyncExamToGlobalArena={(exam) => {
              onShowToast(`Đã đồng bộ đề "${exam.title}" sang Thư Viện Toán Khai Sáng!`);
            }}
            onOpenStandardLibrary={() => onSetActiveTab("studio")}
          />
        </div>
      )}

      {activeTab === "arena" && (
        <div className="pt-3">
          <ToanKhaiSangArenaModule
            currentUser={{
              uid: activeUid,
              displayName,
              email: firebaseUser?.email,
            }}
            currentUserName={displayName}
            initialDatabase={mergedInitialDb}
            onDatabaseChange={onDatabaseChange}
            onAskAiTutor={onAskAiTutor}
            externalCustomExam={externalCustomExam}
            onSaveQuestionToVault={onSaveQuestionToVault}
            onRequestPeerHelp={onRequestPeerHelp}
            onOpenTeacherStudio={() => onSetActiveTab("studio")}
            onOpenClassrooms={() => onSetActiveTab("classrooms")}
            onExamStateChange={onExamStateChange}
            theme={theme}
            zenFocusMode={zenFocusMode}
            onTogglePaperMode={onTogglePaperMode}
            onToggleZenFocusMode={onToggleZenFocusMode}
            checkFeature={checkFeature}
          />
        </div>
      )}

      {activeTab === "cv7991_bank" && (
        <div className="pt-3">
          <Cv7991PartitionWorkspace />
        </div>
      )}

      {activeTab === "studio" && (
        <TeacherStudioPanel
          uid={firebaseUser?.uid || null}
          displayName={displayName}
          canonicalQuestions={canonicalQuestions}
          seedQuestions={seedQuestions}
          teacherClassrooms={teacherClassrooms}
          onRequireSignIn={onRequireSignIn}
          onNavigateToClassrooms={() => onSetActiveTab("classrooms")}
          onOpenHandbook={onOpenHandbook}
          onPracticeQuestions={onLaunchCustomExam}
          initialStudioMode={studioInitialMode}
          remixedLessonPlan={remixedLessonPlan}
          remixedExamSeed={remixedExamSeed}
          checkFeature={checkFeature}
        />
      )}

      {activeTab === "classrooms" && (
        <ClassroomEcosystemPanel
          uid={firebaseUser?.uid || null}
          displayName={displayName}
          personaMode={activePersona}
          teacherClassrooms={teacherClassrooms}
          enrolledClassRefs={enrolledClassRefs}
          submissions={submissions}
          canonicalQuestions={canonicalQuestions}
          seedQuestions={seedQuestions}
          onRequireSignIn={onRequireSignIn}
          onPreviewReport={onPreviewReport}
          onOpenHandbook={onOpenHandbook}
          initialSubTab={classroomInitialSubTab}
          subTabNonce={classroomSubTabNonce}
          checkFeature={checkFeature}
        />
      )}

      {activeTab === "vault_help" && (
        <PersonalVaultAndPeerHelpPanel
          uid={firebaseUser?.uid || null}
          displayName={displayName}
          personaMode={activePersona}
          vaultItems={vaultItems}
          helpTickets={helpTickets}
          communityHelpers={communityHelpers}
          canonicalQuestions={canonicalQuestions}
          seedQuestions={seedQuestions}
          onRequireSignIn={onRequireSignIn}
          onPracticeQuestions={onLaunchCustomExam}
          checkFeature={checkFeature}
        />
      )}

      {activeTab === "admin" && (
        <AdminGovernancePanel
          uid={firebaseUser?.uid || null}
          displayName={displayName}
          email={firebaseUser?.email || null}
          isAdmin={isAdmin}
          seedQuestions={seedQuestions}
          helpTickets={helpTickets}
          onRequireSignIn={onRequireSignIn}
        />
      )}

      {activeTab === "vnedu_parent" && (
        <VnEduParentConnectPortal
          tenantId="tks-national"
          currentUser={
            firebaseUser
              ? { uid: firebaseUser.uid, displayName, email: firebaseUser.email }
              : null
          }
          onOpenPracticeExamForChild={({ child, weakSkill }) => {
            const keyword = (weakSkill || "").toLowerCase().trim();
            const matched = allQuestionPool.filter((q) => {
              const hay = `${q.topic || ""} ${q.chapter || ""} ${q.questionCategory || ""} ${q.content || ""}`.toLowerCase();
              return keyword ? hay.includes(keyword.slice(0, 8)) : true;
            });
            const selected = (matched.length >= 3 ? matched : allQuestionPool).slice(0, 5);
            if (selected.length > 0) {
              onLaunchCustomExam(
                `Luyện bù cho ${child.fullName}: ${weakSkill || "Trọng tâm"}`,
                selected,
              );
            } else {
              onSetActiveTab("arena");
            }
          }}
        />
      )}
    </Suspense>
  );
};
