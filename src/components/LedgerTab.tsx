import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpDown,
  ArrowUpRight,
  Banknote,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  CreditCard,
  Edit3,
  Home,
  Layers,
  Percent,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  MonthComputedSummary,
  formatMonthLabel,
  getTodayDateString,
  round2,
} from '../../shared/calculations';
import {
  HogarCategoryDef,
  findHogarCategory,
  getAllHogarCategories,
} from '../../shared/hogarCategories';
import {
  DebtDefinition,
  EntryType,
  FixedBillTemplate,
  InvestmentDefinition,
  KakeiboPillar,
  LedgerEntry,
  MonthRecord,
  PaymentMethod,
  QuickExpensePreset,
  TransferDirection,
} from '../../shared/types';
import {
  KAKEIBO_PILLARS,
  formatMoney,
  formatShortDate,
  getDivisionColorClass,
  getDivisionLabel,
} from '../utils/format';
import { FixedBillsPanel } from './FixedBillsPanel';
import { HogarCategoryIcon } from './HogarCategoryIcon';

interface LedgerTabProps {
  month: MonthRecord;
  summary: MonthComputedSummary;
  investments: InvestmentDefinition[];
  debts: DebtDefinition[];
  fixedBills: FixedBillTemplate[];
  quickPresets: QuickExpensePreset[];
  customHogarCategories: HogarCategoryDef[];
  selectedDayFilter: string | null;
  onClearDayFilter: () => void;
  currencySymbol: string;
  currencyCode: string;
  onAddEntry: (payload: {
    date: string;
    type: EntryType;
    amount: number;
    paymentMethod: PaymentMethod;
    transferDirection?: TransferDirection;
    transferFee?: number;
    transferFeePercent?: number;
    concept: string;
    division: string;
    hogarCategoryId?: string;
    investmentId?: string;
    debtId?: string;
    pillar: KakeiboPillar;
    note?: string;
  }) => Promise<void>;
  onAddSplitEntry: (payload: {
    date?: string;
    type: 'expense' | 'income';
    efectivoAmount: number;
    transferenciaAmount: number;
    concept: string;
    division?: string;
    hogarCategoryId?: string;
    investmentId?: string;
    debtId?: string;
    pillar?: KakeiboPillar;
    note?: string;
  }) => Promise<void>;
  onCreateQuickPreset: (payload: {
    name: string;
    defaultAmount?: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
  }) => Promise<void>;
  onDeleteQuickPreset: (id: string) => Promise<void>;
  onUpdateEntry: (
    entryId: string,
    payload: {
      date?: string;
      type?: EntryType;
      amount?: number;
      paymentMethod?: PaymentMethod;
      transferDirection?: TransferDirection;
      transferFee?: number;
      transferFeePercent?: number;
      concept?: string;
      division?: string;
      hogarCategoryId?: string;
      investmentId?: string;
      debtId?: string;
      pillar?: KakeiboPillar;
      note?: string;
    }
  ) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onSaveReflection: (reflection: MonthRecord['reflection']) => Promise<void>;
  onOpenAdjustModal: (channel?: PaymentMethod) => void;
  onOpenSalaryModal: () => void;
  onNavigateTab: (tab: 'envelopes' | 'investments' | 'debts' | 'goals' | 'reports') => void;
  onCreateFixedBill: (payload: {
    name: string;
    defaultAmount: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
    dayOfMonth?: number;
  }) => Promise<void>;
  onDeleteFixedBill: (id: string) => Promise<void>;
  onPayFixedBill: (
    billId: string,
    opts?: { amount?: number; paymentMethod?: PaymentMethod }
  ) => Promise<void>;
  onPayAllPendingFixedBills: () => Promise<void>;
}

export const LedgerTab: React.FC<LedgerTabProps> = ({
  month,
  summary,
  investments,
  debts,
  fixedBills,
  quickPresets,
  customHogarCategories,
  selectedDayFilter,
  onClearDayFilter,
  currencySymbol,
  currencyCode,
  onAddEntry,
  onAddSplitEntry,
  onCreateQuickPreset,
  onDeleteQuickPreset,
  onUpdateEntry,
  onDeleteEntry,
  onSaveReflection,
  onOpenAdjustModal,
  onOpenSalaryModal,
  onNavigateTab,
  onCreateFixedBill,
  onDeleteFixedBill,
  onPayFixedBill,
  onPayAllPendingFixedBills,
}) => {
  const allHogarCategories = useMemo(
    () => getAllHogarCategories(customHogarCategories),
    [customHogarCategories]
  );

  const defaultDateForMonth = useMemo(() => {
    if (selectedDayFilter && selectedDayFilter.startsWith(month.monthKey)) {
      return selectedDayFilter;
    }
    const today = getTodayDateString();
    if (today.startsWith(month.monthKey)) return today;
    return `${month.monthKey}-01`;
  }, [month.monthKey, selectedDayFilter]);

  const [entryMode, setEntryMode] = useState<'expense' | 'income' | 'channel_transfer'>('expense');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [isSplitPayment, setIsSplitPayment] = useState(false);
  const [splitEfStr, setSplitEfStr] = useState('');
  const [splitTrStr, setSplitTrStr] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetNameStr, setPresetNameStr] = useState('');
  const [presetAmtStr, setPresetAmtStr] = useState('');
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const [transferDirection, setTransferDirection] =
    useState<TransferDirection>('transf_to_cash');

  // Improvement #1: Commission % vs Fixed Amount ($)
  const [feeInputMode, setFeeInputMode] = useState<'percent' | 'fixed'>('percent');
  const [transferFeeStr, setTransferFeeStr] = useState('');

  // Solo mostrar en el menú desplegable las categorías de Gastos del Hogar con presupuesto asignado este mes
  const budgetedHogarOptions = useMemo(() => {
    const spentByCat: Record<string, number> = {};
    for (const e of month.entries) {
      if (e.type === 'expense' && e.division === 'hogar' && e.hogarCategoryId) {
        spentByCat[e.hogarCategoryId] = round2((spentByCat[e.hogarCategoryId] || 0) + e.amount);
      }
    }

    const plannedByCat: Record<string, number> = {};
    for (const item of month.allocations.hogarItems || []) {
      const amt = round2(Number(item.amount) || 0);
      if (amt <= 0) continue;
      let matchedId = item.hogarCategoryId;
      if (!matchedId && item.name?.trim()) {
        const byName = allHogarCategories.find(
          (c) => c.name.toLowerCase() === item.name.trim().toLowerCase()
        );
        if (byName) matchedId = byName.id;
      }
      if (matchedId) {
        plannedByCat[matchedId] = round2((plannedByCat[matchedId] || 0) + amt);
      }
    }

    return allHogarCategories
      .filter((c) => (plannedByCat[c.id] || 0) > 0)
      .map((cat) => {
        const planned = plannedByCat[cat.id] || 0;
        const spent = spentByCat[cat.id] || 0;
        const remaining = round2(planned - spent);
        return { cat, planned, spent, remaining };
      });
  }, [allHogarCategories, month.allocations.hogarItems, month.entries]);

  const [concept, setConcept] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [division, setDivision] = useState<string>('hogar');
  const [hogarCategoryId, setHogarCategoryId] = useState<string>(
    () => budgetedHogarOptions[0]?.cat.id || ''
  );
  const [isHogarDropdownOpen, setIsHogarDropdownOpen] = useState<boolean>(false);
  const hogarDropdownRef = useRef<HTMLDivElement | null>(null);
  const [investmentId, setInvestmentId] = useState<string>('');
  const [debtId, setDebtId] = useState<string>('');
  const [pillar, setPillar] = useState<KakeiboPillar>('supervivencia');
  const [date, setDate] = useState<string>(defaultDateForMonth);
  const [note, setNote] = useState<string>('');
  const [showNoteField, setShowNoteField] = useState(false);
  const [showEnvelopeDetails, setShowEnvelopeDetails] = useState(false);
  const [showReflectionDrawer, setShowReflectionDrawer] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterDivision, setFilterDivision] = useState('all');
  const [filterChannel, setFilterChannel] = useState<'all' | 'efectivo' | 'transferencia'>('all');
  const [orderAsc, setOrderAsc] = useState(true);

  // Edit Modal State
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [editConcept, setEditConcept] = useState('');
  const [editAmountStr, setEditAmountStr] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('efectivo');
  const [editTransferDirection, setEditTransferDirection] =
    useState<TransferDirection>('transf_to_cash');
  const [editFeeMode, setEditFeeMode] = useState<'percent' | 'fixed'>('percent');
  const [editFeeStr, setEditFeeStr] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editDivision, setEditDivision] = useState('');
  const [editHogarCategoryId, setEditHogarCategoryId] = useState('');
  const [editInvestmentId, setEditInvestmentId] = useState('');
  const [editDebtId, setEditDebtId] = useState('');
  const [editPillar, setEditPillar] = useState<KakeiboPillar>('supervivencia');
  const [editNote, setEditNote] = useState('');

  const [howMuchCanISave, setHowMuchCanISave] = useState(month.reflection.howMuchCanISave || '');
  const [improvementPlan, setImprovementPlan] = useState(month.reflection.improvementPlan || '');
  const [closingNotes, setClosingNotes] = useState(month.reflection.closingNotes || '');
  const [mood, setMood] = useState<MonthRecord['reflection']['mood']>(month.reflection.mood || '');
  const [savingReflection, setSavingReflection] = useState(false);

  useEffect(() => {
    setDate(defaultDateForMonth);
  }, [defaultDateForMonth]);

  useEffect(() => {
    setHowMuchCanISave(month.reflection.howMuchCanISave || '');
    setImprovementPlan(month.reflection.improvementPlan || '');
    setClosingNotes(month.reflection.closingNotes || '');
    setMood(month.reflection.mood || '');
  }, [month.monthKey, month.reflection]);

  const activeInvestments = useMemo(() => investments.filter((i) => i.active), [investments]);
  const payableDebts = useMemo(
    () => debts.filter((d) => d.active && d.kind === 'payable'),
    [debts]
  );

  useEffect(() => {
    if (division === 'inversiones' && !investmentId && activeInvestments.length > 0) {
      setInvestmentId(activeInvestments[0].id);
    }
  }, [division, investmentId, activeInvestments]);

  // Mantener la categoría seleccionada sincronizada con las que tienen presupuesto asignado este mes
  useEffect(() => {
    if (budgetedHogarOptions.length === 0) {
      if (hogarCategoryId !== '') {
        setHogarCategoryId('');
      }
      return;
    }
    if (
      hogarCategoryId !== '' &&
      !budgetedHogarOptions.some((opt) => opt.cat.id === hogarCategoryId)
    ) {
      setHogarCategoryId(budgetedHogarOptions[0].cat.id);
    }
  }, [budgetedHogarOptions, hogarCategoryId]);

  // Cerrar el menú desplegable compacto de categorías al hacer clic fuera o presionar Escape
  useEffect(() => {
    if (!isHogarDropdownOpen) return;
    const onDocMouseDown = (ev: MouseEvent) => {
      if (hogarDropdownRef.current && !hogarDropdownRef.current.contains(ev.target as Node)) {
        setIsHogarDropdownOpen(false);
      }
    };
    const onDocKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsHogarDropdownOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onDocKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onDocKeyDown);
    };
  }, [isHogarDropdownOpen]);

  const handleModeChange = (nextMode: 'expense' | 'income' | 'channel_transfer') => {
    setEntryMode(nextMode);
    setIsHogarDropdownOpen(false);
    if (nextMode === 'income') {
      setDivision('general');
      setPillar('ingreso');
    } else if (nextMode === 'channel_transfer') {
      setDivision('bolsillo');
      setPillar('traspaso');
    } else {
      setDivision('hogar');
      setPillar('supervivencia');
    }
  };

  const handleDivisionChange = (nextDiv: string) => {
    setDivision(nextDiv);
    setIsHogarDropdownOpen(false);
    if (nextDiv === 'inversiones' || nextDiv === 'deudas') {
      setPillar('patrimonio');
    } else if (nextDiv === 'bolsillo') {
      setPillar('opcional');
    } else if (nextDiv === 'hogar' || nextDiv === 'manutenciones') {
      setPillar('supervivencia');
    }
  };

  const handleSelectHogarCatInComposer = (cat: HogarCategoryDef | null) => {
    const prevCat = findHogarCategory(hogarCategoryId, customHogarCategories);
    if (!cat) {
      setHogarCategoryId('');
      if (prevCat && concept.trim() === prevCat.name) {
        setConcept('');
      }
    } else {
      setHogarCategoryId(cat.id);
      if (!concept.trim() || (prevCat && concept.trim() === prevCat.name)) {
        setConcept(cat.name);
      }
    }
    setIsHogarDropdownOpen(false);
  };

  // Live calculation for channel_transfer with % or fixed commission
  const transferCalc = useMemo(() => {
    const amt = Math.max(0, parseFloat(amountStr) || 0);
    const rawFee = Math.max(0, parseFloat(transferFeeStr) || 0);
    const feeAmt =
      feeInputMode === 'percent' ? round2((amt * rawFee) / 100) : round2(rawFee);
    const feePct =
      feeInputMode === 'percent'
        ? round2(rawFee)
        : amt > 0
        ? round2((feeAmt / amt) * 100)
        : 0;
    const netReceived = round2(Math.max(0, amt - feeAmt));
    return { amt, feeAmt, feePct, netReceived };
  }, [amountStr, transferFeeStr, feeInputMode]);

  const splitTotal = useMemo(() => {
    const ef = Math.max(0, parseFloat(splitEfStr) || 0);
    const tr = Math.max(0, parseFloat(splitTrStr) || 0);
    return round2(ef + tr);
  }, [splitEfStr, splitTrStr]);

  const handleApplyQuickPreset = (preset: QuickExpensePreset) => {
    setEntryMode('expense');
    setIsSplitPayment(false);
    setPaymentMethod(preset.paymentMethod);
    setConcept(preset.name);
    setDivision(preset.division);
    if (preset.hogarCategoryId) {
      setHogarCategoryId(preset.hogarCategoryId);
    }
    setPillar(preset.pillar);
    setAmountStr(preset.defaultAmount && preset.defaultAmount > 0 ? String(preset.defaultAmount) : '');
    setTimeout(() => {
      amountInputRef.current?.focus();
    }, 20);
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();

    const selectedCat = findHogarCategory(hogarCategoryId, customHogarCategories);
    const selectedDebt = debts.find((d) => d.id === debtId);
    const defaultConcept =
      entryMode === 'channel_transfer'
        ? transferDirection === 'transf_to_cash'
          ? 'Extracción / Cambio de Transferencia a Efectivo'
          : 'Depósito / Paso de Efectivo a Transferencia'
        : entryMode === 'expense' && division === 'hogar' && selectedCat
        ? selectedCat.name
        : entryMode === 'expense' && division === 'deudas' && selectedDebt
        ? `Abono: ${selectedDebt.name}`
        : '';

    const finalConcept = concept.trim() || defaultConcept;
    if (!finalConcept) return;

    if (entryMode !== 'channel_transfer' && isSplitPayment) {
      const ef = round2(Math.max(0, parseFloat(splitEfStr) || 0));
      const tr = round2(Math.max(0, parseFloat(splitTrStr) || 0));
      if (ef + tr <= 0) return;

      setSubmitting(true);
      try {
        await onAddSplitEntry({
          date,
          type: entryMode === 'income' ? 'income' : 'expense',
          efectivoAmount: ef,
          transferenciaAmount: tr,
          concept: finalConcept,
          division: entryMode === 'income' ? 'general' : division,
          hogarCategoryId:
            entryMode === 'expense' && division === 'hogar'
              ? hogarCategoryId || undefined
              : undefined,
          investmentId:
            entryMode === 'expense' && division === 'inversiones'
              ? investmentId || undefined
              : undefined,
          debtId:
            entryMode === 'expense' && division === 'deudas'
              ? debtId || undefined
              : undefined,
          pillar: entryMode === 'income' ? 'ingreso' : pillar,
          note: note.trim() || undefined,
        });
        setConcept('');
        setSplitEfStr('');
        setSplitTrStr('');
        setNote('');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const numeric = parseFloat(amountStr);
    if (Number.isNaN(numeric) || numeric <= 0) return;

    setSubmitting(true);
    try {
      await onAddEntry({
        date,
        type: entryMode,
        amount: numeric,
        paymentMethod,
        transferDirection: entryMode === 'channel_transfer' ? transferDirection : undefined,
        transferFee: entryMode === 'channel_transfer' ? transferCalc.feeAmt : undefined,
        transferFeePercent:
          entryMode === 'channel_transfer' && transferCalc.feePct > 0
            ? transferCalc.feePct
            : undefined,
        concept: finalConcept,
        division:
          entryMode === 'income'
            ? 'general'
            : entryMode === 'channel_transfer'
            ? 'bolsillo'
            : division,
        hogarCategoryId:
          entryMode === 'expense' && division === 'hogar'
            ? hogarCategoryId || undefined
            : undefined,
        investmentId:
          entryMode === 'expense' && division === 'inversiones'
            ? investmentId || undefined
            : undefined,
        debtId:
          entryMode === 'expense' && division === 'deudas'
            ? debtId || undefined
            : undefined,
        pillar:
          entryMode === 'income'
            ? 'ingreso'
            : entryMode === 'channel_transfer'
            ? 'traspaso'
            : pillar,
        note: note.trim() || undefined,
      });
      setConcept('');
      setAmountStr('');
      setTransferFeeStr('');
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (entry: LedgerEntry) => {
    setEditingEntry(entry);
    setEditConcept(entry.concept);
    setEditAmountStr(String(entry.amount));
    setEditPaymentMethod(entry.paymentMethod || 'efectivo');
    setEditTransferDirection(entry.transferDirection || 'transf_to_cash');
    if (entry.transferFeePercent && entry.transferFeePercent > 0) {
      setEditFeeMode('percent');
      setEditFeeStr(String(entry.transferFeePercent));
    } else if (entry.transferFee && entry.transferFee > 0) {
      setEditFeeMode('fixed');
      setEditFeeStr(String(entry.transferFee));
    } else {
      setEditFeeMode('percent');
      setEditFeeStr('');
    }
    setEditDate(entry.date);
    setEditDivision(entry.division);
    setEditHogarCategoryId(entry.hogarCategoryId || '');
    setEditInvestmentId(entry.investmentId || '');
    setEditDebtId(entry.debtId || '');
    setEditPillar(entry.pillar);
    setEditNote(entry.note || '');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const numeric = parseFloat(editAmountStr);
    if (Number.isNaN(numeric) || numeric <= 0) return;

    let nextFeeAmt: number | undefined;
    let nextFeePct: number | undefined;
    if (editingEntry.type === 'channel_transfer') {
      const rawFee = Math.max(0, parseFloat(editFeeStr) || 0);
      nextFeeAmt =
        editFeeMode === 'percent' ? round2((numeric * rawFee) / 100) : round2(rawFee);
      nextFeePct =
        editFeeMode === 'percent'
          ? round2(rawFee)
          : numeric > 0
          ? round2((nextFeeAmt / numeric) * 100)
          : 0;
    }

    await onUpdateEntry(editingEntry.id, {
      concept: editConcept.trim() || editingEntry.concept,
      amount: numeric,
      paymentMethod: editPaymentMethod,
      transferDirection:
        editingEntry.type === 'channel_transfer' ? editTransferDirection : undefined,
      transferFee: nextFeeAmt,
      transferFeePercent: nextFeePct,
      date: editDate,
      division: editDivision,
      hogarCategoryId: editDivision === 'hogar' ? editHogarCategoryId || undefined : undefined,
      investmentId: editDivision === 'inversiones' ? editInvestmentId || undefined : undefined,
      debtId: editDivision === 'deudas' ? editDebtId || undefined : undefined,
      pillar: editPillar,
      note: editNote,
    });
    setEditingEntry(null);
  };

  const handleSaveReflectionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReflection(true);
    try {
      await onSaveReflection({
        howMuchCanISave,
        improvementPlan,
        closingNotes,
        mood,
      });
    } finally {
      setSavingReflection(false);
    }
  };

  const invNameMap = useMemo(
    () => new Map(investments.map((i) => [i.id, i.name])),
    [investments]
  );

  const debtNameMap = useMemo(
    () => new Map(debts.map((d) => [d.id, d.name])),
    [debts]
  );

  const visibleEntries = useMemo(() => {
    const base = orderAsc ? summary.ledgerAscending : summary.ledgerDescending;
    return base.filter((row) => {
      if (selectedDayFilter && row.date !== selectedDayFilter) return false;
      if (filterDivision !== 'all' && row.division !== filterDivision) return false;
      if (filterChannel !== 'all') {
        if (row.type !== 'channel_transfer' && row.paymentMethod !== filterChannel) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const invName = row.investmentId ? invNameMap.get(row.investmentId) || '' : '';
        const debtName = row.debtId ? debtNameMap.get(row.debtId) || '' : '';
        const catObj = findHogarCategory(row.hogarCategoryId, customHogarCategories);
        return (
          row.concept.toLowerCase().includes(q) ||
          (row.note || '').toLowerCase().includes(q) ||
          invName.toLowerCase().includes(q) ||
          debtName.toLowerCase().includes(q) ||
          (catObj?.name.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [
    summary,
    orderAsc,
    selectedDayFilter,
    filterDivision,
    filterChannel,
    searchQuery,
    invNameMap,
    debtNameMap,
    customHogarCategories,
  ]);

  const activeEnvelopeList = [
    summary.envelopes.hogar,
    summary.envelopes.deudas,
    ...(month.hasManutenciones ? [summary.envelopes.manutenciones] : []),
    summary.envelopes.inversiones,
    ...summary.envelopes.custom,
    summary.envelopes.bolsillo,
  ];

  const maxWeekExpense = Math.max(
    1,
    ...summary.weeklyBreakdown.map((w) => Math.max(w.expense, w.income))
  );

  const activeHogarCat = findHogarCategory(hogarCategoryId, customHogarCategories);

  return (
    <div className="ledger-tab-root">
      {/* 1. Clean 4-Card Monthly Overview (shown exclusively here on Libro Diario) */}
      <section className="hero-grid">
        <div
          className={`neon-card ${
            summary.currentGeneralBalance < 0 ? 'card-magenta' : 'card-cyan'
          }`}
        >
          <div className="kpi-header">
            <span className="kpi-label">Saldo Disponible</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ padding: '3px 8px', fontSize: '0.73rem' }}
              onClick={() => onOpenAdjustModal('efectivo')}
            >
              Cuadrar
            </button>
          </div>

          <div
            className={`kpi-value ${
              summary.currentGeneralBalance < 0 ? 'text-magenta' : 'text-cyan'
            }`}
            style={{ marginBottom: '8px' }}
          >
            {formatMoney(summary.currentGeneralBalance, currencySymbol)}
          </div>

          <div className="channel-mini-grid">
            <div
              className="channel-mini-box"
              title="Clic para ajustar tu Efectivo"
              onClick={() => onOpenAdjustModal('efectivo')}
            >
              <div className="channel-mini-title text-emerald">
                <Banknote size={12} /> Efectivo
              </div>
              <div
                className={`mono channel-mini-amount ${
                  summary.currentEfectivoBalance < 0 ? 'text-magenta' : 'text-emerald'
                }`}
              >
                {formatMoney(summary.currentEfectivoBalance, currencySymbol)}
              </div>
            </div>

            <div
              className="channel-mini-box"
              title="Clic para ajustar tu saldo en Transferencia"
              onClick={() => onOpenAdjustModal('transferencia')}
            >
              <div className="channel-mini-title text-violet">
                <Smartphone size={12} /> Transf.
              </div>
              <div
                className={`mono channel-mini-amount ${
                  summary.currentTransferenciaBalance < 0 ? 'text-magenta' : 'text-violet'
                }`}
              >
                {formatMoney(summary.currentTransferenciaBalance, currencySymbol)}
              </div>
            </div>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Salario y Base del Mes</span>
            <button
              type="button"
              className="icon-btn"
              title="Configurar salario y monedas"
              onClick={onOpenSalaryModal}
            >
              <Settings size={14} />
            </button>
          </div>
          <div className="kpi-value">{formatMoney(summary.salary, currencySymbol)}</div>
          <div className="kpi-sub">
            <span>
              Efec:{' '}
              <strong className="mono text-emerald">
                {formatMoney(summary.salaryEfectivo, currencySymbol)}
              </strong>
            </span>
            <span>
              Transf:{' '}
              <strong className="mono text-violet">
                {formatMoney(summary.salaryTransferencia, currencySymbol)}
              </strong>
            </span>
          </div>
          <div className="kpi-sub" style={{ marginTop: '4px' }}>
            <span>
              Capital del mes:{' '}
              <strong className="mono text-cyan">
                {formatMoney(summary.grossAvailableForMonth, currencySymbol)}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Presupuesto Asignado</span>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ padding: '2px 8px', fontSize: '0.71rem' }}
              onClick={() => setShowEnvelopeDetails((v) => !v)}
            >
              {showEnvelopeDetails ? 'Ocultar' : 'Detalle'}
            </button>
          </div>
          <div className="kpi-value text-violet" title={formatMoney(summary.committedBudgetTotal, currencySymbol)}>
            {formatMoney(summary.committedBudgetTotal, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Gastado:{' '}
              <strong className="mono">
                {formatMoney(summary.totalOutflowAll, currencySymbol)}
              </strong>
            </span>
            <span>
              Inversiones:{' '}
              <strong className="mono text-violet">
                {formatMoney(summary.envelopes.inversiones.planned, currencySymbol)}
              </strong>
            </span>
          </div>
        </div>

        <div
          className={`neon-card ${
            summary.budgetDeficit > 0
              ? 'card-magenta'
              : summary.pocketMoneyRemaining > 0
                ? 'card-emerald'
                : ''
          }`}
        >
          <div className="kpi-header">
            <span className="kpi-label">
              <Coins size={14} className="text-emerald" /> Dinero Libre
            </span>
          </div>
          <div
            className={`kpi-value ${
              summary.budgetDeficit > 0
                ? 'text-magenta'
                : summary.pocketMoneyRemaining > 0
                  ? 'text-emerald'
                  : ''
            }`}
            title={
              summary.budgetDeficit > 0
                ? formatMoney(-summary.budgetDeficit, currencySymbol)
                : formatMoney(summary.pocketMoneyRemaining, currencySymbol)
            }
          >
            {summary.budgetDeficit > 0
              ? formatMoney(-summary.budgetDeficit, currencySymbol)
              : formatMoney(summary.pocketMoneyRemaining, currencySymbol)}
          </div>
          <div className="kpi-sub">
            {summary.budgetDeficit > 0 ? (
              <span className="text-magenta">Exceso sobre el capital del mes</span>
            ) : summary.pocketMoneyPlanned > 0 ? (
              <>
                <span>
                  Inicial:{' '}
                  <strong className="mono">
                    {formatMoney(summary.pocketMoneyPlanned, currencySymbol)}
                  </strong>
                </span>
                <span>
                  Usado:{' '}
                  <strong className="mono">
                    {formatMoney(summary.pocketMoneySpent, currencySymbol)}
                  </strong>
                </span>
              </>
            ) : (
              <span>Sin remanente libre asignado</span>
            )}
          </div>
        </div>
      </section>

      {/* Collapsible Live Envelopes Strip (no longer crowding the screen unless expanded) */}
      {showEnvelopeDetails && (
        <div className="envelope-strip">
          {activeEnvelopeList.map((env) => {
            const fillClass = env.isOverBudget
              ? 'fill-magenta'
              : env.id === 'bolsillo'
                ? 'fill-emerald'
                : env.id === 'inversiones'
                  ? 'fill-violet'
                  : env.id === 'hogar'
                    ? 'fill-amber'
                    : 'fill-cyan';

            return (
              <div key={env.id} className="envelope-mini-card">
                <div className="envelope-mini-top">
                  <span>{env.label}</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {env.percentUsed}%
                  </span>
                </div>
                <div className="envelope-mini-amounts">
                  <span
                    className={`envelope-mini-rem ${
                      env.remaining < 0
                        ? 'text-magenta'
                        : env.id === 'bolsillo'
                          ? 'text-emerald'
                          : ''
                    }`}
                  >
                    {formatMoney(env.remaining, currencySymbol)}
                  </span>
                  <span className="envelope-mini-plan">
                    de {formatMoney(env.planned, currencySymbol)}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${fillClass}`}
                    style={{ width: `${Math.min(100, Math.max(0, env.percentUsed))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Asistente rápido de Inicio de Mes (cuando el mes recién comienza) */}
      {month.entries.length === 0 && month.salary === 0 && (
        <div className="month-kickoff-banner">
          <div>
            <strong>Asistente de Inicio de Mes ({formatMonthLabel(month.monthKey)})</strong>
            <span>
              Tu saldo arrastrado ya está listo ({formatMoney(summary.openingBalance, currencySymbol)}).
              Configura tu ingreso o presupuesto del mes en 1 clic:
            </span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-sm btn-emerald" onClick={onOpenSalaryModal}>
              + Registrar Sueldo del Mes
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onNavigateTab('envelopes')}
            >
              Revisar Presupuesto del Mes
            </button>
          </div>
        </div>
      )}

      {/* Pagos Fijos del Mes en 1 Clic */}
      <FixedBillsPanel
        month={month}
        fixedBills={fixedBills}
        budgetedHogarCategories={budgetedHogarOptions.map((o) => o.cat)}
        currencySymbol={currencySymbol}
        onCreateFixedBill={onCreateFixedBill}
        onDeleteFixedBill={onDeleteFixedBill}
        onPayFixedBill={onPayFixedBill}
        onPayAllPending={onPayAllPendingFixedBills}
      />

      {/* Quick Entry Composer */}
      <div className="composer-panel">
        <div className="composer-top">
          <div className="composer-control-groups">
            <div className="type-switch" data-tour="ledger-entry-kind">
              <button
                type="button"
                className={`type-switch-btn ${entryMode === 'expense' ? 'active-expense' : ''}`}
                onClick={() => handleModeChange('expense')}
              >
                <ArrowDownRight size={15} /> Gasto (-)
              </button>
              <button
                type="button"
                className={`type-switch-btn ${entryMode === 'income' ? 'active-income' : ''}`}
                onClick={() => handleModeChange('income')}
              >
                <ArrowUpRight size={15} /> Ingreso (+)
              </button>
              <button
                type="button"
                className={`type-switch-btn ${
                  entryMode === 'channel_transfer' ? 'active-transfer' : ''
                }`}
                onClick={() => handleModeChange('channel_transfer')}
              >
                <ArrowLeftRight size={15} /> Pasar Efectivo ⇄ Transf.
              </button>
            </div>

            {entryMode !== 'channel_transfer' && (
              <div
                className="type-switch"
                data-tour="ledger-payment-kind"
                title="Elige Efectivo, Transferencia o Pago Mixto (ambos en la misma operación)"
              >
                <button
                  type="button"
                  className={`type-switch-btn ${
                    !isSplitPayment && paymentMethod === 'efectivo' ? 'active-income' : ''
                  }`}
                  onClick={() => {
                    setIsSplitPayment(false);
                    setPaymentMethod('efectivo');
                  }}
                >
                  <Banknote size={15} /> Efectivo
                </button>
                <button
                  type="button"
                  className={`type-switch-btn ${
                    !isSplitPayment && paymentMethod === 'transferencia' ? 'active-transfer' : ''
                  }`}
                  onClick={() => {
                    setIsSplitPayment(false);
                    setPaymentMethod('transferencia');
                  }}
                >
                  <Smartphone size={15} /> Transferencia
                </button>
                <button
                  type="button"
                  className={`type-switch-btn ${isSplitPayment ? 'active-transfer' : ''}`}
                  onClick={() => setIsSplitPayment(true)}
                  title="Pagar o cobrar una parte en Efectivo y otra parte por Transferencia"
                >
                  <Sparkles size={14} /> Mixto
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setShowNoteField((v) => !v)}
            >
              {showNoteField ? 'Ocultar nota' : '+ Nota'}
            </button>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-cyan"
            data-tour="ledger-balance-adjust"
            onClick={() => onOpenAdjustModal()}
          >
            <SlidersHorizontal size={14} /> Cuadrar Saldo
          </button>
        </div>

        {/* Fichas Rápidas de Gastos Cotidianos (1 Clic) */}
        {entryMode === 'expense' && (
          <div className="quick-presets-strip" data-tour="ledger-quick-presets">
            <span className="quick-presets-label">
              <Sparkles size={13} className="text-amber" /> Frecuentes:
            </span>

            {quickPresets.map((p) => (
              <div key={p.id} className="quick-preset-chip">
                <button
                  type="button"
                  className="quick-preset-main-btn"
                  onClick={() => handleApplyQuickPreset(p)}
                  title={`Rellenar ${p.name} (${
                    p.paymentMethod === 'transferencia' ? 'Transf.' : 'Efectivo'
                  })`}
                >
                  <span>{p.name}</span>
                  {p.defaultAmount && p.defaultAmount > 0 ? (
                    <strong className="mono">
                      {formatMoney(p.defaultAmount, currencySymbol)}
                    </strong>
                  ) : null}
                </button>
                <button
                  type="button"
                  className="quick-preset-del-btn"
                  title="Quitar ficha rápida"
                  onClick={() => onDeleteQuickPreset(p.id)}
                >
                  <X size={11} />
                </button>
              </div>
            ))}

            {!showPresetForm ? (
              <button
                type="button"
                className="quick-preset-add-trigger"
                onClick={() => {
                  const selCat = findHogarCategory(hogarCategoryId, customHogarCategories);
                  setPresetNameStr(concept.trim() || selCat?.name || '');
                  setPresetAmtStr(amountStr);
                  setShowPresetForm(true);
                }}
              >
                <Plus size={12} /> Nueva ficha
              </button>
            ) : (
              <div className="quick-preset-inline-form">
                <input
                  type="text"
                  className="neon-input"
                  style={{ width: '145px', padding: '4px 8px', fontSize: '0.78rem' }}
                  placeholder="Ej. Pasaje, Pan..."
                  value={presetNameStr}
                  onChange={(e) => setPresetNameStr(e.target.value)}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="neon-input mono-input"
                  style={{ width: '95px', padding: '4px 8px', fontSize: '0.78rem' }}
                  placeholder="Monto opc."
                  value={presetAmtStr}
                  onChange={(e) => setPresetAmtStr(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-sm btn-emerald"
                  style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                  onClick={async () => {
                    if (!presetNameStr.trim()) return;
                    await onCreateQuickPreset({
                      name: presetNameStr.trim(),
                      defaultAmount: Math.max(0, parseFloat(presetAmtStr) || 0),
                      paymentMethod,
                      division,
                      hogarCategoryId: division === 'hogar' ? hogarCategoryId : undefined,
                      pillar,
                    });
                    setPresetNameStr('');
                    setPresetAmtStr('');
                    setShowPresetForm(false);
                  }}
                >
                  <Check size={12} /> Guardar
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                  onClick={() => setShowPresetForm(false)}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}

        {/* Desglose de Pago Mixto (Efectivo + Transferencia a la vez) */}
        {entryMode !== 'channel_transfer' && isSplitPayment && (
          <div className="split-payment-box">
            <div>
              <label className="field-label" style={{ color: 'var(--neon-emerald)' }}>
                <Banknote size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Parte en Efectivo ({currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="neon-input mono-input"
                placeholder="0.00"
                value={splitEfStr}
                onChange={(e) => setSplitEfStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" style={{ color: 'var(--neon-violet)' }}>
                <Smartphone size={13} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Parte en Transferencia ({currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="neon-input mono-input"
                placeholder="0.00"
                value={splitTrStr}
                onChange={(e) => setSplitTrStr(e.target.value)}
              />
            </div>

            <div className="split-payment-total">
              <span className="field-label" style={{ marginBottom: '2px' }}>
                Total de la operación
              </span>
              <strong className="mono text-cyan" style={{ fontSize: '1.08rem' }}>
                {formatMoney(splitTotal, currencySymbol)}
              </strong>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmitEntry} data-tour="ledger-entry-form">
          {entryMode === 'channel_transfer' ? (
            <div>
              <div className="composer-transfer-grid">
                <div>
                  <label className="field-label">Dirección del cambio</label>
                  <select
                    className="neon-select"
                    value={transferDirection}
                    onChange={(e) => setTransferDirection(e.target.value as TransferDirection)}
                  >
                    <option value="transf_to_cash">
                      Transferencia → Efectivo (Caja Extra / Cambio)
                    </option>
                    <option value="cash_to_transf">
                      Efectivo → Transferencia (Depósito / Tarjeta)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="field-label">Monto que sale ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="neon-input mono-input"
                    placeholder="0.00"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                  />
                </div>

                {/* Improvement #1: Commission with % or $ toggle */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}
                  >
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      Comisión ({feeInputMode === 'percent' ? '%' : currencySymbol})
                    </label>
                    <div className="mini-fee-toggle">
                      <button
                        type="button"
                        className={feeInputMode === 'percent' ? 'active' : ''}
                        onClick={() => setFeeInputMode('percent')}
                        title="Calcular comisión por porcentaje (%)"
                      >
                        %
                      </button>
                      <button
                        type="button"
                        className={feeInputMode === 'fixed' ? 'active' : ''}
                        onClick={() => setFeeInputMode('fixed')}
                        title="Ingresar comisión como monto fijo"
                      >
                        {currencySymbol}
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="neon-input mono-input"
                    placeholder={feeInputMode === 'percent' ? 'Ej. 10 (%)' : '0.00'}
                    value={transferFeeStr}
                    onChange={(e) => setTransferFeeStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Detalle (opcional)</label>
                  <input
                    type="text"
                    className="neon-input"
                    placeholder="Ej. Caja Extra, cambio al 10%..."
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    className="neon-input mono-input"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn-cyan"
                    style={{ height: '40px', width: '100%' }}
                  >
                    <ArrowLeftRight size={15} /> Pasar
                  </button>
                </div>
              </div>

              {/* Live % Commission Calculation Preview Bar */}
              {transferCalc.amt > 0 && (
                <div
                  style={{
                    marginTop: '10px',
                    padding: '9px 14px',
                    borderRadius: '9px',
                    background: 'var(--neon-cyan-dim)',
                    border: '1px solid var(--border-cyan)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    fontSize: '0.82rem',
                  }}
                >
                  <span>
                    Sale de{' '}
                    <strong>
                      {transferDirection === 'transf_to_cash' ? 'Transferencia' : 'Efectivo'}
                    </strong>
                    :{' '}
                    <strong className="mono">
                      -{formatMoney(transferCalc.amt, currencySymbol)}
                    </strong>
                  </span>
                  <span>
                    <Percent size={13} style={{ verticalAlign: 'middle', marginRight: '3px' }} />
                    Comisión ({transferCalc.feePct}%):{' '}
                    <strong className="mono text-magenta">
                      -{formatMoney(transferCalc.feeAmt, currencySymbol)}
                    </strong>
                  </span>
                  <span>
                    Recibes neto en{' '}
                    <strong>
                      {transferDirection === 'transf_to_cash' ? 'Efectivo' : 'Transferencia'}
                    </strong>
                    :{' '}
                    <strong className="mono text-emerald" style={{ fontSize: '0.95rem' }}>
                      +{formatMoney(transferCalc.netReceived, currencySymbol)}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="composer-grid">
                <div>
                  <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {entryMode === 'expense' && division === 'hogar' && activeHogarCat && (
                      <HogarCategoryIcon
                        iconKey={activeHogarCat.iconKey}
                        size={14}
                        color={activeHogarCat.color}
                      />
                    )}
                    Concepto (
                    {isSplitPayment
                      ? 'Mixto: Efec + Transf'
                      : paymentMethod === 'efectivo'
                        ? 'En Efectivo'
                        : 'Por Transferencia'}
                    )
                  </label>
                  <input
                    type="text"
                    className="neon-input"
                    placeholder={
                      entryMode === 'income'
                        ? 'Ej. Pago recibido, bono, venta...'
                        : division === 'hogar' && activeHogarCat
                        ? `${activeHogarCat.name} (o escribe detalle)...`
                        : 'Detalle del gasto...'
                    }
                    required={!(entryMode === 'expense' && division === 'hogar' && activeHogarCat)}
                    value={concept}
                    onChange={(e) => setConcept(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">
                    {isSplitPayment
                      ? `Total Mixto (${currencySymbol})`
                      : `Monto (${currencySymbol})`}
                  </label>
                  {isSplitPayment ? (
                    <input
                      type="text"
                      readOnly
                      className="neon-input mono-input"
                      style={{ color: 'var(--neon-cyan)', fontWeight: 700 }}
                      value={splitTotal > 0 ? splitTotal.toFixed(2) : '0.00'}
                    />
                  ) : (
                    <input
                      ref={amountInputRef}
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      className="neon-input mono-input"
                      placeholder="0.00"
                      value={amountStr}
                      onChange={(e) => setAmountStr(e.target.value)}
                    />
                  )}
                </div>

                {entryMode === 'expense' ? (
                  <div>
                    <label className="field-label">Apartado</label>
                    <select
                      className="neon-select"
                      value={division}
                      onChange={(e) => handleDivisionChange(e.target.value)}
                    >
                      <option value="hogar">Gastos del Hogar</option>
                      <option value="deudas">Deudas</option>
                      {month.hasManutenciones && (
                        <option value="manutenciones">Manutenciones</option>
                      )}
                      <option value="inversiones">Inversiones</option>
                      <option value="bolsillo">Dinero Libre</option>
                      {month.allocations.customEnvelopes.map((ce) => (
                        <option key={ce.id} value={ce.id}>
                          {ce.name}
                        </option>
                      ))}
                      <option value="general">Saldo Total (Directo)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="field-label">Se suma a</label>
                    <input
                      type="text"
                      disabled
                      className="neon-input"
                      value={
                        paymentMethod === 'efectivo'
                          ? 'Saldo en Efectivo (+)'
                          : 'Saldo en Transferencia (+)'
                      }
                    />
                  </div>
                )}

                {entryMode === 'expense' && division === 'hogar' ? (
                  <div className="hogar-dropdown-wrap" ref={hogarDropdownRef}>
                    <label className="field-label">Categoría del Hogar</label>
                    <button
                      type="button"
                      className={`hogar-dropdown-trigger ${
                        isHogarDropdownOpen ? 'is-open' : ''
                      }`}
                      onClick={() => setIsHogarDropdownOpen((v) => !v)}
                      title="Categorías de Gastos del Hogar con presupuesto mensual asignado"
                    >
                      <span className="hogar-dropdown-current">
                        {activeHogarCat ? (
                          <>
                            <HogarCategoryIcon
                              iconKey={activeHogarCat.iconKey}
                              size={15}
                              color={activeHogarCat.color}
                            />
                            <span>{activeHogarCat.name}</span>
                          </>
                        ) : (
                          <>
                            <Home size={15} className="text-cyan" />
                            <span>General del hogar</span>
                          </>
                        )}
                      </span>
                      <ChevronDown size={15} style={{ opacity: 0.75, flexShrink: 0 }} />
                    </button>

                    {isHogarDropdownOpen && (
                      <div className="hogar-dropdown-menu">
                        {budgetedHogarOptions.length > 0 ? (
                          <>
                            <div className="hogar-dropdown-caption">
                              Categorías con gasto mensual asignado ({budgetedHogarOptions.length})
                            </div>
                            {budgetedHogarOptions.map((opt) => {
                              const isSel = hogarCategoryId === opt.cat.id;
                              return (
                                <button
                                  key={opt.cat.id}
                                  type="button"
                                  className={`hogar-dropdown-option ${isSel ? 'selected' : ''}`}
                                  onClick={() => handleSelectHogarCatInComposer(opt.cat)}
                                >
                                  <span className="hogar-dropdown-opt-left">
                                    <span
                                      className="hogar-dropdown-icon-dot"
                                      style={{ borderColor: opt.cat.color }}
                                    >
                                      <HogarCategoryIcon
                                        iconKey={opt.cat.iconKey}
                                        size={14}
                                        color={opt.cat.color}
                                      />
                                    </span>
                                    <span>{opt.cat.name}</span>
                                  </span>
                                  <span
                                    className={`mono hogar-dropdown-opt-rem ${
                                      opt.remaining < 0 ? 'text-magenta' : 'text-emerald'
                                    }`}
                                  >
                                    {formatMoney(opt.remaining, currencySymbol)}
                                  </span>
                                </button>
                              );
                            })}
                          </>
                        ) : (
                          <div className="hogar-dropdown-empty">
                            Sin categorías asignadas este mes en Presupuesto.
                          </div>
                        )}

                        <div className="hogar-dropdown-divider" />

                        <button
                          type="button"
                          className={`hogar-dropdown-option ${
                            hogarCategoryId === '' ? 'selected' : ''
                          }`}
                          onClick={() => handleSelectHogarCatInComposer(null)}
                        >
                          <span className="hogar-dropdown-opt-left">
                            <span className="hogar-dropdown-icon-dot">
                              <Home size={14} className="text-cyan" />
                            </span>
                            <span>General / Otros del hogar</span>
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            Sobre global
                          </span>
                        </button>

                        <button
                          type="button"
                          className="hogar-dropdown-manage-btn"
                          onClick={() => {
                            setIsHogarDropdownOpen(false);
                            onNavigateTab('envelopes');
                          }}
                        >
                          <Layers size={13} /> Asignar / editar categorías en Sobres →
                        </button>
                      </div>
                    )}
                  </div>
                ) : entryMode === 'expense' && division === 'inversiones' ? (
                  <div>
                    <label className="field-label">¿Cuál Inversión?</label>
                    {investments.length > 0 ? (
                      <select
                        className="neon-select"
                        value={investmentId}
                        onChange={(e) => setInvestmentId(e.target.value)}
                      >
                        {investments.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} {!inv.active ? '(Archivada)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-violet"
                        style={{ width: '100%' }}
                        onClick={() => onNavigateTab('investments')}
                      >
                        + Definir Inversiones
                      </button>
                    )}
                  </div>
                ) : entryMode === 'expense' && division === 'deudas' ? (
                  <div>
                    <label className="field-label">Cuenta de Deuda</label>
                    {payableDebts.length > 0 ? (
                      <select
                        className="neon-select"
                        value={debtId}
                        onChange={(e) => setDebtId(e.target.value)}
                      >
                        <option value="">Sobre general de Deudas</option>
                        {payableDebts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.counterparty})
                          </option>
                        ))}
                      </select>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ width: '100%' }}
                        onClick={() => onNavigateTab('debts')}
                      >
                        <CreditCard size={14} /> Gestionar Deudas →
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    <label className="field-label">Clasificación</label>
                    <select
                      className="neon-select"
                      value={entryMode === 'income' ? 'ingreso' : pillar}
                      disabled={entryMode === 'income'}
                      onChange={(e) => setPillar(e.target.value as KakeiboPillar)}
                    >
                      <option value="supervivencia">Necesidad / Básico</option>
                      <option value="opcional">Gusto / Opcional</option>
                      <option value="cultura">Cultura / Salud / Mejora</option>
                      <option value="patrimonio">Patrimonio / Deuda</option>
                      <option value="imprevisto">Extra / Imprevisto</option>
                      {entryMode === 'income' && <option value="ingreso">Entrada de dinero</option>}
                    </select>
                  </div>
                )}

                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    className="neon-input mono-input"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                <div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className={`btn ${entryMode === 'income' ? 'btn-emerald' : 'btn-magenta'}`}
                    data-tour="ledger-save-entry"
                    style={{ height: '40px', width: '100%' }}
                  >
                    <Plus size={16} />
                    {entryMode === 'income' ? 'Sumar' : 'Anotar'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {showNoteField && (
            <div
              style={{
                marginTop: '12px',
                display: 'grid',
                gridTemplateColumns:
                  entryMode === 'expense' && (division === 'hogar' || division === 'inversiones')
                    ? '2fr 1fr'
                    : '1fr',
                gap: '12px',
              }}
            >
              <div>
                <label className="field-label">Nota adicional</label>
                <input
                  type="text"
                  className="neon-input"
                  placeholder="Detalle opcional..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              {entryMode === 'expense' && (division === 'hogar' || division === 'inversiones') && (
                <div>
                  <label className="field-label">Tipo de Gasto</label>
                  <select
                    className="neon-select"
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value as KakeiboPillar)}
                  >
                    <option value="supervivencia">Necesario</option>
                    <option value="opcional">Gusto</option>
                    <option value="cultura">Cultura y Mejora</option>
                    <option value="patrimonio">Patrimonio y Deuda</option>
                    <option value="imprevisto">Imprevisto</option>
                  </select>
                </div>
              )}
            </div>
          )}
        </form>
      </div>

      {/* Selected Day Banner if Calendar Day Filter is active */}
      {selectedDayFilter && (
        <div
          style={{
            marginBottom: '14px',
            padding: '10px 16px',
            borderRadius: '10px',
            background: 'var(--neon-cyan-dim)',
            border: '1px solid var(--border-cyan)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem' }}>
            <Calendar size={16} className="text-cyan" />
            Mostrando movimientos del día <strong>{formatShortDate(selectedDayFilter)}</strong> (
            {visibleEntries.length} movimiento{visibleEntries.length === 1 ? '' : 's'})
          </span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClearDayFilter}>
            Ver todo el mes completo
          </button>
        </div>
      )}

      {/* Main Parallel Running-Balance Ledger Book */}
      <div className="ledger-book" data-tour="ledger-history">
        <div className="ledger-book-header">
          <div className="ledger-book-title">
            <BookOpen size={19} className="text-cyan" />
            <div>
              <h3>
                Libreta en Paralelo ({currencyCode}): Efectivo + Transferencia{' '}
                <span className="asian-chip" style={{ marginLeft: '6px' }}>
                  出納帳 · 입출금장부 · 收支记账
                </span>
              </h3>
              <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Control simultáneo renglón por renglón de tus billetes en Efectivo, tu saldo en
                Transferencia y tu Total General.
              </div>
            </div>
          </div>

          <div className="ledger-filters">
            <div style={{ position: 'relative', minWidth: '170px' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                className="neon-input"
                style={{
                  paddingLeft: '30px',
                  paddingTop: '6px',
                  paddingBottom: '6px',
                  fontSize: '0.8rem',
                }}
                placeholder="Buscar..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="neon-select"
              style={{ width: 'auto', paddingTop: '6px', paddingBottom: '6px', fontSize: '0.8rem' }}
              value={filterChannel}
              onChange={(e) =>
                setFilterChannel(e.target.value as 'all' | 'efectivo' | 'transferencia')
              }
            >
              <option value="all">Efectivo + Transferencia</option>
              <option value="efectivo">Solo Efectivo</option>
              <option value="transferencia">Solo Transferencia</option>
            </select>

            <select
              className="neon-select"
              style={{ width: 'auto', paddingTop: '6px', paddingBottom: '6px', fontSize: '0.8rem' }}
              value={filterDivision}
              onChange={(e) => setFilterDivision(e.target.value)}
            >
              <option value="all">Todos los apartados ({month.entries.length})</option>
              <option value="hogar">Gastos del Hogar</option>
              <option value="deudas">Deudas</option>
              {month.hasManutenciones && <option value="manutenciones">Manutenciones</option>}
              <option value="inversiones">Inversiones</option>
              <option value="bolsillo">Dinero Libre</option>
              <option value="general">Saldo Total / Ingresos</option>
            </select>

            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setOrderAsc((prev) => !prev)}
            >
              <ArrowUpDown size={14} />
              {orderAsc ? 'Orden Libreta ↑' : 'Recientes ↓'}
            </button>
          </div>
        </div>

        <div className="ledger-table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Categoría</th>
                <th>Vía</th>
                <th className="num-col">Monto</th>
                <th className="num-col" style={{ color: 'var(--neon-emerald)' }}>
                  Efectivo
                </th>
                <th className="num-col" style={{ color: 'var(--neon-violet)' }}>
                  Transf.
                </th>
                <th className="num-col" style={{ color: 'var(--neon-cyan)' }}>
                  Total
                </th>
                <th style={{ textAlign: 'right' }} aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {orderAsc &&
                !selectedDayFilter &&
                filterDivision === 'all' &&
                filterChannel === 'all' &&
                !searchQuery.trim() && (
                  <tr className="ledger-opening-row">
                    <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                      01 {formatShortDate(`${month.monthKey}-01`).split(' ')[1]}
                    </td>
                    <td colSpan={2}>
                      <strong>Apertura de Mes ({currencyCode})</strong>{' '}
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                        (Efec: {formatMoney(summary.openingEfectivo, currencySymbol)} · Transf:{' '}
                        {formatMoney(summary.openingTransferencia, currencySymbol)})
                      </span>
                    </td>
                    <td>
                      <span className="div-badge div-cyan">Base</span>
                    </td>
                    <td className="num-col text-cyan">
                      {formatMoney(summary.openingBalance, currencySymbol)}
                    </td>
                    <td className="num-col text-emerald" style={{ fontWeight: 700 }}>
                      {formatMoney(summary.openingEfectivo, currencySymbol)}
                    </td>
                    <td className="num-col text-violet" style={{ fontWeight: 700 }}>
                      {formatMoney(summary.openingTransferencia, currencySymbol)}
                    </td>
                    <td className="num-col text-cyan" style={{ fontWeight: 700 }}>
                      {formatMoney(summary.openingBalance, currencySymbol)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => onNavigateTab('envelopes')}
                      >
                        Base
                      </button>
                    </td>
                  </tr>
                )}

              {visibleEntries.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className="empty-state">
                      <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Aún no hay movimientos registrados con este filtro en {currencyCode}.
                      </p>
                      <p style={{ margin: 0, fontSize: '0.84rem' }}>
                        Registra tus gastos, ingresos o cambios Efectivo ⇄ Transferencia arriba.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                visibleEntries.map((row) => {
                  const isTraspaso = row.type === 'channel_transfer';
                  const isPos = row.signedAmount > 0;
                  const pillarInfo = KAKEIBO_PILLARS[row.pillar] || KAKEIBO_PILLARS.supervivencia;
                  const invLabel =
                    row.division === 'inversiones' && row.investmentId
                      ? invNameMap.get(row.investmentId)
                      : undefined;
                  const debtLabel =
                    row.debtId ? debtNameMap.get(row.debtId) : undefined;
                  const hogarCat =
                    row.division === 'hogar'
                      ? findHogarCategory(row.hogarCategoryId, customHogarCategories)
                      : undefined;

                  return (
                    <tr key={row.id}>
                      <td
                        className="mono"
                        style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}
                      >
                        {formatShortDate(row.date)}
                      </td>
                      <td>
                        <div
                          style={{
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '7px',
                          }}
                        >
                          {hogarCat && (
                            <span
                              style={{
                                width: '24px',
                                height: '24px',
                                borderRadius: '50%',
                                background: 'rgba(255,255,255,0.05)',
                                border: `1px solid ${hogarCat.color}`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              <HogarCategoryIcon
                                iconKey={hogarCat.iconKey}
                                size={13}
                                color={hogarCat.color}
                              />
                            </span>
                          )}
                          <span>{row.concept}</span>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            marginTop: '3px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span className="pillar-badge">{pillarInfo.label}</span>
                          {isTraspaso && (row.transferFee || 0) > 0 && (
                            <span
                              className="pillar-badge"
                              style={{ color: 'var(--neon-magenta)' }}
                            >
                              Comisión
                              {row.transferFeePercent ? ` (${row.transferFeePercent}%)` : ''}: -
                              {formatMoney(row.transferFee || 0, currencySymbol)}
                            </span>
                          )}
                          {row.note && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                              “{row.note}”
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`div-badge ${getDivisionColorClass(row.division)}`}>
                          {getDivisionLabel(row.division, month.allocations.customEnvelopes)}
                          {hogarCat ? ` · ${hogarCat.name}` : ''}
                          {invLabel ? ` → ${invLabel}` : ''}
                          {debtLabel ? ` → ${debtLabel}` : ''}
                        </span>
                      </td>
                      <td>
                        {isTraspaso ? (
                          <span className="div-badge div-cyan">
                            <ArrowLeftRight size={12} />
                            {row.transferDirection === 'cash_to_transf'
                              ? 'Efec → Transf'
                              : 'Transf → Efec'}
                          </span>
                        ) : row.paymentMethod === 'transferencia' ? (
                          <span className="div-badge div-violet">
                            <Smartphone size={12} /> Transf.
                          </span>
                        ) : (
                          <span className="div-badge div-emerald">
                            <Banknote size={12} /> Efectivo
                          </span>
                        )}
                      </td>
                      <td
                        className={`num-col ${
                          isTraspaso ? 'text-cyan' : isPos ? 'text-emerald' : 'text-magenta'
                        }`}
                        style={{ fontWeight: 700 }}
                      >
                        {isTraspaso
                          ? `⇄ ${formatMoney(row.amount, currencySymbol)}`
                          : isPos
                          ? formatMoney(row.amount, currencySymbol, true)
                          : `-${formatMoney(row.amount, currencySymbol)}`}
                      </td>
                      <td
                        className={`num-col ${
                          row.runningEfectivo < 0 ? 'text-magenta' : 'text-emerald'
                        }`}
                        style={{ fontWeight: 600 }}
                      >
                        {formatMoney(row.runningEfectivo, currencySymbol)}
                      </td>
                      <td
                        className={`num-col ${
                          row.runningTransferencia < 0 ? 'text-magenta' : 'text-violet'
                        }`}
                        style={{ fontWeight: 600 }}
                      >
                        {formatMoney(row.runningTransferencia, currencySymbol)}
                      </td>
                      <td
                        className={`num-col ${
                          row.runningBalance < 0 ? 'text-magenta' : 'text-cyan'
                        }`}
                        style={{ fontWeight: 700 }}
                      >
                        {formatMoney(row.runningBalance, currencySymbol)}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Editar movimiento"
                          onClick={() => startEdit(row)}
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Eliminar movimiento"
                          onClick={() => onDeleteEntry(row.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collapsible Weekly Rhythm & Monthly Reflection (keeps Libro Diario clean by default) */}
      <div className="ledger-bottom-collapsible">
        <button
          type="button"
          className="ledger-collapsible-trigger"
          onClick={() => setShowReflectionDrawer((v) => !v)}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={15} className="text-violet" />
            <span>Ritmo Semanal y Reflexión de Cierre del Mes</span>
            {mood && (
              <span className="div-badge div-violet" style={{ marginLeft: '4px' }}>
                Mes {mood}
              </span>
            )}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            {showReflectionDrawer ? 'Ocultar' : 'Desplegar'}
            {showReflectionDrawer ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </button>

        {showReflectionDrawer && (
          <div className="two-col-grid" style={{ marginTop: '14px' }}>
            <div className="neon-card">
              <div className="kpi-header">
                <span className="kpi-label">Ritmo Semanal ({currencyCode})</span>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => onNavigateTab('reports')}
                >
                  Ver Informes y Gráficos →
                </button>
              </div>

              <div className="weeks-grid">
                {summary.weeklyBreakdown.map((w) => {
                  const expPct = Math.min(100, Math.round((w.expense / maxWeekExpense) * 100));
                  return (
                    <div key={w.weekNumber} className="week-box">
                      <div className="week-box-title">{w.label}</div>
                      <div className="week-box-range">{w.rangeLabel}</div>
                      <div
                        style={{ fontSize: '0.75rem', color: 'var(--neon-emerald)' }}
                        className="mono"
                      >
                        +{formatMoney(w.income, currencySymbol)}
                      </div>
                      <div
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          color: w.expense > 0 ? 'var(--neon-magenta)' : 'var(--text-muted)',
                          margin: '2px 0 8px',
                        }}
                        className="mono"
                      >
                        -{formatMoney(w.expense, currencySymbol)}
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill fill-magenta" style={{ width: `${expPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="neon-card">
              <div className="kpi-header">
                <span className="kpi-label">
                  <Sparkles size={15} className="text-violet" /> Reflexión del Mes
                </span>
              </div>

              <form
                onSubmit={handleSaveReflectionForm}
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <div>
                  <label className="field-label">Meta de este mes ({currencyCode})</label>
                  <input
                    type="text"
                    className="neon-input"
                    placeholder="Ej. Cuidar el efectivo disponible y cumplir meta de ahorro..."
                    value={howMuchCanISave}
                    onChange={(e) => setHowMuchCanISave(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">¿Qué mejorar el próximo mes?</label>
                  <textarea
                    rows={2}
                    className="neon-textarea"
                    placeholder="Notas sobre tus gastos en efectivo o transferencia..."
                    value={improvementPlan}
                    onChange={(e) => setImprovementPlan(e.target.value)}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    flexWrap: 'wrap',
                  }}
                >
                  <select
                    className="neon-select"
                    style={{ width: 'auto', minWidth: '180px' }}
                    value={mood}
                    onChange={(e) => setMood(e.target.value as MonthRecord['reflection']['mood'])}
                  >
                    <option value="">Estado del mes: Sin calificar</option>
                    <option value="excelente">Estado: Mes Excelente</option>
                    <option value="estable">Estado: Mes Estable</option>
                    <option value="ajustado">Estado: Mes Ajustado</option>
                    <option value="critico">Estado: Mes Crítico</option>
                  </select>

                  <button
                    type="submit"
                    className="btn btn-violet btn-sm"
                    disabled={savingReflection}
                  >
                    <Check size={14} />
                    {savingReflection ? 'Guardando...' : 'Guardar Reflexión'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Edit Entry Modal — Improvement #2: does NOT close when clicking outside! */}
      {editingEntry && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <div className="modal-header">
              <h3>Editar Movimiento</h3>
              <button type="button" className="icon-btn" onClick={() => setEditingEntry(null)}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={saveEdit}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div>
                <label className="field-label">Concepto</label>
                <input
                  type="text"
                  required
                  className="neon-input"
                  value={editConcept}
                  onChange={(e) => setEditConcept(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label className="field-label">Monto ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="neon-input mono-input"
                    value={editAmountStr}
                    onChange={(e) => setEditAmountStr(e.target.value)}
                  />
                </div>

                {editingEntry.type !== 'channel_transfer' ? (
                  <div>
                    <label className="field-label">Vía de pago</label>
                    <select
                      className="neon-select"
                      value={editPaymentMethod}
                      onChange={(e) => setEditPaymentMethod(e.target.value as PaymentMethod)}
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="transferencia">Transferencia</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="field-label">Dirección</label>
                    <select
                      className="neon-select"
                      value={editTransferDirection}
                      onChange={(e) =>
                        setEditTransferDirection(e.target.value as TransferDirection)
                      }
                    >
                      <option value="transf_to_cash">Transf → Efectivo</option>
                      <option value="cash_to_transf">Efectivo → Transf</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    className="neon-input mono-input"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                  />
                </div>
              </div>

              {editingEntry.type === 'channel_transfer' && (
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}
                  >
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      Comisión ({editFeeMode === 'percent' ? '%' : currencySymbol})
                    </label>
                    <div className="mini-fee-toggle">
                      <button
                        type="button"
                        className={editFeeMode === 'percent' ? 'active' : ''}
                        onClick={() => setEditFeeMode('percent')}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        className={editFeeMode === 'fixed' ? 'active' : ''}
                        onClick={() => setEditFeeMode('fixed')}
                      >
                        {currencySymbol}
                      </button>
                    </div>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="neon-input mono-input"
                    placeholder="0.00"
                    value={editFeeStr}
                    onChange={(e) => setEditFeeStr(e.target.value)}
                  />
                </div>
              )}

              {editingEntry.type === 'expense' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label className="field-label">Sobre / División</label>
                    <select
                      className="neon-select"
                      value={editDivision}
                      onChange={(e) => setEditDivision(e.target.value)}
                    >
                      <option value="hogar">Gastos del Hogar</option>
                      <option value="deudas">Deudas</option>
                      <option value="manutenciones">Manutenciones</option>
                      <option value="inversiones">Inversiones</option>
                      <option value="bolsillo">Dinero Libre</option>
                      {month.allocations.customEnvelopes.map((ce) => (
                        <option key={ce.id} value={ce.id}>
                          {ce.name}
                        </option>
                      ))}
                      <option value="general">Saldo Total</option>
                    </select>
                  </div>

                  {editDivision === 'hogar' ? (
                    <div>
                      <label className="field-label">Categoría del Hogar</label>
                      <select
                        className="neon-select"
                        value={editHogarCategoryId}
                        onChange={(e) => setEditHogarCategoryId(e.target.value)}
                      >
                        <option value="">General / Otros del hogar</option>
                        {budgetedHogarOptions.map((opt) => (
                          <option key={opt.cat.id} value={opt.cat.id}>
                            {opt.cat.name}
                          </option>
                        ))}
                        {editHogarCategoryId &&
                          !budgetedHogarOptions.some((o) => o.cat.id === editHogarCategoryId) &&
                          (() => {
                            const extra = findHogarCategory(
                              editHogarCategoryId,
                              customHogarCategories
                            );
                            return extra ? (
                              <option value={extra.id}>{extra.name} (sin presupuesto mes)</option>
                            ) : null;
                          })()}
                      </select>
                    </div>
                  ) : editDivision === 'inversiones' ? (
                    <div>
                      <label className="field-label">Inversión</label>
                      <select
                        className="neon-select"
                        value={editInvestmentId}
                        onChange={(e) => setEditInvestmentId(e.target.value)}
                      >
                        <option value="">Seleccionar...</option>
                        {investments.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : editDivision === 'deudas' ? (
                    <div>
                      <label className="field-label">Cuenta de Deuda</label>
                      <select
                        className="neon-select"
                        value={editDebtId}
                        onChange={(e) => setEditDebtId(e.target.value)}
                      >
                        <option value="">Sobre general de Deudas</option>
                        {payableDebts.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.counterparty})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="field-label">Clasificación</label>
                      <select
                        className="neon-select"
                        value={editPillar}
                        onChange={(e) => setEditPillar(e.target.value as KakeiboPillar)}
                      >
                        <option value="supervivencia">Necesidad / Básico</option>
                        <option value="opcional">Gusto / Opcional</option>
                        <option value="cultura">Cultura / Mejora</option>
                        <option value="patrimonio">Patrimonio / Deuda</option>
                        <option value="imprevisto">Imprevisto</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="field-label">Nota</label>
                <input
                  type="text"
                  className="neon-input"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingEntry(null)}
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-cyan">
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
