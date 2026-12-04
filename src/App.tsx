import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  Bell,
  BookOpen,
  Check,
  CreditCard,
  Edit3,
  HardDrive,
  History,
  Layers,
  LogOut,
  Menu,
  Palette,
  PieChart,
  PiggyBank,
  Plus,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  computeAllTimeInvestmentTotals,
  computeBudgetRuleAnalytics,
  computeDebtAnalytics,
  computeMonthSummary,
  computeSmartReminders,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayDateString,
  shiftMonthKey,
} from '../shared/calculations';
import {
  canExitDemoReset,
  canStartDemo,
  getActiveWorkspace,
} from '../shared/ledgerCore';
import { AppDatabase, AppThemeId, PaymentMethod } from '../shared/types';
import { DesktopInfo, api } from './api';
import { AdjustBalanceModal } from './components/AdjustBalanceModal';
import { CurrencyExchangeTab } from './components/CurrencyExchangeTab';
import { DebtsTab } from './components/DebtsTab';
import { EnvelopesTab } from './components/EnvelopesTab';
import { ExtendedDatePicker } from './components/ExtendedDatePicker';
import { HistoryTab } from './components/HistoryTab';
import { InvestmentsTab } from './components/InvestmentsTab';
import { LedgerTab } from './components/LedgerTab';
import { ReportsTab } from './components/ReportsTab';
import { SalaryQuickModal } from './components/SalaryQuickModal';
import { SavingsGoalsTab } from './components/SavingsGoalsTab';
import { WelcomeGuide } from './components/WelcomeGuide';
import { formatMoney } from './utils/format';
import {
  APP_THEMES,
  applyDocumentTheme,
  getInitialStoredTheme,
  getThemeDefinition,
} from './utils/themes';

export type ActiveTab =
  | 'ledger'
  | 'envelopes'
  | 'debts'
  | 'investments'
  | 'goals'
  | 'reports'
  | 'exchange'
  | 'history';

const VIEW_METADATA: Record<ActiveTab, { title: string; subtitle: string }> = {
  ledger: {
    title: 'Libro Diario',
    subtitle: 'Saldos disponibles, pagos fijos y registro diario de ingresos y gastos',
  },
  envelopes: {
    title: 'Presupuesto',
    subtitle: 'Distribución mensual de gastos del hogar, metas y dinero libre',
  },
  debts: {
    title: 'Deudas y Préstamos',
    subtitle: 'Lo que debes, cuentas por cobrar, intereses y abonos',
  },
  investments: {
    title: 'Inversiones',
    subtitle: 'Compra-venta de productos, ahorro, ganancias y stock',
  },
  goals: {
    title: 'Metas de Ahorro',
    subtitle: 'Alcancías con propósito, fecha deseada y ritmo mensual sugerido',
  },
  reports: {
    title: 'Informes',
    subtitle: 'Diagnóstico de fugas, gráficos e impresión / PDF mensual',
  },
  exchange: {
    title: 'Cambio de Divisas',
    subtitle: 'Tasas de referencia y conversiones entre monedas',
  },
  history: {
    title: 'Historial y Respaldo',
    subtitle: 'Buscador global multi-mes, copias de seguridad locales y meses anteriores',
  },
};

export const App: React.FC = () => {
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [desktopInfo, setDesktopInfo] = useState<DesktopInfo>({ isDesktop: false });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string>(getCurrentMonthKey());
  const [selectedDayFilter, setSelectedDayFilter] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isWelcomeGuideOpen, setIsWelcomeGuideOpen] = useState(false);

  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjustDefaultChannel, setAdjustDefaultChannel] = useState<PaymentMethod>('efectivo');
  const [isSalaryModalOpen, setIsSalaryModalOpen] = useState(false);
  const [confirmTopDemoExit, setConfirmTopDemoExit] = useState(false);
  const [dismissedReminders, setDismissedReminders] = useState(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    applyDocumentTheme(getInitialStoredTheme());
  }, []);

  useEffect(() => {
    if (db?.profile?.themeId) {
      applyDocumentTheme(db.profile.themeId);
    }
  }, [db?.profile?.themeId]);

  useEffect(() => {
    if (db && db.profile.welcomeGuideSeen === false) {
      setIsWelcomeGuideOpen(true);
    }
  }, [db?.profile?.welcomeGuideSeen]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const openGuideNavigation = useCallback(() => setMobileMenuOpen(true), []);
  const closeGuideNavigation = useCallback(() => setMobileMenuOpen(false), []);
  const openGuideSalarySettings = useCallback(() => setIsSalaryModalOpen(true), []);
  const closeGuideSalarySettings = useCallback(() => setIsSalaryModalOpen(false), []);

  const handleDismissWelcomeGuide = useCallback(async () => {
    setIsWelcomeGuideOpen(false);
    setMobileMenuOpen(false);
    setIsSalaryModalOpen(false);
    if (!db || db.profile.welcomeGuideSeen) return;
    try {
      const updated = await api.updateProfile({ welcomeGuideSeen: true });
      setDb(updated);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'No se pudo guardar la preferencia del tutorial');
    }
  }, [db, showToast]);

  const fetchInitial = useCallback(async () => {
    try {
      setLoading(true);
      const [info, state] = await Promise.all([api.getDesktopInfo(), api.getState()]);
      setDesktopInfo(info);
      const currentMk = getCurrentMonthKey();
      const activeWs = getActiveWorkspace(state);
      if (!activeWs.months[currentMk]) {
        const sortedKeys = Object.keys(activeWs.months).sort();
        const prevKey = sortedKeys.filter((k) => k < currentMk).pop();
        const ensured = await api.ensureMonth(currentMk, prevKey);
        setDb(ensured);
      } else {
        setDb(state);
      }
      setActiveMonthKey(currentMk);
      setErrorMsg(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cargando la libreta');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInitial();
  }, [fetchInitial]);

  const handleSelectCurrency = async (currencyCode: string) => {
    if (!db || db.profile.currencyCode === currencyCode) return;
    try {
      let updated = await api.selectCurrency(currencyCode);
      const ws = getActiveWorkspace(updated);
      if (!ws.months[activeMonthKey]) {
        const sortedKeys = Object.keys(ws.months).sort();
        const prevKey = sortedKeys.filter((k) => k < activeMonthKey).pop();
        updated = await api.ensureMonth(activeMonthKey, prevKey);
      }
      setDb(updated);
      showToast(`Libreta cambiada a ${currencyCode}`);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error cambiando moneda');
    }
  };

  const handleSelectMonth = async (targetMonthKey: string) => {
    if (!db) return;
    const ws = getActiveWorkspace(db);
    if (!ws.months[targetMonthKey]) {
      const sortedKeys = Object.keys(ws.months).sort();
      const prevKey = sortedKeys.filter((k) => k < targetMonthKey).pop();
      const updated = await api.ensureMonth(targetMonthKey, prevKey);
      setDb(updated);
    }
    setActiveMonthKey(targetMonthKey);
  };

  const handleNavigateTab = useCallback((nextTab: ActiveTab) => {
    setActiveTab(nextTab);
    setMobileMenuOpen(false);
  }, []);

  const activeWorkspace = useMemo(() => {
    if (!db) return null;
    return getActiveWorkspace(db);
  }, [db]);

  const activeMonth = useMemo(() => {
    if (!activeWorkspace) return null;
    return (
      activeWorkspace.months[activeMonthKey] ||
      Object.values(activeWorkspace.months)[0] ||
      null
    );
  }, [activeWorkspace, activeMonthKey]);

  const summary = useMemo(() => {
    if (!activeWorkspace || !activeMonth) return null;
    return computeMonthSummary(activeMonth, activeWorkspace.investments);
  }, [activeWorkspace, activeMonth]);

  const budgetRuleAnalytics = useMemo(() => {
    if (!activeWorkspace || !activeMonth || !summary) return null;
    return computeBudgetRuleAnalytics(
      activeWorkspace,
      activeMonth,
      summary,
      db?.profile?.budgetRule
    );
  }, [activeWorkspace, activeMonth, summary, db?.profile?.budgetRule]);

  const allTimeInvestmentTotals = useMemo(() => {
    if (!activeWorkspace) return {};
    return computeAllTimeInvestmentTotals(activeWorkspace.months, activeWorkspace.investments);
  }, [activeWorkspace]);

  const debtAnalytics = useMemo(() => {
    if (!activeWorkspace) return null;
    return computeDebtAnalytics(
      activeWorkspace.months,
      activeWorkspace.debts || [],
      activeMonthKey
    );
  }, [activeWorkspace, activeMonthKey]);

  const smartReminders = useMemo(() => {
    if (!activeWorkspace) return [];
    return computeSmartReminders(activeWorkspace, activeMonthKey);
  }, [activeWorkspace, activeMonthKey]);

  const previousMonthKey = useMemo(() => {
    if (!activeWorkspace) return undefined;
    const prev = shiftMonthKey(activeMonthKey, -1);
    return activeWorkspace.months[prev] ? prev : undefined;
  }, [activeWorkspace, activeMonthKey]);

  if (loading) {
    return (
      <div className="app-loading-screen">
        <img
          src="/icon-256.png"
          alt="Sello personal"
          className="personal-seal-img"
          style={{ width: '76px', height: '76px', margin: '0 auto 16px', display: 'block' }}
        />
        <h2 style={{ margin: '0 0 8px' }}>Abriendo tu libreta...</h2>
        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
          Cargando tus datos locales
        </p>
      </div>
    );
  }

  if (errorMsg || !db || !activeWorkspace || !activeMonth || !summary) {
    return (
      <div className="app-loading-screen">
        <h2 className="text-magenta">No se pudo cargar la libreta</h2>
        <p style={{ color: 'var(--text-secondary)' }}>{errorMsg}</p>
        <button type="button" className="btn btn-cyan" onClick={fetchInitial}>
          Reintentar
        </button>
      </div>
    );
  }

  const currencySymbol = activeWorkspace.currencySymbol;
  const currencyCode = activeWorkspace.currencyCode;
  const customHogarCategories = db.profile.customHogarCategories || [];
  const demoAvailable = canStartDemo(db);
  const exitDemoAvailable = canExitDemoReset(db);

  const isSetupEmpty =
    !db.isDemoActive &&
    activeWorkspace.currentSalary === 0 &&
    activeMonth.salary === 0 &&
    activeMonth.entries.length === 0;

  const activeDebtsCount =
    (debtAnalytics?.activePayableCount || 0) +
    (debtAnalytics?.activeReceivableCount || 0);
  const overdueDebtsCount = debtAnalytics?.overdueCount || 0;
  const activeInvestmentsCount = activeWorkspace.investments.filter((i) => i.active).length;
  const activeGoalsCount = (activeWorkspace.savingsGoals || []).filter((g) => g.active).length;
  const currentMeta = VIEW_METADATA[activeTab];

  return (
    <div className="workspace-layout">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="sidebar-mobile-overlay"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside className={`app-sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          {/* Brand Header */}
          <div className="sidebar-brand">
            <img
              src="/icon-256.png"
              alt="Mi Sello Personal"
              className="personal-seal-img"
            />
            <div className="sidebar-brand-text">
              <button
                type="button"
                className="sidebar-ledger-title"
                title="Clic para personalizar el nombre y salario de tu libreta"
                onClick={() => setIsSalaryModalOpen(true)}
              >
                <span>{db.profile.ledgerName}</span>
                <Edit3 size={13} className="ledger-edit-hint" />
              </button>
              <div className="sidebar-status">
                <span className="pulse-dot" />
                {desktopInfo.isDesktop ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <HardDrive size={11} className="text-cyan" /> Offline · Guardado local
                  </span>
                ) : (
                  <span>Guardado continuo activo</span>
                )}
              </div>
            </div>

            <button
              type="button"
              className="icon-btn sidebar-close-mobile"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Cerrar menú"
            >
              <X size={18} />
            </button>
          </div>

          {/* Multi-Currency Workspace Switcher */}
          <div className="sidebar-currency-box">
            <div className="sidebar-section-caption">Moneda Activa</div>
            <div className="currency-switcher">
              {(db.profile.enabledCurrencies || ['CUP', 'USD']).map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`currency-chip-btn ${currencyCode === code ? 'active' : ''}`}
                  onClick={() => handleSelectCurrency(code)}
                >
                  {code}
                </button>
              ))}
              <button
                type="button"
                className="currency-add-btn"
                title="Habilitar o configurar monedas (CUP, USD, MLC, EUR...)"
                onClick={() => setIsSalaryModalOpen(true)}
              >
                <Plus size={13} />
              </button>
            </div>
          </div>

          {/* Grouped Navigation */}
          <nav className="sidebar-nav" data-tour="sidebar-navigation" aria-label="Navegación principal">
            <div className="sidebar-nav-group">
              <div className="sidebar-section-caption">Operación Mensual</div>
              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'ledger' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('ledger')}
              >
                <span className="sidebar-nav-left">
                  <BookOpen size={17} />
                  <span>Libro Diario</span>
                </span>
                {activeMonth.entries.length > 0 && (
                  <span className="sidebar-badge">{activeMonth.entries.length}</span>
                )}
              </button>

              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'envelopes' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('envelopes')}
              >
                <span className="sidebar-nav-left">
                  <Layers size={17} />
                  <span>Presupuesto</span>
                </span>
              </button>
            </div>

            <div className="sidebar-nav-group">
              <div className="sidebar-section-caption">Compromisos y Patrimonio</div>
              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'debts' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('debts')}
              >
                <span className="sidebar-nav-left">
                  <CreditCard size={17} />
                  <span>Deudas y Préstamos</span>
                </span>
                {overdueDebtsCount > 0 ? (
                  <span
                    className="sidebar-badge badge-alert"
                    title={`${overdueDebtsCount} deuda(s) vencida(s)`}
                  >
                    <AlertTriangle size={11} /> {overdueDebtsCount}
                  </span>
                ) : activeDebtsCount > 0 ? (
                  <span className="sidebar-badge">{activeDebtsCount}</span>
                ) : null}
              </button>

              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'investments' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('investments')}
              >
                <span className="sidebar-nav-left">
                  <TrendingUp size={17} />
                  <span>Inversiones</span>
                </span>
                {activeInvestmentsCount > 0 && (
                  <span className="sidebar-badge">{activeInvestmentsCount}</span>
                )}
              </button>

              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'goals' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('goals')}
              >
                <span className="sidebar-nav-left">
                  <PiggyBank size={17} />
                  <span>Metas de Ahorro</span>
                </span>
                {activeGoalsCount > 0 && (
                  <span className="sidebar-badge">{activeGoalsCount}</span>
                )}
              </button>
            </div>

            <div className="sidebar-nav-group">
              <div className="sidebar-section-caption">Análisis y Herramientas</div>
              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'reports' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('reports')}
              >
                <span className="sidebar-nav-left">
                  <PieChart size={17} />
                  <span>Informes</span>
                </span>
              </button>

              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'exchange' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('exchange')}
              >
                <span className="sidebar-nav-left">
                  <ArrowLeftRight size={17} />
                  <span>Cambio de Divisas</span>
                </span>
              </button>

              <button
                type="button"
                className={`sidebar-nav-item ${activeTab === 'history' ? 'active' : ''}`}
                onClick={() => handleNavigateTab('history')}
              >
                <span className="sidebar-nav-left">
                  <History size={17} />
                  <span>Historial y Respaldo</span>
                </span>
              </button>
            </div>
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-settings-btn"
            onClick={() => {
              setMobileMenuOpen(false);
              setIsWelcomeGuideOpen(true);
            }}
          >
            <Sparkles size={15} />
            <span>Tutorial de inicio</span>
          </button>
          <button
            type="button"
            className="sidebar-settings-btn"
            data-tour="salary-settings-button"
            onClick={() => {
              setMobileMenuOpen(false);
              setIsSalaryModalOpen(true);
            }}
          >
            <Settings size={15} />
            <span>Salario y Ajustes</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="app-main-area">
        {/* Clean Contextual Top Header */}
        <header className="context-header" data-tour="app-header">
          <div className="context-header-left">
            <button
              type="button"
              className="icon-btn mobile-menu-trigger"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menú de navegación"
            >
              <Menu size={19} />
            </button>
            <div>
              <div className="context-title-row">
                <h1 className="context-page-title">{currentMeta.title}</h1>
                <span className="context-currency-pill" data-tour="active-currency">
                  {currencyCode}
                </span>
              </div>
              <p className="context-page-subtitle">{currentMeta.subtitle}</p>
            </div>
          </div>

          <div className="context-header-right">
            {/* Compact Live Balances Strip (Always accessible, never invasive) */}
            <div
              className="live-balances-bar"
              data-tour="balances"
              title="Clic en cualquier saldo para cuadrar o ajustar"
            >
              <button
                type="button"
                className="balance-chip chip-efectivo"
                onClick={() => {
                  setAdjustDefaultChannel('efectivo');
                  setIsAdjustOpen(true);
                }}
              >
                <Banknote size={13} className="text-emerald" />
                <span className="balance-chip-label">Efectivo</span>
                <strong
                  className={`mono ${
                    summary.currentEfectivoBalance < 0 ? 'text-magenta' : 'text-emerald'
                  }`}
                >
                  {formatMoney(summary.currentEfectivoBalance, currencySymbol)}
                </strong>
              </button>

              <span className="balance-chip-sep" />

              <button
                type="button"
                className="balance-chip chip-transf"
                onClick={() => {
                  setAdjustDefaultChannel('transferencia');
                  setIsAdjustOpen(true);
                }}
              >
                <Smartphone size={13} className="text-violet" />
                <span className="balance-chip-label">Transf.</span>
                <strong
                  className={`mono ${
                    summary.currentTransferenciaBalance < 0 ? 'text-magenta' : 'text-violet'
                  }`}
                >
                  {formatMoney(summary.currentTransferenciaBalance, currencySymbol)}
                </strong>
              </button>

              <span className="balance-chip-sep" />

              <button
                type="button"
                className="balance-chip chip-total"
                onClick={() => {
                  setAdjustDefaultChannel('efectivo');
                  setIsAdjustOpen(true);
                }}
              >
                <Wallet size={13} className="text-cyan" />
                <span className="balance-chip-label">Total</span>
                <strong
                  className={`mono ${
                    summary.currentGeneralBalance < 0 ? 'text-magenta' : 'text-cyan'
                  }`}
                >
                  {formatMoney(summary.currentGeneralBalance, currencySymbol)}
                </strong>
              </button>
            </div>

            {/* Extended Month & 6x7 Calendar Navigator */}
            <ExtendedDatePicker
              activeMonthKey={activeMonthKey}
              selectedDayFilter={selectedDayFilter}
              workspace={activeWorkspace}
              onSelectMonth={(mk) => handleSelectMonth(mk)}
              onSelectDayFilter={(dateStr) => {
                setSelectedDayFilter(dateStr);
                if (dateStr && activeTab !== 'ledger') {
                  setActiveTab('ledger');
                }
              }}
            />

            {/* Selector de Tema Visual (Neon Default + Clásicos + Populares) */}
            <div className="theme-picker-wrap no-print">
              <button
                type="button"
                className="btn btn-sm btn-ghost theme-trigger-btn"
                data-tour="theme-picker"
                onClick={() => setIsThemeMenuOpen((v) => !v)}
                title={`Tema activo: ${getThemeDefinition(db.profile.themeId).name} (Clic para cambiar)`}
              >
                <Palette size={15} className="text-cyan" />
                <span className="theme-trigger-label">
                  {getThemeDefinition(db.profile.themeId).name}
                </span>
              </button>

              {isThemeMenuOpen && (
                <>
                  <div
                    className="theme-popover-backdrop"
                    onClick={() => setIsThemeMenuOpen(false)}
                  />
                  <div className="theme-popover-panel">
                    <div className="theme-popover-head">
                      <strong>Apariencia / Tema Visual</strong>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setIsThemeMenuOpen(false)}
                      >
                        <X size={14} />
                      </button>
                    </div>

                    {[
                      { group: 'default', label: 'Predeterminado' },
                      { group: 'classic', label: 'Clásicos (Claro / Oscuro / Mixto)' },
                      { group: 'popular', label: 'Más Populares en la Red' },
                    ].map((grp) => (
                      <div key={grp.group} className="theme-group-block">
                        <div className="theme-group-caption">{grp.label}</div>
                        {APP_THEMES.filter((t) => t.group === grp.group).map((themeOpt) => {
                          const isSelected =
                            (db.profile.themeId || 'neon') === themeOpt.id;
                          return (
                            <button
                              key={themeOpt.id}
                              type="button"
                              className={`theme-option-row ${isSelected ? 'selected' : ''}`}
                              onClick={async () => {
                                applyDocumentTheme(themeOpt.id);
                                setIsThemeMenuOpen(false);
                                const next = await api.updateProfile({
                                  themeId: themeOpt.id as AppThemeId,
                                });
                                setDb(next);
                                showToast(`Tema aplicado: ${themeOpt.name}`);
                              }}
                            >
                              <div className="theme-swatches">
                                {themeOpt.swatches.map((hex, idx) => (
                                  <span
                                    key={idx}
                                    className="theme-swatch-dot"
                                    style={{ background: hex }}
                                  />
                                ))}
                              </div>
                              <div className="theme-option-info">
                                <span className="theme-option-name">{themeOpt.name}</span>
                                <span className="theme-option-sub">{themeOpt.subtitle}</span>
                              </div>
                              {isSelected && <Check size={14} className="text-emerald" />}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Active One-Time Demo Banner */}
        {exitDemoAvailable && (
          <div className="demo-active-banner">
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 700,
                  color: 'var(--neon-magenta)',
                  marginBottom: '3px',
                }}
              >
                <Sparkles size={16} /> MODO DEMO DE UN SOLO USO ACTIVO (CUP y USD de prueba)
              </div>
              <div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                Explora Efectivo, Transferencia, Deudas, Inversiones y Sobres. Cuando termines,
                limpia la Demo para iniciar tu libreta real{' '}
                <strong>(protegida contra borrado accidental)</strong>.
              </div>
            </div>

            {!confirmTopDemoExit ? (
              <button
                type="button"
                className="btn btn-magenta btn-sm"
                onClick={() => setConfirmTopDemoExit(true)}
              >
                <LogOut size={15} /> Salir de Demo e Iniciar Libreta Real
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-emerald btn-sm"
                  onClick={async () => {
                    const next = await api.resetDatabase();
                    setDb(next);
                    setConfirmTopDemoExit(false);
                    showToast(
                      'Demo finalizada. Tu libreta real está limpia y protegida contra borrado.'
                    );
                  }}
                >
                  <ShieldCheck size={15} /> Confirmar e Iniciar Modo Real
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmTopDemoExit(false)}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        )}

        {/* First-Time / Currency Setup Banner */}
        {isSetupEmpty && (
          <div className="setup-banner">
            <div className="setup-banner-text">
              <h2>Configura tu libreta en {currencyCode}</h2>
              <p>
                Ingresa tu salario actual en <strong>Efectivo</strong> y/o{' '}
                <strong>Transferencia</strong> para {currencyCode}, organiza tus sobres del mes
                {demoAvailable ? ' o prueba por única vez la Demo interactiva.' : '.'}
              </p>
            </div>
            <div className="setup-banner-actions">
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => setIsSalaryModalOpen(true)}
              >
                1. Configurar Salario ({currencyCode})
              </button>
              <button
                type="button"
                className="btn btn-emerald"
                onClick={() => setActiveTab('envelopes')}
              >
                2. Presupuesto en Sobres
              </button>
              {demoAvailable && (
                <button
                  type="button"
                  className="btn btn-violet"
                  onClick={async () => {
                    const next = await api.loadDemo();
                    setDb(next);
                    setActiveMonthKey(getCurrentMonthKey());
                    showToast('Demo de 1 solo uso cargada (incluye ejemplos en CUP y USD)');
                  }}
                >
                  <Sparkles size={15} /> Probar Demo (1 solo uso)
                </button>
              )}
            </div>
          </div>
        )}

        {/* Avisos Automáticos de Vencimientos (Pagos Fijos y Deudas/Cobros) */}
        {smartReminders.length > 0 && !dismissedReminders && (
          <div className="smart-reminders-bar no-print">
            <div className="smart-reminders-left">
              <span className="smart-reminders-title">
                <Bell size={15} className="text-amber" />
                Avisos pendientes ({smartReminders.length}):
              </span>

              <div className="smart-reminders-chips">
                {smartReminders.slice(0, 4).map((rem) => (
                  <button
                    key={rem.id}
                    type="button"
                    className={`smart-reminder-chip ${rem.severity}`}
                    title={rem.detail}
                    onClick={() => handleNavigateTab(rem.targetTab)}
                  >
                    <span>{rem.title}</span>
                    {rem.amount !== undefined && rem.amount > 0 && (
                      <strong className="mono">
                        {formatMoney(rem.amount, currencySymbol)}
                      </strong>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-sm btn-ghost"
              style={{ padding: '3px 8px', fontSize: '0.73rem' }}
              onClick={() => setDismissedReminders(true)}
              title="Ocultar avisos durante esta sesión"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Active View Content */}
        <main className="app-content-body">
          {activeTab === 'ledger' && (
            <LedgerTab
              month={activeMonth}
              summary={summary}
              investments={activeWorkspace.investments}
              debts={activeWorkspace.debts || []}
              fixedBills={activeWorkspace.fixedBills || []}
              quickPresets={activeWorkspace.quickPresets || []}
              customHogarCategories={customHogarCategories}
              selectedDayFilter={selectedDayFilter}
              onClearDayFilter={() => setSelectedDayFilter(null)}
              currencySymbol={currencySymbol}
              currencyCode={currencyCode}
              onAddEntry={async (payload) => {
                const next = await api.addEntry(activeMonth.monthKey, payload);
                setDb(next);
                showToast('Movimiento registrado en la libreta');
              }}
              onAddSplitEntry={async (payload) => {
                const next = await api.addSplitEntry(activeMonth.monthKey, payload);
                setDb(next);
                showToast('Operación mixta (Efectivo + Transferencia) registrada');
              }}
              onCreateQuickPreset={async (payload) => {
                const next = await api.createQuickPreset(payload);
                setDb(next);
                showToast('Ficha rápida guardada');
              }}
              onDeleteQuickPreset={async (id) => {
                const next = await api.deleteQuickPreset(id);
                setDb(next);
                showToast('Ficha rápida eliminada');
              }}
              onUpdateEntry={async (entryId, payload) => {
                const next = await api.updateEntry(activeMonth.monthKey, entryId, payload);
                setDb(next);
                showToast('Movimiento actualizado');
              }}
              onDeleteEntry={async (entryId) => {
                const next = await api.deleteEntry(activeMonth.monthKey, entryId);
                setDb(next);
                showToast('Movimiento eliminado');
              }}
              onSaveReflection={async (reflection) => {
                const next = await api.updateMonthPlan(activeMonth.monthKey, { reflection });
                setDb(next);
                showToast('Reflexión mensual guardada');
              }}
              onOpenAdjustModal={(channel) => {
                setAdjustDefaultChannel(channel || 'efectivo');
                setIsAdjustOpen(true);
              }}
              onOpenSalaryModal={() => setIsSalaryModalOpen(true)}
              onNavigateTab={(t) => handleNavigateTab(t)}
              onCreateFixedBill={async (payload) => {
                const next = await api.createFixedBill(payload);
                setDb(next);
                showToast('Pago fijo mensual guardado');
              }}
              onDeleteFixedBill={async (id) => {
                const next = await api.deleteFixedBill(id);
                setDb(next);
                showToast('Plantilla de pago fijo eliminada');
              }}
              onPayFixedBill={async (billId, opts) => {
                const next = await api.payFixedBill(activeMonth.monthKey, billId, opts);
                setDb(next);
                showToast('Pago fijo registrado en el Libro Diario');
              }}
              onPayAllPendingFixedBills={async () => {
                const next = await api.payAllPendingFixedBills(activeMonth.monthKey);
                setDb(next);
                showToast('Todos los pagos fijos pendientes fueron registrados');
              }}
            />
          )}

          {activeTab === 'envelopes' && budgetRuleAnalytics && (
            <EnvelopesTab
              month={activeMonth}
              previousMonthKey={previousMonthKey}
              summary={summary}
              budgetRuleAnalytics={budgetRuleAnalytics}
              investments={activeWorkspace.investments}
              customHogarCategories={customHogarCategories}
              currencySymbol={currencySymbol}
              currencyCode={currencyCode}
              onSavePlan={async (payload) => {
                const next = await api.updateMonthPlan(activeMonth.monthKey, payload);
                setDb(next);
                showToast(`División de sobres (${currencyCode}) guardada`);
              }}
              onUpdateBudgetRule={async (patch) => {
                const next = await api.updateProfile({ budgetRule: patch });
                setDb(next);
                showToast('Regla de presupuesto actualizada');
              }}
              onUpdateCustomHogarCategories={async (nextCategories) => {
                const next = await api.updateProfile({
                  customHogarCategories: nextCategories,
                });
                setDb(next);
                showToast('Categorías de Gastos del Hogar actualizadas');
              }}
              onBringCarryover={async (prevMk) => {
                const prevMonth = activeWorkspace.months[prevMk];
                if (!prevMonth) return;
                const prevSum = computeMonthSummary(prevMonth, activeWorkspace.investments);
                const next = await api.updateMonthPlan(activeMonth.monthKey, {
                  carryoverEfectivo: prevSum.currentEfectivoBalance,
                  carryoverTransferencia: prevSum.currentTransferenciaBalance,
                });
                setDb(next);
                showToast(
                  `Saldos Efectivo y Transferencia traídos desde ${formatMonthLabel(prevMk)}`
                );
              }}
              onNavigateInvestments={() => handleNavigateTab('investments')}
              onNavigateTab={(t) => handleNavigateTab(t)}
            />
          )}

          {activeTab === 'debts' && (
            <DebtsTab
              monthKey={activeMonth.monthKey}
              currencyCode={currencyCode}
              currencySymbol={currencySymbol}
              monthsMap={activeWorkspace.months}
              debts={activeWorkspace.debts || []}
              currentDeudasEnvelopePlanned={summary.envelopes.deudas.planned}
              onCreateDebt={async (payload) => {
                const next = await api.createDebt({
                  ...payload,
                  monthKey: activeMonth.monthKey,
                });
                setDb(next);
                showToast(
                  payload.kind === 'receivable'
                    ? 'Cuenta por cobrar registrada'
                    : 'Deuda registrada'
                );
              }}
              onUpdateDebt={async (id, payload) => {
                const next = await api.updateDebt(id, payload);
                setDb(next);
                showToast('Registro actualizado');
              }}
              onRecordDebtEvent={async (id, payload) => {
                const next = await api.recordDebtEvent(id, payload);
                setDb(next);
                const labelByKind = {
                  payment: payload.syncToLedger
                    ? 'Pago/cobro registrado y sumado al Libro Diario'
                    : 'Pago/cobro registrado',
                  increase: 'Ampliación de capital registrada',
                  interest_charge: 'Interés cargado al saldo pendiente',
                  forgiven: 'Descuento aplicado al saldo pendiente',
                };
                showToast(labelByKind[payload.kind]);
              }}
              onDeleteDebtEvent={async (id, eventId) => {
                const next = await api.deleteDebtEvent(id, eventId);
                setDb(next);
                showToast('Movimiento revertido');
              }}
              onDeleteDebt={async (id) => {
                const next = await api.deleteDebt(id);
                setDb(next);
                showToast('Registro eliminado / archivado');
              }}
              onSyncEnvelopeQuota={async (newAmount) => {
                const next = await api.updateMonthPlan(activeMonth.monthKey, {
                  allocations: {
                    ...activeMonth.allocations,
                    deudas: newAmount,
                  },
                });
                setDb(next);
                showToast(`Sobre mensual de Deudas sincronizado (${formatMoney(newAmount, currencySymbol)})`);
              }}
            />
          )}

          {activeTab === 'investments' && (
            <InvestmentsTab
              monthKey={activeMonth.monthKey}
              currencyCode={currencyCode}
              enabledCurrencies={db.profile.enabledCurrencies || ['CUP', 'USD']}
              exchangeRates={db.exchangeControl?.rates || {}}
              monthsMap={activeWorkspace.months}
              investments={activeWorkspace.investments}
              summary={summary}
              budgetRuleAnalytics={budgetRuleAnalytics || undefined}
              onNavigateEnvelopeRule={() => handleNavigateTab('envelopes')}
              allTimeTotals={allTimeInvestmentTotals}
              currencySymbol={currencySymbol}
              onCreateInvestment={async (payload) => {
                const next = await api.createInvestment({
                  ...payload,
                  monthKey: activeMonth.monthKey,
                });
                setDb(next);
                showToast('Inversión agregada');
              }}
              onUpdateInvestment={async (id, payload) => {
                const next = await api.updateInvestment(id, {
                  ...payload,
                  monthKey: activeMonth.monthKey,
                });
                setDb(next);
                showToast('Inversión actualizada');
              }}
              onRecordInvestmentEvent={async (id, payload) => {
                const next = await api.recordInvestmentEvent(id, payload);
                setDb(next);
                const msgByKind = {
                  return_payout: payload.creditToLedger
                    ? 'Ganancia registrada y sumada al Libro Diario'
                    : 'Ganancia registrada',
                  capital_withdraw: payload.creditToLedger
                    ? 'Retiro acreditado en el Libro Diario'
                    : 'Retiro registrado',
                  loss_writeoff: 'Pérdida registrada',
                  valuation_sync: 'Valor actual actualizado',
                  product_sale: payload.creditToLedger
                    ? `Venta registrada y acreditada en ${payload.saleCurrency || currencyCode}`
                    : 'Venta de producto registrada',
                  product_restock: payload.creditToLedger
                    ? `Stock reabastecido y compra descontada en ${payload.saleCurrency || currencyCode}`
                    : 'Nuevo lote sumado al stock disponible',
                  product_shrinkage: 'Merma descontada del stock',
                };
                showToast(msgByKind[payload.kind]);
              }}
              onDeleteInvestmentEvent={async (id, eventId) => {
                const next = await api.deleteInvestmentEvent(id, eventId);
                setDb(next);
                showToast('Movimiento de cartera revertido');
              }}
              onDeleteInvestment={async (id) => {
                const next = await api.deleteInvestment(id);
                setDb(next);
                showToast('Inversión removida / archivada');
              }}
              onQuickContribute={async (inv, amount, paymentMethod) => {
                const dateForContribution = getTodayDateString().startsWith(activeMonth.monthKey)
                  ? getTodayDateString()
                  : `${activeMonth.monthKey}-01`;
                const next = await api.addEntry(activeMonth.monthKey, {
                  date: dateForContribution,
                  type: 'expense',
                  amount,
                  paymentMethod,
                  concept: `Aporte a inversión: ${inv.name}`,
                  division: 'inversiones',
                  investmentId: inv.id,
                  pillar: 'patrimonio',
                });
                setDb(next);
                showToast(
                  `Aporte registrado en ${inv.name} (${
                    paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'
                  })`
                );
              }}
            />
          )}

          {activeTab === 'goals' && (
            <SavingsGoalsTab
              monthKey={activeMonth.monthKey}
              currencyCode={currencyCode}
              currencySymbol={currencySymbol}
              goals={activeWorkspace.savingsGoals || []}
              budgetRuleAnalytics={budgetRuleAnalytics || undefined}
              onNavigateEnvelopeRule={() => handleNavigateTab('envelopes')}
              onCreateGoal={async (payload) => {
                const next = await api.createSavingsGoal({
                  ...payload,
                  monthKey: activeMonth.monthKey,
                });
                setDb(next);
                showToast('Alcancía creada');
              }}
              onUpdateGoal={async (id, payload) => {
                const next = await api.updateSavingsGoal(id, payload);
                setDb(next);
                showToast('Alcancía actualizada');
              }}
              onRecordGoalEvent={async (id, payload) => {
                const next = await api.recordSavingsGoalEvent(id, payload);
                setDb(next);
                showToast(
                  payload.kind === 'deposit'
                    ? 'Aporte guardado en la alcancía'
                    : 'Retiro de alcancía registrado'
                );
              }}
              onDeleteGoalEvent={async (id, eventId) => {
                const next = await api.deleteSavingsGoalEvent(id, eventId);
                setDb(next);
                showToast('Movimiento de alcancía revertido');
              }}
              onDeleteGoal={async (id) => {
                const next = await api.deleteSavingsGoal(id);
                setDb(next);
                showToast('Alcancía eliminada / archivada');
              }}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsTab
              workspace={activeWorkspace}
              month={activeMonth}
              summary={summary}
              customHogarCategories={customHogarCategories}
              exchangeRates={db.exchangeControl?.rates || {}}
              budgetRuleConfig={db.profile.budgetRule}
            />
          )}

          {activeTab === 'exchange' && (
            <CurrencyExchangeTab
              db={db}
              activeMonthKey={activeMonth.monthKey}
              onUpdateRate={async (payload) => {
                const next = await api.updateExchangeRate(payload);
                setDb(next);
                showToast(`Tasa de ${payload.currencyCode} guardada en CUP`);
              }}
              onExecuteExchange={async (payload) => {
                const next = await api.executeCurrencyExchange(payload);
                setDb(next);
                showToast(
                  payload.applyToLedgers
                    ? `Cambio aplicado: -${payload.fromAmount} ${payload.fromCurrency} → +${payload.toAmount} ${payload.toCurrency}`
                    : 'Conversión registrada en tu bitácora local'
                );
              }}
              onSwitchToCurrencyLedger={(code) => {
                handleSelectCurrency(code);
                setActiveTab('ledger');
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryTab
              db={db}
              activeWorkspace={activeWorkspace}
              desktopInfo={desktopInfo}
              onSelectMonth={async (mk, targetCurr) => {
                setSelectedDayFilter(null);
                if (targetCurr && targetCurr !== currencyCode) {
                  const switched = await api.selectCurrency(targetCurr);
                  setDb(switched);
                }
                await handleSelectMonth(mk);
                setActiveTab('ledger');
              }}
              onLoadDemo={async () => {
                try {
                  const next = await api.loadDemo();
                  setDb(next);
                  setActiveMonthKey(getCurrentMonthKey());
                  setSelectedDayFilter(null);
                  setActiveTab('ledger');
                  showToast('Demo de 1 solo uso cargada');
                } catch (err: unknown) {
                  alert(err instanceof Error ? err.message : 'La Demo ya fue utilizada.');
                }
              }}
              onExitDemoReset={async () => {
                try {
                  const next = await api.resetDatabase();
                  setDb(next);
                  setActiveMonthKey(getCurrentMonthKey());
                  setSelectedDayFilter(null);
                  setActiveTab('ledger');
                  showToast(
                    'Demo limpiada. Tu libreta real está lista y protegida contra borrado.'
                  );
                } catch (err: unknown) {
                  alert(err instanceof Error ? err.message : 'El reinicio no está disponible.');
                }
              }}
              onImportBackup={async (backup) => {
                const next = await api.importBackup(backup);
                setDb(next);
                showToast('Respaldo restaurado correctamente');
              }}
              onOpenDesktopFolder={async () => {
                await api.openDataFolder();
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AdjustBalanceModal
        isOpen={isAdjustOpen}
        onClose={() => setIsAdjustOpen(false)}
        currentEfectivo={summary.currentEfectivoBalance}
        currentTransferencia={summary.currentTransferenciaBalance}
        defaultChannel={adjustDefaultChannel}
        currencySymbol={currencySymbol}
        currencyCode={currencyCode}
        monthLabel={formatMonthLabel(activeMonth.monthKey)}
        onConfirm={async (payload) => {
          const next = await api.adjustGeneralBalance(activeMonth.monthKey, payload);
          setDb(next);
          showToast(
            `Saldo en ${
              payload.paymentMethod === 'transferencia' ? 'Transferencia' : 'Efectivo'
            } actualizado`
          );
        }}
      />

      <WelcomeGuide
        isOpen={isWelcomeGuideOpen}
        activeTab={activeTab}
        onNavigateTab={handleNavigateTab}
        onOpenNavigation={openGuideNavigation}
        onCloseNavigation={closeGuideNavigation}
        onOpenSalarySettings={openGuideSalarySettings}
        onCloseSalarySettings={closeGuideSalarySettings}
        onDismiss={handleDismissWelcomeGuide}
      />

      <SalaryQuickModal
        isOpen={isSalaryModalOpen}
        onClose={() => setIsSalaryModalOpen(false)}
        db={db}
        monthLabel={formatMonthLabel(activeMonth.monthKey)}
        suppressAutoFocus={isWelcomeGuideOpen}
        onSave={async (payload) => {
          let next = await api.updateProfile({
            ledgerName: payload.ledgerName,
            currencyCode: payload.currencyCode,
            enabledCurrencies: payload.enabledCurrencies,
            currentSalaryEfectivo: payload.currentSalaryEfectivo,
            currentSalaryTransferencia: payload.currentSalaryTransferencia,
            hasManutencionesDefault: payload.hasManutencionesDefault,
            syncMonthKey: payload.applyToCurrentMonth ? activeMonth.monthKey : undefined,
          });
          const ws = getActiveWorkspace(next);
          if (!ws.months[activeMonth.monthKey]) {
            next = await api.ensureMonth(activeMonth.monthKey);
          }
          setDb(next);
          showToast(`Configuración y salario (${payload.currencyCode}) actualizados`);
        }}
      />

      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};
