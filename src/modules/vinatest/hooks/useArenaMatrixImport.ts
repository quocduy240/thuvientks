import { useState } from "react";
import { previewOrCommitLibraryImportEdge } from "../../../adapters/cloudflareEdgeClient";
import type { FeatureAccessEvaluation, FeatureKey } from "../../../core/feature-entitlements";
import {
  buildCustomMatrixExam,
  mergeVinaTestLibrary,
  parseRawExamTextToQuestions,
} from "../vinatest-importer";
import type {
  ExamSubject,
  ExamTrack,
  MultipleChoiceQuestion,
  VinaTestDataLibrary,
} from "../vinatest-types";
import type { ArenaNavTab } from "../types/arenaUiTypes";

interface UseArenaMatrixImportProps {
  library: VinaTestDataLibrary;
  setLibrary: React.Dispatch<React.SetStateAction<VinaTestDataLibrary>>;
  currentSubject: ExamSubject;
  currentTrack: ExamTrack;
  currentUserUid?: string;
  displayName: string;
  checkFeature?: (key: FeatureKey) => FeatureAccessEvaluation;
  setSessionNotice: React.Dispatch<React.SetStateAction<string>>;
  onLaunchCustomExam: (questions: MultipleChoiceQuestion[], title: string) => void;
  setActiveNav: React.Dispatch<React.SetStateAction<ArenaNavTab>>;
}

export function useArenaMatrixImport({
  library,
  setLibrary,
  currentSubject,
  currentTrack,
  currentUserUid,
  displayName,
  checkFeature,
  setSessionNotice,
  onLaunchCustomExam,
  setActiveNav,
}: UseArenaMatrixImportProps) {
  const [rawPasteText, setRawPasteText] = useState<string>("");
  const [importNotice, setImportNotice] = useState<string>("");
  const [includeSolutionsExport, setIncludeSolutionsExport] = useState<boolean>(true);
  const [matrixGrade, setMatrixGrade] = useState<string>("");
  const [matrixChapterKw, setMatrixChapterKw] = useState<string>("");
  const [matrixMcqCount, setMatrixMcqCount] = useState<number>(12);
  const [matrixTfCount, setMatrixTfCount] = useState<number>(4);
  const [matrixSaCount, setMatrixSaCount] = useState<number>(6);

  function startCustomMatrixSession(categoryKw?: string) {
    if (checkFeature) {
      const ev = checkFeature("student_custom_matrix");
      if (!ev.allowed) {
        setSessionNotice(ev.reason);
        return;
      }
    }
    const customQs = buildCustomMatrixExam(library.questions, {
      subjectId: currentSubject.id,
      grade: matrixGrade || undefined,
      chapterKeyword: matrixChapterKw || undefined,
      categoryKeyword: categoryKw || undefined,
      part1McqCount: matrixMcqCount,
      part2TrueFalseCount: matrixTfCount,
      part3ShortAnswerCount: matrixSaCount,
    });
    if (customQs.length === 0) return;
    onLaunchCustomExam(
      customQs,
      categoryKw
        ? `Luyện dạng: ${categoryKw}`
        : `Đề Ma Trận ${currentSubject.name} (${customQs.length} câu)`,
    );
    setActiveNav("tracks");
  }

  async function handleImportRawText(e: React.FormEvent) {
    e.preventDefault();
    const raw = rawPasteText.trim();
    if (!raw) return;
    try {
      let localMsg = "";
      let payloadForCloud: unknown = raw;
      let formatForCloud: "auto" | "raw_text_exam" = "raw_text_exam";

      if (raw.startsWith("{") || raw.startsWith("[")) {
        const parsedJson = JSON.parse(raw);
        const res = mergeVinaTestLibrary(library, parsedJson);
        setLibrary(res.merged);
        payloadForCloud = parsedJson;
        formatForCloud = "auto";
        localMsg = `✓ Đã nạp ${res.addedQuestions} câu hỏi và ${res.addedDocs} đề thi từ JSON!`;
      } else {
        const parsedQs = parseRawExamTextToQuestions(raw, {
          subjectId: currentSubject.id,
          topicId: currentSubject.topics[0]?.id || "general",
          trackIds: [currentTrack.id],
        });
        if (parsedQs.length === 0) {
          setImportNotice(
            "⚠️ Không tìm thấy câu hỏi đúng định dạng (Câu 1: ... A. ... B. ... C. ... D. ... Đáp án: A).",
          );
          return;
        }
        setLibrary((prev) => ({
          ...prev,
          questions: [...parsedQs, ...prev.questions],
        }));
        localMsg = `✓ Đã bóc tách ${parsedQs.length} câu hỏi mới vào môn ${currentSubject.name}!`;
      }

      if (currentUserUid && currentUserUid !== "guest") {
        try {
          const cloudRes = await previewOrCommitLibraryImportEdge({
            format: formatForCloud,
            rawPayload: payloadForCloud,
            defaults: {
              subjectId: currentSubject.id,
              grade: 12,
              examTitle: `Đóng góp từ ${displayName} (${currentSubject.name})`,
              sourceName: `Đóng góp Toán Khai Sáng (${currentSubject.name})`,
              authorName: displayName,
              visibilityScope: "federated_global",
            },
            mode: "commit",
            archiveToR2: true,
          });
          localMsg += ` · Đã lưu Cloud (${cloudRes.questionsAdded ?? 0} câu mới, ${cloudRes.examsAdded ?? 0} đề).`;
        } catch {
          localMsg +=
            " (Đã lưu cục bộ; cần quyền Giáo viên/Admin để đẩy thẳng lên kho chung.)";
        }
      }
      setImportNotice(localMsg);
      setRawPasteText("");
    } catch (err) {
      setImportNotice(`⚠️ Lỗi định dạng dữ liệu: ${(err as Error).message}`);
    }
  }

  return {
    rawPasteText,
    setRawPasteText,
    importNotice,
    includeSolutionsExport,
    setIncludeSolutionsExport,
    matrixGrade,
    setMatrixGrade,
    matrixChapterKw,
    setMatrixChapterKw,
    matrixMcqCount,
    setMatrixMcqCount,
    matrixTfCount,
    setMatrixTfCount,
    matrixSaCount,
    setMatrixSaCount,
    startCustomMatrixSession,
    handleImportRawText,
  };
}
