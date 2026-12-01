import { HogarCategoryDef } from '../shared/hogarCategories';
import {
  AppDatabase,
  AppThemeId,
  AutoBackupConfig,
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

const LOCAL_MIRROR_KEY = 'neon_kakeibo_mirror_v2';

export interface DesktopInfo {
  isDesktop: boolean;
  storagePath?: string;
  dataDir?: string;
}

export async function getDesktopInfo(): Promise<DesktopInfo> {
  return { isDesktop: false };
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    let errMsg = `Error HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  const data = (await res.json()) as T;
  try {
    localStorage.setItem(LOCAL_MIRROR_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
  return data;
}

async function requestRawJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    let errMsg = `Error HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) errMsg = body.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }

  return (await res.json()) as T;
}

export const api = {
  getDesktopInfo,

  openDataFolder: async (): Promise<void> => {},

  getBackupConfig: async (): Promise<AutoBackupConfig> => {
    return requestRawJson<AutoBackupConfig>('/api/backup/config');
  },

  saveBackupConfig: async (payload: Partial<AutoBackupConfig>): Promise<AutoBackupConfig> => {
    return requestRawJson<AutoBackupConfig>('/api/backup/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  pickBackupFolder: async (): Promise<{ cancelled: boolean; path?: string }> => ({
    cancelled: true,
  }),

  runBackupNow: async (): Promise<{
    ok: boolean;
    filePath?: string;
    config: AutoBackupConfig;
  }> => {
    return requestRawJson<{ ok: boolean; filePath?: string; config: AutoBackupConfig }>('/api/backup/run-now', {
      method: 'POST',
    });
  },

  openBackupFolder: async (): Promise<void> => {},

  getState: async () => {
    return requestJson<AppDatabase>('/api/state');
  },

  selectCurrency: async (currencyCode: string) => {
    return requestJson<AppDatabase>('/api/currency/select', {
      method: 'PUT',
      body: JSON.stringify({ currencyCode }),
    });
  },

  updateEnabledCurrencies: async (enabledCurrencies: string[], activeCurrency?: string) => {
    return requestJson<AppDatabase>('/api/currency/enabled', {
      method: 'PUT',
      body: JSON.stringify({ enabledCurrencies, activeCurrency }),
    });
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
    return requestJson<AppDatabase>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  ensureMonth: async (monthKey: string, bringCarryoverFrom?: string) => {
    return requestJson<AppDatabase>(`/api/months/${monthKey}/ensure`, {
      method: 'POST',
      body: JSON.stringify({ bringCarryoverFrom }),
    });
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
    return requestJson<AppDatabase>(`/api/months/${monthKey}/plan`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/months/${monthKey}/entries`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/months/${monthKey}/entries/${entryId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteEntry: async (monthKey: string, entryId: string) => {
    return requestJson<AppDatabase>(`/api/months/${monthKey}/entries/${entryId}`, {
      method: 'DELETE',
    });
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
    return requestJson<AppDatabase>(`/api/months/${monthKey}/adjust-balance`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>('/api/investments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/investments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/investments/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteInvestmentEvent: async (id: string, eventId: string) => {
    return requestJson<AppDatabase>(`/api/investments/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteInvestment: async (id: string) => {
    return requestJson<AppDatabase>(`/api/investments/${id}`, { method: 'DELETE' });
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
    return requestJson<AppDatabase>('/api/debts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/debts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/debts/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteDebtEvent: async (id: string, eventId: string) => {
    return requestJson<AppDatabase>(`/api/debts/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteDebt: async (id: string) => {
    return requestJson<AppDatabase>(`/api/debts/${id}`, { method: 'DELETE' });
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
    return requestJson<AppDatabase>('/api/fixed-bills', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/fixed-bills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteFixedBill: async (id: string) => {
    return requestJson<AppDatabase>(`/api/fixed-bills/${id}`, { method: 'DELETE' });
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
    return requestJson<AppDatabase>(
      `/api/months/${monthKey}/fixed-bills/${billId}/pay`,
      {
        method: 'POST',
        body: JSON.stringify(opts || {}),
      }
    );
  },

  payAllPendingFixedBills: async (monthKey: string) => {
    return requestJson<AppDatabase>(`/api/months/${monthKey}/fixed-bills/pay-all`, {
      method: 'POST',
    });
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
    return requestJson<AppDatabase>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/goals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>(`/api/goals/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteSavingsGoalEvent: async (id: string, eventId: string) => {
    return requestJson<AppDatabase>(`/api/goals/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteSavingsGoal: async (id: string) => {
    return requestJson<AppDatabase>(`/api/goals/${id}`, { method: 'DELETE' });
  },

  updateExchangeRate: async (payload: {
    currencyCode: string;
    rateEfectivo: number;
    rateTransferencia?: number;
    useSeparateChannels?: boolean;
    note?: string;
  }) => {
    return requestJson<AppDatabase>('/api/exchange/rate', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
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
    return requestJson<AppDatabase>('/api/exchange/execute', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loadDemo: async () => {
    return requestJson<AppDatabase>('/api/demo', { method: 'POST' });
  },

  resetDatabase: async () => {
    return requestJson<AppDatabase>('/api/reset', { method: 'POST' });
  },

  importBackup: async (backup: AppDatabase) => {
    return requestJson<AppDatabase>('/api/import', {
      method: 'POST',
      body: JSON.stringify(backup),
    });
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
    return requestJson<AppDatabase>(`/api/months/${monthKey}/entries/split`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createQuickPreset: async (payload: {
    name: string;
    defaultAmount?: number;
    paymentMethod?: PaymentMethod;
    division?: string;
    hogarCategoryId?: string;
    pillar?: KakeiboPillar;
  }) => {
    return requestJson<AppDatabase>('/api/quick-presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteQuickPreset: async (id: string) => {
    return requestJson<AppDatabase>(`/api/quick-presets/${id}`, {
      method: 'DELETE',
    });
  },
};
