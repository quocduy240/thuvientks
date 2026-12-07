import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type {
  LibraryFolder,
  LibraryResourceType,
  LibraryScope,
  LibraryZpdZone,
} from '../types/library';
import { LIBRARY_TYPE_META } from '../types/library';
import { MathExamAuthoringStudio } from './MathExamAuthoringStudio';
import { loadExamStudioDraft } from '../utils/examExportAndPrint';

interface StandaloneExamStudioPageProps {
  authUser: User | null;
  isVerifiedAdmin: boolean;
  onBackToLibrary: () => void;
}

function getDraftIdFromHash(): string {
  if (typeof window === 'undefined') return 'tks-active-draft';
  const hash = window.location.hash || '';
  const qIdx = hash.indexOf('?');
  if (qIdx !== -1) {
    const params = new URLSearchParams(hash.slice(qIdx + 1));
    const d = params.get('draftId');
    if (d && d.trim()) return d.trim().slice(0, 80);
  }
  return 'tks-active-draft';
}

export const StandaloneExamStudioPage: React.FC<StandaloneExamStudioPageProps> = ({
  authUser,
  isVerifiedAdmin,
  onBackToLibrary,
}) => {
  const draftId = getDraftIdFromHash();
  const initialDraft = loadExamStudioDraft(draftId);

  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [formTitle, setFormTitle] = useState<string>(initialDraft?.title || '');
  const [formType, setFormType] = useState<LibraryResourceType>('exam');
  const [formScope, setFormScope] = useState<LibraryScope>(
    isVerifiedAdmin ? 'center_shared' : 'personal'
  );
  const [formGrade, setFormGrade] = useState<string>(initialDraft?.grade || 'Lớp 12');
  const [formTopic, setFormTopic] = useState<string>('Hàm số & Hình học không gian');
  const [formZpd, setFormZpd] = useState<LibraryZpdZone>('zpd');
  const [formFolderId, setFormFolderId] = useState<string>(initialDraft?.folderId || '');
  const [formAccent, setFormAccent] = useState<string>(LIBRARY_TYPE_META.exam.defaultAccent);
  const [formSummary, setFormSummary] = useState<string>(initialDraft?.summary || '');
  const [formContent, setFormContent] = useState<string>(initialDraft?.contentMarkdown || '');
  const [formLatexInput, setFormLatexInput] = useState<string>(initialDraft?.latexFormula || '');
  const [formTagsInput, setFormTagsInput] = useState<string>('Chuẩn Bộ GD&ĐT, Phòng thi Meet');
  const [formVideoUrl, setFormVideoUrl] = useState<string>('');
  const [formExternalUrl, setFormExternalUrl] = useState<string>(initialDraft?.sourceDocUrl || '');
  const [formPersonalNote, setFormPersonalNote] = useState<string>('');
  const [formAttachmentName, setFormAttachmentName] = useState<string>('');
  const [formAttachmentMime, setFormAttachmentMime] = useState<string>('');
  const [formAttachmentDataUrl, setFormAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [savingForm, setSavingForm] = useState<boolean>(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const teacherEmail = authUser?.email || 'teacher@toankhaisang.app';
  const teacherName = authUser?.displayName || authUser?.email || 'Giáo viên Toán Khai Sáng';

  useEffect(() => {
    fetch('/api/library')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.folders)) {
          setFolders(data.folders as LibraryFolder[]);
        }
      })
      .catch(() => {});
  }, []);

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormAttachmentName(file.name);
    setFormAttachmentMime(file.type || 'application/octet-stream');
    if (file.size <= 1.6 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        setFormAttachmentDataUrl(typeof reader.result === 'string' ? reader.result : undefined);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    setSavingForm(true);
    setBannerMessage(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser) {
        try {
          const token = await authUser.getIdToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {
          // Proceed without token for personal draft fallback
        }
      }
      const res = await fetch('/api/library/resources', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          title: formTitle.trim(),
          type: formType,
          scope: formScope,
          grade: formGrade,
          subjectTopic: formTopic.trim() || 'Chuyên đề Toán',
          zpdZone: formZpd,
          folderId: formFolderId || '',
          accentColor: formAccent,
          summary: formSummary.trim(),
          contentMarkdown: formContent,
          latexSnippets: formLatexInput
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          tags: formTagsInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          videoUrl: formVideoUrl.trim() || undefined,
          externalUrl: formExternalUrl.trim() || undefined,
          personalNote: formPersonalNote.trim() || undefined,
          attachmentName: formAttachmentName || undefined,
          attachmentMime: formAttachmentMime || undefined,
          attachmentDataUrl: formAttachmentDataUrl,
          ownerEmail: teacherEmail,
          ownerName: teacherName,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || 'Không thể lưu vào Thư viện Học liệu.');
      }
      setBannerMessage(`Đã lưu "${formTitle.trim()}" vào Thư viện Học liệu thành công!`);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Lỗi khi lưu vào Thư viện.');
    } finally {
      setSavingForm(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F1F5F9]">
      {bannerMessage && (
        <div className="fixed bottom-5 right-5 z-[110] px-4 py-2.5 rounded-xl bg-[#0F2D52] text-white text-xs font-semibold shadow-xl border border-white/15 flex items-center gap-3">
          <span>{bannerMessage}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      <MathExamAuthoringStudio
        isOpen={true}
        standaloneMode={true}
        draftId={draftId}
        isAdminUser={isVerifiedAdmin}
        editingItemId={null}
        canPublishToCenter={isVerifiedAdmin}
        teacherEmail={teacherEmail}
        teacherName={teacherName}
        folders={folders}
        isMyFolder={(f) =>
          isVerifiedAdmin || f.ownerEmail?.toLowerCase() === teacherEmail.toLowerCase()
        }
        formTitle={formTitle}
        setFormTitle={setFormTitle}
        formType={formType}
        setFormType={setFormType}
        formScope={formScope}
        setFormScope={setFormScope}
        formGrade={formGrade}
        setFormGrade={setFormGrade}
        formTopic={formTopic}
        setFormTopic={setFormTopic}
        formZpd={formZpd}
        setFormZpd={setFormZpd}
        formFolderId={formFolderId}
        setFormFolderId={setFormFolderId}
        formAccent={formAccent}
        setFormAccent={setFormAccent}
        formSummary={formSummary}
        setFormSummary={setFormSummary}
        formContent={formContent}
        setFormContent={setFormContent}
        formLatexInput={formLatexInput}
        setFormLatexInput={setFormLatexInput}
        formTagsInput={formTagsInput}
        setFormTagsInput={setFormTagsInput}
        formVideoUrl={formVideoUrl}
        setFormVideoUrl={setFormVideoUrl}
        formExternalUrl={formExternalUrl}
        setFormExternalUrl={setFormExternalUrl}
        formPersonalNote={formPersonalNote}
        setFormPersonalNote={setFormPersonalNote}
        formAttachmentName={formAttachmentName}
        setFormAttachmentName={setFormAttachmentName}
        setFormAttachmentMime={setFormAttachmentMime}
        setFormAttachmentDataUrl={setFormAttachmentDataUrl}
        fileInputRef={fileInputRef}
        onFileSelected={handleFileSelected}
        savingForm={savingForm}
        onClose={onBackToLibrary}
        onSubmitForm={handleSubmitForm}
        onAssignOnlineExam={async (payload) => {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (authUser) {
            try {
              const token = await authUser.getIdToken();
              if (token) headers.Authorization = `Bearer ${token}`;
            } catch {
              // Ignore token error and let server decide
            }
          }
          const res = await fetch('/api/exam-studio/assignments', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              ...payload,
              resourceId: `standalone-${Date.now()}`,
              teacherEmail,
              teacherName,
            }),
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error || 'Không thể phát hành đề vào Phòng thi Meet.');
          }
          setBannerMessage(
            `Đã đồng bộ đề "${payload.title}" vào danh sách Phòng thi Google Meet & Bài tập Online!`
          );
        }}
      />
    </div>
  );
};
