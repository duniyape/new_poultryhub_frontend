import React, { useState, useEffect } from "react";
import {
  X,
  ArrowLeftRight,
  RefreshCw,
  Landmark,
  Receipt,
  CheckCircle2,
  AlertCircle,
  Wallet,
  ArrowDown,
  Calendar,
} from "lucide-react";
import Swal from "sweetalert2";
import useApi from "../../api/useApi";

const getTodayISO = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const ContraVoucherModal = ({ isOpen, onClose, initialBalance = null, onSuccess }) => {
  const { getData, postData } = useApi();

  const [date, setDate] = useState(() => getTodayISO());
  const [closingBalance, setClosingBalance] = useState(initialBalance ?? 0);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [totalTransfer, setTotalTransfer] = useState("");
  const [bankAmount, setBankAmount] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("0");
  const [narration, setNarration] = useState(
    "Contra Transfer: HDFC SmartHub Vyapar to HDFC Bank 38683 & Expense"
  );

  const fetchA8Balance = async (targetDate = date) => {
    setLoadingBalance(true);
    try {
      const res = await getData(`/ledger/ledger-data/A8/${targetDate}/${targetDate}`);
      const bal = Number(res?.closing_balance ?? 0);
      setClosingBalance(bal);
      const cleanBal = bal > 0 ? Number(bal.toFixed(2)) : 0;
      setTotalTransfer(String(cleanBal));
      setBankAmount(String(cleanBal));
      setExpenseAmount("0");
    } catch (err) {
      console.error("Failed to fetch SmartHub closing balance:", err);
      Swal.fire({
        title: "Error",
        text: "HDFC SmartHub Vyapar ka balance fetch nahi ho paya.",
        icon: "error",
      });
    } finally {
      setLoadingBalance(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const today = getTodayISO();
      setDate(today);
      fetchA8Balance(today);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

  const handleTotalChange = (val) => {
    setTotalTransfer(val);
    const totalNum = parseFloat(val) || 0;
    const expNum = parseFloat(expenseAmount) || 0;
    const nextBank = round2(Math.max(0, totalNum - expNum));
    setBankAmount(String(nextBank));
  };

  const handleExpenseChange = (val) => {
    setExpenseAmount(val);
    const totalNum = parseFloat(totalTransfer) || 0;
    const expNum = parseFloat(val) || 0;
    const nextBank = round2(totalNum - expNum);
    setBankAmount(String(nextBank >= 0 ? nextBank : 0));
  };

  const handleBankChange = (val) => {
    setBankAmount(val);
    const totalNum = parseFloat(totalTransfer) || 0;
    const bankNum = parseFloat(val) || 0;
    const nextExp = round2(totalNum - bankNum);
    setExpenseAmount(String(nextExp >= 0 ? nextExp : 0));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const totalNum = round2(parseFloat(totalTransfer) || 0);
    const bankNum = round2(parseFloat(bankAmount) || 0);
    const expNum = round2(parseFloat(expenseAmount) || 0);

    if (totalNum <= 0) {
      Swal.fire("Validation Error", "Transfer amount 0 se zyada hona chahiye.", "warning");
      return;
    }

    if (bankNum < 0 || expNum < 0) {
      Swal.fire("Validation Error", "Bank ya Expense amount negative nahi ho sakta.", "warning");
      return;
    }

    if (Math.abs(round2(bankNum + expNum) - totalNum) > 0.01) {
      Swal.fire(
        "Validation Error",
        `HDFC Bank (₹${bankNum}) + Expense (₹${expNum}) ka total Transfer Amount (₹${totalNum}) ke barabar hona chahiye.`,
        "warning"
      );
      return;
    }

    setSubmitting(true);
    try {
      const formattedDebits = [];
      if (bankNum > 0) {
        formattedDebits.push({
          ledger_id: "A2",
          ledger_name: "HDFC Bank 38683",
          narration: narration || "Transfer from HDFC SmartHub Vyapar",
          debit: bankNum,
          credit: 0,
          employee_id: "",
          employee_name: "",
        });
      }
      if (expNum > 0) {
        formattedDebits.push({
          ledger_id: "A10",
          ledger_name: "Expense",
          narration: narration || "SmartHub Settlement Expense",
          debit: expNum,
          credit: 0,
          employee_id: "",
          employee_name: "",
        });
      }

      const formattedCredit = [
        {
          ledger_id: "A8",
          ledger_name: "HDFC Smarthub Vyapar",
          narration: narration || "Transfer to HDFC Bank 38683 & Expense",
          debit: 0,
          credit: totalNum,
          employee_id: "",
          employee_name: "",
        },
      ];

      const voucherDate =
        date === getTodayISO() ? new Date().toISOString() : new Date(date).toISOString();

      const voucher = {
        date: voucherDate,
        created_at: new Date().toISOString(),
        entries: [...formattedDebits, ...formattedCredit],
        amount: totalNum,
        narration: narration || "Contra Transfer from HDFC SmartHub Vyapar",
        voucher_type: "Contra",
        voucher_mode: "contra",
      };

      await postData("/journal_voucher", voucher);

      Swal.fire({
        title: "Contra Voucher Saved!",
        text: `₹${totalNum.toLocaleString("en-IN")} successfully transferred to HDFC Bank 38683 (₹${bankNum.toLocaleString("en-IN")})${expNum > 0 ? ` & Expense (₹${expNum.toLocaleString("en-IN")})` : ""}.`,
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });

      if (onSuccess) onSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to save contra voucher:", error);
      Swal.fire(
        "Error",
        error?.response?.data?.message || error?.response?.data?.error || "Contra voucher save karne me error aaya.",
        "error"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const totalNum = round2(parseFloat(totalTransfer) || 0);
  const bankNum = round2(parseFloat(bankAmount) || 0);
  const expNum = round2(parseFloat(expenseAmount) || 0);
  const isBalanced =
    totalNum > 0 && bankNum >= 0 && expNum >= 0 && Math.abs(round2(bankNum + expNum) - totalNum) <= 0.01;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="bg-gradient-to-r from-[#249CA2] via-[#1f8a90] to-[#16656a] text-white px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-white/20 p-2 rounded-xl shrink-0 backdrop-blur-xs">
              <ArrowLeftRight size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight truncate">
                SmartHub Settlement
              </h3>
              <p className="text-[11px] text-teal-100 truncate">
                HDFC SmartHub Vyapar → HDFC Bank 38683 & Expense
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/20 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-sm">
          {/* Date & Live Closing Balance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 sm:p-3">
              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1 mb-1">
                <Calendar size={11} className="text-[#249CA2]" />
                <span>Voucher Date</span>
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  const newDate = e.target.value;
                  setDate(newDate);
                  if (newDate) fetchA8Balance(newDate);
                }}
                required
                className="w-full bg-white px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-[#249CA2]/30 focus:border-[#249CA2] outline-none"
              />
            </div>

            <div className="bg-gradient-to-br from-teal-50 to-emerald-50 border border-teal-200 rounded-xl p-2.5 sm:p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-bold text-teal-700 uppercase tracking-wider block">
                  Available Balance
                </span>
                <span className="text-lg font-black text-teal-950 tracking-tight truncate block">
                  {loadingBalance
                    ? "Loading..."
                    : `₹${Number(closingBalance || 0).toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => fetchA8Balance(date)}
                disabled={loadingBalance}
                className="p-2 bg-white border border-teal-200 rounded-lg text-teal-700 hover:bg-teal-100 transition-colors cursor-pointer shadow-2xs shrink-0"
                title="Refresh Balance"
              >
                <RefreshCw size={14} className={loadingBalance ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          {/* Source Card: HDFC SmartHub Vyapar */}
          <div className="bg-gradient-to-br from-amber-50/90 to-orange-50/80 border border-orange-200 rounded-xl p-3.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="bg-orange-100 text-orange-700 p-1.5 rounded-lg shrink-0">
                  <Wallet size={15} />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-extrabold text-orange-950 block truncate">
                    HDFC SmartHub Vyapar
                  </span>
                  <span className="text-[10px] text-orange-700 font-semibold block">
                    Transfer From (Source)
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-bold px-2 py-0.5 bg-orange-200/80 text-orange-900 rounded-full shrink-0">
                FROM
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-orange-700 font-bold text-sm">
                ₹
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={totalTransfer}
                onChange={(e) => handleTotalChange(e.target.value)}
                placeholder="0.00"
                className="w-full pl-7 pr-3 py-2 bg-white border border-orange-300 rounded-lg text-base font-black text-slate-900 focus:ring-2 focus:ring-orange-400/30 focus:border-orange-500 outline-none"
              />
            </div>
          </div>

          {/* Visual Flow Arrow */}
          <div className="flex items-center justify-center -my-1.5 relative z-10">
            <div className="bg-white border border-slate-200 shadow-xs rounded-full px-3 py-1 flex items-center gap-1.5 text-[10px] font-bold text-slate-600 uppercase tracking-wider">
              <ArrowDown size={12} className="text-[#249CA2]" />
              <span>Split Into</span>
            </div>
          </div>

          {/* Target Cards: HDFC Bank 38683 & Expense */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Destination Breakdown
              </span>
              <span
                className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                  isBalanced ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                }`}
              >
                {isBalanced ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                {isBalanced ? "Matched" : "Amount Mismatch"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* HDFC Bank 38683 */}
              <div className="bg-white border border-blue-200 rounded-xl p-3 shadow-2xs">
                <label className="text-xs font-extrabold text-blue-900 flex items-center gap-1.5 mb-2">
                  <span className="p-1 bg-blue-50 text-blue-600 rounded-md">
                    <Landmark size={13} />
                  </span>
                  <span className="truncate">HDFC Bank 38683</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-blue-700 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={bankAmount}
                    onChange={(e) => handleBankChange(e.target.value)}
                    className="w-full pl-6 pr-2.5 py-2 border border-blue-200 rounded-lg text-sm font-black text-blue-950 focus:ring-2 focus:ring-blue-400/30 focus:border-blue-500 outline-none"
                  />
                </div>
                <span className="text-[10px] text-blue-600/80 font-medium mt-1 block">
                  Bank me jama hoga
                </span>
              </div>

              {/* Expense */}
              <div className="bg-white border border-rose-200 rounded-xl p-3 shadow-2xs">
                <label className="text-xs font-extrabold text-rose-900 flex items-center gap-1.5 mb-2">
                  <span className="p-1 bg-rose-50 text-rose-600 rounded-md">
                    <Receipt size={13} />
                  </span>
                  <span className="truncate">Expense / Charges</span>
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-rose-700 font-bold text-sm">
                    ₹
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={expenseAmount}
                    onChange={(e) => handleExpenseChange(e.target.value)}
                    className="w-full pl-6 pr-2.5 py-2 border border-rose-200 rounded-lg text-sm font-black text-rose-950 focus:ring-2 focus:ring-rose-400/30 focus:border-rose-500 outline-none"
                  />
                </div>
                <span className="text-[10px] text-rose-600/80 font-medium mt-1 block">
                  MDR / Bank fee split
                </span>
              </div>
            </div>
          </div>

          {/* Narration */}
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Narration / Remarks
            </label>
            <input
              type="text"
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              placeholder="Enter narration..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#249CA2]/30 focus:border-[#249CA2] outline-none transition-colors"
            />
          </div>

          {/* Summary Strip */}
          <div className="bg-slate-900 text-white rounded-xl p-3 grid grid-cols-3 gap-2 text-center">
            <div className="border-r border-slate-700/80 pr-1">
              <span className="text-[10px] text-slate-400 block uppercase">SmartHub</span>
              <strong className="text-xs sm:text-sm text-orange-300 font-black">
                ₹{totalNum.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="border-r border-slate-700/80 px-1">
              <span className="text-[10px] text-slate-400 block uppercase">HDFC Bank</span>
              <strong className="text-xs sm:text-sm text-blue-300 font-black">
                ₹{bankNum.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="pl-1">
              <span className="text-[10px] text-slate-400 block uppercase">Expense</span>
              <strong className="text-xs sm:text-sm text-rose-300 font-black">
                ₹{expNum.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || loadingBalance || !isBalanced}
              className="px-5 py-2.5 text-xs font-bold text-white bg-gradient-to-r from-[#249CA2] to-[#1a7378] hover:from-[#1f8a90] hover:to-[#14595d] disabled:from-slate-400 disabled:to-slate-400 rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
            >
              <ArrowLeftRight size={14} />
              <span>{submitting ? "Transferring..." : "Transfer & Save Contra"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ContraVoucherModal;
