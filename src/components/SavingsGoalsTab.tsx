import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  PiggyBank,
  Plus,
  Smartphone,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  BudgetRuleAnalytics,
  SavingsGoalComputedMetrics,
  computeSavingsGoalsSummary,
  getTodayDateString,
  round2,
} from '../../shared/calculations';
import {
  PaymentMethod,
  SavingsGoal,
  SavingsGoalColor,
  SavingsGoalEventKind,
} from '../../shared/types';
import { formatMoney, formatShortDate, getPaymentMethodLabel } from '../utils/format';

interface SavingsGoalsTabProps {
  monthKey: string;
  currencyCode: string;
  currencySymbol: string;
  goals: SavingsGoal[];
  budgetRuleAnalytics?: BudgetRuleAnalytics;
  onNavigateEnvelopeRule?: () => void;
  onCreateGoal: (payload: {
    name: string;
    targetAmount: number;
    targetDate?: string;
    color?: SavingsGoalColor;
    notes?: string;
    initialDeposit?: number;
    syncInitialToLedger?: boolean;
    paymentMethod?: PaymentMethod;
  }) => Promise<void>;
  onUpdateGoal: (
    id: string,
    payload: {
      name?: string;
      targetAmount?: number;
      targetDate?: string | null;
      color?: SavingsGoalColor;
      notes?: string;
      active?: boolean;
    }
  ) => Promise<void>;
  onRecordGoalEvent: (
    id: string,
    payload: {
      kind: SavingsGoalEventKind;
      amount: number;
      date?: string;
      monthKey?: string;
      paymentMethod?: PaymentMethod;
      syncToLedger?: boolean;
      note?: string;
    }
  ) => Promise<void>;
  onDeleteGoalEvent: (id: string, eventId: string) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const COLOR_META: Record<
  SavingsGoalColor,
  { label: string; fillClass: string; textClass: string }
> = {
  emerald: {
    label: 'Esmeralda',
    fillClass: 'fill-emerald',
    textClass: 'text-emerald',
  },
  cyan: {
    label: 'Cian',
    fillClass: 'fill-cyan',
    textClass: 'text-cyan',
  },
  violet: {
    label: 'Violeta',
    fillClass: 'fill-violet',
    textClass: 'text-violet',
  },
  amber: {
    label: 'Ámbar',
    fillClass: 'fill-amber',
    textClass: 'text-amber',
  },
};

export const SavingsGoalsTab: React.FC<SavingsGoalsTabProps> = ({
  monthKey,
  currencySymbol,
  goals,
  budgetRuleAnalytics,
  onNavigateEnvelopeRule,
  onCreateGoal,
  onUpdateGoal,
  onRecordGoalEvent,
  onDeleteGoalEvent,
  onDeleteGoal,
}) => {
  const analytics = useMemo(() => computeSavingsGoalsSummary(goals), [goals]);

  const [viewFilter, setViewFilter] = useState<'active' | 'completed'>('active');
  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(goals.length === 0);

  // Create form
  const [name, setName] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [color, setColor] = useState<SavingsGoalColor>('emerald');
  const [initialDepositStr, setInitialDepositStr] = useState('');
  const [syncInitial, setSyncInitial] = useState(false);
  const [initialMethod, setInitialMethod] = useState<PaymentMethod>('efectivo');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // History expand
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  // Event modal
  const [eventModalItem, setEventModalItem] =
    useState<SavingsGoalComputedMetrics | null>(null);
  const [eventKind, setEventKind] = useState<SavingsGoalEventKind>('deposit');
  const [eventAmountStr, setEventAmountStr] = useState('');
  const [eventDate, setEventDate] = useState(getTodayDateString());
  const [eventSyncLedger, setEventSyncLedger] = useState(true);
  const [eventMethod, setEventMethod] = useState<PaymentMethod>('efectivo');
  const [eventNote, setEventNote] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  // Edit modal
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [editName, setEditName] = useState('');
  const [editTargetStr, setEditTargetStr] = useState('');
  const [editTargetDate, setEditTargetDate] = useState('');
  const [editColor, setEditColor] = useState<SavingsGoalColor>('emerald');
  const [editNotes, setEditNotes] = useState('');

  const visibleItems = useMemo(() => {
    return analytics.items.filter((it) => {
      if (viewFilter === 'completed') return it.isCompleted || !it.goal.active;
      return it.goal.active && !it.isCompleted;
    });
  }, [analytics.items, viewFilter]);

  const createMonthlyHint = useMemo(() => {
    const tgt = Math.max(0, parseFloat(targetStr) || 0);
    const init = Math.max(0, parseFloat(initialDepositStr) || 0);
    const rem = Math.max(0, tgt - init);
    if (rem <= 0 || !targetDate) return null;
    const ms = Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${getTodayDateString()}T00:00:00Z`);
    const days = Math.round(ms / (1000 * 60 * 60 * 24));
    if (!Number.isFinite(days) || days <= 0) return null;
    const months = Math.max(1, Math.ceil(days / 30));
    return {
      months,
      perMonth: round2(rem / months),
    };
  }, [targetStr, initialDepositStr, targetDate]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const tgt = parseFloat(targetStr);
    if (!name.trim() || Number.isNaN(tgt) || tgt <= 0) return;

    setCreating(true);
    try {
      await onCreateGoal({
        name: name.trim(),
        targetAmount: tgt,
        targetDate: targetDate || undefined,
        color,
        notes: notes.trim() || undefined,
        initialDeposit: Math.max(0, parseFloat(initialDepositStr) || 0),
        syncInitialToLedger: syncInitial,
        paymentMethod: initialMethod,
      });
      setName('');
      setTargetStr('');
      setTargetDate('');
      setInitialDepositStr('');
      setNotes('');
      setSyncInitial(false);
      setIsCreatorOpen(false);
      setViewFilter('active');
    } finally {
      setCreating(false);
    }
  };

  const openEventModal = (
    item: SavingsGoalComputedMetrics,
    kind: SavingsGoalEventKind
  ) => {
    setEventModalItem(item);
    setEventKind(kind);
    setEventDate(
      getTodayDateString().startsWith(monthKey) ? getTodayDateString() : `${monthKey}-01`
    );
    setEventSyncLedger(true);
    setEventMethod('efectivo');
    setEventNote('');
    if (kind === 'deposit' && item.suggestedMonthlySave > 0) {
      setEventAmountStr(String(item.suggestedMonthlySave));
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
      await onRecordGoalEvent(eventModalItem.goal.id, {
        kind: eventKind,
        amount: amt,
        date: eventDate,
        monthKey: eventDate.slice(0, 7) || monthKey,
        paymentMethod: eventMethod,
        syncToLedger: eventSyncLedger,
        note: eventNote.trim() || undefined,
      });
      setEventModalItem(null);
    } finally {
      setSavingEvent(false);
    }
  };

  const openEditModal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setEditName(g.name);
    setEditTargetStr(String(g.targetAmount));
    setEditTargetDate(g.targetDate || '');
    setEditColor(g.color || 'emerald');
    setEditNotes(g.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal || !editName.trim()) return;
    const tgt = parseFloat(editTargetStr);
    if (Number.isNaN(tgt) || tgt <= 0) return;
    await onUpdateGoal(editingGoal.id, {
      name: editName.trim(),
      targetAmount: tgt,
      targetDate: editTargetDate || null,
      color: editColor,
      notes: editNotes.trim(),
    });
    setEditingGoal(null);
  };

  return (
    <div>
      {budgetRuleAnalytics && budgetRuleAnalytics.incomeBase > 0 && (
        <div className="future-rule-mini-strip" style={{ marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="budget-rule-badge emerald">
              Meta {budgetRuleAnalytics.config.futurePct}% del mes (Ahorro + Inversión)
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Objetivo total:{' '}
              <strong className="mono text-emerald">
                {formatMoney(budgetRuleAnalytics.future.targetAmount, currencySymbol)}
              </strong>{' '}
              · Cuota sugerida en Alcancías:{' '}
              <strong className="mono">
                {formatMoney(budgetRuleAnalytics.targetFutureSavings, currencySymbol)}
              </strong>{' '}
              · Ahorrado este mes:{' '}
              <strong className="mono text-cyan">
                {formatMoney(budgetRuleAnalytics.actualFutureSavings, currencySymbol)}
              </strong>{' '}
              (+ {formatMoney(budgetRuleAnalytics.actualFutureInvestments, currencySymbol)} en
              Inversiones)
            </span>
          </div>

          {onNavigateEnvelopeRule && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ padding: '4px 9px', fontSize: '0.74rem' }}
              onClick={onNavigateEnvelopeRule}
            >
              Ver regla {budgetRuleAnalytics.config.needsPct}/{budgetRuleAnalytics.config.wantsPct}/
              {budgetRuleAnalytics.config.futurePct}%
            </button>
          )}
        </div>
      )}

      {/* 1. 4-Card Summary Row */}
      <div className="debts-kpi-grid" style={{ marginBottom: '16px' }}>
        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Guardado en Alcancías</span>
            <PiggyBank size={15} className="text-emerald" />
          </div>
          <div className="kpi-value text-emerald">
            {formatMoney(analytics.totalSaved, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              En curso: <strong className="mono">{analytics.activeCount}</strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Meta Total Propuesta</span>
            <Target size={15} className="text-cyan" />
          </div>
          <div className="kpi-value">
            {formatMoney(analytics.totalTarget, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Falta reunir:{' '}
              <strong className="mono text-cyan">
                {formatMoney(
                  Math.max(0, analytics.totalTarget - analytics.totalSaved),
                  currencySymbol
                )}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Avance Global</span>
            <ArrowUpRight size={15} className="text-violet" />
          </div>
          <div className="kpi-value text-violet">{analytics.overallPercent}%</div>
          <div className="kpi-sub">
            <span>Sobre todas tus metas activas</span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Metas Cumplidas</span>
            <Award size={15} className="text-amber" />
          </div>
          <div className="kpi-value text-amber">{analytics.completedCount}</div>
          <div className="kpi-sub">
            <span>Objetivos alcanzados al 100%</span>
          </div>
        </div>
      </div>

      {/* 2. Toolbar */}
      <div className="debts-toolbar" data-tour="goals-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={`seg-btn ${viewFilter === 'active' ? 'active' : ''}`}
            onClick={() => setViewFilter('active')}
          >
            <PiggyBank size={14} /> En Curso{' '}
            <span className="seg-count">{analytics.activeCount}</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${viewFilter === 'completed' ? 'active' : ''}`}
            onClick={() => setViewFilter('completed')}
          >
            <CheckCircle2 size={14} /> Cumplidas{' '}
            <span className="seg-count">{analytics.completedCount}</span>
          </button>
        </div>

        <button
          type="button"
          className={`btn ${isCreatorOpen ? 'btn-ghost' : 'btn-cyan'}`}
          data-tour="goals-create-button"
          onClick={() => setIsCreatorOpen((v) => !v)}
        >
          {isCreatorOpen ? (
            <>
              <ChevronUp size={16} /> Ocultar Formulario
            </>
          ) : (
            <>
              <Plus size={16} /> Nueva Alcancía
            </>
          )}
        </button>
      </div>

      {/* 3. Creator */}
      {isCreatorOpen && (
        <form
          onSubmit={handleCreate}
          className="neon-card debts-creator-card"
          data-tour="goals-create-form"
        >
          <h4 style={{ margin: '0 0 14px', fontSize: '0.98rem' }}>
            Crear Nueva Meta de Ahorro / Alcancía
          </h4>

          <div className="debts-form-grid">
            <div>
              <label className="field-label">¿Para qué estás ahorrando?</label>
              <input
                type="text"
                required
                className="neon-input"
                placeholder="Ej. Fondo de Emergencia, Comprar Moto, Viaje..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Monto objetivo ({currencySymbol})</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                className="neon-input mono-input"
                placeholder="0.00"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Fecha deseada (Opcional)</label>
              <input
                type="date"
                className="neon-input"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Color</label>
              <select
                className="neon-select"
                value={color}
                onChange={(e) => setColor(e.target.value as SavingsGoalColor)}
              >
                {(Object.keys(COLOR_META) as SavingsGoalColor[]).map((c) => (
                  <option key={c} value={c}>
                    {COLOR_META[c].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">
                Ahorro inicial hoy ({currencySymbol}) (Opcional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="neon-input mono-input"
                placeholder="0.00"
                value={initialDepositStr}
                onChange={(e) => setInitialDepositStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Nota o propósito (Opcional)</label>
              <input
                type="text"
                className="neon-input"
                placeholder="Ej. No tocar salvo urgencia..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {createMonthlyHint && (
            <div className="merch-cost-summary-strip" style={{ marginTop: '12px' }}>
              <span>
                Plazo estimado: <strong>{createMonthlyHint.months} mes(es)</strong>
              </span>
              <span>
                Ritmo sugerido:{' '}
                <strong className="mono text-emerald">
                  {formatMoney(createMonthlyHint.perMonth, currencySymbol)} / mes
                </strong>
              </span>
            </div>
          )}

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
            {parseFloat(initialDepositStr) > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div
                  className="neon-switch"
                  onClick={() => setSyncInitial((v) => !v)}
                  role="switch"
                  aria-checked={syncInitial}
                >
                  <div className={`switch-track ${syncInitial ? 'on' : ''}`}>
                    <div className="switch-thumb" />
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Descontar ahorro inicial hoy de mi Libro Diario
                  </span>
                </div>

                {syncInitial && (
                  <div style={{ display: 'inline-flex', gap: '6px' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        initialMethod === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                      }`}
                      onClick={() => setInitialMethod('efectivo')}
                    >
                      Efectivo
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        initialMethod === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                      }`}
                      onClick={() => setInitialMethod('transferencia')}
                    >
                      Transferencia
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <span />
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setIsCreatorOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating}
                className="btn btn-cyan"
                data-tour="goals-save"
              >
                <Check size={15} /> {creating ? 'Guardando...' : 'Crear Alcancía'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4. Goals Cards */}
      {visibleItems.length === 0 ? (
        <div className="neon-card empty-state" data-tour="goals-list">
          <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>
            {viewFilter === 'active'
              ? 'Aún no tienes alcancías activas'
              : 'Todavía no hay metas completadas'}
          </h4>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            Separa dinero con propósito claro (emergencias, compras grandes, reparaciones o viajes)
            y visualiza cuánto te falta cada mes.
          </p>
        </div>
      ) : (
        <div className="debts-cards-grid" data-tour="goals-list">
          {visibleItems.map((item) => {
            const g = item.goal;
            const cMeta = COLOR_META[g.color || 'emerald'];
            const eventsList = g.events || [];
            const isHistoryOpen = Boolean(expandedHistory[g.id]);

            return (
              <div key={g.id} className="neon-card debt-card">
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
                      <span className="debt-kind-tag receivable">ALCANCÍA</span>
                      {item.isCompleted ? (
                        <span className="debt-status-chip settled">
                          <CheckCircle2 size={12} /> Meta cumplida
                        </span>
                      ) : g.targetDate ? (
                        <span className="debt-status-chip on-track">
                          <Calendar size={12} /> Meta: {formatShortDate(g.targetDate)}
                        </span>
                      ) : null}
                    </div>

                    <h4 style={{ margin: '0 0 3px', fontSize: '1.05rem' }}>{g.name}</h4>
                    {g.notes && <div className="debt-counterparty-line">{g.notes}</div>}
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Editar alcancía"
                      onClick={() => openEditModal(g)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Eliminar alcancía"
                      onClick={() => onDeleteGoal(g.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="debt-numbers-row">
                  <div>
                    <span className="debt-num-label">Guardado</span>
                    <strong className={`mono ${cMeta.textClass}`}>
                      {formatMoney(item.savedAmount, currencySymbol)}
                    </strong>
                  </div>
                  <div>
                    <span className="debt-num-label">Objetivo</span>
                    <strong className="mono">
                      {formatMoney(g.targetAmount, currencySymbol)}
                    </strong>
                  </div>
                  <div>
                    <span className="debt-num-label">Te faltan</span>
                    <strong className="mono text-cyan">
                      {formatMoney(item.remainingAmount, currencySymbol)}
                    </strong>
                  </div>
                </div>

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
                    <span>Avance: {item.progressPercent}%</span>
                    {!item.isCompleted && item.suggestedMonthlySave > 0 && (
                      <span>
                        Sugerido:{' '}
                        <strong className="mono text-emerald">
                          {formatMoney(item.suggestedMonthlySave, currencySymbol)}/mes
                        </strong>
                      </span>
                    )}
                  </div>
                  <div className="progress-track" style={{ height: '8px' }}>
                    <div
                      className={`progress-fill ${cMeta.fillClass}`}
                      style={{ width: `${item.progressPercent}%` }}
                    />
                  </div>
                </div>

                <div className="debt-card-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-emerald"
                    data-tour="goals-deposit-button"
                    onClick={() => openEventModal(item, 'deposit')}
                  >
                    <Plus size={14} /> Guardar Dinero
                  </button>

                  {item.savedAmount > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => openEventModal(item, 'withdraw')}
                    >
                      <ArrowDownLeft size={14} /> Retirar / Usar
                    </button>
                  )}

                  {eventsList.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ marginLeft: 'auto' }}
                      onClick={() =>
                        setExpandedHistory((prev) => ({
                          ...prev,
                          [g.id]: !prev[g.id],
                        }))
                      }
                    >
                      <History size={13} /> Historial ({eventsList.length}){' '}
                      {isHistoryOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}
                </div>

                {isHistoryOpen && eventsList.length > 0 && (
                  <div className="inv-events-drawer">
                    <div className="inv-events-list">
                      {eventsList.map((ev) => (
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
                              <span
                                className={`inv-ev-badge tone-${
                                  ev.kind === 'deposit' ? 'emerald' : 'rose'
                                }`}
                              >
                                {ev.kind === 'deposit' ? 'APORTE' : 'RETIRO'}
                              </span>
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
                                  fontSize: '0.75rem',
                                  color: 'var(--text-secondary)',
                                  marginTop: '2px',
                                }}
                              >
                                {ev.note}
                              </div>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <strong
                              className={`mono ${
                                ev.kind === 'deposit' ? 'text-emerald' : 'text-magenta'
                              }`}
                              style={{ fontSize: '0.84rem' }}
                            >
                              {ev.kind === 'deposit' ? '+' : '-'}
                              {formatMoney(ev.amount, currencySymbol)}
                            </strong>
                            <button
                              type="button"
                              className="icon-btn danger"
                              title="Revertir"
                              onClick={() => onDeleteGoalEvent(g.id, ev.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Deposit / Withdraw Modal */}
      {eventModalItem && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>{eventModalItem.goal.name}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEventModalItem(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="inv-modal-kind-tabs" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'deposit' ? 'active' : ''}`}
                onClick={() => setEventKind('deposit')}
              >
                Guardar en Alcancía
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'withdraw' ? 'active' : ''}`}
                onClick={() => setEventKind('withdraw')}
              >
                Retirar / Usar Dinero
              </button>
            </div>

            <form
              onSubmit={handleSaveEvent}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}
            >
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
                    {eventKind === 'deposit'
                      ? 'Descontar este apartado de mi saldo disponible (Libro Diario)'
                      : 'Devolver este retiro a mi saldo disponible (Libro Diario)'}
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

              <div>
                <label className="field-label">Nota opcional</label>
                <input
                  type="text"
                  className="neon-input"
                  placeholder="Detalle..."
                  value={eventNote}
                  onChange={(e) => setEventNote(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEventModalItem(null)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={savingEvent} className="btn btn-cyan">
                  <Check size={15} /> Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingGoal && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <h3>Editar Alcancía</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEditingGoal(null)}
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div>
                <label className="field-label">Nombre</label>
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
                  <label className="field-label">Meta ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    className="neon-input mono-input"
                    value={editTargetStr}
                    onChange={(e) => setEditTargetStr(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label">Fecha deseada</label>
                  <input
                    type="date"
                    className="neon-input"
                    value={editTargetDate}
                    onChange={(e) => setEditTargetDate(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Color</label>
                  <select
                    className="neon-select"
                    value={editColor}
                    onChange={(e) => setEditColor(e.target.value as SavingsGoalColor)}
                  >
                    {(Object.keys(COLOR_META) as SavingsGoalColor[]).map((c) => (
                      <option key={c} value={c}>
                        {COLOR_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Nota</label>
                  <input
                    type="text"
                    className="neon-input"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingGoal(null)}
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
