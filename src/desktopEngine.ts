import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import {
  appendHistoryCore,
  applyAddEntry,
  applyAddSplitEntry,
  applyAdjustBalance,
  applyCreateDebt,
  applyCreateFixedBill,
  applyCreateInvestment,
  applyCreateQuickPreset,
  applyCreateSavingsGoal,
  applyDeleteDebt,
  applyDeleteDebtEvent,
  applyDeleteEntry,
  applyDeleteFixedBill,
  applyDeleteInvestment,
  applyDeleteInvestmentEvent,
  applyDeleteQuickPreset,
  applyDeleteSavingsGoal,
  applyDeleteSavingsGoalEvent,
  applyEnsureMonth,
  applyExecuteCurrencyExchange,
  applyExitDemoReset,
  applyPayAllPendingFixedBills,
  applyPayFixedBill,
  applyRecordDebtEvent,
  applyRecordInvestmentEvent,
  applyRecordSavingsGoalEvent,
  applySelectCurrency,
  applyStartOneTimeDemo,
  applyUpdateDebt,
  applyUpdateEnabledCurrencies,
  applyUpdateEntry,
  applyUpdateExchangeRate,
  applyUpdateFixedBill,
  applyUpdateInvestment,
  applyUpdateMonthPlan,
  applyUpdateProfile,
  applyUpdateSavingsGoal,
  createInitialDatabaseCore,
  normalizeDatabaseCore,
} from '../shared/ledgerCore';
import { HogarCategoryDef } from '../shared/hogarCategories';
import {
  AppDatabase,
  AppThemeId,
  BudgetRuleConfig,
  DebtEventKind,
  DebtInterestMode,
  DebtKind,
  DebtPriority,
  EntryType,
  InvestmentCategory,
  InvestmentEventKind,
  InvestmentLiquidity,
  InvestmentMode,
  InvestmentProductItem,
  InvestmentRiskLevel,
  KakeiboPillar,
  MonthAllocations,
  MonthReflection,
  PaymentCollectionMode,
  PaymentMethod,
  SavingsGoalColor,
  SavingsGoalEventKind,
  TransferDirection,
} from '../shared/types';

let cachedDb: AppDatabase | null = null;
const CAPACITOR_DB_PATH = 'NeonKakeibo/kakeibo-store.json';

async function loadDesktopDb(): Promise<AppDatabase> {
  if (cachedDb) return structuredClone(cachedDb);

  if (Capacitor.isNativePlatform()) {
    try {
      const saved = await Filesystem.readFile({
        path: CAPACITOR_DB_PATH,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      });
      const savedText = typeof saved.data === 'string' ? saved.data : await saved.data.text();
      if (savedText.trim()) {
        cachedDb = normalizeDatabaseCore(JSON.parse(savedText) as Partial<AppDatabase>);
        return structuredClone(cachedDb);
      }
    } catch {
      // If the app file is missing, attempt recovery from the older WebView mirror.
    }

    try {
      const mirror = localStorage.getItem('neon_kakeibo_mirror_v2');
      if (mirror) {
        cachedDb = normalizeDatabaseCore(JSON.parse(mirror) as Partial<AppDatabase>);
        await Filesystem.writeFile({
          path: CAPACITOR_DB_PATH,
          directory: Directory.Data,
          encoding: Encoding.UTF8,
          recursive: true,
          data: JSON.stringify(cachedDb, null, 2),
        });
        return structuredClone(cachedDb);
      }
    } catch {
      // Start with a clean database only if neither private storage nor its mirror can be read.
    }

    return saveDesktopDb(createInitialDatabaseCore());
  }

  const res = await fetch('/api/desktop/db');
  if (res.ok) {
    const text = await res.text();
    if (text && text.trim() && text.trim() !== 'null') {
      try {
        const parsed = JSON.parse(text) as Partial<AppDatabase>;
        cachedDb = normalizeDatabaseCore(parsed);
        return structuredClone(cachedDb);
      } catch {
        // Fallback if empty
      }
    }
  }
  const initial = createInitialDatabaseCore();
  await saveDesktopDb(initial);
  return structuredClone(initial);
}

async function saveDesktopDb(db: AppDatabase): Promise<AppDatabase> {
  db.lastUpdatedAt = new Date().toISOString();
  const normalized = normalizeDatabaseCore(db);
  cachedDb = structuredClone(normalized);

  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.writeFile({
        path: CAPACITOR_DB_PATH,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
        recursive: true,
        data: JSON.stringify(normalized, null, 2),
      });
      try {
        localStorage.setItem('neon_kakeibo_mirror_v2', JSON.stringify(normalized));
      } catch {
        // Private app storage remains the source of truth if the mirror is full.
      }
      return structuredClone(normalized);
    } catch (err: unknown) {
      cachedDb = null;
      throw new Error(
        err instanceof Error
          ? `No se pudo guardar en el almacenamiento de la app: ${err.message}`
          : 'No se pudo guardar en el almacenamiento de la app.'
      );
    }
  }

  const res = await fetch('/api/desktop/db', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(normalized, null, 2),
  });
  if (!res.ok) {
    throw new Error('No se pudo guardar en el disco local.');
  }
  try {
    localStorage.setItem('neon_kakeibo_mirror_v2', JSON.stringify(normalized));
  } catch {
    // ignore
  }
  return structuredClone(normalized);
}

export const desktopEngine = {
  getState: () => loadDesktopDb(),

  selectCurrency: async (currencyCode: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applySelectCurrency(db, currencyCode));
  },

  updateEnabledCurrencies: async (enabledCurrencies: string[], activeCurrency?: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateEnabledCurrencies(db, enabledCurrencies, activeCurrency));
  },

  updateProfile: async (payload: {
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
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateProfile(db, payload));
  },

  ensureMonth: async (monthKey: string, bringCarryoverFrom?: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyEnsureMonth(db, monthKey, bringCarryoverFrom));
  },

  updateMonthPlan: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateMonthPlan(db, monthKey, payload));
  },

  addEntry: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyAddEntry(db, monthKey, payload));
  },

  updateEntry: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateEntry(db, monthKey, entryId, payload));
  },

  deleteEntry: async (monthKey: string, entryId: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteEntry(db, monthKey, entryId));
  },

  adjustGeneralBalance: async (
    monthKey: string,
    payload: {
      mode: 'delta' | 'target';
      paymentMethod?: PaymentMethod;
      delta?: number;
      targetBalance?: number;
      reason?: string;
      date?: string;
    }
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyAdjustBalance(db, monthKey, payload));
  },

  createInvestment: async (payload: {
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
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyCreateInvestment(db, payload));
  },

  updateInvestment: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateInvestment(db, id, payload));
  },

  recordInvestmentEvent: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyRecordInvestmentEvent(db, id, payload));
  },

  deleteInvestmentEvent: async (id: string, eventId: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteInvestmentEvent(db, id, eventId));
  },

  deleteInvestment: async (id: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteInvestment(db, id));
  },

  createDebt: async (payload: {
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
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyCreateDebt(db, payload));
  },

  updateDebt: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateDebt(db, id, payload));
  },

  recordDebtEvent: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyRecordDebtEvent(db, id, payload));
  },

  deleteDebtEvent: async (id: string, eventId: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteDebtEvent(db, id, eventId));
  },

  deleteDebt: async (id: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteDebt(db, id));
  },

  createFixedBill: async (payload: {
    name: string;
    defaultAmount: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
    dayOfMonth?: number;
    note?: string;
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyCreateFixedBill(db, payload));
  },

  updateFixedBill: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateFixedBill(db, id, payload));
  },

  deleteFixedBill: async (id: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteFixedBill(db, id));
  },

  payFixedBill: async (
    monthKey: string,
    billId: string,
    opts?: {
      amount?: number;
      paymentMethod?: PaymentMethod;
      date?: string;
      note?: string;
    }
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyPayFixedBill(db, monthKey, billId, opts));
  },

  payAllPendingFixedBills: async (monthKey: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyPayAllPendingFixedBills(db, monthKey));
  },

  createSavingsGoal: async (payload: {
    name: string;
    targetAmount: number;
    targetDate?: string;
    color?: SavingsGoalColor;
    notes?: string;
    initialDeposit?: number;
    syncInitialToLedger?: boolean;
    paymentMethod?: PaymentMethod;
    monthKey?: string;
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyCreateSavingsGoal(db, payload));
  },

  updateSavingsGoal: async (
    id: string,
    payload: {
      name?: string;
      targetAmount?: number;
      targetDate?: string | null;
      color?: SavingsGoalColor;
      notes?: string;
      active?: boolean;
    }
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateSavingsGoal(db, id, payload));
  },

  recordSavingsGoalEvent: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyRecordSavingsGoalEvent(db, id, payload));
  },

  deleteSavingsGoalEvent: async (id: string, eventId: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteSavingsGoalEvent(db, id, eventId));
  },

  deleteSavingsGoal: async (id: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteSavingsGoal(db, id));
  },

  updateExchangeRate: async (payload: {
    currencyCode: string;
    rateEfectivo: number;
    rateTransferencia?: number;
    useSeparateChannels?: boolean;
    note?: string;
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyUpdateExchangeRate(db, payload));
  },

  executeCurrencyExchange: async (payload: {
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
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyExecuteCurrencyExchange(db, payload));
  },

  loadDemo: async () => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyStartOneTimeDemo(db));
  },

  resetDatabase: async () => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyExitDemoReset(db));
  },

  importBackup: async (incoming: AppDatabase) => {
    appendHistoryCore(incoming, {
      eventType: 'backup_restored',
      title: 'Respaldo restaurado exitosamente',
      detail: 'Se importó el registro histórico completo de la libreta.',
    });
    return saveDesktopDb(incoming);
  },

  addSplitEntry: async (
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
  ) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyAddSplitEntry(db, monthKey, payload));
  },

  createQuickPreset: async (payload: {
    name: string;
    defaultAmount?: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
  }) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyCreateQuickPreset(db, payload));
  },

  deleteQuickPreset: async (id: string) => {
    const db = await loadDesktopDb();
    return saveDesktopDb(applyDeleteQuickPreset(db, id));
  },
};
