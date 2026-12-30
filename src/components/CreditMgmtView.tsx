import React, { useState, useEffect, useMemo } from 'react';
import {
  CreditCard, AlertTriangle, UserPlus, Eye, Trash2, X, ChevronDown, ChevronRight,
  FileText, RefreshCw, CheckCircle2, XCircle, Calendar, Landmark, Banknote,
  Clock, ArrowRightCircle, Filter, History
} from 'lucide-react';

type TabType = 'accounts' | 'cheques' | 'history';
type ChequeFilter = 'all' | 'urgent' | 'pending' | 'bounced' | 'realized' | 'covered';

export default function CreditMgmtView({ currentUser }: any) {
  const [activeTab, setActiveTab] = useState<TabType>('accounts');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [alertsSummary, setAlertsSummary] = useState<any>({
    today: new Date().toISOString().slice(0, 10),
    dueTodayCount: 0,
    overdueCount: 0,
    upcomingCount: 0,
    bouncedUncoveredCount: 0,
    totalPendingAmount: 0,
    totalOverdueAmount: 0,
    totalBouncedAmount: 0
  });
  const [chequeFilter, setChequeFilter] = useState<ChequeFilter>('all');

  // Add account modal/form
  const [showAdd, setShowAdd] = useState(false);
  const [newAccount, setNewAccount] = useState({ customer_id: '', credit_limit: 0 });

  // Settle / Pay Invoice modal
  const [showSettle, setShowSettle] = useState<any>(null);
  const [customerInvoices, setCustomerInvoices] = useState<any[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'CARD'>('CHEQUE');
  const [settleAmount, setSettleAmount] = useState('');
  const [chequeNo, setChequeNo] = useState('');
  const [bankName, setBankName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [chequeDate, setChequeDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Mark bounced modal
  const [bounceTarget, setBounceTarget] = useState<any>(null);
  const [bounceReason, setBounceReason] = useState('Insufficient funds');

  // Cover bounced cheque modal
  const [coverTarget, setCoverTarget] = useState<any>(null);
  const [coverMethod, setCoverMethod] = useState<'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'CARD'>('CASH');
  const [coverAmount, setCoverAmount] = useState('');
  const [coverChequeNo, setCoverChequeNo] = useState('');
  const [coverBankName, setCoverBankName] = useState('');
  const [coverBranchName, setCoverBranchName] = useState('');
  const [coverChequeDate, setCoverChequeDate] = useState(new Date().toISOString().slice(0, 10));
  const [coverNotes, setCoverNotes] = useState('');

  // Account details modal
  const [detailAccount, setDetailAccount] = useState<any>(null);
  const [detailTxs, setDetailTxs] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [expandedTxIds, setExpandedTxIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadData();
    // @ts-ignore
    const offSync = window.db?.on?.('sync-data-updated', () => loadData());
    // @ts-ignore
    const offDel = window.db?.on?.('invoice-deleted', () => loadData());
    // @ts-ignore
    const offUpd = window.db?.on?.('invoice-updated', () => loadData());
    return () => {
      if (typeof offSync === 'function') offSync();
      if (typeof offDel === 'function') offDel();
      if (typeof offUpd === 'function') offUpd();
    };
  }, []);

  const notifyChequesChanged = () => {
    window.dispatchEvent(new Event('cheques-updated'));
  };

  const loadData = async () => {
    try {
      const [accts, custs, pmts, summary] = await Promise.all([
        // @ts-ignore
        window.db.invoke('get-credit-accounts'),
        // @ts-ignore
        window.db.getCustomers(),
        // @ts-ignore
        window.db.invoke('get-credit-payments', {}).catch(() => []),
        // @ts-ignore
        window.db.invoke('get-cheque-alerts-summary').catch(() => null)
      ]);
      setAccounts(accts || []);
      setCustomers(custs || []);
      setPayments(pmts || []);
      if (summary) setAlertsSummary(summary);
      notifyChequesChanged();
    } catch (e) {
      console.error('Failed loading credit data:', e);
    }
  };

  const openSettleModal = async (acct: any) => {
    setShowSettle(acct);
    setSelectedInvoiceId('');
    setPayMethod('CHEQUE');
    setSettleAmount(String(Number(acct.balance || 0) > 0 ? Number(acct.balance || 0) : ''));
    setChequeNo('');
    setBankName('');
    setBranchName('');
    setChequeDate(new Date().toISOString().slice(0, 10));
    setPayNotes('');
    setInvoicesLoading(true);
    try {
      // @ts-ignore
      const invs = await window.db.invoke('get-customer-credit-invoices', { account_id: acct.id });
      const list = Array.isArray(invs) ? invs : [];
      setCustomerInvoices(list);
      const firstUnpaid = list.find((i: any) => i.remaining_due > 0.01);
      if (firstUnpaid) {
        setSelectedInvoiceId(String(firstUnpaid.id));
        setSettleAmount(String(Number(firstUnpaid.remaining_due.toFixed(2))));
      }
    } catch (e) {
      setCustomerInvoices([]);
    } finally {
      setInvoicesLoading(false);
    }
  };

  const handleSelectInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    if (!invId) {
      setSettleAmount(String(Number(showSettle?.balance || 0) > 0 ? Number(showSettle?.balance || 0) : ''));
      return;
    }
    const found = customerInvoices.find((i: any) => String(i.id) === invId);
    if (found) {
      setSettleAmount(String(Number((found.remaining_due > 0 ? found.remaining_due : found.total).toFixed(2))));
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showSettle) return;
    const amt = Number(settleAmount);
    if (!amt || amt <= 0) return alert('Please enter a valid payment amount.');
    if (payMethod === 'CHEQUE' && (!chequeNo.trim() || !chequeDate)) {
      return alert('Please enter both Cheque Number and Cheque Due Date.');
    }

    const inv = customerInvoices.find((i: any) => String(i.id) === selectedInvoiceId);
    setSubmitting(true);
    try {
      // @ts-ignore
      await window.db.invoke('record-credit-payment', {
        account_id: showSettle.id,
        invoice_id: inv ? inv.id : null,
        invoice_no: inv ? inv.invoice_no : null,
        method: payMethod,
        amount: amt,
        cheque_no: payMethod === 'CHEQUE' ? chequeNo.trim() : null,
        bank_name: payMethod === 'CHEQUE' ? bankName.trim() : null,
        branch_name: payMethod === 'CHEQUE' ? branchName.trim() : null,
        cheque_date: payMethod === 'CHEQUE' ? chequeDate : null,
        notes: payNotes.trim() || null,
        created_by: currentUser?.username || 'Admin'
      });
      setShowSettle(null);
      await loadData();
      if (payMethod === 'CHEQUE') {
        setActiveTab('cheques');
      }
    } catch (err: any) {
      alert('Failed to record payment: ' + (err?.message || err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkRealized = async (cheque: any) => {
    if (!confirm(`Mark Cheque #${cheque.cheque_no} (Rs. ${Number(cheque.amount).toLocaleString()}) from ${cheque.customer_name} as REALIZED?`)) return;
    try {
      // @ts-ignore
      await window.db.invoke('mark-cheque-realized', { payment_id: cheque.id });
      await loadData();
    } catch (err: any) {
      alert('Error marking realized: ' + (err?.message || err));
    }
  };

  const handleConfirmBounce = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bounceTarget) return;
    setSubmitting(true);
    try {
      // @ts-ignore
      await window.db.invoke('mark-cheque-bounced', {
        payment_id: bounceTarget.id,
        bounce_reason: bounceReason.trim() || 'Returned by bank'
      });
      const targetCopy = bounceTarget;
      setBounceTarget(null);
      setBounceReason('Insufficient funds');
      await loadData();
      // Prompt next step immediately to cover bounced payment
      if (confirm(`Cheque #${targetCopy.cheque_no} has been marked BOUNCED and Rs. ${Number(targetCopy.amount).toLocaleString()} was restored to ${targetCopy.customer_name}'s balance.\n\nDo you want to record the covering payment (Cash / New Cheque / Bank) now?`)) {
        openCoverModal({ ...targetCopy, status: 'BOUNCED' });
      }
    } catch (err: any) {
      alert('Error marking bounced: ' + (err?.message || err));
    } finally {
      setSubmitting(false);
    }
  };

  const openCoverModal = (bounced: any) => {
    setCoverTarget(bounced);
    setCoverMethod('CASH');
    setCoverAmount(String(Number(bounced.amount || 0)));
    setCoverChequeNo('');
    setCoverBankName(bounced.bank_name || '');
    setCoverBranchName(bounced.branch_name || '');
    setCoverChequeDate(new Date().toISOString().slice(0, 10));
    setCoverNotes(`Replacement for bounced Cheque #${bounced.cheque_no}`);
  };

  const handleCoverBouncedCheque = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coverTarget) return;
    const amt = Number(coverAmount);
    if (!amt || amt <= 0) return alert('Enter a valid amount.');
    if (coverMethod === 'CHEQUE' && (!coverChequeNo.trim() || !coverChequeDate)) {
      return alert('Please enter the new Cheque Number and Due Date.');
    }
    setSubmitting(true);
    try {
      // @ts-ignore
      await window.db.invoke('cover-bounced-cheque', {
        bounced_payment_id: coverTarget.id,
        method: coverMethod,
        amount: amt,
        cheque_no: coverMethod === 'CHEQUE' ? coverChequeNo.trim() : null,
        bank_name: coverMethod === 'CHEQUE' ? coverBankName.trim() : null,
        branch_name: coverMethod === 'CHEQUE' ? coverBranchName.trim() : null,
        cheque_date: coverMethod === 'CHEQUE' ? coverChequeDate : null,
        notes: coverNotes.trim() || null,
        created_by: currentUser?.username || 'Admin'
      });
      setCoverTarget(null);
      await loadData();
    } catch (err: any) {
      alert('Failed to cover bounced cheque: ' + (err?.message || err));
    } finally {
      setSubmitting(false);
    }
  };

  const openAccountDetails = async (acct: any) => {
    setDetailAccount(acct);
    setDetailLoading(true);
    setExpandedTxIds({});
    try {
      // @ts-ignore
      const res = await window.db.invoke('get-credit-account-details', { account_id: acct.id });
      if (res) {
        setDetailAccount(res.account || acct);
        setDetailTxs(res.transactions || []);
        const autoExpand: Record<string, boolean> = {};
        (res.transactions || []).forEach((tx: any) => {
          if (tx.invoice && tx.invoice.items?.length > 0) autoExpand[String(tx.id)] = true;
        });
        setExpandedTxIds(autoExpand);
      }
    } catch (err: any) {
      alert('Failed to load credit details: ' + (err?.message || err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleDeleteTransaction = async (tx: any) => {
    if (typeof tx.id !== 'number') return;
    if (!confirm(`Remove this ${tx.type} transaction of Rs. ${Number(tx.amount || 0).toLocaleString()} and adjust the account balance?`)) return;
    try {
      // @ts-ignore
      await window.db.invoke('delete-credit-transaction', { transaction_id: tx.id });
      await loadData();
      if (detailAccount) await openAccountDetails(detailAccount);
    } catch (err: any) {
      alert('Error removing credit transaction: ' + (err?.message || err));
    }
  };

  const handleResetOrAdjustBalance = async () => {
    if (!detailAccount) return;
    const input = prompt(`Enter corrected outstanding balance for ${detailAccount.customer_name} (Rs.):`, String(detailAccount.balance ?? 0));
    if (input === null) return;
    const val = Number(input);
    if (Number.isNaN(val) || val < 0) return alert('Please enter a valid non-negative number.');
    try {
      // @ts-ignore
      await window.db.invoke('adjust-credit-balance', { account_id: detailAccount.id, new_balance: val });
      await loadData();
      await openAccountDetails(detailAccount);
    } catch (err: any) {
      alert('Error adjusting balance: ' + (err?.message || err));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccount.customer_id) return alert('Select customer');
    try {
      // @ts-ignore
      await window.db.invoke('create-credit-account', { customer_id: Number(newAccount.customer_id), credit_limit: Number(newAccount.credit_limit) });
      setShowAdd(false);
      setNewAccount({ customer_id: '', credit_limit: 0 });
      loadData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const today = alertsSummary.today || new Date().toISOString().slice(0, 10);
  const allCheques = useMemo(() => payments.filter(p => String(p.method || '').toUpperCase() === 'CHEQUE'), [payments]);
  const filteredCheques = useMemo(() => {
    return allCheques.filter(c => {
      if (chequeFilter === 'all') return true;
      if (chequeFilter === 'urgent') return (c.status === 'PENDING' && c.cheque_date && c.cheque_date <= today) || c.status === 'BOUNCED';
      if (chequeFilter === 'pending') return c.status === 'PENDING';
      if (chequeFilter === 'bounced') return c.status === 'BOUNCED';
      if (chequeFilter === 'realized') return c.status === 'REALIZED';
      if (chequeFilter === 'covered') return c.status === 'COVERED';
      return true;
    });
  }, [allCheques, chequeFilter, today]);

  const urgentCount = Number(alertsSummary.dueTodayCount || 0) + Number(alertsSummary.overdueCount || 0) + Number(alertsSummary.bouncedUncoveredCount || 0);
  const totalReceivables = accounts.reduce((a, b) => a + Number(b.balance || 0), 0);
  const riskyAccounts = accounts.filter(a => Number(a.balance || 0) > 0 && Number(a.balance || 0) >= Number(a.credit_limit || 0) * 0.9);

  const getStatusBadge = (p: any) => {
    const st = String(p.status || '').toUpperCase();
    if (st === 'REALIZED' || st === 'CLEARED') {
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800"><CheckCircle2 size={12} /> {st}</span>;
    }
    if (st === 'BOUNCED') {
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-red-100 text-red-700 animate-pulse"><XCircle size={12} /> BOUNCED</span>;
    }
    if (st === 'COVERED') {
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-blue-100 text-blue-800"><ArrowRightCircle size={12} /> COVERED</span>;
    }
    if (p.cheque_date && p.cheque_date < today) {
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-100 text-rose-800"><AlertTriangle size={12} /> OVERDUE</span>;
    }
    if (p.cheque_date && p.cheque_date === today) {
      return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-100 text-amber-800"><Calendar size={12} /> DUE TODAY</span>;
    }
    return <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black bg-slate-100 text-slate-700"><Clock size={12} /> PENDING</span>;
  };

  return (
    <div className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border border-gray-100 h-full flex flex-col">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-5 shrink-0">
        <div>
          <h2 className="text-xl font-black text-brand-dark">Credit Invoices & Cheque Management</h2>
          <p className="text-sm text-gray-500">Select credit invoices to pay via Cheque/Cash/Bank, track cheque due dates, mark realized or bounced, and cover bounced payments.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={loadData} className="px-4 py-2.5 rounded-full text-xs font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 flex items-center gap-1.5">
            <RefreshCw size={14} /> Refresh
          </button>
          <button onClick={() => setShowAdd(true)} className="bg-brand-primary text-white px-5 py-2.5 rounded-full font-bold text-sm flex items-center hover:bg-brand-secondary transition-colors shadow-sm">
            <UserPlus size={16} className="mr-2" /> New Credit Account
          </button>
        </div>
      </div>

      {/* Urgent Cheque Alert Banner */}
      {urgentCount > 0 && (
        <div className="mb-5 p-4 rounded-2xl bg-gradient-to-r from-red-50 via-amber-50 to-orange-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="font-black text-sm text-red-900">Action Required: Cheque Notifications</p>
              <p className="text-xs text-red-800 font-medium">
                {alertsSummary.bouncedUncoveredCount > 0 && <span><strong>{alertsSummary.bouncedUncoveredCount}</strong> bounced cheque(s) need covering · </span>}
                {alertsSummary.overdueCount > 0 && <span><strong>{alertsSummary.overdueCount}</strong> overdue cheque(s) · </span>}
                {alertsSummary.dueTodayCount > 0 && <span><strong>{alertsSummary.dueTodayCount}</strong> due today</span>}
              </p>
            </div>
          </div>
          <button
            onClick={() => { setActiveTab('cheques'); setChequeFilter('urgent'); }}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black transition-colors"
          >
            Review Urgent Cheques ({urgentCount})
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5 shrink-0">
        <div className="p-4 bg-red-50 border border-red-100 rounded-2xl">
          <p className="text-red-700 font-bold text-[10px] uppercase tracking-wider mb-1">Total Receivables</p>
          <p className="text-2xl font-black text-red-900">Rs. {totalReceivables.toLocaleString()}</p>
        </div>
        <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl">
          <p className="text-amber-800 font-bold text-[10px] uppercase tracking-wider mb-1">Pending Cheques</p>
          <p className="text-2xl font-black text-amber-900">Rs. {Number(alertsSummary.totalPendingAmount || 0).toLocaleString()}</p>
          <p className="text-[11px] font-bold text-amber-700 mt-0.5">{alertsSummary.dueTodayCount || 0} today · {alertsSummary.overdueCount || 0} overdue</p>
        </div>
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl">
          <p className="text-rose-700 font-bold text-[10px] uppercase tracking-wider mb-1">Bounced (Uncovered)</p>
          <p className="text-2xl font-black text-rose-900">Rs. {Number(alertsSummary.totalBouncedAmount || 0).toLocaleString()}</p>
          <p className="text-[11px] font-bold text-rose-700 mt-0.5">{alertsSummary.bouncedUncoveredCount || 0} action needed</p>
        </div>
        <div className="p-4 bg-brand-bg border border-brand-primary/20 rounded-2xl">
          <p className="text-brand-secondary font-bold text-[10px] uppercase tracking-wider mb-1">Risk / Upcoming</p>
          <p className="text-2xl font-black text-brand-dark">{riskyAccounts.length} Risky</p>
          <p className="text-[11px] font-bold text-gray-500 mt-0.5">{alertsSummary.upcomingCount || 0} cheque(s) in next 7 days</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-5 border-b border-gray-100 pb-3 shrink-0">
        <button
          onClick={() => setActiveTab('accounts')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${activeTab === 'accounts' ? 'bg-brand-primary text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
          <CreditCard size={14} /> Credit Accounts ({accounts.length})
        </button>
        <button
          onClick={() => setActiveTab('cheques')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${activeTab === 'cheques' ? 'bg-brand-primary text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
          <Landmark size={14} /> Cheque Tracker ({allCheques.length})
          {urgentCount > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-black bg-red-600 text-white">{urgentCount}</span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all ${activeTab === 'history' ? 'bg-brand-primary text-white shadow-sm' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
        >
          <History size={14} /> All Payments ({payments.length})
        </button>
      </div>

      {/* Add Account Inline Form */}
      {showAdd && (
        <div className="mb-5 p-5 bg-gray-50 border border-gray-200 rounded-2xl shrink-0">
          <h3 className="font-bold text-brand-dark mb-3 text-sm">Create New Credit Account</h3>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Saved Customer</label>
              <select className="w-full border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-brand-primary bg-white text-sm" value={newAccount.customer_id} onChange={e => setNewAccount({ ...newAccount, customer_id: e.target.value })} required>
                <option value="">Select customer...</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Credit Limit (Rs.)</label>
              <input type="number" className="w-full border border-gray-200 rounded-xl px-3 py-2 outline-none focus:border-brand-primary bg-white text-sm" value={newAccount.credit_limit || ''} onChange={e => setNewAccount({ ...newAccount, credit_limit: Number(e.target.value) })} required />
            </div>
            <div className="flex items-end justify-end gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl font-bold text-sm text-gray-500 bg-white border border-gray-200">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl font-bold text-sm text-white bg-brand-primary hover:bg-brand-secondary">Create Account</button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 1: CREDIT ACCOUNTS */}
      {activeTab === 'accounts' && (
        <div className="flex-1 overflow-auto border border-gray-100 rounded-2xl">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-500 sticky top-0 text-xs uppercase font-bold">
              <tr>
                <th className="p-4">Customer</th>
                <th className="p-4">Phone</th>
                <th className="p-4 text-right">Credit Limit</th>
                <th className="p-4 text-right">Outstanding Balance</th>
                <th className="p-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-gray-400">No credit accounts yet. Click <strong>New Credit Account</strong> to add one.</td>
                </tr>
              ) : accounts.map(acct => {
                const isRisky = Number(acct.balance || 0) > 0 && Number(acct.balance || 0) >= Number(acct.credit_limit || 0) * 0.9;
                const custBounced = allCheques.filter(c => c.account_id === acct.id && c.status === 'BOUNCED').length;
                const custPending = allCheques.filter(c => c.account_id === acct.id && c.status === 'PENDING').length;
                return (
                  <tr key={acct.id} className="hover:bg-gray-50/70">
                    <td className="p-4 font-bold text-brand-dark">
                      {acct.customer_name}
                      <div className="flex gap-1.5 mt-1">
                        {isRisky && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-red-100 text-red-700">Near Limit</span>}
                        {custPending > 0 && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{custPending} Pending Cheque</span>}
                        {custBounced > 0 && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">{custBounced} Bounced!</span>}
                      </div>
                    </td>
                    <td className="p-4 text-gray-500">{acct.phone || 'N/A'}</td>
                    <td className="p-4 text-right font-semibold text-gray-700">Rs. {Number(acct.credit_limit || 0).toLocaleString()}</td>
                    <td className="p-4 text-right font-black text-red-600 text-base">Rs. {Number(acct.balance || 0).toLocaleString()}</td>
                    <td className="p-4">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openSettleModal(acct)} className="px-3.5 py-2 rounded-xl bg-brand-primary hover:bg-brand-secondary text-white text-xs font-black flex items-center gap-1.5 shadow-sm">
                          <Landmark size={14} /> Pay / Cheque
                        </button>
                        <button onClick={() => openAccountDetails(acct)} className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center gap-1">
                          <Eye size={14} /> History
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: CHEQUE TRACKER */}
      {activeTab === 'cheques' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="flex flex-wrap items-center gap-2 mb-4 shrink-0">
            <Filter size={14} className="text-gray-400 mr-1" />
            {([
              ['all', `All (${allCheques.length})`],
              ['urgent', `Urgent / Due (${urgentCount})`],
              ['pending', `Pending (${allCheques.filter(c => c.status === 'PENDING').length})`],
              ['bounced', `Bounced (${allCheques.filter(c => c.status === 'BOUNCED').length})`],
              ['realized', `Realized (${allCheques.filter(c => c.status === 'REALIZED').length})`],
              ['covered', `Covered (${allCheques.filter(c => c.status === 'COVERED').length})`]
            ] as [ChequeFilter, string][]).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setChequeFilter(key)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${chequeFilter === key ? 'bg-brand-dark text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-auto border border-gray-100 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 sticky top-0 uppercase font-bold">
                <tr>
                  <th className="p-3.5">Cheque / Bank</th>
                  <th className="p-3.5">Customer & Invoice</th>
                  <th className="p-3.5">Cheque Date</th>
                  <th className="p-3.5 text-right">Amount</th>
                  <th className="p-3.5 text-center">Status</th>
                  <th className="p-3.5 text-center">Actions / Next Step</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredCheques.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-10 text-center text-gray-400 text-sm">No cheques found for this filter.</td>
                  </tr>
                ) : filteredCheques.map(c => {
                  const isDueOrOverdue = c.status === 'PENDING' && c.cheque_date && c.cheque_date <= today;
                  return (
                    <tr key={c.id} className={`${c.status === 'BOUNCED' ? 'bg-red-50/60' : isDueOrOverdue ? 'bg-amber-50/50' : 'hover:bg-gray-50/70'}`}>
                      <td className="p-3.5">
                        <p className="font-black text-brand-dark text-sm">#{c.cheque_no}</p>
                        <p className="text-gray-500">{c.bank_name || 'Bank N/A'}{c.branch_name ? ` · ${c.branch_name}` : ''}</p>
                        {c.replaces_cheque_no && (
                          <p className="text-[10px] font-bold text-blue-700 mt-0.5">Replaces bounced #{c.replaces_cheque_no}</p>
                        )}
                      </td>
                      <td className="p-3.5">
                        <p className="font-bold text-gray-800">{c.customer_name || 'Customer'}</p>
                        <p className="text-gray-500">{c.customer_phone || ''}</p>
                        {c.invoice_no && <span className="inline-block mt-1 px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-bold text-[10px]">{c.invoice_no}</span>}
                      </td>
                      <td className="p-3.5">
                        <p className={`font-black text-sm ${isDueOrOverdue ? 'text-red-600' : 'text-gray-800'}`}>{c.cheque_date || 'N/A'}</p>
                        {c.realized_at && <p className="text-[10px] text-emerald-700">Realized: {String(c.realized_at).slice(0, 10)}</p>}
                        {c.bounced_at && <p className="text-[10px] text-red-700">Bounced: {String(c.bounced_at).slice(0, 10)}</p>}
                      </td>
                      <td className="p-3.5 text-right font-black text-sm text-brand-dark">Rs. {Number(c.amount || 0).toLocaleString()}</td>
                      <td className="p-3.5 text-center">
                        {getStatusBadge(c)}
                        {c.bounce_reason && <p className="text-[10px] text-red-700 mt-1 max-w-[160px] mx-auto">{c.bounce_reason}</p>}
                        {c.status === 'COVERED' && c.covered_by_method && (
                          <p className="text-[10px] text-blue-800 font-bold mt-1">
                            Via {c.covered_by_method}{c.covered_by_cheque_no ? ` #${c.covered_by_cheque_no}` : ''} ({c.covered_by_status})
                          </p>
                        )}
                      </td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                          {c.status === 'PENDING' && (
                            <>
                              <button onClick={() => handleMarkRealized(c)} className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] flex items-center gap-1">
                                <CheckCircle2 size={12} /> Realized
                              </button>
                              <button onClick={() => { setBounceTarget(c); setBounceReason('Insufficient funds'); }} className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black text-[11px] flex items-center gap-1">
                                <XCircle size={12} /> Bounce
                              </button>
                            </>
                          )}
                          {c.status === 'BOUNCED' && (
                            <button onClick={() => openCoverModal(c)} className="px-3 py-1.5 rounded-lg bg-brand-primary hover:bg-brand-secondary text-white font-black text-[11px] flex items-center gap-1 shadow-sm">
                              <ArrowRightCircle size={12} /> Cover Payment
                            </button>
                          )}
                          {(c.status === 'REALIZED' || c.status === 'COVERED') && (
                            <span className="text-[11px] text-gray-400 font-semibold">Completed</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ALL PAYMENTS HISTORY */}
      {activeTab === 'history' && (
        <div className="flex-1 overflow-auto border border-gray-100 rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 text-gray-500 sticky top-0 uppercase font-bold">
              <tr>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Invoice</th>
                <th className="p-3.5">Method & Details</th>
                <th className="p-3.5 text-right">Amount</th>
                <th className="p-3.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {payments.length === 0 ? (
                <tr><td colSpan={6} className="p-10 text-center text-gray-400 text-sm">No credit payments recorded yet.</td></tr>
              ) : payments.map(p => (
                <tr key={p.id} className="hover:bg-gray-50/70">
                  <td className="p-3.5 text-gray-500">{String(p.created_at || '').slice(0, 16)}</td>
                  <td className="p-3.5 font-bold text-gray-800">{p.customer_name || 'N/A'}</td>
                  <td className="p-3.5 font-semibold text-gray-700">{p.invoice_no || 'General Account'}</td>
                  <td className="p-3.5">
                    <span className="font-black text-brand-dark">{p.method}</span>
                    {p.cheque_no && <span className="ml-1.5 text-gray-600">#{p.cheque_no} ({p.bank_name || 'Bank'}, Due {p.cheque_date})</span>}
                    {p.notes && <p className="text-[10px] text-gray-400 mt-0.5">{p.notes}</p>}
                  </td>
                  <td className="p-3.5 text-right font-black text-sm text-brand-dark">Rs. {Number(p.amount || 0).toLocaleString()}</td>
                  <td className="p-3.5 text-center">{getStatusBadge(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL: PAY / SETTLE CREDIT INVOICE (WITH CHEQUE) */}
      {showSettle && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 md:p-7 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-4 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-black text-brand-dark">Record Credit Payment</h3>
                <p className="text-xs text-gray-500">{showSettle.customer_name} · Total Outstanding: <strong className="text-red-600">Rs. {Number(showSettle.balance || 0).toLocaleString()}</strong></p>
              </div>
              <button onClick={() => setShowSettle(null)} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              {/* Select Credit Invoice */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Select Credit Invoice (Optional)</label>
                {invoicesLoading ? (
                  <p className="text-xs text-gray-400 py-2">Loading customer credit invoices...</p>
                ) : (
                  <select
                    value={selectedInvoiceId}
                    onChange={e => handleSelectInvoice(e.target.value)}
                    className="w-full border-2 border-gray-200 rounded-xl px-3.5 py-2.5 text-sm font-bold bg-gray-50 focus:border-brand-primary outline-none"
                  >
                    <option value="">General Account Settlement (No specific invoice)</option>
                    {customerInvoices.map(inv => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoice_no} — Total: Rs. {inv.total.toLocaleString()} | Due: Rs. {inv.remaining_due.toLocaleString()} [{inv.status}] ({String(inv.created_at || '').slice(0, 10)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Payment Method</label>
                <div className="grid grid-cols-4 gap-2">
                  {([
                    ['CHEQUE', 'Cheque', Landmark],
                    ['CASH', 'Cash', Banknote],
                    ['BANK_TRANSFER', 'Bank', CreditCard],
                    ['CARD', 'Card', CreditCard]
                  ] as const).map(([m, label, Icon]) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setPayMethod(m)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-black border-2 flex flex-col items-center gap-1 transition-all ${payMethod === m ? 'border-brand-primary bg-brand-primary/10 text-brand-secondary' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}
                    >
                      <Icon size={16} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Amount */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Amount (Rs.)</label>
                <input
                  type="number"
                  step="0.01"
                  value={settleAmount}
                  onChange={e => setSettleAmount(e.target.value)}
                  className="w-full border-2 border-brand-primary/30 rounded-xl px-4 py-2.5 text-lg font-black text-brand-dark bg-brand-bg outline-none focus:border-brand-primary"
                  required
                />
              </div>

              {/* Cheque Details */}
              {payMethod === 'CHEQUE' && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
                  <p className="text-xs font-black text-amber-900 flex items-center gap-1.5"><Landmark size={14} /> Cheque Details (Admin will be notified on due date)</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">Cheque Number *</label>
                      <input type="text" value={chequeNo} onChange={e => setChequeNo(e.target.value)} placeholder="e.g. 123456" className="w-full border border-amber-300 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:border-brand-primary" required />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">Cheque Due Date *</label>
                      <input type="date" value={chequeDate} onChange={e => setChequeDate(e.target.value)} className="w-full border border-amber-300 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:border-brand-primary" required />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">Bank Name</label>
                      <input type="text" value={bankName} onChange={e => setBankName(e.target.value)} placeholder="e.g. Sampath / Commercial / BOC" className="w-full border border-amber-300 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:border-brand-primary" />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-900 mb-1">Branch (Optional)</label>
                      <input type="text" value={branchName} onChange={e => setBranchName(e.target.value)} placeholder="e.g. Colombo" className="w-full border border-amber-300 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:border-brand-primary" />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Notes (Optional)</label>
                <input type="text" value={payNotes} onChange={e => setPayNotes(e.target.value)} placeholder="Additional reference or remarks" className="w-full border border-gray-200 rounded-xl px-3.5 py-2 text-sm bg-gray-50 outline-none focus:border-brand-primary" />
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowSettle(null)} className="flex-1 py-3 rounded-xl font-bold text-gray-500 bg-gray-100 hover:bg-gray-200">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-3 rounded-xl font-black text-white bg-brand-primary hover:bg-brand-secondary shadow-md disabled:opacity-50">
                  {submitting ? 'Saving...' : payMethod === 'CHEQUE' ? 'Save Pending Cheque' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MARK CHEQUE BOUNCED */}
      {bounceTarget && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-black text-red-700 flex items-center gap-2 mb-2"><XCircle size={20} /> Mark Cheque as Bounced</h3>
            <p className="text-xs text-gray-600 mb-4">
              Cheque <strong>#{bounceTarget.cheque_no}</strong> (Rs. <strong>{Number(bounceTarget.amount).toLocaleString()}</strong>) from <strong>{bounceTarget.customer_name}</strong> will be marked <strong>BOUNCED</strong> and the amount will be automatically added back to their credit balance.
            </p>
            <form onSubmit={handleConfirmBounce} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Bounce Reason</label>
                <select value={bounceReason} onChange={e => setBounceReason(e.target.value)} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm mb-2 bg-gray-50">
                  <option value="Insufficient funds">Insufficient funds</option>
                  <option value="Signature mismatch">Signature mismatch</option>
                  <option value="Payment stopped by drawer">Payment stopped by drawer</option>
                  <option value="Post-dated / Expired cheque">Post-dated / Expired cheque</option>
                  <option value="Account closed">Account closed</option>
                  <option value="Other bank return reason">Other bank return reason</option>
                </select>
                <input type="text" value={bounceReason} onChange={e => setBounceReason(e.target.value)} placeholder="Specify reason..." className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm" required />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => setBounceTarget(null)} className="flex-1 py-2.5 rounded-xl font-bold text-gray-600 bg-gray-100">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-xl font-black text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">Confirm Bounce</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COVER BOUNCED CHEQUE */}
      {coverTarget && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl">
            <div className="flex justify-between items-start mb-3 pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-black text-brand-dark">Cover Bounced Cheque</h3>
                <p className="text-xs text-gray-500">Original Cheque <strong>#{coverTarget.cheque_no}</strong> · Rs. {Number(coverTarget.amount).toLocaleString()} · {coverTarget.customer_name}</p>
              </div>
              <button onClick={() => setCoverTarget(null)} className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>

            <form onSubmit={handleCoverBouncedCheque} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Next Step / Replacement Method</label>
                <div className="grid grid-cols-4 gap-2">
                  {([
                    ['CASH', 'Cash'],
                    ['CHEQUE', 'New Cheque'],
                    ['BANK_TRANSFER', 'Bank'],
                    ['CARD', 'Card']
                  ] as const).map(([m, label]) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => setCoverMethod(m)}
                      className={`py-2 px-2 rounded-xl text-xs font-black border-2 transition-all ${coverMethod === m ? 'border-brand-primary bg-brand-primary/10 text-brand-secondary' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Covering Amount (Rs.)</label>
                <input type="number" step="0.01" value={coverAmount} onChange={e => setCoverAmount(e.target.value)} className="w-full border-2 border-brand-primary/30 rounded-xl px-4 py-2 text-lg font-black text-brand-dark bg-brand-bg" required />
              </div>

              {coverMethod === 'CHEQUE' && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-amber-900 mb-1">New Cheque # *</label>
                    <input type="text" value={coverChequeNo} onChange={e => setCoverChequeNo(e.target.value)} className="w-full border border-amber-300 rounded-xl px-3 py-1.5 text-sm bg-white" required />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-amber-900 mb-1">New Due Date *</label>
                    <input type="date" value={coverChequeDate} onChange={e => setCoverChequeDate(e.target.value)} className="w-full border border-amber-300 rounded-xl px-3 py-1.5 text-sm bg-white" required />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-amber-900 mb-1">Bank</label>
                    <input type="text" value={coverBankName} onChange={e => setCoverBankName(e.target.value)} className="w-full border border-amber-300 rounded-xl px-3 py-1.5 text-sm bg-white" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-amber-900 mb-1">Branch</label>
                    <input type="text" value={coverBranchName} onChange={e => setCoverBranchName(e.target.value)} className="w-full border border-amber-300 rounded-xl px-3 py-1.5 text-sm bg-white" />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Notes</label>
                <input type="text" value={coverNotes} onChange={e => setCoverNotes(e.target.value)} className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-gray-50" />
              </div>

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setCoverTarget(null)} className="flex-1 py-2.5 rounded-xl font-bold text-gray-600 bg-gray-100">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 rounded-xl font-black text-white bg-brand-primary hover:bg-brand-secondary shadow-md disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Save Covering Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ACCOUNT CREDIT HISTORY */}
      {detailAccount && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
              <div>
                <h3 className="text-xl font-bold text-brand-dark flex items-center gap-2">
                  <FileText size={20} className="text-brand-primary" />
                  {detailAccount.customer_name} — Credit History
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Phone: {detailAccount.phone || 'N/A'} · Credit Limit: Rs. {Number(detailAccount.credit_limit || 0).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-[10px] font-bold uppercase text-gray-400">Outstanding</p>
                  <p className="text-xl font-black text-red-600">Rs. {Number(detailAccount.balance || 0).toLocaleString()}</p>
                </div>
                <button onClick={handleResetOrAdjustBalance} className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100">
                  Adjust Balance
                </button>
                <button onClick={() => setDetailAccount(null)} className="p-2 rounded-full hover:bg-gray-200 text-gray-500">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-3">
              {detailLoading ? (
                <p className="text-center py-8 text-sm text-gray-500">Loading credit invoices and transactions...</p>
              ) : detailTxs.length === 0 ? (
                <div className="text-center py-10 text-gray-400">
                  <FileText size={40} className="mx-auto mb-2 opacity-30" />
                  <p className="text-sm font-medium text-gray-500">No linked credit invoices or transactions found.</p>
                </div>
              ) : (
                detailTxs.map((tx: any) => {
                  const key = String(tx.id);
                  const txType = String(tx.type || '').toUpperCase();
                  const isCharge = txType === 'CHARGE' || txType === 'BOUNCE';
                  const isExpanded = !!expandedTxIds[key];
                  const hasItems = tx.invoice && Array.isArray(tx.invoice.items) && tx.invoice.items.length > 0;
                  return (
                    <div key={key} className={`border rounded-2xl overflow-hidden ${tx.invoice_deleted ? 'border-rose-200 bg-rose-50/40' : txType === 'BOUNCE' ? 'border-red-200 bg-red-50/40' : 'border-gray-200 bg-white'}`}>
                      <div className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {hasItems ? (
                            <button onClick={() => setExpandedTxIds(prev => ({ ...prev, [key]: !prev[key] }))} className="p-1 rounded-lg hover:bg-gray-100 text-gray-500">
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </button>
                          ) : <span className="w-6" />}
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-brand-dark flex items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${txType === 'BOUNCE' ? 'bg-red-100 text-red-800' : isCharge ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{txType}</span>
                              <span className="truncate">{tx.notes || (tx.invoice ? tx.invoice.invoice_no : 'Transaction')}</span>
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{String(tx.created_at || '').slice(0, 16)}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className={`font-black text-sm ${isCharge ? 'text-red-600' : 'text-emerald-700'}`}>
                            {isCharge ? '+' : '-'} Rs. {Number(tx.amount || 0).toLocaleString()}
                          </span>
                          {typeof tx.id === 'number' && (
                            <button onClick={() => handleDeleteTransaction(tx)} className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50">
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                      {hasItems && isExpanded && (
                        <div className="bg-gray-50 border-t border-gray-100 px-6 py-3 text-xs space-y-1">
                          {tx.invoice.items.map((item: any, idx: number) => (
                            <div key={idx} className="flex justify-between text-gray-700">
                              <span>{item.name} × {item.quantity}</span>
                              <span className="font-bold">Rs. {(Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString()}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}