import { useCallback } from "react";
import { signInWithPopup, signOut, type User as FirebaseUser } from "firebase/auth";
import type { ThemeMode } from "../components/ThemeAndPwaControls";
import { remixSharedResourceUseCase } from "../application/use-cases/examAndClassroomUseCases";
import type { LessonPlan5512, SharedResourceRecord } from "../domain/ports";
import { geminiEdgeAiGateway } from "../infrastructure/cloudflare/CloudflareEdgeAdapter";
import {
  auth,
  clearWorkspaceAccessToken,
  formatFirebaseAuthErrorVi,
  googleProvider,
} from "../lib/firebase";
import {
  createHelpTicket,
  generateShortId,
  isRootAdminEmail,
  savePersonalVaultItem,
  saveQuestionToCanonicalBank,
  updateUserProfileFields,
} from "../services/firestoreEcosystem";
import type {
  MultipleChoiceQuestion,
  PersistedUserDatabase,
  PersonaMode,
} from "../modules/vinatest/vinatest-types";
import { STORAGE_KEY_PREFIX, type MainTab } from "./navigationConfig";

interface UseAppHandlersProps {
  firebaseUser: FirebaseUser | null;
  activeUid: string;
  displayName: string;
  activePersona: PersonaMode;
  setTheme: (next: ThemeMode) => void;
  setUserDb: React.Dispatch<React.SetStateAction<Partial<PersistedUserDatabase> | null>>;
  setAuthError: React.Dispatch<React.SetStateAction<string | null>>;
  setShowAccountModal: React.Dispatch<React.SetStateAction<boolean>>;
  setGuestPersona: React.Dispatch<React.SetStateAction<PersonaMode>>;
  setActiveTab: React.Dispatch<React.SetStateAction<MainTab>>;
  setShareSlugParam: React.Dispatch<React.SetStateAction<string | null>>;
  setSharedResource: React.Dispatch<React.SetStateAction<SharedResourceRecord | null>>;
  setRemixedLessonPlan: React.Dispatch<React.SetStateAction<LessonPlan5512 | null>>;
  setRemixedExamSeed: React.Dispatch<
    React.SetStateAction<{ title: string; questionIds: string[]; nonce: number } | null>
  >;
  setStudioInitialMode: React.Dispatch<
    React.SetStateAction<"exam_bank" | "lesson_5512" | "standard_library">
  >;
  showToast: (msg: string) => void;
}

export function useAppHandlers({
  firebaseUser,
  activeUid,
  displayName,
  activePersona,
  setTheme,
  setUserDb,
  setAuthError,
  setShowAccountModal,
  setGuestPersona,
  setActiveTab,
  setShareSlugParam,
  setSharedResource,
  setRemixedLessonPlan,
  setRemixedExamSeed,
  setStudioInitialMode,
  showToast,
}: UseAppHandlersProps) {
  const handleThemeChange = (next: ThemeMode) => {
    setTheme(next);
    if (firebaseUser) {
      updateUserProfileFields(firebaseUser.uid, { themePreference: next }).catch(() => undefined);
    }
  };

  const handleDatabaseChange = useCallback(
    (nextDb: PersistedUserDatabase) => {
      setUserDb(nextDb);
      try {
        localStorage.setItem(`${STORAGE_KEY_PREFIX}${activeUid}`, JSON.stringify(nextDb));
      } catch {
        // Ignore storage quota errors
      }
      if (firebaseUser) {
        updateUserProfileFields(firebaseUser.uid, {
          stars: nextDb.stars,
          xp: nextDb.xp,
          streakDays: nextDb.streak?.currentStreakDays,
          bestStreakDays: nextDb.streak?.bestStreakDays,
          freezeTokens: nextDb.streak?.freezeTokens,
          todayStreakStatus: nextDb.streak?.todayStatus,
        }).catch(() => undefined);
      }
    },
    [activeUid, firebaseUser, setUserDb],
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (isRootAdminEmail(cred.user?.email)) {
        if (!cred.user.emailVerified) {
          setAuthError(
            "Tài khoản Google chưa được xác minh email (emailVerified). Vui lòng xác minh email Google trước khi truy cập quyền Quản trị viên.",
          );
          setShowAccountModal(true);
          return;
        }
        showToast(
          `Xác thực Google Auth thành công: Quyền Quản trị viên Gốc (${cred.user.email}) đã được kích hoạt.`,
        );
      }
      setShowAccountModal(false);
    } catch (err) {
      setAuthError(formatFirebaseAuthErrorVi(err));
      setShowAccountModal(true);
    }
  };

  const handleSignOut = async () => {
    clearWorkspaceAccessToken();
    await signOut(auth);
    setShowAccountModal(false);
  };

  const handleSwitchPersona = async (mode: PersonaMode) => {
    setGuestPersona(mode);
    if (firebaseUser) {
      await updateUserProfileFields(firebaseUser.uid, { personaMode: mode });
    }
  };

  const handleAskAiTutor = useCallback(
    async (
      prompt: string,
      question: MultipleChoiceQuestion,
      followUp?: {
        message: string;
        history: Array<{ role: "user" | "assistant"; text: string }>;
      },
      onChunk?: (partialText: string) => void,
    ) => {
      const res = await geminiEdgeAiGateway.askSocraticHint({
        prompt,
        question: {
          id: question.id,
          content: question.content,
          grade: question.grade,
          chapter: question.chapter,
          topic: question.topic,
          questionCategory: question.questionCategory,
          difficulty: question.difficulty,
        },
        followUpMessage: followUp?.message,
        conversationHistory: followUp?.history,
        includeVisual: !followUp?.message,
        onChunk,
      });
      return { reply: res.reply, visual: res.visual };
    },
    [],
  );

  const handleQuickSaveToVault = async (q: MultipleChoiceQuestion) => {
    if (!firebaseUser) {
      showToast("Hãy đăng nhập Google ở góc phải để lưu câu hỏi vào Thư viện Cloud!");
      setShowAccountModal(true);
      return;
    }
    try {
      await savePersonalVaultItem(firebaseUser.uid, {
        itemType: "saved_question",
        title: q.questionCategory || q.topic || "Câu hỏi đã lưu từ Đấu Trường",
        questionId: q.id,
        note: `Chương: ${q.chapter || "Tổng hợp"}`,
        mastered: false,
      });
      showToast("Đã lưu câu hỏi vào Thư viện riêng (tự xếp lịch ôn tập giãn cách)!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể lưu câu hỏi.");
    }
  };

  const handleQuickRequestPeerHelp = async (q: MultipleChoiceQuestion) => {
    if (!firebaseUser) {
      showToast("Hãy đăng nhập Google để mở phiếu nhờ bạn giỏi hoặc thầy cô trợ giúp!");
      setShowAccountModal(true);
      return;
    }
    try {
      await createHelpTicket({
        requesterId: firebaseUser.uid,
        requesterName: displayName,
        subjectId: q.subjectId,
        questionId: q.id,
        questionContent: q.content,
        studentAttemptNote: `Cần giải thích thêm câu dạng "${q.questionCategory || q.topic || "này"}".`,
        targetHelperType: "any",
      });
      setActiveTab("vault_help");
      showToast("Đã mở phiếu nhờ trợ giúp và chuyển sang phòng kèm cặp 1-1!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể mở phiếu trợ giúp.");
    }
  };

  const clearShareSlugParam = () => {
    setShareSlugParam(null);
    setSharedResource(null);
    try {
      window.history.replaceState({}, "", "/");
    } catch {
      // ignore history errors
    }
  };

  const handleRemixSharedResource = async (resource: SharedResourceRecord) => {
    if (!firebaseUser) {
      showToast("Đăng nhập Google để nhân bản tài nguyên về Studio của Thầy/Cô!");
      setShowAccountModal(true);
      throw new Error("Cần đăng nhập Google trước khi nhân bản về Studio.");
    }
    await remixSharedResourceUseCase(resource.shareSlug).catch(() => undefined);
    if (activePersona !== "teacher") {
      await handleSwitchPersona("teacher").catch(() => undefined);
    }
    if (resource.resourceType === "lesson_plan") {
      const lpPayload = resource.payload as Partial<LessonPlan5512>;
      const nowIso = new Date().toISOString();
      const emptyStage = (title: string, durationMin: number) => ({
        title,
        durationMin,
        goal: "",
        content: "",
        expectedProduct: "",
        organization: "",
      });
      const clonedLesson: LessonPlan5512 = {
        id: `lp_remix_${Date.now().toString(36)}`,
        authorUid: firebaseUser.uid,
        authorName: displayName,
        lessonTitle: lpPayload.lessonTitle
          ? `${lpPayload.lessonTitle} (Bản nhân bản)`
          : resource.title,
        subjectName: lpPayload.subjectName || resource.subjectName,
        gradeLevel: lpPayload.gradeLevel || resource.gradeLevel,
        textbookSeries: lpPayload.textbookSeries || "Kết nối tri thức với cuộc sống",
        durationPeriods: lpPayload.durationPeriods || 1,
        objectives: lpPayload.objectives || { knowledge: "", competencies: "", qualities: "" },
        equipment: lpPayload.equipment || "",
        activities: lpPayload.activities || {
          khoiDong: emptyStage("Hoạt động 1: Khởi động", 5),
          hinhThanhKienThuc: emptyStage("Hoạt động 2: Hình thành kiến thức", 20),
          luyenTap: emptyStage("Hoạt động 3: Luyện tập", 12),
          vanDung: emptyStage("Hoạt động 4: Vận dụng", 8),
        },
        homework: lpPayload.homework || "",
        quickQuizSeeds: lpPayload.quickQuizSeeds || [],
        googleDocUrl: "",
        googleSlidesUrl: "",
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setRemixedLessonPlan(clonedLesson);
      setStudioInitialMode("lesson_5512");
      setActiveTab("studio");
      clearShareSlugParam();
      showToast(`Đã nhân bản Giáo án "${clonedLesson.lessonTitle}" về Xưởng Giáo Án CV 5512!`);
      return;
    }

    const questionsList = Array.isArray(resource.payload?.questions)
      ? (resource.payload.questions as Array<Partial<MultipleChoiceQuestion>>)
      : [];
    const savedIds: string[] = [];
    for (const q of questionsList.slice(0, 30)) {
      if (!q.content) continue;
      const savedId = await saveQuestionToCanonicalBank({
        id: generateShortId("qrmx"),
        authorId: firebaseUser.uid,
        authorName: displayName,
        subjectId: q.subjectId || "math",
        topicId: q.topicId || "general",
        trackIds: q.trackIds || ["track-thpt-qg"],
        format: q.format || "mcq",
        questionType: q.questionType || "calculation",
        difficulty: q.difficulty || "thong_hieu",
        grade: q.grade || "GRADE_12",
        chapter: q.chapter || resource.title,
        topic: q.topic || resource.subjectName,
        questionCategory: q.questionCategory || "Nhân bản từ đồng nghiệp",
        crossTopics: [],
        parentQuestionId: q.id || "",
        content: q.content,
        options: q.options || [
          { id: "A", text: "Phương án A" },
          { id: "B", text: "Phương án B" },
          { id: "C", text: "Phương án C" },
          { id: "D", text: "Phương án D" },
        ],
        correctOptionId: q.correctOptionId || "A",
        statements: q.statements || [],
        shortAnswerValue: q.shortAnswerValue || "",
        explanation: q.explanation || "",
        structuredExplanation: q.structuredExplanation || {
          givenInfo: "",
          conceptHint: "",
          stepByStep: q.explanation || "",
          commonTrap: "",
        },
        approvalStatus: "draft",
        approvedBy: "",
      });
      savedIds.push(savedId);
    }
    setRemixedExamSeed({
      title: `${resource.title} (Bản nhân bản)`,
      questionIds: savedIds,
      nonce: Date.now(),
    });
    setStudioInitialMode("exam_bank");
    setActiveTab("studio");
    clearShareSlugParam();
    showToast(`Đã nhân bản Đề thi (${savedIds.length} câu) vào Xưởng Đề của Thầy/Cô!`);
  };

  return {
    handleThemeChange,
    handleDatabaseChange,
    handleGoogleSignIn,
    handleSignOut,
    handleSwitchPersona,
    handleAskAiTutor,
    handleQuickSaveToVault,
    handleQuickRequestPeerHelp,
    clearShareSlugParam,
    handleRemixSharedResource,
  };
}
