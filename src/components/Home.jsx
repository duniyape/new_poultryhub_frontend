import React, { useState, useEffect, useMemo } from "react";
import { 
  ClipboardList, 
  Package, 
  Zap, 
  Flame, 
  Layers, 
  BookOpen, 
  UserCircle, 
  Users, 
  UserPlus, 
  FileText,
  ChevronRight,
  Home as HomeIcon,
  Bird,
  LogOut,
  Receipt,
  Search,
  Phone,
  MapPin,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  X,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowLeftRight,
  Landmark
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import useApi from "../api/useApi";
import BillingPopup from "./orders/Billing";
import ContraVoucherModal from "./ledgers/ContraVoucherModal";

const Home = ({user}) => {
  const [currentPage, setCurrentPage] = useState("home");
  const [ordersData, setOrdersData] = useState(null);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState("Customer"); // Customer (Sale) | Vendor (Purchase)
  const [expandedVendor, setExpandedVendor] = useState(null);
  const [orderSearchTerm, setOrderSearchTerm] = useState('');
  const [isBillingOpen, setIsBillingOpen] = useState(false);
  const [selectedBillingData, setSelectedBillingData] = useState({});
  const [isContraOpen, setIsContraOpen] = useState(false);
  const [a8Balance, setA8Balance] = useState(null);
  const [loadingA8, setLoadingA8] = useState(false);

  const { getData } = useApi();
  const navigate = useNavigate();

  const getTodayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const fetchA8Balance = async () => {
    try {
      setLoadingA8(true);
      const today = getTodayISO();
      const res = await getData(`/ledger/ledger-data/A8/${today}/${today}`);
      setA8Balance(Number(res?.closing_balance ?? 0));
    } catch (err) {
      console.error("Failed to fetch A8 balance:", err);
    } finally {
      setLoadingA8(false);
    }
  };

  const fetchUnbilledOrders = async () => {
    try {
      setLoadingOrders(true);
      const res = await getData(`/orders/unbilled/summary`);
      setOrdersData(res);
    } catch (err) {
      console.error("Failed to fetch unbilled orders:", err);
    } finally {
      setLoadingOrders(false);
    }
  };

  useEffect(() => {
    fetchUnbilledOrders();
    fetchA8Balance();
  }, []);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0
    }).format(amount || 0);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  };

  const filteredVendors = useMemo(() => {
    if (!ordersData?.vendors) return [];
    return Object.entries(ordersData.vendors).filter(([vId, vendorData]) => {
      const v = vendorData.vendor;
      const search = orderSearchTerm.toLowerCase().trim();
      const matchesSearch =
        !search ||
        v?.name?.toLowerCase().includes(search) ||
        v?.business_name?.toLowerCase().includes(search) ||
        String(v?.fromNumber || '').includes(search) ||
        String(v?.number || '').includes(search);

      const matchesType = v?.v_type === orderFilter;
      return matchesSearch && matchesType;
    });
  }, [ordersData, orderSearchTerm, orderFilter]);

  const options = [
    { title: "ADD PRODUCT", icon: <ClipboardList size={20} />, value: "add",role:["admin"] },
    { title: "SALE ORDER", icon: <Zap size={20} />, value: "order/p/Customer",role:["admin","executive"] },
    { title: "PURCAHSE ORDER", icon: <Zap size={20} />, value: "order/p/Vendor",role:["admin"] },
    { title: "ORDERS", icon: <Flame size={20} />, value: "unbilled_orders",role:["admin","executive"] },
    { title: "PRODUCTS", icon: <Package size={20} />, value: "products",role:["admin","executive"] },
    { title: "add User", icon: <Users size={20} />, value: "add_user" ,role:["admin"] },
    { title: "Customer Reciept", icon: <Users size={20} />, value: "users/Customer" ,role:["admin"] },
    { title: "VENDORS Payment", icon: <Users size={20} />, value: "users/Vendor" ,role:["admin"] },
    { title: "INVOICES", icon: <FileText size={20} />, value: "bills" ,role:["admin","executive"] },
    { title: "Accounting", icon: <BookOpen size={20} />, value: "accounting", role:["admin"] },
    { title: "Contra Transfer", icon: <ArrowLeftRight size={20} />, action: "contra", role:["admin"] },
    { title: "Employee", icon: <BookOpen size={20} />, value: "employee", role:["admin"] },
    { title: "Salary", icon: <BookOpen size={20} />, value: "salary", role:["admin"] },
    { title: "Personal Ledger", icon: <BookOpen size={20} />, value: "employeeledger", role:["admin","executive"] }
  ];

  const renderContent = () => {
    if (currentPage === "home") {
      return (
        <div className="max-w-4xl mx-auto p-4 md:p-8">
          <header className="mb-8 text-center">
            <h1 className="text-2xl font-bold text-gray-800 tracking-tight">Poultry Dashboard</h1>
            <p className="text-sm text-gray-500">Manage your flock, orders, and ledgers</p>
          </header>

          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {options.filter(item => item.role.includes(user?.role)).map((item, index) => (
              <button
                key={index}
                onClick={() => item.action === "contra" ? setIsContraOpen(true) : navigate(item.value)}
                className="group flex flex-col items-center justify-center p-4 bg-white rounded-2xl shadow-sm border border-transparent hover:border-orange-500 hover:shadow-md transition-all duration-200 active:scale-95"
              >
                <div className="w-12 h-12 flex items-center justify-center rounded-full bg-orange-50 text-orange-700 group-hover:bg-orange-600 group-hover:text-white transition-colors duration-200 mb-3">
                  {item.icon}
                </div>
                <span className="text-xs font-semibold text-gray-600 group-hover:text-orange-700 text-center uppercase tracking-tighter leading-tight">
                  {item.title}
                </span>
              </button>
            ))}
          </div>

          {/* HDFC SmartHub Contra Settlement Quick Card */}
          {user?.role === "admin" && (
            <div className="mt-6 bg-gradient-to-r from-teal-700 via-[#249CA2] to-emerald-600 rounded-2xl shadow-md p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="bg-white/20 backdrop-blur-xs p-3 rounded-xl shrink-0 border border-white/20">
                  <Landmark size={22} className="text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                      HDFC SmartHub Vyapar
                    </h3>
                    <button
                      type="button"
                      onClick={fetchA8Balance}
                      disabled={loadingA8}
                      className="p-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors cursor-pointer shrink-0"
                      title="Refresh Balance"
                    >
                      <RefreshCw size={13} className={loadingA8 ? "animate-spin" : ""} />
                    </button>
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5 flex-wrap">
                    <span className="text-[11px] uppercase tracking-wider text-teal-100 font-semibold">
                      Closing Balance:
                    </span>
                    <span className="text-lg sm:text-xl font-black text-white tracking-tight">
                      {loadingA8 && a8Balance === null
                        ? "Loading..."
                        : `₹${Number(a8Balance || 0).toLocaleString("en-IN", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsContraOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white text-teal-900 hover:bg-teal-50 text-xs font-extrabold rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <ArrowLeftRight size={15} className="text-[#249CA2]" />
                <span>Transfer to HDFC Bank & Expense</span>
              </button>
            </div>
          )}

          {/* Pending Orders Section on Dashboard (Ultra-Compact, Details Always Visible) */}
          <div className="mt-8 bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
            {/* Header Toolbar (Compact) */}
            <div className="px-3.5 py-2.5 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-gray-50/80">
              <div className="flex items-center gap-2">
                <div className="bg-[#249CA2] p-1.5 rounded-md text-white shadow-2xs">
                  <Receipt size={16} />
                </div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-gray-800">Pending Orders</h2>
                  <span className="bg-orange-100 text-orange-700 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                    {ordersData?.total_unbilled_orders || 0}
                  </span>
                </div>
              </div>

              {/* Compact Filters & Search */}
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                {/* Sale / Purchase Tabs */}
                <div className="flex p-0.5 bg-gray-200/70 rounded-md">
                  <button
                    onClick={() => setOrderFilter("Customer")}
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-all ${
                      orderFilter === "Customer"
                        ? "bg-white text-orange-600 shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Sale
                  </button>
                  <button
                    onClick={() => setOrderFilter("Vendor")}
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-all ${
                      orderFilter === "Vendor"
                        ? "bg-white text-orange-600 shadow-2xs"
                        : "text-gray-600 hover:text-gray-900"
                    }`}
                  >
                    Purchase
                  </button>
                </div>

                {/* Compact Search */}
                <div className="relative w-36 sm:w-44">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" size={12} />
                  <input
                    type="text"
                    placeholder="Search name, phone..."
                    className="w-full bg-white border border-gray-200 rounded-md pl-6 pr-6 py-1 text-xs focus:ring-1 focus:ring-[#249CA2] outline-none transition-all placeholder:text-gray-400 font-medium"
                    value={orderSearchTerm}
                    onChange={(e) => setOrderSearchTerm(e.target.value)}
                  />
                  {orderSearchTerm && (
                    <button
                      onClick={() => setOrderSearchTerm('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Refresh */}
                <button
                  onClick={fetchUnbilledOrders}
                  disabled={loadingOrders}
                  className="p-1 bg-white border border-gray-200 rounded-md text-gray-600 hover:bg-gray-100 transition-colors"
                  title="Refresh orders"
                >
                  <RefreshCw size={13} className={loadingOrders ? "animate-spin" : ""} />
                </button>
              </div>
            </div>

            {/* Scrollable Order List Container (Ultra-Compact with Details Always in Front) */}
            <div className="p-2 max-h-[380px] overflow-y-auto space-y-1.5">
              {filteredVendors.length > 0 ? (
                filteredVendors.map(([vId, vendorData]) => (
                  <div
                    key={vId}
                    className="bg-white border border-gray-200 rounded-lg p-2.5 hover:border-[#249CA2]/70 transition-all flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-2xs"
                  >
                    {/* Left: Customer Info */}
                    <div className="min-w-[160px] shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-gray-900 text-xs truncate max-w-[130px]">
                          {vendorData.vendor?.name}
                        </span>
                        {vendorData.vendor?.business_name && (
                          <span className="text-[10px] text-gray-400 truncate max-w-[90px]">
                            ({vendorData.vendor.business_name})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500 font-mono flex items-center gap-2 mt-0.5">
                        <span>{vendorData.vendor?.fromNumber || vendorData.vendor?.number || "-"}</span>
                        <span className="text-gray-300">•</span>
                        <span className="text-red-600 font-bold">Bal: ₹{vendorData.vendor?.balance || 0}</span>
                      </div>
                    </div>

                    {/* Middle: Order Items Directly Visible in Front */}
                    <div className="flex-1 flex flex-wrap items-center gap-1.5 py-0.5">
                      {vendorData.orders?.map((order) => (
                        <div key={order.id} className="flex flex-wrap items-center gap-1 bg-slate-50 border border-slate-100 rounded px-2 py-0.5">
                          <span className="text-[10px] text-gray-400 font-mono">
                            {formatDate(order.created_at)}:
                          </span>
                          {order.items?.map((item, idx) => {
                            const qty = item.unit === "Kg" ? item.quantity : (Number(item.pieces) > 0 ? item.pieces : item.quantity);
                            return (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-800 bg-white border border-gray-200 px-1.5 py-0.5 rounded shadow-2xs"
                              >
                                <span>{item.name}</span>
                                <span className="font-black text-[#249CA2]">
                                  {qty} {item.unit}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      ))}
                    </div>

                    {/* Right: Generate Bill Button */}
                    <div className="shrink-0 self-end md:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBillingData(vendorData);
                          setIsBillingOpen(true);
                        }}
                        className="bg-[#249CA2] text-white hover:bg-[#1a7f84] active:scale-95 px-3 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider flex items-center gap-1 transition-all shadow-xs cursor-pointer"
                        title="Generate bill for this customer"
                      >
                        <FileText size={13} />
                        <span>Generate Bill</span>
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center text-gray-400">
                  <Receipt size={24} className="mx-auto text-gray-300 mb-1" />
                  <p className="text-xs font-bold text-gray-600">No Pending Orders</p>
                  <p className="text-[11px] text-gray-400">All orders are currently settled or none match search.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="p-8">
        <button 
          onClick={() => setCurrentPage("home")}
          className="flex items-center text-sm font-medium text-orange-600 hover:text-orange-700 mb-6"
        >
          <HomeIcon size={16} className="mr-2" />
          Back to Dashboard
        </button>
        <div className="bg-white p-12 rounded-3xl border border-dashed border-gray-300 flex flex-col items-center justify-center text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-gray-400 mb-4">
            <ChevronRight size={32} />
          </div>
          <h2 className="text-xl font-bold text-gray-800 uppercase tracking-widest">{currentPage.replace('_', ' ')}</h2>
          <p className="text-gray-500 mt-2">This module for NPH is currently under development.</p>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans antialiased text-sm">
      <nav className="bg-white border-b border-gray-200 px-4 py-3 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-orange-600 rounded-lg flex items-center justify-center text-white font-black">
              <Bird size={20} />
            </div>
            <span className="font-bold text-gray-900 tracking-tight">New Poultry Hub</span>
          </div>
          <div onClick={()=>navigate('/login')} className="flex items-center gap-3 text-xs font-bold text-orange-700">
            Logout
            {/* <div className="w-8 h-8 rounded-full bg-gray-200 border border-gray-300" /> */}
              <LogOut size={20} />

          </div>
        </div>
      </nav>
      
      <main>
        {isBillingOpen && (
          <BillingPopup 
            data={selectedBillingData} 
            onClose={() => {
              setIsBillingOpen(false);
              fetchUnbilledOrders();
            }} 
          />
        )}
        <ContraVoucherModal
          isOpen={isContraOpen}
          onClose={() => setIsContraOpen(false)}
          initialBalance={a8Balance}
          onSuccess={fetchA8Balance}
        />
        {renderContent()}
      </main>
    </div>
  );
};

export default Home;