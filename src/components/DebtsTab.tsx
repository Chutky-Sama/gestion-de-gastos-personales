import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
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
} from '../../shared/calculations';
import {
  DebtDefinition,
  DebtEventKind,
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
      notes?: string;
      active?: boolean;
    }
  ) => Promise<void>;
  onRecordDebtEvent: (
    id: string,
    payload: {
      kind: DebtEventKind;
      amount: number;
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
  baja: { label: 'Prioridad Baja', badgeClass: 'debt-prio-low' },
  media: { label: 'Normal', badgeClass: 'debt-prio-medium' },
  alta: { label: 'Prioridad Alta', badgeClass: 'debt-prio-high' },
  urgente: { label: 'Urgente', badgeClass: 'debt-prio-urgent' },
};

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
  const [notes, setNotes] = useState('');
  const [syncInitialCashflow, setSyncInitialCashflow] = useState(false);
  const [initialMethod, setInitialMethod] = useState<PaymentMethod>('efectivo');
  const [creating, setCreating] = useState(false);

  // Per-card history drawer
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  // Event modal (Payment / Collection / Increase / Forgiven)
  const [eventModalItem, setEventModalItem] = useState<DebtComputedMetrics | null>(null);
  const [eventKind, setEventKind] = useState<DebtEventKind>('payment');
  const [eventAmountStr, setEventAmountStr] = useState('');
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
        notes: notes.trim() || undefined,
        syncInitialCashflow,
        paymentMethod: initialMethod,
      });
      setName('');
      setCounterparty('');
      setPrincipalStr('');
      setMonthlyTargetStr('');
      setDueDate('');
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
    setEventNote('');

    if (initialKind === 'payment') {
      const suggested =
        item.debt.monthlyTarget > 0
          ? Math.min(item.remainingBalance, item.debt.monthlyTarget)
          : item.remainingBalance;
      setEventAmountStr(suggested > 0 ? String(suggested) : '');
    } else {
      setEventAmountStr('');
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventModalItem) return;
    const amt = parseFloat(eventAmountStr);
    if (Number.isNaN(amt) || amt <= 0) return;

    setSavingEvent(true);
    try {
      await onRecordDebtEvent(eventModalItem.debt.id, {
        kind: eventKind,
        amount: amt,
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
    setEditNotes(debt.notes || '');
    setEditActive(debt.active);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt || !editName.trim()) return;
    const principal = parseFloat(editPrincipalStr);
    if (Number.isNaN(principal) || principal <= 0) return;

    await onUpdateDebt(editingDebt.id, {
      name: editName.trim(),
      counterparty: editCounterparty.trim() || 'Particular',
      principalAmount: principal,
      monthlyTarget: Math.max(0, parseFloat(editMonthlyStr) || 0),
      dueDate: editDueDate || null,
      priority: editPriority,
      notes: editNotes.trim(),
      active: editActive,
    });
    setEditingDebt(null);
  };

  const showSyncQuotaBtn =
    onSyncEnvelopeQuota &&
    analytics.totalPayableMonthlyTarget > 0 &&
    Math.abs(analytics.totalPayableMonthlyTarget - currentDeudasEnvelopePlanned) > 0.01;

  return (
    <div className="debts-root">
      {/* 1. Clean 4-Card Summary Row */}
      <div className="debts-kpi-grid">
        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Lo que Debo ({currencyCode})</span>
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
            <span>
              Abonado mes:{' '}
              <strong className="mono text-emerald">
                {formatMoney(analytics.payablePaidThisMonth, currencySymbol)}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Lo que Me Deben ({currencyCode})</span>
            <ArrowDownLeft size={15} className="text-emerald" />
          </div>
          <div className="kpi-value text-emerald">
            {formatMoney(analytics.totalReceivableRemaining, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Cuentas activas: <strong className="mono">{analytics.activeReceivableCount}</strong>
            </span>
            <span>
              Ya cobrado:{' '}
              <strong className="mono text-cyan">
                {formatMoney(analytics.totalReceivableCollected, currencySymbol)}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Posición Neta</span>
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
                  ? 'Saldo neto pendiente por pagar'
                  : 'Sin saldo neto pendiente'}
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Vencimientos y Avance</span>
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
      <div className="debts-toolbar">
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
            Saldadas / Archivo
            <span className="seg-count">{analytics.settledCount}</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {showSyncQuotaBtn && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              title="Actualiza el presupuesto del sobre Deudas de este mes con la suma de cuotas mensuales activas"
              onClick={() => onSyncEnvelopeQuota!(analytics.totalPayableMonthlyTarget)}
            >
              <RefreshCw size={14} /> Ajustar Sobre Deudas a{' '}
              {formatMoney(analytics.totalPayableMonthlyTarget, currencySymbol)}
            </button>
          )}

          <button
            type="button"
            className={`btn ${isCreatorOpen ? 'btn-ghost' : 'btn-cyan'}`}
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
        <form onSubmit={handleCreate} className="neon-card debts-creator-card">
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
            <h4 style={{ margin: 0, fontSize: '0.98rem' }}>
              Registrar Nueva Deuda o Cuenta por Cobrar ({currencyCode})
            </h4>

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
                    ? 'Ej. Compra a plazos, préstamo familiar...'
                    : 'Ej. Dinero prestado, mercancía fiada...'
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
                placeholder="Nombre de la persona o entidad"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Monto total acordado ({currencySymbol})</label>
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
                <option value="baja">Prioridad Baja</option>
                <option value="media">Normal / Media</option>
                <option value="alta">Prioridad Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>

            <div style={{ gridColumn: 'span 2' }}>
              <label className="field-label">Notas o condiciones (Opcional)</label>
              <input
                type="text"
                className="neon-input"
                placeholder="Ej. Sin intereses, pagar los días 15 por transferencia..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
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
                    : 'Recibí este dinero prestado hoy (sumar entrada al Libro Diario)'}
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
        <div className="neon-card empty-state">
          <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>
            {viewMode === 'payable'
              ? `No tienes deudas pendientes por pagar en ${currencyCode}`
              : viewMode === 'receivable'
                ? `Nadie tiene cuentas pendientes contigo en ${currencyCode}`
                : 'Aún no hay cuentas saldadas o archivadas'}
          </h4>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            {viewMode === 'settled'
              ? 'Cuando completes el 100% de una deuda o cobro aparecerá aquí automáticamente.'
              : 'Usa el botón «+ Nueva Cuenta» para llevar el control detallado de abonos y fechas.'}
          </p>
        </div>
      ) : (
        <div className="debts-cards-grid">
          {visibleItems.map((item) => {
            const d = item.debt;
            const isPayable = d.kind === 'payable';
            const prioMeta = PRIORITY_META[d.priority || 'media'];
            const eventsList = d.events || [];
            const isHistoryOpen = Boolean(expandedHistory[d.id]);

            let dueChip: React.ReactNode = null;
            if (item.isSettled) {
              dueChip = (
                <span className="debt-status-chip settled">
                  <CheckCircle2 size={12} /> Saldada 100%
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
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <span className={`debt-kind-tag ${isPayable ? 'payable' : 'receivable'}`}>
                        {isPayable ? 'POR PAGAR' : 'POR COBRAR'}
                      </span>
                      {!item.isSettled && (
                        <span className={`debt-prio-badge ${prioMeta.badgeClass}`}>
                          {prioMeta.label}
                        </span>
                      )}
                      {dueChip}
                    </div>

                    <h4 style={{ margin: '0 0 3px', fontSize: '1.04rem' }}>{d.name}</h4>
                    <div className="debt-counterparty-line">
                      <User size={13} />
                      <span>
                        {isPayable ? 'Acreedor:' : 'Deudor:'} <strong>{d.counterparty}</strong>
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

                {/* 3-Column Numbers Box */}
                <div className="debt-numbers-row">
                  <div>
                    <span className="debt-num-label">Total Acordado</span>
                    <strong className="mono">{formatMoney(item.totalAgreed, currencySymbol)}</strong>
                  </div>
                  <div>
                    <span className="debt-num-label">
                      {isPayable ? 'Ya Abonado' : 'Ya Cobrado'}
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
                        Cuota sugerida:{' '}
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
                        <Plus size={13} /> Ampliar / Ajustar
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
                      <History size={13} /> Historial ({eventsList.length}){' '}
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
                              ? 'AMPLIACIÓN'
                              : 'DESCUENTO';
                        const tone =
                          ev.kind === 'payment'
                            ? 'emerald'
                            : ev.kind === 'increase'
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

      {/* 5. Protected Modal: Record Payment / Collection / Adjustment */}
      {eventModalItem && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '500px' }}>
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

            <div className="inv-modal-kind-tabs" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'payment' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('payment');
                  setEventAmountStr(String(eventModalItem.remainingBalance));
                }}
              >
                {eventModalItem.debt.kind === 'payable' ? 'Abonar Pago' : 'Registrar Cobro'}
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'increase' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('increase');
                  setEventAmountStr('');
                }}
              >
                Sumar al Total
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'forgiven' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('forgiven');
                  setEventAmountStr('');
                }}
              >
                Descuento / Perdón
              </button>
            </div>

            <form
              onSubmit={handleSaveEvent}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}
            >
              <div className="inv-modal-explainer">
                {eventKind === 'payment' &&
                  (eventModalItem.debt.kind === 'payable'
                    ? `Saldo pendiente actual: ${formatMoney(eventModalItem.remainingBalance, currencySymbol)}. Registra cuánto estás abonando hoy.`
                    : `Saldo por cobrar actual: ${formatMoney(eventModalItem.remainingBalance, currencySymbol)}. Registra cuánto te pagaron hoy.`)}
                {eventKind === 'increase' &&
                  'Aumenta el monto total de esta cuenta si pediste o entregaste una cantidad adicional o hubo un recargo.'}
                {eventKind === 'forgiven' &&
                  'Reduce el saldo pendiente por un descuento acordado o perdón parcial sin mover tu efectivo.'}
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
                    onChange={(e) => setEventAmountStr(e.target.value)}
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
                        ? `Descontar automáticamente este pago de mi Libro Diario (${currencyCode})`
                        : `Sumar automáticamente este cobro a mi Libro Diario (${currencyCode})`}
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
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
          <div className="modal-panel" style={{ maxWidth: '500px' }}>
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
                  <label className="field-label">
                    {editingDebt.kind === 'payable' ? 'Acreedor' : 'Deudor'}
                  </label>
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
                    <option value="baja">Prioridad Baja</option>
                    <option value="media">Normal / Media</option>
                    <option value="alta">Prioridad Alta</option>
                    <option value="urgente">Urgente</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Monto base inicial ({currencySymbol})</label>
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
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
