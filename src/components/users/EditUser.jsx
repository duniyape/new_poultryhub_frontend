import React, { useState, useEffect } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import useApi from "../../api/useApi";
import { ref, get } from "firebase/database";
import { db } from "../../firebase/Database";
import Swal from "sweetalert2";
import { 
  ArrowLeft, 
  Lock, 
  Save, 
  Search, 
  User, 
  Building2, 
  Phone, 
  Mail, 
  MapPin, 
  FileText, 
  IndianRupee,
  RefreshCw,
  ExternalLink
} from "lucide-react";

const EditUser = () => {
  const { id, vendorId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { postData, getData } = useApi();

  const currentId = id || vendorId || "";

  // State for search/switch vendor
  const [searchId, setSearchId] = useState(currentId);
  const [allUsersList, setAllUsersList] = useState([]);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    vendor_id: "",
    v_type: "Customer",
    name: "",
    business_name: "",
    number: "",
    email: "",
    gst: "",
    balance: 0,
    state: "",
    city: "",
    address: "",
    from_number: "919131037870",
    fromNumber: "",
    timestamp: null,
  });

  const [initialData, setInitialData] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fetchError, setFetchError] = useState("");

  const regex = {
    phone: /^(\+91|91)?[6-9]\d{9}$/,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    gst: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  };

  // Populate from existing vendor object
  const populateForm = (data, vid) => {
    const rawBalance = data.balance !== undefined && data.balance !== null ? data.balance : 0;
    const initialObj = {
      vendor_id: data.vendor_id || vid || "",
      v_type: data.v_type || "Customer",
      name: data.name || data.shop || "",
      business_name: data.business_name || data.owner || "",
      number: data.number || data.contact || "",
      email: data.email || "",
      gst: data.gst || "",
      balance: rawBalance,
      state: data.state || "",
      city: data.city || "",
      address: data.address || "",
      from_number: data.from_number || data.fromNumber || "919131037870",
      fromNumber: data.fromNumber || "",
      timestamp: data.timestamp || null,
    };
    setFormData(initialObj);
    setInitialData(initialObj);
    setFetchError("");
  };

  // Fetch vendor data from API or Firebase RTDB fallback
  const fetchVendorDetails = async (targetId) => {
    if (!targetId || !targetId.trim()) return;
    setLoading(true);
    setFetchError("");
    const cleanId = targetId.trim();

    try {
      let vendorRecord = null;

      // 1. Try backend API: /get_vendor/<id>
      try {
        let res = await getData(`/get_vendor/${cleanId}`);
        if (!res) {
          res = await getData(`/get_vendor/${cleanId.toLowerCase()}`);
        }
        if (res && typeof res === "object" && (res.name || res.business_name || res.vendor_id)) {
          vendorRecord = res;
        }
      } catch (apiErr) {
        console.warn("API /get_vendor check failed, checking Firebase RTDB directly...", apiErr);
      }

      // 2. Fallback directly to Firebase RTDB: /vendor/<id>
      if (!vendorRecord) {
        try {
          let snap = await get(ref(db, `vendor/${cleanId}`));
          if (!snap.exists()) {
            snap = await get(ref(db, `vendor/${cleanId.toLowerCase()}`));
          }
          if (!snap.exists()) {
            snap = await get(ref(db, `vendor/${cleanId.toUpperCase()}`));
          }
          if (snap.exists()) {
            vendorRecord = snap.val();
          }
        } catch (dbErr) {
          console.warn("Firebase RTDB fetch error:", dbErr);
        }
      }

      if (vendorRecord && typeof vendorRecord === "object") {
        populateForm(vendorRecord, cleanId);
      } else {
        setFetchError(`Vendor/Customer with ID "${cleanId}" not found in database.`);
      }
    } catch (err) {
      console.error("❌ Failed to load vendor details:", err);
      setFetchError("Failed to load details. Please check the ID or network connection.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch list of all vendors for easy searching / selector
  useEffect(() => {
    const loadAllVendors = async () => {
      try {
        const res = await getData("/users");
        const list = res && typeof res === "object" ? Object.values(res) : res;
        if (Array.isArray(list)) {
          setAllUsersList(list);
        }
      } catch (err) {
        console.warn("Could not preload users list:", err);
      }
    };
    loadAllVendors();
  }, []);

  // Initial load
  useEffect(() => {
    // If state was passed via React Router navigation
    if (location.state?.vendor) {
      populateForm(location.state.vendor, currentId || location.state.vendor.vendor_id);
    } else if (currentId) {
      setSearchId(currentId);
      fetchVendorDetails(currentId);
    }
  }, [currentId]);

  // Validation function
  const validate = () => {
    let newErrors = {};

    if (!formData.name?.toString().trim()) {
      newErrors.name = "Shop / Firm name is required";
    }

    if (!formData.business_name?.toString().trim()) {
      newErrors.business_name = "Owner / Full name is required";
    }

    const cleanNumber = formData.number?.toString().trim().replace(/[\s-]/g, "");
    if (!cleanNumber) {
      newErrors.number = "Contact phone number is required";
    } else if (!regex.phone.test(cleanNumber)) {
      newErrors.number = "Enter valid 10-digit phone number (e.g. 8959690512)";
    }

    if (formData.email?.toString().trim() && !regex.email.test(formData.email.trim())) {
      newErrors.email = "Enter a valid email address";
    }

    if (formData.gst?.toString().trim() && !regex.gst.test(formData.gst.trim().toUpperCase())) {
      newErrors.gst = "Invalid GST format (e.g. 24AAAGM0289C1ZP)";
    }

    if (formData.balance !== "" && isNaN(Number(formData.balance))) {
      newErrors.balance = "Balance must be a valid number (e.g. -97 or 1500)";
    }

    if (!formData.state?.toString().trim()) {
      newErrors.state = "State is required";
    }

    if (!formData.city?.toString().trim()) {
      newErrors.city = "City is required";
    }

    if (!formData.address?.toString().trim()) {
      newErrors.address = "Address is required";
    }

    if (!formData.from_number?.toString().trim()) {
      newErrors.from_number = "Sender / WhatsApp number is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Form submission using the Flask endpoint: POST /admin/vendors/<vendor_id>
  const handleSubmit = async (e) => {
    e.preventDefault();

    const targetVendorId = formData.vendor_id || currentId || searchId;
    if (!targetVendorId) {
      Swal.fire({
        icon: "error",
        title: "Vendor ID Missing",
        text: "Please provide a valid Vendor / Customer ID to update.",
      });
      return;
    }

    if (!validate()) {
      Swal.fire({
        icon: "warning",
        title: "Validation Error",
        text: "Please fill all required fields correctly before saving.",
      });
      return;
    }

    // Prepare payload. Notice: vendor_id, id, timestamp, fromNumber are protected by backend,
    // so we send the updated values for all editable fields.
    const payload = {
      v_type: formData.v_type,
      name: formData.name.trim(),
      business_name: formData.business_name.trim(),
      number: formData.number.trim(),
      email: formData.email.trim(),
      gst: formData.gst.trim().toUpperCase(),
      balance: formData.balance === "" ? 0 : Number(formData.balance),
      state: formData.state.trim(),
      city: formData.city.trim(),
      address: formData.address.trim(),
      from_number: formData.from_number.trim(),
    };

    setSubmitting(true);
    try {
      // API call: POST /admin/vendors/<vendor_id>
      const response = await postData(`/admin/vendors/${targetVendorId}`, payload);
      console.log("✅ Vendor updated successfully:", response);

      Swal.fire({
        icon: "success",
        title: "Updated Successfully!",
        text: response?.message || `${formData.v_type} details have been saved to Firebase.`,
        showCancelButton: true,
        confirmButtonText: "View Profile",
        cancelButtonText: "Keep Editing",
        confirmButtonColor: "#4f46e5",
        cancelButtonColor: "#6b7280",
      }).then((result) => {
        if (result.isConfirmed) {
          navigate(`/profile/${targetVendorId}`);
        } else {
          // Re-fetch to confirm latest state
          fetchVendorDetails(targetVendorId);
        }
      });
    } catch (err) {
      console.error("❌ Error updating vendor:", err);
      const serverMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to update vendor. Please try again.";

      Swal.fire({
        icon: "error",
        title: "Update Failed",
        text: serverMsg,
        confirmButtonColor: "#ef4444",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (searchId.trim()) {
      navigate(`/edit/${searchId.trim()}`, { replace: true });
      fetchVendorDetails(searchId.trim());
    }
  };

  const selectUserFromList = (user) => {
    const vid = user.vendor_id || user.id;
    if (vid) {
      setSearchId(vid);
      setShowSearchDropdown(false);
      navigate(`/edit/${vid}`, { replace: true });
      fetchVendorDetails(vid);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        background: "linear-gradient(to bottom right, #a5b4fc, #fbcfe8)",
        backgroundAttachment: "fixed",
        padding: "20px 10px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          width: "100%",
        }}
      >
        <div
          style={{
            background: "#fff",
            borderRadius: "16px",
            boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
            padding: "20px",
            width: "100%",
            maxWidth: "650px",
          }}
        >
          {/* Header */}
          <div
            className="border-b border-b-stone-200 pb-3 mb-4 flex items-center justify-between"
          >
            <div
              className="flex items-center gap-3 cursor-pointer group"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
            >
              <div className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center group-hover:bg-indigo-50 transition">
                <ArrowLeft size={18} className="text-gray-700 group-hover:text-indigo-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-800 leading-tight">
                  Edit {formData.v_type || "User"}
                </h2>
                <p className="text-xs text-gray-500">
                  Update customer or vendor details in Firebase
                </p>
              </div>
            </div>

            {formData.vendor_id && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  <Lock size={12} /> ID: {formData.vendor_id}
                </span>
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${formData.vendor_id}`)}
                  className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-600 hover:bg-gray-100 transition"
                  title="View Profile"
                >
                  <ExternalLink size={16} />
                </button>
              </div>
            )}
          </div>

          {/* Search / Switch Vendor Bar */}
          <div className="mb-4 p-3 bg-gray-50 rounded-xl border border-gray-200">
            <form onSubmit={handleManualSearch} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Enter or search Vendor ID (e.g. g)..."
                  value={searchId}
                  onChange={(e) => setSearchId(e.target.value)}
                  onFocus={() => setShowSearchDropdown(true)}
                  className="w-full pl-9 pr-3 py-2 bg-white rounded-lg border border-gray-300 text-xs focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                  {loading ? "Loading..." : "Load Data"}
                </button>
              </div>
            </form>

            {/* Quick selector dropdown */}
            {showSearchDropdown && allUsersList.length > 0 && (
              <div className="mt-2 bg-white rounded-lg border border-gray-200 shadow-lg max-h-48 overflow-y-auto z-10">
                <div className="p-2 text-[11px] font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 flex justify-between items-center">
                  <span>Select from database ({allUsersList.length})</span>
                  <button
                    type="button"
                    onClick={() => setShowSearchDropdown(false)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    Close ✕
                  </button>
                </div>
                {allUsersList
                  .filter((u) => {
                    const q = searchId.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      u.name?.toLowerCase().includes(q) ||
                      u.business_name?.toLowerCase().includes(q) ||
                      u.vendor_id?.toLowerCase().includes(q) ||
                      u.number?.includes(q)
                    );
                  })
                  .slice(0, 15)
                  .map((u, idx) => (
                    <div
                      key={idx}
                      onClick={() => selectUserFromList(u)}
                      className="px-3 py-2 text-xs hover:bg-indigo-50 cursor-pointer flex items-center justify-between border-b border-gray-50 last:border-b-0"
                    >
                      <div>
                        <span className="font-semibold text-gray-800">{u.name || "Unnamed"}</span>
                        <span className="text-gray-500 ml-2">({u.business_name || "Owner"})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 font-mono text-gray-600">
                          {u.vendor_id || u.id}
                        </span>
                        <span className="text-[10px] font-semibold text-indigo-600">
                          {u.v_type || "Customer"}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Fetch Error Display */}
          {fetchError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-center justify-between">
              <span>⚠️ {fetchError}</span>
              <button
                type="button"
                onClick={() => fetchVendorDetails(searchId)}
                className="underline font-semibold ml-2 hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {/* Loading Indicator */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-gray-500">
              <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-medium">Loading vendor/customer record...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {/* Form Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "12px",
                }}
              >
                {/* 1. Vendor ID (READ-ONLY / PROTECTED) */}
                <div style={{ gridColumn: "1 / span 2" }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "600",
                    }}
                  >
                    <span className="flex items-center gap-1.5">
                      <Lock size={13} className="text-amber-600" />
                      Vendor ID (Immutable Key)
                    </span>
                    <span className="text-[11px] text-red-500 font-medium">
                      Cannot be edited
                    </span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={formData.vendor_id}
                      disabled
                      readOnly
                      placeholder="Vendor ID"
                      style={{
                        width: "100%",
                        padding: "9px 36px 9px 12px",
                        borderRadius: "8px",
                        border: "1px solid #d1d5db",
                        backgroundColor: "#f3f4f6",
                        color: "#4b5563",
                        fontSize: "13px",
                        fontWeight: "700",
                        fontFamily: "monospace",
                        cursor: "not-allowed",
                        boxSizing: "border-box",
                      }}
                    />
                    <Lock
                      size={15}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    🔒 The unique identifier ({formData.vendor_id || "N/A"}) is locked to preserve ledger and invoice relations.
                  </p>
                </div>

                {/* 2. Type Selector (Customer / Vendor) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Select Type <span style={{ color: "red" }}>*</span>
                  </label>
                  <select
                    value={formData.v_type}
                    onChange={(e) => setFormData({ ...formData, v_type: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: "1px solid #d1d5db",
                      fontSize: "13px",
                      backgroundColor: "#fff",
                      fontWeight: "600",
                      boxSizing: "border-box",
                    }}
                  >
                    <option value="Customer">Customer</option>
                    <option value="Vendor">Vendor</option>
                  </select>
                </div>

                {/* 3. Balance (₹) */}
                <div>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    <span>Current Balance (₹) <span style={{ color: "red" }}>*</span></span>
                    {formData.balance !== "" && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                          Number(formData.balance) < 0
                            ? "bg-amber-100 text-amber-800"
                            : Number(formData.balance) > 0
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {Number(formData.balance) < 0 ? "Cr (Payable)" : Number(formData.balance) > 0 ? "Dr (Receivable)" : "Settled"}
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={formData.balance}
                    onChange={(e) => setFormData({ ...formData, balance: e.target.value })}
                    placeholder="0"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.balance ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      fontWeight: "600",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.balance && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.balance}</p>
                  )}
                </div>

                {/* 4. Shop / Business Name (name) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Shop / Firm Name <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Royal Poultry Farm"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.name ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.name && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.name}</p>
                  )}
                </div>

                {/* 5. Owner / Full Name (business_name) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Owner / Contact Person <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.business_name}
                    onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                    placeholder="e.g. Rajesh Kumar"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.business_name ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.business_name && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.business_name}</p>
                  )}
                </div>

                {/* 6. Phone Number (number) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Contact Phone Number <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="tel"
                    value={formData.number}
                    onChange={(e) => setFormData({ ...formData, number: e.target.value })}
                    placeholder="10-digit number"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.number ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.number && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.number}</p>
                  )}
                </div>

                {/* 7. WhatsApp / From Number (from_number) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    From / WhatsApp No. <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.from_number}
                    onChange={(e) => setFormData({ ...formData, from_number: e.target.value })}
                    placeholder="e.g. 919131037870"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.from_number ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.from_number && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.from_number}</p>
                  )}
                </div>

                {/* 8. Email (email) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="name@example.com"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.email ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.email && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.email}</p>
                  )}
                </div>

                {/* 9. GST Number (gst) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    GST Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.gst}
                    onChange={(e) =>
                      setFormData({ ...formData, gst: e.target.value.toUpperCase() })
                    }
                    placeholder="24AAAGM0289C1ZP"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.gst ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      textTransform: "uppercase",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.gst && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.gst}</p>
                  )}
                </div>

                {/* 10. City (city) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    City <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    placeholder="e.g. Bhopal"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.city ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.city && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.city}</p>
                  )}
                </div>

                {/* 11. State (state) */}
                <div>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    State <span style={{ color: "red" }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.state}
                    onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                    placeholder="e.g. Madhya Pradesh"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.state ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.state && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.state}</p>
                  )}
                </div>

                {/* 12. Address (address) - Spans 2 columns */}
                <div style={{ gridColumn: "1 / span 2" }}>
                  <label
                    style={{
                      display: "block",
                      marginBottom: "4px",
                      fontSize: "13px",
                      color: "#374151",
                      fontWeight: "500",
                    }}
                  >
                    Full Address <span style={{ color: "red" }}>*</span>
                  </label>
                  <textarea
                    rows={2}
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="Enter complete postal address"
                    style={{
                      width: "100%",
                      padding: "9px 12px",
                      borderRadius: "8px",
                      border: errors.address ? "1px solid #ef4444" : "1px solid #d1d5db",
                      fontSize: "13px",
                      resize: "vertical",
                      boxSizing: "border-box",
                    }}
                  />
                  {errors.address && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.address}</p>
                  )}
                </div>

                {/* Action Buttons */}
                <div style={{ gridColumn: "1 / span 2", marginTop: "10px" }} className="flex gap-3">
                  <button
                    type="submit"
                    disabled={submitting || !formData.vendor_id}
                    style={{
                      flex: 1,
                      padding: "12px",
                      borderRadius: "10px",
                      backgroundColor: "#4f46e5",
                      color: "#fff",
                      fontSize: "15px",
                      fontWeight: "600",
                      border: "none",
                      cursor: submitting || !formData.vendor_id ? "not-allowed" : "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "8px",
                      opacity: submitting || !formData.vendor_id ? 0.7 : 1,
                      transition: "background 0.2s",
                    }}
                  >
                    <Save size={18} />
                    {submitting ? "Updating Firebase..." : `Save Changes (${formData.v_type})`}
                  </button>

                  <button
                    type="button"
                    onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
                    style={{
                      padding: "12px 20px",
                      borderRadius: "10px",
                      backgroundColor: "#f3f4f6",
                      color: "#374151",
                      fontSize: "15px",
                      fontWeight: "600",
                      border: "1px solid #d1d5db",
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Footer note */}
          <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-[11px] text-gray-500">
            <span>PoultryHub Database • Node /vendor/{formData.vendor_id || ":id"}</span>
            <span className="text-indigo-600 font-semibold">API: POST /admin/vendors/{formData.vendor_id || ":id"}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EditUser;

