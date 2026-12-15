"use client";

import React, { useEffect, useRef, useState } from "react";
import type { FeatureAccessEvaluation, FeatureKey } from "../../core/feature-entitlements";
import type { VisualSolverPayload } from "../../core/visual-solver-schema";
import type { ThemeMode } from "../../components/ThemeAndPwaControls";
import { ExamFocusToolbar } from "../../components/exam/ExamFocusToolbar";
import { MathScratchpadDrawer } from "../../components/exam/MathScratchpadDrawer";
import { ToanKhaiSangCatalogBrowser } from "../toankhaisang/ToanKhaiSangCatalogBrowser";
import { useArenaWebSocket } from "../toankhaisang/useArenaWebSocket";
import { MultimediaWhiteboard } from "./MultimediaWhiteboard";
import { ScientificCalculator } from "./ScientificCalculator";
import { AnswerSheetSidebar } from "./components/AnswerSheetSidebar";
import { ArenaAnalyticsTab } from "./components/ArenaAnalyticsTab";
import { ArenaHistoryTab } from "./components/ArenaHistoryTab";
import { ArenaLiveRoomBar } from "./components/ArenaLiveRoomBar";
import { ArenaMatrixAndImportTab } from "./components/ArenaMatrixAndImportTab";
import { ArenaTracksOverview } from "./components/ArenaTracksOverview";
import { ArenaTopHeader } from "./components/ArenaTopHeader";
import { ExamHeaderBar } from "./components/ExamHeaderBar";
import { ExamResultSummary } from "./components/ExamResultSummary";
import { QuestionViewport } from "./components/QuestionViewport";
import { useExamSession } from "./hooks/useExamSession";
import type {
  MultipleChoiceQuestion,
  PersistedUserDatabase,
} from "./vinatest-types";

export interface ToanKhaiSangArenaProps {
  /** Thông tin user từ toankhaisang.app (hoặc hồ sơ học viên hiện tại) */
  currentUser?: {
    uid?: string;
    displayName?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } | null;
  /** Tên hiển thị đồng bộ trực tiếp từ shell toankhaisang.app */
  currentUserName?: string;
  /** Dữ liệu đã lưu từ localStorage / database */
  initialDatabase?: Partial<PersistedUserDatabase> | null;
  /** Callback đồng bộ toàn bộ thay đổi (câu hỏi, sao, XP, streak 3 trạng thái, mục tiêu, lịch sử) */
  onDatabaseChange?: (db: PersistedUserDatabase) => void;
  /** Callback gọi Gia sư AI Socratic RAG qua Gemini API backend */
  onAskAiTutor?: (
    prompt: string,
    question: MultipleChoiceQuestion,
    followUp?: {
      message: string;
      history: Array<{ role: "user" | "assistant"; text: string }>;
    },
    onChunk?: (partialText: string) => void,
  ) => Promise<string | { reply: string; visual?: VisualSolverPayload }>;
  /** Bộ đề tự luyện từ Thư viện riêng (Trụ cột 5) */
  externalCustomExam?: {
    title: string;
    questions: MultipleChoiceQuestion[];
    nonce: number;
  } | null;
  /** Lưu nhanh 1 câu hỏi vào Thư viện riêng */
  onSaveQuestionToVault?: (question: MultipleChoiceQuestion) => void;
  /** Mở phiếu nhờ bạn giỏi / tình nguyện viên / thầy cô trợ giúp câu hỏi */
  onRequestPeerHelp?: (question: MultipleChoiceQuestion) => void;
  /** Chuyển nhanh sang Xưởng Đề Cloud của Giáo viên */
  onOpenTeacherStudio?: () => void;
  /** Chuyển nhanh sang Lớp Học Cloud 2 chiều */
  onOpenClassrooms?: () => void;
  /** Báo cho App shell biết khi học sinh đang vào phòng thi CBT Zen */
  onExamStateChange?: (inExam: boolean) => void;
  /** Giao diện Sáng / Giấy ô ly / Tối từ shell */
  theme?: ThemeMode;
  /** Trạng thái Zen Focus ẩn header điều hướng */
  zenFocusMode?: boolean;
  /** Bật/tắt nhanh chế độ Giấy ô ly */
  onTogglePaperMode?: () => void;
  /** Bật/tắt chế độ Tập trung Zen */
  onToggleZenFocusMode?: () => void;
  /** Kiểm tra quyền sử dụng tính năng theo gói Miễn phí / Đóng phí */
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
}

export type VinaTestArenaProps = ToanKhaiSangArenaProps;

export default function ToanKhaiSangArenaModule(props: ToanKhaiSangArenaProps) {
  const {
    onSaveQuestionToVault,
    onRequestPeerHelp,
    onOpenTeacherStudio,
    onOpenClassrooms,
  } = props;

  const s = useExamSession(props);
  const [showScratchpadDrawer, setShowScratchpadDrawer] = useState(false);

  const [liveMatchId, setLiveMatchId] = useState<string>(() => {
    if (typeof window === "undefined") return "tks-live-lobby";
    const param = new URLSearchParams(window.location.search).get("match");
    return param && /^[a-zA-Z0-9_-]{2,48}$/.test(param) ? param : "tks-live-lobby";
  });
  const isPvpLive = s.inExamView && (s.selectedMode === "pvp_battle" || s.activeNav === "pvp");
  const arenaUid = props.currentUser?.uid || "guest";
  const arenaWs = useArenaWebSocket({
    enabled: isPvpLive,
    matchId: liveMatchId,
    uid: arenaUid,
    displayName: s.displayName,
  });

  const sentArenaQuestionIdsRef = useRef<Set<string>>(new Set());
  const sentArenaEndRef = useRef<boolean>(false);

  useEffect(() => {
    sentArenaQuestionIdsRef.current.clear();
    sentArenaEndRef.current = false;
  }, [s.activeQuestions, liveMatchId]);

  useEffect(() => {
    if (isPvpLive && s.isSubmitted && !sentArenaEndRef.current) {
      sentArenaEndRef.current = true;
      arenaWs.sendEndMatch();
    }
  }, [isPvpLive, s.isSubmitted, arenaWs]);

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 text-slate-900 dark:text-slate-100">
      {!s.inExamView && (
        <ArenaTopHeader
          displayName={s.displayName}
          stars={s.stars}
          xp={s.xp}
          streak={s.streak}
          daysUntilExam={s.daysUntilExam}
          referralCode={s.referralCode}
          tracksCount={s.library.tracks.length}
          historyCount={s.history.length}
          activeNav={s.activeNav}
          streakNotice={s.streakNotice}
          sessionNotice={s.sessionNotice}
          showStarRulesModal={s.showStarRulesModal}
          starRules={s.library.starRules}
          onSetShowStarRulesModal={s.setShowStarRulesModal}
          onActivateStreakFreeze={s.activateStreakFreeze}
          onOpenTeacherStudio={onOpenTeacherStudio}
          onOpenClassrooms={onOpenClassrooms}
          onClearStreakNotice={() => s.setStreakNotice("")}
          onClearSessionNotice={() => s.setSessionNotice("")}
          onSelectNav={(nav) => {
            s.setActiveNav(nav);
            if (nav === "tracks") s.setSelectedMode("overview");
          }}
          onStartPvp={() => {
            s.setActiveNav("pvp");
            s.startSession("pvp_battle", "pvp_5q", s.pvpFilterKind);
          }}
        />
      )}

      {s.activeNav === "matrix" && !s.inExamView && (
        <ArenaMatrixAndImportTab
          library={s.library}
          currentSubject={s.currentSubject}
          includeSolutionsExport={s.includeSolutionsExport}
          onSetIncludeSolutionsExport={s.setIncludeSolutionsExport}
          rawPasteText={s.rawPasteText}
          onSetRawPasteText={s.setRawPasteText}
          importNotice={s.importNotice}
          matrixGrade={s.matrixGrade}
          onSetMatrixGrade={s.setMatrixGrade}
          matrixChapterKw={s.matrixChapterKw}
          onSetMatrixChapterKw={s.setMatrixChapterKw}
          matrixMcqCount={s.matrixMcqCount}
          onSetMatrixMcqCount={s.setMatrixMcqCount}
          matrixTfCount={s.matrixTfCount}
          onSetMatrixTfCount={s.setMatrixTfCount}
          matrixSaCount={s.matrixSaCount}
          onSetMatrixSaCount={s.setMatrixSaCount}
          onImportRawText={(e) => void s.handleImportRawText(e)}
          onStartDocPractice={(subjectId, title) => {
            s.setActiveNav("tracks");
            s.startSession("mock_exam", "chill_step", "all", subjectId, title);
          }}
          onStartCustomMatrixSession={() => s.startCustomMatrixSession()}
        />
      )}

      {s.activeNav === "catalog" && !s.inExamView && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3 text-xs">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Tùy chọn xuất Word / In PDF từ Danh mục 2.067 đề:
            </span>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={s.includeSolutionsExport}
                onChange={(e) => s.setIncludeSolutionsExport(e.target.checked)}
              />
              <span>Kèm đáp án &amp; lời giải tư duy 4 bước Toán Khai Sáng</span>
            </label>
          </div>
          <ToanKhaiSangCatalogBrowser
            questions={s.library.questions}
            includeSolutionsOnExport={s.includeSolutionsExport}
            onLaunchExamPractice={(subId, title, _system, examQuestions) => {
              s.setActiveNav("tracks");
              s.startSession("mock_exam", "chill_step", "all", subId, title, examQuestions);
            }}
          />
        </div>
      )}

      {s.activeNav === "tracks" && !s.inExamView && (
        <ArenaTracksOverview
          library={s.library}
          currentTrack={s.currentTrack}
          trackSubjects={s.trackSubjects}
          currentSubject={s.currentSubject}
          statsTab={s.statsTab}
          onSetStatsTab={s.setStatsTab}
          historyLength={s.history.length}
          avgMyScore={s.avgMyScore}
          studyGoal={s.studyGoal}
          streak={s.streak}
          selectedMode={s.selectedMode}
          pvpFilterKind={s.pvpFilterKind}
          onSetPvpFilterKind={s.setPvpFilterKind}
          onSelectTrack={(tr) => {
            s.setSelectedTrackId(tr.id);
            s.setSelectedSubjectId(tr.subjects[0] || "math");
            s.setSelectedMode("overview");
          }}
          onSelectSubject={(subId) => {
            s.setSelectedSubjectId(subId);
            s.setSelectedMode("overview");
          }}
          onSelectNav={(nav) => s.setActiveNav(nav)}
          onShowStarRules={() => s.setShowStarRulesModal(true)}
          onStartSession={(mode, exec, fk) => s.startSession(mode, exec, fk)}
        />
      )}

      {s.inExamView && (
        <div className="rounded-2xl border border-[var(--tks-border)] bg-[var(--tks-surface)] p-4 md:p-5 space-y-5">
          <ExamFocusToolbar
            isZenMode={Boolean(props.zenFocusMode)}
            onToggleZenMode={() => props.onToggleZenFocusMode?.()}
            isScratchpadOpen={showScratchpadDrawer}
            onToggleScratchpad={() => setShowScratchpadDrawer((v) => !v)}
            remainingSeconds={s.remainingSeconds}
            showTimer={s.remainingSeconds > 0}
            isPaperTheme={props.theme === "paper"}
            onTogglePaperTheme={props.onTogglePaperMode}
            statusNote={`${s.activeQuestions.length} câu`}
          />

          <ExamHeaderBar
            currentTrack={s.currentTrack}
            currentSubject={s.currentSubject}
            executionMode={s.executionMode}
            selectedMode={s.selectedMode}
            sessionTitle={s.sessionTitle}
            remainingSeconds={s.remainingSeconds}
            activeQuestions={s.activeQuestions}
            showCalculator={s.showCalculator}
            showWhiteboard={s.showWhiteboard}
            onToggleCalculator={() => s.setShowCalculator((v) => !v)}
            onToggleWhiteboard={() => s.setShowWhiteboard((v) => !v)}
            onExitExam={() => {
              s.setSelectedMode("overview");
              s.setActiveNav("tracks");
            }}
          />

          {showScratchpadDrawer && (
            <MathScratchpadDrawer onClose={() => setShowScratchpadDrawer(false)} />
          )}

          {isPvpLive && (
            <ArenaLiveRoomBar
              matchId={liveMatchId}
              onChangeMatchId={setLiveMatchId}
              connectionState={arenaWs.connectionState}
              roomStatus={arenaWs.roomStatus}
              leaderboard={arenaWs.leaderboard}
              proctorAlerts={arenaWs.proctorAlerts}
              localTabSwitches={arenaWs.localTabSwitches}
              currentUid={arenaUid}
            />
          )}

          {s.showCalculator && (
            <ScientificCalculator onClose={() => s.setShowCalculator(false)} />
          )}
          {s.showWhiteboard && (
            <MultimediaWhiteboard onClose={() => s.setShowWhiteboard(false)} />
          )}

          {s.isSubmitted && s.submissionReport && (
            <ExamResultSummary
              uid={props.currentUser?.uid}
              submissionReport={s.submissionReport}
              practiceAiGrade={s.practiceAiGrade}
              activeQuestions={s.activeQuestions}
              localPool={s.library.questions}
              aiSolutionMap={s.aiSolutionMap}
              onRetryAiGrading={(snap) => void s.runAiPracticeGrading(snap)}
              onLaunch15mDrill={(title, qs) =>
                s.launchQuestionsSession(qs, title, "mock_exam", "serious_timed", 900)
              }
            />
          )}

          <div className="grid gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-9 space-y-4">
              {s.activeQuestions.map((q, idx) => (
                <QuestionViewport
                  key={q.id}
                  q={q}
                  idx={idx}
                  subjectName={s.currentSubject.name}
                  isSubmitted={s.isSubmitted}
                  executionMode={s.executionMode}
                  isFlagged={Boolean(s.flaggedQuestionIds[q.id])}
                  isFocused={s.focusedQuestionIdx === idx}
                  isChecked={Boolean(s.checkedQuestionIds[q.id])}
                  pickedMcq={s.userAnswers[q.id]}
                  pickedTfMap={s.tfAnswers[q.id] || {}}
                  shortAnswerVal={s.shortAnswers[q.id] || ""}
                  chatHistory={s.aiChats[q.id] || []}
                  isAiLoading={Boolean(s.aiLoadingIds[q.id])}
                  followUpValue={s.aiFollowUpInputs[q.id] || ""}
                  aiSolution={s.aiSolutionMap[q.id]}
                  isSolvingNow={Boolean(s.solvingNowIds[q.id])}
                  solveNowError={s.solveNowErrors[q.id]}
                  cardRef={(el) => {
                    s.questionCardRefs.current[q.id] = el;
                  }}
                  onFocus={() => s.setFocusedQuestionIdx(idx)}
                  onToggleFlag={() =>
                    s.setFlaggedQuestionIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                  }
                  onReportError={() => s.handleReportQuestionError(q.id)}
                  onSelectMcq={(optId) => {
                    s.setUserAnswers((prev) => ({ ...prev, [q.id]: optId }));
                    if (isPvpLive && !sentArenaQuestionIdsRef.current.has(q.id)) {
                      sentArenaQuestionIdsRef.current.add(q.id);
                      arenaWs.sendAnswerSubmit(optId === q.correctOptionId, 10);
                    }
                  }}
                  onSelectTf={(stmtId, val) =>
                    s.setTfAnswers((prev) => ({
                      ...prev,
                      [q.id]: { ...(prev[q.id] || {}), [stmtId]: val },
                    }))
                  }
                  onChangeShortAnswer={(val) =>
                    s.setShortAnswers((prev) => ({ ...prev, [q.id]: val }))
                  }
                  onToggleCheck={() =>
                    s.setCheckedQuestionIds((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                  }
                  onAskAi={(followUp) => void s.handleAskAi(q, followUp)}
                  onSolveNowWithAi={() => void s.handleSolveNowWithAi(q)}
                  onChangeFollowUp={(val) =>
                    s.setAiFollowUpInputs((prev) => ({ ...prev, [q.id]: val }))
                  }
                  onSaveQuestionToVault={onSaveQuestionToVault}
                  onRequestPeerHelp={onRequestPeerHelp}
                />
              ))}
            </div>

            <AnswerSheetSidebar
              activeQuestions={s.activeQuestions}
              focusedQuestionIdx={s.focusedQuestionIdx}
              flaggedQuestionIds={s.flaggedQuestionIds}
              isSubmitted={s.isSubmitted}
              isQuestionAnswered={s.isQuestionAnswered}
              onScrollToQuestion={s.scrollToQuestion}
              onSubmitSession={s.submitSession}
              onRestartSession={() =>
                s.startSession(
                  s.selectedMode === "overview" ? "topic" : s.selectedMode,
                  s.executionMode,
                  s.pvpFilterKind,
                )
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-700 pt-4">
            {!s.isSubmitted ? (
              <button
                type="button"
                onClick={s.submitSession}
                className="min-h-[44px] rounded-xl bg-blue-600 px-6 py-3 text-sm font-extrabold text-white hover:bg-blue-700 cursor-pointer"
              >
                Nộp bài &amp; Chấm điểm nhận Sao
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-xl bg-emerald-100 px-4 py-2 text-sm font-extrabold text-emerald-900">
                  Đã hoàn thành bài làm! Chuỗi Streak hôm nay đã được ghi nhận.
                </span>
                <button
                  type="button"
                  onClick={() =>
                    s.startSession(
                      s.selectedMode === "overview" ? "topic" : s.selectedMode,
                      s.executionMode,
                      s.pvpFilterKind,
                    )
                  }
                  className="min-h-[44px] rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Làm đề mới
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {s.activeNav === "analytics" && !s.inExamView && (
        <ArenaAnalyticsTab
          studyGoal={s.studyGoal}
          onSetStudyGoal={s.setStudyGoal}
          showGoalEditor={s.showGoalEditor}
          onToggleGoalEditor={() => s.setShowGoalEditor((v) => !v)}
          daysUntilExam={s.daysUntilExam}
          streak={s.streak}
          historyLength={s.history.length}
          avgMyScore={s.avgMyScore}
          subjects={s.library.subjects}
          currentSubject={s.currentSubject}
          microSkillStats={s.microSkillStats}
          onSelectSubject={(id) => s.setSelectedSubjectId(id)}
          onActivateStreakFreeze={s.activateStreakFreeze}
          onStartTopicRemediation={() => {
            s.setActiveNav("tracks");
            s.startSession("topic", "chill_step");
          }}
          onStartMicroSkillSession={(catKw) => s.startCustomMatrixSession(catKw)}
        />
      )}

      {s.activeNav === "history" && !s.inExamView && (
        <ArenaHistoryTab history={s.history} />
      )}
    </div>
  );
}
