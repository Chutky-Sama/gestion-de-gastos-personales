import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Banknote,
  CalendarCheck,
  CheckCircle2,
  Compass,
  CreditCard,
  Flame,
  Layers,
  PieChart,
  PiggyBank,
  Printer,
  ShieldAlert,
  Smartphone,
  TrendingUp,
} from 'lucide-react';
import {
  MonthComputedSummary,
  computeBudgetRuleAnalytics,
  computeDebtAnalytics,
  computeFixedBillsStatus,
  computeMonthSummary,
  computePortfolioAnalytics,
  computeSavingsGoalsSummary,
  detectFinancialLeaks,
  formatMonthLabel,
  round2,
} from '../../shared/calculations';
import {
  HogarCategoryDef,
  findHogarCategory,
  getAllHogarCategories,
} from '../../shared/hogarCategories';
import {
  BudgetRuleConfig,
  CurrencyLedgerWorkspace,
  ManualCurrencyRate,
  MonthRecord,
} from '../../shared/types';
import {
  KAKEIBO_PILLARS,
  formatMoney,
  getDivisionLabel,
} from '../utils/format';
import { HogarCategoryIcon } from './HogarCategoryIcon';

interface ReportsTabProps {
  workspace: CurrencyLedgerWorkspace;
  month: MonthRecord;
  summary: MonthComputedSummary;
  customHogarCategories: HogarCategoryDef[];
  exchangeRates?: Record<string, ManualCurrencyRate>;
  budgetRuleConfig?: BudgetRuleConfig;
}

interface SliceItem {
  id: string;
  label: string;
  value: number;
  color: string;
  iconKey?: string;
}

const REPORT_SERIES_COLORS = {
  total: 'var(--neon-cyan)',
  income: 'var(--neon-emerald)',
  expense: 'var(--neon-magenta)',
  cash: 'var(--neon-emerald)',
  transfer: 'var(--neon-violet)',
  planned: 'var(--neon-cyan)',
  actual: 'var(--neon-amber)',
  overBudget: 'var(--neon-magenta)',
} as const;

// Diez matices base espaciados; se combinan con tres niveles de luminosidad
// para distinguir las categorías incluso cuando hay muchos segmentos activos.
const REPORT_CATEGORY_HUES = [195, 340, 105, 250, 20, 155, 290, 65, 220, 5];

function getReportCategoryColor(index: number): string {
  const band = Math.floor(index / REPORT_CATEGORY_HUES.length);
  const baseHue = REPORT_CATEGORY_HUES[index % REPORT_CATEGORY_HUES.length];
  const hue = (baseHue + band * 7) % 360;
  const variant = (band % 3) + 1;
  return `hsl(${hue} var(--report-chart-saturation-${variant}, 78%) var(--report-chart-lightness-${variant}, 65%))`;
}

const DIVISION_CHART_COLORS: Record<string, string> = {
  hogar: 'var(--neon-amber)',
  deudas: REPORT_SERIES_COLORS.expense,
  manutenciones: 'var(--neon-orange)',
  inversiones: REPORT_SERIES_COLORS.transfer,
  bolsillo: REPORT_SERIES_COLORS.income,
  general: REPORT_SERIES_COLORS.total,
};

const PILLAR_CHART_COLORS: Record<string, string> = {
  supervivencia: REPORT_SERIES_COLORS.total,
  opcional: REPORT_SERIES_COLORS.income,
  cultura: REPORT_SERIES_COLORS.transfer,
  patrimonio: 'var(--neon-orange)',
  imprevisto: 'var(--neon-amber)',
  ajuste: REPORT_SERIES_COLORS.expense,
};

export const ReportsTab: React.FC<ReportsTabProps> = ({
  workspace,
  month,
  summary,
  customHogarCategories,
  exchangeRates = {},
  budgetRuleConfig,
}) => {
  const symbol = workspace.currencySymbol;
  const code = workspace.currencyCode;

  const [scope, setScope] = useState<'month' | 'all_time'>('month');
  const [channelFilter, setChannelFilter] = useState<'all' | 'efectivo' | 'transferencia'>('all');
  const [donutMode, setDonutMode] = useState<'hogar_cats' | 'divisions' | 'pillars'>('hogar_cats');
  const [barMode, setBarMode] = useState<'weeks' | 'budget_vs_actual'>('weeks');
  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // Collect entries according to scope & channelFilter
  const targetEntries = useMemo(() => {
    const monthsList =
      scope === 'month' ? [month] : Object.values(workspace.months || {});
    const all = monthsList.flatMap((m) => m.entries || []);
    if (channelFilter === 'all') return all;
    return all.filter((e) => {
      if (e.type === 'channel_transfer') return false;
      return e.paymentMethod === channelFilter;
    });
  }, [scope, month, workspace.months, channelFilter]);

  // 1. Compute Donut Slices
  const donutSlices: SliceItem[] = useMemo(() => {
    const map = new Map<string, SliceItem>();
    const categoryColorIndexes = new Map(
      getAllHogarCategories(customHogarCategories).map((category, index) => [
        category.id,
        index,
      ] as const)
    );
    const chartEntries = targetEntries.filter(
      (entry) => entry.type === 'expense' || entry.type === 'adjustment_down'
    );
    const unknownDivisionColorIndexes = new Map(
      Array.from(new Set(chartEntries.map((entry) => entry.division || 'general')))
        .filter((id) => !(id in DIVISION_CHART_COLORS))
        .sort()
        .map((id, index) => [id, index] as const)
    );
    const unknownPillarColorIndexes = new Map(
      Array.from(new Set(chartEntries.map((entry) => entry.pillar || 'supervivencia')))
        .filter((id) => !(id in PILLAR_CHART_COLORS))
        .sort()
        .map((id, index) => [id, index] as const)
    );

    for (const e of chartEntries) {
      if (e.type !== 'expense' && e.type !== 'adjustment_down') continue;
      if (donutMode === 'hogar_cats') {
        if (e.division !== 'hogar') continue;
        const cat = findHogarCategory(e.hogarCategoryId, customHogarCategories);
        const id = cat ? cat.id : 'hogar_general';
        const prev = map.get(id);
        map.set(id, {
          id,
          label: cat ? cat.name : 'Hogar (General)',
          value: round2((prev?.value || 0) + e.amount),
          color: getReportCategoryColor(categoryColorIndexes.get(id) ?? categoryColorIndexes.size),
          iconKey: cat?.iconKey || 'Home',
        });
      } else if (donutMode === 'divisions') {
        const id = e.division || 'general';
        const prev = map.get(id);
        map.set(id, {
          id,
          label: getDivisionLabel(id, month.allocations.customEnvelopes),
          value: round2((prev?.value || 0) + e.amount),
          color:
            DIVISION_CHART_COLORS[id] ||
            getReportCategoryColor(
              REPORT_CATEGORY_HUES.length + (unknownDivisionColorIndexes.get(id) ?? 0)
            ),
        });
      } else {
        const pk = e.pillar || 'supervivencia';
        const prev = map.get(pk);
        map.set(pk, {
          id: pk,
          label: KAKEIBO_PILLARS[pk]?.label || pk,
          value: round2((prev?.value || 0) + e.amount),
          color:
            PILLAR_CHART_COLORS[pk] ||
            getReportCategoryColor(
              REPORT_CATEGORY_HUES.length * 2 + (unknownPillarColorIndexes.get(pk) ?? 0)
            ),
        });
      }
    }

    return Array.from(map.values())
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [targetEntries, donutMode, customHogarCategories, month.allocations.customEnvelopes]);

  const donutTotal = useMemo(
    () => round2(donutSlices.reduce((acc, s) => acc + s.value, 0)),
    [donutSlices]
  );

  // Build SVG Donut geometry
  const donutArcs = useMemo(() => {
    if (donutTotal <= 0) return [];
    const radius = 74;
    const circumference = 2 * Math.PI * radius;
    let accum = 0;

    return donutSlices.map((s) => {
      const pct = s.value / donutTotal;
      const dashLen = pct * circumference;
      const dashOffset = -accum * circumference;
      accum += pct;
      return {
        ...s,
        pct: round2(pct * 100),
        dashArray: `${Math.max(0, dashLen - 1.5)} ${circumference}`,
        dashOffset,
      };
    });
  }, [donutSlices, donutTotal]);

  const activeDonutSlice = useMemo(() => {
    if (!hoveredSliceId) return null;
    return donutArcs.find((a) => a.id === hoveredSliceId) || null;
  }, [hoveredSliceId, donutArcs]);

  // 2. Daily Balance Evolution Curve for Active Month (Area + 3 Parallel Lines)
  const dailySeries = useMemo(() => {
    const [y, m] = month.monthKey.split('-').map(Number);
    const daysCount = new Date(y || 2026, m || 1, 0).getDate();

    let ef = summary.openingEfectivo;
    let tr = summary.openingTransferencia;

    // Group ledgerAscending deltas by day number
    const byDay: Record<number, { efDelta: number; trDelta: number }> = {};
    for (const row of summary.ledgerAscending) {
      const d = parseInt(row.date.slice(8, 10), 10) || 1;
      if (!byDay[d]) byDay[d] = { efDelta: 0, trDelta: 0 };
      byDay[d].efDelta = round2(byDay[d].efDelta + row.efectivoDelta);
      byDay[d].trDelta = round2(byDay[d].trDelta + row.transferenciaDelta);
    }

    const points: Array<{
      day: number;
      ef: number;
      tr: number;
      total: number;
    }> = [];

    for (let d = 1; d <= daysCount; d++) {
      if (byDay[d]) {
        ef = round2(ef + byDay[d].efDelta);
        tr = round2(tr + byDay[d].trDelta);
      }
      points.push({
        day: d,
        ef,
        tr,
        total: round2(ef + tr),
      });
    }
    return points;
  }, [month.monthKey, summary]);

  // 3. Efectivo vs Transferencia Outflow & Inflow Split
  const channelComparison = useMemo(() => {
    let expEf = 0;
    let expTr = 0;
    let incEf = 0;
    let incTr = 0;

    for (const e of targetEntries) {
      if (e.type === 'expense' || e.type === 'adjustment_down') {
        if (e.paymentMethod === 'transferencia') expTr = round2(expTr + e.amount);
        else expEf = round2(expEf + e.amount);
      } else if (e.type === 'income' || e.type === 'adjustment_up') {
        if (e.paymentMethod === 'transferencia') incTr = round2(incTr + e.amount);
        else incEf = round2(incEf + e.amount);
      }
    }

    // Add opening salary/carryover if scope === 'month'
    if (scope === 'month') {
      incEf = round2(incEf + Math.max(0, summary.openingEfectivo));
      incTr = round2(incTr + Math.max(0, summary.openingTransferencia));
    }

    const totalExp = round2(expEf + expTr);
    const pctEf = totalExp > 0 ? round2((expEf / totalExp) * 100) : 50;
    const pctTr = totalExp > 0 ? round2(100 - pctEf) : 50;

    return { expEf, expTr, totalExp, pctEf, pctTr, incEf, incTr };
  }, [targetEntries, scope, summary.openingEfectivo, summary.openingTransferencia]);

  // 4. Multi-Month Historical Trend (Up to last 8 months)
  const monthlyHistoryBars = useMemo(() => {
    const keys = Object.keys(workspace.months || {})
      .sort()
      .slice(-8);
    return keys.map((mk) => {
      const mRec = workspace.months[mk];
      const s = computeMonthSummary(mRec, workspace.investments);
      const shortLabel = formatMonthLabel(mk).slice(0, 3) + ' ' + mk.slice(2, 4);
      return {
        monthKey: mk,
        label: shortLabel,
        inflow: round2(s.openingBalance + s.totalExtraIncome + s.totalAdjustmentsUp),
        outflow: s.totalOutflowAll,
        closing: s.currentGeneralBalance,
      };
    });
  }, [workspace]);

  // SVG Line Chart Builder for dailySeries
  const lineChartGeom = useMemo(() => {
    const W = 560;
    const H = 200;
    const padL = 14;
    const padR = 14;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const allVals = dailySeries.flatMap((p) => [p.ef, p.tr, p.total, 0]);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(1, ...allVals);
    const range = Math.max(1, maxVal - minVal);

    const getX = (idx: number) =>
      padL + (dailySeries.length <= 1 ? 0 : (idx / (dailySeries.length - 1)) * plotW);
    const getY = (val: number) => padT + plotH - ((val - minVal) / range) * plotH;

    const totalPath = dailySeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.total).toFixed(1)}`)
      .join(' ');
    const efPath = dailySeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.ef).toFixed(1)}`)
      .join(' ');
    const trPath = dailySeries
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.tr).toFixed(1)}`)
      .join(' ');

    const baselineY = getY(Math.max(0, minVal));
    const areaPath =
      dailySeries.length > 0
        ? `${totalPath} L ${getX(dailySeries.length - 1).toFixed(1)} ${baselineY.toFixed(
            1
          )} L ${getX(0).toFixed(1)} ${baselineY.toFixed(1)} Z`
        : '';

    return { W, H, getX, getY, totalPath, efPath, trPath, areaPath, baselineY };
  }, [dailySeries]);

  const budgetVsActualBars = useMemo(() => {
    const envs = [
      {
        label: 'Hogar',
        plan: summary.envelopes.hogar.planned,
        spent: summary.envelopes.hogar.spent,
      },
      {
        label: 'Deudas',
        plan: summary.envelopes.deudas.planned,
        spent: summary.envelopes.deudas.spent,
      },
      ...(month.hasManutenciones
        ? [
            {
              label: 'Manut.',
              plan: summary.envelopes.manutenciones.planned,
              spent: summary.envelopes.manutenciones.spent,
            },
          ]
        : []),
      {
        label: 'Inversión',
        plan: summary.envelopes.inversiones.planned,
        spent: summary.envelopes.inversiones.spent,
      },
      {
        label: 'Bolsillo',
        plan: summary.envelopes.bolsillo.planned,
        spent: summary.envelopes.bolsillo.spent,
      },
    ];
    return envs;
  }, [summary, month.hasManutenciones]);

  // Detector Inteligente de Fugas de Dinero
  const leakReport = useMemo(() => {
    const catNames: Record<string, string> = {};
    for (const c of getAllHogarCategories(customHogarCategories)) {
      catNames[c.id] = c.name;
    }
    return detectFinancialLeaks(workspace, month.monthKey, catNames);
  }, [workspace, month.monthKey, customHogarCategories]);

  // v2.9.0 — Métricas consolidadas de todos los módulos modernos (50/30/20, Inversiones, Alcancías, Deudas, Pagos Fijos y Comisiones)
  const budgetRule = useMemo(
    () => computeBudgetRuleAnalytics(workspace, month, summary, budgetRuleConfig),
    [workspace, month, summary, budgetRuleConfig]
  );

  const portfolioSummary = useMemo(
    () =>
      computePortfolioAnalytics(
        workspace.months,
        workspace.investments || [],
        code,
        exchangeRates
      ),
    [workspace.months, workspace.investments, code, exchangeRates]
  );

  const goalsSummary = useMemo(
    () => computeSavingsGoalsSummary(workspace.savingsGoals || []),
    [workspace.savingsGoals]
  );

  const debtsSummary = useMemo(
    () => computeDebtAnalytics(workspace.months, workspace.debts || [], month.monthKey),
    [workspace.months, workspace.debts, month.monthKey]
  );

  const fixedBillsStatus = useMemo(
    () => computeFixedBillsStatus(workspace.fixedBills || [], month),
    [workspace.fixedBills, month]
  );

  const transferCommissionsTotal = useMemo(() => {
    return round2(
      targetEntries.reduce(
        (acc, e) =>
          e.type === 'channel_transfer' && e.transferFee && e.transferFee > 0
            ? acc + e.transferFee
            : acc,
        0
      )
    );
  }, [targetEntries]);

  return (
    <div className="reports-printable-area">
      {/* Top Filter & Control Header */}
      <div
        className="neon-card card-cyan no-print-border"
        data-tour="reports-controls"
        style={{ marginBottom: '16px' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h3
              style={{
                margin: '0 0 4px',
                fontSize: '1.05rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <PieChart size={18} className="text-cyan" /> Periodo y Canal de Análisis ({code})
            </h3>
            <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
              Filtra los gráficos por mes o desde el primer día.
            </p>
          </div>

          <div
            className="no-print"
            style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}
          >
            <div className="type-switch">
              <button
                type="button"
                className={`type-switch-btn ${scope === 'month' ? 'active-income' : ''}`}
                onClick={() => setScope('month')}
              >
                {formatMonthLabel(month.monthKey)}
              </button>
              <button
                type="button"
                className={`type-switch-btn ${scope === 'all_time' ? 'active-transfer' : ''}`}
                onClick={() => setScope('all_time')}
              >
                Histórico Día 1
              </button>
            </div>

            <div className="type-switch">
              <button
                type="button"
                className={`type-switch-btn ${channelFilter === 'all' ? 'active-income' : ''}`}
                onClick={() => setChannelFilter('all')}
              >
                Ambos
              </button>
              <button
                type="button"
                className={`type-switch-btn ${
                  channelFilter === 'efectivo' ? 'active-income' : ''
                }`}
                onClick={() => setChannelFilter('efectivo')}
              >
                Efectivo
              </button>
              <button
                type="button"
                className={`type-switch-btn ${
                  channelFilter === 'transferencia' ? 'active-transfer' : ''
                }`}
                onClick={() => setChannelFilter('transferencia')}
              >
                Transf.
              </button>
            </div>

            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => window.print()}
              title="Imprimir o guardar como PDF este informe mensual"
            >
              <Printer size={15} /> Imprimir / Guardar PDF
            </button>
          </div>
        </div>
      </div>

      {/* Panorama Ejecutivo Actualizado (Inversiones · Alcancías · Deudas · Pagos Fijos) */}
      <div className="debts-kpi-grid" data-tour="reports-summary" style={{ marginBottom: '18px' }}>
        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Inversiones y Compra-Venta</span>
            <TrendingUp size={15} className="text-cyan" />
          </div>
          <div className="kpi-value text-cyan">
            {formatMoney(portfolioSummary.totalActiveValueInPlay, symbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Ganancia neta:{' '}
              <strong
                className={`mono ${
                  portfolioSummary.totalNetProfitLoss >= 0 ? 'text-emerald' : 'text-magenta'
                }`}
              >
                {formatMoney(portfolioSummary.totalNetProfitLoss, symbol, true)} (
                {portfolioSummary.overallRoiPercent >= 0 ? '+' : ''}
                {portfolioSummary.overallRoiPercent}%)
              </strong>
            </span>
            {(portfolioSummary.totalCollectedEfectivo > 0 ||
              portfolioSummary.totalCollectedTransferencia > 0) && (
              <span>
                Cobros Efec/Transf:{' '}
                <strong className="mono text-emerald">
                  {formatMoney(portfolioSummary.totalCollectedEfectivo, symbol)}
                </strong>{' '}
                /{' '}
                <strong className="mono text-violet">
                  {formatMoney(portfolioSummary.totalCollectedTransferencia, symbol)}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Alcancías y Metas</span>
            <PiggyBank size={15} className="text-emerald" />
          </div>
          <div className="kpi-value text-emerald">
            {formatMoney(goalsSummary.totalSaved, symbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Este mes:{' '}
              <strong className="mono text-cyan">
                +{formatMoney(budgetRule.actualFutureSavings, symbol)}
              </strong>
            </span>
            <span>
              Avance: <strong className="mono">{goalsSummary.overallPercent}%</strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Deudas vs. Por Cobrar</span>
            <CreditCard size={15} className="text-magenta" />
          </div>
          <div
            className={`kpi-value ${
              debtsSummary.netDebtPosition >= 0 ? 'text-emerald' : 'text-magenta'
            }`}
          >
            {formatMoney(debtsSummary.netDebtPosition, symbol, true)}
          </div>
          <div className="kpi-sub">
            <span>
              Debo:{' '}
              <strong className="mono text-magenta">
                {formatMoney(debtsSummary.totalPayableRemaining, symbol)}
              </strong>
            </span>
            <span>
              Me deben:{' '}
              <strong className="mono text-emerald">
                {formatMoney(debtsSummary.totalReceivableRemaining, symbol)}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Pagos Fijos y Comisiones</span>
            <CalendarCheck size={15} className="text-amber" />
          </div>
          <div className="kpi-value">
            {fixedBillsStatus.paidCount}/{fixedBillsStatus.items.length || 0}
          </div>
          <div className="kpi-sub">
            <span>
              Pendiente fijo:{' '}
              <strong className="mono text-amber">
                {formatMoney(fixedBillsStatus.totalPendingAmount, symbol)}
              </strong>
            </span>
            <span>
              Comisiones ⇄:{' '}
              <strong className="mono text-magenta">
                {formatMoney(transferCommissionsTotal, symbol)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Salud Financiera Regla 50 / 30 / 20 en Informes */}
      {budgetRule.incomeBase > 0 && (
        <div className="neon-card" style={{ marginBottom: '20px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
              marginBottom: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Compass size={17} className="text-cyan" />
              <h4 style={{ margin: 0, fontSize: '0.96rem' }}>
                Cumplimiento Regla {budgetRule.config.needsPct} / {budgetRule.config.wantsPct} /{' '}
                {budgetRule.config.futurePct}% ({formatMonthLabel(month.monthKey)})
              </h4>
            </div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Base analizada:{' '}
              <strong className="mono text-cyan">
                {formatMoney(budgetRule.incomeBase, symbol)}
              </strong>{' '}
              {budgetRule.config.includeCarryover ? '(Incluye arrastrado)' : '(Ingresos del mes)'}
            </span>
          </div>

          <div className="budget-rule-grid">
            {[
              {
                key: 'needs',
                label: `Necesidades (${budgetRule.config.needsPct}%)`,
                accent: 'cyan' as const,
                data: budgetRule.needs,
                invertGood: false,
              },
              {
                key: 'wants',
                label: `Deseos (${budgetRule.config.wantsPct}%)`,
                accent: 'violet' as const,
                data: budgetRule.wants,
                invertGood: false,
              },
              {
                key: 'future',
                label: `Ahorro + Inversión (${budgetRule.config.futurePct}%)`,
                accent: 'emerald' as const,
                data: budgetRule.future,
                invertGood: true,
              },
            ].map((row) => {
              const barPct =
                row.data.targetAmount > 0
                  ? Math.min(100, Math.round((row.data.actualAmount / row.data.targetAmount) * 100))
                  : 0;
              return (
                <div key={row.key} className="budget-rule-card">
                  <div className="budget-rule-card-head">
                    <span className={`budget-rule-badge ${row.accent}`}>{row.label}</span>
                    <strong className="mono" style={{ fontSize: '0.84rem' }}>
                      {row.data.actualPctOfBase}% real
                    </strong>
                  </div>
                  <div className="budget-rule-progress-track">
                    <div
                      className={`budget-rule-progress-fill ${
                        row.data.isOverTarget ? 'danger' : row.accent
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <div className="budget-rule-metrics-row">
                    <span>
                      Ideal:{' '}
                      <strong className="mono">
                        {formatMoney(row.data.targetAmount, symbol)}
                      </strong>
                    </span>
                    <span>
                      Real:{' '}
                      <strong
                        className={`mono ${
                          row.data.isOverTarget
                            ? 'text-magenta'
                            : row.invertGood &&
                                row.data.actualAmount >= row.data.targetAmount &&
                                row.data.targetAmount > 0
                              ? 'text-emerald'
                              : ''
                        }`}
                      >
                        {formatMoney(row.data.actualAmount, symbol)}
                      </strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Detector Inteligente de Fugas y Ritmo Diario */}
      <div className="neon-card" style={{ marginBottom: '20px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flame size={17} className="text-amber" />
            <h4 style={{ margin: 0, fontSize: '0.96rem' }}>
              Diagnóstico de Fugas y Ritmo de Gasto ({formatMonthLabel(month.monthKey)})
            </h4>
          </div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '0.8rem' }}>
            <span>
              Gasto diario promedio:{' '}
              <strong className="mono text-amber">
                {formatMoney(leakReport.dailyBurnRate, symbol)}/día
              </strong>
            </span>
            {leakReport.estimatedRunwayDays !== null && (
              <span>
                Autonomía del saldo actual:{' '}
                <strong
                  className={`mono ${
                    leakReport.estimatedRunwayDays < 10 ? 'text-magenta' : 'text-emerald'
                  }`}
                >
                  ~{leakReport.estimatedRunwayDays} días
                </strong>
              </span>
            )}
          </div>
        </div>

        {leakReport.alerts.length === 0 ||
        (leakReport.alerts.length === 1 && leakReport.alerts[0].severity === 'good') ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.84rem',
              color: 'var(--neon-emerald)',
            }}
          >
            <CheckCircle2 size={16} /> Sin fugas relevantes detectadas este mes. Tus sobres y
            comisiones están bajo control.
          </div>
        ) : (
          <div className="leak-detector-grid">
            {leakReport.alerts
              .filter((a) => a.severity !== 'good')
              .map((item) => (
                <div key={item.id} className={`leak-card severity-${item.severity}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <strong
                      style={{
                        fontSize: '0.84rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      {item.severity === 'high' ? (
                        <ShieldAlert size={14} className="text-magenta" />
                      ) : (
                        <AlertTriangle size={14} className="text-amber" />
                      )}
                      {item.title}
                    </strong>
                    {item.amount !== undefined && (
                      <span
                        className={`mono ${
                          item.severity === 'high' ? 'text-magenta' : 'text-amber'
                        }`}
                        style={{ fontWeight: 700, fontSize: '0.84rem' }}
                      >
                        {formatMoney(item.amount, symbol)}
                      </span>
                    )}
                  </div>
                  <p
                    style={{
                      margin: '5px 0 0',
                      fontSize: '0.78rem',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {item.detail}
                  </p>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Row 1: Interactive Donut Chart + Daily Evolution Area/Line Chart */}
      <div className="two-col-grid" style={{ marginBottom: '20px' }}>
        {/* CHART 1: Interactive SVG Donut Chart */}
        <div className="neon-card card-violet" data-tour="reports-charts">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '14px',
            }}
          >
            <span className="kpi-label">
              <PieChart size={15} className="text-violet" /> Gráfico de Anillo / Proporción
            </span>

            <div className="type-switch">
              <button
                type="button"
                className={`type-switch-btn ${donutMode === 'hogar_cats' ? 'active-transfer' : ''}`}
                onClick={() => setDonutMode('hogar_cats')}
              >
                Hogar
              </button>
              <button
                type="button"
                className={`type-switch-btn ${donutMode === 'divisions' ? 'active-transfer' : ''}`}
                onClick={() => setDonutMode('divisions')}
              >
                Sobres
              </button>
              <button
                type="button"
                className={`type-switch-btn ${donutMode === 'pillars' ? 'active-transfer' : ''}`}
                onClick={() => setDonutMode('pillars')}
              >
                Pilares
              </button>
            </div>
          </div>

          {donutArcs.length === 0 ? (
            <div className="empty-state" style={{ padding: '44px 16px' }}>
              <p style={{ margin: '0 0 4px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Sin salidas registradas para este desglose
              </p>
              <p style={{ margin: 0, fontSize: '0.82rem' }}>
                En cuanto registres gastos aparecerá tu anillo interactivo con porcentajes exactos.
              </p>
            </div>
          ) : (
            <div className="reports-donut-layout">
              <div className="donut-svg-box">
                <svg viewBox="0 0 200 200" width="205" height="205">
                  <circle
                    cx="100"
                    cy="100"
                    r="74"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="22"
                  />
                  {donutArcs.map((arc) => {
                    const isHovered = hoveredSliceId === arc.id;
                    return (
                      <circle
                        key={arc.id}
                        cx="100"
                        cy="100"
                        r="74"
                        fill="none"
                        stroke={arc.color}
                        strokeWidth={isHovered ? 27 : 22}
                        strokeDasharray={arc.dashArray}
                        strokeDashoffset={arc.dashOffset}
                        transform="rotate(-90 100 100)"
                        style={{
                          cursor: 'pointer',
                          transition: 'stroke-width 0.18s, opacity 0.18s',
                          opacity: hoveredSliceId && !isHovered ? 0.45 : 1,
                        }}
                        onMouseEnter={() => setHoveredSliceId(arc.id)}
                        onMouseLeave={() => setHoveredSliceId(null)}
                      />
                    );
                  })}
                </svg>

                <div className="donut-center-overlay">
                  {activeDonutSlice ? (
                    <>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: activeDonutSlice.color,
                          fontWeight: 700,
                          maxWidth: '105px',
                          textAlign: 'center',
                        }}
                      >
                        {activeDonutSlice.label}
                      </div>
                      <div className="mono" style={{ fontSize: '1rem', fontWeight: 700 }}>
                        {activeDonutSlice.pct}%
                      </div>
                      <div
                        className="mono"
                        style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}
                      >
                        {formatMoney(activeDonutSlice.value, symbol)}
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                        TOTAL
                      </div>
                      <div className="mono text-cyan" style={{ fontSize: '0.96rem', fontWeight: 700 }}>
                        {formatMoney(donutTotal, symbol)}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                        {donutArcs.length} cat.
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Ranked Legend Bars */}
              <div className="donut-legend-list">
                {donutArcs.map((arc) => (
                  <div
                    key={arc.id}
                    className="donut-legend-row"
                    onMouseEnter={() => setHoveredSliceId(arc.id)}
                    onMouseLeave={() => setHoveredSliceId(null)}
                    style={{
                      background:
                        hoveredSliceId === arc.id ? 'var(--bg-elevated)' : 'transparent',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        fontSize: '0.82rem',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                        {arc.iconKey ? (
                          <HogarCategoryIcon iconKey={arc.iconKey} size={14} color={arc.color} />
                        ) : (
                          <span
                            className="legend-dot"
                            style={{ background: arc.color, width: '9px', height: '9px' }}
                          />
                        )}
                        <strong>{arc.label}</strong>
                      </span>
                      <span className="mono">
                        <strong>{formatMoney(arc.value, symbol)}</strong>{' '}
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                          ({arc.pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="progress-track" style={{ height: '5px', marginTop: '4px' }}>
                      <div
                        style={{
                          width: `${Math.min(100, arc.pct)}%`,
                          height: '100%',
                          background: arc.color,
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* CHART 2: Daily Balance Evolution Area & 3-Curve Chart */}
        <div className="neon-card card-cyan">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '10px',
            }}
          >
            <span className="kpi-label">
              <Activity size={15} className="text-cyan" /> Curva de Evolución Diaria de Saldos ·{' '}
              {formatMonthLabel(month.monthKey)}
            </span>

            <div style={{ display: 'flex', gap: '10px', fontSize: '0.74rem' }}>
              <span style={{ color: REPORT_SERIES_COLORS.total, fontWeight: 700 }}>● Total</span>
              <span style={{ color: REPORT_SERIES_COLORS.cash, fontWeight: 700 }}>● Efectivo</span>
              <span style={{ color: REPORT_SERIES_COLORS.transfer, fontWeight: 700 }}>● Transf.</span>
            </div>
          </div>

          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg
              viewBox={`0 0 ${lineChartGeom.W} ${lineChartGeom.H}`}
              style={{ width: '100%', height: '205px', display: 'block' }}
            >
              <defs>
                <linearGradient id="neonTotalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={REPORT_SERIES_COLORS.total} stopOpacity="0.26" />
                  <stop offset="100%" stopColor={REPORT_SERIES_COLORS.total} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0.2, 0.5, 0.8].map((t) => (
                <line
                  key={t}
                  x1="14"
                  x2={lineChartGeom.W - 14}
                  y1={lineChartGeom.H * t}
                  y2={lineChartGeom.H * t}
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                />
              ))}

              {lineChartGeom.areaPath && (
                <path d={lineChartGeom.areaPath} fill="url(#neonTotalGrad)" />
              )}

              {/* Transferencia Curve */}
              <path
                d={lineChartGeom.trPath}
                fill="none"
                stroke={REPORT_SERIES_COLORS.transfer}
                strokeWidth="2"
                strokeDasharray="4 2"
              />

              {/* Efectivo Curve */}
              <path
                d={lineChartGeom.efPath}
                fill="none"
                stroke={REPORT_SERIES_COLORS.cash}
                strokeWidth="2"
              />

              {/* Total General Curve */}
              <path
                d={lineChartGeom.totalPath}
                fill="none"
                stroke={REPORT_SERIES_COLORS.total}
                strokeWidth="2.8"
              />

              {/* Interactive Day Hover Zones */}
              {dailySeries.map((pt, i) => {
                const cx = lineChartGeom.getX(i);
                const cy = lineChartGeom.getY(pt.total);
                const isHov = hoveredDayIdx === i;
                return (
                  <g key={pt.day}>
                    {isHov && (
                      <>
                        <line
                          x1={cx}
                          x2={cx}
                          y1="14"
                          y2={lineChartGeom.H - 24}
                          stroke="var(--border-cyan)"
                        />
                        <circle cx={cx} cy={cy} r="5" fill={REPORT_SERIES_COLORS.total} />
                      </>
                    )}
                    {(pt.day === 1 ||
                      pt.day === 8 ||
                      pt.day === 15 ||
                      pt.day === 22 ||
                      pt.day === dailySeries.length) && (
                      <text
                        x={cx}
                        y={lineChartGeom.H - 6}
                        textAnchor="middle"
                        fill="var(--text-muted)"
                        fontSize="10"
                      >
                        D{String(pt.day).padStart(2, '0')}
                      </text>
                    )}
                    <rect
                      x={cx - 8}
                      y="0"
                      width="16"
                      height={lineChartGeom.H}
                      fill="transparent"
                      style={{ cursor: 'crosshair' }}
                      onMouseEnter={() => setHoveredDayIdx(i)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Live Readout Footer */}
          {(() => {
            const inspected =
              hoveredDayIdx !== null
                ? dailySeries[hoveredDayIdx]
                : dailySeries[dailySeries.length - 1];
            if (!inspected) return null;
            return (
              <div
                style={{
                  marginTop: '8px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  fontSize: '0.8rem',
                }}
              >
                <span>
                  Día <strong>{String(inspected.day).padStart(2, '0')}</strong>:
                </span>
                <span>
                  Efectivo:{' '}
                  <strong className="mono text-emerald">
                    {formatMoney(inspected.ef, symbol)}
                  </strong>
                </span>
                <span>
                  Transf.:{' '}
                  <strong className="mono text-violet">
                    {formatMoney(inspected.tr, symbol)}
                  </strong>
                </span>
                <span>
                  Total:{' '}
                  <strong className="mono text-cyan">
                    {formatMoney(inspected.total, symbol)}
                  </strong>
                </span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Row 2: Vertical Comparative Bar Chart + Efectivo/Transferencia Split & Multi-Month History */}
      <div className="two-col-grid">
        {/* CHART 3: Comparative Vertical Bars (Weekly Flow OR Planned vs Actual) */}
        <div className="neon-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              marginBottom: '16px',
            }}
          >
            <span className="kpi-label">
              <BarChart3 size={15} className="text-emerald" /> Gráfico de Columnas Comparativas
            </span>

            <div className="type-switch">
              <button
                type="button"
                className={`type-switch-btn ${barMode === 'weeks' ? 'active-income' : ''}`}
                onClick={() => setBarMode('weeks')}
              >
                5 Semanas
              </button>
              <button
                type="button"
                className={`type-switch-btn ${
                  barMode === 'budget_vs_actual' ? 'active-transfer' : ''
                }`}
                onClick={() => setBarMode('budget_vs_actual')}
              >
                Plan vs. Real
              </button>
            </div>
          </div>

          {barMode === 'weeks' ? (
            <div>
              {(() => {
                const maxVal = Math.max(
                  1,
                  ...summary.weeklyBreakdown.flatMap((w) => [w.income, w.expense])
                );
                return (
                  <div className="vertical-bars-stage">
                    {summary.weeklyBreakdown.map((w) => {
                      const incH = Math.max(4, Math.round((w.income / maxVal) * 140));
                      const expH = Math.max(4, Math.round((w.expense / maxVal) * 140));
                      return (
                        <div key={w.weekNumber} className="vbar-group">
                          <div className="vbar-pair">
                            <div
                              className="vbar-col"
                              style={{
                                height: `${w.income > 0 ? incH : 3}px`,
                                background: REPORT_SERIES_COLORS.income,
                              }}
                              title={`${w.label} Entradas: ${formatMoney(w.income, symbol)}`}
                            />
                            <div
                              className="vbar-col"
                              style={{
                                height: `${w.expense > 0 ? expH : 3}px`,
                                background: REPORT_SERIES_COLORS.expense,
                              }}
                              title={`${w.label} Salidas: ${formatMoney(w.expense, symbol)}`}
                            />
                          </div>
                          <div className="vbar-label">Sem {w.weekNumber}</div>
                          <div className="vbar-sub mono">-{formatMoney(w.expense, symbol)}</div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: '18px',
                  fontSize: '0.76rem',
                  marginTop: '10px',
                }}
              >
                <span style={{ color: REPORT_SERIES_COLORS.income }}>■ Entradas (+)</span>
                <span style={{ color: REPORT_SERIES_COLORS.expense }}>■ Salidas (-)</span>
              </div>
            </div>
          ) : (
            <div>
              {(() => {
                const maxVal = Math.max(
                  1,
                  ...budgetVsActualBars.flatMap((b) => [b.plan, b.spent])
                );
                return (
                  <div className="vertical-bars-stage">
                    {budgetVsActualBars.map((b) => {
                      const planH = Math.max(4, Math.round((b.plan / maxVal) * 140));
                      const spentH = Math.max(4, Math.round((b.spent / maxVal) * 140));
                      const over = b.spent > b.plan;
                      return (
                        <div key={b.label} className="vbar-group">
                          <div className="vbar-pair">
                            <div
                              className="vbar-col"
                              style={{
                                height: `${b.plan > 0 ? planH : 3}px`,
                                background: 'var(--neon-cyan-dim)',
                                border: `1px solid ${REPORT_SERIES_COLORS.planned}`,
                              }}
                              title={`${b.label} Planificado: ${formatMoney(b.plan, symbol)}`}
                            />
                            <div
                              className="vbar-col"
                              style={{
                                height: `${b.spent > 0 ? spentH : 3}px`,
                                background: over
                                  ? REPORT_SERIES_COLORS.overBudget
                                  : REPORT_SERIES_COLORS.actual,
                              }}
                              title={`${b.label} Gastado: ${formatMoney(b.spent, symbol)}`}
                            />
                          </div>
                          <div className="vbar-label">{b.label}</div>
                          <div className="vbar-sub mono">{formatMoney(b.spent, symbol)}</div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: '6px 18px',
                  fontSize: '0.76rem',
                  marginTop: '10px',
                }}
              >
                <span style={{ color: REPORT_SERIES_COLORS.planned }}>■ Planificado</span>
                <span style={{ color: REPORT_SERIES_COLORS.actual }}>■ Ejecutado</span>
                <span style={{ color: REPORT_SERIES_COLORS.overBudget }}>■ Sobre presupuesto</span>
              </div>
            </div>
          )}
        </div>

        {/* CHART 4 & 5: Efectivo vs Transferencia Split Bar + Multi-Month Historical Bars */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="neon-card card-emerald">
            <div className="kpi-header" style={{ marginBottom: '10px' }}>
              <span className="kpi-label">
                <Layers size={15} className="text-emerald" /> Proporción de Uso: Efectivo vs.
                Transferencia
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
                marginBottom: '8px',
              }}
            >
              <span className="text-emerald" style={{ fontWeight: 700 }}>
                <Banknote size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Efectivo: {channelComparison.pctEf}% (
                {formatMoney(channelComparison.expEf, symbol)})
              </span>
              <span className="text-violet" style={{ fontWeight: 700 }}>
                <Smartphone size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                Transf.: {channelComparison.pctTr}% (
                {formatMoney(channelComparison.expTr, symbol)})
              </span>
            </div>

            <div
              style={{
                width: '100%',
                height: '18px',
                borderRadius: '999px',
                overflow: 'hidden',
                display: 'flex',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  width: `${channelComparison.pctEf}%`,
                  background: REPORT_SERIES_COLORS.cash,
                  transition: 'width 0.25s',
                }}
              />
              <div
                style={{
                  width: `${channelComparison.pctTr}%`,
                  background: REPORT_SERIES_COLORS.transfer,
                  transition: 'width 0.25s',
                }}
              />
            </div>
          </div>

          <div className="neon-card">
            <div className="kpi-header" style={{ marginBottom: '10px' }}>
              <span className="kpi-label">
                <TrendingUp size={15} className="text-cyan" /> Evolución Histórica Mensual ({code})
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                flexWrap: 'wrap',
                gap: '6px 14px',
                fontSize: '0.72rem',
                marginBottom: '4px',
              }}
            >
              <span style={{ color: REPORT_SERIES_COLORS.income }}>■ Disponible</span>
              <span style={{ color: REPORT_SERIES_COLORS.expense }}>■ Salidas</span>
            </div>

            {(() => {
              const maxM = Math.max(
                1,
                ...monthlyHistoryBars.flatMap((m) => [m.inflow, m.outflow, Math.abs(m.closing)])
              );
              return (
                <div
                  className="vertical-bars-stage"
                  style={{ height: '135px', paddingTop: '10px' }}
                >
                  {monthlyHistoryBars.map((mb) => {
                    const inH = Math.max(4, Math.round((mb.inflow / maxM) * 95));
                    const outH = Math.max(4, Math.round((mb.outflow / maxM) * 95));
                    return (
                      <div key={mb.monthKey} className="vbar-group">
                        <div className="vbar-pair">
                          <div
                            className="vbar-col"
                            style={{
                              height: `${mb.inflow > 0 ? inH : 3}px`,
                              background: REPORT_SERIES_COLORS.income,
                            }}
                            title={`${mb.label} Disponible: ${formatMoney(mb.inflow, symbol)}`}
                          />
                          <div
                            className="vbar-col"
                            style={{
                              height: `${mb.outflow > 0 ? outH : 3}px`,
                              background: REPORT_SERIES_COLORS.expense,
                            }}
                            title={`${mb.label} Salidas: ${formatMoney(mb.outflow, symbol)}`}
                          />
                        </div>
                        <div className="vbar-label">{mb.label}</div>
                        <div className="vbar-sub mono text-emerald">
                          {formatMoney(mb.closing, symbol)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
