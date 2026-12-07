import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../lib/firebase';

/**
 * Least-privilege Google Drive & Picker scopes (per workspace-integration skill).
 * Both drive.file and drive.metadata.readonly are required together for Google Picker.
 */
export const GOOGLE_DRIVE_BOARD_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
] as const;

// Strictly in-memory OAuth access token cache (NEVER localStorage or sessionStorage).
let cachedDriveAccessToken: string | null = null;
let cachedDriveUserEmail: string | null = null;

// Automatically clear in-memory Drive token when user signs out.
onAuthStateChanged(auth, (user: User | null) => {
  if (!user) {
    cachedDriveAccessToken = null;
    cachedDriveUserEmail = null;
  }
});

export function getCachedDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function getCachedDriveUserEmail(): string | null {
  return cachedDriveUserEmail;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedDriveUserEmail = null;
}

/**
 * Prompts the user via Firebase Auth Google popup to authorize personal Google Drive Picker access.
 * Must be invoked directly from a button click gesture.
 */
export async function connectPersonalGoogleDrive(): Promise<{
  accessToken: string;
  email: string;
  displayName: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_DRIVE_BOARD_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Không lấy được mã truy cập Google Drive từ phiên đăng nhập. Vui lòng thử lại và đồng ý cấp quyền chọn tệp.'
    );
  }

  cachedDriveAccessToken = credential.accessToken;
  cachedDriveUserEmail = result.user.email || null;

  return {
    accessToken: credential.accessToken,
    email: result.user.email || '',
    displayName: result.user.displayName || result.user.email || 'Người dùng Google Drive',
  };
}

export interface PickedDriveFile {
  id: string;
  name: string;
  mimeType: string;
  url: string;
  iconUrl?: string;
}

interface GooglePickerDoc {
  id?: string;
  name?: string;
  mimeType?: string;
  url?: string;
  iconUrl?: string;
}

interface GooglePickerResponse {
  action?: string;
  docs?: GooglePickerDoc[];
}

interface GooglePickerBuilderInstance {
  addView: (view: unknown) => GooglePickerBuilderInstance;
  setOAuthToken: (token: string) => GooglePickerBuilderInstance;
  setCallback: (cb: (data: GooglePickerResponse) => void) => GooglePickerBuilderInstance;
  setOrigin: (origin: string) => GooglePickerBuilderInstance;
  setLocale: (locale: string) => GooglePickerBuilderInstance;
  setTitle: (title: string) => GooglePickerBuilderInstance;
  build: () => { setVisible: (visible: boolean) => void };
}

interface WindowWithGapi extends Window {
  gapi?: {
    load: (apiName: string, options: { callback: () => void; onerror?: () => void }) => void;
  };
  google?: {
    picker?: {
      ViewId: { DOCS: string; DOCS_IMAGES: string; PDFS: string };
      Action: { PICKED: string; CANCEL: string };
      DocsView: new (viewId?: string) => {
        setIncludeFolders: (include: boolean) => unknown;
        setSelectFolderEnabled: (enabled: boolean) => unknown;
      };
      PickerBuilder: new () => GooglePickerBuilderInstance;
    };
  };
}

async function ensureGooglePickerLoaded(): Promise<NonNullable<NonNullable<WindowWithGapi['google']>['picker']>> {
  const win = window as unknown as WindowWithGapi;
  if (win.google?.picker) {
    return win.google.picker;
  }

  // Wait up to 6 seconds for apis.google.com/js/api.js script to attach window.gapi
  for (let i = 0; i < 30; i += 1) {
    if (win.gapi) break;
    await new Promise((r) => window.setTimeout(r, 200));
  }

  if (!win.gapi) {
    throw new Error(
      'Chưa tải được Google Picker API từ Google. Bạn vẫn có thể dán liên kết Google Drive hoặc tải ảnh/PDF trực tiếp từ máy.'
    );
  }

  await new Promise<void>((resolve, reject) => {
    win.gapi!.load('picker', {
      callback: () => resolve(),
      onerror: () => reject(new Error('Không thể khởi tạo Google Picker.')),
    });
  });

  if (!win.google?.picker) {
    throw new Error('Google Picker chưa sẵn sàng trong trình duyệt này.');
  }
  return win.google.picker;
}

/**
 * Opens the official Google Picker dialog (client-side, no developer key) for selecting
 * personal Drive images, PDFs, Google Docs, or Google Slides.
 */
export async function openPersonalGoogleDrivePicker(
  accessToken: string
): Promise<PickedDriveFile | null> {
  const pickerApi = await ensureGooglePickerLoaded();

  const ancestorOrigins = window.location.ancestorOrigins;
  const pickerOrigin =
    ancestorOrigins && ancestorOrigins.length > 0
      ? ancestorOrigins[ancestorOrigins.length - 1]
      : window.location.origin;

  return new Promise<PickedDriveFile | null>((resolve) => {
    const builder = new pickerApi.PickerBuilder()
      .addView(pickerApi.ViewId.DOCS)
      .addView(pickerApi.ViewId.DOCS_IMAGES)
      .setOAuthToken(accessToken)
      .setOrigin(pickerOrigin)
      .setLocale('vi')
      .setTitle('Chọn Ảnh / PDF / Tài liệu từ Google Drive cá nhân')
      .setCallback((data: GooglePickerResponse) => {
        if (data.action === pickerApi.Action.PICKED && Array.isArray(data.docs) && data.docs[0]) {
          const doc = data.docs[0];
          resolve({
            id: doc.id || '',
            name: doc.name || 'Tài liệu Google Drive',
            mimeType: doc.mimeType || 'application/octet-stream',
            url: doc.url || `https://drive.google.com/file/d/${doc.id || ''}/view`,
            iconUrl: doc.iconUrl,
          });
        } else if (data.action === pickerApi.Action.CANCEL) {
          resolve(null);
        }
      });

    const picker = builder.build();
    picker.setVisible(true);
  });
}

/**
 * Downloads the selected Google Drive file as a File object ready for the whiteboard's
 * image compression or PDF slide renderer. Exports Google Docs/Slides automatically to PDF!
 */
export async function downloadPickedDriveFileAsBlob(
  file: PickedDriveFile,
  accessToken: string
): Promise<{ fileObj: File; resolvedMime: string } | null> {
  const isGoogleWorkspaceDoc =
    file.mimeType === 'application/vnd.google-apps.document' ||
    file.mimeType === 'application/vnd.google-apps.presentation' ||
    file.mimeType === 'application/vnd.google-apps.spreadsheet';

  const endpoint = isGoogleWorkspaceDoc
    ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=application/pdf`
    : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`;

  const res = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    cachedDriveAccessToken = null;
    throw new Error('Phiên Google Drive đã hết hạn. Vui lòng kết nối lại Google Drive cá nhân.');
  }

  if (!res.ok) {
    return null;
  }

  const blob = await res.blob();
  const resolvedMime = isGoogleWorkspaceDoc ? 'application/pdf' : blob.type || file.mimeType;
  const safeName = isGoogleWorkspaceDoc && !file.name.toLowerCase().endsWith('.pdf')
    ? `${file.name}.pdf`
    : file.name;

  return {
    fileObj: new File([blob], safeName, { type: resolvedMime }),
    resolvedMime,
  };
}

/**
 * Parses a pasted Google Drive share link to extract file ID and direct preview URL.
 */
export function parseGoogleDriveShareLink(rawUrl: string): {
  fileId: string;
  viewUrl: string;
  thumbnailUrl: string;
} | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const match =
    trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/\/document\/d\/([a-zA-Z0-9_-]{10,})/) ||
    trimmed.match(/\/presentation\/d\/([a-zA-Z0-9_-]{10,})/);

  if (!match?.[1]) return null;
  const fileId = match[1];
  return {
    fileId,
    viewUrl: trimmed,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
  };
}

export interface UploadedDriveExamFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
}

/**
 * Uploads an authored exam HTML document directly to the teacher's personal Google Drive
 * using the least-privilege `drive.file` scope (token kept strictly in memory).
 * When `targetFormat === 'google_doc'`, Google Drive automatically converts the HTML
 * into an editable native Google Doc preserving math text, tables, and embedded images.
 */
export async function uploadExamDocumentToGoogleDrive(params: {
  title: string;
  htmlContent: string;
  targetFormat: 'google_doc' | 'word_doc';
  accessToken?: string | null;
}): Promise<UploadedDriveExamFile> {
  let token = params.accessToken || cachedDriveAccessToken;
  if (!token) {
    const connected = await connectPersonalGoogleDrive();
    token = connected.accessToken;
  }

  const safeTitle = params.title.trim().slice(0, 120) || 'De_Thi_Toan_Khai_Sang';
  const isGoogleDoc = params.targetFormat === 'google_doc';
  const fileName = isGoogleDoc
    ? safeTitle
    : safeTitle.toLowerCase().endsWith('.doc')
      ? safeTitle
      : `${safeTitle}.doc`;

  const metadata = {
    name: fileName,
    mimeType: isGoogleDoc ? 'application/vnd.google-apps.document' : 'application/msword',
  };

  const boundary = `tks_exam_boundary_${Date.now().toString(36)}`;
  const mediaContentType = isGoogleDoc ? 'text/html; charset=UTF-8' : 'application/msword; charset=UTF-8';
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    `Content-Type: ${mediaContentType}`,
    '',
    params.htmlContent,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedDriveAccessToken = null;
    throw new Error('Phiên Google Drive đã hết hạn hoặc thiếu quyền lưu tệp. Vui lòng bấm lại để kết nối Google Drive.');
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Không thể đẩy đề thi lên Google Drive (${res.status}). ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    webViewLink?: string;
  };
  const fileId = data.id || '';
  const fallbackLink = isGoogleDoc
    ? `https://docs.google.com/document/d/${fileId}/edit`
    : `https://drive.google.com/file/d/${fileId}/view`;

  return {
    id: fileId,
    name: data.name || fileName,
    mimeType: data.mimeType || metadata.mimeType,
    webViewLink: data.webViewLink || fallbackLink,
  };
}

