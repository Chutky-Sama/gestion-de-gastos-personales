import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { computeFixedBillsStatus } from '../../shared/calculations';
import { HogarCategoryDef } from '../../shared/hogarCategories';
import {
  FixedBillTemplate,
  KakeiboPillar,
  MonthRecord,
  PaymentMethod,
} from '../../shared/types';
import { formatMoney, formatShortDate } from '../utils/format';

interface FixedBillsPanelProps {
  month: MonthRecord;
  fixedBills: FixedBillTemplate[];
  budgetedHogarCategories: HogarCategoryDef[];
  currencySymbol: string;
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
  onPayAllPending: () => Promise<void>;
}

export const FixedBillsPanel: React.FC<FixedBillsPanelProps> = ({
  month,
  fixedBills,
  budgetedHogarCategories,
  currencySymbol,
  onCreateFixedBill,
  onDeleteFixedBill,
  onPayFixedBill,
  onPayAllPending,
}) => {
  const status = useMemo(
    () => computeFixedBillsStatus(fixedBills, month),
    [fixedBills, month]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('transferencia');
  const [division, setDivision] = useState('hogar');
  const [hogarCatId, setHogarCatId] = useState('');
  const [dayStr, setDayStr] = useState('');
  const [busy, setBusy] = useState(false);

  // Optional custom amount override before clicking "Pagar"
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(amountStr);
    if (!name.trim() || Number.isNaN(amt) || amt <= 0) return;
    setBusy(true);
    try {
      await onCreateFixedBill({
        name: name.trim(),
        defaultAmount: amt,
        paymentMethod: method,
        division,
        hogarCategoryId: division === 'hogar' ? hogarCatId || undefined : undefined,
        dayOfMonth: parseInt(dayStr, 10) || undefined,
      });
      setName('');
      setAmountStr('');
      setDayStr('');
      setShowAddForm(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed-bills-bar" data-tour="ledger-fixed-bills">
      <div className="fixed-bills-header" onClick={() => setIsOpen((v) => !v)}>
        <div
          className="fixed-bills-summary"
          style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
        >
          <CalendarClock size={16} className="text-cyan" />
          <strong style={{ fontSize: '0.88rem' }}>Pagos Fijos del Mes</strong>

          {status.items.length === 0 ? (
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Configura electricidad, internet o alquiler para pagarlos en 1 clic cada mes
            </span>
          ) : status.pendingCount > 0 ? (
            <span className="debt-status-chip due-soon">
              {status.pendingCount} pendiente(s) ·{' '}
              {formatMoney(status.totalPendingAmount, currencySymbol)}
            </span>
          ) : (
            <span className="debt-status-chip settled">
              <CheckCircle2 size={12} /> Todos cubiertos ({status.paidCount})
            </span>
          )}
        </div>

        <div
          className="fixed-bills-actions"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          onClick={(e) => e.stopPropagation()}
        >
          {status.pendingCount > 1 && (
            <button
              type="button"
              disabled={busy}
              className="btn btn-sm btn-emerald"
              data-tour="fixed-bills-apply-all"
              style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              onClick={async () => {
                setBusy(true);
                try {
                  await onPayAllPending();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Sparkles size={13} /> Aplicar {status.pendingCount} pendientes
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            data-tour="fixed-bills-toggle"
            style={{ padding: '4px 9px', fontSize: '0.75rem' }}
            onClick={() => setIsOpen((v) => !v)}
          >
            {isOpen ? (
              <>
                Ocultar <ChevronUp size={14} />
              </>
            ) : (
              <>
                Ver / Configurar <ChevronDown size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="fixed-bills-body">
          {status.items.length > 0 && (
            <div className="fixed-bills-grid" data-tour="fixed-bills-list">
              {status.items.map((it) => {
                const b = it.bill;
                const overrideVal = customAmounts[b.id];
                const effectiveAmt =
                  overrideVal !== undefined ? overrideVal : String(b.defaultAmount);

                return (
                  <div
                    key={b.id}
                    className={`fixed-bill-item ${it.isPaid ? 'is-paid' : ''}`}
                  >
                    <div style={{ flex: 1, minWidth: '150px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontSize: '0.86rem' }}>{b.name}</strong>
                        {b.dayOfMonth && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            (Día {b.dayOfMonth})
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                        {b.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'}
                        {it.isPaid && it.paidDate && (
                          <span className="text-emerald">
                            {' '}
                            · Pagado ({formatShortDate(it.paidDate)}:{' '}
                            {formatMoney(it.paidAmount, currencySymbol)})
                          </span>
                        )}
                      </div>
                    </div>

                    {!it.isPaid ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="neon-input mono-input"
                          style={{ width: '105px', padding: '5px 8px', fontSize: '0.82rem' }}
                          value={effectiveAmt}
                          onChange={(e) =>
                            setCustomAmounts((prev) => ({
                              ...prev,
                              [b.id]: e.target.value,
                            }))
                          }
                          title="Puedes ajustar el monto exacto de este mes antes de aplicar"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          className="btn btn-sm btn-cyan"
                          data-tour="fixed-bills-pay"
                          style={{ padding: '5px 10px' }}
                          onClick={async () => {
                            const num = parseFloat(effectiveAmt);
                            if (Number.isNaN(num) || num <= 0) return;
                            setBusy(true);
                            try {
                              await onPayFixedBill(b.id, {
                                amount: num,
                                paymentMethod: b.paymentMethod,
                              });
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          <Check size={13} /> Pagar
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Quitar plantilla"
                          onClick={() => onDeleteFixedBill(b.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="debt-status-chip settled">
                          <Check size={12} /> Cubierto
                        </span>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title="Quitar plantilla"
                          onClick={() => onDeleteFixedBill(b.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {!showAddForm ? (
            <div style={{ marginTop: status.items.length > 0 ? '10px' : 0 }}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                data-tour="fixed-bills-add"
                onClick={() => setShowAddForm(true)}
              >
                <Plus size={14} /> Agregar pago fijo recurrente
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleAdd}
              className="debt-interest-config-box"
              style={{ marginTop: '10px' }}
            >
              <div className="merch-draft-buy-row-top">
                <div>
                  <label className="field-label">Concepto fijo</label>
                  <input
                    type="text"
                    required
                    className="neon-input"
                    placeholder="Ej. Electricidad, Internet, Alquiler..."
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Monto habitual ({currencySymbol})</label>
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

                <div>
                  <label className="field-label">Día aprox. (Opcional)</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    className="neon-input mono-input"
                    placeholder="Ej. 5"
                    value={dayStr}
                    onChange={(e) => setDayStr(e.target.value)}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                  marginTop: '10px',
                }}
              >
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      method === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                    }`}
                    onClick={() => setMethod('efectivo')}
                  >
                    <Banknote size={13} /> Efectivo
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${
                      method === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                    }`}
                    onClick={() => setMethod('transferencia')}
                  >
                    <Smartphone size={13} /> Transferencia
                  </button>

                  <select
                    className="neon-select"
                    style={{ width: 'auto', padding: '5px 10px', fontSize: '0.8rem' }}
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                  >
                    <option value="hogar">Gastos del Hogar</option>
                    {month.hasManutenciones && (
                      <option value="manutenciones">Manutenciones</option>
                    )}
                    <option value="bolsillo">Dinero Libre</option>
                  </select>

                  {division === 'hogar' && budgetedHogarCategories.length > 0 && (
                    <select
                      className="neon-select"
                      style={{ width: 'auto', padding: '5px 10px', fontSize: '0.8rem' }}
                      value={hogarCatId}
                      onChange={(e) => setHogarCatId(e.target.value)}
                    >
                      <option value="">Categoría general</option>
                      {budgetedHogarCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setShowAddForm(false)}
                  >
                    Cancelar
                  </button>
                  <button type="submit" disabled={busy} className="btn btn-sm btn-cyan">
                    <Check size={14} /> Guardar Pago Fijo
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
