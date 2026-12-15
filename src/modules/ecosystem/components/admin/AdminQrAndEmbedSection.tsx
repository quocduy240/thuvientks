import React from "react";
import { Code2, Copy, QrCode } from "lucide-react";
import { buildEmbedSnippetHtml } from "../../../../core/embed-sdk";
import type { EmbedWidgetConfig, QrInviteTokenPayload } from "../../../../core/edu-types";

interface AdminQrAndEmbedSectionProps {
  edgeBusy: string | null;
  qrStudentCode: string;
  setQrStudentCode: (val: string) => void;
  qrClassHash: string;
  setQrClassHash: (val: string) => void;
  qrStudentName: string;
  setQrStudentName: (val: string) => void;
  qrTenantId: string;
  setQrTenantId: (val: string) => void;
  generatedQrInvite: QrInviteTokenPayload | null;
  onCreateQrInvite: (e: React.FormEvent) => Promise<void>;
  embedTenantId: string;
  setEmbedTenantId: (val: string) => void;
  embedModule: EmbedWidgetConfig["module"];
  setEmbedModule: (val: EmbedWidgetConfig["module"]) => void;
  embedTargetOrigin: string;
  setEmbedTargetOrigin: (val: string) => void;
  generatedEmbed: EmbedWidgetConfig | null;
  onGenerateEmbed: (e: React.FormEvent) => Promise<void>;
}

export const AdminQrAndEmbedSection: React.FC<AdminQrAndEmbedSectionProps> = ({
  edgeBusy,
  qrStudentCode,
  setQrStudentCode,
  qrClassHash,
  setQrClassHash,
  qrStudentName,
  setQrStudentName,
  qrTenantId,
  setQrTenantId,
  generatedQrInvite,
  onCreateQrInvite,
  embedTenantId,
  setEmbedTenantId,
  embedModule,
  setEmbedModule,
  embedTargetOrigin,
  setEmbedTargetOrigin,
  generatedEmbed,
  onGenerateEmbed,
}) => (
  <section className="grid gap-5 lg:grid-cols-2">
    <form
      onSubmit={onCreateQrInvite}
      className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <QrCode className="h-4 w-4 text-blue-700" />
        <h3 className="text-sm font-extrabold">Phát hành Mã mời Phụ huynh Zero-OTP (Miễn phí SMS)</h3>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block font-bold mb-1">Mã Học Sinh</label>
          <input
            required
            value={qrStudentCode}
            onChange={(e) => setQrStudentCode(e.target.value)}
            placeholder="VD: HS12A01"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-mono font-bold"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Mã Lớp (hashId)</label>
          <input
            required
            value={qrClassHash}
            onChange={(e) => setQrClassHash(e.target.value)}
            placeholder="VD: 12a1"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-mono"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Họ tên học sinh</label>
          <input
            required
            value={qrStudentName}
            onChange={(e) => setQrStudentName(e.target.value)}
            placeholder="Nhập họ tên học sinh..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Tenant (Trường / Trung tâm)</label>
          <input
            value={qrTenantId}
            onChange={(e) => setQrTenantId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-mono"
          />
        </div>
      </div>
      <button
        type="submit"
        disabled={edgeBusy === "qr"}
        className="w-full min-h-[40px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold cursor-pointer"
      >
        Tạo Mã mời Zero-OTP (Hiệu lực 72 giờ)
      </button>

      {generatedQrInvite && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/40 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-emerald-900 dark:text-emerald-300">
              Mã mời sẵn sàng gửi Zalo/Email cho Phụ huynh:
            </span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(generatedQrInvite.token)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              <span>Sao chép</span>
            </button>
          </div>
          <div className="font-mono text-[11px] break-all bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
            {generatedQrInvite.token}
          </div>
        </div>
      )}
    </form>

    <form
      onSubmit={onGenerateEmbed}
      className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs"
    >
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <Code2 className="h-4 w-4 text-indigo-700" />
        <h3 className="text-sm font-extrabold">Sinh Mã Nhúng Webapp Bên Thứ 3 (Multi-Tenant Embed SDK)</h3>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block font-bold mb-1">Tenant ID</label>
          <input
            required
            value={embedTenantId}
            onChange={(e) => setEmbedTenantId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-mono"
          />
        </div>
        <div>
          <label className="block font-bold mb-1">Module nhúng</label>
          <select
            value={embedModule}
            onChange={(e) => setEmbedModule(e.target.value as EmbedWidgetConfig["module"])}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-bold"
          >
            <option value="vnedu_parent">Sổ Liên Lạc Phụ huynh</option>
            <option value="eureka_exam">Kho Đề &amp; Thi Eureka LMS</option>
            <option value="live_classroom">Lớp học Trực tuyến</option>
          </select>
        </div>
      </div>
      <div>
        <label className="block font-bold mb-1">Origin cho phép nhúng (HTTPS)</label>
        <input
          value={embedTargetOrigin}
          onChange={(e) => setEmbedTargetOrigin(e.target.value)}
          placeholder="https://portal.truonghoc.edu.vn"
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3 py-2 font-mono"
        />
      </div>
      <button
        type="submit"
        disabled={edgeBusy === "embed"}
        className="w-full min-h-[40px] rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-extrabold cursor-pointer"
      >
        Ký HMAC Token &amp; Tạo Mã iframe Nhúng
      </button>

      {generatedEmbed && (
        <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-indigo-900 dark:text-indigo-200">
              Đoạn mã HTML nhúng trực tiếp:
            </span>
            <button
              type="button"
              onClick={() =>
                navigator.clipboard?.writeText(
                  buildEmbedSnippetHtml(generatedEmbed, window.location.origin),
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              <span>Sao chép HTML</span>
            </button>
          </div>
          <pre className="font-mono text-[10px] overflow-x-auto bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
            {buildEmbedSnippetHtml(generatedEmbed, window.location.origin)}
          </pre>
        </div>
      )}
    </form>
  </section>
);
