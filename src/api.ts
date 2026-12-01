import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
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
import { desktopEngine } from './desktopEngine';

const LOCAL_MIRROR_KEY = 'neon_kakeibo_mirror_v2';

function getNativeBackupConfig(): AutoBackupConfig {
  return {
    enabled: false,
    frequency: 'weekly',
    dayOfWeek: 6,
    dayOfMonth: 1,
    hour: 20,
    minute: 0,
    targetDir: '',
    maxBackups: 12,
    runOnStartupIfMissed: false,
    taskRegistered: false,
  };
}

export interface DesktopInfo {
  isDesktop: boolean;
  platform?: 'android' | 'ios' | 'linux' | 'windows' | 'web';
  storagePath?: string;
  dataDir?: string;
}

let resolvedDesktopInfo: DesktopInfo | null = null;
let heartbeatStarted = false;

export async function getDesktopInfo(): Promise<DesktopInfo> {
  if (resolvedDesktopInfo) return resolvedDesktopInfo;
  if (Capacitor.isNativePlatform()) {
    const nativePlatform = Capacitor.getPlatform();
    resolvedDesktopInfo = {
      isDesktop: true,
      platform: nativePlatform === 'android' ? 'android' : 'ios',
    };
    return resolvedDesktopInfo;
  }
  try {
    const res = await fetch('/api/desktop/info');
    if (res.ok) {
      const data = await res.json();
      if (data && data.isDesktop === true) {
        resolvedDesktopInfo = {
          isDesktop: true,
          storagePath: data.storagePath,
          dataDir: data.dataDir,
        };
        startDesktopHeartbeat();
        return resolvedDesktopInfo;
      }
    }
  } catch {
    // Not in desktop exe
  }
  resolvedDesktopInfo = { isDesktop: false };
  return resolvedDesktopInfo;
}

function startDesktopHeartbeat(): void {
  if (heartbeatStarted) return;
  heartbeatStarted = true;

  try {
    const es = new EventSource('/api/desktop/events');
    window.addEventListener('pagehide', () => {
      es.close();
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/desktop/window-closed', '');
      }
    });
  } catch {
    const ping = () => {
      fetch('/api/desktop/ping', { method: 'POST', keepalive: true }).catch(() => {});
    };
    ping();
    window.setInterval(ping, 3000);
  }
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

  openDataFolder: async (): Promise<void> => {
    if (Capacitor.isNativePlatform()) return;
    await fetch('/api/desktop/open-folder', { method: 'POST' });
  },

  getBackupConfig: async (): Promise<AutoBackupConfig> => {
    if (Capacitor.isNativePlatform()) return getNativeBackupConfig();
    const info = await getDesktopInfo();
    const url = info.isDesktop ? '/api/desktop/backup/config' : '/api/backup/config';
    return requestRawJson<AutoBackupConfig>(url);
  },

  saveBackupConfig: async (payload: Partial<AutoBackupConfig>): Promise<AutoBackupConfig> => {
    if (Capacitor.isNativePlatform()) {
      return { ...getNativeBackupConfig(), ...payload, enabled: false, taskRegistered: false };
    }
    const info = await getDesktopInfo();
    const url = info.isDesktop ? '/api/desktop/backup/config' : '/api/backup/config';
    return requestRawJson<AutoBackupConfig>(url, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  pickBackupFolder: async (): Promise<{ cancelled: boolean; path?: string }> => {
    const info = await getDesktopInfo();
    if (!info.isDesktop || info.platform === 'android' || info.platform === 'ios') {
      return { cancelled: true };
    }
    return requestRawJson<{ cancelled: boolean; path?: string }>(
      '/api/desktop/backup/pick-folder',
      { method: 'POST' }
    );
  },

  runBackupNow: async (): Promise<{
    ok: boolean;
    filePath?: string;
    config: AutoBackupConfig;
  }> => {
    if (Capacitor.isNativePlatform()) {
      const db = await desktopEngine.getState();
      const fileName = `neon-kakeibo-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
      const saved = await Filesystem.writeFile({
        path: fileName,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        data: JSON.stringify(db, null, 2),
      });
      await Share.share({
        title: 'Respaldo de Neon Kakeibo',
        text: 'Guarda esta copia en un lugar seguro.',
        files: [saved.uri],
        dialogTitle: 'Guardar o compartir respaldo',
      });
      return { ok: true, filePath: saved.uri, config: getNativeBackupConfig() };
    }
    const info = await getDesktopInfo();
    const url = info.isDesktop ? '/api/desktop/backup/run-now' : '/api/backup/run-now';
    return requestRawJson<{ ok: boolean; filePath?: string; config: AutoBackupConfig }>(url, {
      method: 'POST',
    });
  },

  openBackupFolder: async (): Promise<void> => {
    const info = await getDesktopInfo();
    if (info.isDesktop && info.platform !== 'android' && info.platform !== 'ios') {
      await fetch('/api/desktop/backup/open-folder', { method: 'POST' });
    }
  },

  getState: async () => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.getState();
    return requestJson<AppDatabase>('/api/state');
  },

  selectCurrency: async (currencyCode: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.selectCurrency(currencyCode);
    return requestJson<AppDatabase>('/api/currency/select', {
      method: 'PUT',
      body: JSON.stringify({ currencyCode }),
    });
  },

  updateEnabledCurrencies: async (enabledCurrencies: string[], activeCurrency?: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) {
      return desktopEngine.updateEnabledCurrencies(enabledCurrencies, activeCurrency);
    }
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateProfile(payload);
    return requestJson<AppDatabase>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  ensureMonth: async (monthKey: string, bringCarryoverFrom?: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.ensureMonth(monthKey, bringCarryoverFrom);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateMonthPlan(monthKey, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.addEntry(monthKey, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateEntry(monthKey, entryId, payload);
    return requestJson<AppDatabase>(`/api/months/${monthKey}/entries/${entryId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteEntry: async (monthKey: string, entryId: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteEntry(monthKey, entryId);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.adjustGeneralBalance(monthKey, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.createInvestment(payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateInvestment(id, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.recordInvestmentEvent(id, payload);
    return requestJson<AppDatabase>(`/api/investments/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteInvestmentEvent: async (id: string, eventId: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteInvestmentEvent(id, eventId);
    return requestJson<AppDatabase>(`/api/investments/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteInvestment: async (id: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteInvestment(id);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.createDebt(payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateDebt(id, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.recordDebtEvent(id, payload);
    return requestJson<AppDatabase>(`/api/debts/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteDebtEvent: async (id: string, eventId: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteDebtEvent(id, eventId);
    return requestJson<AppDatabase>(`/api/debts/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteDebt: async (id: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteDebt(id);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.createFixedBill(payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateFixedBill(id, payload);
    return requestJson<AppDatabase>(`/api/fixed-bills/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteFixedBill: async (id: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteFixedBill(id);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.payFixedBill(monthKey, billId, opts);
    return requestJson<AppDatabase>(
      `/api/months/${monthKey}/fixed-bills/${billId}/pay`,
      {
        method: 'POST',
        body: JSON.stringify(opts || {}),
      }
    );
  },

  payAllPendingFixedBills: async (monthKey: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.payAllPendingFixedBills(monthKey);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.createSavingsGoal(payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateSavingsGoal(id, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.recordSavingsGoalEvent(id, payload);
    return requestJson<AppDatabase>(`/api/goals/${id}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteSavingsGoalEvent: async (id: string, eventId: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteSavingsGoalEvent(id, eventId);
    return requestJson<AppDatabase>(`/api/goals/${id}/events/${eventId}`, {
      method: 'DELETE',
    });
  },

  deleteSavingsGoal: async (id: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteSavingsGoal(id);
    return requestJson<AppDatabase>(`/api/goals/${id}`, { method: 'DELETE' });
  },

  updateExchangeRate: async (payload: {
    currencyCode: string;
    rateEfectivo: number;
    rateTransferencia?: number;
    useSeparateChannels?: boolean;
    note?: string;
  }) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.updateExchangeRate(payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.executeCurrencyExchange(payload);
    return requestJson<AppDatabase>('/api/exchange/execute', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loadDemo: async () => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.loadDemo();
    return requestJson<AppDatabase>('/api/demo', { method: 'POST' });
  },

  resetDatabase: async () => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.resetDatabase();
    return requestJson<AppDatabase>('/api/reset', { method: 'POST' });
  },

  importBackup: async (backup: AppDatabase) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.importBackup(backup);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.addSplitEntry(monthKey, payload);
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
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.createQuickPreset(payload);
    return requestJson<AppDatabase>('/api/quick-presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteQuickPreset: async (id: string) => {
    const info = await getDesktopInfo();
    if (info.isDesktop) return desktopEngine.deleteQuickPreset(id);
    return requestJson<AppDatabase>(`/api/quick-presets/${id}`, {
      method: 'DELETE',
    });
  },
};
