import React from "react";
import type {
  DailyNutritionMenu,
  GoodChildWeeklyAward,
  LinkedChildProfile,
  MedicineInstructionTicket,
  PhysicalGrowthRecord,
  PickupDropoffRegistration,
} from "../vnedu-parent-types";
import type { VnEduPreschoolSubTab } from "../hooks/useVnEduPortal";

interface VnEduPreschoolSuiteTabProps {
  activeChild: LinkedChildProfile;
  preschoolSubTab: VnEduPreschoolSubTab;
  setPreschoolSubTab: (sub: VnEduPreschoolSubTab) => void;
  childAwards: GoodChildWeeklyAward[];
  childMenus: DailyNutritionMenu[];
  childGrowthRecords: PhysicalGrowthRecord[];
  medicineTickets: MedicineInstructionTicket[];
  pickupRegistrations: PickupDropoffRegistration[];
  newMeasureMonth: string;
  setNewMeasureMonth: (v: string) => void;
  newWeightKg: number;
  setNewWeightKg: (v: number) => void;
  newHeightCm: number;
  setNewHeightCm: (v: number) => void;
  onAddGrowthRecord: () => void;
  medSymptoms: string;
  setMedSymptoms: (v: string) => void;
  medList: string;
  setMedList: (v: string) => void;
  medTime: string;
  setMedTime: (v: string) => void;
  onSubmitMedicineTicket: () => void;
  pickupType: PickupDropoffRegistration["pickupType"];
  setPickupType: (v: PickupDropoffRegistration["pickupType"]) => void;
  pickupTime: string;
  setPickupTime: (v: string) => void;
  pickupGuardianName: string;
  setPickupGuardianName: (v: string) => void;
  pickupGuardianPhone: string;
  setPickupGuardianPhone: (v: string) => void;
  onSubmitPickupRegistration: () => void;
}

export const VnEduPreschoolSuiteTab: React.FC<VnEduPreschoolSuiteTabProps> = ({
  activeChild,
  preschoolSubTab,
  setPreschoolSubTab,
  childAwards,
  childMenus,
  childGrowthRecords,
  medicineTickets,
  pickupRegistrations,
  newMeasureMonth,
  setNewMeasureMonth,
  newWeightKg,
  setNewWeightKg,
  newHeightCm,
  setNewHeightCm,
  onAddGrowthRecord,
  medSymptoms,
  setMedSymptoms,
  medList,
  setMedList,
  medTime,
  setMedTime,
  onSubmitMedicineTicket,
  pickupType,
  setPickupType,
  pickupTime,
  setPickupTime,
  pickupGuardianName,
  setPickupGuardianName,
  pickupGuardianPhone,
  setPickupGuardianPhone,
  onSubmitPickupRegistration,
}) => (
  <div className="space-y-5">
    <div className="bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 text-slate-950 rounded-2xl p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
      <div>
        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-950/15 font-black uppercase">
          Chuyên biệt Mầm non &amp; Bán trú K-12
        </span>
        <h2 className="text-lg sm:text-xl font-black mt-0.5">
          Sổ Sức Khỏe, Thực Đơn Dinh Dưỡng &amp; Đón Trả — {activeChild.fullName}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 bg-white/85 p-1.5 rounded-xl">
        {[
          { id: "good_child", label: "Phiếu bé ngoan" },
          { id: "nutrition_menu", label: "Thực đơn 3 bữa" },
          { id: "physical_growth", label: "Chiều cao & BMI WHO" },
          { id: "medicine_pickup", label: "Dặn thuốc & Đón trẻ" },
        ].map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setPreschoolSubTab(st.id as VnEduPreschoolSubTab)}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
              preschoolSubTab === st.id
                ? "bg-slate-900 text-white"
                : "text-slate-800 hover:bg-white"
            }`}
          >
            {st.label}
          </button>
        ))}
      </div>
    </div>

    {preschoolSubTab === "good_child" && (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {childAwards.map((aw) => (
          <div
            key={aw.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-800 p-5 space-y-3 text-center"
          >
            <div className="text-xs font-extrabold text-amber-800 dark:text-amber-300 uppercase">
              {aw.weekLabel} · {aw.monthLabel}
            </div>
            <h4 className="font-black text-base">{aw.title}</h4>
            <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900 text-xs text-slate-700 dark:text-slate-300 text-left">
              <strong>Nhận xét của cô giáo:</strong>
              <p className="mt-1 leading-relaxed">&ldquo;{aw.teacherComment}&rdquo;</p>
            </div>
          </div>
        ))}
      </div>
    )}

    {preschoolSubTab === "nutrition_menu" && (
      <div className="space-y-4">
        {childMenus.map((menu) => (
          <div
            key={menu.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-base">
                Thực đơn dinh dưỡng — {menu.dayOfWeekLabel}
              </h3>
              <span className="px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold font-mono tabular-nums">
                {menu.totalCaloriesKcal} Kcal
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-2xl bg-blue-600 text-white space-y-2">
                <div className="flex items-center justify-between font-black text-sm">
                  <span>Bữa sáng</span>
                  <span className="text-xs opacity-80 font-mono">07:30</span>
                </div>
                <ul className="text-xs space-y-1 font-medium">
                  {menu.breakfastItems.map((it, i) => (
                    <li key={i}>• {it}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-purple-600 text-white space-y-2">
                <div className="flex items-center justify-between font-black text-sm">
                  <span>Bữa trưa</span>
                  <span className="text-xs opacity-80 font-mono">11:00</span>
                </div>
                <ul className="text-xs space-y-1 font-medium">
                  {menu.lunchItems.map((it, i) => (
                    <li key={i}>• {it}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-orange-500 text-white space-y-2">
                <div className="flex items-center justify-between font-black text-sm">
                  <span>Bữa phụ chiều</span>
                  <span className="text-xs opacity-80 font-mono">14:30</span>
                </div>
                <ul className="text-xs space-y-1 font-medium">
                  {menu.snackItems.map((it, i) => (
                    <li key={i}>• {it}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-950 dark:text-emerald-200">
              <strong>Tư vấn dinh dưỡng tại nhà:</strong> {menu.nutritionistNote}
            </div>
          </div>
        ))}
      </div>
    )}

    {preschoolSubTab === "physical_growth" && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
          <h3 className="font-extrabold text-base">
            Lịch Sử Đo Chiều Cao &amp; Cân Nặng (Chuẩn WHO)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-amber-50 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200">
                  <th className="py-2.5 px-3 font-extrabold">Tháng</th>
                  <th className="py-2.5 px-3 font-extrabold">Cân / Cao</th>
                  <th className="py-2.5 px-3 font-extrabold">BMI</th>
                  <th className="py-2.5 px-3 font-extrabold">Phân loại WHO</th>
                  <th className="py-2.5 px-3 font-extrabold">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {childGrowthRecords.map((rec) => (
                  <tr key={rec.id}>
                    <td className="py-2.5 px-3 font-mono font-bold tabular-nums">
                      {rec.measureMonth}
                    </td>
                    <td className="py-2.5 px-3 font-extrabold font-mono tabular-nums">
                      {rec.weightKg} kg / {rec.heightCm} cm
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">{rec.bmi}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-extrabold ${
                          rec.classification === "Bình thường"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : rec.classification.startsWith("Cao lớn")
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                              : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                        }`}
                      >
                        {rec.classification}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                      {rec.healthNote}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs">
          <h4 className="font-extrabold text-sm">Cập nhật chỉ số đo mới</h4>
          <div>
            <label className="block font-bold mb-1">Tháng đo (MM/YYYY)</label>
            <input
              type="text"
              value={newMeasureMonth}
              onChange={(e) => setNewMeasureMonth(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-bold mb-1">Cân nặng (kg)</label>
              <input
                type="number"
                step="0.1"
                value={newWeightKg}
                onChange={(e) => setNewWeightKg(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Chiều cao (cm)</label>
              <input
                type="number"
                step="0.5"
                value={newHeightCm}
                onChange={(e) => setNewHeightCm(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono font-bold"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={onAddGrowthRecord}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold cursor-pointer"
          >
            Phân Tích WHO &amp; Lưu Sổ Sức Khỏe
          </button>
        </div>
      </div>
    )}

    {preschoolSubTab === "medicine_pickup" && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3.5">
          <h3 className="font-extrabold text-base">
            Gửi Đơn Dặn Thuốc Cho Cô Giáo &amp; Y Tế Trường
          </h3>
          <input
            type="text"
            value={medSymptoms}
            onChange={(e) => setMedSymptoms(e.target.value)}
            placeholder="Triệu chứng của bé (VD: Ho nhẹ, sổ mũi)..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
          />
          <input
            type="text"
            value={medList}
            onChange={(e) => setMedList(e.target.value)}
            placeholder="Tên thuốc & Liều lượng..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
          />
          <input
            type="text"
            value={medTime}
            onChange={(e) => setMedTime(e.target.value)}
            placeholder="Khung giờ uống..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
          />
          <button
            type="button"
            onClick={onSubmitMedicineTicket}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-extrabold cursor-pointer"
          >
            Gửi Đơn Dặn Thuốc
          </button>

          <div className="space-y-2 pt-2">
            {medicineTickets.map((mt) => (
              <div
                key={mt.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <div className="font-bold">
                  {mt.date}: {mt.medicineList} ({mt.dosageTime})
                </div>
                <div className="text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                  {mt.confirmedBy}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3.5">
          <h3 className="font-extrabold text-base">
            Đăng Ký Đón Muộn / Ủy Quyền Người Thân Đón Trẻ
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={pickupType}
              onChange={(e) =>
                setPickupType(e.target.value as PickupDropoffRegistration["pickupType"])
              }
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-semibold"
            >
              <option value="Đăng ký đón muộn">Đăng ký đón muộn</option>
              <option value="Đăng ký đón sớm">Đăng ký đón sớm</option>
              <option value="Nhờ người thân đón hộ">Nhờ người thân đón hộ</option>
            </select>
            <input
              type="text"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              placeholder="Giờ đón dự kiến (17:30)..."
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono"
            />
          </div>
          <input
            type="text"
            value={pickupGuardianName}
            onChange={(e) => setPickupGuardianName(e.target.value)}
            placeholder="Họ tên người đón..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600"
          />
          <input
            type="text"
            value={pickupGuardianPhone}
            onChange={(e) => setPickupGuardianPhone(e.target.value)}
            placeholder="Số điện thoại người đón..."
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 font-mono"
          />
          <button
            type="button"
            onClick={onSubmitPickupRegistration}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
          >
            Xác Nhận Đăng Ký Đón Trẻ
          </button>

          <div className="space-y-2 pt-2">
            {pickupRegistrations.map((pk) => (
              <div
                key={pk.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              >
                <div className="font-bold">
                  {pk.pickupType} ({pk.expectedTime}) — {pk.guardianName}
                </div>
                <div className="text-slate-600 dark:text-slate-300">
                  SĐT: {pk.guardianPhone} · Trạng thái: <strong>Đã ghi nhận</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    )}
  </div>
);
