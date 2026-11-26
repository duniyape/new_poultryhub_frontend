import React, { useState, useEffect, useMemo, useRef } from "react";
import { ref, get, push, set, update, getDatabase, query, orderByChild, equalTo } from "firebase/database";
import moment from "moment";
import { useParams } from "react-router-dom";
import Swal from "sweetalert2";
import axios from "axios";
// Assuming Denomination is in a reachable path
// import Denomination from "./Denomination"; 
import { 
    Download, 
    Calendar, 
    X, 
    FileText, 
    Printer, 
    Eye, 
    Receipt, 
    CreditCard, 
    ArrowDownRight, 
    ArrowUpRight, 
    Package, 
    Clock, 
    Layers, 
    CheckCircle2, 
    User,
    ChevronRight,
    Info
} from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { pdf } from '@react-pdf/renderer';
import Invoice from '../Invoice/Invoice';
import useApi from "../../api/useApi";

import { useLoader } from "../../context/LoaderContext";
const phoneNumberId = 670517682822062
const accessToken = 'EAA6rtuUkSgIBOw1ZBKc0daGfX8SSbt86QetCckUtCodtMy2ZA44d9e0nrEUhZAsxaroHpX1217ROdLpkDRD1RwKa0VWMzgy5eMfIBv4WN1CYhXnAfXx7psCzgZB2xJkEZABscWDYYsKRwBHXMnfBdT905ZCLklGOnXS8tCaqsDGpoK7s5XlkOxgh4udFz67qw5aQZDZD'


// NOTE: WhatsApp API keys are omitted for security
const database = getDatabase();
const API_BASE_URL = (import.meta.env.VITE_API_URL || "https://apipoultry.duniyape.in").trim();

const Customer_payment = ({ data, customerId: propCustomerId, reload }) => {
    // Determine IDs: propCustomerId for dashboard, useParams for standalone
    const { id: paramId } = useParams();
    const customerId = propCustomerId || paramId;

    // State management
    const [customerData, setCustomerData] = useState(data || null);
    const [loading, setLoading] = useState(false);
    const [transactions, setTransactions] = useState([]);
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const { showLoader, hideLoader } = useLoader();
    const { getData } = useApi();
    const [allBills, setAllBills] = useState({});
    const [selectedTx, setSelectedTx] = useState(null);
    const [selectedBill, setSelectedBill] = useState(null);
    const [loadingBill, setLoadingBill] = useState(false);
    const tableRef = useRef(null);
    const [formData, setFormData] = useState({
        amount: '',
        mode: '',
        reference: '',
        date: moment().format('YYYY-MM-DD'),
        Cq_date: moment().format('YYYY-MM-DD'),
    });

    useEffect(() => {
        (async () => {
            try {
                const res = await getData('/get_bills');
                if (res) {
                    setAllBills(res);
                }
            } catch (err) {
                console.error("Error loading bills in Customer_payment:", err);
            }
        })();
    }, []);

    useEffect(() => {
        if (data && Object.keys(data).length > 0) {
            setCustomerData(data);
        }
    }, [data]);

    const cType = customerData?.type || data?.type || "Customer";
    const ledgerCode = cType === "Customer" ? "A7" : "A6";

    // --- Data Fetching Logic ---

    const calculateLedgerWithDateRangeAndCustomer = async (ledgerId, cId = customerId) => {
        console.log(ledgerId)
        if (!cId) return;
        showLoader();
        try {
            const ledgerRef = query(ref(database, "ledger"), orderByChild("vendor_id"), equalTo(cId));
            const snapshot = await get(ledgerRef);
            if (!snapshot.exists()) return null;

            const entries = Object.values(snapshot.val());
            const startDate = new Date('2025-05-01');
            const endDate = new Date();
            endDate.setFullYear(endDate.getFullYear() + 1);

            let opening_balance = 0;
            let running_balance = 0;
            let currentTransactions = [];
            let table_rows = [];

            for (let entry of entries) {
                const entryVendor = (entry.vendor_id || entry.customer_id || '').toLowerCase();
                if (entryVendor !== cId.toLowerCase()) continue;

                let entryDate = entry.date ? new Date(entry.date) : null;
                if (!entryDate) continue;

                // DR (debit: sale/expense)
                for (let dr of entry?.dr || []) {
                    if (dr.ledger === ledgerId) {
                        let amt = parseFloat(dr.amt || 0);
                        if (entryDate < startDate) {
                            opening_balance += amt;
                        } else if (entryDate >= startDate && entryDate <= endDate) {
                            currentTransactions.push({
                                date: entryDate,
                                particular: dr.particular || "other",
                                dr_amt: amt,
                                cr_amt: 0,
                                rawEntry: entry,
                                invoice_no: entry.invoice_no,
                                narration: entry.narration,
                                voucher_type: entry.voucher_type,
                                voucher_mode: entry.voucher_mode,
                                mode: entry.mode,
                                reference: entry.reference,
                                type: entry.type
                            });
                        }
                    }
                }

                // CR (credit: payment/advance)
                for (let cr of entry?.cr || []) {
                    if (cr.ledger === ledgerId) {
                        let amt = parseFloat(cr.amt || 0);
                        if (entryDate < startDate) {
                            opening_balance -= amt;
                        } else if (entryDate >= startDate && entryDate <= endDate) {
                            currentTransactions.push({
                                date: entryDate,
                                particular: cr.particular || "other",
                                dr_amt: 0,
                                cr_amt: amt,
                                rawEntry: entry,
                                invoice_no: entry.invoice_no,
                                narration: entry.narration,
                                voucher_type: entry.voucher_type,
                                voucher_mode: entry.voucher_mode,
                                mode: entry.mode,
                                reference: entry.reference,
                                type: entry.type
                            });
                        }
                    }
                }
            }

            currentTransactions.sort((a, b) => a.date - b.date);

            table_rows.push({
                date: moment(startDate).format("YYYY-MM-DD"),
                particular: "Opening Balance",
                dr_amt: opening_balance > 0 ? opening_balance.toFixed(2) : 0,
                cr_amt: opening_balance < 0 ? Math.abs(opening_balance).toFixed(2) : 0,
                balance: opening_balance,
                isBalance: true
            });

            running_balance = opening_balance;
            for (let tx of currentTransactions) {
                if (tx.dr_amt === 0 && tx.cr_amt === 0) continue;
                running_balance += tx.dr_amt;
                running_balance -= tx.cr_amt;

                table_rows.push({
                    date: moment(tx.date).format("YYYY-MM-DD"),
                    fullDate: tx.date,
                    particular: tx.particular,
                    dr_amt: tx.dr_amt.toFixed(2),
                    cr_amt: tx.cr_amt.toFixed(2),
                    balance: running_balance,
                    rawEntry: tx.rawEntry,
                    invoice_no: tx.invoice_no,
                    narration: tx.narration,
                    voucher_type: tx.voucher_type,
                    voucher_mode: tx.voucher_mode,
                    mode: tx.mode,
                    reference: tx.reference,
                    type: tx.type
                });
            }
            setTransactions(table_rows);
            console.log(table_rows);

        } catch (error) {
            console.error("Ledger calculation failed:", error);
            setTransactions([]);
        } finally {
            hideLoader();
        }
    };

    const handleSelectTx = async (tx) => {
        setSelectedTx(tx);
        const invoiceNo = tx.invoice_no || tx.rawEntry?.invoice_no || tx.particular?.match(/([A-Z]{2,5}\d+)/i)?.[1];
        if (invoiceNo) {
            let match = Object.values(allBills || {}).find(b => b.invoiceid === invoiceNo);
            if (match) {
                setSelectedBill(match);
            } else {
                setLoadingBill(true);
                try {
                    const res = await getData('/get_bills');
                    if (res) {
                        setAllBills(res);
                        const found = Object.values(res).find(b => b.invoiceid === invoiceNo);
                        setSelectedBill(found || null);
                    }
                } catch (e) {
                    console.error("Error fetching bill:", e);
                } finally {
                    setLoadingBill(false);
                }
            }
        } else {
            setSelectedBill(null);
        }
    };

    const handleDownloadInvoice = async (billData) => {
        const billId = billData?.invoiceid || billData?.id || billData?.key;
        if (!billId) return;
        showLoader();
        try {
            const url = `${API_BASE_URL}/get_bill/${encodeURIComponent(billId)}/pdf?download=true`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Failed to download invoice PDF: ${response.statusText}`);
            }
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            const safeId = String(billId).replace(/[\/\\:]/g, '-');
            link.download = `Invoice_${safeId}.pdf`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(blobUrl);
        } catch (error) {
            console.error('Failed to download invoice PDF from API:', error);
            Swal.fire("Error", "Could not download invoice PDF", "error");
        } finally {
            hideLoader();
        }
    };

    const handlePrintInvoice = async (billData) => {
        const billId = billData?.invoiceid || billData?.id || billData?.key;
        if (!billId) return;
        showLoader();
        try {
            const url = `${API_BASE_URL}/get_bill/${encodeURIComponent(billId)}/pdf`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Failed to print invoice PDF: ${response.statusText}`);
            }
            const blob = await response.blob();
            const blobUrl = URL.createObjectURL(blob);
            const printWindow = window.open(blobUrl, '_blank');
            if (printWindow) {
                printWindow.onload = () => {
                    printWindow.focus();
                    printWindow.print();
                };
            } else {
                const printIframe = document.createElement('iframe');
                printIframe.style.display = 'none';
                printIframe.src = blobUrl;
                document.body.appendChild(printIframe);
                printIframe.onload = () => {
                    printIframe.contentWindow?.focus();
                    printIframe.contentWindow?.print();
                };
            }
        } catch (error) {
            console.error('Failed to print PDF from API:', error);
            Swal.fire("Error", "Could not open print window", "error");
        } finally {
            hideLoader();
        }
    };

    // const handlePdfDownload = () => {
    //     if (!transactions || transactions.length === 0) return;
    //     const doc = new jsPDF();
    //     autoTable(doc, {
    //         head: [['S No', 'Date', 'Particular', 'Debit (Dr)', 'Credit (Cr)', 'Balance']],
    //         body: transactions.map((item, idx) => [
    //             idx + 1,
    //             item.date,
    //             item.particular,
    //             item.dr_amt,
    //             item.cr_amt,
    //             item.balance,
    //         ]),
    //     });
    //     doc.save(`ledger_${customerId}.pdf`);
    // };



    const filteredTransactions = useMemo(() => {
        if (!transactions || transactions.length === 0) return [];

        return transactions
            .filter((item) => {
                if (item.isBalance) {
                    if (fromDate && item.date < fromDate) return false;
                    if (toDate && item.date > toDate) return false;
                    return true;
                }
                const itemDate = item.date;
                const matchesFrom = !fromDate || itemDate >= fromDate;
                const matchesTo = !toDate || itemDate <= toDate;
                return matchesFrom && matchesTo;
            })
            .sort((a, b) => {
                // Latest date first, then previous, then older (descending)
                if (a.isBalance) return 1;
                if (b.isBalance) return -1;
                const timeA = new Date(a.date).getTime();
                const timeB = new Date(b.date).getTime();
                return timeB - timeA;
            });
    }, [transactions, fromDate, toDate]);

    const handlePdfDownload = () => {
        if (!filteredTransactions || filteredTransactions.length === 0) {
            Swal.fire("No Data", "No ledger transactions found for the selected period.", "warning");
            return;
        }

        const doc = new jsPDF();

        const pageWidth = doc.internal.pageSize.getWidth();

        // Company / Report Heading
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.text("CUSTOMER LEDGER", pageWidth / 2, 18, {
            align: "center",
        });

        // Header divider
        doc.setDrawColor(0, 128, 128);
        doc.setLineWidth(0.6);
        doc.line(14, 23, pageWidth - 14, 23);

        // Customer Details Heading
        doc.setFontSize(12);
        doc.setTextColor(0, 100, 100);
        doc.text("Customer Details", 14, 32);

        // Customer Details
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);

        const leftX = 14;
        const rightX = pageWidth / 2 + 5;

        console.log("Customer Data for PDF:", customerData);

        const leftDetails = [
            `Shop Name: ${customerData?.shop || "-"}`,
            `Owner Name: ${customerData?.owner || "-"}`,
            // `Customer ID: ${customerId || "-"}`,
            `GST No: ${customerData?.gstin || "-"}`,
        ];

        const rightDetails = [
            `Contact: ${customerData?.contact || "-"}`,
            `Account Type: ${cType || "-"}`,
            `Report Date: ${moment().format("DD-MM-YYYY")}`,
        ];

        leftDetails.forEach((text, index) => {
            doc.text(text, leftX, 41 + index * 7);
        });

        rightDetails.forEach((text, index) => {
            doc.text(text, rightX, 41 + index * 7);
        });

        // Balance Summary
        const balance = Number(customerData?.balance || 0);

        doc.setFillColor(240, 248, 255);
        doc.roundedRect(14, 64, pageWidth - 28, 14, 2, 2, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);

        const balanceText =
            balance > 0
                ? `Due: Rs. ${balance.toFixed(2)}`
                : balance < 0
                    ? `Advance: Rs. ${Math.abs(balance).toFixed(2)}`
                    : "Balance: Rs. 0.00";

        doc.text(balanceText, 18, 73);

        // Transaction Ledger Table
        autoTable(doc, {
            startY: 85,
            head: [[
                "S No",
                "Date",
                "Particular",
                "Debit (Dr)",
                "Credit (Cr)",
                "Balance",
            ]],

            body: filteredTransactions.map((item, idx) => [
                item.isBalance ? "OB" : idx + 1,
                item.date
                    ? moment(item.date).format("DD-MM-YYYY")
                    : "-",
                item.particular || "-",
                Number(item.dr_amt || 0).toFixed(2),
                Number(item.cr_amt || 0).toFixed(2),
                `${Math.abs(Number(item.balance || 0)).toFixed(2)} ${Number(item.balance || 0) > 0
                    ? "Dr"
                    : Number(item.balance || 0) < 0
                        ? "Cr"
                        : ""
                }`,
            ]),

            theme: "grid",

            headStyles: {
                fillColor: [0, 100, 100],
                textColor: 255,
                fontStyle: "bold",
                halign: "center",
            },

            styles: {
                fontSize: 8,
                cellPadding: 3,
                overflow: "linebreak",
            },

            columnStyles: {
                0: { cellWidth: 13 },
                1: { cellWidth: 25 },
                2: { cellWidth: "auto" },
                3: { halign: "right" },
                4: { halign: "right" },
                5: { halign: "right" },
            },

            margin: {
                left: 14,
                right: 14,
                bottom: 18,
            },

            didDrawPage: () => {
                const pageHeight = doc.internal.pageSize.getHeight();

                doc.setFontSize(8);
                doc.setFont("helvetica", "normal");
                doc.setTextColor(100, 100, 100);

                doc.text(
                    `Customer: ${customerData?.shop || customerId}`,
                    14,
                    pageHeight - 8
                );

                doc.text(
                    `Page ${doc.internal.getCurrentPageInfo().pageNumber}`,
                    pageWidth - 14,
                    pageHeight - 8,
                    { align: "right" }
                );
            },
        });

        // Download PDF
        doc.save(
            `ledger_${customerData?.shop || customerId}_${moment().format("YYYYMMDD")}.pdf`
        );
    };


    useEffect(() => {
        if (customerId) {
            calculateLedgerWithDateRangeAndCustomer(ledgerCode, customerId);
        }
    }, [customerId, ledgerCode]);

    // --- Logic Handlers (Retained from original) ---

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const sendInvoice = async () => {
        const number = customerData.contact || null
        const bal = customerData.balance * 1 - formData.amount * 1
        // console.log(bal<0?0:bal,formData.amount,customerData.balance<0?0:customerData.balance)
        if (!number) return
        showLoader();
        try {
            let messagePayload = {};
            // If mediaUrl is provided, send image message  
            if (formData.mode === "CHEQUE") {
                messagePayload = {
                    messaging_product: "whatsapp",
                    to: `91${number}`,
                    type: "template",
                    template: {
                        name: "cheque_payment", // Your approved template name
                        language: {
                            code: "hi"
                        },
                        components: [
                            {
                                type: "body",
                                parameters: [
                                    {
                                        type: "text",
                                        text: customerData.balance < 0 ? 0 : customerData.balance
                                    },
                                    {
                                        type: "text",
                                        text: formData.amount // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: bal < 0 ? 0 : bal // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: formData.reference || '' // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: new Date(formData.Cq_date).toLocaleDateString("en-GB") || '' // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: name // parameter 1
                                    },
                                ]
                            },

                        ]
                    }
                };
            } else {
                messagePayload = {
                    messaging_product: "whatsapp",
                    to: `91${number}`,
                    type: "template",
                    template: {
                        name: "cash_payment", // Your approved template name
                        language: {
                            code: "hi"
                        },
                        components: [
                            {
                                type: "body",
                                parameters: [
                                    {
                                        type: "text",
                                        text: customerData.balance < 0 ? 0 : customerData.balance
                                    },
                                    {
                                        type: "text",
                                        text: formData.amount // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: bal < 0 ? 0 : bal // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: formData.mode // parameter 1
                                    },
                                    {
                                        type: "text",
                                        text: name // parameter 1
                                    },
                                ]
                            },

                        ]
                    }
                };
            }
            await axios.post(
                `https://graph.facebook.com/v22.0/${phoneNumberId}/messages`,
                messagePayload,
                {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        "Content-Type": "application/json",
                    },
                }
            );
            console.log(`Message sent to ${number}`);
        } catch (error) {
            console.error(`Failed to send message to ${number}:`, error.response?.data || error.message);
        } finally {
            hideLoader();
        }
    };

    const sendmsg = async (invoiceNo, amount, date, dt, mobile, name) => {
        //   console.log("Sending WhatsApp message with data:", data);
        try {
            const PHONE_NUMBER_ID = "1392613863933350";
            const ACCESS_TOKEN = "EACH6PXeLx50BS6iTmAByAVJYsYAsdBJ4wWvemuVxEZBq3YJ2XsWAiROaIb9SOyUJEBwutJNlRq4U2HWZCRQjU0YtfIGQjZBETfOEWaokipFQGWBDJj6vT8a9cyZA639Bl0Xtf8KN7nRt3EdY7rxqZC1zMZC5doVmbqIN4NjCCf1drKAvo4wJMWzPzNPZBqNBkUH3QZDZD";

            const url = `https://graph.facebook.com/v23.0/${PHONE_NUMBER_ID}/messages`;

            const payload = {
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: "91" + mobile, // Recipient mobile number
                type: "template",
                template: {
                    name: "receipt_invoice", // Approved Utility template
                    language: {
                        code: "en"
                    },
                    components: [
                        {
                            type: "body",
                            parameters: [
                                {
                                    type: "text",
                                    text: invoiceNo || "Customer"
                                },
                                {
                                    type: "text",
                                    text: amount || "0.00"
                                },
                                {
                                    type: "text",
                                    text: parseFloat(dt) > 0 ? "Debit" : "Credit"
                                },
                                {
                                    type: "text",
                                    text: parseFloat(dt) > 0 ? dt : parseFloat(dt) * -1 || "Debit"
                                },
                                {
                                    type: "text",
                                    text: name || "Customer"
                                }
                            ]
                        }
                    ]
                }
            };

            const response = await fetch(url, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${ACCESS_TOKEN}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(JSON.stringify(result));
            }

            console.log("Message sent successfully:", result);
            return result;

        } catch (error) {
            console.log("WhatsApp message error:", error.message);
            return { success: false, error: error.message };
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!customerData || !formData.amount || parseFloat(formData.amount) <= 0) return;
        const paymentAmount = parseFloat(formData.amount);
        setLoading(true);
        showLoader();

        const ledgerRef = push(ref(database, "ledger"));
        const currentBalance = parseFloat(customerData.balance || 0);
        const voucher_mode = formData.mode === "CASH" ? "cash" : 'bank'
        let dr = [];
        let cr = [];

        let ledgerDate;
        if (formData.date) {
            const [year, month, day] = formData.date.split("-").map(Number);
            const now = new Date();
            const d = new Date(year, month - 1, day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds());
            ledgerDate = d.toISOString();
        } else {
            ledgerDate = new Date().toISOString();
        }

        const ledgerData = {
            id: ledgerRef.key,
            mode: formData.mode,
            reference: formData.reference,
            date: ledgerDate,
            cr,
            dr,
            vendor_id: customerId,
            total_amount: paymentAmount,
            voucher_type: cType === "Customer" ? 'receipt' : 'payment',
            voucher_mode,
        };
        if (cType === "Customer") {
            ledgerData['narration'] = `Payment Received from ${customerId}`
            ledgerData['cr'] = [{ ledger: ledgerCode, particular: `Payment Received`, amt: paymentAmount }]
            ledgerData['dr'] = [{ ledger: formData.mode === "CASH" ? 'A1' : formData.mode === "SMART" ? 'A8' : 'A2', particular: `Payment Received-${customerId}`, amt: paymentAmount }]
        } else {
            ledgerData['narration'] = `Payment Made to ${customerId}`
            ledgerData['dr'] = [{ ledger: ledgerCode, particular: `Payment Made`, amt: paymentAmount }]
            ledgerData['cr'] = [{ ledger: formData.mode === "CASH" ? 'A1' : formData.mode === "SMART" ? 'A8' : 'A2', particular: `Payment Made-${customerId}`, amt: paymentAmount }]
        }

        console.log(ledgerData)

        try {
            await set(ledgerRef, ledgerData);
            const updatedBalance = currentBalance - paymentAmount;
            await update(ref(database, `vendor/${customerId}`), { balance: updatedBalance });
            sendmsg(paymentAmount, new Date(ledgerDate).toLocaleDateString("en-GB"), "Debit", updatedBalance, customerData.contact, customerData?.shop || "Customer")
            // await sendInvoice(); 
            Swal.fire({
                title: "Successful!",
                text: "✅ Payment recorded and balance updated.",
                icon: "success",
                timer: 1000,
                showConfirmButton: false
            });
            // handleSearch(customerId);
            setCustomerData(prev => prev ? { ...prev, balance: updatedBalance } : prev);
            setFormData(prev => ({ ...prev, amount: '', reference: '', date: moment().format('YYYY-MM-DD') }));
            // setTotals({ totalNotes: 0, totalAmount: 0 });

            calculateLedgerWithDateRangeAndCustomer(ledgerCode, customerId);
            reload()
        } catch (err) {
            console.error('Payment submission failed:', err);
            Swal.fire({
                title: "Error!",
                text: "❌ Failed to record payment. See console for details.",
                icon: "error"
            });
        } finally {
            setLoading(false);
            hideLoader();
        }
    };


    // --- UI Rendering ---

    if (!customerId) {
        return <div className="p-4 sm:p-8 text-center text-red-500">Error: Customer ID not provided.</div>;
    }


    return (
        // Adjusting outer padding: p-2 on mobile, p-4 on small, p-6 on medium+
        <div className="max-w-4xl mx-auto p-2 sm:p-4 md:p-6 bg-gray-50 min-h-screen">
            <div className="bg-white p-4 sm:p-6 rounded-xl shadow-2xl border border-gray-200">
                <h2 className="text-xl sm:text-3xl font-bold text-center text-teal-700 mb-4 sm:mb-6 border-b pb-2 sm:pb-4">
                    💰{cType} {cType === "Customer" ? "Receipt" : "Payment"}
                </h2>

                {/* Customer Details Summary */}
                {customerData && (
                    <div className="mb-6 p-3 sm:p-5 border border-blue-200 bg-blue-50 rounded-lg shadow-md">
                        <h3 className="text-lg sm:text-xl font-semibold text-blue-800 mb-2">👤 {customerData.shop}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                            <p><strong>Owner:</strong> {customerData.owner}</p>
                            <p><strong>Contact:</strong> {customerData.contact}</p>
                            <p>
                                <strong>Net Balance: </strong>
                                <span className={`font-bold ${customerData.balance > 0 ? 'text-red-600' : (customerData.balance < 0 ? 'text-green-600' : 'text-gray-600')}`}>
                                    ₹{Math.abs(customerData.balance || 0).toFixed(2)} {customerData.balance > 0 ? 'Due' : (customerData.balance < 0 ? 'Advance' : '')}
                                </span>
                            </p>
                        </div>
                    </div>
                )}

                {/* Payment Form */}
                {customerData && (
                    <form onSubmit={handleSubmit} className="mb-8 p-3 sm:p-5 border border-gray-300 rounded-lg shadow-inner bg-gray-50">
                        <h3 className="text-lg sm:text-xl font-bold text-teal-700 mb-3 border-b pb-2">Record New {cType === "Customer" ? "Receipt" : "Payment"}</h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">


                            {/* Form Fields (Mode, Amount, Reference, Date) */}
                            {/* ... all form fields remain here, no style change needed as p-2.5 input is fine ... */}

                            {/* Payment Date */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">
                                    {cType === "Customer" ? "Receipt" : "Payment"} Date <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="date"
                                    name="date"
                                    required
                                    value={formData.date}
                                    onChange={handleChange}
                                    className="w-full p-2.5 text-sm border border-gray-300 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500 bg-white"
                                />
                            </div>

                            {/* Payment Mode */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">{cType === "Customer" ? "Receipt" : "Payment"} Mode <span className="text-red-500">*</span></label>
                                <select
                                    name="mode"
                                    required
                                    value={formData.mode}
                                    onChange={handleChange}
                                    className="w-full p-2.5 text-sm border border-gray-300 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500 bg-white"
                                >
                                    <option value="">Select</option>
                                    <option value="CASH">CASH</option>
                                    <option value="BANK">UPI / NEFT</option>
                                    <option value="SMART">HDFC Smart Hub</option>
                                </select>
                            </div>

                            {/* Amount */}
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-1">Amount Paid (₹) <span className="text-red-500">*</span></label>
                                <input
                                    type="number"
                                    name="amount"
                                    min="0.01"
                                    step="0.01"
                                    value={formData.amount}
                                    required
                                    onChange={handleChange}
                                    className="w-full p-2.5 text-sm border border-gray-300 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500"
                                />
                            </div>

                            {/* Reference / Cheque No */}
                            {formData.mode !== "CASH" && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">{formData.mode === "CHEQUE" ? 'Cheque No' : "Reference No"} <span className="text-red-500">*</span></label>
                                    <input
                                        type="text"
                                        name="reference"
                                        value={formData.reference}
                                        required
                                        onChange={handleChange}
                                        className="w-full p-2.5 text-sm border border-gray-300 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500"
                                    />
                                </div>
                            )}

                            {/* Cheque Date */}
                            {formData.mode === "CHEQUE" && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Cheque Date <span className="text-red-500">*</span></label>
                                    <input
                                        type="date"
                                        name="Cq_date"
                                        value={formData.Cq_date}
                                        required
                                        onChange={handleChange}
                                        className="w-full p-2.5 text-sm border border-gray-300 rounded-lg shadow-sm focus:ring-teal-500 focus:border-teal-500"
                                    />
                                </div>
                            )}

                            {/* Denomination (CASH only) */}
                            {/* {formData.mode === "CASH" && (
                                <div className="sm:col-span-2">
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Cash Denomination Breakdown</label>
                                    <Denomination onTotalChange={setTotals} />
                                    <p className={`mt-2 text-sm font-semibold ${formData.amount === totals.totalAmount ? 'text-green-600' : 'text-red-600'}`}>
                                        Denomination Total: ₹{totals.totalAmount.toFixed(2)} / Payment Amount: ₹{parseFloat(formData.amount || 0).toFixed(2)}
                                    </p>
                                </div>
                            )} */}
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className={`mt-4 sm:mt-6 w-full py-3 text-white font-bold rounded-lg shadow-lg transition duration-150 ${loading ? 'bg-gray-500 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700'
                                }`}
                        >
                            {loading ? "Processing..." : "✅ Submit Payment"}
                        </button>
                    </form>
                )}

                {/* Ledger Table Section */}
                {customerData && (
                    <div className="mt-6 sm:mt-8">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3 border-b border-teal-700 text-teal-700 pb-3">
                            <div className="flex items-center gap-2">
                                <h3 className="text-lg sm:text-2xl font-bold">
                                    Transaction Ledger
                                </h3>
                                <span className="text-xs bg-teal-100 text-teal-800 font-bold px-2.5 py-0.5 rounded-full">
                                    {filteredTransactions.length}
                                </span>
                            </div>

                            {/* Date Filter & PDF Toolbar */}
                            <div className="flex flex-wrap items-center gap-2">
                                {/* From Date */}
                                <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 shadow-2xs">
                                    <Calendar size={13} className="text-gray-400" />
                                    <span className="text-xs font-semibold text-gray-500">From:</span>
                                    <input
                                        type="date"
                                        value={fromDate}
                                        onChange={(e) => setFromDate(e.target.value)}
                                        className="text-xs text-gray-700 bg-transparent focus:outline-none cursor-pointer"
                                        title="From Date"
                                    />
                                </div>

                                {/* To Date */}
                                <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-300 rounded-lg px-2.5 py-1.5 shadow-2xs">
                                    <Calendar size={13} className="text-gray-400" />
                                    <span className="text-xs font-semibold text-gray-500">To:</span>
                                    <input
                                        type="date"
                                        value={toDate}
                                        onChange={(e) => setToDate(e.target.value)}
                                        className="text-xs text-gray-700 bg-transparent focus:outline-none cursor-pointer"
                                        title="To Date"
                                    />
                                </div>

                                {/* Quick Today / All Buttons */}
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const today = moment().format('YYYY-MM-DD');
                                            setFromDate(today);
                                            setToDate(today);
                                        }}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${fromDate === moment().format('YYYY-MM-DD') && toDate === moment().format('YYYY-MM-DD')
                                            ? "bg-teal-700 text-white border-teal-700 shadow-2xs"
                                            : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                                            }`}
                                        title="Show only today's transactions"
                                    >
                                        Today
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFromDate('');
                                            setToDate('');
                                        }}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${!fromDate && !toDate
                                            ? "bg-teal-700 text-white border-teal-700 shadow-2xs"
                                            : "bg-white text-gray-700 border-gray-300 hover:bg-gray-100"
                                            }`}
                                        title="Show all transactions (Latest date first)"
                                    >
                                        All
                                    </button>
                                </div>

                                {(fromDate || toDate) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setFromDate('');
                                            setToDate('');
                                        }}
                                        className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg text-xs font-semibold transition-colors"
                                        title="Clear date filter"
                                    >
                                        <X size={14} />
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handlePdfDownload}
                                    className="flex items-center gap-1.5 bg-teal-700 text-white px-3 py-1.5 rounded-lg hover:bg-teal-800 transition text-xs font-semibold shadow-2xs cursor-pointer ml-auto sm:ml-0"
                                    title="Download ledger as PDF"
                                >
                                    <Download size={14} />
                                    <span>PDF</span>
                                </button>
                            </div>
                        </div>

                        {/* Filter Summary Bar */}
                        <div className="flex items-center justify-between text-xs text-gray-500 mb-3 px-1">
                            <span>
                                Showing <span className="font-bold text-gray-800">{filteredTransactions.length}</span> transactions
                                {(fromDate || toDate) ? (
                                    <span className="ml-1 text-gray-600">
                                        (From <span className="font-semibold text-teal-700">{fromDate ? moment(fromDate).format('DD/MM/YYYY') : 'Start'}</span> to <span className="font-semibold text-teal-700">{toDate ? moment(toDate).format('DD/MM/YYYY') : 'End'}</span>)
                                    </span>
                                ) : (
                                    <span className="ml-1 text-gray-400 font-medium">(Latest date first)</span>
                                )}
                            </span>
                            {(fromDate || toDate) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setFromDate('');
                                        setToDate('');
                                    }}
                                    className="text-teal-700 hover:underline font-semibold"
                                >
                                    Clear date filter
                                </button>
                            )}
                        </div>

                        {/* Interactive Hint */}
                        <div className="bg-teal-50 border border-teal-200/80 rounded-lg p-2.5 px-3 mb-3 text-xs text-teal-900 flex items-center justify-between shadow-2xs">
                            <div className="flex items-center gap-2">
                                <Info size={15} className="text-teal-600 flex-shrink-0" />
                                <span>
                                    <strong>Interactive Ledger:</strong> Click on any transaction row or the <strong className="bg-teal-100 text-teal-800 px-1.5 py-0.5 rounded">Details</strong> button to view complete itemized bill, invoice products, and payment breakdown.
                                </span>
                            </div>
                        </div>

                        <div ref={tableRef} className="overflow-x-auto bg-white rounded-lg border border-gray-200 shadow-md">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-100">
                                    <tr>
                                        {['S No', 'Date', 'Particular', 'Debit (Dr)', 'Credit (Cr)', 'Balance', 'Action'].map((header) => (
                                            <th key={header} className={`px-3 sm:px-4 py-2 sm:py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider ${header.includes('Dr') || header.includes('Cr') || header === 'Balance' ? 'text-right' : header === 'Action' || header === 'S No' ? 'text-center' : 'text-left'}`}>
                                                {header}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200 text-xs sm:text-sm">
                                    {filteredTransactions.length > 0 ? (
                                        filteredTransactions.map((item, index) => (
                                            <tr 
                                                key={index} 
                                                onClick={() => handleSelectTx(item)}
                                                className={`cursor-pointer transition-colors group ${
                                                    item.isBalance 
                                                        ? 'bg-blue-50/70 hover:bg-blue-100/80 font-semibold' 
                                                        : 'hover:bg-teal-50/70'
                                                }`}
                                                title="Click to view full transaction details"
                                            >
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap text-center text-gray-400 font-mono text-xs">
                                                    {item.isBalance ? 'OB' : index + 1}
                                                </td>
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap font-medium text-gray-800">
                                                    <div className="flex flex-col">
                                                        <span>{new Date(item.date).toLocaleDateString('en-GB')}</span>
                                                        {item.fullDate && (
                                                            <span className="text-[10px] text-gray-400 font-normal">
                                                                {moment(item.fullDate).format('hh:mm A')}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 text-gray-700">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span className="font-semibold text-gray-900 group-hover:text-teal-700 transition-colors">
                                                            {item.particular}
                                                        </span>
                                                        {item.invoice_no && (
                                                            <span className="text-[10px] bg-blue-100 text-blue-700 font-bold px-1.5 py-0.5 rounded">
                                                                #{item.invoice_no}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {item.narration && item.narration !== item.particular && (
                                                        <div className="text-[11px] text-gray-400 truncate max-w-xs">{item.narration}</div>
                                                    )}
                                                </td>
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap text-right text-red-600 font-bold">
                                                    {Number(item.dr_amt || 0) > 0 ? `₹${Number(item.dr_amt).toFixed(2)}` : '-'}
                                                </td>
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap text-right text-green-600 font-bold">
                                                    {Number(item.cr_amt || 0) > 0 ? `₹${Number(item.cr_amt).toFixed(2)}` : '-'}
                                                </td>
                                                <td className={`px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap text-right font-bold ${item.balance >= 0 ? 'text-red-800' : 'text-green-800'}`}>
                                                    {item.balance === 0 ? '₹0.00' : item.balance > 0 ? `₹${parseFloat(item.balance).toFixed(2)} Dr` : `₹${Math.abs(parseFloat(item.balance)).toFixed(2)} Cr`}
                                                </td>
                                                <td className="px-3 sm:px-4 py-2 sm:py-3 whitespace-nowrap text-center">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleSelectTx(item);
                                                        }}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md shadow-2xs transition-all cursor-pointer"
                                                        title="Click to view full details"
                                                    >
                                                        <Eye size={12} />
                                                        <span>Details</span>
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="7" className="px-3 sm:px-6 py-8 text-center text-gray-500 italic">
                                                No ledger entries found for the selected date range.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {/* Transaction Details Modal */}
                {selectedTx && (
                    <div 
                        className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
                        onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                    >
                        <div 
                            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-gray-200"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="bg-gradient-to-r from-teal-700 to-teal-900 text-white p-4 sm:p-5 flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xl">
                                            {selectedBill || selectedTx.invoice_no ? '🧾' : (selectedTx.cr_amt > 0 ? '💵' : '📋')}
                                        </span>
                                        <h3 className="text-lg font-bold">
                                            {selectedBill || selectedTx.invoice_no 
                                                ? 'Sales Invoice Details' 
                                                : selectedTx.isBalance 
                                                ? 'Opening Balance Details' 
                                                : selectedTx.cr_amt > 0 
                                                ? 'Payment / Receipt Details' 
                                                : 'Transaction Voucher Details'}
                                        </h3>
                                    </div>
                                    <p className="text-xs text-teal-100 mt-1 flex items-center gap-2 flex-wrap">
                                        <span>{new Date(selectedTx.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                        {selectedTx.fullDate && <span>• {moment(selectedTx.fullDate).format('hh:mm A')}</span>}
                                        {selectedTx.invoice_no && <span className="bg-teal-600/70 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold">Invoice: #{selectedTx.invoice_no}</span>}
                                        {selectedTx.rawEntry?.id && <span className="text-teal-200/80 text-[10px] font-mono">ID: {selectedTx.rawEntry.id}</span>}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                                    className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-gray-800 text-sm">
                                
                                {/* Highlight Cards Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Type</span>
                                        <span className={`text-xs font-bold inline-block mt-1 px-2 py-0.5 rounded-md ${
                                            selectedTx.isBalance 
                                                ? 'bg-blue-100 text-blue-800' 
                                                : Number(selectedTx.dr_amt || 0) > 0 
                                                ? 'bg-red-100 text-red-700' 
                                                : 'bg-green-100 text-green-700'
                                        }`}>
                                            {selectedTx.isBalance 
                                                ? 'Opening Balance' 
                                                : Number(selectedTx.dr_amt || 0) > 0 
                                                ? 'Debit (Sale)' 
                                                : 'Credit (Receipt)'}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Amount</span>
                                        <span className={`text-base font-extrabold block mt-0.5 ${
                                            Number(selectedTx.dr_amt || 0) > 0 ? 'text-red-600' : 'text-green-600'
                                        }`}>
                                            ₹{Number(selectedTx.dr_amt || 0) > 0 ? Number(selectedTx.dr_amt).toFixed(2) : Number(selectedTx.cr_amt || 0).toFixed(2)}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Balance After</span>
                                        <span className={`text-sm font-bold block mt-1 ${selectedTx.balance >= 0 ? 'text-red-700' : 'text-green-700'}`}>
                                            {selectedTx.balance === 0 
                                                ? '₹0.00' 
                                                : selectedTx.balance > 0 
                                                ? `₹${parseFloat(selectedTx.balance).toFixed(2)} Dr` 
                                                : `₹${Math.abs(parseFloat(selectedTx.balance)).toFixed(2)} Cr`}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Mode</span>
                                        <span className="text-xs font-bold text-gray-800 block mt-1 uppercase">
                                            {selectedTx.mode || selectedTx.voucher_mode || selectedTx.voucher_type || (selectedTx.isBalance ? 'Opening' : 'Journal')}
                                        </span>
                                    </div>
                                </div>

                                {/* If matching bill exists -> show Itemized Invoice */}
                                {selectedBill ? (
                                    <div className="border border-teal-200 bg-teal-50/30 rounded-xl p-4 space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-teal-200 gap-2">
                                            <div>
                                                <h4 className="text-sm font-bold text-teal-900 flex items-center gap-1.5">
                                                    <Receipt size={16} className="text-teal-700" />
                                                    <span>Invoice #{selectedBill.invoiceid}</span>
                                                    <span className="text-xs font-normal text-gray-500">({selectedBill.date})</span>
                                                </h4>
                                                {selectedBill.customer?.name && (
                                                    <p className="text-xs text-gray-600 mt-0.5">
                                                        Billed to: <span className="font-semibold">{selectedBill.customer.name}</span>
                                                        {selectedBill.customer.mobile && ` (${selectedBill.customer.mobile})`}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadInvoice(selectedBill)}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-white border border-teal-300 text-teal-800 rounded-lg hover:bg-teal-50 flex items-center gap-1 shadow-2xs cursor-pointer"
                                                >
                                                    <Download size={12} />
                                                    <span>PDF</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handlePrintInvoice(selectedBill)}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 flex items-center gap-1 shadow-2xs cursor-pointer"
                                                >
                                                    <Printer size={12} />
                                                    <span>Print</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* Items Table */}
                                        <div className="overflow-x-auto bg-white rounded-lg border border-gray-200">
                                            <table className="w-full text-xs text-left">
                                                <thead className="bg-gray-100 text-gray-600 font-bold uppercase text-[10px]">
                                                    <tr>
                                                        <th className="p-2 border-b">#</th>
                                                        <th className="p-2 border-b">Item Description</th>
                                                        <th className="p-2 border-b text-center">Pieces</th>
                                                        <th className="p-2 border-b text-center">Qty / Weight</th>
                                                        <th className="p-2 border-b text-right">Rate</th>
                                                        <th className="p-2 border-b text-right">Amount</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {(selectedBill.items || []).map((it, idx) => (
                                                        <tr key={idx} className="hover:bg-gray-50">
                                                            <td className="p-2 text-gray-400 font-mono">{idx + 1}</td>
                                                            <td className="p-2 font-bold text-gray-800 uppercase">{it.description}</td>
                                                            <td className="p-2 text-center">{it.pieces ? `${it.pieces} Pcs` : '-'}</td>
                                                            <td className="p-2 text-center">{it.qty ? `${it.qty} ${it.unit || 'Kg'}` : '-'}</td>
                                                            <td className="p-2 text-right">₹{Number(it.price || 0).toFixed(2)}</td>
                                                            <td className="p-2 text-right font-bold text-gray-900">₹{Number(it.amount || 0).toFixed(2)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Bill Summary Breakdown */}
                                        <div className="bg-white rounded-lg p-3 border border-gray-200 space-y-1.5 text-xs">
                                            <div className="flex justify-between text-gray-600">
                                                <span>Taxable Amount:</span>
                                                <span className="font-semibold">₹{Number(selectedBill.totalTaxable || selectedBill.grandTotal || 0).toFixed(2)}</span>
                                            </div>
                                            {(Number(selectedBill.totalCGST || 0) > 0 || Number(selectedBill.totalSGST || 0) > 0) && (
                                                <div className="flex justify-between text-gray-600">
                                                    <span>GST (CGST + SGST):</span>
                                                    <span className="font-semibold">₹{(Number(selectedBill.totalCGST || 0) + Number(selectedBill.totalSGST || 0)).toFixed(2)}</span>
                                                </div>
                                            )}
                                            {selectedBill.previousBalance !== undefined && selectedBill.previousBalance !== null && (
                                                <div className="flex justify-between text-gray-600">
                                                    <span>Previous Balance:</span>
                                                    <span className="font-semibold">₹{Number(selectedBill.previousBalance || 0).toFixed(2)}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between text-sm font-bold border-t pt-1.5 text-teal-900">
                                                <span>Grand Total:</span>
                                                <span className="text-base text-teal-800">₹{Number(selectedBill.grandTotal || 0).toFixed(2)}</span>
                                            </div>
                                            {selectedBill.current_total !== undefined && selectedBill.current_total !== null && (
                                                <div className="flex justify-between text-xs font-semibold text-gray-700 border-t pt-1">
                                                    <span>Total Outstanding (with bill):</span>
                                                    <span className="text-red-700 font-bold">₹{Number(selectedBill.current_total || 0).toFixed(2)}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : loadingBill ? (
                                    <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-center gap-2">
                                        <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
                                        <span>Loading invoice items and bill details...</span>
                                    </div>
                                ) : null}

                                {/* Transaction Details / Particulars & Narration */}
                                <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-200 space-y-2">
                                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                        <FileText size={14} className="text-gray-400" />
                                        <span>Transaction Particulars</span>
                                    </h4>
                                    <div className="space-y-1 text-xs">
                                        <p><span className="text-gray-400 font-medium">Particular:</span> <span className="font-bold text-gray-800">{selectedTx.particular}</span></p>
                                        {selectedTx.narration && (
                                            <p><span className="text-gray-400 font-medium">Narration:</span> <span className="text-gray-700 italic">{selectedTx.narration}</span></p>
                                        )}
                                        {selectedTx.reference && (
                                            <p><span className="text-gray-400 font-medium">Reference No:</span> <span className="font-mono font-semibold text-gray-800">{selectedTx.reference}</span></p>
                                        )}
                                        {selectedTx.rawEntry?.voucher_type && (
                                            <p><span className="text-gray-400 font-medium">Voucher Type:</span> <span className="uppercase font-semibold text-gray-700">{selectedTx.rawEntry.voucher_type} ({selectedTx.rawEntry.voucher_mode || 'standard'})</span></p>
                                        )}
                                    </div>
                                </div>

                                {/* Accounting Breakdown (DR / CR Ledgers) */}
                                {selectedTx.rawEntry && (selectedTx.rawEntry.dr?.length > 0 || selectedTx.rawEntry.cr?.length > 0) && (
                                    <div className="border border-gray-200 rounded-xl p-3.5 bg-white space-y-2">
                                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                            <Layers size={14} className="text-gray-400" />
                                            <span>Double-Entry Accounts</span>
                                        </h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            {/* Debits */}
                                            <div className="bg-red-50/50 border border-red-100 rounded-lg p-2.5">
                                                <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider block mb-1">Debit (Dr) Accounts</span>
                                                {(selectedTx.rawEntry.dr || []).map((d, i) => (
                                                    <div key={i} className="flex justify-between items-center py-0.5 border-b border-red-100/50 last:border-b-0">
                                                        <span className="text-gray-700">{d.particular || `Ledger ${d.ledger}`}</span>
                                                        <span className="font-bold text-red-700">₹{Number(d.amt || 0).toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                            {/* Credits */}
                                            <div className="bg-green-50/50 border border-green-100 rounded-lg p-2.5">
                                                <span className="text-[10px] font-bold text-green-600 uppercase tracking-wider block mb-1">Credit (Cr) Accounts</span>
                                                {(selectedTx.rawEntry.cr || []).map((c, i) => (
                                                    <div key={i} className="flex justify-between items-center py-0.5 border-b border-green-100/50 last:border-b-0">
                                                        <span className="text-gray-700">{c.particular || `Ledger ${c.ledger}`}</span>
                                                        <span className="font-bold text-green-700">₹{Number(c.amt || 0).toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="bg-gray-50 p-3 sm:p-4 border-t border-gray-200 flex justify-between items-center">
                                <span className="text-xs text-gray-400 font-mono">
                                    Ledger ID: {selectedTx.rawEntry?.id || '-'}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                                    className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Transaction Details Modal */}
                {selectedTx && (
                    <div
                        className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
                        onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                    >
                        <div
                            className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-gray-200"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="bg-gradient-to-r from-teal-700 to-teal-900 text-white p-4 sm:p-5 flex items-center justify-between">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-xl">
                                            {selectedBill || selectedTx.invoice_no ? '🧾' : (selectedTx.cr_amt > 0 ? '💵' : '📋')}
                                        </span>
                                        <h3 className="text-lg font-bold">
                                            {selectedBill || selectedTx.invoice_no
                                                ? 'Sales Invoice Details'
                                                : selectedTx.isBalance
                                                    ? 'Opening Balance Details'
                                                    : selectedTx.cr_amt > 0
                                                        ? 'Payment / Receipt Details'
                                                        : 'Transaction Voucher Details'}
                                        </h3>
                                    </div>
                                    <p className="text-xs text-teal-100 mt-1 flex items-center gap-2 flex-wrap">
                                        <span>{new Date(selectedTx.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                        {selectedTx.fullDate && <span>• {moment(selectedTx.fullDate).format('hh:mm A')}</span>}
                                        {selectedTx.invoice_no && <span className="bg-teal-600/70 px-1.5 py-0.5 rounded text-[11px] font-mono font-bold">Invoice: #{selectedTx.invoice_no}</span>}
                                        {selectedTx.rawEntry?.id && <span className="text-teal-200/80 text-[10px] font-mono">ID: {selectedTx.rawEntry.id}</span>}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                                    className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors cursor-pointer"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-gray-800 text-sm">

                                {/* Highlight Cards Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Type</span>
                                        <span className={`text-xs font-bold inline-block mt-1 px-2 py-0.5 rounded-md ${selectedTx.isBalance
                                            ? 'bg-blue-100 text-blue-800'
                                            : Number(selectedTx.dr_amt || 0) > 0
                                                ? 'bg-red-100 text-red-700'
                                                : 'bg-green-100 text-green-700'
                                            }`}>
                                            {selectedTx.isBalance
                                                ? 'Opening Balance'
                                                : Number(selectedTx.dr_amt || 0) > 0
                                                    ? 'Debit (Sale)'
                                                    : 'Credit (Receipt)'}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Amount</span>
                                        <span className={`text-base font-extrabold block mt-0.5 ${Number(selectedTx.dr_amt || 0) > 0 ? 'text-red-600' : 'text-green-600'
                                            }`}>
                                            ₹{Number(selectedTx.dr_amt || 0) > 0 ? Number(selectedTx.dr_amt).toFixed(2) : Number(selectedTx.cr_amt || 0).toFixed(2)}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Balance After</span>
                                        <span className={`text-sm font-bold block mt-1 ${selectedTx.balance >= 0 ? 'text-red-700' : 'text-green-700'}`}>
                                            {selectedTx.balance === 0
                                                ? '₹0.00'
                                                : selectedTx.balance > 0
                                                    ? `₹${parseFloat(selectedTx.balance).toFixed(2)} Dr`
                                                    : `₹${Math.abs(parseFloat(selectedTx.balance)).toFixed(2)} Cr`}
                                        </span>
                                    </div>

                                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
                                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Mode</span>
                                        <span className="text-xs font-bold text-gray-800 block mt-1 uppercase">
                                            {selectedTx.mode || selectedTx.voucher_mode || selectedTx.voucher_type || (selectedTx.isBalance ? 'Opening' : 'Journal')}
                                        </span>
                                    </div>
                                </div>

                                {/* If matching bill exists -> show Itemized Invoice */}
                                {selectedBill ? (
                                    <div className="border border-teal-200 bg-teal-50/30 rounded-xl p-4 space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-teal-200 gap-2">
                                            <div>
                                                <h4 className="text-sm font-bold text-teal-900 flex items-center gap-1.5">
                                                    <Receipt size={16} className="text-teal-700" />
                                                    <span>Invoice #{selectedBill.invoiceid}</span>
                                                    <span className="text-xs font-normal text-gray-500">({selectedBill.date})</span>
                                                </h4>
                                                {selectedBill.customer?.name && (
                                                    <p className="text-xs text-gray-600 mt-0.5">
                                                        Billed to: <span className="font-semibold">{selectedBill.customer.name}</span>
                                                        {selectedBill.customer.mobile && ` (${selectedBill.customer.mobile})`}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => handleDownloadInvoice(selectedBill)}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-white border border-teal-300 text-teal-800 rounded-lg hover:bg-teal-50 flex items-center gap-1 shadow-2xs cursor-pointer"
                                                >
                                                    <Download size={12} />
                                                    <span>PDF</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handlePrintInvoice(selectedBill)}
                                                    className="px-2.5 py-1 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 flex items-center gap-1 shadow-2xs cursor-pointer"
                                                >
                                                    <Printer size={12} />
                                                    <span>Print</span>
                                                </button>
                                            </div>
                                        </div>

                                        {/* Items Table */}
                                        <div className="overflow-x-auto bg-white rounded-lg border border-gray-200">
                                            <table className="w-full text-xs text-left">
                                                <thead className="bg-gray-100 text-gray-600 font-bold uppercase text-[10px]">
                                                    <tr>
                                                        <th className="p-2 border-b">#</th>
                                                        <th className="p-2 border-b">Item Description</th>
                                                        <th className="p-2 border-b text-center">Pieces</th>
                                                        <th className="p-2 border-b text-center">Qty / Weight</th>
                                                        <th className="p-2 border-b text-right">Rate</th>
                                                        <th className="p-2 border-b text-right">Amount</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {(selectedBill.items || []).map((it, idx) => (
                                                        <tr key={idx} className="hover:bg-gray-50">
                                                            <td className="p-2 text-gray-400 font-mono">{idx + 1}</td>
                                                            <td className="p-2 font-bold text-gray-800 uppercase">{it.description}</td>
                                                            <td className="p-2 text-center">{it.pieces ? `${it.pieces} Pcs` : '-'}</td>
                                                            <td className="p-2 text-center">{it.qty ? `${it.qty} ${it.unit || 'Kg'}` : '-'}</td>
                                                            <td className="p-2 text-right">₹{Number(it.price || 0).toFixed(2)}</td>
                                                            <td className="p-2 text-right font-bold text-gray-900">₹{Number(it.amount || 0).toFixed(2)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* Bill Summary Breakdown */}
                                        <div className="bg-white rounded-lg p-3 border border-gray-200 space-y-1.5 text-xs">
                                            <div className="flex justify-between text-gray-600">
                                                <span>Taxable Amount:</span>
                                                <span className="font-semibold">₹{Number(selectedBill.totalTaxable || selectedBill.grandTotal || 0).toFixed(2)}</span>
                                            </div>
                                            {(Number(selectedBill.totalCGST || 0) > 0 || Number(selectedBill.totalSGST || 0) > 0) && (
                                                <div className="flex justify-between text-gray-600">
                                                    <span>GST (CGST + SGST):</span>
                                                    <span className="font-semibold">₹{(Number(selectedBill.totalCGST || 0) + Number(selectedBill.totalSGST || 0)).toFixed(2)}</span>
                                                </div>
                                            )}
                                            {selectedBill.previousBalance !== undefined && selectedBill.previousBalance !== null && (
                                                <div className="flex justify-between text-gray-600">
                                                    <span>Previous Balance:</span>
                                                    <span className="font-semibold">₹{Number(selectedBill.previousBalance || 0).toFixed(2)}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between text-sm font-bold border-t pt-1.5 text-teal-900">
                                                <span>Grand Total:</span>
                                                <span className="text-base text-teal-800">₹{Number(selectedBill.grandTotal || 0).toFixed(2)}</span>
                                            </div>
                                            {selectedBill.current_total !== undefined && selectedBill.current_total !== null && (
                                                <div className="flex justify-between text-xs font-semibold text-gray-700 border-t pt-1">
                                                    <span>Total Outstanding (with bill):</span>
                                                    <span className="text-red-700 font-bold">₹{Number(selectedBill.current_total || 0).toFixed(2)}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : loadingBill ? (
                                    <div className="p-6 text-center text-gray-500 bg-gray-50 rounded-xl border border-gray-200 flex items-center justify-center gap-2">
                                        <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
                                        <span>Loading invoice items and bill details...</span>
                                    </div>
                                ) : null}

                                {/* Transaction Details / Particulars & Narration */}
                                <div className="bg-gray-50 rounded-xl p-3.5 border border-gray-200 space-y-2">
                                    <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                        <FileText size={14} className="text-gray-400" />
                                        <span>Transaction Particulars</span>
                                    </h4>
                                    <div className="space-y-1 text-xs">
                                        <p><span className="text-gray-400 font-medium">Particular:</span> <span className="font-bold text-gray-800">{selectedTx.particular}</span></p>
                                        {selectedTx.narration && (
                                            <p><span className="text-gray-400 font-medium">Narration:</span> <span className="text-gray-700 italic">{selectedTx.narration}</span></p>
                                        )}
                                        {selectedTx.reference && (
                                            <p><span className="text-gray-400 font-medium">Reference No:</span> <span className="font-mono font-semibold text-gray-800">{selectedTx.reference}</span></p>
                                        )}
                                        {selectedTx.rawEntry?.voucher_type && (
                                            <p><span className="text-gray-400 font-medium">Voucher Type:</span> <span className="uppercase font-semibold text-gray-700">{selectedTx.rawEntry.voucher_type} ({selectedTx.rawEntry.voucher_mode || 'standard'})</span></p>
                                        )}
                                    </div>
                                </div>

                                {/* Accounting Breakdown (DR / CR Ledgers) */}
                                {selectedTx.rawEntry && (selectedTx.rawEntry.dr?.length > 0 || selectedTx.rawEntry.cr?.length > 0) && (
                                    <div className="border border-gray-200 rounded-xl p-3.5 bg-white space-y-2">
                                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider flex items-center gap-1.5">
                                            <Layers size={14} className="text-gray-400" />
                                            <span>Double-Entry Accounts</span>
                                        </h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                            {/* Debits */}
                                            <div className="bg-red-50/50 border border-red-100 rounded-lg p-2.5">
                                                <span className="text-[10px] font-bold text-red-600 uppercase tracking-wider block mb-1">Debit (Dr) Accounts</span>
                                                {(selectedTx.rawEntry.dr || []).map((d, i) => (
                                                    <div key={i} className="flex justify-between items-center py-0.5 border-b border-red-100/50 last:border-b-0">
                                                        <span className="text-gray-700">{d.particular || `Ledger ${d.ledger}`}</span>
                                                        <span className="font-bold text-red-700">₹{Number(d.amt || 0).toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                            {/* Credits */}
                                            <div className="bg-green-50/50 border border-green-100 rounded-lg p-2.5">
                                                <span className="text-[10px] font-bold text-green-600 uppercase tracking-wider block mb-1">Credit (Cr) Accounts</span>
                                                {(selectedTx.rawEntry.cr || []).map((c, i) => (
                                                    <div key={i} className="flex justify-between items-center py-0.5 border-b border-green-100/50 last:border-b-0">
                                                        <span className="text-gray-700">{c.particular || `Ledger ${c.ledger}`}</span>
                                                        <span className="font-bold text-green-700">₹{Number(c.amt || 0).toFixed(2)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="bg-gray-50 p-3 sm:p-4 border-t border-gray-200 flex justify-between items-center">
                                <span className="text-xs text-gray-400 font-mono">
                                    Ledger ID: {selectedTx.rawEntry?.id || '-'}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => { setSelectedTx(null); setSelectedBill(null); }}
                                    className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Customer_payment;