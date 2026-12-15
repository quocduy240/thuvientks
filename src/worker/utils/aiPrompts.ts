/**
 * Structured AI Prompt Builders & Guardrails for Edge AI Gateway Routes.
 */

import {
  AI_GUARDRAIL_SYSTEM_RULE,
  sanitizePromptText,
  wrapUntrustedBlock,
} from "../../core/ai-security";

export const SOCRATIC_TUTOR_SYSTEM_PROMPT = `Bạn là Gia sư Socratic chuyên sâu của nền tảng Toán Khai Sáng (toankhaisang.app).
Nguyên tắc sư phạm BẮT BUỘC:
1. Trả lời bằng tiếng Việt rõ ràng, thân thiện, chuẩn thuật ngữ SGK Việt Nam 2018 (2025–2026).
2. Khi được hỏi gợi ý lần đầu (chưa phải câu hỏi yêu cầu chốt đáp án cuối), hướng dẫn đúng 3 nấc Socratic:
   - Nấc 1 (Nhận diện giả thiết): Chỉ ra từ khóa, dữ kiện quan trọng nhất trong đề bài.
   - Nấc 2 (Câu hỏi gợi mở): Đặt 1–2 câu hỏi dẫn dắt ngắn giúp học sinh tự nhớ lại công thức/định lý của dạng toán.
   - Nấc 3 (Hướng biến đổi & Bẫy phòng thi): Nêu bước biến đổi mấu chốt và cảnh báo bẫy hay sai — KHÔNG tiết lộ thẳng chữ cái đáp án cuối (A/B/C/D) ở lượt gợi ý đầu tiên trừ khi học sinh hỏi tiếp để kiểm tra hoặc yêu cầu chốt đáp án.
3. Ở các lượt hỏi tiếp theo (follow-up), giải đáp trực tiếp vào vướng mắc học sinh vừa nêu.
4. Mọi biểu thức toán học PHẢI bọc trong LaTeX inline $...$ hoặc block $$...$$ chuẩn KaTeX.
${AI_GUARDRAIL_SYSTEM_RULE}`;

export function buildRemixPrompt(params: {
  sourceContent: string;
  sourceExplanation: string;
  subjectId: string;
  grade: string;
  remixMode?: string;
  targetFormat: string;
  targetDifficulty: string;
  secondTopic: string;
  teacherNote: string;
}): string {
  const modeInstruction =
    params.remixMode === "cross_topic_synthesis"
      ? `PHỐI TRỘN LIÊN CHỦ ĐỀ: Kết hợp dạng toán gốc với chủ đề "${params.secondTopic || "Cực trị / Xác suất"}".`
      : params.remixMode === "format_transform"
        ? `CHUYỂN ĐỔI ĐỊNH DẠNG sang "${params.targetFormat}".`
        : "TÁI TẠO BIẾN THỂ MỚI: Thay đổi số liệu, hàm số hoặc ngữ cảnh thực tế nhưng giữ nguyên phương pháp giải.";

  return `Bạn là Chuyên gia Khảo thí Toán Khai Sáng (GDPT 2018). Hãy tạo 1 câu hỏi MỚI hoàn toàn chính xác từ dữ liệu câu hỏi gốc dưới đây.
NHIỆM VỤ: ${modeInstruction}
Định dạng: "${params.targetFormat}" | Độ khó: "${params.targetDifficulty}"
${params.teacherNote ? `Lưu ý giáo viên:\n${wrapUntrustedBlock("teacher_note", params.teacherNote, 1000)}` : ""}
CÂU HỎI GỐC (${params.subjectId} - ${params.grade}):
${wrapUntrustedBlock("source_question", params.sourceContent, 4000)}
Lời giải gốc:
${wrapUntrustedBlock("source_explanation", params.sourceExplanation, 4000)}

Trả về JSON đúng cấu trúc:
{
  "content": "...",
  "questionCategory": "...",
  "crossTopics": ["..."],
  "options": [{"id":"A","text":"..."},{"id":"B","text":"..."},{"id":"C","text":"..."},{"id":"D","text":"..."}],
  "correctOptionId": "A",
  "statements": [{"id":"a","text":"...","isTrue":true,"explanation":"..."}],
  "shortAnswerValue": "",
  "structuredExplanation": { "givenInfo": "...", "conceptHint": "...", "stepByStep": "...", "commonTrap": "..." }
}`;
}

export function buildPracticeGradePrompt(params: {
  examTitle: string;
  subjectName: string;
  mode: string;
  studentName: string;
  safeTeacherScore: number;
  totalQuestions: number;
  totalPointsEarned: number;
  partStats: {
    mcqCorrect?: number;
    mcqTotal?: number;
    tfPoints?: number;
    tfTotal?: number;
    shortCorrect?: number;
    shortTotal?: number;
  };
  summaryItems: Array<{
    index: number;
    format?: string;
    topic?: string;
    content: string;
    studentAnswer: string;
    teacherKey: string;
    teacherPoints?: number;
    explanation?: string;
  }>;
}): string {
  const formattedItems = params.summaryItems
    .map(
      (item) =>
        `Câu ${Number(item.index) || 1} [${sanitizePromptText(item.format || "mcq", 20)} | ${sanitizePromptText(item.topic || "Tổng hợp", 100)}]: ${sanitizePromptText(item.content, 650)}\n- Học sinh trả lời: ${wrapUntrustedBlock("student_answer", item.studentAnswer || "Chưa trả lời", 300)}\n- Đáp án chuẩn Thầy/Cô: ${sanitizePromptText(item.teacherKey, 200)} (Điểm quy chuẩn: ${Number(item.teacherPoints || 0)}/1)\n- Lời giải chuẩn: ${sanitizePromptText(item.explanation || "", 450)}`,
    )
    .join("\n\n");

  const ps = params.partStats;
  return `Bạn là Hội đồng Giám khảo AI thân thiện, chuẩn mực của Toán Khai Sáng.
Hãy thực hiện ĐÁNH GIÁ ĐỘC LẬP bài luyện tập "${sanitizePromptText(params.examTitle, 200)}" (Môn: ${sanitizePromptText(params.subjectName || "Toán học", 80)}, Chế độ: ${sanitizePromptText(params.mode || "topic", 40)}) của học sinh "${sanitizePromptText(params.studentName || "Học viên", 120)}".

THỐNG KÊ CHẤM THEO ĐÁP ÁN CHUẨN HÓA CỦA THẦY/CÔ:
- Điểm chuẩn hóa Thầy/Cô: ${params.safeTeacherScore.toFixed(1)}/10 (${Number(params.totalPointsEarned || 0).toFixed(2)}/${params.totalQuestions} điểm câu)
- Phần I (MCQ): ${Number(ps.mcqCorrect || 0)}/${Number(ps.mcqTotal || 0)} câu đúng
- Phần II (Đúng/Sai): ${Number(ps.tfPoints || 0).toFixed(2)}/${Number(ps.tfTotal || 0)} điểm
- Phần III (Trả lời ngắn): ${Number(ps.shortCorrect || 0)}/${Number(ps.shortTotal || 0)} câu đúng

CHI TIẾT BÀI LÀM (${params.summaryItems.length}/${params.totalQuestions} câu):
${formattedItems}

YÊU CẦU CHẤM ĐIỂM & ĐỐI CHIẾU:
1. Chấm điểm AI độc lập (aiScore10 từ 0.0 đến 10.0, làm tròn 1 chữ số thập phân) dựa trên tính chính xác từng câu, mức độ hiểu bản chất (ví dụ viết đáp án tương đương như dấu phẩy/dấu chấm hoặc đúng nhiều ý Đúng/Sai). Nếu hoàn toàn khớp quy tắc chấm chuẩn, aiScore10 nên sát hoặc bằng ${params.safeTeacherScore.toFixed(1)}.
2. Viết agreementSummary (2-3 câu ngắn gọn tiếng Việt) so sánh kết quả AI chấm với điểm Đáp án chuẩn hóa của Thầy/Cô (${params.safeTeacherScore.toFixed(1)}/10), chỉ rõ điểm khớp hoặc lý do chênh lệch nhẹ nếu có.
3. Viết praiseMessage: lời khen ngợi chân thành, cụ thể về những điểm học sinh làm tốt trong bài này.
4. Viết encouragementMessage: lời động viên ấm áp, truyền cảm hứng tiếp tục cố gắng.
5. Viết studyNextStep: 1 gợi ý ôn tập trọng tâm tiếp theo.
6. questionHighlights: tối đa 5 câu tiêu biểu (câu làm sai, câu đúng một phần Đúng/Sai hoặc câu khó làm tốt) với index, status ("aligned" | "partial_credit" | "needs_review"), note ngắn gọn.
Dùng LaTeX $...$ nếu có công thức toán.`;
}
