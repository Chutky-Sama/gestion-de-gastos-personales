import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Edit3,
  HandCoins,
  History,
  Percent,
  Plus,
  RefreshCw,
  Scale,
  Smartphone,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  DebtComputedMetrics,
  computeDebtAnalytics,
  getTodayDateString,
  round2,
} from '../../shared/calculations';
import {
  DebtDefinition,
  DebtEventKind,
  DebtInterestMode,
  DebtKind,
  DebtPriority,
  MonthRecord,
  PaymentMethod,
} from '../../shared/types';
import { formatMoney, formatShortDate, getPaymentMethodLabel } from '../utils/format';

interface DebtsTabProps {
  monthKey: string;
  currencyCode: string;
  currencySymbol: string;
  monthsMap: Record<string, MonthRecord>;
  debts: DebtDefinition[];
  currentDeudasEnvelopePlanned: number;
  onSyncEnvelopeQuota?: (recommendedMonthlyQuota: number) => Promise<void>;
  onCreateDebt: (payload: {
    kind: DebtKind;
    name: string;
    counterparty: string;
    principalAmount: number;
    monthlyTarget?: number;
    dueDate?: string;
    priority?: DebtPriority;
    interestMode?: DebtInterestMode;
    interestRatePercent?: number;
    fixedInterestAmount?: number;
    notes?: string;
    syncInitialCashflow?: boolean;
    paymentMethod?: PaymentMethod;
  }) => Promise<void>;
  onUpdateDebt: (
    id: string,
    payload: {
      name?: string;
      counterparty?: string;
      principalAmount?: number;
      monthlyTarget?: number;
      dueDate?: string | null;
      priority?: DebtPriority;
      interestMode?: DebtInterestMode;
      interestRatePercent?: number | null;
      fixedInterestAmount?: number | null;
      notes?: string;
      active?: boolean;
    }
  ) => Promise<void>;
  onRecordDebtEvent: (
    id: string,
    payload: {
      kind: DebtEventKind;
      amount: number;
      interestPortion?: number;
      date?: string;
      monthKey?: string;
      paymentMethod?: PaymentMethod;
      syncToLedger?: boolean;
      note?: string;
    }
  ) => Promise<void>;
  onDeleteDebtEvent: (id: string, eventId: string) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
}

type DebtViewMode = 'payable' | 'receivable' | 'settled';

const PRIORITY_META: Record<DebtPriority, { label: string; badgeClass: string }> = {
  baja: { label: 'Baja', badgeClass: 'debt-prio-low' },
  media: { label: 'Normal', badgeClass: 'debt-prio-medium' },
  alta: { label: 'Alta', badgeClass: 'debt-prio-high' },
  urgente: { label: 'Urgente', badgeClass: 'debt-prio-urgent' },
};

function formatInterestBadge(d: DebtDefinition, symbol: string): string | null {
  const mode = d.interestMode || 'none';
  if (mode === 'none') return null;
  if (mode === 'fixed_total') {
    if (d.fixedInterestAmount && d.fixedInterestAmount > 0) {
      return `Interés fijo +${formatMoney(d.fixedInterestAmount, symbol)}`;
    }
    return `Interés fijo ${d.interestRatePercent || 0}%`;
  }
  if (mode === 'simple_monthly') {
    return `${d.interestRatePercent || 0}% mensual simple`;
  }
  return `${d.interestRatePercent || 0}% mensual compuesto`;
}

export const DebtsTab: React.FC<DebtsTabProps> = ({
  monthKey,
  currencyCode,
  currencySymbol,
  monthsMap,
  debts,
  currentDeudasEnvelopePlanned,
  onSyncEnvelopeQuota,
  onCreateDebt,
  onUpdateDebt,
  onRecordDebtEvent,
  onDeleteDebtEvent,
  onDeleteDebt,
}) => {
  const analytics = useMemo(
    () => computeDebtAnalytics(monthsMap, debts, monthKey),
    [monthsMap, debts, monthKey]
  );

  const [viewMode, setViewMode] = useState<DebtViewMode>('payable');
  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(debts.length === 0);

  // Create form state
  const [kind, setKind] = useState<DebtKind>('payable');
  const [name, setName] = useState('');
  const [counterparty, setCounterparty] = useState('');
  const [principalStr, setPrincipalStr] = useState('');
  const [monthlyTargetStr, setMonthlyTargetStr] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<DebtPriority>('media');
  const [interestMode, setInterestMode] = useState<DebtInterestMode>('none');
  const [fixedInputType, setFixedInputType] = useState<'percent' | 'amount'>('percent');
  const [interestValStr, setInterestValStr] = useState('');
  const [notes, setNotes] = useState('');
  const [syncInitialCashflow, setSyncInitialCashflow] = useState(false);
  const [initialMethod, setInitialMethod] = useState<PaymentMethod>('efectivo');
  const [creating, setCreating] = useState(false);

  // Per-card history drawer
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  // Event modal (Payment / Collection / Increase / Interest Charge / Discount)
  const [eventModalItem, setEventModalItem] = useState<DebtComputedMetrics | null>(null);
  const [eventKind, setEventKind] = useState<DebtEventKind>('payment');
  const [eventAmountStr, setEventAmountStr] = useState('');
  const [eventInterestPortionStr, setEventInterestPortionStr] = useState('');
  const [customInterestSplit, setCustomInterestSplit] = useState(false);
  const [eventDate, setEventDate] = useState(getTodayDateString());
  const [eventMethod, setEventMethod] = useState<PaymentMethod>('efectivo');
  const [eventSyncLedger, setEventSyncLedger] = useState(true);
  const [eventNote, setEventNote] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Edit Debt modal
  const [editingDebt, setEditingDebt] = useState<DebtDefinition | null>(null);
  const [editName, setEditName] = useState('');
  const [editCounterparty, setEditCounterparty] = useState('');
  const [editPrincipalStr, setEditPrincipalStr] = useState('');
  const [editMonthlyStr, setEditMonthlyStr] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editPriority, setEditPriority] = useState<DebtPriority>('media');
  const [editInterestMode, setEditInterestMode] = useState<DebtInterestMode>('none');
  const [editFixedInputType, setEditFixedInputType] = useState<'percent' | 'amount'>('percent');
  const [editInterestValStr, setEditInterestValStr] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editActive, setEditActive] = useState(true);

  const visibleItems = useMemo(() => {
    return analytics.items.filter((item) => {
      if (viewMode === 'settled') {
        return item.isSettled || !item.debt.active;
      }
      return item.debt.active && !item.isSettled && item.debt.kind === viewMode;
    });
  }, [analytics.items, viewMode]);

  // Live preview of interest while creating
  const createInterestPreview = useMemo(() => {
    const cap = Math.max(0, parseFloat(principalStr) || 0);
    const val = Math.max(0, parseFloat(interestValStr) || 0);
    const quota = Math.max(0, parseFloat(monthlyTargetStr) || 0);
    if (cap <= 0 || interestMode === 'none' || val <= 0) return null;

    if (interestMode === 'fixed_total') {
      const fixedInt =
        fixedInputType === 'amount' ? round2(val) : round2((cap * val) / 100);
      return {
        summary: `Capital ${formatMoney(cap, currencySymbol)} + Interés pactado ${formatMoney(fixedInt, currencySymbol)} = Total ${formatMoney(cap + fixedInt, currencySymbol)}`,
        warnQuota: false,
      };
    }

    const monthlyInt = round2((cap * val) / 100);
    return {
      summary: `Genera aprox. ${formatMoney(monthlyInt, currencySymbol)} de interés al mes (${val}% ${interestMode === 'compound_monthly' ? 'compuesto' : 'simple'})`,
      warnQuota: quota > 0 && quota <= monthlyInt,
    };
  }, [principalStr, interestValStr, monthlyTargetStr, interestMode, fixedInputType, currencySymbol]);

  const handleOpenCreatorForCurrentTab = () => {
    if (!isCreatorOpen) {
      if (viewMode === 'receivable') setKind('receivable');
      else if (viewMode === 'payable') setKind('payable');
    }
    setIsCreatorOpen((v) => !v);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const principal = parseFloat(principalStr);
    if (!name.trim() || Number.isNaN(principal) || principal <= 0) return;

    const rawIntVal = Math.max(0, parseFloat(interestValStr) || 0);
    let interestRatePercent: number | undefined;
    let fixedInterestAmount: number | undefined;

    if (interestMode === 'fixed_total' && rawIntVal > 0) {
      if (fixedInputType === 'amount') {
        fixedInterestAmount = round2(rawIntVal);
      } else {
        interestRatePercent = round2(rawIntVal);
      }
    } else if (
      (interestMode === 'simple_monthly' || interestMode === 'compound_monthly') &&
      rawIntVal > 0
    ) {
      interestRatePercent = round2(rawIntVal);
    }

    setCreating(true);
    try {
      await onCreateDebt({
        kind,
        name: name.trim(),
        counterparty: counterparty.trim() || 'Particular',
        principalAmount: principal,
        monthlyTarget: Math.max(0, parseFloat(monthlyTargetStr) || 0),
        dueDate: dueDate || undefined,
        priority,
        interestMode: rawIntVal > 0 ? interestMode : 'none',
        interestRatePercent,
        fixedInterestAmount,
        notes: notes.trim() || undefined,
        syncInitialCashflow,
        paymentMethod: initialMethod,
      });
      setName('');
      setCounterparty('');
      setPrincipalStr('');
      setMonthlyTargetStr('');
      setDueDate('');
      setInterestMode('none');
      setInterestValStr('');
      setNotes('');
      setSyncInitialCashflow(false);
      setViewMode(kind);
      setIsCreatorOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const openEventModal = (item: DebtComputedMetrics, initialKind: DebtEventKind) => {
    setEventModalItem(item);
    setEventKind(initialKind);
    setEventDate(
      getTodayDateString().startsWith(monthKey) ? getTodayDateString() : `${monthKey}-01`
    );
    setEventMethod('efectivo');
    setEventSyncLedger(initialKind === 'payment');
    setCustomInterestSplit(false);
    setEventNote('');

    if (initialKind === 'payment') {
      const suggested =
        item.debt.monthlyTarget > 0
          ? Math.min(item.remainingBalance, item.debt.monthlyTarget)
          : item.remainingBalance;
      const amtStr = suggested > 0 ? String(suggested) : '';
      setEventAmountStr(amtStr);
      const autoInt = round2(Math.min(suggested, item.pendingInterest));
      setEventInterestPortionStr(autoInt > 0 ? String(autoInt) : '0');
    } else if (initialKind === 'interest_charge' && item.estimatedMonthlyInterest > 0) {
      setEventAmountStr(String(item.estimatedMonthlyInterest));
    } else {
      setEventAmountStr('');
      setEventInterestPortionStr('0');
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventModalItem) return;
    const amt = parseFloat(eventAmountStr);
    if (Number.isNaN(amt) || amt <= 0) return;

    let interestPortion: number | undefined;
    if (eventKind === 'payment' && eventModalItem.pendingInterest > 0) {
      if (customInterestSplit) {
        interestPortion = round2(
          Math.min(amt, Math.max(0, parseFloat(eventInterestPortionStr) || 0))
        );
      } else {
        interestPortion = round2(Math.min(amt, eventModalItem.pendingInterest));
      }
    }

    setSavingEvent(true);
    try {
      await onRecordDebtEvent(eventModalItem.debt.id, {
        kind: eventKind,
        amount: amt,
        interestPortion,
        date: eventDate,
        monthKey: eventDate.slice(0, 7) || monthKey,
        paymentMethod: eventMethod,
        syncToLedger: eventKind === 'payment' ? eventSyncLedger : false,
        note: eventNote.trim() || undefined,
      });
      setEventModalItem(null);
    } finally {
      setSavingEvent(false);
    }
  };

  const openEditModal = (debt: DebtDefinition) => {
    setEditingDebt(debt);
    setEditName(debt.name);
    setEditCounterparty(debt.counterparty);
    setEditPrincipalStr(String(debt.principalAmount));
    setEditMonthlyStr(String(debt.monthlyTarget || 0));
    setEditDueDate(debt.dueDate || '');
    setEditPriority(debt.priority || 'media');
    const mode = debt.interestMode || 'none';
    setEditInterestMode(mode);
    if (mode === 'fixed_total' && debt.fixedInterestAmount && debt.fixedInterestAmount > 0) {
      setEditFixedInputType('amount');
      setEditInterestValStr(String(debt.fixedInterestAmount));
    } else {
      setEditFixedInputType('percent');
      setEditInterestValStr(
        debt.interestRatePercent && debt.interestRatePercent > 0
          ? String(debt.interestRatePercent)
          : ''
      );
    }
    setEditNotes(debt.notes || '');
    setEditActive(debt.active);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt || !editName.trim()) return;
    const principal = parseFloat(editPrincipalStr);
    if (Number.isNaN(principal) || principal <= 0) return;

    const rawVal = Math.max(0, parseFloat(editInterestValStr) || 0);
    const effectiveMode: DebtInterestMode = rawVal > 0 ? editInterestMode : 'none';

    await onUpdateDebt(editingDebt.id, {
      name: editName.trim(),
      counterparty: editCounterparty.trim() || 'Particular',
      principalAmount: principal,
      monthlyTarget: Math.max(0, parseFloat(editMonthlyStr) || 0),
      dueDate: editDueDate || null,
      priority: editPriority,
      interestMode: effectiveMode,
      interestRatePercent:
        effectiveMode === 'none'
          ? null
          : effectiveMode === 'fixed_total' && editFixedInputType === 'amount'
            ? null
            : round2(rawVal),
      fixedInterestAmount:
        effectiveMode === 'fixed_total' && editFixedInputType === 'amount'
          ? round2(rawVal)
          : null,
      notes: editNotes.trim(),
      active: editActive,
    });
    setEditingDebt(null);
  };

  const showSyncQuotaBtn =
    onSyncEnvelopeQuota &&
    analytics.totalPayableMonthlyTarget > 0 &&
    Math.abs(analytics.totalPayableMonthlyTarget - currentDeudasEnvelopePlanned) > 0.01;

  // Live payment split preview in event modal
  const paymentSplitPreview = useMemo(() => {
    if (!eventModalItem || eventKind !== 'payment') return null;
    const amt = Math.max(0, parseFloat(eventAmountStr) || 0);
    if (amt <= 0 || eventModalItem.pendingInterest <= 0) return null;
    const intPart = customInterestSplit
      ? round2(Math.min(amt, Math.max(0, parseFloat(eventInterestPortionStr) || 0)))
      : round2(Math.min(amt, eventModalItem.pendingInterest));
    const capPart = round2(Math.max(0, amt - intPart));
    return { intPart, capPart };
  }, [eventModalItem, eventKind, eventAmountStr, eventInterestPortionStr, customInterestSplit]);

  return (
    <div className="debts-root">
      {/* 1. Clean 4-Card Summary Row */}
      <div className="debts-kpi-grid">
        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Lo que Debo</span>
            <ArrowUpRight size={15} className="text-magenta" />
          </div>
          <div className="kpi-value text-magenta">
            {formatMoney(analytics.totalPayableRemaining, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Cuota mes:{' '}
              <strong className="mono">
                {formatMoney(analytics.totalPayableMonthlyTarget, currencySymbol)}
              </strong>
            </span>
            {analytics.totalPayableInterestPaid > 0 ? (
              <span>
                Interés pagado:{' '}
                <strong className="mono text-amber">
                  {formatMoney(analytics.totalPayableInterestPaid, currencySymbol)}
                </strong>
              </span>
            ) : (
              <span>
                Abonado mes:{' '}
                <strong className="mono text-emerald">
                  {formatMoney(analytics.payablePaidThisMonth, currencySymbol)}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Lo que Me Deben</span>
            <ArrowDownLeft size={15} className="text-emerald" />
          </div>
          <div className="kpi-value text-emerald">
            {formatMoney(analytics.totalReceivableRemaining, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Ya cobrado:{' '}
              <strong className="mono text-cyan">
                {formatMoney(analytics.totalReceivableCollected, currencySymbol)}
              </strong>
            </span>
            {analytics.totalReceivableInterestEarned > 0 ? (
              <span>
                Ganancia interés:{' '}
                <strong className="mono text-emerald">
                  +{formatMoney(analytics.totalReceivableInterestEarned, currencySymbol)}
                </strong>
              </span>
            ) : (
              <span>
                Activas: <strong className="mono">{analytics.activeReceivableCount}</strong>
              </span>
            )}
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Balance Neto</span>
            <Scale size={15} className="text-cyan" />
          </div>
          <div
            className={`kpi-value ${
              analytics.netDebtPosition > 0.009
                ? 'text-emerald'
                : analytics.netDebtPosition < -0.009
                  ? 'text-magenta'
                  : ''
            }`}
          >
            {formatMoney(analytics.netDebtPosition, currencySymbol, true)}
          </div>
          <div className="kpi-sub">
            <span>
              {analytics.netDebtPosition > 0.009
                ? 'Te deben más de lo que debes'
                : analytics.netDebtPosition < -0.009
                  ? 'Diferencia pendiente por pagar'
                  : 'Sin saldo neto pendiente'}
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Vencimientos</span>
            <Clock size={15} className="text-violet" />
          </div>
          <div className="kpi-value">
            {analytics.overdueCount > 0 ? (
              <span className="text-magenta">{analytics.overdueCount} vencida(s)</span>
            ) : analytics.dueSoonCount > 0 ? (
              <span className="text-amber">{analytics.dueSoonCount} próxima(s)</span>
            ) : (
              <span className="text-emerald">Al día</span>
            )}
          </div>
          <div className="kpi-sub">
            <span>
              Activas:{' '}
              <strong className="mono">
                {analytics.activePayableCount + analytics.activeReceivableCount}
              </strong>
            </span>
            <span>
              Saldadas: <strong className="mono text-emerald">{analytics.settledCount}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* 2. Segmented View Bar & Action Controls */}
      <div className="debts-toolbar" data-tour="debts-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={`seg-btn ${viewMode === 'payable' ? 'active' : ''}`}
            onClick={() => setViewMode('payable')}
          >
            <CreditCard size={15} />
            Lo que Debo
            <span className="seg-count">{analytics.activePayableCount}</span>
          </button>

          <button
            type="button"
            className={`seg-btn ${viewMode === 'receivable' ? 'active' : ''}`}
            onClick={() => setViewMode('receivable')}
          >
            <HandCoins size={15} />
            Lo que Me Deben
            <span className="seg-count">{analytics.activeReceivableCount}</span>
          </button>

          <button
            type="button"
            className={`seg-btn ${viewMode === 'settled' ? 'active' : ''}`}
            onClick={() => setViewMode('settled')}
          >
            <CheckCircle2 size={15} />
            Saldadas
            <span className="seg-count">{analytics.settledCount}</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {showSyncQuotaBtn && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              title="Actualiza el apartado Deudas del presupuesto de este mes con la suma de cuotas activas"
              onClick={() => onSyncEnvelopeQuota!(analytics.totalPayableMonthlyTarget)}
            >
              <RefreshCw size={14} /> Ajustar Presupuesto a{' '}
              {formatMoney(analytics.totalPayableMonthlyTarget, currencySymbol)}
            </button>
          )}

          <button
            type="button"
            className={`btn ${isCreatorOpen ? 'btn-ghost' : 'btn-cyan'}`}
            data-tour="debts-create-button"
            onClick={handleOpenCreatorForCurrentTab}
          >
            {isCreatorOpen ? (
              <>
                <ChevronUp size={16} /> Ocultar Formulario
              </>
            ) : (
              <>
                <Plus size={16} /> Nueva Cuenta
              </>
            )}
          </button>
        </div>
      </div>

      {/* 3. Collapsible Creator Panel */}
      {isCreatorOpen && (
        <form
          onSubmit={handleCreate}
          className="neon-card debts-creator-card"
          data-tour="debts-create-form"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '16px',
            }}
          >
            <h4 style={{ margin: 0, fontSize: '0.98rem' }}>Nueva Deuda o Préstamo</h4>

            <div className="segmented-control">
              <button
                type="button"
                className={`seg-btn ${kind === 'payable' ? 'active' : ''}`}
                onClick={() => setKind('payable')}
              >
                Yo debo este dinero
              </button>
              <button
                type="button"
                className={`seg-btn ${kind === 'receivable' ? 'active' : ''}`}
                onClick={() => setKind('receivable')}
              >
                Me deben este dinero
              </button>
            </div>
          </div>

          <div className="debts-form-grid">
            <div>
              <label className="field-label">Concepto o motivo</label>
              <input
                type="text"
                required
                className="neon-input"
                placeholder={
                  kind === 'payable'
                    ? 'Ej. Compra a plazos, préstamo recibido...'
                    : 'Ej. Préstamo entregado, venta fiada...'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">
                {kind === 'payable' ? '¿A quién le debes?' : '¿Quién te debe?'}
              </label>
              <input
                type="text"
                required
                className="neon-input"
                placeholder="Persona o entidad"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Capital inicial ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                className="neon-input mono-input"
                placeholder="0.00"
                value={principalStr}
                onChange={(e) => setPrincipalStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">
                {kind === 'payable'
                  ? `Cuota mensual planeada (${currencySymbol})`
                  : `Cobro mensual estimado (${currencySymbol})`}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="neon-input mono-input"
                placeholder="Opcional (0 = libre)"
                value={monthlyTargetStr}
                onChange={(e) => setMonthlyTargetStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Fecha límite (Opcional)</label>
              <input
                type="date"
                className="neon-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Prioridad</label>
              <select
                className="neon-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as DebtPriority)}
              >
                <option value="baja">Baja</option>
                <option value="media">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
          </div>

          {/* Clean Interest Configuration Block */}
          <div className="debt-interest-config-box">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Percent size={14} className="text-cyan" /> Condición de intereses
              </span>

              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${interestMode === 'none' ? 'active' : ''}`}
                  onClick={() => setInterestMode('none')}
                >
                  Sin interés
                </button>
                <button
                  type="button"
                  className={`seg-btn ${interestMode === 'fixed_total' ? 'active' : ''}`}
                  onClick={() => setInterestMode('fixed_total')}
                >
                  Fijo total
                </button>
                <button
                  type="button"
                  className={`seg-btn ${interestMode === 'simple_monthly' ? 'active' : ''}`}
                  onClick={() => setInterestMode('simple_monthly')}
                >
                  Mensual simple
                </button>
                <button
                  type="button"
                  className={`seg-btn ${interestMode === 'compound_monthly' ? 'active' : ''}`}
                  onClick={() => setInterestMode('compound_monthly')}
                >
                  Mensual compuesto
                </button>
              </div>
            </div>

            {interestMode !== 'none' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    interestMode === 'fixed_total' ? 'auto 180px 1fr' : '200px 1fr',
                  gap: '12px',
                  alignItems: 'center',
                  marginTop: '12px',
                }}
              >
                {interestMode === 'fixed_total' && (
                  <div className="mini-fee-toggle">
                    <button
                      type="button"
                      className={fixedInputType === 'percent' ? 'active' : ''}
                      onClick={() => setFixedInputType('percent')}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      className={fixedInputType === 'amount' ? 'active' : ''}
                      onClick={() => setFixedInputType('amount')}
                    >
                      {currencySymbol}
                    </button>
                  </div>
                )}

                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="neon-input mono-input"
                  placeholder={
                    interestMode === 'fixed_total' && fixedInputType === 'amount'
                      ? `Monto (${currencySymbol})`
                      : 'Ej. 10 (%)'
                  }
                  value={interestValStr}
                  onChange={(e) => setInterestValStr(e.target.value)}
                />

                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {createInterestPreview ? (
                    <>
                      <span className="text-cyan">{createInterestPreview.summary}</span>
                      {createInterestPreview.warnQuota && (
                        <div className="text-amber" style={{ marginTop: '3px' }}>
                          Atención: la cuota mensual es menor o igual al interés mensual; el capital no bajará con esa cuota.
                        </div>
                      )}
                    </>
                  ) : interestMode === 'fixed_total' ? (
                    'Se suma una sola vez al capital acordado.'
                  ) : interestMode === 'simple_monthly' ? (
                    'Se calcula cada mes cumplido sobre el capital pendiente.'
                  ) : (
                    'Se calcula cada mes sobre capital + intereses acumulados.'
                  )}
                </div>
              </div>
            )}
          </div>

          <div style={{ marginTop: '12px' }}>
            <label className="field-label">Notas o condiciones (Opcional)</label>
            <input
              type="text"
              className="neon-input"
              placeholder="Ej. Pagar los días 15 por transferencia..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginTop: '14px',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div
                className="neon-switch"
                onClick={() => setSyncInitialCashflow((v) => !v)}
                role="switch"
                aria-checked={syncInitialCashflow}
              >
                <div className={`switch-track ${syncInitialCashflow ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {kind === 'receivable'
                    ? 'Entregué este dinero hoy desde mi saldo actual (descontar del Libro Diario)'
                    : 'Recibí este dinero prestado hoy (sumar al Libro Diario)'}
                </span>
              </div>

              {syncInitialCashflow && (
                <div style={{ display: 'inline-flex', gap: '6px' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      initialMethod === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                    }`}
                    onClick={() => setInitialMethod('efectivo')}
                  >
                    <Banknote size={13} /> Efectivo
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      initialMethod === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                    }`}
                    onClick={() => setInitialMethod('transferencia')}
                  >
                    <Smartphone size={13} /> Transferencia
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsCreatorOpen(false)}
              >
                Cancelar
              </button>
              <button type="submit" disabled={creating} className="btn btn-cyan">
                <Check size={15} /> {creating ? 'Guardando...' : 'Guardar Cuenta'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4. Cards List */}
      {visibleItems.length === 0 ? (
        <div className="neon-card empty-state" data-tour="debts-list">
          <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>
            {viewMode === 'payable'
              ? 'No tienes deudas pendientes por pagar'
              : viewMode === 'receivable'
                ? 'Nadie tiene cuentas pendientes contigo'
                : 'Aún no hay cuentas saldadas o archivadas'}
          </h4>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            {viewMode === 'settled'
              ? 'Cuando completes el 100% de una deuda o cobro aparecerá aquí automáticamente.'
              : 'Usa el botón «+ Nueva Cuenta» para registrar capital, intereses, abonos y vencimientos.'}
          </p>
        </div>
      ) : (
        <div className="debts-cards-grid" data-tour="debts-list">
          {visibleItems.map((item) => {
            const d = item.debt;
            const isPayable = d.kind === 'payable';
            const prioMeta = PRIORITY_META[d.priority || 'media'];
            const eventsList = d.events || [];
            const isHistoryOpen = Boolean(expandedHistory[d.id]);
            const intBadge = formatInterestBadge(d, currencySymbol);
            const hasInterestData =
              (d.interestMode && d.interestMode !== 'none') ||
              item.totalInterestCharged > 0 ||
              item.totalInterestPaid > 0;

            let dueChip: React.ReactNode = null;
            if (item.isSettled) {
              dueChip = (
                <span className="debt-status-chip settled">
                  <CheckCircle2 size={12} /> Saldada
                </span>
              );
            } else if (item.dueStatus === 'overdue') {
              dueChip = (
                <span className="debt-status-chip overdue">
                  <AlertCircle size={12} /> Vencida ({Math.abs(item.daysUntilDue || 0)}d)
                </span>
              );
            } else if (item.dueStatus === 'due_soon') {
              dueChip = (
                <span className="debt-status-chip due-soon">
                  <Clock size={12} />{' '}
                  {item.daysUntilDue === 0
                    ? 'Vence hoy'
                    : `Vence en ${item.daysUntilDue} día(s)`}
                </span>
              );
            } else if (d.dueDate) {
              dueChip = (
                <span className="debt-status-chip on-track">
                  <Calendar size={12} /> Límite: {formatShortDate(d.dueDate)}
                </span>
              );
            }

            return (
              <div key={d.id} className="neon-card debt-card">
                <div className="debt-card-top">
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                        marginBottom: '6px',
                      }}
                    >
                      <span className={`debt-kind-tag ${isPayable ? 'payable' : 'receivable'}`}>
                        {isPayable ? 'POR PAGAR' : 'POR COBRAR'}
                      </span>
                      {!item.isSettled && (
                        <span className={`debt-prio-badge ${prioMeta.badgeClass}`}>
                          {prioMeta.label}
                        </span>
                      )}
                      {intBadge && (
                        <span className="debt-interest-badge">
                          <Percent size={11} /> {intBadge}
                        </span>
                      )}
                      {dueChip}
                    </div>

                    <h4 style={{ margin: '0 0 3px', fontSize: '1.04rem' }}>{d.name}</h4>
                    <div className="debt-counterparty-line">
                      <User size={13} />
                      <span>
                        Persona / Entidad: <strong>{d.counterparty}</strong>
                      </span>
                      {d.notes && <span>· {d.notes}</span>}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Editar cuenta"
                      onClick={() => openEditModal(d)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Eliminar o archivar cuenta"
                      onClick={() => onDeleteDebt(d.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Numbers Box */}
                <div className="debt-numbers-row">
                  <div>
                    <span className="debt-num-label">
                      {hasInterestData ? 'Total con Interés' : 'Capital Acordado'}
                    </span>
                    <strong className="mono">{formatMoney(item.totalAgreed, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="debt-num-label">
                      {isPayable ? 'Ya Pagado' : 'Ya Cobrado'}
                    </span>
                    <strong className="mono text-emerald">
                      {formatMoney(item.totalPaidOrCollected, currencySymbol)}
                    </strong>
                  </div>
                  <div>
                    <span className="debt-num-label">Saldo Pendiente</span>
                    <strong
                      className={`mono ${
                        item.isSettled
                          ? 'text-emerald'
                          : isPayable
                            ? 'text-magenta'
                            : 'text-cyan'
                      }`}
                    >
                      {formatMoney(item.remainingBalance, currencySymbol)}
                    </strong>
                  </div>
                </div>

                {/* Principal vs Interest Breakdown Strip (only when interest applies) */}
                {hasInterestData && (
                  <div className="debt-interest-breakdown">
                    <span>
                      Capital pendiente:{' '}
                      <strong className="mono">
                        {formatMoney(item.remainingPrincipal, currencySymbol)}
                      </strong>
                    </span>
                    <span>
                      Interés pendiente:{' '}
                      <strong className="mono text-amber">
                        {formatMoney(item.pendingInterest, currencySymbol)}
                      </strong>
                    </span>
                    <span>
                      {isPayable ? 'Interés pagado:' : 'Ganancia interés:'}{' '}
                      <strong
                        className={`mono ${isPayable ? 'text-magenta' : 'text-emerald'}`}
                      >
                        {isPayable ? '' : '+'}
                        {formatMoney(item.totalInterestPaid, currencySymbol)}
                      </strong>
                    </span>
                  </div>
                )}

                {/* Insufficient Monthly Quota Alert */}
                {item.quotaInsufficientWarning && !item.isSettled && (
                  <div className="debt-quota-warning">
                    <AlertTriangle size={14} />
                    <span>
                      La cuota mensual ({formatMoney(d.monthlyTarget, currencySymbol)}) no cubre el
                      interés estimado ({formatMoney(item.estimatedMonthlyInterest, currencySymbol)}
                      /mes). Sube la cuota para bajar el capital.
                    </span>
                  </div>
                )}

                {/* Progress Bar */}
                <div style={{ margin: '12px 0' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.76rem',
                      color: 'var(--text-secondary)',
                      marginBottom: '5px',
                    }}
                  >
                    <span>Avance: {item.progressPercent}% completado</span>
                    {d.monthlyTarget > 0 && !item.isSettled && (
                      <span>
                        Cuota mes:{' '}
                        <strong className="mono">
                          {formatMoney(d.monthlyTarget, currencySymbol)}
                        </strong>
                      </span>
                    )}
                  </div>
                  <div className="progress-track" style={{ height: '7px' }}>
                    <div
                      className={`progress-fill ${
                        item.isSettled
                          ? 'fill-emerald'
                          : isPayable
                            ? 'fill-cyan'
                            : 'fill-emerald'
                      }`}
                      style={{ width: `${item.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Action Strip */}
                <div className="debt-card-actions">
                  {!item.isSettled && d.active && (
                    <>
                      <button
                        type="button"
                        className={`btn btn-sm ${isPayable ? 'btn-cyan' : 'btn-emerald'}`}
                        data-tour="debts-payment-button"
                        onClick={() => openEventModal(item, 'payment')}
                      >
                        <Check size={14} />
                        {isPayable ? 'Registrar Abono' : 'Registrar Cobro'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => openEventModal(item, 'increase')}
                      >
                        <Plus size={13} /> Más Opciones
                      </button>
                    </>
                  )}

                  {eventsList.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ marginLeft: 'auto' }}
                      onClick={() =>
                        setExpandedHistory((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                      }
                    >
                      <History size={13} /> Movimientos ({eventsList.length}){' '}
                      {isHistoryOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                </div>

                {/* Collapsible Event History */}
                {isHistoryOpen && eventsList.length > 0 && (
                  <div className="inv-events-drawer">
                    <div className="inv-events-list">
                      {eventsList.map((ev) => {
                        const label =
                          ev.kind === 'payment'
                            ? isPayable
                              ? 'ABONO'
                              : 'COBRO'
                            : ev.kind === 'increase'
                              ? 'CAPITAL +'
                              : ev.kind === 'interest_charge'
                                ? 'INTERÉS +'
                                : 'DESCUENTO';
                        const tone =
                          ev.kind === 'payment'
                            ? 'emerald'
                            : ev.kind === 'increase' || ev.kind === 'interest_charge'
                              ? 'rose'
                              : 'cyan';
                        return (
                          <div key={ev.id} className="inv-event-row">
                            <div style={{ flex: 1 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  flexWrap: 'wrap',
                                }}
                              >
                                <span className={`inv-ev-badge tone-${tone}`}>{label}</span>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  {formatShortDate(ev.date)}
                                </span>
                                {ev.kind === 'payment' &&
                                  ev.interestPortion !== undefined &&
                                  ev.interestPortion > 0 && (
                                    <span
                                      style={{ fontSize: '0.72rem', color: 'var(--neon-amber)' }}
                                    >
                                      (Interés: {formatMoney(ev.interestPortion, currencySymbol)})
                                    </span>
                                  )}
                                {ev.syncedToLedger && ev.paymentMethod && (
                                  <span className="inv-ev-ledger-chip">
                                    Libro Diario · {getPaymentMethodLabel(ev.paymentMethod)}
                                  </span>
                                )}
                              </div>
                              {ev.note && (
                                <div
                                  style={{
                                    fontSize: '0.76rem',
                                    color: 'var(--text-secondary)',
                                    marginTop: '2px',
                                  }}
                                >
                                  {ev.note}
                                </div>
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <strong className="mono" style={{ fontSize: '0.84rem' }}>
                                {formatMoney(ev.amount, currencySymbol)}
                              </strong>
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Revertir registro"
                                onClick={() => onDeleteDebtEvent(d.id, ev.id)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 5. Protected Modal: Record Payment / Collection / Interest / Discount */}
      {eventModalItem && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3>{eventModalItem.debt.name}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEventModalItem(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="inv-modal-kind-tabs" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'payment' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('payment');
                  setEventAmountStr(String(eventModalItem.remainingBalance));
                }}
              >
                {eventModalItem.debt.kind === 'payable' ? 'Abonar' : 'Cobrar'}
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'increase' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('increase');
                  setEventAmountStr('');
                }}
              >
                + Capital
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'interest_charge' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('interest_charge');
                  setEventAmountStr(
                    eventModalItem.estimatedMonthlyInterest > 0
                      ? String(eventModalItem.estimatedMonthlyInterest)
                      : ''
                  );
                }}
              >
                + Interés
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'forgiven' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('forgiven');
                  setEventAmountStr('');
                }}
              >
                Descuento
              </button>
            </div>

            <form
              onSubmit={handleSaveEvent}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}
            >
              <div className="inv-modal-explainer">
                {eventKind === 'payment' &&
                  (eventModalItem.debt.kind === 'payable'
                    ? `Saldo pendiente: ${formatMoney(eventModalItem.remainingBalance, currencySymbol)}. Registra cuánto estás abonando.`
                    : `Saldo por cobrar: ${formatMoney(eventModalItem.remainingBalance, currencySymbol)}. Registra cuánto cobraste.`)}
                {eventKind === 'increase' &&
                  'Suma capital adicional si pediste o prestaste más dinero en esta misma cuenta.'}
                {eventKind === 'interest_charge' &&
                  'Suma un cargo por intereses o mora al saldo pendiente sin tocar tu efectivo hoy.'}
                {eventKind === 'forgiven' &&
                  'Aplica un descuento o rebaja acordada sobre el saldo pendiente.'}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Monto ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    autoFocus
                    className="neon-input mono-input"
                    placeholder="0.00"
                    value={eventAmountStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEventAmountStr(val);
                      if (!customInterestSplit && eventModalItem.pendingInterest > 0) {
                        const num = Math.max(0, parseFloat(val) || 0);
                        setEventInterestPortionStr(
                          String(round2(Math.min(num, eventModalItem.pendingInterest)))
                        );
                      }
                    }}
                  />
                </div>

                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    required
                    className="neon-input"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Interest vs Principal Split Preview when paying an interest-bearing debt */}
              {eventKind === 'payment' && eventModalItem.pendingInterest > 0 && (
                <div className="debt-interest-config-box" style={{ marginTop: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      Desglose de este {eventModalItem.debt.kind === 'payable' ? 'pago' : 'cobro'}:
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                      onClick={() => setCustomInterestSplit((v) => !v)}
                    >
                      {customInterestSplit ? 'Automático' : 'Editar parte de interés'}
                    </button>
                  </div>

                  {customInterestSplit && (
                    <div style={{ marginTop: '8px' }}>
                      <label className="field-label">
                        Parte aplicada a interés ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="neon-input mono-input"
                        value={eventInterestPortionStr}
                        onChange={(e) => setEventInterestPortionStr(e.target.value)}
                      />
                    </div>
                  )}

                  {paymentSplitPreview && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.8rem',
                        marginTop: '8px',
                      }}
                    >
                      <span>
                        Cubre interés:{' '}
                        <strong className="mono text-amber">
                          {formatMoney(paymentSplitPreview.intPart, currencySymbol)}
                        </strong>
                      </span>
                      <span>
                        Reduce capital:{' '}
                        <strong className="mono text-emerald">
                          {formatMoney(paymentSplitPreview.capPart, currencySymbol)}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {eventKind === 'payment' && (
                <div className="inv-ledger-credit-box">
                  <div
                    className="neon-switch"
                    onClick={() => setEventSyncLedger((v) => !v)}
                    role="switch"
                    aria-checked={eventSyncLedger}
                  >
                    <div className={`switch-track ${eventSyncLedger ? 'on' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                    <span>
                      {eventModalItem.debt.kind === 'payable'
                        ? 'Descontar este pago de mi Libro Diario'
                        : 'Sumar este cobro a mi Libro Diario'}
                    </span>
                  </div>

                  {eventSyncLedger && (
                    <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          eventMethod === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        onClick={() => setEventMethod('efectivo')}
                      >
                        <Banknote size={14} /> Efectivo
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          eventMethod === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        onClick={() => setEventMethod('transferencia')}
                      >
                        <Smartphone size={14} /> Transferencia
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="field-label">Nota opcional</label>
                <input
                  type="text"
                  className="neon-input"
                  placeholder="Ej. Cuota #2, pago parcial..."
                  value={eventNote}
                  onChange={(e) => setEventNote(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '4px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEventModalItem(null)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={savingEvent} className="btn btn-cyan">
                  <Check size={15} /> {savingEvent ? 'Guardando...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Protected Modal: Edit Debt */}
      {editingDebt && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <h3>Editar Cuenta</h3>
              <button type="button" className="icon-btn" onClick={() => setEditingDebt(null)}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div>
                <label className="field-label">Concepto</label>
                <input
                  type="text"
                  required
                  className="neon-input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Persona o entidad</label>
                  <input
                    type="text"
                    required
                    className="neon-input"
                    value={editCounterparty}
                    onChange={(e) => setEditCounterparty(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Prioridad</label>
                  <select
                    className="neon-select"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as DebtPriority)}
                  >
                    <option value="baja">Baja</option>
                    <option value="media">Normal</option>
                    <option value="alta">Alta</option>
                    <option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Capital inicial ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="neon-input mono-input"
                    value={editPrincipalStr}
                    onChange={(e) => setEditPrincipalStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Cuota mensual ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="neon-input mono-input"
                    value={editMonthlyStr}
                    onChange={(e) => setEditMonthlyStr(e.target.value)}
                  />
                </div>
              </div>

              {/* Edit Interest Config */}
              <div className="debt-interest-config-box" style={{ marginTop: 0 }}>
                <label className="field-label">Condición de intereses</label>
                <select
                  className="neon-select"
                  value={editInterestMode}
                  onChange={(e) => setEditInterestMode(e.target.value as DebtInterestMode)}
                >
                  <option value="none">Sin interés</option>
                  <option value="fixed_total">Interés fijo sobre el total</option>
                  <option value="simple_monthly">Interés mensual simple (% al mes)</option>
                  <option value="compound_monthly">Interés mensual compuesto (% al mes)</option>
                </select>

                {editInterestMode !== 'none' && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        editInterestMode === 'fixed_total' ? 'auto 1fr' : '1fr',
                      gap: '10px',
                      alignItems: 'center',
                      marginTop: '10px',
                    }}
                  >
                    {editInterestMode === 'fixed_total' && (
                      <div className="mini-fee-toggle">
                        <button
                          type="button"
                          className={editFixedInputType === 'percent' ? 'active' : ''}
                          onClick={() => setEditFixedInputType('percent')}
                        >
                          %
                        </button>
                        <button
                          type="button"
                          className={editFixedInputType === 'amount' ? 'active' : ''}
                          onClick={() => setEditFixedInputType('amount')}
                        >
                          {currencySymbol}
                        </button>
                      </div>
                    )}
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="neon-input mono-input"
                      placeholder={
                        editInterestMode === 'fixed_total' && editFixedInputType === 'amount'
                          ? `Monto fijo (${currencySymbol})`
                          : 'Porcentaje (%)'
                      }
                      value={editInterestValStr}
                      onChange={(e) => setEditInterestValStr(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Fecha límite</label>
                  <input
                    type="date"
                    className="neon-input"
                    value={editDueDate}
                    onChange={(e) => setEditDueDate(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Notas</label>
                  <input
                    type="text"
                    className="neon-input"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>

              <div
                className="neon-switch"
                onClick={() => setEditActive((v) => !v)}
                role="switch"
                aria-checked={editActive}
              >
                <div className={`switch-track ${editActive ? 'on' : ''}`}>
                  <div className="switch-thumb" />
                </div>
                <span>Cuenta activa</span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '6px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingDebt(null)}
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
