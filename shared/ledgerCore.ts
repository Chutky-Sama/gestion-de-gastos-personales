import {
  DEFAULT_BUDGET_RULE_CONFIG,
  DEFAULT_EXPECTED_ROI_PCT,
  DEFAULT_RISK_DRAWDOWN_PCT,
  computeAllTimeInvestmentTotals,
  computeFixedBillsStatus,
  computeMonthSummary,
  convertCurrencyAmount,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayDateString,
  hasRealUserData,
  inferDefaultLiquidityByCategory,
  inferDefaultRiskByCategory,
  normalizeBudgetRuleConfig,
  resolveMonthOpeningSplits,
  round2,
} from './calculations';
import { findCurrencyOption } from './currencies';
import { HogarCategoryDef } from './hogarCategories';
import {
  AppDatabase,
  AppThemeId,
  BudgetRuleConfig,
  CurrencyLedgerWorkspace,
  DebtDefinition,
  DebtEventKind,
  DebtEventRecord,
  DebtInterestMode,
  DebtKind,
  DebtPriority,
  EntryType,
  ExchangeControlState,
  FixedBillTemplate,
  HistoricalEvent,
  InvestmentCategory,
  InvestmentDefinition,
  InvestmentEventKind,
  InvestmentEventRecord,
  InvestmentLiquidity,
  InvestmentMode,
  InvestmentProductItem,
  InvestmentRiskLevel,
  KakeiboPillar,
  LedgerEntry,
  ManualCurrencyRate,
  MonthAllocations,
  MonthRecord,
  MonthReflection,
  PaymentCollectionMode,
  PaymentMethod,
  QuickExpensePreset,
  SavingsGoal,
  SavingsGoalColor,
  SavingsGoalEvent,
  SavingsGoalEventKind,
  TransferDirection,
} from './types';

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}-${Math.random().toString(16).slice(2)}`;
}

export function createEmptyMonthCore(
  monthKey: string,
  salaryEfectivo: number,
  salaryTransferencia: number,
  hasManutenciones: boolean,
  templateMonth?: MonthRecord
): MonthRecord {
  const now = new Date().toISOString();
  const salEf = round2(Math.max(0, salaryEfectivo || 0));
  const salTr = round2(Math.max(0, salaryTransferencia || 0));
  return {
    monthKey,
    salary: round2(salEf + salTr),
    salaryEfectivo: salEf,
    salaryTransferencia: salTr,
    carryover: 0,
    carryoverEfectivo: 0,
    carryoverTransferencia: 0,
    autoCarryover: true,
    hasManutenciones: templateMonth ? templateMonth.hasManutenciones : hasManutenciones,
    allocations: {
      hogar: templateMonth ? templateMonth.allocations.hogar : 0,
      deudas: templateMonth ? templateMonth.allocations.deudas : 0,
      manutenciones: templateMonth ? templateMonth.allocations.manutenciones : 0,
      hogarItems: templateMonth
        ? templateMonth.allocations.hogarItems.map((i) => ({ ...i, id: generateId() }))
        : [],
      deudasItems: templateMonth
        ? templateMonth.allocations.deudasItems.map((i) => ({ ...i, id: generateId() }))
        : [],
      manutencionesItems: templateMonth
        ? templateMonth.allocations.manutencionesItems.map((i) => ({ ...i, id: generateId() }))
        : [],
      investmentTargets: templateMonth ? { ...templateMonth.allocations.investmentTargets } : {},
      customEnvelopes: templateMonth
        ? templateMonth.allocations.customEnvelopes.map((c) => ({ ...c }))
        : [],
    },
    reflection: {
      howMuchCanISave: '',
      improvementPlan: '',
      closingNotes: '',
      mood: '',
    },
    entries: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyCurrencyWorkspace(code: string): CurrencyLedgerWorkspace {
  const opt = findCurrencyOption(code);
  const currentMonth = getCurrentMonthKey();
  return {
    currencyCode: opt.code,
    currencySymbol: opt.symbol,
    currentSalary: 0,
    currentSalaryEfectivo: 0,
    currentSalaryTransferencia: 0,
    hasManutencionesDefault: false,
    investments: [],
    debts: [],
    fixedBills: [],
    savingsGoals: [],
    months: {
      [currentMonth]: createEmptyMonthCore(currentMonth, 0, 0, false),
    },
  };
}

export function createInitialExchangeControl(nowIso?: string): ExchangeControlState {
  const now = nowIso || new Date().toISOString();
  const makeEmptyRate = (code: string): ManualCurrencyRate => ({
    currencyCode: code,
    rateEfectivo: 0,
    rateTransferencia: 0,
    useSeparateChannels: false,
    updatedAt: now,
  });

  return {
    baseCurrency: 'CUP',
    rates: {
      USD: makeEmptyRate('USD'),
      MLC: makeEmptyRate('MLC'),
      EUR: makeEmptyRate('EUR'),
    },
    rateHistory: [],
    operations: [],
  };
}

export function createInitialDatabaseCore(opts?: {
  demoUsed?: boolean;
  demoResetUsed?: boolean;
}): AppDatabase {
  const now = new Date().toISOString();
  const currentMonth = getCurrentMonthKey();

  const cupWs = createEmptyCurrencyWorkspace('CUP');
  const usdWs = createEmptyCurrencyWorkspace('USD');

  const db: AppDatabase = {
    version: 2,
    firstUseDate: now,
    lastUpdatedAt: now,
    demoUsed: Boolean(opts?.demoUsed),
    isDemoActive: false,
    demoResetUsed: Boolean(opts?.demoResetUsed),
    profile: {
      ledgerName: 'Control de Gastos',
      currencyCode: 'CUP',
      currencySymbol: cupWs.currencySymbol,
      enabledCurrencies: ['CUP', 'USD'],
      currentSalary: 0,
      currentSalaryEfectivo: 0,
      currentSalaryTransferencia: 0,
      hasManutencionesDefault: false,
      themeId: 'neon',
      budgetRule: normalizeBudgetRuleConfig(),
      welcomeGuideSeen: false,
    },
    investments: cupWs.investments,
    debts: cupWs.debts,
    months: cupWs.months,
    currencyWorkspaces: {
      CUP: cupWs,
      USD: usdWs,
    },
    exchangeControl: createInitialExchangeControl(now),
    historyLog: [
      {
        id: generateId(),
        timestamp: now,
        monthKey: currentMonth,
        currencyCode: 'CUP',
        eventType: 'first_day',
        title: 'Día 1 · Inicio de tu Libreta Personal',
        detail:
          'Registro permanente activado en paralelo para Efectivo y Transferencia (CUP y USD listos).',
      },
    ],
  };

  return syncActiveWorkspaceMirrors(db);
}

function syncAutomaticMonthCarryovers(workspace: CurrencyLedgerWorkspace): void {
  const monthKeys = Object.keys(workspace.months).sort();
  if (monthKeys.length < 2) return;

  const allTimeInvestmentTotals = computeAllTimeInvestmentTotals(
    workspace.months,
    workspace.investments
  );

  for (let index = 1; index < monthKeys.length; index += 1) {
    const previousMonth = workspace.months[monthKeys[index - 1]];
    const month = workspace.months[monthKeys[index]];
    if (!previousMonth || !month || month.autoCarryover === false) continue;

    const previousSummary = computeMonthSummary(
      previousMonth,
      workspace.investments,
      allTimeInvestmentTotals
    );
    const cash = round2(previousSummary.currentEfectivoBalance);
    const transfer = round2(previousSummary.currentTransferenciaBalance);
    const changed =
      Math.abs((Number(month.carryoverEfectivo) || 0) - cash) > 0.009 ||
      Math.abs((Number(month.carryoverTransferencia) || 0) - transfer) > 0.009 ||
      Math.abs((Number(month.carryover) || 0) - round2(cash + transfer)) > 0.009;

    month.carryoverEfectivo = cash;
    month.carryoverTransferencia = transfer;
    month.carryover = round2(cash + transfer);
    if (changed) month.updatedAt = new Date().toISOString();
  }
}

export function syncActiveWorkspaceMirrors(db: AppDatabase): AppDatabase {
  const activeCode = db.profile.currencyCode || 'CUP';
  if (!db.currencyWorkspaces[activeCode]) {
    db.currencyWorkspaces[activeCode] = createEmptyCurrencyWorkspace(activeCode);
  }
  const ws = db.currencyWorkspaces[activeCode];

  const currentMonth = getCurrentMonthKey();
  if (!ws.months[currentMonth]) {
    const sortedKeys = Object.keys(ws.months).sort();
    const prevTemplate =
      sortedKeys.length > 0 ? ws.months[sortedKeys[sortedKeys.length - 1]] : undefined;
    ws.months[currentMonth] = createEmptyMonthCore(
      currentMonth,
      ws.currentSalaryEfectivo,
      ws.currentSalaryTransferencia,
      ws.hasManutencionesDefault,
      prevTemplate
    );
  }

  for (const currencyWorkspace of Object.values(db.currencyWorkspaces)) {
    syncAutomaticMonthCarryovers(currencyWorkspace);
  }

  db.profile.currencySymbol = ws.currencySymbol;
  db.profile.currentSalaryEfectivo = round2(ws.currentSalaryEfectivo || 0);
  db.profile.currentSalaryTransferencia = round2(ws.currentSalaryTransferencia || 0);
  db.profile.currentSalary = round2(
    db.profile.currentSalaryEfectivo + db.profile.currentSalaryTransferencia
  );
  ws.currentSalary = db.profile.currentSalary;
  db.profile.hasManutencionesDefault = ws.hasManutencionesDefault;

  if (!Array.isArray(ws.debts)) {
    ws.debts = [];
  }
  if (!Array.isArray(ws.fixedBills)) {
    ws.fixedBills = [];
  }
  if (!Array.isArray(ws.savingsGoals)) {
    ws.savingsGoals = [];
  }
  if (!Array.isArray(ws.quickPresets)) {
    ws.quickPresets = [];
  }
  db.investments = ws.investments;
  db.debts = ws.debts;
  db.fixedBills = ws.fixedBills;
  db.savingsGoals = ws.savingsGoals;
  db.quickPresets = ws.quickPresets;
  db.months = ws.months;
  return db;
}

function normalizeMonthRecord(m: MonthRecord): MonthRecord {
  const splits = resolveMonthOpeningSplits(m);
  m.salaryEfectivo = splits.salaryEfectivo;
  m.salaryTransferencia = splits.salaryTransferencia;
  m.salary = splits.salaryTotal;
  m.carryoverEfectivo = splits.carryoverEfectivo;
  m.carryoverTransferencia = splits.carryoverTransferencia;
  m.carryover = splits.carryoverTotal;
  m.autoCarryover = typeof m.autoCarryover === 'boolean' ? m.autoCarryover : true;

  if (!Array.isArray(m.entries)) m.entries = [];
  m.entries = m.entries.map((e) => ({
    ...e,
    paymentMethod: e.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo',
  }));
  return m;
}

export function normalizeDatabaseCore(raw: Partial<AppDatabase>): AppDatabase {
  const now = new Date().toISOString();
  const db = raw as AppDatabase;

  if (!db.firstUseDate) db.firstUseDate = now;
  if (typeof db.demoUsed !== 'boolean') db.demoUsed = false;
  if (typeof db.isDemoActive !== 'boolean') db.isDemoActive = false;
  if (typeof db.demoResetUsed !== 'boolean') db.demoResetUsed = false;
  if (!Array.isArray(db.historyLog)) db.historyLog = [];

  if (!db.profile) {
    db.profile = {
      ledgerName: 'Control de Gastos',
      currencyCode: 'CUP',
      currencySymbol: '$',
      enabledCurrencies: ['CUP', 'USD'],
      currentSalary: 0,
      currentSalaryEfectivo: 0,
      currentSalaryTransferencia: 0,
      hasManutencionesDefault: false,
    };
  }

  if (!Array.isArray(db.profile.customHogarCategories)) {
    db.profile.customHogarCategories = [];
  }
  if (!db.profile.themeId) {
    db.profile.themeId = 'neon';
  }
  db.profile.budgetRule = normalizeBudgetRuleConfig(db.profile.budgetRule);

  if (!Array.isArray(db.profile.enabledCurrencies) || db.profile.enabledCurrencies.length === 0) {
    const initialCodes = ['CUP', 'USD'];
    if (db.profile.currencyCode && !initialCodes.includes(db.profile.currencyCode)) {
      initialCodes.unshift(db.profile.currencyCode);
    }
    db.profile.enabledCurrencies = initialCodes;
  }

  // Migrate v1 database into currencyWorkspaces if needed
  if (!db.currencyWorkspaces || typeof db.currencyWorkspaces !== 'object') {
    db.currencyWorkspaces = {};
    const legacyCode = db.profile.currencyCode || 'USD';
    const opt = findCurrencyOption(legacyCode);
    const legacySalEf =
      db.profile.currentSalaryEfectivo !== undefined
        ? Number(db.profile.currentSalaryEfectivo) || 0
        : Number(db.profile.currentSalary) || 0;
    const legacySalTr = Number(db.profile.currentSalaryTransferencia) || 0;

    const migratedMonths: Record<string, MonthRecord> = {};
    if (db.months && typeof db.months === 'object') {
      for (const [mk, mRec] of Object.entries(db.months)) {
        migratedMonths[mk] = normalizeMonthRecord(mRec);
      }
    }

    const hasLegacyContent =
      legacySalEf + legacySalTr > 0 ||
      (Array.isArray(db.investments) && db.investments.length > 0) ||
      Object.values(migratedMonths).some((m) => m.salary > 0 || m.entries.length > 0);

    db.currencyWorkspaces[legacyCode] = {
      currencyCode: legacyCode,
      currencySymbol: db.profile.currencySymbol || opt.symbol,
      currentSalary: round2(legacySalEf + legacySalTr),
      currentSalaryEfectivo: round2(legacySalEf),
      currentSalaryTransferencia: round2(legacySalTr),
      hasManutencionesDefault: Boolean(db.profile.hasManutencionesDefault),
      investments: Array.isArray(db.investments) ? db.investments : [],
      debts: Array.isArray(db.debts) ? db.debts : [],
      months: migratedMonths,
    };

    if (!hasLegacyContent) {
      db.profile.currencyCode = 'CUP';
    }
  }

  // Ensure enabled currencies exist in currencyWorkspaces and all workspaces have arrays initialized
  for (const code of Array.from(
    new Set([...db.profile.enabledCurrencies, ...Object.keys(db.currencyWorkspaces)])
  )) {
    if (!db.currencyWorkspaces[code]) {
      db.currencyWorkspaces[code] = createEmptyCurrencyWorkspace(code);
    } else {
      const ws = db.currencyWorkspaces[code];
      const opt = findCurrencyOption(code);
      if (!ws.currencySymbol) ws.currencySymbol = opt.symbol;
      if (!Array.isArray(ws.investments)) ws.investments = [];
      if (!Array.isArray(ws.debts)) ws.debts = [];
      if (!Array.isArray(ws.fixedBills)) ws.fixedBills = [];
      if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];
      if (!ws.months || typeof ws.months !== 'object') ws.months = {};
      for (const mk of Object.keys(ws.months)) {
        ws.months[mk] = normalizeMonthRecord(ws.months[mk]);
      }
    }
  }

  if (!db.profile.enabledCurrencies.includes(db.profile.currencyCode)) {
    db.profile.currencyCode = db.profile.enabledCurrencies[0] || 'CUP';
  }

  // Normalize 100% offline ExchangeControlState (Base CUP)
  if (!db.exchangeControl || typeof db.exchangeControl !== 'object') {
    db.exchangeControl = createInitialExchangeControl(now);
  } else {
    db.exchangeControl.baseCurrency = 'CUP';
    if (!db.exchangeControl.rates || typeof db.exchangeControl.rates !== 'object') {
      db.exchangeControl.rates = {};
    }
    if (!Array.isArray(db.exchangeControl.rateHistory)) {
      db.exchangeControl.rateHistory = [];
    }
    if (!Array.isArray(db.exchangeControl.operations)) {
      db.exchangeControl.operations = [];
    }

    const defaultBoardCodes = Array.from(
      new Set([
        'USD',
        'MLC',
        'EUR',
        ...db.profile.enabledCurrencies.filter((c) => c !== 'CUP'),
        ...Object.keys(db.exchangeControl.rates),
      ])
    ).filter((c) => c && c !== 'CUP');

    for (const code of defaultBoardCodes) {
      const existing = db.exchangeControl.rates[code];
      if (!existing) {
        db.exchangeControl.rates[code] = {
          currencyCode: code,
          rateEfectivo: 0,
          rateTransferencia: 0,
          useSeparateChannels: false,
          updatedAt: now,
        };
      } else {
        const ef = round2(Math.max(0, Number(existing.rateEfectivo) || 0));
        const useSep = Boolean(existing.useSeparateChannels);
        const tr = useSep
          ? round2(Math.max(0, Number(existing.rateTransferencia) || 0))
          : ef;
        db.exchangeControl.rates[code] = {
          currencyCode: code,
          rateEfectivo: ef,
          rateTransferencia: tr,
          useSeparateChannels: useSep,
          updatedAt: existing.updatedAt || now,
          note: existing.note,
        };
      }
    }
  }

  db.version = 2;
  syncActiveWorkspaceMirrors(db);

  const existingUserData = hasRealUserData(db);
  if (typeof db.profile.welcomeGuideSeen !== 'boolean') {
    // Do not surprise established users with onboarding after upgrading their existing ledger.
    db.profile.welcomeGuideSeen = existingUserData;
  }

  // Lock demoUsed automatically if real user data already exists
  if (!db.isDemoActive && existingUserData) {
    db.demoUsed = true;
  }

  return db;
}

export function appendHistoryCore(
  db: AppDatabase,
  event: Omit<HistoricalEvent, 'id' | 'timestamp'>
): void {
  db.historyLog.unshift({
    id: generateId(),
    timestamp: new Date().toISOString(),
    ...event,
  });
  if (db.historyLog.length > 1000) {
    db.historyLog = db.historyLog.slice(0, 1000);
  }
}

function lockDemoIfRealMutation(db: AppDatabase): void {
  if (!db.isDemoActive) {
    db.demoUsed = true;
  }
}

export function canStartDemo(db: AppDatabase): boolean {
  return !db.demoUsed && !db.isDemoActive && !hasRealUserData(db);
}

export function canExitDemoReset(db: AppDatabase): boolean {
  return db.isDemoActive === true && db.demoResetUsed === false;
}

export function getActiveWorkspace(db: AppDatabase): CurrencyLedgerWorkspace {
  const code = db.profile?.currencyCode || 'CUP';
  if (db.currencyWorkspaces && db.currencyWorkspaces[code]) {
    return db.currencyWorkspaces[code];
  }
  const first = Object.values(db.currencyWorkspaces || {})[0];
  return first || createEmptyCurrencyWorkspace(code);
}

export function applySelectCurrency(db: AppDatabase, currencyCode: string): AppDatabase {
  const opt = findCurrencyOption(currencyCode);
  if (!db.profile.enabledCurrencies.includes(opt.code)) {
    db.profile.enabledCurrencies.push(opt.code);
  }
  if (!db.currencyWorkspaces[opt.code]) {
    db.currencyWorkspaces[opt.code] = createEmptyCurrencyWorkspace(opt.code);
  }
  db.profile.currencyCode = opt.code;
  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateEnabledCurrencies(
  db: AppDatabase,
  codes: string[],
  activeCode?: string
): AppDatabase {
  const clean = Array.from(new Set(codes.filter(Boolean)));
  if (clean.length === 0) clean.push('CUP');

  db.profile.enabledCurrencies = clean;
  for (const c of clean) {
    if (!db.currencyWorkspaces[c]) {
      db.currencyWorkspaces[c] = createEmptyCurrencyWorkspace(c);
    }
  }
  if (activeCode && clean.includes(activeCode)) {
    db.profile.currencyCode = activeCode;
  } else if (!clean.includes(db.profile.currencyCode)) {
    db.profile.currencyCode = clean[0];
  }
  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateProfile(
  db: AppDatabase,
  payload: {
    ledgerName?: string;
    currencyCode?: string;
    enabledCurrencies?: string[];
    currentSalaryEfectivo?: number;
    currentSalaryTransferencia?: number;
    currentSalary?: number;
    hasManutencionesDefault?: boolean;
    customHogarCategories?: HogarCategoryDef[];
    themeId?: AppThemeId;
    budgetRule?: Partial<BudgetRuleConfig>;
    welcomeGuideSeen?: boolean;
    syncMonthKey?: string;
  }
): AppDatabase {
  if (payload.themeId) {
    db.profile.themeId = payload.themeId;
  }
  if (typeof payload.welcomeGuideSeen === 'boolean') {
    db.profile.welcomeGuideSeen = payload.welcomeGuideSeen;
  }
  if (payload.budgetRule && typeof payload.budgetRule === 'object') {
    db.profile.budgetRule = normalizeBudgetRuleConfig({
      ...(db.profile.budgetRule || DEFAULT_BUDGET_RULE_CONFIG),
      ...payload.budgetRule,
    });
  }

  // If only preferences were updated, avoid triggering salary/demo mutations.
  const nonPreferenceKeys = Object.keys(payload).filter(
    (k) =>
      k !== 'themeId' &&
      k !== 'budgetRule' &&
      k !== 'welcomeGuideSeen' &&
      payload[k as keyof typeof payload] !== undefined
  );
  if (nonPreferenceKeys.length === 0) {
    return syncActiveWorkspaceMirrors(db);
  }

  if (Array.isArray(payload.customHogarCategories)) {
    db.profile.customHogarCategories = payload.customHogarCategories;
    lockDemoIfRealMutation(db);
  }

  if (Array.isArray(payload.enabledCurrencies) && payload.enabledCurrencies.length > 0) {
    applyUpdateEnabledCurrencies(db, payload.enabledCurrencies, payload.currencyCode);
  } else if (payload.currencyCode) {
    applySelectCurrency(db, payload.currencyCode);
  }

  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const prevTotal = round2(ws.currentSalaryEfectivo + ws.currentSalaryTransferencia);

  if (typeof payload.ledgerName === 'string' && payload.ledgerName.trim()) {
    db.profile.ledgerName = payload.ledgerName.trim();
  }

  if (typeof payload.hasManutencionesDefault === 'boolean') {
    ws.hasManutencionesDefault = payload.hasManutencionesDefault;
  }

  if (
    payload.currentSalaryEfectivo !== undefined ||
    payload.currentSalaryTransferencia !== undefined
  ) {
    ws.currentSalaryEfectivo = round2(Math.max(0, Number(payload.currentSalaryEfectivo) || 0));
    ws.currentSalaryTransferencia = round2(
      Math.max(0, Number(payload.currentSalaryTransferencia) || 0)
    );
    ws.currentSalary = round2(ws.currentSalaryEfectivo + ws.currentSalaryTransferencia);
  } else if (typeof payload.currentSalary === 'number' && payload.currentSalary >= 0) {
    ws.currentSalaryEfectivo = round2(payload.currentSalary);
    ws.currentSalaryTransferencia = 0;
    ws.currentSalary = round2(payload.currentSalary);
  }

  const newTotal = ws.currentSalary;
  if (newTotal > 0) {
    lockDemoIfRealMutation(db);
  }

  if (Math.abs(newTotal - prevTotal) > 0.009) {
    appendHistoryCore(db, {
      monthKey: payload.syncMonthKey,
      currencyCode: ws.currencyCode,
      eventType: 'salary_updated',
      title: `Salario (${ws.currencyCode}) fijado en ${ws.currencySymbol}${newTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}`,
      detail: `Efectivo: ${ws.currencySymbol}${ws.currentSalaryEfectivo.toFixed(2)} · Transferencia: ${ws.currencySymbol}${ws.currentSalaryTransferencia.toFixed(2)}`,
      amount: newTotal,
    });
  }

  if (payload.syncMonthKey && ws.months[payload.syncMonthKey]) {
    const m = ws.months[payload.syncMonthKey];
    m.salaryEfectivo = ws.currentSalaryEfectivo;
    m.salaryTransferencia = ws.currentSalaryTransferencia;
    m.salary = ws.currentSalary;
    if (typeof payload.hasManutencionesDefault === 'boolean') {
      m.hasManutenciones = payload.hasManutencionesDefault;
    }
    m.updatedAt = new Date().toISOString();
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyEnsureMonth(
  db: AppDatabase,
  monthKey: string,
  bringCarryoverFrom?: string
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];

  if (!ws.months[monthKey]) {
    const sortedKeys = Object.keys(ws.months)
      .filter((k) => k < monthKey)
      .sort();
    const fallbackKeys = Object.keys(ws.months).sort();
    const templateKey =
      sortedKeys.length > 0
        ? sortedKeys[sortedKeys.length - 1]
        : fallbackKeys[fallbackKeys.length - 1];
    const templateMonth = templateKey ? ws.months[templateKey] : undefined;

    const newMonth = createEmptyMonthCore(
      monthKey,
      ws.currentSalaryEfectivo,
      ws.currentSalaryTransferencia,
      ws.hasManutencionesDefault,
      templateMonth
    );

    if (bringCarryoverFrom && ws.months[bringCarryoverFrom]) {
      const allTimeInv = computeAllTimeInvestmentTotals(ws.months, ws.investments);
      const prevSummary = computeMonthSummary(
        ws.months[bringCarryoverFrom],
        ws.investments,
        allTimeInv
      );
      newMonth.carryoverEfectivo = round2(prevSummary.currentEfectivoBalance);
      newMonth.carryoverTransferencia = round2(prevSummary.currentTransferenciaBalance);
      newMonth.carryover = round2(
        newMonth.carryoverEfectivo + newMonth.carryoverTransferencia
      );
    }

    ws.months[monthKey] = newMonth;
    appendHistoryCore(db, {
      monthKey,
      currencyCode: ws.currencyCode,
      eventType: 'month_opened',
      title: `Apertura (${ws.currencyCode}): ${formatMonthLabel(monthKey)}`,
      detail: `Efectivo base: ${ws.currencySymbol}${newMonth.salaryEfectivo.toFixed(2)} · Transf. base: ${ws.currencySymbol}${newMonth.salaryTransferencia.toFixed(2)}`,
      amount: newMonth.salary,
    });
  } else if (bringCarryoverFrom && ws.months[bringCarryoverFrom]) {
    const allTimeInv = computeAllTimeInvestmentTotals(ws.months, ws.investments);
    const prevSummary = computeMonthSummary(
      ws.months[bringCarryoverFrom],
      ws.investments,
      allTimeInv
    );
    const m = ws.months[monthKey];
    m.carryoverEfectivo = round2(prevSummary.currentEfectivoBalance);
    m.carryoverTransferencia = round2(prevSummary.currentTransferenciaBalance);
    m.carryover = round2(m.carryoverEfectivo + m.carryoverTransferencia);
    m.updatedAt = new Date().toISOString();
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateMonthPlan(
  db: AppDatabase,
  monthKey: string,
  payload: {
    salary?: number;
    salaryEfectivo?: number;
    salaryTransferencia?: number;
    carryover?: number;
    carryoverEfectivo?: number;
    carryoverTransferencia?: number;
    autoCarryover?: boolean;
    hasManutenciones?: boolean;
    allocations?: MonthAllocations;
    reflection?: Partial<MonthReflection>;
    alsoUpdateCurrentSalary?: boolean;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const month = ws.months[monthKey];
  if (!month) throw new Error('El mes solicitado no existe.');

  lockDemoIfRealMutation(db);

  if (payload.salaryEfectivo !== undefined || payload.salaryTransferencia !== undefined) {
    month.salaryEfectivo = round2(
      Math.max(0, Number(payload.salaryEfectivo ?? month.salaryEfectivo) || 0)
    );
    month.salaryTransferencia = round2(
      Math.max(0, Number(payload.salaryTransferencia ?? month.salaryTransferencia) || 0)
    );
    month.salary = round2(month.salaryEfectivo + month.salaryTransferencia);
  } else if (typeof payload.salary === 'number' && payload.salary >= 0) {
    month.salaryEfectivo = round2(payload.salary);
    month.salaryTransferencia = 0;
    month.salary = round2(payload.salary);
  }

  if (payload.alsoUpdateCurrentSalary) {
    const prev = ws.currentSalary;
    ws.currentSalaryEfectivo = month.salaryEfectivo;
    ws.currentSalaryTransferencia = month.salaryTransferencia;
    ws.currentSalary = month.salary;
    if (Math.abs(prev - month.salary) > 0.009) {
      appendHistoryCore(db, {
        monthKey,
        currencyCode: ws.currencyCode,
        eventType: 'salary_updated',
        title: `Salario actual (${ws.currencyCode}) actualizado a ${ws.currencySymbol}${month.salary.toFixed(2)}`,
        detail: `Efectivo: ${ws.currencySymbol}${month.salaryEfectivo.toFixed(2)} · Transferencia: ${ws.currencySymbol}${month.salaryTransferencia.toFixed(2)}`,
        amount: month.salary,
      });
    }
  }

  if (typeof payload.autoCarryover === 'boolean') {
    month.autoCarryover = payload.autoCarryover;
  }

  if (payload.carryoverEfectivo !== undefined || payload.carryoverTransferencia !== undefined) {
    month.carryoverEfectivo = round2(
      Number(payload.carryoverEfectivo ?? month.carryoverEfectivo) || 0
    );
    month.carryoverTransferencia = round2(
      Number(payload.carryoverTransferencia ?? month.carryoverTransferencia) || 0
    );
    month.carryover = round2(month.carryoverEfectivo + month.carryoverTransferencia);
  } else if (typeof payload.carryover === 'number') {
    month.carryoverEfectivo = round2(payload.carryover);
    month.carryoverTransferencia = 0;
    month.carryover = round2(payload.carryover);
  }

  if (typeof payload.hasManutenciones === 'boolean') {
    month.hasManutenciones = payload.hasManutenciones;
    ws.hasManutencionesDefault = payload.hasManutenciones;
  }

  if (payload.allocations) {
    month.allocations = {
      hogar: round2(Number(payload.allocations.hogar) || 0),
      deudas: round2(Number(payload.allocations.deudas) || 0),
      manutenciones: round2(Number(payload.allocations.manutenciones) || 0),
      hogarItems: Array.isArray(payload.allocations.hogarItems)
        ? payload.allocations.hogarItems
        : month.allocations.hogarItems,
      deudasItems: Array.isArray(payload.allocations.deudasItems)
        ? payload.allocations.deudasItems
        : month.allocations.deudasItems,
      manutencionesItems: Array.isArray(payload.allocations.manutencionesItems)
        ? payload.allocations.manutencionesItems
        : month.allocations.manutencionesItems,
      investmentTargets:
        payload.allocations.investmentTargets &&
        typeof payload.allocations.investmentTargets === 'object'
          ? payload.allocations.investmentTargets
          : month.allocations.investmentTargets,
      customEnvelopes: Array.isArray(payload.allocations.customEnvelopes)
        ? payload.allocations.customEnvelopes
        : month.allocations.customEnvelopes,
    };
  }

  if (payload.reflection) {
    month.reflection = { ...month.reflection, ...payload.reflection };
  }

  month.updatedAt = new Date().toISOString();
  return syncActiveWorkspaceMirrors(db);
}

export function applyAddEntry(
  db: AppDatabase,
  monthKey: string,
  payload: {
    date: string;
    type: EntryType;
    amount: number;
    paymentMethod?: PaymentMethod;
    transferDirection?: TransferDirection;
    transferFee?: number;
    transferFeePercent?: number;
    concept: string;
    division: string;
    hogarCategoryId?: string;
    investmentId?: string;
    debtId?: string;
    pillar?: KakeiboPillar;
    note?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!ws.months[monthKey]) {
    ws.months[monthKey] = createEmptyMonthCore(
      monthKey,
      ws.currentSalaryEfectivo,
      ws.currentSalaryTransferencia,
      ws.hasManutencionesDefault
    );
  }
  const month = ws.months[monthKey];

  const numericAmount = round2(Math.abs(Number(payload.amount) || 0));
  if (numericAmount <= 0) throw new Error('El monto debe ser mayor que cero.');

  lockDemoIfRealMutation(db);

  const method: PaymentMethod =
    payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
  const isTraspaso = payload.type === 'channel_transfer';

  const resolvedFeePct =
    isTraspaso && payload.transferFeePercent !== undefined
      ? round2(Math.max(0, Number(payload.transferFeePercent) || 0))
      : undefined;
  const resolvedFeeAmt = isTraspaso
    ? payload.transferFee !== undefined
      ? round2(Math.max(0, Number(payload.transferFee) || 0))
      : resolvedFeePct !== undefined
      ? round2((numericAmount * resolvedFeePct) / 100)
      : 0
    : undefined;

  const targetDivision = payload.division || (isTraspaso ? 'bolsillo' : 'general');

  const entry: LedgerEntry = {
    id: generateId(),
    monthKey,
    date:
      typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
        ? payload.date
        : getTodayDateString(),
    createdAt: new Date().toISOString(),
    type: payload.type || 'expense',
    amount: numericAmount,
    paymentMethod: isTraspaso
      ? payload.transferDirection === 'cash_to_transf'
        ? 'efectivo'
        : 'transferencia'
      : method,
    transferDirection: isTraspaso ? payload.transferDirection || 'transf_to_cash' : undefined,
    transferFee: resolvedFeeAmt,
    transferFeePercent: resolvedFeePct,
    concept: (payload.concept || '').trim() || 'Movimiento sin título',
    division: targetDivision,
    hogarCategoryId: targetDivision === 'hogar' ? payload.hogarCategoryId : undefined,
    investmentId: targetDivision === 'inversiones' ? payload.investmentId : undefined,
    debtId:
      targetDivision === 'deudas' || payload.debtId
        ? payload.debtId || undefined
        : undefined,
    pillar:
      payload.pillar ||
      (isTraspaso
        ? 'traspaso'
        : payload.type === 'income'
        ? 'ingreso'
        : payload.type === 'adjustment_up' || payload.type === 'adjustment_down'
        ? 'ajuste'
        : targetDivision === 'inversiones' || targetDivision === 'deudas'
        ? 'patrimonio'
        : 'supervivencia'),
    note: payload.note?.trim() || undefined,
  };

  month.entries.push(entry);
  month.updatedAt = new Date().toISOString();

  if (entry.type === 'expense' && entry.division === 'inversiones' && entry.investmentId) {
    const targetInv = ws.investments.find((i) => i.id === entry.investmentId);
    if (targetInv && targetInv.currentEstimatedValue !== undefined) {
      targetInv.currentEstimatedValue = round2(
        Math.max(0, Number(targetInv.currentEstimatedValue) || 0) + numericAmount
      );
    }
  }

  if (isTraspaso) {
    const dirLabel =
      entry.transferDirection === 'cash_to_transf'
        ? 'Efectivo → Transferencia'
        : 'Transferencia → Efectivo';
    const feeDesc = entry.transferFee
      ? ` · Comisión${entry.transferFeePercent ? ` (${entry.transferFeePercent}%)` : ''}: ${ws.currencySymbol}${entry.transferFee.toFixed(2)}`
      : '';
    appendHistoryCore(db, {
      monthKey,
      currencyCode: ws.currencyCode,
      eventType: 'channel_transfer',
      title: `Cambio ${dirLabel} (${ws.currencySymbol}${numericAmount.toFixed(2)})`,
      detail: `${entry.concept}${feeDesc}`,
      amount: numericAmount,
    });
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateEntry(
  db: AppDatabase,
  monthKey: string,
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
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const month = ws.months[monthKey];
  if (!month) throw new Error('Mes no encontrado.');

  const idx = month.entries.findIndex((e) => e.id === entryId);
  if (idx === -1) throw new Error('Registro no encontrado.');

  lockDemoIfRealMutation(db);

  const existing = month.entries[idx];
  const numericAmount =
    payload.amount !== undefined ? round2(Math.abs(Number(payload.amount) || 0)) : existing.amount;
  if (numericAmount <= 0) throw new Error('El monto debe ser mayor que cero.');

  const nextDivision = payload.division ?? existing.division;
  const nextType = payload.type ?? existing.type;

  month.entries[idx] = {
    ...existing,
    date:
      typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
        ? payload.date
        : existing.date,
    type: nextType,
    amount: numericAmount,
    paymentMethod: payload.paymentMethod ?? existing.paymentMethod,
    transferDirection: payload.transferDirection ?? existing.transferDirection,
    transferFee:
      payload.transferFee !== undefined
        ? round2(Math.max(0, Number(payload.transferFee) || 0))
        : existing.transferFee,
    transferFeePercent:
      payload.transferFeePercent !== undefined
        ? round2(Math.max(0, Number(payload.transferFeePercent) || 0))
        : existing.transferFeePercent,
    concept: payload.concept?.trim() || existing.concept,
    division: nextDivision,
    hogarCategoryId:
      nextDivision === 'hogar'
        ? payload.hogarCategoryId !== undefined
          ? payload.hogarCategoryId || undefined
          : existing.hogarCategoryId
        : undefined,
    investmentId: nextDivision === 'inversiones' ? payload.investmentId ?? existing.investmentId : undefined,
    debtId:
      nextDivision === 'deudas'
        ? payload.debtId !== undefined
          ? payload.debtId || undefined
          : existing.debtId
        : undefined,
    pillar: payload.pillar ?? existing.pillar,
    note: typeof payload.note === 'string' ? payload.note.trim() || undefined : existing.note,
  };

  month.updatedAt = new Date().toISOString();
  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteEntry(db: AppDatabase, monthKey: string, entryId: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const month = ws.months[monthKey];
  if (!month) throw new Error('Mes no encontrado.');

  lockDemoIfRealMutation(db);

  const removed = month.entries.find((e) => e.id === entryId);
  month.entries = month.entries.filter((e) => e.id !== entryId);
  month.updatedAt = new Date().toISOString();

  if (
    removed &&
    removed.type === 'expense' &&
    removed.division === 'inversiones' &&
    removed.investmentId
  ) {
    const targetInv = ws.investments.find((i) => i.id === removed.investmentId);
    if (targetInv && targetInv.currentEstimatedValue !== undefined) {
      targetInv.currentEstimatedValue = round2(
        Math.max(0, (Number(targetInv.currentEstimatedValue) || 0) - removed.amount)
      );
    }
  }

  // If this ledger entry was linked to an investment event or debt event, remove that linked event cleanly
  for (const inv of ws.investments || []) {
    if (Array.isArray(inv.events) && inv.events.some((ev) => ev.linkedEntryId === entryId)) {
      inv.events = inv.events.filter((ev) => ev.linkedEntryId !== entryId);
    }
  }
  for (const debt of ws.debts || []) {
    if (Array.isArray(debt.events) && debt.events.some((ev) => ev.linkedEntryId === entryId)) {
      debt.events = debt.events.filter((ev) => ev.linkedEntryId !== entryId);
    }
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyAdjustBalance(
  db: AppDatabase,
  monthKey: string,
  payload: {
    mode: 'delta' | 'target';
    paymentMethod?: PaymentMethod;
    delta?: number;
    targetBalance?: number;
    reason?: string;
    date?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!ws.months[monthKey]) {
    ws.months[monthKey] = createEmptyMonthCore(
      monthKey,
      ws.currentSalaryEfectivo,
      ws.currentSalaryTransferencia,
      ws.hasManutencionesDefault
    );
  }
  const month = ws.months[monthKey];

  lockDemoIfRealMutation(db);

  const method: PaymentMethod =
    payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
  const methodLabel = method === 'transferencia' ? 'Transferencia' : 'Efectivo';

  const allTimeInv = computeAllTimeInvestmentTotals(ws.months, ws.investments);
  const summary = computeMonthSummary(month, ws.investments, allTimeInv);
  const currentChannelBalance =
    method === 'transferencia'
      ? summary.currentTransferenciaBalance
      : summary.currentEfectivoBalance;

  let signedDiff = 0;
  if (payload.mode === 'target') {
    const desired = round2(Number(payload.targetBalance) || 0);
    signedDiff = round2(desired - currentChannelBalance);
  } else {
    signedDiff = round2(Number(payload.delta) || 0);
  }

  if (Math.abs(signedDiff) < 0.01) {
    return syncActiveWorkspaceMirrors(db);
  }

  const isUp = signedDiff > 0;
  const magnitude = round2(Math.abs(signedDiff));
  const entryConcept =
    payload.reason?.trim() ||
    (payload.mode === 'target'
      ? `Arqueo en ${methodLabel} (${isUp ? '+' : '-'}${ws.currencySymbol}${magnitude.toFixed(2)})`
      : isUp
      ? `Incremento directo en ${methodLabel}`
      : `Reducción directa en ${methodLabel}`);

  month.entries.push({
    id: generateId(),
    monthKey,
    date:
      typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
        ? payload.date
        : getTodayDateString(),
    createdAt: new Date().toISOString(),
    type: isUp ? 'adjustment_up' : 'adjustment_down',
    amount: magnitude,
    paymentMethod: method,
    concept: entryConcept,
    division: 'general',
    pillar: 'ajuste',
    note:
      payload.mode === 'target'
        ? `Cuadre de ${methodLabel}: ${ws.currencySymbol}${currentChannelBalance.toFixed(2)} → ${ws.currencySymbol}${(currentChannelBalance + signedDiff).toFixed(2)}`
        : undefined,
  });

  month.updatedAt = new Date().toISOString();

  appendHistoryCore(db, {
    monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'balance_adjusted',
    title: `${isUp ? 'Aumento' : 'Disminución'} en ${methodLabel} (${isUp ? '+' : '-'}${ws.currencySymbol}${magnitude.toFixed(2)} ${ws.currencyCode})`,
    detail: `${formatMonthLabel(monthKey)} · ${entryConcept}`,
    amount: signedDiff,
  });

  return syncActiveWorkspaceMirrors(db);
}

function sanitizeProductItems(
  rawProducts: Partial<InvestmentProductItem>[] | undefined,
  fallbackCurrency: string
): InvestmentProductItem[] {
  if (!Array.isArray(rawProducts)) return [];
  const nowIso = new Date().toISOString();
  return rawProducts
    .filter((p) => p && typeof p.name === 'string' && p.name.trim().length > 0)
    .map((p) => {
      const cleanPrices: Record<string, number> = {};
      if (p.salePricesByCurrency && typeof p.salePricesByCurrency === 'object') {
        for (const [curr, val] of Object.entries(p.salePricesByCurrency)) {
          const num = round2(Math.max(0, Number(val) || 0));
          if (num > 0) cleanPrices[curr.toUpperCase()] = num;
        }
      }
      const cleanTransferPrices: Record<string, number> = {};
      if (
        p.transferSalePricesByCurrency &&
        typeof p.transferSalePricesByCurrency === 'object'
      ) {
        for (const [curr, val] of Object.entries(p.transferSalePricesByCurrency)) {
          const num = round2(Math.max(0, Number(val) || 0));
          if (num > 0) cleanTransferPrices[curr.toUpperCase()] = num;
        }
      }
      const trSurcharge =
        p.transferSurchargePercent !== undefined && Number(p.transferSurchargePercent) > 0
          ? round2(Math.max(0, Number(p.transferSurchargePercent) || 0))
          : undefined;
      return {
        id: typeof p.id === 'string' && p.id.trim() ? p.id.trim() : generateId(),
        name: p.name!.trim(),
        purchaseCurrency: (p.purchaseCurrency || fallbackCurrency || 'CUP').toUpperCase(),
        quantityBought: round2(Math.max(0, Number(p.quantityBought) || 0)),
        unitLabel: p.unitLabel?.trim() || 'uds',
        unitPurchaseCost: round2(Math.max(0, Number(p.unitPurchaseCost) || 0)),
        extraCost: round2(Math.max(0, Number(p.extraCost) || 0)),
        salePricesByCurrency: cleanPrices,
        transferSalePricesByCurrency:
          Object.keys(cleanTransferPrices).length > 0 ? cleanTransferPrices : undefined,
        transferSurchargePercent: trSurcharge,
        notes: p.notes?.trim() || undefined,
        createdAt: p.createdAt || nowIso,
      };
    });
}

function ensureCurrencyWorkspaceMonth(
  db: AppDatabase,
  currencyCode: string,
  monthKey: string
): CurrencyLedgerWorkspace {
  const code = (currencyCode || 'CUP').toUpperCase();
  if (!db.currencyWorkspaces[code]) {
    db.currencyWorkspaces[code] = createEmptyCurrencyWorkspace(code);
  }
  if (!db.profile.enabledCurrencies.includes(code)) {
    db.profile.enabledCurrencies.push(code);
  }
  const targetWs = db.currencyWorkspaces[code];
  if (!targetWs.months[monthKey]) {
    const sortedKeys = Object.keys(targetWs.months).sort();
    const prevTemplate =
      sortedKeys.length > 0 ? targetWs.months[sortedKeys[sortedKeys.length - 1]] : undefined;
    targetWs.months[monthKey] = createEmptyMonthCore(
      monthKey,
      targetWs.currentSalaryEfectivo,
      targetWs.currentSalaryTransferencia,
      targetWs.hasManutencionesDefault,
      prevTemplate
    );
  }
  return targetWs;
}

export function applyCreateInvestment(
  db: AppDatabase,
  payload: {
    name: string;
    category: InvestmentCategory;
    monthlyTarget: number;
    platform?: string;
    notes?: string;
    investmentMode?: InvestmentMode;
    products?: Partial<InvestmentProductItem>[];
    deductInitialPurchaseFromLedger?: boolean;
    purchasePaymentMethod?: PaymentMethod;
    riskLevel?: InvestmentRiskLevel;
    liquidity?: InvestmentLiquidity;
    expectedRoiPercent?: number;
    maxAcceptableLossPercent?: number;
    monthKey?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!payload.name?.trim()) throw new Error('El nombre de la inversión es obligatorio.');

  lockDemoIfRealMutation(db);

  const nowIso = new Date().toISOString();
  const cat = payload.category || 'otro';
  const mode: InvestmentMode =
    payload.investmentMode === 'merchandise' ||
    (Array.isArray(payload.products) && payload.products.length > 0)
      ? 'merchandise'
      : 'general';
  const cleanProducts =
    mode === 'merchandise'
      ? sanitizeProductItems(payload.products, ws.currencyCode)
      : undefined;

  const riskLevel = payload.riskLevel || inferDefaultRiskByCategory(cat);
  const liquidity = payload.liquidity || inferDefaultLiquidityByCategory(cat);
  const expectedRoiPercent =
    payload.expectedRoiPercent !== undefined
      ? round2(Math.max(0, Number(payload.expectedRoiPercent) || 0))
      : DEFAULT_EXPECTED_ROI_PCT[riskLevel];
  const maxAcceptableLossPercent =
    payload.maxAcceptableLossPercent !== undefined
      ? round2(Math.max(0, Number(payload.maxAcceptableLossPercent) || 0))
      : DEFAULT_RISK_DRAWDOWN_PCT[riskLevel];

  const target = round2(Math.max(0, Number(payload.monthlyTarget) || 0));
  const inv: InvestmentDefinition = {
    id: generateId(),
    name: payload.name.trim(),
    category: cat,
    monthlyTarget: target,
    platform: payload.platform?.trim() || undefined,
    notes: payload.notes?.trim() || undefined,
    active: true,
    createdAt: nowIso,
    investmentMode: mode,
    products: cleanProducts,
    riskLevel,
    liquidity,
    expectedRoiPercent,
    maxAcceptableLossPercent,
    events: [],
  };

  ws.investments.push(inv);
  const targetMk = payload.monthKey || getCurrentMonthKey();
  if (ws.months[targetMk]) {
    ws.months[targetMk].allocations.investmentTargets[inv.id] = target;
    ws.months[targetMk].updatedAt = nowIso;
  }

  // Optional: deduct initial product purchase cost in each product's chosen purchaseCurrency
  if (
    payload.deductInitialPurchaseFromLedger &&
    cleanProducts &&
    cleanProducts.length > 0
  ) {
    const method: PaymentMethod =
      payload.purchasePaymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
    const dateStr = getTodayDateString().startsWith(targetMk)
      ? getTodayDateString()
      : `${targetMk}-01`;

    const groupedByCurr: Record<string, { total: number; names: string[] }> = {};
    for (const p of cleanProducts) {
      const batchCost = round2(p.quantityBought * p.unitPurchaseCost + (p.extraCost || 0));
      if (batchCost <= 0) continue;
      if (!groupedByCurr[p.purchaseCurrency]) {
        groupedByCurr[p.purchaseCurrency] = { total: 0, names: [] };
      }
      groupedByCurr[p.purchaseCurrency].total = round2(
        groupedByCurr[p.purchaseCurrency].total + batchCost
      );
      groupedByCurr[p.purchaseCurrency].names.push(`${p.quantityBought} ${p.unitLabel || 'uds'} ${p.name}`);
    }

    for (const [pCurr, info] of Object.entries(groupedByCurr)) {
      const pWs = ensureCurrencyWorkspaceMonth(db, pCurr, targetMk);
      const sameWs = pCurr === ws.currencyCode;
      pWs.months[targetMk].entries.push({
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'expense',
        amount: info.total,
        paymentMethod: method,
        concept: `Compra: ${info.names.join(', ')} (${inv.name})`,
        division: sameWs ? 'inversiones' : 'general',
        investmentId: sameWs ? inv.id : undefined,
        pillar: 'patrimonio',
      });
      pWs.months[targetMk].updatedAt = nowIso;
    }
  }

  appendHistoryCore(db, {
    monthKey: payload.monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'investment_created',
    title: `Nueva inversión (${ws.currencyCode}): ${inv.name}`,
    detail:
      mode === 'merchandise' && cleanProducts && cleanProducts.length > 0
        ? `Compra-venta con ${cleanProducts.length} producto(s)`
        : `Meta mensual: ${ws.currencySymbol}${target.toFixed(2)}`,
    amount: target,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateInvestment(
  db: AppDatabase,
  id: string,
  payload: {
    name?: string;
    category?: InvestmentCategory;
    monthlyTarget?: number;
    platform?: string;
    notes?: string;
    investmentMode?: InvestmentMode;
    products?: Partial<InvestmentProductItem>[];
    riskLevel?: InvestmentRiskLevel;
    liquidity?: InvestmentLiquidity;
    expectedRoiPercent?: number;
    maxAcceptableLossPercent?: number;
    currentEstimatedValue?: number | null;
    active?: boolean;
    monthKey?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const inv = ws.investments.find((i) => i.id === id);
  if (!inv) throw new Error('Inversión no encontrada.');

  lockDemoIfRealMutation(db);

  if (typeof payload.name === 'string' && payload.name.trim()) inv.name = payload.name.trim();
  if (payload.category) inv.category = payload.category;
  if (payload.investmentMode) inv.investmentMode = payload.investmentMode;
  if (payload.products !== undefined) {
    inv.products = sanitizeProductItems(payload.products, ws.currencyCode);
    if (inv.products.length > 0) inv.investmentMode = 'merchandise';
  }
  if (payload.monthlyTarget !== undefined) {
    inv.monthlyTarget = round2(Math.max(0, Number(payload.monthlyTarget) || 0));
    if (payload.monthKey && ws.months[payload.monthKey]) {
      ws.months[payload.monthKey].allocations.investmentTargets[inv.id] = inv.active
        ? inv.monthlyTarget
        : 0;
      ws.months[payload.monthKey].updatedAt = new Date().toISOString();
    }
  }
  if (payload.platform !== undefined) inv.platform = payload.platform.trim() || undefined;
  if (payload.notes !== undefined) inv.notes = payload.notes.trim() || undefined;
  if (payload.riskLevel) inv.riskLevel = payload.riskLevel;
  if (payload.liquidity) inv.liquidity = payload.liquidity;
  if (payload.expectedRoiPercent !== undefined) {
    inv.expectedRoiPercent = round2(Math.max(0, Number(payload.expectedRoiPercent) || 0));
  }
  if (payload.maxAcceptableLossPercent !== undefined) {
    inv.maxAcceptableLossPercent = round2(
      Math.max(0, Number(payload.maxAcceptableLossPercent) || 0)
    );
  }
  if (payload.currentEstimatedValue !== undefined) {
    if (payload.currentEstimatedValue === null) {
      delete inv.currentEstimatedValue;
    } else {
      inv.currentEstimatedValue = round2(Math.max(0, Number(payload.currentEstimatedValue) || 0));
    }
  }
  if (typeof payload.active === 'boolean') {
    inv.active = payload.active;
    if (payload.monthKey && ws.months[payload.monthKey] && !payload.active) {
      delete ws.months[payload.monthKey].allocations.investmentTargets[inv.id];
    }
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyRecordInvestmentEvent(
  db: AppDatabase,
  id: string,
  payload: {
    kind: InvestmentEventKind;
    amount: number;
    date?: string;
    monthKey?: string;
    paymentMethod?: PaymentMethod;
    paymentCollectionMode?: PaymentCollectionMode;
    efectivoPortionInSaleCurrency?: number;
    transferenciaPortionInSaleCurrency?: number;
    creditToLedger?: boolean;
    productId?: string;
    unitsCount?: number;
    saleCurrency?: string;
    unitPriceInSaleCurrency?: number;
    amountInSaleCurrency?: number;
    exchangeRateUsed?: number;
    restockCurrency?: string;
    restockTotalLotCost?: number;
    restockUnitCost?: number;
    restockExtraCost?: number;
    updatedSalePricesByCurrency?: Record<string, number>;
    updatedTransferSalePricesByCurrency?: Record<string, number>;
    note?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const inv = ws.investments.find((i) => i.id === id);
  if (!inv) throw new Error('Inversión no encontrada.');

  const nowIso = new Date().toISOString();
  const dateStr =
    typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateString();
  const targetMk = payload.monthKey || dateStr.slice(0, 7) || getCurrentMonthKey();

  const collectionMode: PaymentCollectionMode =
    payload.paymentCollectionMode === 'split'
      ? 'split'
      : payload.paymentCollectionMode === 'transferencia' ||
          payload.paymentMethod === 'transferencia'
        ? 'transferencia'
        : 'efectivo';

  const method: PaymentMethod =
    collectionMode === 'transferencia' ? 'transferencia' : 'efectivo';

  const unitsCount =
    payload.unitsCount !== undefined ? round2(Math.max(0, Number(payload.unitsCount) || 0)) : undefined;

  if (payload.kind === 'product_shrinkage') {
    if (!payload.productId || !unitsCount || unitsCount <= 0) {
      throw new Error('Indica el producto y la cantidad de unidades de merma.');
    }
  }
  if (payload.kind === 'product_restock') {
    if (!payload.productId || !unitsCount || unitsCount <= 0) {
      throw new Error('Indica el producto y la cantidad nueva comprada.');
    }
  }

  let saleCurr = (payload.saleCurrency || ws.currencyCode).toUpperCase();
  let amountInSaleCurr = round2(
    Math.max(0, Number(payload.amountInSaleCurrency ?? payload.amount) || 0)
  );
  let portfolioAmt = round2(Math.max(0, Number(payload.amount) || 0));
  let usedRate: number | undefined = payload.exchangeRateUsed;

  const prodObj = payload.productId
    ? (inv.products || []).find((p) => p.id === payload.productId)
    : undefined;

  let prevQuantityBought: number | undefined;
  let prevUnitPurchaseCost: number | undefined;
  let prevExtraCost: number | undefined;
  let prevSalePricesByCurrency: Record<string, number> | undefined;
  let prevTransferSalePricesByCurrency: Record<string, number> | undefined;
  let restockUnitCostClean: number | undefined;
  let restockExtraCostClean: number | undefined;
  let restockPaidCurrency: string | undefined;
  let restockTotalInPaidCurrency: number | undefined;

  if (payload.kind === 'product_restock') {
    if (!prodObj) throw new Error('Producto no encontrado en esta inversión.');
    const baseProdCurr = (prodObj.purchaseCurrency || ws.currencyCode).toUpperCase();
    restockPaidCurrency = (payload.restockCurrency || baseProdCurr).toUpperCase();

    // Support both per-unit cost and variable bulk/lot total cost!
    const rawExtraInPaidCurr = round2(Math.max(0, Number(payload.restockExtraCost) || 0));
    let rawMerchCostInPaidCurr = 0;
    if (payload.restockTotalLotCost !== undefined && Number(payload.restockTotalLotCost) >= 0) {
      rawMerchCostInPaidCurr = round2(Math.max(0, Number(payload.restockTotalLotCost) || 0));
    } else {
      const uInPaid = Math.max(
        0,
        Number(
          payload.restockUnitCost !== undefined
            ? payload.restockUnitCost
            : prodObj.unitPurchaseCost
        ) || 0
      );
      rawMerchCostInPaidCurr = round2((unitsCount || 0) * uInPaid);
    }

    restockTotalInPaidCurrency = round2(rawMerchCostInPaidCurr + rawExtraInPaidCurr);
    saleCurr = restockPaidCurrency;
    amountInSaleCurr = restockTotalInPaidCurrency;

    // Convert merchandise cost & extra cost into prodObj.purchaseCurrency if bought in a different currency
    const convMerchToProdBase = convertCurrencyAmount(
      rawMerchCostInPaidCurr,
      restockPaidCurrency,
      baseProdCurr,
      db.exchangeControl?.rates || {},
      method
    );
    const convExtraToProdBase = convertCurrencyAmount(
      rawExtraInPaidCurr,
      restockPaidCurrency,
      baseProdCurr,
      db.exchangeControl?.rates || {},
      method
    );

    restockUnitCostClean =
      unitsCount && unitsCount > 0
        ? Number((convMerchToProdBase.converted / unitsCount).toFixed(4))
        : 0;
    restockExtraCostClean = convExtraToProdBase.converted;

    // Convert total paid into portfolio currency
    const convToPortfolio = convertCurrencyAmount(
      restockTotalInPaidCurrency,
      restockPaidCurrency,
      ws.currencyCode,
      db.exchangeControl?.rates || {},
      method
    );
    portfolioAmt = convToPortfolio.converted;
    usedRate = convToPortfolio.effectiveRate;
  } else if (payload.kind === 'product_sale') {
    if (!payload.productId || !unitsCount || unitsCount <= 0) {
      throw new Error('Indica el producto y cuántas unidades vendiste.');
    }
    if (payload.unitPriceInSaleCurrency !== undefined && amountInSaleCurr <= 0) {
      amountInSaleCurr = round2(unitsCount * Math.max(0, Number(payload.unitPriceInSaleCurrency) || 0));
    }
    if (collectionMode === 'split') {
      const splitEf = round2(Math.max(0, Number(payload.efectivoPortionInSaleCurrency) || 0));
      const splitTr = round2(
        Math.max(0, Number(payload.transferenciaPortionInSaleCurrency) || 0)
      );
      if (splitEf + splitTr > 0) {
        amountInSaleCurr = round2(splitEf + splitTr);
      }
    }
    if (amountInSaleCurr <= 0) {
      throw new Error('El monto de venta debe ser mayor que cero.');
    }

    if (saleCurr === ws.currencyCode) {
      portfolioAmt = amountInSaleCurr;
      usedRate = 1;
    } else if (usedRate !== undefined && Number(usedRate) > 0) {
      if (saleCurr === 'CUP' && ws.currencyCode !== 'CUP') {
        portfolioAmt = round2(amountInSaleCurr / Number(usedRate));
      } else if (ws.currencyCode === 'CUP' && saleCurr !== 'CUP') {
        portfolioAmt = round2(amountInSaleCurr * Number(usedRate));
      } else {
        const conv = convertCurrencyAmount(
          amountInSaleCurr,
          saleCurr,
          ws.currencyCode,
          db.exchangeControl?.rates || {},
          method
        );
        portfolioAmt = conv.converted;
        usedRate = conv.effectiveRate;
      }
    } else if (collectionMode === 'split') {
      const efP = round2(Math.max(0, Number(payload.efectivoPortionInSaleCurrency) || 0));
      const trP = round2(Math.max(0, Number(payload.transferenciaPortionInSaleCurrency) || 0));
      const cEf = convertCurrencyAmount(
        efP,
        saleCurr,
        ws.currencyCode,
        db.exchangeControl?.rates || {},
        'efectivo'
      );
      const cTr = convertCurrencyAmount(
        trP,
        saleCurr,
        ws.currencyCode,
        db.exchangeControl?.rates || {},
        'transferencia'
      );
      portfolioAmt = round2(cEf.converted + cTr.converted);
      usedRate = cTr.effectiveRate || cEf.effectiveRate;
    } else {
      const conv = convertCurrencyAmount(
        amountInSaleCurr,
        saleCurr,
        ws.currencyCode,
        db.exchangeControl?.rates || {},
        method
      );
      portfolioAmt = conv.converted;
      usedRate = conv.effectiveRate;
    }
  } else if (
    payload.kind !== 'valuation_sync' &&
    payload.kind !== 'product_shrinkage' &&
    portfolioAmt <= 0
  ) {
    throw new Error('El monto debe ser mayor que cero.');
  }

  lockDemoIfRealMutation(db);

  if (!Array.isArray(inv.events)) {
    inv.events = [];
  }

  // Resolve split cash & transfer portions in sale/restock currency
  let efPortionSaleCurr: number | undefined;
  let trPortionSaleCurr: number | undefined;
  if (payload.kind === 'product_sale' || payload.kind === 'product_restock') {
    if (collectionMode === 'split') {
      const rawEf = round2(Math.max(0, Number(payload.efectivoPortionInSaleCurrency) || 0));
      const rawTr = round2(
        Math.max(0, Number(payload.transferenciaPortionInSaleCurrency) || 0)
      );
      if (rawEf + rawTr > 0) {
        efPortionSaleCurr = rawEf;
        trPortionSaleCurr = rawTr;
      } else {
        efPortionSaleCurr = amountInSaleCurr;
        trPortionSaleCurr = 0;
      }
    } else if (collectionMode === 'transferencia') {
      efPortionSaleCurr = 0;
      trPortionSaleCurr = amountInSaleCurr;
    } else {
      efPortionSaleCurr = amountInSaleCurr;
      trPortionSaleCurr = 0;
    }
  }

  // Apply stock, weighted unit cost, and optional sale price updates for product_restock
  if (payload.kind === 'product_restock' && prodObj && unitsCount) {
    prevQuantityBought = prodObj.quantityBought;
    prevUnitPurchaseCost = prodObj.unitPurchaseCost;
    prevExtraCost = prodObj.extraCost || 0;

    const oldQty = Math.max(0, Number(prodObj.quantityBought) || 0);
    const oldUnit = Math.max(0, Number(prodObj.unitPurchaseCost) || 0);
    const newQty = round2(oldQty + unitsCount);
    const combinedUnitCostTotal = oldQty * oldUnit + unitsCount * (restockUnitCostClean || 0);
    prodObj.quantityBought = newQty;
    prodObj.unitPurchaseCost =
      newQty > 0
        ? Number((combinedUnitCostTotal / newQty).toFixed(4))
        : restockUnitCostClean || 0;
    prodObj.extraCost = round2((prodObj.extraCost || 0) + (restockExtraCostClean || 0));

    if (
      payload.updatedSalePricesByCurrency &&
      typeof payload.updatedSalePricesByCurrency === 'object'
    ) {
      prevSalePricesByCurrency = { ...(prodObj.salePricesByCurrency || {}) };
      const nextPrices: Record<string, number> = { ...(prodObj.salePricesByCurrency || {}) };
      for (const [cKey, val] of Object.entries(payload.updatedSalePricesByCurrency)) {
        const cleanVal = round2(Math.max(0, Number(val) || 0));
        if (cleanVal > 0) nextPrices[cKey.toUpperCase()] = cleanVal;
      }
      prodObj.salePricesByCurrency = nextPrices;
    }
    if (
      payload.updatedTransferSalePricesByCurrency &&
      typeof payload.updatedTransferSalePricesByCurrency === 'object'
    ) {
      prevTransferSalePricesByCurrency = {
        ...(prodObj.transferSalePricesByCurrency || {}),
      };
      const nextTrPrices: Record<string, number> = {
        ...(prodObj.transferSalePricesByCurrency || {}),
      };
      for (const [cKey, val] of Object.entries(payload.updatedTransferSalePricesByCurrency)) {
        const cleanVal = round2(Math.max(0, Number(val) || 0));
        if (cleanVal > 0) nextTrPrices[cKey.toUpperCase()] = cleanVal;
      }
      prodObj.transferSalePricesByCurrency = nextTrPrices;
    }
  }

  let linkedEntryId: string | undefined;
  let linkedSplitEntryId: string | undefined;
  let linkedMonthKey: string | undefined;
  let linkedCurrencyCode: string | undefined;

  if (
    (payload.kind === 'return_payout' ||
      payload.kind === 'capital_withdraw' ||
      payload.kind === 'product_sale') &&
    payload.creditToLedger
  ) {
    const destCurrency = payload.kind === 'product_sale' ? saleCurr : ws.currencyCode;
    const destAmount = payload.kind === 'product_sale' ? amountInSaleCurr : portfolioAmt;
    const destWs = ensureCurrencyWorkspaceMonth(db, destCurrency, targetMk);

    const conceptText =
      payload.kind === 'product_sale'
        ? `Venta: ${unitsCount} ${prodObj?.unitLabel || 'uds'} ${prodObj?.name || inv.name}${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`
        : payload.kind === 'return_payout'
          ? `Ganancia: ${inv.name}${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`
          : `Retiro de capital: ${inv.name}${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`;

    if (
      payload.kind === 'product_sale' &&
      collectionMode === 'split' &&
      (efPortionSaleCurr || 0) > 0 &&
      (trPortionSaleCurr || 0) > 0
    ) {
      const splitGrp = generateId();
      const efEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'income',
        amount: efPortionSaleCurr!,
        paymentMethod: 'efectivo',
        concept: `${conceptText} (Parte Efectivo)`,
        division: 'general',
        investmentId: destCurrency === ws.currencyCode ? inv.id : undefined,
        splitGroupId: splitGrp,
        pillar: 'ingreso',
        note: payload.note?.trim() || undefined,
      };
      const trEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'income',
        amount: trPortionSaleCurr!,
        paymentMethod: 'transferencia',
        concept: `${conceptText} (Parte Transf.)`,
        division: 'general',
        investmentId: destCurrency === ws.currencyCode ? inv.id : undefined,
        splitGroupId: splitGrp,
        pillar: 'ingreso',
        note: payload.note?.trim() || undefined,
      };
      destWs.months[targetMk].entries.push(efEntry, trEntry);
      destWs.months[targetMk].updatedAt = nowIso;
      linkedEntryId = efEntry.id;
      linkedSplitEntryId = trEntry.id;
      linkedMonthKey = targetMk;
      linkedCurrencyCode = destCurrency;
    } else {
      const singleMethod: PaymentMethod =
        collectionMode === 'split'
          ? (trPortionSaleCurr || 0) > 0
            ? 'transferencia'
            : 'efectivo'
          : method;
      const ledgerEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'income',
        amount: destAmount,
        paymentMethod: singleMethod,
        concept: conceptText,
        division: 'general',
        investmentId: destCurrency === ws.currencyCode ? inv.id : undefined,
        pillar: 'ingreso',
        note: payload.note?.trim() || undefined,
      };
      destWs.months[targetMk].entries.push(ledgerEntry);
      destWs.months[targetMk].updatedAt = nowIso;
      linkedEntryId = ledgerEntry.id;
      linkedMonthKey = targetMk;
      linkedCurrencyCode = destCurrency;
    }
  } else if (
    payload.kind === 'product_restock' &&
    payload.creditToLedger &&
    amountInSaleCurr > 0
  ) {
    const destCurrency = saleCurr;
    const destWs = ensureCurrencyWorkspaceMonth(db, destCurrency, targetMk);
    const sameWs = destCurrency === ws.currencyCode;
    const baseConcept = `Reabastecimiento (${inv.name}): +${unitsCount} ${prodObj?.unitLabel || 'uds'} ${prodObj?.name || ''}`;

    if (
      collectionMode === 'split' &&
      (efPortionSaleCurr || 0) > 0 &&
      (trPortionSaleCurr || 0) > 0
    ) {
      const splitGrp = generateId();
      const efEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'expense',
        amount: efPortionSaleCurr!,
        paymentMethod: 'efectivo',
        concept: `${baseConcept} (Parte Efectivo)`,
        division: sameWs ? 'inversiones' : 'general',
        investmentId: sameWs ? inv.id : undefined,
        splitGroupId: splitGrp,
        pillar: 'patrimonio',
        note: payload.note?.trim() || undefined,
      };
      const trEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'expense',
        amount: trPortionSaleCurr!,
        paymentMethod: 'transferencia',
        concept: `${baseConcept} (Parte Transf.)`,
        division: sameWs ? 'inversiones' : 'general',
        investmentId: sameWs ? inv.id : undefined,
        splitGroupId: splitGrp,
        pillar: 'patrimonio',
        note: payload.note?.trim() || undefined,
      };
      destWs.months[targetMk].entries.push(efEntry, trEntry);
      destWs.months[targetMk].updatedAt = nowIso;
      linkedEntryId = efEntry.id;
      linkedSplitEntryId = trEntry.id;
      linkedMonthKey = targetMk;
      linkedCurrencyCode = destCurrency;
    } else {
      const singleMethod: PaymentMethod =
        collectionMode === 'split'
          ? (trPortionSaleCurr || 0) > 0
            ? 'transferencia'
            : 'efectivo'
          : method;
      const ledgerEntry: LedgerEntry = {
        id: generateId(),
        monthKey: targetMk,
        date: dateStr,
        createdAt: nowIso,
        type: 'expense',
        amount: amountInSaleCurr,
        paymentMethod: singleMethod,
        concept: baseConcept,
        division: sameWs ? 'inversiones' : 'general',
        investmentId: sameWs ? inv.id : undefined,
        pillar: 'patrimonio',
        note: payload.note?.trim() || undefined,
      };
      destWs.months[targetMk].entries.push(ledgerEntry);
      destWs.months[targetMk].updatedAt = nowIso;
      linkedEntryId = ledgerEntry.id;
      linkedMonthKey = targetMk;
      linkedCurrencyCode = destCurrency;
    }
  }

  if (payload.kind === 'valuation_sync') {
    inv.currentEstimatedValue = portfolioAmt;
  } else if (
    (payload.kind === 'capital_withdraw' || payload.kind === 'loss_writeoff') &&
    inv.currentEstimatedValue !== undefined
  ) {
    inv.currentEstimatedValue = round2(Math.max(0, inv.currentEstimatedValue - portfolioAmt));
  }

  const evRec: InvestmentEventRecord = {
    id: generateId(),
    date: dateStr,
    createdAt: nowIso,
    kind: payload.kind,
    amount: portfolioAmt,
    paymentMethod:
      payload.kind === 'return_payout' ||
      payload.kind === 'capital_withdraw' ||
      payload.kind === 'product_sale' ||
      payload.kind === 'product_restock'
        ? method
        : undefined,
    paymentCollectionMode:
      payload.kind === 'product_sale' || payload.kind === 'product_restock'
        ? collectionMode
        : undefined,
    efectivoPortionInSaleCurrency: efPortionSaleCurr,
    transferenciaPortionInSaleCurrency: trPortionSaleCurr,
    creditedToLedger: Boolean(linkedEntryId),
    linkedCurrencyCode,
    linkedMonthKey,
    linkedEntryId,
    linkedSplitEntryId,
    productId: payload.productId,
    unitsCount,
    saleCurrency:
      payload.kind === 'product_sale' || payload.kind === 'product_restock'
        ? saleCurr
        : undefined,
    unitPriceInSaleCurrency:
      payload.unitPriceInSaleCurrency !== undefined
        ? round2(Math.max(0, Number(payload.unitPriceInSaleCurrency) || 0))
        : undefined,
    amountInSaleCurrency:
      payload.kind === 'product_sale' || payload.kind === 'product_restock'
        ? amountInSaleCurr
        : undefined,
    exchangeRateUsed: usedRate,
    restockCurrency: restockPaidCurrency,
    restockTotalInRestockCurrency: restockTotalInPaidCurrency,
    restockUnitCost: restockUnitCostClean,
    restockExtraCost: restockExtraCostClean,
    prevQuantityBought,
    prevUnitPurchaseCost,
    prevExtraCost,
    prevSalePricesByCurrency,
    prevTransferSalePricesByCurrency,
    note: payload.note?.trim() || undefined,
  };

  inv.events.unshift(evRec);

  const titleByKind: Record<InvestmentEventKind, string> = {
    return_payout: `Ganancia en ${inv.name}: +${ws.currencySymbol}${portfolioAmt.toFixed(2)}`,
    capital_withdraw: `Retiro de capital en ${inv.name}: +${ws.currencySymbol}${portfolioAmt.toFixed(2)}`,
    loss_writeoff: `Pérdida en ${inv.name}: -${ws.currencySymbol}${portfolioAmt.toFixed(2)}`,
    valuation_sync: `Valor actualizado en ${inv.name}: ${ws.currencySymbol}${portfolioAmt.toFixed(2)}`,
    product_sale: `Venta (${unitsCount} ${prodObj?.unitLabel || 'uds'} ${prodObj?.name || ''}): +${amountInSaleCurr.toFixed(2)} ${saleCurr}`,
    product_shrinkage: `Merma (${unitsCount} ${prodObj?.unitLabel || 'uds'} ${prodObj?.name || ''})`,
    product_restock: `Recompra de stock (+${unitsCount} ${prodObj?.unitLabel || 'uds'} ${prodObj?.name || ''}): ${amountInSaleCurr.toFixed(2)} ${saleCurr}`,
  };

  appendHistoryCore(db, {
    monthKey: targetMk,
    currencyCode: linkedCurrencyCode || ws.currencyCode,
    eventType: 'investment_event',
    title: titleByKind[payload.kind],
    detail: payload.note?.trim() || inv.name,
    amount:
      payload.kind === 'loss_writeoff' ||
      payload.kind === 'product_shrinkage' ||
      payload.kind === 'product_restock'
        ? -portfolioAmt
        : portfolioAmt,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteInvestmentEvent(
  db: AppDatabase,
  id: string,
  eventId: string
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const inv = ws.investments.find((i) => i.id === id);
  if (!inv || !Array.isArray(inv.events)) throw new Error('Evento no encontrado.');

  const ev = inv.events.find((x) => x.id === eventId);
  if (!ev) throw new Error('Evento no encontrado.');

  lockDemoIfRealMutation(db);

  inv.events = inv.events.filter((x) => x.id !== eventId);

  // Restore product stock, unit cost, and sale prices if reverting a restock lot
  if (ev.kind === 'product_restock' && ev.productId) {
    const prodObj = (inv.products || []).find((p) => p.id === ev.productId);
    if (prodObj) {
      if (ev.prevQuantityBought !== undefined) {
        prodObj.quantityBought = ev.prevQuantityBought;
      } else if (ev.unitsCount) {
        prodObj.quantityBought = round2(Math.max(0, prodObj.quantityBought - ev.unitsCount));
      }
      if (ev.prevUnitPurchaseCost !== undefined) {
        prodObj.unitPurchaseCost = ev.prevUnitPurchaseCost;
      }
      if (ev.prevExtraCost !== undefined) {
        prodObj.extraCost = ev.prevExtraCost;
      }
      if (ev.prevSalePricesByCurrency) {
        prodObj.salePricesByCurrency = { ...ev.prevSalePricesByCurrency };
      }
      if (ev.prevTransferSalePricesByCurrency) {
        prodObj.transferSalePricesByCurrency =
          Object.keys(ev.prevTransferSalePricesByCurrency).length > 0
            ? { ...ev.prevTransferSalePricesByCurrency }
            : undefined;
      }
    }
  }

  if (ev.creditedToLedger && ev.linkedMonthKey && ev.linkedEntryId) {
    const destCurr = (ev.linkedCurrencyCode || ws.currencyCode).toUpperCase();
    const destWs = db.currencyWorkspaces[destCurr] || ws;
    const mRec = destWs.months[ev.linkedMonthKey];
    if (mRec) {
      mRec.entries = mRec.entries.filter(
        (e) => e.id !== ev.linkedEntryId && e.id !== ev.linkedSplitEntryId
      );
      mRec.updatedAt = new Date().toISOString();
    }
  }

  if (
    (ev.kind === 'capital_withdraw' || ev.kind === 'loss_writeoff') &&
    inv.currentEstimatedValue !== undefined
  ) {
    inv.currentEstimatedValue = round2(inv.currentEstimatedValue + ev.amount);
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteInvestment(db: AppDatabase, id: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const inv = ws.investments.find((i) => i.id === id);
  if (!inv) throw new Error('Inversión no encontrada.');

  lockDemoIfRealMutation(db);

  const hasEntries =
    Object.values(ws.months).some((m) => m.entries.some((e) => e.investmentId === id)) ||
    Boolean(inv.events && inv.events.length > 0);

  if (hasEntries) {
    inv.active = false;
  } else {
    ws.investments = ws.investments.filter((i) => i.id !== id);
  }

  for (const m of Object.values(ws.months)) {
    delete m.allocations.investmentTargets[id];
  }

  appendHistoryCore(db, {
    currencyCode: ws.currencyCode,
    eventType: 'investment_removed',
    title: `Inversión retirada (${ws.currencyCode}): ${inv.name}`,
    detail: hasEntries
      ? 'Archivada conservando el historial de aportes.'
      : 'Eliminada del listado.',
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyCreateDebt(
  db: AppDatabase,
  payload: {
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
    monthKey?: string;
    syncInitialCashflow?: boolean;
    paymentMethod?: PaymentMethod;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!payload.name?.trim()) {
    throw new Error('El concepto de la deuda o préstamo es obligatorio.');
  }

  const principal = round2(Math.max(0, Number(payload.principalAmount) || 0));
  if (principal <= 0) {
    throw new Error('El monto de capital debe ser mayor que cero.');
  }

  lockDemoIfRealMutation(db);
  if (!Array.isArray(ws.debts)) ws.debts = [];

  const nowIso = new Date().toISOString();
  const kind: DebtKind = payload.kind === 'receivable' ? 'receivable' : 'payable';
  const counterparty = payload.counterparty?.trim() || 'Sin especificar';
  const monthlyTarget = round2(Math.max(0, Number(payload.monthlyTarget) || 0));
  const priority: DebtPriority = payload.priority || 'media';
  const interestMode: DebtInterestMode = payload.interestMode || 'none';
  const interestRatePercent =
    interestMode !== 'none' && payload.interestRatePercent !== undefined
      ? round2(Math.max(0, Number(payload.interestRatePercent) || 0))
      : undefined;
  const fixedInterestAmount =
    interestMode === 'fixed_total' && payload.fixedInterestAmount !== undefined
      ? round2(Math.max(0, Number(payload.fixedInterestAmount) || 0))
      : undefined;

  const debt: DebtDefinition = {
    id: generateId(),
    kind,
    name: payload.name.trim(),
    counterparty,
    principalAmount: principal,
    monthlyTarget,
    dueDate:
      payload.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate)
        ? payload.dueDate
        : undefined,
    priority,
    interestMode,
    interestRatePercent,
    fixedInterestAmount,
    notes: payload.notes?.trim() || undefined,
    active: true,
    createdAt: nowIso,
    events: [],
  };

  ws.debts.push(debt);

  // Optional: if the user lent money from their current cash/transfer today OR received borrowed cash today
  if (payload.syncInitialCashflow) {
    const targetMk = payload.monthKey || getCurrentMonthKey();
    if (!ws.months[targetMk]) {
      ws.months[targetMk] = createEmptyMonthCore(
        targetMk,
        ws.currentSalaryEfectivo,
        ws.currentSalaryTransferencia,
        ws.hasManutencionesDefault
      );
    }
    const method: PaymentMethod =
      payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
    const dateStr = getTodayDateString().startsWith(targetMk)
      ? getTodayDateString()
      : `${targetMk}-01`;

    ws.months[targetMk].entries.push({
      id: generateId(),
      monthKey: targetMk,
      date: dateStr,
      createdAt: nowIso,
      type: kind === 'receivable' ? 'expense' : 'income',
      amount: principal,
      paymentMethod: method,
      concept:
        kind === 'receivable'
          ? `Préstamo a ${counterparty}: ${debt.name}`
          : `Préstamo recibido de ${counterparty}: ${debt.name}`,
      division: 'general',
      pillar: kind === 'receivable' ? 'patrimonio' : 'ingreso',
      note: payload.notes?.trim() || undefined,
    });
    ws.months[targetMk].updatedAt = nowIso;
  }

  appendHistoryCore(db, {
    monthKey: payload.monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'debt_created',
    title:
      kind === 'payable'
        ? `Nueva deuda (${ws.currencyCode}): ${debt.name}`
        : `Nuevo préstamo por cobrar (${ws.currencyCode}): ${debt.name}`,
    detail: `${counterparty} · Capital: ${ws.currencySymbol}${principal.toFixed(2)}`,
    amount: kind === 'payable' ? -principal : principal,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateDebt(
  db: AppDatabase,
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
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.debts)) ws.debts = [];
  const debt = ws.debts.find((d) => d.id === id);
  if (!debt) throw new Error('Registro de deuda no encontrado.');

  lockDemoIfRealMutation(db);

  if (typeof payload.name === 'string' && payload.name.trim()) debt.name = payload.name.trim();
  if (typeof payload.counterparty === 'string') {
    debt.counterparty = payload.counterparty.trim() || 'Sin especificar';
  }
  if (payload.principalAmount !== undefined) {
    debt.principalAmount = round2(Math.max(0.01, Number(payload.principalAmount) || 0));
  }
  if (payload.monthlyTarget !== undefined) {
    debt.monthlyTarget = round2(Math.max(0, Number(payload.monthlyTarget) || 0));
  }
  if (payload.dueDate !== undefined) {
    if (!payload.dueDate) {
      delete debt.dueDate;
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(payload.dueDate)) {
      debt.dueDate = payload.dueDate;
    }
  }
  if (payload.priority) debt.priority = payload.priority;
  if (payload.interestMode !== undefined) {
    debt.interestMode = payload.interestMode;
    if (payload.interestMode === 'none') {
      delete debt.interestRatePercent;
      delete debt.fixedInterestAmount;
    }
  }
  if (payload.interestRatePercent !== undefined) {
    if (payload.interestRatePercent === null || payload.interestRatePercent <= 0) {
      delete debt.interestRatePercent;
    } else {
      debt.interestRatePercent = round2(Math.max(0, Number(payload.interestRatePercent) || 0));
    }
  }
  if (payload.fixedInterestAmount !== undefined) {
    if (payload.fixedInterestAmount === null || payload.fixedInterestAmount <= 0) {
      delete debt.fixedInterestAmount;
    } else {
      debt.fixedInterestAmount = round2(Math.max(0, Number(payload.fixedInterestAmount) || 0));
    }
  }
  if (payload.notes !== undefined) debt.notes = payload.notes.trim() || undefined;
  if (typeof payload.active === 'boolean') debt.active = payload.active;

  return syncActiveWorkspaceMirrors(db);
}

export function applyRecordDebtEvent(
  db: AppDatabase,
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
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.debts)) ws.debts = [];
  const debt = ws.debts.find((d) => d.id === id);
  if (!debt) throw new Error('Registro de deuda no encontrado.');

  const amt = round2(Math.max(0, Number(payload.amount) || 0));
  if (amt <= 0) throw new Error('El monto debe ser mayor que cero.');

  lockDemoIfRealMutation(db);

  const nowIso = new Date().toISOString();
  const dateStr =
    typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateString();
  const targetMk = payload.monthKey || dateStr.slice(0, 7) || getCurrentMonthKey();
  const method: PaymentMethod =
    payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';

  if (!Array.isArray(debt.events)) debt.events = [];

  let linkedEntryId: string | undefined;
  let linkedMonthKey: string | undefined;

  if (payload.kind === 'payment' && payload.syncToLedger) {
    if (!ws.months[targetMk]) {
      ws.months[targetMk] = createEmptyMonthCore(
        targetMk,
        ws.currentSalaryEfectivo,
        ws.currentSalaryTransferencia,
        ws.hasManutencionesDefault
      );
    }

    const isPayable = debt.kind === 'payable';
    const ledgerEntry: LedgerEntry = {
      id: generateId(),
      monthKey: targetMk,
      date: dateStr,
      createdAt: nowIso,
      type: isPayable ? 'expense' : 'income',
      amount: amt,
      paymentMethod: method,
      concept: isPayable
        ? `Abono: ${debt.name} (${debt.counterparty})${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`
        : `Cobro: ${debt.name} (${debt.counterparty})${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`,
      division: isPayable ? 'deudas' : 'general',
      debtId: debt.id,
      pillar: isPayable ? 'patrimonio' : 'ingreso',
      note: payload.note?.trim() || undefined,
    };

    ws.months[targetMk].entries.push(ledgerEntry);
    ws.months[targetMk].updatedAt = nowIso;
    linkedEntryId = ledgerEntry.id;
    linkedMonthKey = targetMk;
  }

  const evRec: DebtEventRecord = {
    id: generateId(),
    date: dateStr,
    createdAt: nowIso,
    kind: payload.kind,
    amount: amt,
    interestPortion:
      payload.kind === 'payment' && payload.interestPortion !== undefined
        ? round2(Math.min(amt, Math.max(0, Number(payload.interestPortion) || 0)))
        : undefined,
    paymentMethod: payload.kind === 'payment' ? method : undefined,
    syncedToLedger: Boolean(linkedEntryId),
    linkedMonthKey,
    linkedEntryId,
    note: payload.note?.trim() || undefined,
  };

  debt.events.unshift(evRec);

  const actionTitle =
    payload.kind === 'payment'
      ? debt.kind === 'payable'
        ? `Abono pagado en ${debt.name}: -${ws.currencySymbol}${amt.toFixed(2)}`
        : `Cobro recibido en ${debt.name}: +${ws.currencySymbol}${amt.toFixed(2)}`
      : payload.kind === 'increase'
        ? `Ampliación en ${debt.name}: +${ws.currencySymbol}${amt.toFixed(2)}`
        : payload.kind === 'interest_charge'
          ? `Interés cargado en ${debt.name}: +${ws.currencySymbol}${amt.toFixed(2)}`
          : `Descuento en ${debt.name}: -${ws.currencySymbol}${amt.toFixed(2)}`;

  appendHistoryCore(db, {
    monthKey: targetMk,
    currencyCode: ws.currencyCode,
    eventType: 'debt_event',
    title: actionTitle,
    detail: `${debt.counterparty}${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`,
    amount: debt.kind === 'payable' && payload.kind === 'payment' ? -amt : amt,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteDebtEvent(
  db: AppDatabase,
  id: string,
  eventId: string
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.debts)) ws.debts = [];
  const debt = ws.debts.find((d) => d.id === id);
  if (!debt || !Array.isArray(debt.events)) throw new Error('Evento no encontrado.');

  const ev = debt.events.find((x) => x.id === eventId);
  if (!ev) throw new Error('Evento no encontrado.');

  lockDemoIfRealMutation(db);

  debt.events = debt.events.filter((x) => x.id !== eventId);

  if (ev.syncedToLedger && ev.linkedMonthKey && ev.linkedEntryId) {
    const mRec = ws.months[ev.linkedMonthKey];
    if (mRec) {
      mRec.entries = mRec.entries.filter((e) => e.id !== ev.linkedEntryId);
      mRec.updatedAt = new Date().toISOString();
    }
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteDebt(db: AppDatabase, id: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.debts)) ws.debts = [];
  const debt = ws.debts.find((d) => d.id === id);
  if (!debt) throw new Error('Registro de deuda no encontrado.');

  lockDemoIfRealMutation(db);

  const hasLinkedEntries =
    Object.values(ws.months).some((m) => m.entries.some((e) => e.debtId === id)) ||
    Boolean(debt.events && debt.events.length > 0);

  if (hasLinkedEntries) {
    debt.active = false;
  } else {
    ws.debts = ws.debts.filter((d) => d.id !== id);
  }

  appendHistoryCore(db, {
    currencyCode: ws.currencyCode,
    eventType: 'debt_removed',
    title: `${debt.kind === 'payable' ? 'Deuda' : 'Cuenta por cobrar'} retirada (${ws.currencyCode}): ${debt.name}`,
    detail: hasLinkedEntries
      ? 'Archivada conservando el historial de abonos.'
      : 'Eliminada del listado.',
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyStartOneTimeDemo(db: AppDatabase): AppDatabase {
  if (!canStartDemo(db)) {
    throw new Error(
      'La prueba Demo es de un solo uso y ya no está disponible para proteger tus registros reales.'
    );
  }

  const now = new Date().toISOString();
  const monthKey = getCurrentMonthKey();
  const today = getTodayDateString();
  const [y, m] = monthKey.split('-');
  const dayPrefix = `${y}-${m}`;

  const invNegocioId = generateId();
  const invReservaId = generateId();
  const invUsdFondoId = generateId();
  const prodAudifonosId = generateId();
  const prodCargadoresId = generateId();

  const cupWs: CurrencyLedgerWorkspace = {
    currencyCode: 'CUP',
    currencySymbol: '$',
    currentSalary: 18000,
    currentSalaryEfectivo: 6000,
    currentSalaryTransferencia: 12000,
    hasManutencionesDefault: true,
    investments: [
      {
        id: invNegocioId,
        name: 'Compra-Venta Accesorios',
        category: 'negocio',
        monthlyTarget: 2500,
        platform: 'Efectivo y Transfermóvil',
        active: true,
        createdAt: now,
        investmentMode: 'merchandise',
        products: [
          {
            id: prodAudifonosId,
            name: 'Audífonos Bluetooth',
            purchaseCurrency: 'USD',
            quantityBought: 6,
            unitLabel: 'uds',
            unitPurchaseCost: 7,
            extraCost: 3,
            salePricesByCurrency: { CUP: 3800, USD: 12 },
            transferSalePricesByCurrency: { CUP: 4100 },
            createdAt: now,
          },
          {
            id: prodCargadoresId,
            name: 'Cargadores Tipo C',
            purchaseCurrency: 'CUP',
            quantityBought: 10,
            unitLabel: 'uds',
            unitPurchaseCost: 950,
            extraCost: 500,
            salePricesByCurrency: { CUP: 1600, USD: 5 },
            transferSurchargePercent: 8,
            createdAt: now,
          },
        ],
        riskLevel: 'moderado',
        liquidity: 'corto_plazo',
        expectedRoiPercent: 35,
        maxAcceptableLossPercent: 15,
        events: [
          {
            id: generateId(),
            date: today,
            createdAt: now,
            kind: 'product_sale',
            amount: 7900,
            paymentMethod: 'efectivo',
            paymentCollectionMode: 'split',
            efectivoPortionInSaleCurrency: 3800,
            transferenciaPortionInSaleCurrency: 4100,
            creditedToLedger: false,
            productId: prodAudifonosId,
            unitsCount: 2,
            saleCurrency: 'CUP',
            unitPriceInSaleCurrency: 3950,
            amountInSaleCurrency: 7900,
            exchangeRateUsed: 1,
            note: '1 ud en Efectivo ($3,800) + 1 ud por Transferencia ($4,100)',
          },
          {
            id: generateId(),
            date: today,
            createdAt: now,
            kind: 'product_sale',
            amount: 3960,
            paymentMethod: 'efectivo',
            creditedToLedger: false,
            productId: prodAudifonosId,
            unitsCount: 1,
            saleCurrency: 'USD',
            unitPriceInSaleCurrency: 12,
            amountInSaleCurrency: 12,
            exchangeRateUsed: 330,
            note: '1 unidad cobrada directo en USD',
          },
        ],
      },
      {
        id: invReservaId,
        name: 'Fondo para compra de USD',
        category: 'divisas',
        monthlyTarget: 2000,
        platform: 'Ahorro mensual',
        active: true,
        createdAt: now,
        investmentMode: 'general',
        riskLevel: 'bajo',
        liquidity: 'inmediata',
        expectedRoiPercent: 10,
        maxAcceptableLossPercent: 5,
        events: [],
      },
    ],
    debts: [
      {
        id: generateId(),
        kind: 'payable',
        name: 'Compra de teléfono a plazos',
        counterparty: 'Alejandro (Proveedor)',
        principalAmount: 6000,
        monthlyTarget: 1650,
        dueDate: `${dayPrefix}-28`,
        priority: 'alta',
        interestMode: 'fixed_total',
        interestRatePercent: 10,
        notes: 'Capital $6,000 + 10% interés pactado ($600)',
        active: true,
        createdAt: now,
        events: [
          {
            id: generateId(),
            date: `${dayPrefix}-03`,
            createdAt: now,
            kind: 'payment',
            amount: 1650,
            interestPortion: 600,
            paymentMethod: 'transferencia',
            syncedToLedger: false,
            note: 'Primera cuota (cubre interés pactado + $1,050 de capital)',
          },
        ],
      },
      {
        id: generateId(),
        kind: 'receivable',
        name: 'Préstamo personal entregado',
        counterparty: 'Marcos (Primo)',
        principalAmount: 3500,
        monthlyTarget: 0,
        dueDate: `${dayPrefix}-25`,
        priority: 'media',
        interestMode: 'none',
        notes: 'Acordó devolverlo antes de fin de mes en efectivo',
        active: true,
        createdAt: now,
        events: [
          {
            id: generateId(),
            date: `${dayPrefix}-07`,
            createdAt: now,
            kind: 'payment',
            amount: 1000,
            paymentMethod: 'efectivo',
            syncedToLedger: false,
            note: 'Adelanto en efectivo',
          },
        ],
      },
    ],
    fixedBills: [
      {
        id: generateId(),
        name: 'Electricidad',
        defaultAmount: 1150,
        paymentMethod: 'transferencia',
        division: 'hogar',
        hogarCategoryId: 'electricidad',
        pillar: 'supervivencia',
        dayOfMonth: 5,
        active: true,
        createdAt: now,
      },
      {
        id: generateId(),
        name: 'Recarga Internet / Datos',
        defaultAmount: 500,
        paymentMethod: 'transferencia',
        division: 'hogar',
        hogarCategoryId: 'telefono',
        pillar: 'supervivencia',
        dayOfMonth: 10,
        active: true,
        createdAt: now,
      },
      {
        id: generateId(),
        name: 'Apoyo familiar mensual',
        defaultAmount: 2000,
        paymentMethod: 'efectivo',
        division: 'manutenciones',
        pillar: 'supervivencia',
        dayOfMonth: 15,
        active: true,
        createdAt: now,
      },
    ],
    savingsGoals: [
      {
        id: generateId(),
        name: 'Fondo de Imprevistos y Salud',
        targetAmount: 15000,
        targetDate: `${Number(y) + 1}-03-31`,
        color: 'emerald',
        notes: 'Reserva intocable para emergencias del hogar',
        active: true,
        createdAt: now,
        events: [
          {
            id: generateId(),
            date: `${dayPrefix}-02`,
            createdAt: now,
            kind: 'deposit',
            amount: 4500,
            paymentMethod: 'efectivo',
            syncedToLedger: false,
            note: 'Ahorro acumulado inicial',
          },
        ],
      },
    ],
    quickPresets: [
      {
        id: generateId(),
        name: 'Pasaje / Transporte',
        defaultAmount: 100,
        paymentMethod: 'efectivo',
        division: 'hogar',
        hogarCategoryId: 'transporte',
        pillar: 'supervivencia',
        createdAt: now,
      },
      {
        id: generateId(),
        name: 'Pan / Desayuno',
        defaultAmount: 250,
        paymentMethod: 'efectivo',
        division: 'hogar',
        hogarCategoryId: 'alimentos',
        pillar: 'supervivencia',
        createdAt: now,
      },
      {
        id: generateId(),
        name: 'Merienda / Café',
        defaultAmount: 0,
        paymentMethod: 'efectivo',
        division: 'bolsillo',
        pillar: 'opcional',
        createdAt: now,
      },
    ],
    months: {
      [monthKey]: {
        monthKey,
        salary: 18000,
        salaryEfectivo: 6000,
        salaryTransferencia: 12000,
        carryover: 0,
        carryoverEfectivo: 0,
        carryoverTransferencia: 0,
        hasManutenciones: true,
        allocations: {
          hogar: 8500,
          deudas: 1500,
          manutenciones: 2000,
          hogarItems: [
            { id: generateId(), name: 'Alimentos', amount: 4500, hogarCategoryId: 'alimentos' },
            { id: generateId(), name: 'Verduras', amount: 2000, hogarCategoryId: 'verduras' },
            { id: generateId(), name: 'Electricidad', amount: 1200, hogarCategoryId: 'electricidad' },
            { id: generateId(), name: 'Transporte', amount: 800, hogarCategoryId: 'transporte' },
          ],
          deudasItems: [{ id: generateId(), name: 'Pago pendiente mensual', amount: 1500 }],
          manutencionesItems: [{ id: generateId(), name: 'Apoyo familiar', amount: 2000 }],
          investmentTargets: {
            [invNegocioId]: 2500,
            [invReservaId]: 2000,
          },
          customEnvelopes: [],
        },
        reflection: {
          howMuchCanISave:
            'Mantener suficiente efectivo a mano para el agro y pagar servicios por Transfermóvil.',
          improvementPlan: 'Vigilar el % de comisión al pasar saldo de tarjeta a billetes en efectivo.',
          closingNotes: '',
          mood: 'estable',
        },
        entries: [
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-02`,
            createdAt: new Date(Date.now() - 500000).toISOString(),
            type: 'expense',
            amount: 1150,
            paymentMethod: 'transferencia',
            concept: 'Pago Electricidad y Recarga Nauta (Transfermóvil)',
            division: 'hogar',
            hogarCategoryId: 'electricidad',
            pillar: 'supervivencia',
            note: 'Pagado directo desde tarjeta con descuento',
          },
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-04`,
            createdAt: new Date(Date.now() - 400000).toISOString(),
            type: 'channel_transfer',
            amount: 4000,
            paymentMethod: 'transferencia',
            transferDirection: 'transf_to_cash',
            transferFee: 320,
            transferFeePercent: 8,
            concept: 'Cambio de saldo Transferencia a Efectivo (comisión 8%)',
            division: 'bolsillo',
            pillar: 'traspaso',
            note: 'Salen $4,000 de tarjeta · Comisión 8% ($320) · Recibes $3,680 netos en efectivo',
          },
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-06`,
            createdAt: new Date(Date.now() - 350000).toISOString(),
            type: 'expense',
            amount: 2450,
            paymentMethod: 'efectivo',
            concept: 'Compra de carne, arroz y despensa',
            division: 'hogar',
            hogarCategoryId: 'alimentos',
            pillar: 'supervivencia',
          },
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-08`,
            createdAt: new Date(Date.now() - 300000).toISOString(),
            type: 'expense',
            amount: 950,
            paymentMethod: 'efectivo',
            concept: 'Agro: viandas, tomate y frutas frescas',
            division: 'hogar',
            hogarCategoryId: 'verduras',
            pillar: 'supervivencia',
          },
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-10`,
            createdAt: new Date(Date.now() - 250000).toISOString(),
            type: 'expense',
            amount: 450,
            paymentMethod: 'efectivo',
            concept: 'Pasajes de la semana',
            division: 'hogar',
            hogarCategoryId: 'transporte',
            pillar: 'supervivencia',
          },
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-09`,
            createdAt: new Date(Date.now() - 200000).toISOString(),
            type: 'expense',
            amount: 2500,
            paymentMethod: 'transferencia',
            concept: 'Inversión en insumos del negocio',
            division: 'inversiones',
            investmentId: invNegocioId,
            pillar: 'patrimonio',
          },
          {
            id: generateId(),
            monthKey,
            date: today,
            createdAt: new Date(Date.now() - 100000).toISOString(),
            type: 'income',
            amount: 2200,
            paymentMethod: 'efectivo',
            concept: 'Ingreso extra en efectivo de fin de semana',
            division: 'general',
            pillar: 'ingreso',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    },
  };

  const usdWs: CurrencyLedgerWorkspace = {
    currencyCode: 'USD',
    currencySymbol: 'US$',
    currentSalary: 120,
    currentSalaryEfectivo: 80,
    currentSalaryTransferencia: 40,
    hasManutencionesDefault: false,
    investments: [
      {
        id: invUsdFondoId,
        name: 'Ahorro Fuerte en USD',
        category: 'ahorro_meta',
        monthlyTarget: 50,
        platform: 'Efectivo guardado',
        active: true,
        createdAt: now,
      },
    ],
    debts: [
      {
        id: generateId(),
        kind: 'receivable',
        name: 'Préstamo para encargo exterior',
        counterparty: 'Primo Marcos',
        principalAmount: 60,
        monthlyTarget: 30,
        priority: 'media',
        notes: 'Devolverá en dos partes de 30 USD',
        active: true,
        createdAt: now,
        events: [
          {
            id: generateId(),
            date: `${dayPrefix}-04`,
            createdAt: now,
            kind: 'payment',
            amount: 20,
            paymentMethod: 'efectivo',
            syncedToLedger: false,
            note: 'Adelanto recibido antes de abrir mes',
          },
        ],
      },
    ],
    months: {
      [monthKey]: {
        monthKey,
        salary: 120,
        salaryEfectivo: 80,
        salaryTransferencia: 40,
        carryover: 0,
        carryoverEfectivo: 0,
        carryoverTransferencia: 0,
        hasManutenciones: false,
        allocations: {
          hogar: 30,
          deudas: 0,
          manutenciones: 0,
          hogarItems: [],
          deudasItems: [],
          manutencionesItems: [],
          investmentTargets: { [invUsdFondoId]: 50 },
          customEnvelopes: [],
        },
        reflection: {
          howMuchCanISave: 'Apartar 50 USD fijos cada mes.',
          improvementPlan: '',
          closingNotes: '',
          mood: 'excelente',
        },
        entries: [
          {
            id: generateId(),
            monthKey,
            date: `${dayPrefix}-05`,
            createdAt: new Date(Date.now() - 250000).toISOString(),
            type: 'expense',
            amount: 50,
            paymentMethod: 'efectivo',
            concept: 'Separado al fondo de ahorro en billetes USD',
            division: 'inversiones',
            investmentId: invUsdFondoId,
            pillar: 'patrimonio',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    },
  };

  const demoDb: AppDatabase = {
    version: 2,
    firstUseDate: db.firstUseDate || now,
    lastUpdatedAt: now,
    demoUsed: true,
    isDemoActive: true,
    demoResetUsed: false,
    profile: {
      ledgerName: 'Libreta Demo (Modo Prueba)',
      currencyCode: 'CUP',
      currencySymbol: '$',
      enabledCurrencies: ['CUP', 'USD'],
      currentSalary: 18000,
      currentSalaryEfectivo: 6000,
      currentSalaryTransferencia: 12000,
      hasManutencionesDefault: true,
      themeId: db.profile?.themeId || 'neon',
      budgetRule: normalizeBudgetRuleConfig(db.profile?.budgetRule),
    },
    investments: cupWs.investments,
    debts: cupWs.debts,
    months: cupWs.months,
    currencyWorkspaces: {
      CUP: cupWs,
      USD: usdWs,
    },
    exchangeControl: {
      baseCurrency: 'CUP',
      rates: {
        USD: {
          currencyCode: 'USD',
          rateEfectivo: 330,
          rateTransferencia: 325,
          useSeparateChannels: true,
          updatedAt: now,
          note: 'Tasa de ejemplo Demo',
        },
        MLC: {
          currencyCode: 'MLC',
          rateEfectivo: 270,
          rateTransferencia: 270,
          useSeparateChannels: false,
          updatedAt: now,
          note: 'Tasa de ejemplo Demo',
        },
        EUR: {
          currencyCode: 'EUR',
          rateEfectivo: 345,
          rateTransferencia: 345,
          useSeparateChannels: false,
          updatedAt: now,
          note: 'Tasa de ejemplo Demo',
        },
      },
      rateHistory: [
        {
          id: generateId(),
          timestamp: now,
          currencyCode: 'USD',
          previousEfectivo: 325,
          newEfectivo: 330,
          previousTransferencia: 320,
          newTransferencia: 325,
          note: 'Ejemplo de registro histórico local de tasas',
        },
      ],
      operations: [],
    },
    historyLog: [
      {
        id: generateId(),
        timestamp: now,
        monthKey,
        currencyCode: 'CUP',
        eventType: 'demo_started',
        title: 'Prueba Demo de un solo uso activada',
        detail:
          'Ejemplo cargado con Efectivo y Transferencia en paralelo (CUP y USD). Usa el botón de finalizar Demo cuando quieras arrancar en limpio.',
      },
    ],
  };

  return syncActiveWorkspaceMirrors(demoDb);
}

export function applyExitDemoReset(db: AppDatabase): AppDatabase {
  if (!canExitDemoReset(db)) {
    throw new Error(
      'La opción de reinicio es de un solo uso exclusivo para salir del modo Demo. Tus registros reales están protegidos contra borrado.'
    );
  }

  const fresh = createInitialDatabaseCore({
    demoUsed: true,
    demoResetUsed: true,
  });
  fresh.profile.themeId = db.profile?.themeId || 'neon';
  fresh.profile.budgetRule = normalizeBudgetRuleConfig(db.profile?.budgetRule);

  appendHistoryCore(fresh, {
    currencyCode: 'CUP',
    eventType: 'demo_exited',
    title: 'Demo finalizada · Libreta Real iniciada y protegida',
    detail:
      'Se limpiaron los datos de prueba. El botón de reinicio quedó desactivado permanentemente para proteger tus datos.',
  });

  return syncActiveWorkspaceMirrors(fresh);
}

export function applyUpdateExchangeRate(
  db: AppDatabase,
  payload: {
    currencyCode: string;
    rateEfectivo: number;
    rateTransferencia?: number;
    useSeparateChannels?: boolean;
    note?: string;
  }
): AppDatabase {
  const code = findCurrencyOption(payload.currencyCode).code;
  if (code === 'CUP') {
    throw new Error('CUP es la moneda nativa base (1 CUP = 1 CUP).');
  }

  if (!db.exchangeControl) {
    db.exchangeControl = createInitialExchangeControl();
  }

  const now = new Date().toISOString();
  const prev = db.exchangeControl.rates[code];
  const prevEf = prev ? round2(prev.rateEfectivo || 0) : 0;
  const prevTr = prev ? round2(prev.rateTransferencia || 0) : 0;

  const useSep = Boolean(payload.useSeparateChannels);
  const nextEf = round2(Math.max(0, Number(payload.rateEfectivo) || 0));
  const nextTr = useSep
    ? round2(
        Math.max(
          0,
          payload.rateTransferencia !== undefined
            ? Number(payload.rateTransferencia) || 0
            : nextEf
        )
      )
    : nextEf;

  db.exchangeControl.rates[code] = {
    currencyCode: code,
    rateEfectivo: nextEf,
    rateTransferencia: nextTr,
    useSeparateChannels: useSep,
    updatedAt: now,
    note: payload.note?.trim() || undefined,
  };

  if (Math.abs(prevEf - nextEf) >= 0.01 || Math.abs(prevTr - nextTr) >= 0.01) {
    db.exchangeControl.rateHistory.unshift({
      id: generateId(),
      timestamp: now,
      currencyCode: code,
      previousEfectivo: prevEf,
      newEfectivo: nextEf,
      previousTransferencia: prevTr,
      newTransferencia: nextTr,
      note: payload.note?.trim() || undefined,
    });
    if (db.exchangeControl.rateHistory.length > 300) {
      db.exchangeControl.rateHistory = db.exchangeControl.rateHistory.slice(0, 300);
    }

    appendHistoryCore(db, {
      currencyCode: code,
      eventType: 'exchange_rate_updated',
      title: `Tasa manual actualizada: 1 ${code} en CUP`,
      detail: useSep
        ? `Efectivo: ${nextEf} CUP · Transferencia: ${nextTr} CUP`
        : `Tasa fijada en ${nextEf} CUP por 1 ${code}`,
      amount: nextEf,
    });
  }

  lockDemoIfRealMutation(db);
  return syncActiveWorkspaceMirrors(db);
}

function ensureMonthInWorkspace(ws: CurrencyLedgerWorkspace, monthKey: string): MonthRecord {
  if (!ws.months[monthKey]) {
    const sortedKeys = Object.keys(ws.months).sort();
    const prevKey = sortedKeys.filter((k) => k < monthKey).pop();
    const template = prevKey ? ws.months[prevKey] : undefined;
    ws.months[monthKey] = createEmptyMonthCore(
      monthKey,
      ws.currentSalaryEfectivo,
      ws.currentSalaryTransferencia,
      ws.hasManutencionesDefault,
      template
    );
  }
  return ws.months[monthKey];
}

export function applyExecuteCurrencyExchange(
  db: AppDatabase,
  payload: {
    monthKey: string;
    date?: string;
    fromCurrency: string;
    fromMethod: PaymentMethod;
    fromAmount: number;
    toCurrency: string;
    toMethod: PaymentMethod;
    toAmount: number;
    effectiveCupRate: number;
    alsoSaveRate?: boolean;
    applyToLedgers: boolean;
    note?: string;
  }
): AppDatabase {
  const fromOpt = findCurrencyOption(payload.fromCurrency);
  const toOpt = findCurrencyOption(payload.toCurrency);

  if (fromOpt.code === toOpt.code) {
    throw new Error(
      'Selecciona dos monedas distintas (para cambiar Efectivo ⇄ Transferencia en la misma moneda usa el Libro Diario).'
    );
  }

  const fromAmt = round2(Math.abs(Number(payload.fromAmount) || 0));
  const toAmt = round2(Math.abs(Number(payload.toAmount) || 0));
  const cupRate = round2(Math.max(0, Number(payload.effectiveCupRate) || 0));

  if (fromAmt <= 0 || toAmt <= 0) {
    throw new Error('Los montos a convertir deben ser mayores a cero.');
  }

  const fromMethod: PaymentMethod =
    payload.fromMethod === 'transferencia' ? 'transferencia' : 'efectivo';
  const toMethod: PaymentMethod =
    payload.toMethod === 'transferencia' ? 'transferencia' : 'efectivo';

  const now = new Date().toISOString();
  const monthKey = payload.monthKey || getCurrentMonthKey();
  const entryDate =
    payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateString().startsWith(monthKey)
      ? getTodayDateString()
      : `${monthKey}-01`;

  if (!db.exchangeControl) {
    db.exchangeControl = createInitialExchangeControl(now);
  }

  if (payload.alsoSaveRate && cupRate > 0) {
    const foreignCode =
      fromOpt.code !== 'CUP' ? fromOpt.code : toOpt.code !== 'CUP' ? toOpt.code : null;
    if (foreignCode) {
      const existing = db.exchangeControl.rates[foreignCode];
      const foreignMethod = fromOpt.code === foreignCode ? fromMethod : toMethod;
      if (existing && existing.useSeparateChannels) {
        applyUpdateExchangeRate(db, {
          currencyCode: foreignCode,
          rateEfectivo: foreignMethod === 'efectivo' ? cupRate : existing.rateEfectivo,
          rateTransferencia:
            foreignMethod === 'transferencia' ? cupRate : existing.rateTransferencia,
          useSeparateChannels: true,
          note: payload.note,
        });
      } else {
        applyUpdateExchangeRate(db, {
          currencyCode: foreignCode,
          rateEfectivo: cupRate,
          useSeparateChannels: false,
          note: payload.note,
        });
      }
    }
  }

  if (payload.applyToLedgers) {
    for (const c of [fromOpt.code, toOpt.code]) {
      if (!db.profile.enabledCurrencies.includes(c)) {
        db.profile.enabledCurrencies.push(c);
      }
      if (!db.currencyWorkspaces[c]) {
        db.currencyWorkspaces[c] = createEmptyCurrencyWorkspace(c);
      }
    }

    const fromWs = db.currencyWorkspaces[fromOpt.code];
    const toWs = db.currencyWorkspaces[toOpt.code];
    const fromMonth = ensureMonthInWorkspace(fromWs, monthKey);
    const toMonth = ensureMonthInWorkspace(toWs, monthKey);

    const rateNote =
      cupRate > 0 ? `Tasa base CUP: ${cupRate}` : 'Cambio directo entre libretas';
    const fullNote = payload.note?.trim()
      ? `${rateNote} · ${payload.note.trim()}`
      : rateNote;

    fromMonth.entries.push({
      id: generateId(),
      monthKey,
      date: entryDate,
      createdAt: now,
      type: 'adjustment_down',
      amount: fromAmt,
      paymentMethod: fromMethod,
      concept: `Cambio de moneda entregado: -${fromAmt} ${fromOpt.code} → +${toAmt} ${toOpt.code}`,
      division: 'general',
      pillar: 'traspaso',
      note: fullNote,
    });
    fromMonth.updatedAt = now;

    toMonth.entries.push({
      id: generateId(),
      monthKey,
      date: entryDate,
      createdAt: now,
      type: 'adjustment_up',
      amount: toAmt,
      paymentMethod: toMethod,
      concept: `Cambio de moneda recibido: +${toAmt} ${toOpt.code} (desde ${fromAmt} ${fromOpt.code})`,
      division: 'general',
      pillar: 'traspaso',
      note: fullNote,
    });
    toMonth.updatedAt = now;
  }

  db.exchangeControl.operations.unshift({
    id: generateId(),
    timestamp: now,
    date: entryDate,
    monthKey,
    fromCurrency: fromOpt.code,
    fromMethod,
    fromAmount: fromAmt,
    toCurrency: toOpt.code,
    toMethod,
    toAmount: toAmt,
    effectiveCupRate: cupRate,
    appliedToLedgers: Boolean(payload.applyToLedgers),
    note: payload.note?.trim() || undefined,
  });
  if (db.exchangeControl.operations.length > 300) {
    db.exchangeControl.operations = db.exchangeControl.operations.slice(0, 300);
  }

  appendHistoryCore(db, {
    monthKey,
    currencyCode: fromOpt.code,
    eventType: 'currency_exchanged',
    title: payload.applyToLedgers
      ? `Cambio aplicado en libretas: ${fromAmt} ${fromOpt.code} → ${toAmt} ${toOpt.code}`
      : `Conversión registrada: ${fromAmt} ${fromOpt.code} → ${toAmt} ${toOpt.code}`,
    detail: `Salida (${fromMethod === 'transferencia' ? 'Transf.' : 'Efectivo'}) → Entrada (${
      toMethod === 'transferencia' ? 'Transf.' : 'Efectivo'
    })${cupRate > 0 ? ` · Tasa: ${cupRate} CUP` : ''}`,
    amount: toAmt,
  });

  lockDemoIfRealMutation(db);
  return syncActiveWorkspaceMirrors(db);
}

/* =========================================================================
   v2.7.0 — Pagos Fijos Mensuales (1 Clic) y Metas / Alcancías de Ahorro
   ========================================================================= */

export function applyCreateFixedBill(
  db: AppDatabase,
  payload: {
    name: string;
    defaultAmount: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
    dayOfMonth?: number;
    note?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!payload.name?.trim()) {
    throw new Error('El nombre del pago fijo es obligatorio.');
  }
  const amt = round2(Math.max(0, Number(payload.defaultAmount) || 0));
  if (amt <= 0) {
    throw new Error('El monto sugerido debe ser mayor que cero.');
  }

  lockDemoIfRealMutation(db);
  if (!Array.isArray(ws.fixedBills)) ws.fixedBills = [];

  const bill: FixedBillTemplate = {
    id: generateId(),
    name: payload.name.trim(),
    defaultAmount: amt,
    paymentMethod: payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo',
    division: payload.division || 'hogar',
    hogarCategoryId:
      (payload.division || 'hogar') === 'hogar' ? payload.hogarCategoryId || undefined : undefined,
    pillar: payload.pillar || 'supervivencia',
    dayOfMonth:
      payload.dayOfMonth && payload.dayOfMonth >= 1 && payload.dayOfMonth <= 31
        ? Math.round(payload.dayOfMonth)
        : undefined,
    note: payload.note?.trim() || undefined,
    active: true,
    createdAt: new Date().toISOString(),
  };

  ws.fixedBills.push(bill);
  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateFixedBill(
  db: AppDatabase,
  id: string,
  payload: {
    name?: string;
    defaultAmount?: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
    dayOfMonth?: number | null;
    note?: string;
    active?: boolean;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.fixedBills)) ws.fixedBills = [];
  const bill = ws.fixedBills.find((b) => b.id === id);
  if (!bill) throw new Error('Pago fijo no encontrado.');

  lockDemoIfRealMutation(db);

  if (typeof payload.name === 'string' && payload.name.trim()) bill.name = payload.name.trim();
  if (payload.defaultAmount !== undefined) {
    bill.defaultAmount = round2(Math.max(0.01, Number(payload.defaultAmount) || 0));
  }
  if (payload.paymentMethod) {
    bill.paymentMethod = payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
  }
  if (payload.division) bill.division = payload.division;
  if (payload.hogarCategoryId !== undefined) {
    bill.hogarCategoryId = payload.hogarCategoryId || undefined;
  }
  if (payload.pillar) bill.pillar = payload.pillar;
  if (payload.dayOfMonth !== undefined) {
    if (!payload.dayOfMonth) delete bill.dayOfMonth;
    else bill.dayOfMonth = Math.min(31, Math.max(1, Math.round(payload.dayOfMonth)));
  }
  if (payload.note !== undefined) bill.note = payload.note.trim() || undefined;
  if (typeof payload.active === 'boolean') bill.active = payload.active;

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteFixedBill(db: AppDatabase, id: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.fixedBills)) ws.fixedBills = [];
  lockDemoIfRealMutation(db);
  ws.fixedBills = ws.fixedBills.filter((b) => b.id !== id);
  return syncActiveWorkspaceMirrors(db);
}

export function applyPayFixedBill(
  db: AppDatabase,
  monthKey: string,
  billId: string,
  opts?: {
    amount?: number;
    paymentMethod?: PaymentMethod;
    date?: string;
    note?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.fixedBills)) ws.fixedBills = [];
  const bill = ws.fixedBills.find((b) => b.id === billId);
  if (!bill) throw new Error('Pago fijo no encontrado.');

  const month = ensureMonthInWorkspace(ws, monthKey);
  const amt = round2(
    Math.max(0.01, Number(opts?.amount !== undefined ? opts.amount : bill.defaultAmount) || 0)
  );
  const method: PaymentMethod = opts?.paymentMethod
    ? opts.paymentMethod
    : bill.paymentMethod;
  const today = getTodayDateString();
  const entryDate =
    opts?.date && /^\d{4}-\d{2}-\d{2}$/.test(opts.date)
      ? opts.date
      : today.startsWith(monthKey)
        ? today
        : `${monthKey}-${String(bill.dayOfMonth || 1).padStart(2, '0')}`;

  lockDemoIfRealMutation(db);
  const nowIso = new Date().toISOString();

  month.entries.push({
    id: generateId(),
    monthKey,
    date: entryDate,
    createdAt: nowIso,
    type: 'expense',
    amount: amt,
    paymentMethod: method,
    concept: bill.name,
    division: bill.division || 'hogar',
    hogarCategoryId: bill.division === 'hogar' ? bill.hogarCategoryId : undefined,
    fixedBillId: bill.id,
    pillar: bill.pillar || 'supervivencia',
    note: opts?.note?.trim() || bill.note || 'Pago fijo mensual',
  });
  month.updatedAt = nowIso;

  appendHistoryCore(db, {
    monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'fixed_bill_applied',
    title: `Pago fijo aplicado (${ws.currencyCode}): ${bill.name}`,
    detail: `${method === 'transferencia' ? 'Transferencia' : 'Efectivo'} · -${ws.currencySymbol}${amt.toFixed(2)}`,
    amount: -amt,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyPayAllPendingFixedBills(
  db: AppDatabase,
  monthKey: string
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const month = ensureMonthInWorkspace(ws, monthKey);
  const status = computeFixedBillsStatus(ws.fixedBills || [], month);
  const pending = status.items.filter((i) => !i.isPaid);
  if (pending.length === 0) {
    return syncActiveWorkspaceMirrors(db);
  }

  lockDemoIfRealMutation(db);
  const nowIso = new Date().toISOString();
  const today = getTodayDateString();
  let totalApplied = 0;

  for (const item of pending) {
    const b = item.bill;
    const entryDate = today.startsWith(monthKey)
      ? today
      : `${monthKey}-${String(b.dayOfMonth || 1).padStart(2, '0')}`;
    month.entries.push({
      id: generateId(),
      monthKey,
      date: entryDate,
      createdAt: nowIso,
      type: 'expense',
      amount: b.defaultAmount,
      paymentMethod: b.paymentMethod,
      concept: b.name,
      division: b.division || 'hogar',
      hogarCategoryId: b.division === 'hogar' ? b.hogarCategoryId : undefined,
      fixedBillId: b.id,
      pillar: b.pillar || 'supervivencia',
      note: b.note || 'Pago fijo mensual (lote)',
    });
    totalApplied = round2(totalApplied + b.defaultAmount);
  }
  month.updatedAt = nowIso;

  appendHistoryCore(db, {
    monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'fixed_bill_applied',
    title: `${pending.length} pago(s) fijo(s) aplicados en ${monthKey}`,
    detail: `Total descontado: -${ws.currencySymbol}${totalApplied.toFixed(2)}`,
    amount: -totalApplied,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyCreateSavingsGoal(
  db: AppDatabase,
  payload: {
    name: string;
    targetAmount: number;
    targetDate?: string;
    color?: SavingsGoalColor;
    notes?: string;
    initialDeposit?: number;
    syncInitialToLedger?: boolean;
    paymentMethod?: PaymentMethod;
    monthKey?: string;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!payload.name?.trim()) {
    throw new Error('El nombre de la meta o alcancía es obligatorio.');
  }
  const target = round2(Math.max(0, Number(payload.targetAmount) || 0));
  if (target <= 0) {
    throw new Error('El monto objetivo debe ser mayor que cero.');
  }

  lockDemoIfRealMutation(db);
  if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];

  const nowIso = new Date().toISOString();
  const goal: SavingsGoal = {
    id: generateId(),
    name: payload.name.trim(),
    targetAmount: target,
    targetDate:
      payload.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.targetDate)
        ? payload.targetDate
        : undefined,
    color: payload.color || 'emerald',
    notes: payload.notes?.trim() || undefined,
    active: true,
    createdAt: nowIso,
    events: [],
  };

  ws.savingsGoals.push(goal);

  const initDep = round2(Math.max(0, Number(payload.initialDeposit) || 0));
  if (initDep > 0) {
    applyRecordSavingsGoalEvent(db, goal.id, {
      kind: 'deposit',
      amount: initDep,
      monthKey: payload.monthKey,
      paymentMethod: payload.paymentMethod,
      syncToLedger: Boolean(payload.syncInitialToLedger),
      note: 'Ahorro inicial',
    });
  } else {
    appendHistoryCore(db, {
      monthKey: payload.monthKey,
      currencyCode: ws.currencyCode,
      eventType: 'goal_created',
      title: `Nueva alcancía (${ws.currencyCode}): ${goal.name}`,
      detail: `Meta: ${ws.currencySymbol}${target.toFixed(2)}`,
      amount: target,
    });
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyUpdateSavingsGoal(
  db: AppDatabase,
  id: string,
  payload: {
    name?: string;
    targetAmount?: number;
    targetDate?: string | null;
    color?: SavingsGoalColor;
    notes?: string;
    active?: boolean;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];
  const goal = ws.savingsGoals.find((g) => g.id === id);
  if (!goal) throw new Error('Meta no encontrada.');

  lockDemoIfRealMutation(db);

  if (typeof payload.name === 'string' && payload.name.trim()) goal.name = payload.name.trim();
  if (payload.targetAmount !== undefined) {
    goal.targetAmount = round2(Math.max(0.01, Number(payload.targetAmount) || 0));
  }
  if (payload.targetDate !== undefined) {
    if (!payload.targetDate) delete goal.targetDate;
    else if (/^\d{4}-\d{2}-\d{2}$/.test(payload.targetDate)) goal.targetDate = payload.targetDate;
  }
  if (payload.color) goal.color = payload.color;
  if (payload.notes !== undefined) goal.notes = payload.notes.trim() || undefined;
  if (typeof payload.active === 'boolean') goal.active = payload.active;

  return syncActiveWorkspaceMirrors(db);
}

export function applyRecordSavingsGoalEvent(
  db: AppDatabase,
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
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];
  const goal = ws.savingsGoals.find((g) => g.id === id);
  if (!goal) throw new Error('Meta no encontrada.');

  const amt = round2(Math.max(0, Number(payload.amount) || 0));
  if (amt <= 0) throw new Error('El monto debe ser mayor que cero.');

  lockDemoIfRealMutation(db);

  const nowIso = new Date().toISOString();
  const dateStr =
    typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateString();
  const targetMk = payload.monthKey || dateStr.slice(0, 7) || getCurrentMonthKey();
  const method: PaymentMethod =
    payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';

  let linkedEntryId: string | undefined;
  let linkedMonthKey: string | undefined;

  if (payload.syncToLedger) {
    const mRec = ensureMonthInWorkspace(ws, targetMk);
    const entry: LedgerEntry = {
      id: generateId(),
      monthKey: targetMk,
      date: dateStr,
      createdAt: nowIso,
      type: payload.kind === 'deposit' ? 'expense' : 'income',
      amount: amt,
      paymentMethod: method,
      concept:
        payload.kind === 'deposit'
          ? `Apartado en alcancía: ${goal.name}`
          : `Retiro de alcancía: ${goal.name}`,
      division: payload.kind === 'deposit' ? 'bolsillo' : 'general',
      goalId: goal.id,
      pillar: payload.kind === 'deposit' ? 'patrimonio' : 'ingreso',
      note: payload.note?.trim() || undefined,
    };
    mRec.entries.push(entry);
    mRec.updatedAt = nowIso;
    linkedEntryId = entry.id;
    linkedMonthKey = targetMk;
  }

  const evRec: SavingsGoalEvent = {
    id: generateId(),
    date: dateStr,
    createdAt: nowIso,
    kind: payload.kind,
    amount: amt,
    paymentMethod: payload.syncToLedger ? method : undefined,
    syncedToLedger: Boolean(linkedEntryId),
    linkedMonthKey,
    linkedEntryId,
    note: payload.note?.trim() || undefined,
  };

  if (!Array.isArray(goal.events)) goal.events = [];
  goal.events.unshift(evRec);

  appendHistoryCore(db, {
    monthKey: targetMk,
    currencyCode: ws.currencyCode,
    eventType: 'goal_event',
    title:
      payload.kind === 'deposit'
        ? `Aporte a alcancía ${goal.name}: +${ws.currencySymbol}${amt.toFixed(2)}`
        : `Retiro de alcancía ${goal.name}: -${ws.currencySymbol}${amt.toFixed(2)}`,
    detail: payload.note?.trim() || goal.name,
    amount: payload.kind === 'deposit' ? amt : -amt,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteSavingsGoalEvent(
  db: AppDatabase,
  id: string,
  eventId: string
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];
  const goal = ws.savingsGoals.find((g) => g.id === id);
  if (!goal || !Array.isArray(goal.events)) throw new Error('Evento no encontrado.');

  const ev = goal.events.find((x) => x.id === eventId);
  if (!ev) throw new Error('Evento no encontrado.');

  lockDemoIfRealMutation(db);
  goal.events = goal.events.filter((x) => x.id !== eventId);

  if (ev.syncedToLedger && ev.linkedMonthKey && ev.linkedEntryId) {
    const mRec = ws.months[ev.linkedMonthKey];
    if (mRec) {
      mRec.entries = mRec.entries.filter((e) => e.id !== ev.linkedEntryId);
      mRec.updatedAt = new Date().toISOString();
    }
  }

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteSavingsGoal(db: AppDatabase, id: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.savingsGoals)) ws.savingsGoals = [];
  const goal = ws.savingsGoals.find((g) => g.id === id);
  if (!goal) throw new Error('Meta no encontrada.');

  lockDemoIfRealMutation(db);
  ws.savingsGoals = ws.savingsGoals.filter((g) => g.id !== id);

  appendHistoryCore(db, {
    currencyCode: ws.currencyCode,
    eventType: 'goal_removed',
    title: `Alcancía eliminada (${ws.currencyCode}): ${goal.name}`,
    detail: 'Retirada del listado de metas.',
  });

  return syncActiveWorkspaceMirrors(db);
}

/* =========================================================================
   v2.8.0 — Pago Mixto (Efectivo + Transferencia) y Fichas Rápidas Diarias
   ========================================================================= */

export function applyAddSplitEntry(
  db: AppDatabase,
  monthKey: string,
  payload: {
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
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  const month = ws.months[monthKey];
  if (!month) throw new Error('Mes no encontrado.');

  const efAmt = round2(Math.max(0, Number(payload.efectivoAmount) || 0));
  const trAmt = round2(Math.max(0, Number(payload.transferenciaAmount) || 0));
  const totalAmt = round2(efAmt + trAmt);

  if (totalAmt <= 0) {
    throw new Error('Ingresa un monto mayor que cero en Efectivo y/o Transferencia.');
  }
  if (!payload.concept?.trim()) {
    throw new Error('Escribe el concepto del movimiento.');
  }

  lockDemoIfRealMutation(db);

  const nowIso = new Date().toISOString();
  const dateStr =
    typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : getTodayDateString().startsWith(monthKey)
        ? getTodayDateString()
        : `${monthKey}-01`;

  const entryType: EntryType = payload.type === 'income' ? 'income' : 'expense';
  const division = entryType === 'income' ? 'general' : payload.division || 'hogar';
  const pillar: KakeiboPillar =
    entryType === 'income' ? 'ingreso' : payload.pillar || 'supervivencia';
  const splitGroupId = efAmt > 0 && trAmt > 0 ? generateId() : undefined;
  const baseConcept = payload.concept.trim();
  const splitDetailNote =
    efAmt > 0 && trAmt > 0
      ? `Operación mixta total ${ws.currencySymbol}${totalAmt.toFixed(2)} (Efec: ${ws.currencySymbol}${efAmt.toFixed(2)} + Transf: ${ws.currencySymbol}${trAmt.toFixed(2)})${payload.note?.trim() ? ` · ${payload.note.trim()}` : ''}`
      : payload.note?.trim() || undefined;

  if (efAmt > 0) {
    month.entries.push({
      id: generateId(),
      monthKey,
      date: dateStr,
      createdAt: nowIso,
      type: entryType,
      amount: efAmt,
      paymentMethod: 'efectivo',
      concept: efAmt > 0 && trAmt > 0 ? `${baseConcept} (Parte Efectivo)` : baseConcept,
      division,
      hogarCategoryId: division === 'hogar' ? payload.hogarCategoryId || undefined : undefined,
      investmentId: division === 'inversiones' ? payload.investmentId || undefined : undefined,
      debtId: division === 'deudas' ? payload.debtId || undefined : undefined,
      splitGroupId,
      pillar,
      note: splitDetailNote,
    });
  }

  if (trAmt > 0) {
    month.entries.push({
      id: generateId(),
      monthKey,
      date: dateStr,
      createdAt: nowIso,
      type: entryType,
      amount: trAmt,
      paymentMethod: 'transferencia',
      concept: efAmt > 0 && trAmt > 0 ? `${baseConcept} (Parte Transf.)` : baseConcept,
      division,
      hogarCategoryId: division === 'hogar' ? payload.hogarCategoryId || undefined : undefined,
      investmentId: division === 'inversiones' ? payload.investmentId || undefined : undefined,
      debtId: division === 'deudas' ? payload.debtId || undefined : undefined,
      splitGroupId,
      pillar,
      note: splitDetailNote,
    });
  }

  month.updatedAt = nowIso;

  appendHistoryCore(db, {
    monthKey,
    currencyCode: ws.currencyCode,
    eventType: 'split_entry_added',
    title: `${entryType === 'income' ? 'Ingreso mixto' : 'Pago mixto'}: ${baseConcept} (${ws.currencySymbol}${totalAmt.toFixed(2)})`,
    detail: `Efectivo: ${ws.currencySymbol}${efAmt.toFixed(2)} · Transferencia: ${ws.currencySymbol}${trAmt.toFixed(2)}`,
    amount: entryType === 'income' ? totalAmt : -totalAmt,
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyCreateQuickPreset(
  db: AppDatabase,
  payload: {
    name: string;
    defaultAmount?: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
  }
): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!payload.name?.trim()) throw new Error('Escribe un nombre corto para la ficha rápida.');

  lockDemoIfRealMutation(db);
  if (!Array.isArray(ws.quickPresets)) ws.quickPresets = [];

  const amt = round2(Math.max(0, Number(payload.defaultAmount) || 0));
  ws.quickPresets.push({
    id: generateId(),
    name: payload.name.trim(),
    defaultAmount: amt > 0 ? amt : undefined,
    paymentMethod: payload.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo',
    division: payload.division || 'hogar',
    hogarCategoryId:
      (payload.division || 'hogar') === 'hogar' ? payload.hogarCategoryId || undefined : undefined,
    pillar: payload.pillar || 'supervivencia',
    createdAt: new Date().toISOString(),
  });

  return syncActiveWorkspaceMirrors(db);
}

export function applyDeleteQuickPreset(db: AppDatabase, id: string): AppDatabase {
  const ws = db.currencyWorkspaces[db.profile.currencyCode];
  if (!Array.isArray(ws.quickPresets)) ws.quickPresets = [];
  lockDemoIfRealMutation(db);
  ws.quickPresets = ws.quickPresets.filter((p) => p.id !== id);
  return syncActiveWorkspaceMirrors(db);
}

