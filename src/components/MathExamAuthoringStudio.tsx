import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpenCheck,
  Bot,
  Box,
  Calculator,
  Check,
  CheckCircle2,
  CloudUpload,
  Columns2,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileDown,
  FilePlus2,
  FileText,
  Heading2,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Lock,
  Minus,
  Paperclip,
  Plus,
  Printer,
  Save,
  Send,
  Share2,
  Shuffle,
  Sigma,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  WrapText,
  X,
} from 'lucide-react';
import type {
  LibraryFolder,
  LibraryResourceType,
  LibraryScope,
  LibraryZpdZone,
} from '../types/library';
import {
  LIBRARY_ACCENT_SWATCHES,
  LIBRARY_GRADE_OPTIONS,
  LIBRARY_TYPE_META,
} from '../types/library';
import type {
  AiAgentPlanSpec,
  AiAgentTierId,
  ExamEmbeddedFigure,
  ExamFigureAlign,
  MoetExamTemplate,
  OnlineExamQuestionItem,
  PrintTemplateProfile,
  TeacherAgentLicense,
} from '../types/examStudioAndCommerce';
import {
  DEFAULT_AI_AGENT_PLANS,
  DEFAULT_MOET_EXAM_TEMPLATES,
  createDefaultPrintTemplateProfile,
} from '../types/examStudioAndCommerce';
import {
  isExamStudioFeatureAllowed,
  resolveExamStudioFeaturePolicy,
  type ExamStudioFeaturePolicy,
  type PlatformGovernanceConfig,
} from '../types/platformGovernance';
import { fetchPlatformGovernanceConfig } from '../services/platformGovernanceService';
import { MathFormula } from './MathFormula';
import { MoetCalculatorWidget } from './MoetCalculatorWidget';
import {
  ExamIllustrationStudioModal,
  type IllustrationToolTab,
} from './ExamIllustrationStudioModal';
import { SocialShareKitModal, type SocialSharePayload } from './SocialShareKitModal';
import {
  connectPersonalGoogleDrive,
  downloadPickedDriveFileAsBlob,
  getCachedDriveAccessToken,
  openPersonalGoogleDrivePicker,
  uploadExamDocumentToGoogleDrive,
} from '../services/googleDriveBoardService';
import {
  buildExamPrintAndWordHtml,
  clampFigureWidth,
  downloadExamAsWordDoc,
  isSafeDataImageUrl,
  loadExamStudioDraft,
  paginateExamContent,
  parsePrintPageRange,
  printExamViaHiddenIframe,
  removeFigureMarkerInMarkdown,
  saveExamStudioDraft,
  serializeFigureMarker,
  subscribeExamStudioDraftSync,
  updateFigureMarkerInMarkdown,
} from '../utils/examExportAndPrint';

export interface MathExamAuthoringStudioProps {
  isOpen: boolean;
  editingItemId: string | null;
  canPublishToCenter: boolean;
  teacherEmail: string;
  teacherName: string;
  folders: LibraryFolder[];
  isMyFolder: (folder: LibraryFolder) => boolean;
  // Form state controlled by ResourceLibraryHub
  formTitle: string;
  setFormTitle: (v: string) => void;
  formType: LibraryResourceType;
  setFormType: (v: LibraryResourceType) => void;
  formScope: LibraryScope;
  setFormScope: (v: LibraryScope) => void;
  formGrade: string;
  setFormGrade: (v: string) => void;
  formTopic: string;
  setFormTopic: (v: string) => void;
  formZpd: LibraryZpdZone;
  setFormZpd: (v: LibraryZpdZone) => void;
  formFolderId: string;
  setFormFolderId: (v: string) => void;
  formAccent: string;
  setFormAccent: (v: string) => void;
  formSummary: string;
  setFormSummary: (v: string) => void;
  formContent: string;
  setFormContent: (v: string) => void;
  formLatexInput: string;
  setFormLatexInput: (v: string) => void;
  formTagsInput: string;
  setFormTagsInput: (v: string) => void;
  formVideoUrl: string;
  setFormVideoUrl: (v: string) => void;
  formExternalUrl: string;
  setFormExternalUrl: (v: string) => void;
  formPersonalNote: string;
  setFormPersonalNote: (v: string) => void;
  formAttachmentName: string;
  setFormAttachmentName: (v: string) => void;
  setFormAttachmentMime: (v: string) => void;
  setFormAttachmentDataUrl: (v: string | undefined) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  savingForm: boolean;
  onClose: () => void;
  onSubmitForm: (e: React.FormEvent) => Promise<void> | void;
  onAssignOnlineExam?: (assignmentPayload: {
    title: string;
    grade: string;
    groupName: string;
    durationMinutes: number;
    gradingMode: 'ai_then_teacher_approve' | 'teacher_manual';
    questions: OnlineExamQuestionItem[];
    embeddedFigures?: ExamEmbeddedFigure[];
  }) => Promise<void>;
  /** Full-screen browser tab mode (#exam-studio) */
  standaloneMode?: boolean;
  /** Optional draft ID for cross-tab auto-sync */
  draftId?: string;
  /** True if current user is verified Admin/SuperAdmin (unlocks Pro features) */
  isAdminUser?: boolean;
}

type LeftPanelTab = 'templates' | 'print_template' | 'ai_agent' | 'metadata';
type ViewCanvasMode = 'split' | 'write' | 'preview';

const QUICK_MATH_SYMBOLS: Array<{ label: string; latex: string }> = [
  { label: 'Phân số', latex: '\\frac{a}{b}' },
  { label: 'Căn bậc 2', latex: '\\sqrt{x}' },
  { label: 'Lũy thừa', latex: 'x^{2}' },
  { label: 'Tích phân', latex: '\\int_{a}^{b} f(x)\\,dx' },
  { label: 'Giới hạn', latex: '\\lim_{x \\to a} f(x)' },
  { label: 'Đạo hàm', latex: "f'(x)" },
  { label: 'Hệ PT', latex: '\\begin{cases} ax + by = c \\\\ dx + ey = f \\end{cases}' },
  { label: 'Delta', latex: '\\Delta = b^2 - 4ac' },
  { label: 'Vectơ', latex: '\\vec{u} = (x; y; z)' },
  { label: 'Tương đương', latex: '\\iff' },
  { label: 'Suy ra', latex: '\\implies' },
  { label: 'Góc', latex: '\\widehat{ABC} = 90^\\circ' },
];

function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}

export const MathExamAuthoringStudio: React.FC<MathExamAuthoringStudioProps> = ({
  isOpen,
  editingItemId,
  canPublishToCenter,
  teacherEmail,
  teacherName,
  folders,
  isMyFolder,
  formTitle,
  setFormTitle,
  formType,
  setFormType,
  formScope,
  setFormScope,
  formGrade,
  setFormGrade,
  formTopic,
  setFormTopic,
  formZpd,
  setFormZpd,
  formFolderId,
  setFormFolderId,
  formAccent,
  setFormAccent,
  formSummary,
  setFormSummary,
  formContent,
  setFormContent,
  formLatexInput,
  setFormLatexInput,
  formTagsInput,
  setFormTagsInput,
  formVideoUrl,
  setFormVideoUrl,
  formExternalUrl,
  setFormExternalUrl,
  formPersonalNote,
  setFormPersonalNote,
  formAttachmentName,
  setFormAttachmentName,
  setFormAttachmentMime,
  setFormAttachmentDataUrl,
  fileInputRef,
  onFileSelected,
  savingForm,
  onClose,
  onSubmitForm,
  onAssignOnlineExam,
  standaloneMode = false,
  draftId: propDraftId,
  isAdminUser = false,
}) => {
  const [leftTab, setLeftTab] = useState<LeftPanelTab>('templates');
  const [canvasMode, setCanvasMode] = useState<ViewCanvasMode>('split');
  const [templates, setTemplates] = useState<MoetExamTemplate[]>(DEFAULT_MOET_EXAM_TEMPLATES);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    DEFAULT_MOET_EXAM_TEMPLATES[0].id
  );
  const [plans, setPlans] = useState<AiAgentPlanSpec[]>(DEFAULT_AI_AGENT_PLANS);
  const [license, setLicense] = useState<TeacherAgentLicense | null>(null);
  const [personaDraft, setPersonaDraft] = useState<string>('');
  const [difficultyFocus, setDifficultyFocus] = useState<string>(
    'Bám chuẩn tỷ trọng ma trận Bộ GD&ĐT, tăng cường 2 câu vận dụng thực tế'
  );
  const [contextualTips, setContextualTips] = useState<string[]>([]);
  const [generatedQuestions, setGeneratedQuestions] = useState<OnlineExamQuestionItem[]>([]);
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'err'; text: string; linkUrl?: string } | null>(
    null
  );

  // Governance, Print Templates, Figures, Illustration Studio, Share & Draft Sync
  const [governanceConfig, setGovernanceConfig] = useState<PlatformGovernanceConfig | null>(null);
  const [featurePolicy, setFeaturePolicy] = useState<ExamStudioFeaturePolicy>(() =>
    resolveExamStudioFeaturePolicy(null)
  );
  const [savedPrintTemplates, setSavedPrintTemplates] = useState<PrintTemplateProfile[]>([
    createDefaultPrintTemplateProfile('system@toankhaisang.app'),
  ]);
  const [printTemplate, setPrintTemplate] = useState<PrintTemplateProfile>(() =>
    createDefaultPrintTemplateProfile(teacherEmail)
  );
  const [savingPrintTpl, setSavingPrintTpl] = useState<boolean>(false);
  const [embeddedFigures, setEmbeddedFigures] = useState<ExamEmbeddedFigure[]>([]);
  const [illustrationOpen, setIllustrationOpen] = useState<boolean>(false);
  const [illustrationInitialTab, setIllustrationInitialTab] =
    useState<IllustrationToolTab>('geometry_3d');
  const [sharePayload, setSharePayload] = useState<SocialSharePayload | null>(null);
  const [driveUploadBusy, setDriveUploadBusy] = useState<boolean>(false);
  const [printRangeInput, setPrintRangeInput] = useState<string>('');
  const [activePreviewPage, setActivePreviewPage] = useState<number | 'all'>('all');
  const [lastSyncedAtLabel, setLastSyncedAtLabel] = useState<string>('');
  const [meetRoomIdForQr, setMeetRoomIdForQr] = useState<string>('tks-zpd-room-1');

  const activeDraftId = useMemo(
    () => propDraftId || (editingItemId ? `item-${editingItemId}` : 'tks-active-draft'),
    [propDraftId, editingItemId]
  );

  // Embedded sub-tools
  const [calcOpen, setCalcOpen] = useState<boolean>(false);
  const [formulaBarOpen, setFormulaBarOpen] = useState<boolean>(false);
  const [formulaInput, setFormulaInput] = useState<string>('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
  const [driveBusy, setDriveBusy] = useState<boolean>(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState<boolean>(false);
  const [upgradeSubmittingId, setUpgradeSubmittingId] = useState<AiAgentTierId | null>(null);
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [assignGroupName, setAssignGroupName] = useState<string>('Nhóm Đa Cấp ZPD Tối Thứ 5');
  const [assignDuration, setAssignDuration] = useState<number>(45);
  const [assignGradingMode, setAssignGradingMode] = useState<
    'ai_then_teacher_approve' | 'teacher_manual'
  >('ai_then_teacher_approve');
  const [assigningBusy, setAssigningBusy] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const suppressSyncRef = useRef<boolean>(false);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const teacherTier: 'free' | 'pro' = useMemo(() => {
    if (isAdminUser) return 'pro';
    if (license && license.status === 'active' && license.planId !== 'free_basic') return 'pro';
    return 'free';
  }, [isAdminUser, license]);

  const canOpenInNewTab = isExamStudioFeatureAllowed(featurePolicy, 'openInNewTab', teacherTier);
  const canUseAdvancedPrint = isExamStudioFeatureAllowed(
    featurePolicy,
    'advancedPrintTemplates',
    teacherTier
  );
  const canUseAnswerAndOmr = isExamStudioFeatureAllowed(
    featurePolicy,
    'answerKeyAndOmrExport',
    teacherTier
  );
  const canUseWordAndDrive = isExamStudioFeatureAllowed(
    featurePolicy,
    'wordAndDriveExport',
    teacherTier
  );
  const canUseMultiShare = isExamStudioFeatureAllowed(
    featurePolicy,
    'multiPlatformShare',
    teacherTier
  );

  const paginatedPages = useMemo(
    () =>
      paginateExamContent({
        markdown: formContent,
        embeddedFigures,
        printTemplate,
        allowProAnswerAndOmr: canUseAnswerAndOmr,
      }),
    [formContent, embeddedFigures, printTemplate, canUseAnswerAndOmr]
  );

  // Close with Esc (only in modal mode)
  useEffect(() => {
    if (!isOpen || standaloneMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !calcOpen &&
        !upgradeModalOpen &&
        !assignModalOpen &&
        !illustrationOpen &&
        !sharePayload
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, standaloneMode, calcOpen, upgradeModalOpen, assignModalOpen, illustrationOpen, sharePayload, onClose]);

  // Fetch live MOET templates + teacher AI Agent license + governance policy + saved print templates
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.all([
      fetch('/api/exam-studio/templates').then((r) => (r.ok ? r.json() : null)),
      fetch(
        `/api/exam-studio/agent-state?teacherEmail=${encodeURIComponent(teacherEmail)}&teacherName=${encodeURIComponent(teacherName)}`
      ).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/exam-studio/print-templates').then((r) => (r.ok ? r.json() : null)),
      fetchPlatformGovernanceConfig().catch(() => null),
    ])
      .then(([tplData, agentData, printTplData, govData]) => {
        if (!active) return;
        if (tplData?.templates?.length) {
          setTemplates(tplData.templates);
        }
        if (agentData?.plans?.length) {
          setPlans(agentData.plans);
        }
        if (agentData?.license) {
          setLicense(agentData.license);
          setPersonaDraft(agentData.license.personaPrompt || '');
        }
        if (printTplData?.templates?.length) {
          setSavedPrintTemplates(printTplData.templates);
        }
        if (govData) {
          setGovernanceConfig(govData);
          setFeaturePolicy(resolveExamStudioFeaturePolicy(govData.examStudioFeaturePolicy));
        } else if (printTplData?.policy) {
          setFeaturePolicy(resolveExamStudioFeaturePolicy(printTplData.policy));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, teacherEmail, teacherName]);

  // Hydrate embedded figures & print template from cross-tab draft if available
  useEffect(() => {
    if (!isOpen) return;
    const saved = loadExamStudioDraft(activeDraftId);
    if (saved) {
      if (Array.isArray(saved.embeddedFigures) && saved.embeddedFigures.length > 0) {
        setEmbeddedFigures(saved.embeddedFigures);
      }
      if (saved.printTemplate) {
        setPrintTemplate(saved.printTemplate);
      }
      if (saved.meetRoomId) {
        setMeetRoomIdForQr(saved.meetRoomId);
      }
    }
  }, [isOpen, activeDraftId]);

  // Auto-sync draft across browser tabs (ResourceLibraryHub <-> #exam-studio)
  useEffect(() => {
    if (!isOpen) return;
    const unsubscribe = subscribeExamStudioDraftSync(activeDraftId, (incoming) => {
      suppressSyncRef.current = true;
      if (incoming.title !== formTitle) setFormTitle(incoming.title);
      if (incoming.contentMarkdown !== formContent) setFormContent(incoming.contentMarkdown);
      if (incoming.latexFormula !== formLatexInput) setFormLatexInput(incoming.latexFormula);
      if (incoming.summary !== formSummary) setFormSummary(incoming.summary);
      if (incoming.grade !== formGrade) setFormGrade(incoming.grade);
      if (Array.isArray(incoming.embeddedFigures)) setEmbeddedFigures(incoming.embeddedFigures);
      if (incoming.printTemplate) setPrintTemplate(incoming.printTemplate);
      setLastSyncedAtLabel(
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      );
      window.setTimeout(() => {
        suppressSyncRef.current = false;
      }, 150);
    });
    return unsubscribe;
  }, [
    isOpen,
    activeDraftId,
    formTitle,
    formContent,
    formLatexInput,
    formSummary,
    formGrade,
    setFormTitle,
    setFormContent,
    setFormLatexInput,
    setFormSummary,
    setFormGrade,
  ]);

  useEffect(() => {
    if (!isOpen || suppressSyncRef.current) return;
    const timer = window.setTimeout(() => {
      saveExamStudioDraft({
        draftId: activeDraftId,
        title: formTitle,
        grade: formGrade,
        folderId: formFolderId,
        groupName: assignGroupName,
        accessLevel: 'free',
        durationMinutes: assignDuration,
        summary: formSummary,
        contentMarkdown: formContent,
        latexFormula: formLatexInput,
        sourceDocUrl: formExternalUrl,
        selectedTemplateId,
        embeddedFigures,
        printTemplate,
        publishAsOnlineExam: true,
        meetRoomId: meetRoomIdForQr,
        updatedAt: new Date().toISOString(),
      });
      setLastSyncedAtLabel(
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      );
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    isOpen,
    activeDraftId,
    formTitle,
    formGrade,
    formFolderId,
    assignGroupName,
    assignDuration,
    formSummary,
    formContent,
    formLatexInput,
    formExternalUrl,
    selectedTemplateId,
    embeddedFigures,
    printTemplate,
    meetRoomIdForQr,
  ]);

  if (!isOpen) return null;

  function insertAtCursor(snippet: string) {
    const el = textareaRef.current;
    if (!el) {
      setFormContent(formContent ? `${formContent}\n${snippet}` : snippet);
      return;
    }
    const start = el.selectionStart ?? formContent.length;
    const end = el.selectionEnd ?? formContent.length;
    const next = `${formContent.slice(0, start)}${snippet}${formContent.slice(end)}`;
    setFormContent(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleEmbedMoetTemplate(tpl: MoetExamTemplate) {
    setSelectedTemplateId(tpl.id);
    if (!formTitle.trim()) {
      setFormTitle(`${tpl.title} — ${formTopic || 'Chuyên đề Trọng tâm'}`);
    }
    setFormType('exam');
    setFormAccent(LIBRARY_TYPE_META.exam.defaultAccent);
    if (tpl.gradeScope && tpl.gradeScope.startsWith('Lớp ')) {
      const matchedGrade = LIBRARY_GRADE_OPTIONS.find((g) => g === tpl.gradeScope);
      if (matchedGrade) setFormGrade(matchedGrade);
    }
    setFormSummary(tpl.summary);
    setFormContent(tpl.scaffoldMarkdown);
    if (tpl.sampleLatexSnippets.length > 0) {
      setFormLatexInput(tpl.sampleLatexSnippets.join('\n'));
    }
    const existingTags = formTagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextTags = Array.from(new Set([...existingTags, tpl.code, 'Chuẩn Bộ GD&ĐT']));
    setFormTagsInput(nextTags.join(', '));
    setContextualTips(tpl.sections.map((s) => `${s.title}: ${s.contextualGuidance}`));
    setStatusNotice({
      type: 'ok',
      text: `Đã nhúng khung "${tpl.code}" (${tpl.durationMinutes} phút) ngay vào trang soạn thảo kèm gợi ý tỷ trọng!`,
    });
  }

  function handleDownloadTemplateDoc(tpl: MoetExamTemplate) {
    const htmlBody = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${tpl.title}</title></head><body style="font-family:Times New Roman,serif;line-height:1.6;padding:24px;"><h2>${tpl.title}</h2><p><strong>Căn cứ:</strong> ${tpl.circularRef} · <strong>Thời gian:</strong> ${tpl.durationMinutes} phút</p><p><strong>Ma trận nhận thức:</strong> Nhận biết ${tpl.cognitiveMatrix.nhanBiet}% · Thông hiểu ${tpl.cognitiveMatrix.thongHieu}% · Vận dụng ${tpl.cognitiveMatrix.vanDung}% · Vận dụng cao ${tpl.cognitiveMatrix.vanDungCao}%</p><hr/><pre style="white-space:pre-wrap;font-family:Times New Roman,serif;font-size:14px;">${tpl.scaffoldMarkdown}</pre></body></html>`;
    const blob = new Blob([htmlBody], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.code}_Mau_Chuan_Bo_GDDT.doc`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleConnectAndPickDrive() {
    setDriveBusy(true);
    setStatusNotice(null);
    try {
      let token = getCachedDriveAccessToken();
      if (!token) {
        const connected = await connectPersonalGoogleDrive();
        token = connected.accessToken;
      }
      const picked = await openPersonalGoogleDrivePicker(token);
      if (!picked) {
        setDriveBusy(false);
        return;
      }
      setFormExternalUrl(picked.url);
      if (!formTitle.trim()) {
        setFormTitle(picked.name.replace(/\.[^.]+$/, ''));
      }
      // Attempt direct binary download for attachments ≤ 1.6MB
      const downloaded = await downloadPickedDriveFileAsBlob(picked, token);
      if (downloaded && downloaded.fileObj.size <= 1.6 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => {
          setFormAttachmentName(downloaded.fileObj.name);
          setFormAttachmentMime(downloaded.resolvedMime);
          setFormAttachmentDataUrl(typeof reader.result === 'string' ? reader.result : undefined);
        };
        reader.readAsDataURL(downloaded.fileObj);
      } else {
        setFormAttachmentName(picked.name);
        setFormAttachmentMime(picked.mimeType);
      }
      setStatusNotice({
        type: 'ok',
        text: `Đã liên kết tệp "${picked.name}" từ Google Drive cá nhân vào tài liệu!`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Google Drive lúc này. Bạn có thể dán link Drive trực tiếp ở mục Thông tin.',
      });
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleRunAiAgent(mode: 'full_exam' | 'contextual_hint' | 'shuffle_variant') {
    setAiBusy(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/exam-studio/ai-generate-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherEmail,
          teacherName,
          templateId: selectedTemplate?.id,
          grade: formGrade,
          topic: formTopic || formTitle || 'Hàm số & Phương trình',
          difficultyFocus,
          mode,
          currentDraft: formContent,
          personaOverride: personaDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.quotaExceeded) {
          setUpgradeModalOpen(true);
        }
        throw new Error(data?.error || 'AI Agent chưa thể tạo nội dung.');
      }

      if (data.license) setLicense(data.license);
      const r = data.result;
      if (r) {
        if (mode === 'contextual_hint') {
          setFormContent(
            formContent
              ? `${formContent}\n\n## GỢI Ý BỔ SUNG TỪ AI AGENT\n${r.contentMarkdown}`
              : r.contentMarkdown
          );
        } else {
          if (r.suggestedTitle) setFormTitle(r.suggestedTitle);
          if (r.summary) setFormSummary(r.summary);
          if (r.contentMarkdown) setFormContent(r.contentMarkdown);
        }
        if (Array.isArray(r.latexSnippets) && r.latexSnippets.length > 0) {
          const prev = formLatexInput
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
          setFormLatexInput(Array.from(new Set([...prev, ...r.latexSnippets])).join('\n'));
        }
        if (Array.isArray(r.contextualTips)) {
          setContextualTips(r.contextualTips);
        }
        if (Array.isArray(r.onlineQuestions) && r.onlineQuestions.length > 0) {
          setGeneratedQuestions(r.onlineQuestions);
        }
        setStatusNotice({
          type: 'ok',
          text:
            mode === 'shuffle_variant'
              ? 'AI Agent đã tạo mã đề biến thể mới giữ nguyên độ khó ma trận!'
              : mode === 'contextual_hint'
                ? 'Đã bổ sung câu hỏi phân hóa và gợi ý sư phạm theo ngữ cảnh vào cuối bài!'
                : 'AI Agent đã soạn xong trọn bộ đề chuẩn Bộ GD&ĐT kèm đáp án & câu hỏi giao bài Online!',
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể gọi AI Agent lúc này.',
      });
    } finally {
      setAiBusy(false);
    }
  }

  async function handleSavePersona() {
    try {
      const res = await fetch('/api/exam-studio/agent-request-upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherEmail,
          teacherName,
          personaPrompt: personaDraft,
          preferredCircularCode: selectedTemplate?.code || 'MOET-THPT-2025',
        }),
      });
      const data = await res.json();
      if (res.ok && data.license) {
        setLicense(data.license);
        setStatusNotice({
          type: 'ok',
          text: 'Đã lưu Hồ sơ Phong cách AI Agent cá nhân cho tài khoản của thầy/cô.',
        });
      }
    } catch {
      setStatusNotice({ type: 'err', text: 'Không thể lưu phong cách AI lúc này.' });
    }
  }

  async function handleRequestUpgrade(planId: AiAgentTierId) {
    setUpgradeSubmittingId(planId);
    try {
      const res = await fetch('/api/exam-studio/agent-request-upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacherEmail,
          teacherName,
          requestedPlanId: planId,
          personaPrompt: personaDraft,
          requestedNote: `Đăng ký nâng cấp gói ${planId} trực tiếp từ Trình Soạn Đề #library.`,
        }),
      });
      const data = await res.json();
      if (res.ok && data.license) {
        setLicense(data.license);
        setUpgradeModalOpen(false);
        setStatusNotice({
          type: 'ok',
          text: 'Đã gửi yêu cầu kích hoạt Gói AI Agent lên SuperAdmin/Admin chuyên môn. Khi duyệt xong quota sẽ tự động nâng ngay!',
        });
      }
    } finally {
      setUpgradeSubmittingId(null);
    }
  }

  async function handlePublishOnlineAssignment() {
    if (!onAssignOnlineExam) return;
    setAssigningBusy(true);
    try {
      await onAssignOnlineExam({
        title: formTitle.trim() || 'Đề kiểm tra Online Toán Khai Sáng',
        grade: formGrade,
        groupName: assignGroupName.trim() || 'Nhóm học ZPD',
        durationMinutes: assignDuration,
        gradingMode: assignGradingMode,
        questions: generatedQuestions,
        embeddedFigures,
      });
      setAssignModalOpen(false);
      setStatusNotice({
        type: 'ok',
        text: `Đã lưu & phát hành đề "${formTitle.trim() || 'Đề thi mới'}" cho "${assignGroupName}"! Đề đã sẵn sàng trong Thư viện và có thể chọn phát ngay tại Phòng thi Google Meet.`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể giao bài Online lúc này.',
      });
    } finally {
      setAssigningBusy(false);
    }
  }

  function handleInsertFigure(figure: ExamEmbeddedFigure) {
    setEmbeddedFigures((prev) => [...prev, figure]);
    const marker = serializeFigureMarker({
      id: figure.id,
      align: figure.align,
      widthPercent: figure.widthPercent,
      caption: figure.caption,
    });
    insertAtCursor(`\n${marker}\n`);
    setStatusNotice({
      type: 'ok',
      text: `Đã chèn minh họa "${figure.caption}" (${figure.widthPercent}% · ${figure.align}) ngay tại vị trí con trỏ!`,
    });
  }

  function handleQuickUpdateFigure(
    figureId: string,
    patch: Partial<Pick<ExamEmbeddedFigure, 'align' | 'widthPercent' | 'caption'>>
  ) {
    const existing = embeddedFigures.find((f) => f.id === figureId);
    if (!existing) return;
    const nextAlign: ExamFigureAlign = patch.align || existing.align;
    const nextWidth = clampFigureWidth(patch.widthPercent ?? existing.widthPercent);
    const nextCaption = patch.caption !== undefined ? patch.caption : existing.caption;
    setEmbeddedFigures((prev) =>
      prev.map((f) =>
        f.id === figureId
          ? { ...f, align: nextAlign, widthPercent: nextWidth, caption: nextCaption }
          : f
      )
    );
    setFormContent(
      updateFigureMarkerInMarkdown(formContent, figureId, {
        align: nextAlign,
        widthPercent: nextWidth,
        caption: nextCaption,
      })
    );
  }

  function handleRemoveFigure(figureId: string) {
    setEmbeddedFigures((prev) => prev.filter((f) => f.id !== figureId));
    setFormContent(removeFigureMarkerInMarkdown(formContent, figureId));
  }

  function buildCurrentExportHtml(pageRangeOverride?: string): string {
    const selectedSet = parsePrintPageRange(
      pageRangeOverride !== undefined ? pageRangeOverride : printRangeInput,
      paginatedPages.length
    );
    return buildExamPrintAndWordHtml({
      title: formTitle.trim() || 'Đề Kiểm Tra Toán Học Khai Sáng',
      grade: formGrade,
      durationMinutes: assignDuration || selectedTemplate?.durationMinutes || 45,
      markdown: formContent,
      embeddedFigures,
      printTemplate,
      allowProTemplateFeatures: canUseAdvancedPrint,
      allowProAnswerAndOmr: canUseAnswerAndOmr,
      selectedPages: selectedSet,
    });
  }

  function handlePrintExamPages(rangeOverride?: string) {
    const html = buildCurrentExportHtml(rangeOverride);
    const ok = printExamViaHiddenIframe(html);
    if (!ok) {
      setStatusNotice({
        type: 'err',
        text: 'Trình duyệt chặn lệnh in tự động. Thầy hãy tải file .doc hoặc mở tab #exam-studio để in PDF.',
      });
    } else {
      setStatusNotice({
        type: 'ok',
        text: rangeOverride
          ? `Đã chuẩn bị trang in (${rangeOverride}) theo mẫu "${printTemplate.name}". Trong hộp thoại in, chọn "Lưu dưới dạng PDF" để xuất file PDF!`
          : `Đã chuẩn bị toàn bộ ${paginatedPages.length} trang in theo mẫu "${printTemplate.name}". Chọn máy in hoặc "Lưu dưới dạng PDF"!`,
      });
    }
  }

  function handleDownloadCurrentWordDoc() {
    if (!canUseWordAndDrive) {
      setStatusNotice({
        type: 'err',
        text: 'Tính năng xuất file .doc đang khóa với tài khoản hiện tại. Vui lòng nâng cấp gói AI Pro hoặc liên hệ Admin.',
      });
      return;
    }
    const html = buildCurrentExportHtml('');
    downloadExamAsWordDoc(formTitle.trim() || 'De_Thi_Toan_Khai_Sang', html);
    setStatusNotice({
      type: 'ok',
      text: `Đã tải tệp Word (.doc) kèm ${embeddedFigures.length} hình minh họa theo mẫu trang in "${printTemplate.name}"!`,
    });
  }

  async function handleSaveExamToGoogleDrive(format: 'google_doc' | 'word_doc') {
    if (!canUseWordAndDrive) {
      setStatusNotice({
        type: 'err',
        text: 'Tính năng lưu Google Drive đang giới hạn theo cấu hình gói tài khoản.',
      });
      return;
    }
    setDriveUploadBusy(true);
    setStatusNotice(null);
    try {
      const html = buildCurrentExportHtml('');
      const uploaded = await uploadExamDocumentToGoogleDrive({
        title: formTitle.trim() || 'Đề Thi Toán Học Khai Sáng',
        htmlContent: html,
        targetFormat: format,
      });
      setFormExternalUrl(uploaded.webViewLink);
      setStatusNotice({
        type: 'ok',
        text: `Đã lưu "${uploaded.name}" lên Google Drive cá nhân thành công!`,
        linkUrl: uploaded.webViewLink,
      });
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể lưu đề thi lên Google Drive lúc này.',
      });
    } finally {
      setDriveUploadBusy(false);
    }
  }

  async function handleSavePrintTemplateProfile() {
    setSavingPrintTpl(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/exam-studio/print-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...printTemplate,
          ownerEmail: teacherEmail,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (data?.code === 'FREE_TEMPLATE_LIMIT_REACHED') {
          setUpgradeModalOpen(true);
        }
        throw new Error(data?.error || 'Không thể lưu mẫu trang in.');
      }
      if (data?.template) {
        setPrintTemplate(data.template);
        setSavedPrintTemplates((prev) => {
          const exists = prev.some((t) => t.id === data.template.id);
          return exists
            ? prev.map((t) => (t.id === data.template.id ? data.template : t))
            : [data.template, ...prev];
        });
        setStatusNotice({
          type: 'ok',
          text: `Đã lưu mẫu trang in "${data.template.name}" để dùng lại cho các đề sau!`,
        });
      }
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu mẫu trang in.',
      });
    } finally {
      setSavingPrintTpl(false);
    }
  }

  async function handleDeletePrintTemplate(id: string) {
    try {
      const res = await fetch(`/api/exam-studio/print-templates/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || 'Không thể xóa mẫu trang in.');
      }
      setSavedPrintTemplates((prev) => prev.filter((t) => t.id !== id));
      setStatusNotice({ type: 'ok', text: 'Đã xóa mẫu trang in cá nhân.' });
    } catch (err) {
      setStatusNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi khi xóa mẫu trang in.',
      });
    }
  }

  function handleLogoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 450 * 1024) {
      setStatusNotice({ type: 'err', text: 'Ảnh Logo cần nhỏ hơn 450KB để in sắc nét và tải nhanh.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (isSafeDataImageUrl(result)) {
        setPrintTemplate((prev) => ({ ...prev, logoDataUrl: result }));
      }
    };
    reader.readAsDataURL(file);
  }

  function handleOpenMultiPlatformShare() {
    if (!canUseMultiShare) {
      setStatusNotice({
        type: 'err',
        text: 'Tính năng chia sẻ đa nền tảng đang tắt theo chính sách gói tài khoản.',
      });
      return;
    }
    const baseUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://thuvien.toankhaisang.app';
    const shareUrl = editingItemId
      ? `${baseUrl}/#library?item=${encodeURIComponent(editingItemId)}`
      : `${baseUrl}/#exam-studio?draftId=${encodeURIComponent(activeDraftId)}`;
    setSharePayload({
      kind: 'resource',
      title: formTitle.trim() || 'Đề Thi Toán Chuẩn Bộ GD&ĐT',
      subtitle: `${formGrade} · ${assignDuration || 45} phút · Soạn trên Toán Học Khai Sáng`,
      highlightStat: `${paginatedPages.length} trang in · ${embeddedFigures.length} hình minh họa`,
      studentOrAuthorName: teacherName || 'Giáo viên Toán Khai Sáng',
      gradeLabel: formGrade,
      shareUrl,
    });
  }

  const parsedLatexLines = formLatexInput
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const activePlan = plans.find((p) => p.id === (license?.planId || 'free_basic')) || plans[0];

  const newTabHref = `/#exam-studio?draftId=${encodeURIComponent(activeDraftId)}`;
  const personalSavedCount = savedPrintTemplates.filter((t) => !t.isDefault).length;

  return (
    <div
      className={
        standaloneMode
          ? 'tks-no-print min-h-screen w-full bg-[#F1F5F9] flex flex-col'
          : 'tks-no-print fixed inset-0 z-50 bg-[#0A203B]/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4'
      }
      role={standaloneMode ? undefined : 'dialog'}
      aria-modal={standaloneMode ? undefined : 'true'}
      aria-labelledby="library-studio-title"
    >
      <form
        onSubmit={(e) => void onSubmitForm(e)}
        className={
          standaloneMode
            ? 'bg-white w-full h-screen flex flex-col overflow-hidden'
            : 'bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-[1440px] h-[95vh] flex flex-col overflow-hidden'
        }
      >
        {/* TOP STUDIO HEADER */}
        <div className="bg-[#0F2D52] text-white px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="library-studio-title"
                  className="font-display text-sm sm:text-base font-bold text-white truncate"
                >
                  {editingItemId
                    ? 'Trình Soạn Thảo Đề Thi & Học Liệu (Chỉnh sửa)'
                    : 'Trình Soạn Thảo Đề Thi Chuẩn Bộ GD&ĐT & Học Liệu Mới'}
                </h2>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/15 text-amber-200 whitespace-nowrap shrink-0">
                  {teacherTier === 'pro' ? 'Gói AI Pro' : 'Gói Thường'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Google Docs · KaTeX · Minh họa 3D/2D · In phân trang A4/A5 · .doc / Google Drive · Phòng thi Meet
                {lastSyncedAtLabel ? ` · Tự đồng bộ nháp ${lastSyncedAtLabel}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!standaloneMode && canOpenInNewTab && (
              <a
                href={newTabHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  saveExamStudioDraft({
                    draftId: activeDraftId,
                    title: formTitle,
                    grade: formGrade,
                    folderId: formFolderId,
                    groupName: assignGroupName,
                    accessLevel: 'free',
                    durationMinutes: assignDuration,
                    summary: formSummary,
                    contentMarkdown: formContent,
                    latexFormula: formLatexInput,
                    sourceDocUrl: formExternalUrl,
                    selectedTemplateId,
                    embeddedFigures,
                    printTemplate,
                    publishAsOnlineExam: true,
                    meetRoomId: meetRoomIdForQr,
                    updatedAt: new Date().toISOString(),
                  });
                }}
                className="h-9 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở Tab mới</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => handlePrintExamPages()}
              className="h-9 px-2.5 rounded-lg bg-white text-[#0F2D52] hover:bg-slate-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>In / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCurrentWordDoc}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Tải .doc</span>
              {!canUseWordAndDrive && <Lock className="w-3 h-3 text-amber-300" />}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveExamToGoogleDrive('google_doc')}
              disabled={driveUploadBusy}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {driveUploadBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>Lưu Google Drive</span>
            </button>
            <button
              type="button"
              onClick={handleOpenMultiPlatformShare}
              className="h-9 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Chia sẻ</span>
            </button>
            <button
              type="button"
              onClick={() => setCalcOpen(true)}
              className="h-9 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0F2D52] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>Máy tính</span>
            </button>
            <button
              type="button"
              onClick={() => setFormulaBarOpen((v) => !v)}
              className={`h-9 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border ${
                formulaBarOpen
                  ? 'bg-white text-[#0F2D52] border-white'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
              }`}
            >
              <Sigma className="w-3.5 h-3.5" />
              <span>KaTeX</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng trình soạn thảo"
              className="h-9 px-2.5 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{standaloneMode ? 'Về Thư viện' : 'Đóng'}</span>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* STATUS NOTICE BAR */}
        {statusNotice && (
          <div
            className={`px-5 py-2 text-xs font-medium flex items-center justify-between gap-2 border-b shrink-0 ${
              statusNotice.type === 'ok'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : 'bg-red-50 text-red-900 border-red-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="truncate">{statusNotice.text}</span>
              {statusNotice.linkUrl && (
                <a
                  href={statusNotice.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline text-[#0F2D52] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Mở trên Google Drive</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* COLLAPSIBLE MATH FORMULA BUILDER BAR */}
        {formulaBarOpen && (
          <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-slate-200 space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#0F2D52] mr-1">Ký hiệu nhanh:</span>
              {QUICK_MATH_SYMBOLS.map((sym) => (
                <button
                  key={sym.label}
                  type="button"
                  onClick={() => setFormulaInput((prev) => `${prev ? `${prev} ` : ''}${sym.latex}`)}
                  className="px-2 py-1 rounded border border-slate-300 bg-white hover:border-[#0F2D52] text-[11px] font-medium text-[#0F2D52] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {sym.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
              <input
                type="text"
                value={formulaInput}
                onChange={(e) => setFormulaInput(e.target.value)}
                placeholder="Nhập LaTeX, VD: \frac{-b \pm \sqrt{\Delta}}{2a}"
                className="lg:col-span-5 h-9 px-3 rounded-lg border border-slate-300 bg-white font-mono text-xs text-[#0F2D52]"
              />
              <div className="lg:col-span-4 min-h-9 px-3 py-1.5 rounded-lg border border-slate-200 bg-white flex items-center overflow-x-auto">
                <MathFormula latex={formulaInput || 'x^2 + y^2 = R^2'} />
              </div>
              <div className="lg:col-span-3 flex items-center gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!formulaInput.trim()) return;
                    insertAtCursor(`$${formulaInput.trim()}$`);
                    const prevLines = formLatexInput
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    if (!prevLines.includes(formulaInput.trim())) {
                      setFormLatexInput([...prevLines, formulaInput.trim()].join('\n'));
                    }
                  }}
                  className="h-9 px-3 rounded-lg bg-[#0F2D52] hover:bg-[#193E6E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Chèn vào Đề & KaTeX
                </button>
                <button
                  type="button"
                  onClick={() => setFormulaInput('')}
                  className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-600 cursor-pointer"
                >
                  Xóa
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MAIN 2-ZONE STUDIO BODY */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT RAIL: TEMPLATES / AI AGENT / METADATA (4 COLS) */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAFC] flex flex-col min-h-0 overflow-hidden">
            {/* Segmented Tab Switcher (4 tabs) */}
            <div className="p-2 border-b border-slate-200 bg-white shrink-0">
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLeftTab('templates')}
                  className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                    leftTab === 'templates'
                      ? 'bg-white text-[#0F2D52] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2D52]'
                  }`}
                >
                  Mẫu Bộ GD
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('print_template')}
                  className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                    leftTab === 'print_template'
                      ? 'bg-white text-[#0F2D52] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2D52]'
                  }`}
                >
                  Mẫu Trang In
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('ai_agent')}
                  className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                    leftTab === 'ai_agent'
                      ? 'bg-white text-[#C8102E] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2D52]'
                  }`}
                >
                  AI Agent
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('metadata')}
                  className={`py-1.5 px-1.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                    leftTab === 'metadata'
                      ? 'bg-white text-[#0F2D52] shadow-xs'
                      : 'text-slate-600 hover:text-[#0F2D52]'
                  }`}
                >
                  Hồ sơ
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {/* TAB 1B: PERSONALIZED PRINT TEMPLATE BUILDER & SAVED TEMPLATES */}
              {leftTab === 'print_template' && (
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#0F2D52] text-sm">
                        Cá Nhân Hóa Trang In & Mẫu Template
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Lưu mẫu tiêu đề, khổ giấy A4/A5, 1–2 cột để tái sử dụng cho các đề thi sau.
                      </p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-200 text-[#0F2D52] whitespace-nowrap">
                      {canUseAdvancedPrint
                        ? 'Không giới hạn'
                        : `${personalSavedCount}/${featurePolicy.freeMaxSavedPrintTemplates} mẫu`}
                    </span>
                  </div>

                  {/* Saved Print Templates Picker */}
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0F2D52]">Mẫu đã lưu ({savedPrintTemplates.length})</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintTemplate({
                            ...createDefaultPrintTemplateProfile(teacherEmail),
                            id: '',
                            name: `Mẫu cá nhân ${new Date().toLocaleDateString('vi-VN')}`,
                          })
                        }
                        className="text-[11px] font-semibold text-[#C8102E] hover:underline cursor-pointer"
                      >
                        + Tạo mẫu mới
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {savedPrintTemplates.map((tpl) => {
                        const isSelected = tpl.id === printTemplate.id;
                        return (
                          <div
                            key={tpl.id}
                            className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-[11px] ${
                              isSelected
                                ? 'border-[#0F2D52] bg-slate-50 font-semibold text-[#0F2D52]'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setPrintTemplate(tpl)}
                              className="flex-1 text-left truncate cursor-pointer"
                            >
                              {tpl.name} · {tpl.paperSize} ({tpl.columns} cột)
                            </button>
                            {!tpl.isDefault && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePrintTemplate(tpl.id)}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Xóa mẫu này"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Print Template Form */}
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    <label className="block">
                      <span className="font-semibold text-[#0F2D52]">Tên mẫu trang in</span>
                      <input
                        type="text"
                        value={printTemplate.name}
                        onChange={(e) =>
                          setPrintTemplate((prev) => ({ ...prev, name: e.target.value }))
                        }
                        placeholder="VD: Mẫu thi giữa kỳ THPT A4 2 cột"
                        className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs text-[#0F2D52]"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Khổ giấy</span>
                        <select
                          value={printTemplate.paperSize}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              paperSize: e.target.value === 'A5' ? 'A5' : 'A4',
                            }))
                          }
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="A4">A4</option>
                          <option value="A5">A5</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Hướng</span>
                        <select
                          value={printTemplate.orientation}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              orientation: e.target.value === 'landscape' ? 'landscape' : 'portrait',
                            }))
                          }
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="portrait">Dọc</option>
                          <option value="landscape">Ngang</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Chia cột</span>
                        <select
                          value={printTemplate.columns}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              columns: Number(e.target.value) === 2 ? 2 : 1,
                            }))
                          }
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value={1}>1 cột</option>
                          <option value={2}>2 cột</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Phông chữ</span>
                        <select
                          value={printTemplate.fontFamily}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              fontFamily: e.target.value === 'sans' ? 'sans' : 'serif',
                            }))
                          }
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs"
                        >
                          <option value="serif">Times / Serif chuẩn BGD</option>
                          <option value="sans">Plus Jakarta Sans hiện đại</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Cỡ chữ (pt)</span>
                        <input
                          type="number"
                          min={10}
                          max={16}
                          value={printTemplate.fontSizePt}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              fontSizePt: Math.max(10, Math.min(16, Number(e.target.value) || 13)),
                            }))
                          }
                          className="mt-1 w-full h-8 px-2 rounded-lg border border-slate-300 font-mono text-xs"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                        <label key={side} className="block">
                          <span className="text-[10px] text-slate-500">
                            Lề {side === 'top' ? 'trên' : side === 'bottom' ? 'dưới' : side === 'left' ? 'trái' : 'phải'} (mm)
                          </span>
                          <input
                            type="number"
                            min={8}
                            max={35}
                            value={printTemplate.marginsMm[side]}
                            onChange={(e) =>
                              setPrintTemplate((prev) => ({
                                ...prev,
                                marginsMm: {
                                  ...prev.marginsMm,
                                  [side]: Math.max(8, Math.min(35, Number(e.target.value) || 18)),
                                },
                              }))
                            }
                            className="mt-0.5 w-full h-8 px-1.5 rounded border border-slate-300 font-mono text-xs text-center"
                          />
                        </label>
                      ))}
                    </div>

                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">Sở / Phòng GD&ĐT</span>
                      <input
                        type="text"
                        value={printTemplate.departmentHeader}
                        onChange={(e) =>
                          setPrintTemplate((prev) => ({ ...prev, departmentHeader: e.target.value }))
                        }
                        className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">Tên Trường / Trung tâm</span>
                      <input
                        type="text"
                        value={printTemplate.schoolHeader}
                        onChange={(e) =>
                          setPrintTemplate((prev) => ({ ...prev, schoolHeader: e.target.value }))
                        }
                        className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Mã đề</span>
                        <input
                          type="text"
                          value={printTemplate.examCodeLabel}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({ ...prev, examCodeLabel: e.target.value }))
                          }
                          className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-slate-700">Thời gian hiển thị</span>
                        <input
                          type="text"
                          value={printTemplate.durationLabel}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({ ...prev, durationLabel: e.target.value }))
                          }
                          className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                        />
                      </label>
                    </div>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-slate-700">Chân trang (Footer)</span>
                      <input
                        type="text"
                        value={printTemplate.footerNote}
                        onChange={(e) =>
                          setPrintTemplate((prev) => ({ ...prev, footerNote: e.target.value }))
                        }
                        className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>

                    <div className="space-y-1.5 pt-1">
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={printTemplate.showStudentInfoLines}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              showStudentInfoLines: e.target.checked,
                            }))
                          }
                          className="accent-[#0F2D52]"
                        />
                        <span>Hiện dòng Họ tên · Lớp · Số báo danh</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={printTemplate.showScoreBox}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              showScoreBox: e.target.checked,
                            }))
                          }
                          className="accent-[#0F2D52]"
                        />
                        <span>Hiện khung Điểm số & Lời phê của Giáo viên</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={printTemplate.showPageNumbers}
                          onChange={(e) =>
                            setPrintTemplate((prev) => ({
                              ...prev,
                              showPageNumbers: e.target.checked,
                            }))
                          }
                          className="accent-[#0F2D52]"
                        />
                        <span>Đánh số trang tự động (Trang 1 / N)</span>
                      </label>
                    </div>

                    {/* Pro Print Features */}
                    <div className="pt-2.5 mt-2 border-t border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#0F2D52] flex items-center gap-1">
                          <Crown className="w-3.5 h-3.5 text-amber-600" />
                          <span>Cá nhân hóa Nâng cao (Gói AI Pro)</span>
                        </span>
                        {!canUseAdvancedPrint && (
                          <button
                            type="button"
                            onClick={() => setUpgradeModalOpen(true)}
                            className="text-[10px] font-bold text-[#C8102E] hover:underline cursor-pointer"
                          >
                            Mở khóa Pro
                          </button>
                        )}
                      </div>

                      <div className={!canUseAdvancedPrint ? 'opacity-60 pointer-events-none space-y-2' : 'space-y-2'}>
                        <label className="block">
                          <span className="text-[11px] text-slate-700">Chữ chìm (Watermark bản quyền)</span>
                          <input
                            type="text"
                            value={printTemplate.watermarkText || ''}
                            onChange={(e) =>
                              setPrintTemplate((prev) => ({
                                ...prev,
                                watermarkText: e.target.value,
                              }))
                            }
                            placeholder="VD: TOÁN HỌC KHAI SÁNG · ĐỀ NỘI BỘ"
                            className="mt-1 w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs"
                          />
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            ref={logoInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleLogoFileUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => logoInputRef.current?.click()}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#0F2D52] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                            <span>{printTemplate.logoDataUrl ? 'Đổi Logo trường' : 'Tải Logo trường'}</span>
                          </button>
                          {printTemplate.logoDataUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPrintTemplate((prev) => ({ ...prev, logoDataUrl: '' }))
                              }
                              className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                            >
                              Gỡ Logo
                            </button>
                          )}
                        </div>
                      </div>

                      <div className={!canUseAnswerAndOmr ? 'opacity-60 pointer-events-none space-y-1.5 pt-1' : 'space-y-1.5 pt-1'}>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={printTemplate.includeOmrBubbleSheet}
                            onChange={(e) =>
                              setPrintTemplate((prev) => ({
                                ...prev,
                                includeOmrBubbleSheet: e.target.checked,
                              }))
                            }
                            className="accent-[#C8102E]"
                          />
                          <span>Kèm trang Phiếu tô trắc nghiệm (OMR)</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={printTemplate.includeAnswerKeyPage}
                            onChange={(e) =>
                              setPrintTemplate((prev) => ({
                                ...prev,
                                includeAnswerKeyPage: e.target.checked,
                              }))
                            }
                            className="accent-[#C8102E]"
                          />
                          <span>Tách riêng trang Đáp án & Thang điểm</span>
                        </label>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingPrintTpl}
                      onClick={() => void handleSavePrintTemplateProfile()}
                      className="w-full h-9 rounded-lg bg-[#0F2D52] hover:bg-[#193E6E] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {savingPrintTpl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>Lưu mẫu trang in để dùng sau</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 1: MOET OFFICIAL TEMPLATES */}
              {leftTab === 'templates' && (
                <>
                  <div>
                    <p className="font-bold text-[#0F2D52] text-sm">
                      Biểu mẫu Chuẩn Bộ GD&ĐT (Cập nhật 2025–2026)
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                      Chọn 1 khung chuẩn để xem ma trận tỷ trọng kiến thức, tải bản Word mẫu hoặc nhúng ngay vào trang soạn thảo bên phải.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {templates.map((tpl) => {
                      const active = tpl.id === selectedTemplate?.id;
                      return (
                        <div
                          key={tpl.id}
                          onClick={() => setSelectedTemplateId(tpl.id)}
                          className={`p-3.5 rounded-xl border bg-white transition-colors cursor-pointer ${
                            active ? 'border-[#0F2D52] ring-1 ring-[#0F2D52]/20' : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-bold text-[#0F2D52] leading-snug">{tpl.title}</p>
                            <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                              {tpl.durationMinutes}p
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {tpl.circularRef} · {tpl.gradeScope}
                          </p>

                          {/* Cognitive Matrix Bar */}
                          <div className="mt-2.5 space-y-1">
                            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600 tabular-nums">
                              <span>NB {tpl.cognitiveMatrix.nhanBiet}%</span>
                              <span>TH {tpl.cognitiveMatrix.thongHieu}%</span>
                              <span>VD {tpl.cognitiveMatrix.vanDung}%</span>
                              <span>VDC {tpl.cognitiveMatrix.vanDungCao}%</span>
                            </div>
                            <div className="h-2 rounded-full overflow-hidden flex bg-slate-100">
                              <div
                                style={{ width: `${tpl.cognitiveMatrix.nhanBiet}%` }}
                                className="bg-sky-500"
                              />
                              <div
                                style={{ width: `${tpl.cognitiveMatrix.thongHieu}%` }}
                                className="bg-emerald-500"
                              />
                              <div
                                style={{ width: `${tpl.cognitiveMatrix.vanDung}%` }}
                                className="bg-amber-500"
                              />
                              <div
                                style={{ width: `${tpl.cognitiveMatrix.vanDungCao}%` }}
                                className="bg-[#C8102E]"
                              />
                            </div>
                          </div>

                          {active && (
                            <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-2">
                              <div className="space-y-1.5">
                                {tpl.sections.map((sec) => (
                                  <div key={sec.id} className="text-[11px] text-slate-700">
                                    <div className="flex items-center justify-between font-semibold text-[#0F2D52]">
                                      <span className="truncate pr-2">{sec.title}</span>
                                      <span className="tabular-nums shrink-0">
                                        {sec.points.toFixed(1)}đ ({sec.weightPercent}%)
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 leading-snug">
                                      {sec.contextualGuidance}
                                    </p>
                                  </div>
                                ))}
                              </div>
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleEmbedMoetTemplate(tpl);
                                  }}
                                  className="flex-1 h-9 px-3 rounded-lg bg-[#0F2D52] hover:bg-[#183E6D] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <FilePlus2 className="w-3.5 h-3.5" />
                                  <span>Nhúng ngay vào bài</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadTemplateDoc(tpl);
                                  }}
                                  className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:border-[#0F2D52] text-[#0F2D52] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Tải .doc</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* TAB 2: AI AGENT SOẠN ĐỀ (FREE + PRO LICENSE) */}
              {leftTab === 'ai_agent' && (
                <>
                  {/* Active Plan & Quota Summary */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#0F2D52] flex items-center gap-1.5">
                          <Bot className="w-4 h-4 text-[#C8102E]" />
                          <span>{activePlan.name}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {license?.status === 'pending_approval'
                            ? 'Đang chờ SuperAdmin duyệt nâng cấp gói mới'
                            : activePlan.billingCycle === 'free'
                              ? 'Gói miễn phí tiêu chuẩn · Nâng cấp để mở khóa AI Agent cá nhân hóa'
                              : 'Bản quyền Pro đang hoạt động · Ưu tiên AI giải toán chuẩn Bộ GD'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUpgradeModalOpen(true)}
                        className="h-8 px-2.5 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Gói AI Pro</span>
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 tabular-nums">
                        <span>Lượt AI Soạn Đề tháng này</span>
                        <span>
                          {license?.quotaUsedThisMonth ?? 0} / {license?.quotaMonthly ?? 5} lượt
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-[#0F2D52] transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((license?.quotaUsedThisMonth ?? 0) /
                                  Math.max(1, license?.quotaMonthly ?? 5)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick Parameters for AI Authoring */}
                  <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-3">
                    <p className="font-bold text-[#0F2D52]">Thông số sinh đề & Cá nhân hóa AI Agent</p>
                    <label className="block">
                      <span className="font-semibold text-slate-700">Chuyên đề trọng tâm</span>
                      <input
                        type="text"
                        value={formTopic}
                        onChange={(e) => setFormTopic(e.target.value)}
                        placeholder="VD: Tích phân & Hình Oxyz, Hệ thức Vi-ét..."
                        className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-[#0F2D52]"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">Mục tiêu phân hóa & Bối cảnh</span>
                      <input
                        type="text"
                        value={difficultyFocus}
                        onChange={(e) => setDifficultyFocus(e.target.value)}
                        className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 text-xs text-[#0F2D52]"
                      />
                    </label>
                    <label className="block">
                      <span className="font-semibold text-slate-700">
                        Phong cách ra đề riêng của Thầy/Cô (AI ghi nhớ)
                      </span>
                      <textarea
                        rows={3}
                        value={personaDraft}
                        onChange={(e) => setPersonaDraft(e.target.value)}
                        placeholder="VD: Luôn kèm 2 nấc gợi mở ZPD, ví dụ gắn thực tế đời sống Việt Nam..."
                        className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 text-xs text-[#0F2D52] leading-relaxed"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleSavePersona()}
                      className="text-[11px] font-semibold text-[#0F2D52] hover:underline cursor-pointer"
                    >
                      Lưu phong cách AI cá nhân của tôi
                    </button>

                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <button
                        type="button"
                        disabled={aiBusy}
                        onClick={() => void handleRunAiAgent('full_exam')}
                        className="w-full h-10 px-3 rounded-lg bg-[#0F2D52] hover:bg-[#193E6E] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {aiBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Wand2 className="w-4 h-4" />
                        )}
                        <span>Sinh trọn bộ Đề chuẩn ({selectedTemplate?.code})</span>
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => void handleRunAiAgent('contextual_hint')}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#0F2D52] disabled:opacity-60 text-[#0F2D52] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#C8102E]" />
                          <span>Gợi ý theo ngữ cảnh</span>
                        </button>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => void handleRunAiAgent('shuffle_variant')}
                          className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#0F2D52] disabled:opacity-60 text-[#0F2D52] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Shuffle className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Sinh mã đề biến thể</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Contextual Pedagogical Tips */}
                  {contextualTips.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                      <p className="font-bold text-[#0F2D52] text-xs">
                        Gợi ý Sư phạm & Tỷ trọng theo Ngữ cảnh
                      </p>
                      <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                        {contextualTips.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}

              {/* TAB 3: METADATA, LINKS & ATTACHMENTS */}
              {leftTab === 'metadata' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="font-semibold text-[#0F2D52]">Loại học liệu</span>
                      <select
                        value={formType}
                        onChange={(e) => {
                          const next = e.target.value as LibraryResourceType;
                          setFormType(next);
                          setFormAccent(LIBRARY_TYPE_META[next].defaultAccent);
                        }}
                        className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                      >
                        <option value="exam">Đề thi & Phiếu bài tập</option>
                        <option value="document">Tài liệu & Giáo án</option>
                        <option value="video">Video bài giảng</option>
                        <option value="resource">Tài nguyên & Công thức</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-[#0F2D52]">Khối lớp</span>
                      <select
                        value={formGrade}
                        onChange={(e) => setFormGrade(e.target.value)}
                        className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                      >
                        {LIBRARY_GRADE_OPTIONS.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">Không gian lưu trữ</span>
                    <select
                      value={formScope}
                      onChange={(e) => setFormScope(e.target.value as LibraryScope)}
                      className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    >
                      <option value="personal">Thư viện Cá nhân của tôi (Riêng tư)</option>
                      {canPublishToCenter && (
                        <option value="center_shared">
                          Thư viện Chung Trung tâm TKS (Tất cả cùng xem)
                        </option>
                      )}
                    </select>
                  </label>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="font-semibold text-[#0F2D52]">Vùng ZPD</span>
                      <select
                        value={formZpd}
                        onChange={(e) => setFormZpd(e.target.value as LibraryZpdZone)}
                        className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                      >
                        <option value="all">Đa vùng ZPD</option>
                        <option value="actual">Vùng Hiện Tại</option>
                        <option value="zpd">Vùng ZPD</option>
                        <option value="scaffold">Trợ lực — Hạ trợ lực</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="font-semibold text-[#0F2D52]">Thư mục</span>
                      <select
                        value={formFolderId}
                        onChange={(e) => setFormFolderId(e.target.value)}
                        className="mt-1 w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                      >
                        <option value="">(Chưa xếp thư mục)</option>
                        {folders
                          .filter((f) => f.scope === formScope || isMyFolder(f))
                          .map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>

                  <div>
                    <span className="font-semibold text-[#0F2D52] block mb-1.5">Màu bìa kệ sách</span>
                    <div className="flex items-center gap-2">
                      {LIBRARY_ACCENT_SWATCHES.map((sw) => (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setFormAccent(sw.hex)}
                          title={sw.label}
                          className={`w-6 h-6 rounded cursor-pointer border-2 ${
                            formAccent === sw.hex ? 'border-slate-900 scale-110' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">Tóm tắt ngắn</span>
                    <textarea
                      rows={2}
                      value={formSummary}
                      onChange={(e) => setFormSummary(e.target.value)}
                      placeholder="Mô tả 1–2 câu hiển thị ngoài kệ sách..."
                      className="mt-1 w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">Nhãn #tag (cách nhau dấu phẩy)</span>
                    <input
                      type="text"
                      value={formTagsInput}
                      onChange={(e) => setFormTagsInput(e.target.value)}
                      placeholder="MOET-THPT-2025, In A4, Có đáp án"
                      className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">
                      Link Video bài giảng (YouTube / MP4)
                    </span>
                    <input
                      type="url"
                      value={formVideoUrl}
                      onChange={(e) => setFormVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=..."
                      className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">
                      Link Google Drive / Tài nguyên ngoài
                    </span>
                    <input
                      type="url"
                      value={formExternalUrl}
                      onChange={(e) => setFormExternalUrl(e.target.value)}
                      placeholder="https://drive.google.com/file/d/..."
                      className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    />
                  </label>

                  {/* File Attachment Box */}
                  <div className="p-3 rounded-lg bg-white border border-dashed border-slate-300 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F2D52] inline-flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>Tệp đính kèm (PDF/Word/Ảnh ≤ 1.7MB)</span>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate">
                      {formAttachmentName ? `Đã đính kèm: ${formAttachmentName}` : 'Chưa chọn tệp từ máy.'}
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.txt,.md"
                        onChange={onFileSelected}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#0F2D52] text-[11px] font-semibold text-[#0F2D52] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Tải từ máy</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConnectAndPickDrive()}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:border-[#0F2D52] text-[11px] font-semibold text-[#0F2D52] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        <span>Từ Drive</span>
                      </button>
                      {formAttachmentName && (
                        <button
                          type="button"
                          onClick={() => {
                            setFormAttachmentName('');
                            setFormAttachmentMime('');
                            setFormAttachmentDataUrl(undefined);
                          }}
                          className="h-8 px-2 rounded-lg text-[11px] text-[#C8102E] hover:bg-red-50 cursor-pointer"
                        >
                          Gỡ
                        </button>
                      )}
                    </div>
                  </div>

                  <label className="block">
                    <span className="font-semibold text-[#0F2D52]">Ghi chú riêng ban đầu</span>
                    <input
                      type="text"
                      value={formPersonalNote}
                      onChange={(e) => setFormPersonalNote(e.target.value)}
                      placeholder="Lưu ý dùng cho lớp..."
                      className="mt-1 w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                    />
                  </label>
                </div>
              )}
            </div>
          </aside>

          {/* RIGHT WORKSPACE: GOOGLE-DOCS-STYLE DOCUMENT EDITOR + LIVE A4 KATEX PREVIEW (8 COLS) */}
          <div className="lg:col-span-8 flex flex-col min-h-0 bg-[#F1F5F9] overflow-hidden">
            {/* Document Title + Google-Docs Formatting Ribbon */}
            <div className="bg-white border-b border-slate-200 px-4 py-2.5 space-y-2 shrink-0">
              <input
                type="text"
                required
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Nhập tiêu đề Đề thi / Giáo trình / Học liệu (VD: Đề thi thử THPT Quốc Gia 2026 — Chuyên đề Hàm số)..."
                className="w-full h-10 px-3 rounded-lg border border-slate-300 font-display text-sm sm:text-base font-bold text-[#0F2D52] focus:outline-none focus:border-[#0F2D52]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Word-like Formatting Tools */}
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    title="Tiêu đề phần (H2)"
                    onClick={() => insertAtCursor('\n## PHẦN MỚI · TIÊU ĐỀ\n')}
                    className="h-8 px-2 rounded border border-slate-200 hover:bg-slate-100 text-xs font-bold text-[#0F2D52] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Heading2 className="w-3.5 h-3.5" />
                    <span>Phần</span>
                  </button>
                  <button
                    type="button"
                    title="In đậm"
                    onClick={() => insertAtCursor('**văn bản in đậm**')}
                    className="h-8 w-8 rounded border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center text-[#0F2D52] cursor-pointer"
                  >
                    <Bold className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="In nghiêng"
                    onClick={() => insertAtCursor('*văn bản in nghiêng*')}
                    className="h-8 w-8 rounded border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center text-[#0F2D52] cursor-pointer"
                  >
                    <Italic className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Gạch đầu dòng"
                    onClick={() => insertAtCursor('\n- ')}
                    className="h-8 w-8 rounded border border-slate-200 hover:bg-slate-100 inline-flex items-center justify-center text-[#0F2D52] cursor-pointer"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Chèn câu trắc nghiệm 4 lựa chọn"
                    onClick={() =>
                      insertAtCursor(
                        '\nCâu mới. [Nội dung câu hỏi...]\n- A. ...\n- B. ...\n- C. ...\n- D. ...\n'
                      )
                    }
                    className="h-8 px-2 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-[#0F2D52] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>+ Câu ABCD</span>
                  </button>
                  <button
                    type="button"
                    title="Chèn câu Đúng/Sai 4 ý chuẩn 2025"
                    onClick={() =>
                      insertAtCursor(
                        '\nCâu Đúng/Sai. [Bối cảnh bài toán...]\n- a) Mệnh đề 1 [Đúng / Sai]\n- b) Mệnh đề 2 [Đúng / Sai]\n- c) Mệnh đề 3 [Đúng / Sai]\n- d) Mệnh đề 4 [Đúng / Sai]\n'
                      )
                    }
                    className="h-8 px-2 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-[#0F2D52] cursor-pointer whitespace-nowrap"
                  >
                    + Đúng/Sai
                  </button>
                  <button
                    type="button"
                    title="Chèn khung Đáp án & Thang điểm"
                    onClick={() =>
                      insertAtCursor('\n## HƯỚNG DẪN CHẤM & THANG ĐIỂM\n- Câu 1: ...\n')
                    }
                    className="h-8 px-2 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-emerald-800 cursor-pointer whitespace-nowrap"
                  >
                    + Khung Đáp án
                  </button>
                  <button
                    type="button"
                    title="Chèn ngắt trang thủ công khi in A4/A5"
                    onClick={() => insertAtCursor('\n[[NGAT_TRANG]]\n')}
                    className="h-8 px-2 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    + Ngắt trang
                  </button>
                  <button
                    type="button"
                    title="Mở Xưởng Minh họa: Hình 3D, Đồ thị 2D, Bảng biến thiên, Vẽ tay, QR Phòng thi Meet"
                    onClick={() => {
                      setIllustrationInitialTab('geometry_3d');
                      setIllustrationOpen(true);
                    }}
                    className="h-8 px-2.5 rounded bg-[#0F2D52] hover:bg-[#193E6E] text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Box className="w-3.5 h-3.5 text-amber-300" />
                    <span>+ Vẽ 3D / Đồ thị / BBT / QR</span>
                  </button>
                </div>

                {/* Canvas View Switcher */}
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCanvasMode('write')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      canvasMode === 'write' ? 'bg-white text-[#0F2D52] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Soạn thảo
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasMode('split')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      canvasMode === 'split' ? 'bg-white text-[#0F2D52] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>Song song</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasMode('preview')}
                    className={`px-2 py-1 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      canvasMode === 'preview' ? 'bg-white text-[#0F2D52] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Trang A4</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Editor & Live A4 Preview Split Area */}
            <div
              className={`flex-1 min-h-0 p-3 sm:p-4 overflow-y-auto grid gap-4 ${
                canvasMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {/* Write Pane */}
              {canvasMode !== 'preview' && (
                <div className="flex flex-col gap-3 min-h-[420px]">
                  <div className="flex-1 flex flex-col bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                    <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-[#0F2D52]">
                        Trang soạn thảo trực tiếp (Markdown + LaTeX)
                      </span>
                      <span className="tabular-nums">
                        {formContent.length.toLocaleString('vi-VN')} ký tự
                      </span>
                    </div>
                    <textarea
                      ref={textareaRef}
                      value={formContent}
                      onChange={(e) => setFormContent(e.target.value)}
                      placeholder={
                        'Bắt đầu gõ đề thi, giáo án như Google Docs hoặc chọn 1 Mẫu chuẩn Bộ GD&ĐT ở cột trái để nhúng ngay khung đề...\n\n## PHẦN I · TRẮC NGHIỆM\nCâu 1. Tính giá trị biểu thức...'
                      }
                      className="flex-1 w-full p-4 text-sm text-[#0F2D52] leading-relaxed resize-none focus:outline-none font-sans"
                    />
                  </div>

                  {/* LaTeX Highlight Box */}
                  <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-1.5">
                    <label className="block text-[11px] font-semibold text-[#0F2D52]">
                      Công thức Toán nổi bật (Mỗi dòng 1 công thức KaTeX)
                    </label>
                    <textarea
                      rows={2}
                      value={formLatexInput}
                      onChange={(e) => setFormLatexInput(e.target.value)}
                      placeholder={'\\Delta = b^2 - 4ac\n\\int_0^1 x^2\\,dx = \\frac{1}{3}'}
                      className="w-full p-2 rounded-lg border border-slate-200 font-mono text-xs text-[#0F2D52]"
                    />
                  </div>
                </div>
              )}

              {/* Live Paginated A4/A5 Paper Preview */}
              {canvasMode !== 'write' && (
                <div className="flex flex-col gap-3 overflow-y-auto pr-1">
                  {/* Pagination & Print Range Toolbar */}
                  <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10 shadow-xs">
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setActivePreviewPage('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                          activePreviewPage === 'all'
                            ? 'bg-[#0F2D52] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        Tất cả ({paginatedPages.length} trang · {printTemplate.paperSize})
                      </button>
                      {paginatedPages.map((pg) => (
                        <button
                          key={pg.pageNumber}
                          type="button"
                          onClick={() => setActivePreviewPage(pg.pageNumber)}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                            activePreviewPage === pg.pageNumber
                              ? 'bg-[#C8102E] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          Tr.{pg.pageNumber}
                          {pg.pageType === 'omr_sheet'
                            ? ' OMR'
                            : pg.pageType === 'answer_key'
                              ? ' Đáp án'
                              : ''}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={printRangeInput}
                        onChange={(e) => setPrintRangeInput(e.target.value)}
                        placeholder="In trang (VD: 1-2)"
                        className="w-32 h-7 px-2 rounded border border-slate-300 text-[11px] font-mono text-[#0F2D52]"
                        title="Để trống để in tất cả trang, hoặc nhập VD: 1-2, 4"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          handlePrintExamPages(
                            printRangeInput.trim() ||
                              (activePreviewPage !== 'all' ? String(activePreviewPage) : '')
                          )
                        }
                        className="h-7 px-2.5 rounded bg-[#0F2D52] hover:bg-[#193E6E] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Printer className="w-3 h-3" />
                        <span>In trang</span>
                      </button>
                    </div>
                  </div>

                  {/* Visual Paper Sheets */}
                  {paginatedPages
                    .filter((pg) => activePreviewPage === 'all' || pg.pageNumber === activePreviewPage)
                    .map((page) => {
                      const isFirstExamPage =
                        page.pageType === 'exam_content' && page.pageNumber === 1;
                      const paperWidthClass =
                        printTemplate.paperSize === 'A5' ? 'max-w-[560px]' : 'max-w-[780px]';
                      return (
                        <div
                          key={page.pageNumber}
                          className={`relative bg-white rounded-lg border border-slate-300 shadow-sm w-full ${paperWidthClass} mx-auto p-6 sm:p-8 space-y-3 overflow-hidden ${
                            printTemplate.fontFamily === 'sans' ? 'font-sans' : 'font-serif'
                          }`}
                          style={{ fontSize: `${Math.max(11, Math.min(15, printTemplate.fontSizePt))}px` }}
                        >
                          {/* Pro Watermark */}
                          {canUseAdvancedPrint && printTemplate.watermarkText?.trim() && (
                            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden">
                              <span className="-rotate-25 text-3xl font-bold text-[#0F2D52]/[0.07] whitespace-nowrap">
                                {printTemplate.watermarkText}
                              </span>
                            </div>
                          )}

                          {/* First Page MOET Header */}
                          {isFirstExamPage && (
                            <div className="space-y-3 relative z-1">
                              <div className="grid grid-cols-12 gap-3 items-start border-b-2 border-[#0F2D52] pb-3">
                                <div className="col-span-5 text-center space-y-0.5">
                                  {canUseAdvancedPrint &&
                                    isSafeDataImageUrl(printTemplate.logoDataUrl) && (
                                      <img
                                        src={printTemplate.logoDataUrl}
                                        alt="Logo trường"
                                        className="h-10 w-auto mx-auto mb-1 object-contain"
                                      />
                                    )}
                                  <p className="text-[11px] font-bold uppercase text-[#0F2D52]">
                                    {printTemplate.departmentHeader}
                                  </p>
                                  <p className="text-[11px] font-bold uppercase underline text-[#0F2D52]">
                                    {printTemplate.schoolHeader}
                                  </p>
                                </div>
                                <div className="col-span-7 text-center space-y-0.5">
                                  <p className="text-xs font-bold uppercase text-[#0F2D52]">
                                    {printTemplate.examTitleBanner}
                                  </p>
                                  <p className="text-[11px] font-bold text-[#0F2D52]">
                                    MÔN: TOÁN · {formGrade.toUpperCase()}
                                  </p>
                                  <p className="text-[11px] italic text-slate-600">
                                    {printTemplate.durationLabel}
                                  </p>
                                  <span className="inline-block mt-1 px-2.5 py-0.5 border border-[#0F2D52] text-[11px] font-bold font-mono text-[#0F2D52]">
                                    {printTemplate.examCodeLabel}
                                  </span>
                                </div>
                              </div>

                              {printTemplate.showStudentInfoLines && (
                                <p className="text-[11px] text-slate-700">
                                  Họ và tên: .................................................. Lớp: .......... SBD: ..............
                                </p>
                              )}

                              {printTemplate.showScoreBox && (
                                <div className="grid grid-cols-12 border border-slate-500 text-[11px]">
                                  <div className="col-span-3 border-r border-slate-500 p-1.5 text-center font-bold">
                                    Điểm số
                                    <div className="h-8" />
                                  </div>
                                  <div className="col-span-9 p-1.5 font-bold">
                                    Lời phê của Thầy / Cô giáo
                                    <div className="h-8" />
                                  </div>
                                </div>
                              )}

                              <h3 className="text-base font-bold text-[#0F2D52] text-center leading-snug pt-1">
                                {formTitle.trim() || 'Tiêu đề Đề thi / Tài liệu mới'}
                              </h3>

                              {parsedLatexLines.length > 0 && (
                                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 flex flex-wrap gap-2.5 items-center">
                                  {parsedLatexLines.map((lx, idx) => (
                                    <div
                                      key={idx}
                                      className="px-2 py-0.5 bg-white rounded border border-slate-200"
                                    >
                                      <MathFormula latex={lx} />
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Page Body */}
                          <div className="relative z-1">
                            {page.pageType === 'omr_sheet' ? (
                              <div className="space-y-3">
                                <h4 className="text-center text-sm font-bold text-[#0F2D52] uppercase">
                                  Phiếu Trả Lời Trắc Nghiệm (Chuẩn BGD&ĐT)
                                </h4>
                                <p className="text-center text-[11px] text-slate-600">
                                  Tô kín ô tròn đáp án đúng nhất · {printTemplate.examCodeLabel} · {formGrade}
                                </p>
                                <div className="grid grid-cols-2 gap-3 text-[11px] font-mono">
                                  {Array.from({ length: page.omrQuestionCount || 20 }).map((_, idx) => (
                                    <div
                                      key={idx}
                                      className="flex items-center justify-between px-2.5 py-1 border border-slate-300 rounded"
                                    >
                                      <span className="font-bold text-[#0F2D52]">Câu {idx + 1}</span>
                                      <span className="tracking-widest text-slate-700">Ⓐ Ⓑ Ⓒ Ⓓ</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : page.pageType === 'answer_key' ? (
                              <div className="space-y-2">
                                <h4 className="text-center text-sm font-bold text-[#0F2D52] uppercase border-b border-slate-200 pb-1.5">
                                  Đáp Án &amp; Hướng Dẫn Chấm — {formTitle.trim() || 'Đề thi'}
                                </h4>
                                {(page.answerLines || []).map((line, i) => (
                                  <p key={i} className="text-slate-800 leading-relaxed">
                                    {line}
                                  </p>
                                ))}
                              </div>
                            ) : (
                              <div
                                className={
                                  printTemplate.columns === 2
                                    ? 'columns-1 md:columns-2 gap-6 space-y-2 text-slate-800 leading-relaxed'
                                    : 'space-y-2 text-slate-800 leading-relaxed'
                                }
                              >
                                {page.blocks.length > 0 ? (
                                  page.blocks.map((block, bIdx) => {
                                    if (block.kind === 'heading') {
                                      return (
                                        <h4
                                          key={bIdx}
                                          className="text-xs font-bold uppercase text-[#0F2D52] pt-2 border-b border-slate-200 pb-0.5 break-after-avoid"
                                        >
                                          {block.text}
                                        </h4>
                                      );
                                    }
                                    if (block.kind === 'bullet') {
                                      return (
                                        <p key={bIdx} className="pl-3 text-slate-700">
                                          • {block.text}
                                        </p>
                                      );
                                    }
                                    if (block.kind === 'paragraph') {
                                      return <p key={bIdx}>{block.text}</p>;
                                    }
                                    if (block.kind === 'figure') {
                                      const fig = block.figure;
                                      const align = block.marker.align;
                                      const w = block.marker.widthPercent;
                                      const wrapClass =
                                        align === 'float-right'
                                          ? 'float-right ml-3 mb-2'
                                          : align === 'left'
                                            ? 'mr-auto'
                                            : align === 'right'
                                              ? 'ml-auto'
                                              : 'mx-auto';
                                      return (
                                        <div
                                          key={`${block.marker.id}-${bIdx}`}
                                          style={{ width: `${w}%` }}
                                          className={`group my-2.5 p-2 rounded-lg border border-slate-200 bg-slate-50/70 break-inside-avoid ${wrapClass}`}
                                        >
                                          {fig && isSafeDataImageUrl(fig.dataUrl) ? (
                                            <img
                                              src={fig.dataUrl}
                                              alt={block.marker.caption || fig.caption}
                                              className="w-full h-auto rounded border border-slate-200 bg-white"
                                            />
                                          ) : (
                                            <div className="py-6 text-center text-xs text-slate-400">
                                              [Hình minh họa {block.marker.id}]
                                            </div>
                                          )}
                                          {(block.marker.caption || fig?.caption) && (
                                            <p className="text-[11px] italic text-slate-600 text-center mt-1">
                                              {block.marker.caption || fig?.caption}
                                            </p>
                                          )}
                                          {/* Quick Inline Resize & Realign Bar (Hidden in Print) */}
                                          {fig && (
                                            <div className="mt-1.5 pt-1.5 border-t border-slate-200 flex flex-wrap items-center justify-center gap-1 opacity-85 group-hover:opacity-100">
                                              {(
                                                [
                                                  { a: 'left' as const, icon: <AlignLeft className="w-3 h-3" />, title: 'Căn trái' },
                                                  { a: 'center' as const, icon: <AlignCenter className="w-3 h-3" />, title: 'Căn giữa' },
                                                  { a: 'right' as const, icon: <AlignRight className="w-3 h-3" />, title: 'Căn phải' },
                                                  { a: 'float-right' as const, icon: <WrapText className="w-3 h-3" />, title: 'Bọc chữ bên phải' },
                                                ]
                                              ).map((btn) => (
                                                <button
                                                  key={btn.a}
                                                  type="button"
                                                  title={btn.title}
                                                  onClick={() =>
                                                    handleQuickUpdateFigure(fig.id, { align: btn.a })
                                                  }
                                                  className={`p-1 rounded border text-[10px] cursor-pointer ${
                                                    align === btn.a
                                                      ? 'bg-[#0F2D52] text-white border-[#0F2D52]'
                                                      : 'bg-white text-slate-600 border-slate-200'
                                                  }`}
                                                >
                                                  {btn.icon}
                                                </button>
                                              ))}
                                              <button
                                                type="button"
                                                title="Thu nhỏ 10%"
                                                onClick={() =>
                                                  handleQuickUpdateFigure(fig.id, {
                                                    widthPercent: w - 10,
                                                  })
                                                }
                                                className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                                              >
                                                <Minus className="w-3 h-3" />
                                              </button>
                                              <span className="text-[10px] font-mono text-slate-600 px-1">
                                                {w}%
                                              </span>
                                              <button
                                                type="button"
                                                title="Phóng to 10%"
                                                onClick={() =>
                                                  handleQuickUpdateFigure(fig.id, {
                                                    widthPercent: w + 10,
                                                  })
                                                }
                                                className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                                              >
                                                <Plus className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                title="Xóa hình khỏi đề"
                                                onClick={() => handleRemoveFigure(fig.id)}
                                                className="p-1 rounded border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 cursor-pointer"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    }
                                    return null;
                                  })
                                ) : (
                                  <p className="text-slate-400 italic text-xs">
                                    Nội dung bản xem trước phân trang chuẩn {printTemplate.paperSize} sẽ hiển thị trực tiếp tại đây khi thầy/cô soạn thảo, nhúng Mẫu Bộ GD&ĐT hoặc chèn hình 3D/2D.
                                  </p>
                                )}
                                <div className="clear-both" />
                              </div>
                            )}
                          </div>

                          {/* Page Footer */}
                          <div className="pt-2.5 mt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500 relative z-1">
                            <span className="truncate">{printTemplate.footerNote}</span>
                            {printTemplate.showPageNumbers && (
                              <span className="font-mono font-semibold shrink-0 ml-2">
                                Trang {page.pageNumber} / {paginatedPages.length}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* BOTTOM ACTION BAR */}
        <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="text-xs text-slate-600 flex items-center gap-2 min-w-0">
            <BookOpenCheck className="w-4 h-4 text-[#0F2D52] shrink-0" />
            <span className="truncate">
              Lưu tại:{' '}
              <strong className="text-[#0F2D52]">
                {formScope === 'center_shared' ? 'Thư viện Chung Trung tâm' : 'Thư viện Cá nhân'}
              </strong>{' '}
              · {formGrade}
              {formAttachmentName ? ` · Tệp: ${formAttachmentName}` : ''}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onAssignOnlineExam && (
              <button
                type="button"
                onClick={() => setAssignModalOpen(true)}
                className="h-10 px-3.5 rounded-lg border border-[#0F2D52] bg-white hover:bg-slate-50 text-[#0F2D52] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Lưu &amp; Gửi Phòng thi Meet</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
            >
              {standaloneMode ? 'Về Thư viện' : 'Hủy'}
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="h-10 px-5 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{editingItemId ? 'Lưu cập nhật' : 'Lưu vào Thư viện'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 4-TOOL ADVANCED MATH ILLUSTRATION STUDIO (3D, 2D MAFS, BBT/SKETCH/ESSAY, MEET QR) */}
      <ExamIllustrationStudioModal
        isOpen={illustrationOpen}
        initialTab={illustrationInitialTab}
        examTitle={formTitle || 'Đề Thi Toán Học Khai Sáng'}
        defaultMeetRoomId={meetRoomIdForQr}
        teacherTier={teacherTier}
        featurePolicy={featurePolicy}
        onClose={() => setIllustrationOpen(false)}
        onInsertFigure={handleInsertFigure}
        onRequestUpgrade={() => setUpgradeModalOpen(true)}
      />

      {/* MULTI-PLATFORM SOCIAL SHARE KIT (ZALO, FACEBOOK, LINK, QR) */}
      <SocialShareKitModal
        isOpen={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
        governanceConfig={governanceConfig}
      />

      {/* EMBEDDED MOET CALCULATOR RIGHT INSIDE EXAM STUDIO */}
      <MoetCalculatorWidget
        isOpen={calcOpen}
        onClose={() => setCalcOpen(false)}
        contextLabel="Trình Soạn Đề Toán (#exam-studio)"
        role="teacher"
        onInsertResult={(resultText) => {
          insertAtCursor(` ${resultText} `);
          setStatusNotice({
            type: 'ok',
            text: `Đã chèn kết quả từ Máy tính GD&ĐT vào trang soạn thảo: ${resultText}`,
          });
        }}
      />

      {/* AI AGENT SUBSCRIPTION STOREFRONT MODAL (MONTHLY / ANNUAL / DEPARTMENT) */}
      {upgradeModalOpen && (
        <div className="fixed inset-0 z-[70] bg-[#0A203B]/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#0F2D52] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Nâng Cấp AI Agent Chuyên Gia Soạn Đề Chuẩn Bộ GD&ĐT
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Phân phối trọn gói theo Tháng / Năm bởi SuperAdmin & Ban Chuyên môn Toán Học Khai Sáng
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeModalOpen(false)}
                className="h-8 px-3 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Đóng</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
              {plans.map((p) => {
                const isCurrent = license?.planId === p.id && license?.status === 'active';
                return (
                  <div
                    key={p.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      p.recommended ? 'border-[#C8102E] bg-red-50/20' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-display text-sm font-bold text-[#0F2D52]">{p.name}</h4>
                        {p.recommended && (
                          <span className="text-[11px] font-bold text-[#C8102E] shrink-0">
                            Phổ biến nhất
                          </span>
                        )}
                      </div>
                      <p className="text-xl font-bold text-[#0F2D52] tabular-nums">
                        {p.retailPriceVnd === 0 ? '0đ (Miễn phí)' : formatVnd(p.retailPriceVnd)}
                        <span className="text-xs font-normal text-slate-500">
                          {p.billingCycle === 'monthly'
                            ? ' / tháng'
                            : p.billingCycle === 'annual'
                              ? ' / năm'
                              : ''}
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">{p.targetAudience}</p>
                      <ul className="space-y-1.5 text-xs text-slate-700 pt-1">
                        {p.highlights.map((h, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={isCurrent || upgradeSubmittingId === p.id || p.id === 'free_basic'}
                      onClick={() => void handleRequestUpgrade(p.id)}
                      className={`h-10 w-full rounded-lg text-xs font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                        isCurrent
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 cursor-default'
                          : p.id === 'free_basic'
                            ? 'bg-slate-100 text-slate-500 cursor-default'
                            : 'bg-[#0F2D52] hover:bg-[#193E6E] text-white'
                      }`}
                    >
                      {upgradeSubmittingId === p.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : isCurrent ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Đang sử dụng gói này</span>
                        </>
                      ) : p.id === 'free_basic' ? (
                        <span>Gói mặc định</span>
                      ) : (
                        <span>Đăng ký kích hoạt gói này</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PUBLISH ONLINE EXAM TO STUDENT GROUP MODAL */}
      {assignModalOpen && (
        <div className="fixed inset-0 z-[70] bg-[#0A203B]/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#0F2D52] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4" />
                <span>Giao Đề Làm Bài Online Cho Nhóm Học Sinh</span>
              </h3>
              <button
                type="button"
                onClick={() => setAssignModalOpen(false)}
                className="h-8 px-2.5 rounded-lg bg-[#C8102E] text-white text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                Học sinh làm bài trực tiếp online (có Máy tính GD&ĐT), nộp bài để AI tự chấm sơ bộ hoặc thầy chấm tay, sau đó thầy phê duyệt báo cáo điểm và phân tích lỗ hổng kiến thức.
              </p>
              <label className="block">
                <span className="font-semibold text-[#0F2D52]">Tên nhóm lớp nhận bài</span>
                <input
                  type="text"
                  value={assignGroupName}
                  onChange={(e) => setAssignGroupName(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 text-xs text-[#0F2D52]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-[#0F2D52]">Thời lượng (phút)</span>
                  <input
                    type="number"
                    min={10}
                    max={180}
                    value={assignDuration}
                    onChange={(e) => setAssignDuration(Number(e.target.value) || 45)}
                    className="mt-1 w-full h-10 px-3 rounded-lg border border-slate-300 text-xs text-[#0F2D52] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="font-semibold text-[#0F2D52]">Chế độ chấm điểm</span>
                  <select
                    value={assignGradingMode}
                    onChange={(e) =>
                      setAssignGradingMode(
                        e.target.value as 'ai_then_teacher_approve' | 'teacher_manual'
                      )
                    }
                    className="mt-1 w-full h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0F2D52]"
                  >
                    <option value="ai_then_teacher_approve">AI tự chấm → Thầy phê duyệt</option>
                    <option value="teacher_manual">Thầy chấm tay trực tiếp</option>
                  </select>
                </label>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="h-9 px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={assigningBusy}
                  onClick={() => void handlePublishOnlineAssignment()}
                  className="h-9 px-4 rounded-lg bg-[#0F2D52] hover:bg-[#193E6E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {assigningBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Phát hành bài Online</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
