import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useThemeMode } from "./components/ThemeAndPwaControls";
import { PendingOrRevokedGateCard } from "./components/MemberRegistrationModal";
import { ParentReportViewer } from "./modules/ecosystem/ParentReportViewer";
import { reconcileLibraryWithSeed } from "./modules/vinatest/vinatest-importer";
import {
  evaluateFeatureAccess,
  type FeatureKey,
} from "./core/feature-entitlements";
import type { LessonPlan5512 } from "./domain/ports";
import type { MultipleChoiceQuestion } from "./modules/vinatest/vinatest-types";
import { AppShellChrome } from "./app/AppShellChrome";
import { AppTabWorkspace } from "./app/AppTabWorkspace";
import { ModalRegistry } from "./app/ModalRegistry";
import {
  buildNavItems,
  EurekaTeacherClassroomLMS,
  LiveWorkspaceClassroomHub,
  OnlineExamRoomView,
  StandaloneExamStudioPage,
  VnEduParentConnectPortal,
} from "./app/navigationConfig";
import { OverviewDashboard } from "./app/OverviewDashboard";
import { useAppHandlers } from "./app/useAppHandlers";
import { useDeepLinkAndAuth } from "./app/useDeepLinkAndFirestore";

export default function App() {
  const { theme, setTheme } = useThemeMode();
  const state = useDeepLinkAndAuth(setTheme);

  const [inArenaExam, setInArenaExam] = useState<boolean>(false);
  const [zenFocusMode, setZenFocusMode] = useState<boolean>(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showHandbookModal, setShowHandbookModal] = useState(false);
  const [showEdgeAdminModal, setShowEdgeAdminModal] = useState(false);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  const [studioInitialMode, setStudioInitialMode] = useState<
    "exam_bank" | "lesson_5512" | "standard_library"
  >("exam_bank");
  const [remixedLessonPlan, setRemixedLessonPlan] = useState<LessonPlan5512 | null>(null);
  const [remixedExamSeed, setRemixedExamSeed] = useState<{
    title: string;
    questionIds: string[];
    nonce: number;
  } | null>(null);
  const [classroomInitialSubTab, setClassroomInitialSubTab] = useState<
    | "assignments"
    | "roster"
    | "submissions"
    | "discussions"
    | "live_workspace"
    | "gradebook_reports"
  >("assignments");
  const [classroomSubTabNonce, setClassroomSubTabNonce] = useState<number>(0);
  const [teacherQuickQuery, setTeacherQuickQuery] = useState("");
  const teacherQuickSearchRef = useRef<HTMLInputElement | null>(null);

  const [externalCustomExam, setExternalCustomExam] = useState<{
    title: string;
    questions: MultipleChoiceQuestion[];
    nonce: number;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    setTimeout(() => setToastNotice(null), 3500);
  }, []);

  const checkFeature = useCallback(
    (featureKey: FeatureKey) =>
      evaluateFeatureAccess({
        featureKey,
        profile: state.userProfile
          ? {
              personaMode: state.userProfile.personaMode || state.activePersona,
              accountStatus: state.userProfile.accountStatus,
              accessStatus: state.userProfile.accessStatus,
              planTier: state.userProfile.planTier,
            }
          : {
              personaMode: state.activePersona,
              accountStatus: "active",
              accessStatus: "approved",
              planTier: "free",
            },
        isAdmin: state.isAdmin,
        config: state.featureConfig,
      }),
    [state.userProfile, state.activePersona, state.isAdmin, state.featureConfig],
  );

  const handlers = useAppHandlers({
    firebaseUser: state.firebaseUser,
    activeUid: state.activeUid,
    displayName: state.displayName,
    activePersona: state.activePersona,
    setTheme,
    setUserDb: state.setUserDb,
    setAuthError: state.setAuthError,
    setShowAccountModal,
    setGuestPersona: state.setGuestPersona,
    setActiveTab: state.setActiveTab,
    setShareSlugParam: state.setShareSlugParam,
    setSharedResource: state.setSharedResource,
    setRemixedLessonPlan,
    setRemixedExamSeed,
    setStudioInitialMode,
    showToast,
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && showAccountModal) {
        setShowAccountModal(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (teacherQuickSearchRef.current) {
          e.preventDefault();
          teacherQuickSearchRef.current.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAccountModal]);

  const mergedInitialDb = useMemo(() => {
    const base = state.userDb ? { ...state.userDb } : {};
    const currentLib = reconcileLibraryWithSeed(base.library, state.seedLibrary);
    if (state.canonicalQuestions.length === 0) {
      return { ...base, library: currentLib };
    }
    const seen = new Set(currentLib.questions.map((q) => q.id));
    const approvedCloud = state.canonicalQuestions.filter(
      (q) => q.approvalStatus === "approved" && !seen.has(q.id),
    );
    return {
      ...base,
      library: {
        ...currentLib,
        questions:
          approvedCloud.length > 0
            ? [...approvedCloud, ...currentLib.questions]
            : currentLib.questions,
      },
    };
  }, [state.userDb, state.canonicalQuestions, state.seedLibrary]);

  const allQuestionPool = useMemo(() => {
    const map = new Map<string, MultipleChoiceQuestion>();
    for (const q of state.canonicalQuestions) map.set(q.id, q);
    for (const q of state.seedLibrary.questions) {
      if (!map.has(q.id)) map.set(q.id, q);
    }
    return Array.from(map.values());
  }, [state.canonicalQuestions, state.seedLibrary]);

  const dueVaultItems = useMemo(() => {
    const now = Date.now();
    return state.vaultItems.filter((item) => !item.mastered && (item.nextReviewAt ?? 0) <= now);
  }, [state.vaultItems]);

  const launchQuick5Questions = () => {
    const qs = allQuestionPool.filter((q) => q.content && q.content.length > 15).slice(0, 5);
    if (qs.length === 0) {
      state.setActiveTab("arena");
      return;
    }
    setExternalCustomExam({
      title: "Mục tiêu 10 phút hôm nay (5 câu trọng tâm)",
      questions: qs,
      nonce: Date.now(),
    });
    state.setActiveTab("arena");
  };

  const launchDemoMathExam = () => {
    const mathQs = allQuestionPool.filter(
      (q) => q.subjectId === "math" && q.content && q.content.length > 15,
    );
    const chosen = (mathQs.length >= 5 ? mathQs : allQuestionPool.filter((q) => q.content && q.content.length > 15)).slice(0, 10);
    if (chosen.length === 0) {
      state.setActiveTab("arena");
      return;
    }
    setExternalCustomExam({
      title: "Đề Minh Họa Toán Trọng Tâm",
      questions: chosen,
      nonce: Date.now(),
    });
    state.setActiveTab("arena");
  };

  const handleTogglePaperMode = () => {
    const nextTheme = theme === "paper" ? "daylight" : "paper";
    handlers.handleThemeChange(nextTheme);
  };

  const launchDueSpacedRepetition = () => {
    const ids = new Set(dueVaultItems.map((i) => i.questionId).filter(Boolean));
    const qs = allQuestionPool.filter((q) => ids.has(q.id));
    if (qs.length === 0) {
      state.setActiveTab("vault_help");
      return;
    }
    setExternalCustomExam({
      title: `Ôn tập giãn cách đến hạn (${qs.length} câu)`,
      questions: qs,
      nonce: Date.now(),
    });
    state.setActiveTab("arena");
  };

  const navItems = useMemo(
    () => buildNavItems(state.activePersona, state.isAdmin),
    [state.activePersona, state.isAdmin],
  );

  if (state.examStudioRouteActive) {
    return (
      <Suspense fallback={<div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950 p-6 text-xs font-bold text-slate-500">Đang khởi chạy Trình Soạn Thảo Đề Chuẩn BGD (#exam-studio)...</div>}>
        <StandaloneExamStudioPage
          authUser={state.firebaseUser}
          isVerifiedAdmin={state.isAdmin}
          onBackToLibrary={() => {
            try { window.location.hash = ""; } catch { /* ignore */ }
            state.setExamStudioRouteActive(false);
          }}
        />
      </Suspense>
    );
  }

  if (state.reportIdParam) {
    return (
      <ParentReportViewer
        reportId={state.reportIdParam}
        onBackToApp={() => {
          state.setReportIdParam(null);
          try { window.history.replaceState({}, "", "/"); } catch { /* ignore */ }
        }}
      />
    );
  }

  if (state.examCodeParam) {
    const clearExamUrl = () => {
      state.setExamCodeParam(null);
      try { window.history.replaceState({}, "", "/"); } catch { /* ignore */ }
    };
    return (
      <Suspense fallback={<div className="min-h-screen grid place-items-center bg-slate-50 dark:bg-slate-950 p-6 text-xs font-bold text-slate-500">Đang mở Phòng thi trực tuyến mã {state.examCodeParam}...</div>}>
        <OnlineExamRoomView
          accessCode={state.examCodeParam}
          uid={state.firebaseUser?.uid || null}
          displayName={state.displayName}
          fallbackQuestionPool={allQuestionPool}
          onExitToHome={clearExamUrl}
          onFallbackToCatalog={() => { clearExamUrl(); state.setActiveTab("arena"); }}
        />
      </Suspense>
    );
  }

  if (
    state.embedParams.module === "vnedu_parent" ||
    state.embedParams.module === "eureka_exam" ||
    state.embedParams.module === "azota_exam" ||
    state.embedParams.module === "live_classroom"
  ) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-2 md:p-4">
        <Suspense fallback={<div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-xs font-bold text-slate-500">Đang tải module nhúng...</div>}>
          {state.embedParams.module === "vnedu_parent" && (
            <VnEduParentConnectPortal
              compactEmbed={true}
              tenantId={state.embedParams.tenant}
              currentUser={state.firebaseUser ? { uid: state.firebaseUser.uid, displayName: state.displayName, email: state.firebaseUser.email } : null}
            />
          )}
          {(state.embedParams.module === "eureka_exam" || state.embedParams.module === "azota_exam") && (
            <EurekaTeacherClassroomLMS
              currentUser={{ uid: state.activeUid, displayName: state.displayName, email: state.firebaseUser?.email, role: state.activePersona === "teacher" ? "teacher" : "student" }}
              onOpenStandardLibrary={() => state.setActiveTab("studio")}
            />
          )}
          {state.embedParams.module === "live_classroom" && (
            <div className="mx-auto max-w-5xl">
              <LiveWorkspaceClassroomHub
                tenantId={state.embedParams.tenant}
                classroomId={`embed-${state.embedParams.tenant}`}
                classroomName={`Lớp học Trực tuyến (${state.embedParams.tenant})`}
                canManage={state.activePersona === "teacher" || state.isAdmin}
                currentUser={{ uid: state.activeUid, displayName: state.displayName }}
              />
            </div>
          )}
        </Suspense>
      </div>
    );
  }

  const summaryStars = state.userDb?.stars ?? state.userProfile?.stars ?? 0;
  const summaryXp = state.userDb?.xp ?? state.userProfile?.xp ?? 0;
  const summaryStreak =
    state.userDb?.streak?.currentStreakDays ??
    state.userProfile?.streakDays ??
    state.userDb?.studyGoal?.currentStreakDays ??
    0;
  const summaryGoalScore = state.userDb?.studyGoal?.targetScore ?? 9.0;
  const dailyGoalTarget = state.userProfile?.dailyMicroGoalCount ?? 5;
  const todayStr = new Date().toLocaleDateString("vi-VN");
  const todayQuestionsDone = (state.userDb?.history || [])
    .filter((h) => h.completedAt?.includes(todayStr))
    .reduce((acc, h) => acc + (h.totalQuestions || 0), 0);
  const dailyProgressPct = Math.min(100, Math.round((todayQuestionsDone / Math.max(1, dailyGoalTarget)) * 100));

  const isGatedMember = Boolean(
    !state.isAdmin &&
      state.firebaseUser &&
      state.userProfile &&
      (state.userProfile.accountStatus === "suspended" ||
        state.userProfile.accessStatus === "revoked" ||
        (state.userProfile.accessStatus === "pending" && state.userProfile.registrationCompleted)),
  );

  return (
    <AppShellChrome
      theme={theme}
      onThemeChange={handlers.handleThemeChange}
      navItems={navItems}
      activeTab={state.activeTab}
      onSetActiveTab={state.setActiveTab}
      isAdmin={state.isAdmin}
      isSignedIn={Boolean(state.firebaseUser)}
      authReady={state.authReady}
      displayName={state.displayName}
      activePersona={state.activePersona}
      inArenaExam={inArenaExam}
      zenFocusMode={inArenaExam && zenFocusMode}
      showHandbookModal={showHandbookModal}
      toastNotice={toastNotice}
      tenantTheme={state.tenantTheme}
      onDismissToast={() => setToastNotice(null)}
      onOpenHandbook={() => setShowHandbookModal(true)}
      onOpenEdgeAdmin={() => setShowEdgeAdminModal(true)}
      onOpenAccount={() => setShowAccountModal(true)}
    >
      {isGatedMember && state.userProfile && state.firebaseUser ? (
        <PendingOrRevokedGateCard
          mode={state.userProfile.accountStatus === "suspended" ? "suspended" : state.userProfile.accessStatus === "revoked" ? "revoked" : "pending"}
          displayName={state.displayName}
          email={state.firebaseUser.email || null}
          userProfile={state.userProfile}
          onEditRegistration={() => state.setShowRegistrationModal(true)}
          onRefreshStatus={() => window.location.reload()}
          onSignOut={handlers.handleSignOut}
        />
      ) : (
        <>
          {state.activeTab === "overview" && (
            <OverviewDashboard
              uid={state.firebaseUser?.uid || null}
              displayName={state.displayName}
              email={state.firebaseUser?.email || null}
              isAdmin={state.isAdmin}
              activePersona={state.activePersona}
              userProfile={state.userProfile}
              featureConfig={state.featureConfig}
              userDb={state.userDb}
              submissions={state.submissions}
              vaultItems={state.vaultItems}
              canonicalQuestions={state.canonicalQuestions}
              teacherClassrooms={state.teacherClassrooms}
              enrolledClassRefs={state.enrolledClassRefs}
              helpTickets={state.helpTickets}
              dueVaultItems={dueVaultItems}
              summaryStars={summaryStars}
              summaryXp={summaryXp}
              summaryStreak={summaryStreak}
              summaryGoalScore={summaryGoalScore}
              dailyGoalTarget={dailyGoalTarget}
              todayQuestionsDone={todayQuestionsDone}
              dailyProgressPct={dailyProgressPct}
              teacherQuickQuery={teacherQuickQuery}
              setTeacherQuickQuery={setTeacherQuickQuery}
              teacherQuickSearchRef={teacherQuickSearchRef}
              theme={theme}
              localQuestionPool={allQuestionPool}
              onTogglePaperMode={handleTogglePaperMode}
              onLaunchDemoExam={launchDemoMathExam}
              onLaunchPractice5={launchQuick5Questions}
              onLaunchDueSpacedRepetition={launchDueSpacedRepetition}
              onStartZpd15mDrill={(title, questions) => {
                setExternalCustomExam({ title, questions, nonce: Date.now() });
                state.setActiveTab("arena");
              }}
              onSetActiveTab={state.setActiveTab}
              onOpenRegistration={() => state.setShowRegistrationModal(true)}
              onOpenStudioMode={(mode) => { setStudioInitialMode(mode); state.setActiveTab("studio"); }}
              onOpenClassroomSubTab={(sub) => {
                setClassroomInitialSubTab(sub);
                setClassroomSubTabNonce((n) => n + 1);
                state.setActiveTab("classrooms");
              }}
            />
          )}

          <AppTabWorkspace
            activeTab={state.activeTab}
            firebaseUser={state.firebaseUser}
            activeUid={state.activeUid}
            displayName={state.displayName}
            activePersona={state.activePersona}
            isAdmin={state.isAdmin}
            mergedInitialDb={mergedInitialDb}
            canonicalQuestions={state.canonicalQuestions}
            seedQuestions={state.seedLibrary.questions}
            teacherClassrooms={state.teacherClassrooms}
            enrolledClassRefs={state.enrolledClassRefs}
            submissions={state.submissions}
            vaultItems={state.vaultItems}
            helpTickets={state.helpTickets}
            communityHelpers={state.communityHelpers}
            externalCustomExam={externalCustomExam}
            studioInitialMode={studioInitialMode}
            remixedLessonPlan={remixedLessonPlan}
            remixedExamSeed={remixedExamSeed}
            classroomInitialSubTab={classroomInitialSubTab}
            classroomSubTabNonce={classroomSubTabNonce}
            allQuestionPool={allQuestionPool}
            theme={theme}
            zenFocusMode={zenFocusMode}
            onTogglePaperMode={handleTogglePaperMode}
            onToggleZenFocusMode={() => setZenFocusMode((z) => !z)}
            checkFeature={checkFeature}
            onSetActiveTab={state.setActiveTab}
            onShowToast={showToast}
            onDatabaseChange={handlers.handleDatabaseChange}
            onAskAiTutor={handlers.handleAskAiTutor}
            onSaveQuestionToVault={handlers.handleQuickSaveToVault}
            onRequestPeerHelp={handlers.handleQuickRequestPeerHelp}
            onExamStateChange={(active) => {
              setInArenaExam(active);
              if (!active) setZenFocusMode(false);
            }}
            onRequireSignIn={handlers.handleGoogleSignIn}
            onOpenHandbook={() => setShowHandbookModal(true)}
            onPreviewReport={(id) => state.setReportIdParam(id)}
            onLaunchCustomExam={(title, questions) => {
              setExternalCustomExam({ title, questions, nonce: Date.now() });
              state.setActiveTab("arena");
            }}
          />
        </>
      )}

      <ModalRegistry
        showAccountModal={showAccountModal}
        setShowAccountModal={setShowAccountModal}
        showHandbookModal={showHandbookModal}
        setShowHandbookModal={setShowHandbookModal}
        showEdgeAdminModal={showEdgeAdminModal}
        setShowEdgeAdminModal={setShowEdgeAdminModal}
        showRegistrationModal={state.showRegistrationModal}
        setShowRegistrationModal={state.setShowRegistrationModal}
        firebaseUser={state.firebaseUser}
        userProfile={state.userProfile}
        displayName={state.displayName}
        activePersona={state.activePersona}
        isAdmin={state.isAdmin}
        authError={state.authError}
        summaryStars={summaryStars}
        summaryXp={summaryXp}
        sharedResource={state.sharedResource}
        sharedLoading={state.sharedLoading}
        onClearShareSlugParam={handlers.clearShareSlugParam}
        onRemixSharedResource={handlers.handleRemixSharedResource}
        onGoogleSignIn={handlers.handleGoogleSignIn}
        onSignOut={handlers.handleSignOut}
        onSwitchPersona={handlers.handleSwitchPersona}
        onSetActiveTab={state.setActiveTab}
        onShowToast={showToast}
      />
    </AppShellChrome>
  );
}
