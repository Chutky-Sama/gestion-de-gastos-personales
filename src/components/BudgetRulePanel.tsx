import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  PiggyBank,
  RotateCcw,
  Settings2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  BudgetRuleAnalytics,
  round2,
} from '../../shared/calculations';
import { BudgetRuleConfig, BudgetRuleDebtMode } from '../../shared/types';
import { formatMoney } from '../utils/format';

interface BudgetRulePanelProps {
  analytics: BudgetRuleAnalytics;
  currencySymbol: string;
  currencyCode: string;
  onUpdateRule: (patch: Partial<BudgetRuleConfig>) => Promise<void>;
  onNavigateTab?: (tab: 'goals' | 'investments' | 'debts' | 'reports') => void;
}

const RULE_PRESETS: Array<{
  label: string;
  desc: string;
  needsPct: number;
  wantsPct: number;
  futurePct: number;
}> = [
  {
    label: '50 / 30 / 20 (Base)',
    desc: 'Equilibrio clásico: 50% Necesidades, 30% Deseos, 20% Ahorro e Inversión',
    needsPct: 50,
    wantsPct: 30,
    futurePct: 20,
  },
  {
    label: '60 / 20 / 20',
    desc: 'Más holgura en gastos básicos manteniendo intacto el 20% de Ahorro/Inversión',
    needsPct: 60,
    wantsPct: 20,
    futurePct: 20,
  },
  {
    label: '70 / 20 / 10',
    desc: 'Para meses de ingreso ajustado o penalizaciones: prioriza necesidades esenciales',
    needsPct: 70,
    wantsPct: 20,
    futurePct: 10,
  },
  {
    label: '50 / 20 / 30 (Impulso)',
    desc: 'Acelerador patrimonial: destina 30% a Ahorro e Inversiones',
    needsPct: 50,
    wantsPct: 20,
    futurePct: 30,
  },
];

export const BudgetRulePanel: React.FC<BudgetRulePanelProps> = ({
  analytics,
  currencySymbol,
  currencyCode,
  onUpdateRule,
  onNavigateTab,
}) => {
  const { config } = analytics;
  const [showConfig, setShowConfig] = useState(false);
  const [needsStr, setNeedsStr] = useState(String(config.needsPct));
  const [wantsStr, setWantsStr] = useState(String(config.wantsPct));
  const [futureStr, setFutureStr] = useState(String(config.futurePct));
  const [savShareStr, setSavShareStr] = useState(String(config.savingsShareOfFuturePct));

  const syncInputsFromConfig = (next: {
    needsPct: number;
    wantsPct: number;
    futurePct: number;
    savingsShareOfFuturePct?: number;
  }) => {
    setNeedsStr(String(next.needsPct));
    setWantsStr(String(next.wantsPct));
    setFutureStr(String(next.futurePct));
    if (next.savingsShareOfFuturePct !== undefined) {
      setSavShareStr(String(next.savingsShareOfFuturePct));
    }
  };

  const handleApplyCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = round2(Math.max(0, Math.min(100, parseFloat(needsStr) || 0)));
    const w = round2(Math.max(0, Math.min(100, parseFloat(wantsStr) || 0)));
    const f = round2(Math.max(0, Math.min(100, parseFloat(futureStr) || 0)));
    const sShare = round2(Math.max(0, Math.min(100, parseFloat(savShareStr) || 50)));
    await onUpdateRule({
      needsPct: n,
      wantsPct: w,
      futurePct: f,
      savingsShareOfFuturePct: sShare,
    });
  };

  const customSum = round2(
    (parseFloat(needsStr) || 0) + (parseFloat(wantsStr) || 0) + (parseFloat(futureStr) || 0)
  );

  const renderBucketCard = (
    title: string,
    subtitle: string,
    accentClass: 'cyan' | 'violet' | 'emerald',
    metrics: BudgetRuleAnalytics['needs'],
    isFuture = false
  ) => {
    const fillPct =
      metrics.targetAmount > 0
        ? Math.min(100, Math.round((metrics.actualAmount / metrics.targetAmount) * 100))
        : 0;
    const planRatio =
      metrics.targetAmount > 0
        ? Math.min(100, Math.round((metrics.plannedAmount / metrics.targetAmount) * 100))
        : 0;

    return (
      <div className="budget-rule-card">
        <div className="budget-rule-card-head">
          <div>
            <span className={`budget-rule-badge ${accentClass}`}>
              {metrics.targetPct}% · {title}
            </span>
            <div className="budget-rule-sub">{subtitle}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="field-label" style={{ marginBottom: '1px' }}>
              Meta sugerida
            </div>
            <strong className={`mono text-${accentClass}`} style={{ fontSize: '0.98rem' }}>
              {formatMoney(metrics.targetAmount, currencySymbol)}
            </strong>
          </div>
        </div>

        <div className="budget-rule-progress-track" title={`Ejecutado: ${fillPct}% de la meta`}>
          <div
            className={`budget-rule-progress-fill ${
              metrics.isOverTarget ? 'danger' : accentClass
            }`}
            style={{ width: `${fillPct}%` }}
          />
        </div>

        <div className="budget-rule-metrics-row">
          <span>
            En sobres:{' '}
            <strong className="mono">
              {formatMoney(metrics.plannedAmount, currencySymbol)}
            </strong>{' '}
            <small>({planRatio}%)</small>
          </span>
          <span>
            Ejecutado:{' '}
            <strong
              className={`mono ${
                metrics.isOverTarget
                  ? 'text-magenta'
                  : isFuture && metrics.actualAmount >= metrics.targetAmount && metrics.targetAmount > 0
                    ? 'text-emerald'
                    : ''
              }`}
            >
              {formatMoney(metrics.actualAmount, currencySymbol)} ({metrics.actualPctOfBase}%)
            </strong>
          </span>
        </div>

        {isFuture && (
          <div className="budget-rule-future-split">
            <button
              type="button"
              className="budget-rule-mini-link"
              onClick={() => onNavigateTab?.('goals')}
              title="Ir a Metas de Ahorro (Alcancías)"
            >
              <PiggyBank size={12} className="text-emerald" />
              <span>
                Ahorro:{' '}
                <strong className="mono">
                  {formatMoney(analytics.actualFutureSavings, currencySymbol)}
                </strong>{' '}
                / {formatMoney(analytics.targetFutureSavings, currencySymbol)}
              </span>
            </button>

            <button
              type="button"
              className="budget-rule-mini-link"
              onClick={() => onNavigateTab?.('investments')}
              title="Ir a Inversiones y Negocios"
            >
              <TrendingUp size={12} className="text-cyan" />
              <span>
                Inversión:{' '}
                <strong className="mono">
                  {formatMoney(analytics.actualFutureInvestments, currencySymbol)}
                </strong>{' '}
                / {formatMoney(analytics.targetFutureInvestments, currencySymbol)}
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="neon-card budget-rule-panel" data-tour="budget-rule" style={{ marginBottom: '18px' }}>
      <div className="budget-rule-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span className="kpi-label" style={{ margin: 0, color: 'var(--text-primary)' }}>
            <Compass size={16} className="text-cyan" /> Brújula {config.needsPct} /{' '}
            {config.wantsPct} / {config.futurePct}% ({currencyCode})
          </span>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            Base calculada:{' '}
            <strong className="mono text-cyan">
              {formatMoney(analytics.incomeBase, currencySymbol)}
            </strong>{' '}
            <small>
              (Ingresos del mes: {formatMoney(analytics.monthFreshIncome, currencySymbol)}
              {config.includeCarryover && analytics.carryoverAvailable > 0
                ? ` + Arrastrado: ${formatMoney(analytics.carryoverAvailable, currencySymbol)}`
                : ''}
              )
            </small>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Botón directo para arrastrar o excluir el acumulado del mes anterior */}
          <button
            type="button"
            className={`btn btn-sm ${config.includeCarryover ? 'btn-cyan' : 'btn-ghost'}`}
            onClick={() => onUpdateRule({ includeCarryover: !config.includeCarryover })}
            title="Incluye o excluye el saldo arrastrado del mes anterior en la base de la regla (útil cuando tu salario varía por incentivos o penalizaciones)"
          >
            <Coins size={13} />{' '}
            {config.includeCarryover
              ? `Con saldo anterior (+${formatMoney(analytics.carryoverAvailable, currencySymbol)})`
              : `Sumar saldo anterior (${formatMoney(analytics.carryoverAvailable, currencySymbol)})`}
          </button>

          {/* Botón desplegable para ajustar los % y tratamiento de deudas */}
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => {
              syncInputsFromConfig(config);
              setShowConfig((v) => !v);
            }}
          >
            <Settings2 size={14} /> Ajustar %{' '}
            {showConfig ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
      </div>

      {showConfig && (
        <form onSubmit={handleApplyCustom} className="budget-rule-config-drawer">
          <div style={{ marginBottom: '10px' }}>
            <label className="field-label">Plantillas rápidas según el mes</label>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {RULE_PRESETS.map((preset) => {
                const isActive =
                  config.needsPct === preset.needsPct &&
                  config.wantsPct === preset.wantsPct &&
                  config.futurePct === preset.futurePct;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    className={`btn btn-sm ${isActive ? 'btn-cyan' : 'btn-ghost'}`}
                    title={preset.desc}
                    onClick={async () => {
                      syncInputsFromConfig(preset);
                      await onUpdateRule({
                        needsPct: preset.needsPct,
                        wantsPct: preset.wantsPct,
                        futurePct: preset.futurePct,
                      });
                    }}
                  >
                    <Sparkles size={12} /> {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="budget-rule-custom-grid">
            <div>
              <label className="field-label">% Necesidades</label>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                className="neon-input mono-input"
                value={needsStr}
                onChange={(e) => setNeedsStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">% Deseos / Gustos</label>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                className="neon-input mono-input"
                value={wantsStr}
                onChange={(e) => setWantsStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">% Ahorro + Inversión</label>
              <input
                type="number"
                step="1"
                min="0"
                max="100"
                className="neon-input mono-input"
                value={futureStr}
                onChange={(e) => setFutureStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label" title="Qué porcentaje del bloque de Futuro va a Alcancías de Ahorro vs. Inversiones">
                Reparto interno (% Ahorro)
              </label>
              <input
                type="number"
                step="5"
                min="0"
                max="100"
                className="neon-input mono-input"
                value={savShareStr}
                onChange={(e) => setSavShareStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">¿Dónde contar Abonos a Deudas?</label>
              <select
                className="neon-select"
                value={config.debtMode}
                onChange={(e) =>
                  onUpdateRule({ debtMode: e.target.value as BudgetRuleDebtMode })
                }
              >
                <option value="in_needs">
                  En Necesidades (Base: deja el {config.futurePct}% puro a Ahorro + Inv.)
                </option>
                <option value="in_future">
                  Dentro del {config.futurePct}% Futuro (Estilo tradicional anglosajón)
                </option>
                <option value="excluded">
                  Separado (No mezclar deudas en los %)
                </option>
              </select>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              marginTop: '10px',
            }}
          >
            <span
              style={{
                fontSize: '0.76rem',
                color:
                  Math.abs(customSum - 100) < 0.01
                    ? 'var(--neon-emerald)'
                    : 'var(--neon-amber)',
              }}
            >
              Suma actual de porcentajes: <strong className="mono">{customSum}%</strong>{' '}
              {Math.abs(customSum - 100) > 0.01 && '(Idealmente deben sumar 100%)'}
            </span>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={async () => {
                  syncInputsFromConfig({
                    needsPct: 50,
                    wantsPct: 30,
                    futurePct: 20,
                    savingsShareOfFuturePct: 50,
                  });
                  await onUpdateRule({
                    needsPct: 50,
                    wantsPct: 30,
                    futurePct: 20,
                    savingsShareOfFuturePct: 50,
                    debtMode: 'in_needs',
                  });
                }}
              >
                <RotateCcw size={13} /> Restaurar 50/30/20
              </button>
              <button type="submit" className="btn btn-sm btn-emerald">
                Aplicar % personalizados
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="budget-rule-grid">
        {renderBucketCard(
          'Necesidades',
          config.debtMode === 'in_needs'
            ? 'Hogar esencial, pagos fijos, manutención y deudas'
            : 'Hogar esencial, pagos fijos y manutención',
          'cyan',
          analytics.needs
        )}
        {renderBucketCard(
          'Deseos y Calidad de Vida',
          'Dinero libre, gustos opcionales, salidas y extras',
          'violet',
          analytics.wants
        )}
        {renderBucketCard(
          'Ahorro e Inversiones',
          config.debtMode === 'in_future'
            ? 'Alcancías + Inversiones + amortización de deudas'
            : '100% puro para tus Alcancías e Inversiones',
          'emerald',
          analytics.future,
          true
        )}
      </div>
    </div>
  );
};
