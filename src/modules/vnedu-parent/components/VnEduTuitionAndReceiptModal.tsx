import React from "react";
import { CheckCircle2, Printer } from "lucide-react";
import { buildTuitionVietQrImageUrl } from "../vnedu-parent-engine";
import type { TuitionInvoice } from "../vnedu-parent-types";

interface VnEduTuitionTabProps {
  childInvoices: TuitionInvoice[];
  txRefDraftByInvoice: Record<string, string>;
  setTxRefDraftByInvoice: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  verifyingInvoiceId: string | null;
  onSelectReceiptInvoice: (inv: TuitionInvoice) => void;
  onVerifyPayInvoice: (inv: TuitionInvoice) => void;
}

export const VnEduTuitionTab: React.FC<VnEduTuitionTabProps> = ({
  childInvoices,
  txRefDraftByInvoice,
  setTxRefDraftByInvoice,
  verifyingInvoiceId,
  onSelectReceiptInvoice,
  onVerifyPayInvoice,
}) => (
  <div className="space-y-5">
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
      <h2 className="text-lg font-extrabold">
        Thanh Toán Học Phí &amp; Khoản Thu Trực Tuyến (VietQR Napas 247)
      </h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Quét mã QR ngân hàng, nhập mã giao dịch đối soát hoặc chờ Tài vụ nhà trường xác nhận tự
        động qua webhook, và in Biên lai PDF trực tiếp ngay trong ứng dụng.
      </p>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {childInvoices.map((inv) => (
        <div
          key={inv.id}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="text-xs font-mono font-bold text-slate-500">#{inv.id}</span>
                <h3 className="text-base font-extrabold">
                  Học phí &amp; Bán trú — {inv.billingMonth}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  HS: <strong>{inv.childName}</strong> ({inv.studentCode} · {inv.className})
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                  inv.status === "paid"
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                }`}
              >
                {inv.status === "paid" ? "✓ ĐÃ THANH TOÁN" : "CHỜ THANH TOÁN"}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {inv.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between py-1.5 border-b border-dashed border-slate-200 dark:border-slate-700"
                >
                  <span className="text-slate-700 dark:text-slate-300">{item.name}</span>
                  <span className="font-bold font-mono tabular-nums">
                    {item.amountVnd.toLocaleString("vi-VN")} ₫
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 text-sm font-black text-blue-700 dark:text-blue-400 font-mono tabular-nums">
                <span>TỔNG CỘNG:</span>
                <span>{inv.totalAmountVnd.toLocaleString("vi-VN")} ₫</span>
              </div>
            </div>

            {inv.status === "unpaid" && (
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <img
                    src={buildTuitionVietQrImageUrl(inv)}
                    alt="VietQR Học phí"
                    className="w-36 h-36 rounded-xl border border-slate-200 bg-white p-1.5 object-contain shrink-0"
                  />
                  <div className="text-xs space-y-1">
                    <div className="font-extrabold">Quét mã VietQR bằng App Ngân hàng</div>
                    <div>• Ngân hàng: <strong>{inv.bankName}</strong></div>
                    <div>• Số TK: <strong className="font-mono">{inv.bankAccountNo}</strong></div>
                    <div>• Chủ TK: <strong>{inv.bankAccountName}</strong></div>
                    <div>
                      • Nội dung:{" "}
                      <code className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-blue-900 dark:text-blue-300 font-bold">
                        HOCPHI {inv.studentCode}
                      </code>
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  value={txRefDraftByInvoice[inv.id] || ""}
                  onChange={(e) =>
                    setTxRefDraftByInvoice((prev) => ({ ...prev, [inv.id]: e.target.value }))
                  }
                  placeholder="Nhập mã giao dịch ngân hàng để đối soát (tùy chọn)..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onSelectReceiptInvoice(inv)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Xem &amp; In Biên lai PDF</span>
            </button>
            {inv.status === "unpaid" && (
              <button
                type="button"
                disabled={verifyingInvoiceId === inv.id}
                onClick={() => onVerifyPayInvoice(inv)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {verifyingInvoiceId === inv.id
                    ? "Đang đối soát..."
                    : "Đối soát & Xác nhận Giao dịch"}
                </span>
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
);

interface VnEduReceiptModalProps {
  invoice: TuitionInvoice;
  onClose: () => void;
}

export const VnEduReceiptModal: React.FC<VnEduReceiptModalProps> = ({ invoice, onClose }) => (
  <div
    role="dialog"
    aria-modal="true"
    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 print:static print:bg-white print:p-0"
  >
    <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white text-slate-900 p-6 shadow-2xl space-y-5 print:border-none print:shadow-none print:max-w-none">
      <div className="flex items-start justify-between border-b-2 border-blue-800 pb-3">
        <div>
          <div className="text-base font-black uppercase text-blue-900">{invoice.schoolName}</div>
          <div className="text-xs text-slate-600">
            Hệ thống Sổ Liên Lạc Điện Tử · Toán Khai Sáng
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm font-black uppercase">BIÊN LAI HỌC PHÍ ĐIỆN TỬ</div>
          <div className="text-xs font-mono font-bold text-slate-700">#{invoice.id}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div>
          <strong>Học sinh:</strong> {invoice.childName} ({invoice.studentCode})
        </div>
        <div>
          <strong>Lớp:</strong> {invoice.className}
        </div>
        <div>
          <strong>Kỳ thanh toán:</strong> {invoice.billingMonth}
        </div>
        <div>
          <strong>Trạng thái:</strong>{" "}
          <span
            className={`font-extrabold ${
              invoice.status === "paid" ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {invoice.status === "paid" ? "ĐÃ THANH TOÁN" : "CHỜ THANH TOÁN"}
          </span>
        </div>
        {invoice.paidAt && (
          <div className="sm:col-span-2 font-mono text-[11px] text-slate-600">
            Thời gian: {new Date(invoice.paidAt).toLocaleString("vi-VN")} · Mã GD:{" "}
            {invoice.transactionRef || "VIETQR247"}
          </div>
        )}
      </div>

      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="bg-slate-100">
            <th className="border border-slate-300 px-3 py-2 text-center w-12">STT</th>
            <th className="border border-slate-300 px-3 py-2 text-left">Nội dung khoản thu</th>
            <th className="border border-slate-300 px-3 py-2 text-right w-40">Số tiền (VNĐ)</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((it, idx) => (
            <tr key={idx}>
              <td className="border border-slate-300 px-3 py-2 text-center font-mono">{idx + 1}</td>
              <td className="border border-slate-300 px-3 py-2">{it.name}</td>
              <td className="border border-slate-300 px-3 py-2 text-right font-bold font-mono tabular-nums">
                {it.amountVnd.toLocaleString("vi-VN")} ₫
              </td>
            </tr>
          ))}
          <tr className="bg-blue-50 font-black text-sm">
            <td colSpan={2} className="border border-slate-300 px-3 py-2.5 text-right">
              TỔNG CỘNG:
            </td>
            <td className="border border-slate-300 px-3 py-2.5 text-right text-blue-800 font-mono tabular-nums">
              {invoice.totalAmountVnd.toLocaleString("vi-VN")} ₫
            </td>
          </tr>
        </tbody>
      </table>

      <div className="grid grid-cols-2 gap-4 pt-4 text-center text-xs">
        <div>
          <strong>PHỤ HUYNH HỌC SINH</strong>
          <div className="italic text-slate-500 mt-1">(Xác nhận điện tử)</div>
        </div>
        <div>
          <strong>PHÒNG TÀI VỤ NHÀ TRƯỜNG</strong>
          <div className="italic text-slate-500 mt-1">(Đối soát tự động)</div>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 print:hidden">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
        >
          Đóng
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold cursor-pointer inline-flex items-center gap-1.5"
        >
          <Printer className="h-4 w-4" />
          <span>In / Lưu PDF</span>
        </button>
      </div>
    </div>
  </div>
);
