import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  Package,
  Plus,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  BudgetRuleAnalytics,
  DEFAULT_EXPECTED_ROI_PCT,
  DEFAULT_RISK_DRAWDOWN_PCT,
  InvestmentPerformanceMetrics,
  MonthComputedSummary,
  computePortfolioAnalytics,
  convertCurrencyAmount,
  getTodayDateString,
  inferDefaultLiquidityByCategory,
  inferDefaultRiskByCategory,
  resolveProductUnitSalePrice,
  round2,
} from '../../shared/calculations';
import {
  InvestmentCategory,
  InvestmentDefinition,
  InvestmentEventKind,
  InvestmentLiquidity,
  InvestmentMode,
  InvestmentProductItem,
  InvestmentRiskLevel,
  ManualCurrencyRate,
  MonthRecord,
  PaymentCollectionMode,
  PaymentMethod,
} from '../../shared/types';
import {
  CURRENCY_OPTIONS,
  INVESTMENT_CATEGORIES,
  INVESTMENT_EVENT_META,
  INVESTMENT_LIQUIDITY_META,
  INVESTMENT_RISK_META,
  findCurrencyOption,
  formatMoney,
  formatShortDate,
  getPaymentMethodLabel,
} from '../utils/format';

interface InvestmentsTabProps {
  monthKey: string;
  currencyCode: string;
  enabledCurrencies: string[];
  exchangeRates: Record<string, ManualCurrencyRate>;
  monthsMap: Record<string, MonthRecord>;
  investments: InvestmentDefinition[];
  summary: MonthComputedSummary;
  budgetRuleAnalytics?: BudgetRuleAnalytics;
  onNavigateEnvelopeRule?: () => void;
  allTimeTotals: Record<string, number>;
  currencySymbol: string;
  onCreateInvestment: (payload: {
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
  }) => Promise<void>;
  onUpdateInvestment: (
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
    }
  ) => Promise<void>;
  onRecordInvestmentEvent: (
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
  ) => Promise<void>;
  onDeleteInvestmentEvent: (id: string, eventId: string) => Promise<void>;
  onDeleteInvestment: (id: string) => Promise<void>;
  onQuickContribute: (
    investment: InvestmentDefinition,
    amount: number,
    paymentMethod: PaymentMethod
  ) => Promise<void>;
}

interface ProductDraft {
  id: string;
  name: string;
  purchaseCurrency: string;
  quantityStr: string;
  unitLabel: string;
  unitCostStr: string;
  extraCostStr: string;
  salePrices: Record<string, string>;
  transferSalePrices: Record<string, string>;
  transferSurchargeStr: string;
}

type PortfolioFilter = 'all' | 'merchandise' | 'general' | 'profitable' | 'alert';

const RISK_ORDER: InvestmentRiskLevel[] = ['bajo', 'moderado', 'alto', 'especulativo'];
const LIQUIDITY_ORDER: InvestmentLiquidity[] = [
  'inmediata',
  'corto_plazo',
  'mediano_plazo',
  'largo_plazo',
];

function createEmptyProductDraft(defaultBuyCurrency: string): ProductDraft {
  const initialPrices: Record<string, string> = {
    CUP: '',
  };
  if (defaultBuyCurrency !== 'CUP') {
    initialPrices[defaultBuyCurrency] = '';
  } else {
    initialPrices['USD'] = '';
  }
  return {
    id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    purchaseCurrency: defaultBuyCurrency,
    quantityStr: '',
    unitLabel: 'uds',
    unitCostStr: '',
    extraCostStr: '',
    salePrices: initialPrices,
    transferSalePrices: {},
    transferSurchargeStr: '',
  };
}

function productItemToDraft(p: InvestmentProductItem): ProductDraft {
  const prices: Record<string, string> = {};
  const entries = Object.entries(p.salePricesByCurrency || {});
  if (entries.length === 0) {
    prices['CUP'] = '';
    if (p.purchaseCurrency !== 'CUP') prices[p.purchaseCurrency] = '';
  } else {
    for (const [c, val] of entries) {
      prices[c] = val > 0 ? String(val) : '';
    }
  }
  const trPrices: Record<string, string> = {};
  for (const [c, val] of Object.entries(p.transferSalePricesByCurrency || {})) {
    if (val > 0) trPrices[c] = String(val);
  }
  return {
    id: p.id,
    name: p.name,
    purchaseCurrency: p.purchaseCurrency || 'CUP',
    quantityStr: String(p.quantityBought || ''),
    unitLabel: p.unitLabel || 'uds',
    unitCostStr: String(p.unitPurchaseCost || ''),
    extraCostStr: p.extraCost ? String(p.extraCost) : '',
    salePrices: prices,
    transferSalePrices: trPrices,
    transferSurchargeStr:
      p.transferSurchargePercent && p.transferSurchargePercent > 0
        ? String(p.transferSurchargePercent)
        : '',
  };
}

function draftsToProductItems(drafts: ProductDraft[]): Partial<InvestmentProductItem>[] {
  return drafts
    .filter((d) => d.name.trim().length > 0)
    .map((d) => {
      const salePricesByCurrency: Record<string, number> = {};
      for (const [curr, raw] of Object.entries(d.salePrices)) {
        const num = round2(Math.max(0, parseFloat(raw) || 0));
        if (num > 0) salePricesByCurrency[curr.toUpperCase()] = num;
      }
      const transferSalePricesByCurrency: Record<string, number> = {};
      for (const [curr, raw] of Object.entries(d.transferSalePrices || {})) {
        const num = round2(Math.max(0, parseFloat(raw) || 0));
        if (num > 0) transferSalePricesByCurrency[curr.toUpperCase()] = num;
      }
      const trSurcharge = round2(Math.max(0, parseFloat(d.transferSurchargeStr) || 0));
      return {
        id: d.id,
        name: d.name.trim(),
        purchaseCurrency: d.purchaseCurrency,
        quantityBought: round2(Math.max(0, parseFloat(d.quantityStr) || 0)),
        unitLabel: d.unitLabel.trim() || 'uds',
        unitPurchaseCost: round2(Math.max(0, parseFloat(d.unitCostStr) || 0)),
        extraCost: round2(Math.max(0, parseFloat(d.extraCostStr) || 0)),
        salePricesByCurrency,
        transferSalePricesByCurrency:
          Object.keys(transferSalePricesByCurrency).length > 0
            ? transferSalePricesByCurrency
            : undefined,
        transferSurchargePercent: trSurcharge > 0 ? trSurcharge : undefined,
      };
    });
}

function getPortfolioRiskLabel(score: number): {
  label: string;
  colorClass: string;
} {
  if (score <= 28) return { label: 'Bajo', colorClass: 'text-emerald' };
  if (score <= 55) return { label: 'Moderado', colorClass: 'text-cyan' };
  if (score <= 78) return { label: 'Alto', colorClass: 'text-amber' };
  return { label: 'Muy Alto', colorClass: 'text-magenta' };
}

export const InvestmentsTab: React.FC<InvestmentsTabProps> = ({
  monthKey,
  currencyCode,
  enabledCurrencies,
  exchangeRates,
  monthsMap,
  investments,
  summary,
  budgetRuleAnalytics,
  onNavigateEnvelopeRule,
  currencySymbol,
  onCreateInvestment,
  onUpdateInvestment,
  onRecordInvestmentEvent,
  onDeleteInvestmentEvent,
  onDeleteInvestment,
  onQuickContribute,
}) => {
  const selectableCurrencies = useMemo(() => {
    const baseSet = new Set(['CUP', 'USD', 'MLC', 'EUR', ...enabledCurrencies]);
    for (const c of CURRENCY_OPTIONS) baseSet.add(c.code);
    return Array.from(baseSet);
  }, [enabledCurrencies]);

  const quickSaleCurrencies = useMemo(() => {
    return Array.from(new Set(['CUP', 'USD', 'MLC', 'EUR', ...enabledCurrencies]));
  }, [enabledCurrencies]);

  // Creator state
  const [isCreatorOpen, setIsCreatorOpen] = useState<boolean>(investments.length === 0);
  const [invMode, setInvMode] = useState<InvestmentMode>('merchandise');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InvestmentCategory>('negocio');
  const [targetStr, setTargetStr] = useState('');
  const [platform, setPlatform] = useState('');
  const [notes, setNotes] = useState('');
  const [productDrafts, setProductDrafts] = useState<ProductDraft[]>(() => [
    createEmptyProductDraft(currencyCode),
  ]);
  const [deductPurchaseLedger, setDeductPurchaseLedger] = useState(false);
  const [purchaseMethod, setPurchaseMethod] = useState<PaymentMethod>('efectivo');
  const [showAdvancedRisk, setShowAdvancedRisk] = useState(false);
  const [riskLevel, setRiskLevel] = useState<InvestmentRiskLevel>('alto');
  const [liquidity, setLiquidity] = useState<InvestmentLiquidity>('corto_plazo');
  const [expectedRoiStr, setExpectedRoiStr] = useState('25');
  const [maxLossStr, setMaxLossStr] = useState('20');
  const [creating, setCreating] = useState(false);

  // Filter
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>('all');

  // Inline quick contribution state
  const [contribInvId, setContribInvId] = useState<string | null>(null);
  const [contribAmountStr, setContribAmountStr] = useState('');
  const [contribMethod, setContribMethod] = useState<PaymentMethod>('efectivo');

  // Per-card event history drawer
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});

  // Edit Investment Modal state
  const [editingInv, setEditingInv] = useState<InvestmentDefinition | null>(null);
  const [editMode, setEditMode] = useState<InvestmentMode>('general');
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<InvestmentCategory>('negocio');
  const [editTargetStr, setEditTargetStr] = useState('');
  const [editPlatform, setEditPlatform] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editProductDrafts, setEditProductDrafts] = useState<ProductDraft[]>([]);
  const [editRiskLevel, setEditRiskLevel] = useState<InvestmentRiskLevel>('moderado');
  const [editLiquidity, setEditLiquidity] = useState<InvestmentLiquidity>('corto_plazo');
  const [editExpectedRoiStr, setEditExpectedRoiStr] = useState('14');
  const [editMaxLossStr, setEditMaxLossStr] = useState('15');
  const [editActive, setEditActive] = useState(true);

  // Sale / Restock / Shrinkage Modal for Merchandise
  const [saleModalPos, setSaleModalPos] = useState<InvestmentPerformanceMetrics | null>(null);
  const [saleActionKind, setSaleActionKind] = useState<
    'product_sale' | 'product_restock' | 'product_shrinkage'
  >('product_sale');
  const [saleProductId, setSaleProductId] = useState('');
  const [saleUnitsStr, setSaleUnitsStr] = useState('1');
  const [saleCurrency, setSaleCurrency] = useState('CUP');
  const [saleUnitPriceStr, setSaleUnitPriceStr] = useState('');
  const [saleCollectionMode, setSaleCollectionMode] =
    useState<PaymentCollectionMode>('efectivo');
  const [saleSplitEfStr, setSaleSplitEfStr] = useState('');
  const [saleSplitTrStr, setSaleSplitTrStr] = useState('');

  // Variable-volume restock states
  const [restockCostMode, setRestockCostMode] = useState<'unit' | 'total_lot'>('unit');
  const [restockCurrency, setRestockCurrency] = useState('USD');
  const [restockUnitCostStr, setRestockUnitCostStr] = useState('');
  const [restockTotalLotStr, setRestockTotalLotStr] = useState('');
  const [restockExtraCostStr, setRestockExtraCostStr] = useState('');
  const [showPackCalc, setShowPackCalc] = useState(false);
  const [packCountStr, setPackCountStr] = useState('');
  const [unitsPerPackStr, setUnitsPerPackStr] = useState('');
  const [looseUnitsStr, setLooseUnitsStr] = useState('');
  const [updatePricesOnRestock, setUpdatePricesOnRestock] = useState(false);
  const [restockNewSalePriceStr, setRestockNewSalePriceStr] = useState('');
  const [restockNewTransferPriceStr, setRestockNewTransferPriceStr] = useState('');

  const [saleCustomRateStr, setSaleCustomRateStr] = useState('');
  const [saleDate, setSaleDate] = useState(getTodayDateString());
  const [saleMethod, setSaleMethod] = useState<PaymentMethod>('efectivo');
  const [saleCreditLedger, setSaleCreditLedger] = useState(true);
  const [saleNote, setSaleNote] = useState('');
  const [savingSale, setSavingSale] = useState(false);

  // General Event Modal (Profit / Withdrawal / Loss / Valuation)
  const [eventModalInv, setEventModalInv] = useState<InvestmentPerformanceMetrics | null>(null);
  const [eventKind, setEventKind] = useState<InvestmentEventKind>('return_payout');
  const [eventAmountStr, setEventAmountStr] = useState('');
  const [eventDate, setEventDate] = useState(getTodayDateString());
  const [eventMethod, setEventMethod] = useState<PaymentMethod>('efectivo');
  const [eventCreditToLedger, setEventCreditToLedger] = useState(true);
  const [eventNote, setEventNote] = useState('');
  const [savingEvent, setSavingEvent] = useState(false);

  const analytics = useMemo(
    () => computePortfolioAnalytics(monthsMap, investments, currencyCode, exchangeRates),
    [monthsMap, investments, currencyCode, exchangeRates]
  );

  const statusMap = useMemo(
    () => new Map(summary.investmentBreakdown.map((item) => [item.investment.id, item])),
    [summary.investmentBreakdown]
  );

  const riskThermometer = getPortfolioRiskLabel(analytics.weightedRiskScore);

  const alertPositions = useMemo(
    () => analytics.items.filter((p) => p.investment.active && p.isStopLossBreached),
    [analytics.items]
  );

  const filteredPositions = useMemo(() => {
    return analytics.items.filter((pos) => {
      if (portfolioFilter === 'merchandise') return pos.isMerchandise;
      if (portfolioFilter === 'general') return !pos.isMerchandise;
      if (portfolioFilter === 'profitable') return pos.netProfitLoss > 0.009;
      if (portfolioFilter === 'alert') {
        return pos.netProfitLoss < -0.009 || pos.isStopLossBreached;
      }
      return true;
    });
  }, [analytics.items, portfolioFilter]);

  const handleCategoryChange = (nextCat: InvestmentCategory) => {
    setCategory(nextCat);
    const nextRisk = inferDefaultRiskByCategory(nextCat);
    const nextLiq = inferDefaultLiquidityByCategory(nextCat);
    setRiskLevel(nextRisk);
    setLiquidity(nextLiq);
    setExpectedRoiStr(String(DEFAULT_EXPECTED_ROI_PCT[nextRisk]));
    setMaxLossStr(String(DEFAULT_RISK_DRAWDOWN_PCT[nextRisk]));
  };

  // Helpers to mutate ProductDraft list (used in both Create and Edit)
  const updateDraftField = (
    setter: React.Dispatch<React.SetStateAction<ProductDraft[]>>,
    id: string,
    patch: Partial<ProductDraft>
  ) => {
    setter((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const updateDraftSalePrice = (
    setter: React.Dispatch<React.SetStateAction<ProductDraft[]>>,
    id: string,
    curr: string,
    val: string
  ) => {
    setter((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, salePrices: { ...d.salePrices, [curr]: val } } : d
      )
    );
  };

  const updateDraftTransferPrice = (
    setter: React.Dispatch<React.SetStateAction<ProductDraft[]>>,
    id: string,
    curr: string,
    val: string
  ) => {
    setter((prev) =>
      prev.map((d) =>
        d.id === id
          ? { ...d, transferSalePrices: { ...(d.transferSalePrices || {}), [curr]: val } }
          : d
      )
    );
  };

  const removeDraftSaleCurrency = (
    setter: React.Dispatch<React.SetStateAction<ProductDraft[]>>,
    id: string,
    curr: string
  ) => {
    setter((prev) =>
      prev.map((d) => {
        if (d.id !== id) return d;
        const copy = { ...d.salePrices };
        delete copy[curr];
        const copyTr = { ...(d.transferSalePrices || {}) };
        delete copyTr[curr];
        return { ...d, salePrices: copy, transferSalePrices: copyTr };
      })
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const cleanProds = invMode === 'merchandise' ? draftsToProductItems(productDrafts) : undefined;
    if (invMode === 'merchandise' && (!cleanProds || cleanProds.length === 0)) {
      alert('Agrega al menos un producto con su nombre y costo de compra.');
      return;
    }

    setCreating(true);
    try {
      await onCreateInvestment({
        name: name.trim(),
        category: invMode === 'merchandise' ? 'negocio' : category,
        monthlyTarget: Math.max(0, parseFloat(targetStr) || 0),
        platform: platform.trim() || undefined,
        notes: notes.trim() || undefined,
        investmentMode: invMode,
        products: cleanProds,
        deductInitialPurchaseFromLedger:
          invMode === 'merchandise' ? deductPurchaseLedger : false,
        purchasePaymentMethod: purchaseMethod,
        riskLevel,
        liquidity,
        expectedRoiPercent: Math.max(0, parseFloat(expectedRoiStr) || 0),
        maxAcceptableLossPercent: Math.max(0, parseFloat(maxLossStr) || 0),
      });
      setName('');
      setTargetStr('');
      setPlatform('');
      setNotes('');
      setProductDrafts([createEmptyProductDraft(currencyCode)]);
      setDeductPurchaseLedger(false);
      setIsCreatorOpen(false);
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (pos: InvestmentPerformanceMetrics) => {
    const inv = pos.investment;
    setEditingInv(inv);
    const mode: InvestmentMode = pos.isMerchandise ? 'merchandise' : 'general';
    setEditMode(mode);
    setEditName(inv.name);
    setEditCategory(inv.category);
    setEditTargetStr(String(inv.monthlyTarget));
    setEditPlatform(inv.platform || '');
    setEditNotes(inv.notes || '');
    setEditProductDrafts(
      inv.products && inv.products.length > 0
        ? inv.products.map(productItemToDraft)
        : [createEmptyProductDraft(currencyCode)]
    );
    setEditRiskLevel(pos.riskLevel);
    setEditLiquidity(pos.liquidity);
    setEditExpectedRoiStr(String(pos.expectedRoiPercent));
    setEditMaxLossStr(String(pos.effectiveMaxLossPct));
    setEditActive(inv.active);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInv || !editName.trim()) return;
    const cleanProds =
      editMode === 'merchandise' ? draftsToProductItems(editProductDrafts) : [];
    await onUpdateInvestment(editingInv.id, {
      name: editName.trim(),
      category: editCategory,
      monthlyTarget: Math.max(0, parseFloat(editTargetStr) || 0),
      platform: editPlatform.trim(),
      notes: editNotes.trim(),
      investmentMode: editMode,
      products: editMode === 'merchandise' ? cleanProds : [],
      riskLevel: editRiskLevel,
      liquidity: editLiquidity,
      expectedRoiPercent: Math.max(0, parseFloat(editExpectedRoiStr) || 0),
      maxAcceptableLossPercent: Math.max(0, parseFloat(editMaxLossStr) || 0),
      active: editActive,
    });
    setEditingInv(null);
  };

  const openSaleModal = (
    pos: InvestmentPerformanceMetrics,
    action: 'product_sale' | 'product_restock' | 'product_shrinkage',
    preselectedProdId?: string
  ) => {
    const prods = pos.productsMetrics;
    const chosen =
      prods.find((m) => m.product.id === preselectedProdId) || prods[0] || null;
    setSaleModalPos(pos);
    setSaleActionKind(action);
    const pid = chosen?.product.id || '';
    setSaleProductId(pid);
    setSaleUnitsStr(action === 'product_restock' ? '' : '1');
    setSaleDate(
      getTodayDateString().startsWith(monthKey) ? getTodayDateString() : `${monthKey}-01`
    );
    setSaleCollectionMode('efectivo');
    setSaleSplitEfStr('');
    setSaleSplitTrStr('');
    setSaleMethod('efectivo');
    setSaleCreditLedger(true);
    setSaleCustomRateStr('');
    setSaleNote('');

    // Reset variable-lot restock helpers
    setRestockCostMode('unit');
    setShowPackCalc(false);
    setPackCountStr('');
    setUnitsPerPackStr('');
    setLooseUnitsStr('');
    setUpdatePricesOnRestock(false);

    if (chosen) {
      const configuredSaleCurrs = Object.keys(chosen.product.salePricesByCurrency || {});
      const initialSaleCurr = configuredSaleCurrs[0] || currencyCode || 'CUP';
      setSaleCurrency(initialSaleCurr);
      const resolved = resolveProductUnitSalePrice(chosen.product, initialSaleCurr, 'efectivo');
      setSaleUnitPriceStr(resolved.price > 0 ? String(resolved.price) : '');

      const baseBuyCurr = chosen.product.purchaseCurrency || currencyCode;
      setRestockCurrency(baseBuyCurr);
      setRestockUnitCostStr(
        chosen.product.unitPurchaseCost > 0 ? String(chosen.product.unitPurchaseCost) : ''
      );
      setRestockTotalLotStr('');
      setRestockExtraCostStr('');

      const trResolved = resolveProductUnitSalePrice(
        chosen.product,
        initialSaleCurr,
        'transferencia'
      );
      setRestockNewSalePriceStr(resolved.price > 0 ? String(resolved.price) : '');
      setRestockNewTransferPriceStr(
        trResolved.isCustomTransferPrice && trResolved.price > 0
          ? String(trResolved.price)
          : ''
      );
    } else {
      setSaleCurrency(currencyCode);
      setRestockCurrency(currencyCode);
      setSaleUnitPriceStr('');
      setRestockUnitCostStr('');
      setRestockTotalLotStr('');
      setRestockExtraCostStr('');
      setRestockNewSalePriceStr('');
      setRestockNewTransferPriceStr('');
    }
  };

  const handleSelectSaleProduct = (pid: string) => {
    setSaleProductId(pid);
    const prodMetric = saleModalPos?.productsMetrics.find((m) => m.product.id === pid);
    if (prodMetric) {
      const configured = Object.keys(prodMetric.product.salePricesByCurrency || {});
      const nextCurr = configured.includes(saleCurrency)
        ? saleCurrency
        : configured[0] || saleCurrency;
      setSaleCurrency(nextCurr);
      const ch: PaymentMethod =
        saleCollectionMode === 'transferencia' ? 'transferencia' : 'efectivo';
      const resolved = resolveProductUnitSalePrice(prodMetric.product, nextCurr, ch);
      setSaleUnitPriceStr(resolved.price > 0 ? String(resolved.price) : '');

      setRestockCurrency(prodMetric.product.purchaseCurrency || currencyCode);
      setRestockUnitCostStr(
        prodMetric.product.unitPurchaseCost > 0
          ? String(prodMetric.product.unitPurchaseCost)
          : ''
      );
      setRestockTotalLotStr('');
      setRestockExtraCostStr('');
    }
  };

  const handleSelectSaleCurrency = (curr: string) => {
    setSaleCurrency(curr);
    setSaleCustomRateStr('');
    const prodMetric = saleModalPos?.productsMetrics.find(
      (m) => m.product.id === saleProductId
    );
    if (prodMetric) {
      const ch: PaymentMethod =
        saleCollectionMode === 'transferencia' ? 'transferencia' : 'efectivo';
      const resolved = resolveProductUnitSalePrice(prodMetric.product, curr, ch);
      if (resolved.price > 0) {
        setSaleUnitPriceStr(String(resolved.price));
      }
    }
  };

  const handleSelectCollectionMode = (nextMode: PaymentCollectionMode) => {
    setSaleCollectionMode(nextMode);
    const ch: PaymentMethod = nextMode === 'transferencia' ? 'transferencia' : 'efectivo';
    setSaleMethod(ch);
    const prodMetric = saleModalPos?.productsMetrics.find(
      (m) => m.product.id === saleProductId
    );
    if (saleActionKind === 'product_sale' && prodMetric && nextMode !== 'split') {
      const resolved = resolveProductUnitSalePrice(prodMetric.product, saleCurrency, ch);
      if (resolved.price > 0) {
        setSaleUnitPriceStr(String(resolved.price));
      }
    }
    if (nextMode === 'split' && saleActionKind === 'product_sale') {
      const units = Math.max(0, parseFloat(saleUnitsStr) || 0);
      const uP = Math.max(0, parseFloat(saleUnitPriceStr) || 0);
      const tot = round2(units * uP);
      if (tot > 0 && !saleSplitEfStr && !saleSplitTrStr) {
        const half = round2(tot / 2);
        setSaleSplitEfStr(String(half));
        setSaleSplitTrStr(String(round2(tot - half)));
      }
    }
  };

  const applyPackCalculation = (
    nextPacksStr: string,
    nextPerPackStr: string,
    nextLooseStr: string
  ) => {
    setPackCountStr(nextPacksStr);
    setUnitsPerPackStr(nextPerPackStr);
    setLooseUnitsStr(nextLooseStr);
    const packs = Math.max(0, parseFloat(nextPacksStr) || 0);
    const perPack = Math.max(0, parseFloat(nextPerPackStr) || 0);
    const loose = Math.max(0, parseFloat(nextLooseStr) || 0);
    const computedUnits = round2(packs * perPack + loose);
    if (computedUnits > 0) {
      setSaleUnitsStr(String(computedUnits));
    }
  };

  // Live sale summary inside Sale Modal
  const liveSaleSummary = useMemo(() => {
    if (!saleModalPos || saleActionKind !== 'product_sale') return null;
    const units = Math.max(0, parseFloat(saleUnitsStr) || 0);
    const unitPrice = Math.max(0, parseFloat(saleUnitPriceStr) || 0);
    const splitEf = round2(Math.max(0, parseFloat(saleSplitEfStr) || 0));
    const splitTr = round2(Math.max(0, parseFloat(saleSplitTrStr) || 0));
    const totalInSaleCurr =
      saleCollectionMode === 'split' && splitEf + splitTr > 0
        ? round2(splitEf + splitTr)
        : round2(units * unitPrice);
    const prodMetric = saleModalPos.productsMetrics.find(
      (m) => m.product.id === saleProductId
    );

    const activeChannel: PaymentMethod =
      saleCollectionMode === 'transferencia' ? 'transferencia' : 'efectivo';
    const trCheck = prodMetric
      ? resolveProductUnitSalePrice(prodMetric.product, saleCurrency, activeChannel)
      : { price: 0, isCustomTransferPrice: false };

    let portfolioEquiv = totalInSaleCurr;
    let missingRate = false;
    const customRate = parseFloat(saleCustomRateStr) || 0;

    if (saleCurrency !== currencyCode) {
      if (customRate > 0) {
        if (saleCurrency === 'CUP' && currencyCode !== 'CUP') {
          portfolioEquiv = round2(totalInSaleCurr / customRate);
        } else if (currencyCode === 'CUP' && saleCurrency !== 'CUP') {
          portfolioEquiv = round2(totalInSaleCurr * customRate);
        } else {
          const conv = convertCurrencyAmount(
            totalInSaleCurr,
            saleCurrency,
            currencyCode,
            exchangeRates,
            activeChannel
          );
          portfolioEquiv = conv.converted;
          missingRate = !conv.rateAvailable;
        }
      } else if (saleCollectionMode === 'split' && splitEf + splitTr > 0) {
        const cEf = convertCurrencyAmount(
          splitEf,
          saleCurrency,
          currencyCode,
          exchangeRates,
          'efectivo'
        );
        const cTr = convertCurrencyAmount(
          splitTr,
          saleCurrency,
          currencyCode,
          exchangeRates,
          'transferencia'
        );
        portfolioEquiv = round2(cEf.converted + cTr.converted);
        missingRate = !cEf.rateAvailable || !cTr.rateAvailable;
      } else {
        const conv = convertCurrencyAmount(
          totalInSaleCurr,
          saleCurrency,
          currencyCode,
          exchangeRates,
          activeChannel
        );
        portfolioEquiv = conv.converted;
        missingRate = !conv.rateAvailable;
      }
    }

    return {
      units,
      unitPrice,
      totalInSaleCurr,
      portfolioEquiv,
      missingRate,
      isCustomTransferPrice:
        saleCollectionMode === 'transferencia' && trCheck.isCustomTransferPrice,
      stockRemaining: prodMetric?.unitsRemaining ?? 0,
      unitLabel: prodMetric?.product.unitLabel || 'uds',
    };
  }, [
    saleModalPos,
    saleActionKind,
    saleUnitsStr,
    saleUnitPriceStr,
    saleCollectionMode,
    saleSplitEfStr,
    saleSplitTrStr,
    saleProductId,
    saleCurrency,
    currencyCode,
    saleCustomRateStr,
    exchangeRates,
  ]);

  const handleSaveSaleOrShrinkage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saleModalPos || !saleProductId) return;
    const units = round2(Math.max(0, parseFloat(saleUnitsStr) || 0));
    if (units <= 0) return;

    setSavingSale(true);
    try {
      if (saleActionKind === 'product_shrinkage') {
        await onRecordInvestmentEvent(saleModalPos.investment.id, {
          kind: 'product_shrinkage',
          amount: 0,
          productId: saleProductId,
          unitsCount: units,
          date: saleDate,
          monthKey: saleDate.slice(0, 7) || monthKey,
          note: saleNote.trim() || undefined,
        });
      } else if (saleActionKind === 'product_restock') {
        const xCost = round2(Math.max(0, parseFloat(restockExtraCostStr) || 0));
        const uCost = round2(Math.max(0, parseFloat(restockUnitCostStr) || 0));
        const bulkLotCost = round2(Math.max(0, parseFloat(restockTotalLotStr) || 0));
        const merchCost =
          restockCostMode === 'total_lot' ? bulkLotCost : round2(units * uCost);
        const lotTotal = round2(merchCost + xCost);
        if (lotTotal <= 0) return;

        const splitEf = round2(Math.max(0, parseFloat(saleSplitEfStr) || 0));
        const splitTr = round2(Math.max(0, parseFloat(saleSplitTrStr) || 0));

        let updatedSalePricesByCurrency: Record<string, number> | undefined;
        let updatedTransferSalePricesByCurrency: Record<string, number> | undefined;
        if (updatePricesOnRestock) {
          const newBase = round2(Math.max(0, parseFloat(restockNewSalePriceStr) || 0));
          const newTr = round2(Math.max(0, parseFloat(restockNewTransferPriceStr) || 0));
          if (newBase > 0) {
            updatedSalePricesByCurrency = { [saleCurrency]: newBase };
          }
          if (newTr > 0) {
            updatedTransferSalePricesByCurrency = { [saleCurrency]: newTr };
          }
        }

        await onRecordInvestmentEvent(saleModalPos.investment.id, {
          kind: 'product_restock',
          amount: lotTotal,
          productId: saleProductId,
          unitsCount: units,
          saleCurrency: restockCurrency,
          restockCurrency,
          restockTotalLotCost: restockCostMode === 'total_lot' ? bulkLotCost : undefined,
          restockUnitCost: restockCostMode === 'unit' ? uCost : undefined,
          restockExtraCost: xCost,
          updatedSalePricesByCurrency,
          updatedTransferSalePricesByCurrency,
          date: saleDate,
          monthKey: saleDate.slice(0, 7) || monthKey,
          paymentMethod:
            saleCollectionMode === 'transferencia' ? 'transferencia' : 'efectivo',
          paymentCollectionMode: saleCollectionMode,
          efectivoPortionInSaleCurrency:
            saleCollectionMode === 'split' ? splitEf : undefined,
          transferenciaPortionInSaleCurrency:
            saleCollectionMode === 'split' ? splitTr : undefined,
          creditToLedger: saleCreditLedger,
          note: saleNote.trim() || undefined,
        });
      } else {
        const unitPrice = round2(Math.max(0, parseFloat(saleUnitPriceStr) || 0));
        const splitEf = round2(Math.max(0, parseFloat(saleSplitEfStr) || 0));
        const splitTr = round2(Math.max(0, parseFloat(saleSplitTrStr) || 0));
        const totalInSaleCurr =
          saleCollectionMode === 'split' && splitEf + splitTr > 0
            ? round2(splitEf + splitTr)
            : round2(units * unitPrice);
        if (totalInSaleCurr <= 0) return;
        const customRate = parseFloat(saleCustomRateStr) || 0;

        await onRecordInvestmentEvent(saleModalPos.investment.id, {
          kind: 'product_sale',
          amount: liveSaleSummary?.portfolioEquiv || totalInSaleCurr,
          productId: saleProductId,
          unitsCount: units,
          saleCurrency,
          unitPriceInSaleCurrency:
            units > 0 ? round2(totalInSaleCurr / units) : unitPrice,
          amountInSaleCurrency: totalInSaleCurr,
          exchangeRateUsed: customRate > 0 ? customRate : undefined,
          date: saleDate,
          monthKey: saleDate.slice(0, 7) || monthKey,
          paymentMethod:
            saleCollectionMode === 'transferencia' ? 'transferencia' : 'efectivo',
          paymentCollectionMode: saleCollectionMode,
          efectivoPortionInSaleCurrency:
            saleCollectionMode === 'split' ? splitEf : undefined,
          transferenciaPortionInSaleCurrency:
            saleCollectionMode === 'split' ? splitTr : undefined,
          creditToLedger: saleCreditLedger,
          note: saleNote.trim() || undefined,
        });
      }
      setSaleModalPos(null);
    } finally {
      setSavingSale(false);
    }
  };

  const openEventModal = (pos: InvestmentPerformanceMetrics, kind: InvestmentEventKind) => {
    setEventModalInv(pos);
    setEventKind(kind);
    setEventDate(
      getTodayDateString().startsWith(monthKey) ? getTodayDateString() : `${monthKey}-01`
    );
    setEventMethod('efectivo');
    setEventCreditToLedger(kind === 'return_payout' || kind === 'capital_withdraw');
    setEventNote('');
    if (kind === 'valuation_sync') {
      setEventAmountStr(String(pos.activeValueInPlay));
    } else {
      setEventAmountStr('');
    }
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventModalInv) return;
    const amt = parseFloat(eventAmountStr);
    if (
      Number.isNaN(amt) ||
      (eventKind !== 'valuation_sync' && amt <= 0) ||
      amt < 0
    ) {
      return;
    }

    setSavingEvent(true);
    try {
      await onRecordInvestmentEvent(eventModalInv.investment.id, {
        kind: eventKind,
        amount: amt,
        date: eventDate,
        monthKey: eventDate.slice(0, 7) || monthKey,
        paymentMethod: eventMethod,
        creditToLedger:
          eventKind === 'return_payout' || eventKind === 'capital_withdraw'
            ? eventCreditToLedger
            : false,
        note: eventNote.trim() || undefined,
      });
      setEventModalInv(null);
    } finally {
      setSavingEvent(false);
    }
  };

  // Reusable Product Draft Editor UI (used in Create & Edit)
  const renderProductDraftsEditor = (
    drafts: ProductDraft[],
    setter: React.Dispatch<React.SetStateAction<ProductDraft[]>>
  ) => {
    return (
      <div className="merch-drafts-wrap">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '10px',
          }}
        >
          <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--neon-cyan)' }}>
            Desglose de Productos (Compra en la moneda que elijas · Venta en 1 o varias monedas)
          </span>
          <button
            type="button"
            className="btn btn-sm btn-cyan"
            onClick={() => setter((prev) => [...prev, createEmptyProductDraft(currencyCode)])}
          >
            <Plus size={14} /> Agregar otro producto
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {drafts.map((d, idx) => {
            const buyOpt = findCurrencyOption(d.purchaseCurrency);
            const qty = Math.max(0, parseFloat(d.quantityStr) || 0);
            const unitCost = Math.max(0, parseFloat(d.unitCostStr) || 0);
            const extra = Math.max(0, parseFloat(d.extraCostStr) || 0);
            const batchTotal = round2(qty * unitCost + extra);
            const effectiveUnitCost = qty > 0 ? round2(batchTotal / qty) : unitCost;

            const salePriceCurrs = Object.keys(d.salePrices);
            const addableCurrs = quickSaleCurrencies.filter((c) => !salePriceCurrs.includes(c));

            return (
              <div key={d.id} className="merch-draft-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    PRODUCTO #{idx + 1}
                  </span>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Quitar producto"
                      onClick={() => setter((prev) => prev.filter((x) => x.id !== d.id))}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>

                {/* Row 1: Product name, purchase currency, and measurement unit */}
                <div className="merch-draft-buy-row-top" data-tour="investment-product-details">
                  <div>
                    <label className="field-label">¿Qué compras?</label>
                    <input
                      type="text"
                      required
                      className="neon-input"
                      placeholder="Ej. Filetes, Audífonos, Aceite..."
                      value={d.name}
                      onChange={(e) => updateDraftField(setter, d.id, { name: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="field-label">Moneda de compra</label>
                    <select
                      className="neon-select"
                      value={d.purchaseCurrency}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, { purchaseCurrency: e.target.value })
                      }
                    >
                      {selectableCurrencies.map((c) => (
                        <option key={c} value={c}>
                          {c} ({findCurrencyOption(c).symbol})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="field-label">Unidad</label>
                    <select
                      className="neon-select"
                      value={d.unitLabel}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, { unitLabel: e.target.value })
                      }
                    >
                      <option value="uds">Unidades (uds)</option>
                      <option value="lb">Libras (lb)</option>
                      <option value="kg">Kilos (kg)</option>
                      <option value="pares">Pares</option>
                      <option value="cajas">Cajas</option>
                      <option value="L">Litros (L)</option>
                      <option value="paq">Paquetes</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Wide dedicated inputs for Quantity, Unit Cost, and Extra Cost */}
                <div className="merch-draft-buy-row-nums" data-tour="investment-product-costs">
                  <div>
                    <label className="field-label">Cantidad ({d.unitLabel})</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      className="neon-input mono-input"
                      placeholder="Ej. 10"
                      value={d.quantityStr}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, { quantityStr: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="field-label">
                      Costo unitario ({buyOpt.symbol} {d.purchaseCurrency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      className="neon-input mono-input"
                      placeholder="0.00"
                      value={d.unitCostStr}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, { unitCostStr: e.target.value })
                      }
                    />
                  </div>

                  <div>
                    <label className="field-label">
                      Gastos extra ({buyOpt.symbol})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="neon-input mono-input"
                      placeholder="Envío / transporte (0.00)"
                      value={d.extraCostStr}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, { extraCostStr: e.target.value })
                      }
                    />
                  </div>
                </div>

                {/* Live Cost Summary Bar */}
                {batchTotal > 0 && (
                  <div className="merch-cost-summary-strip">
                    <span>
                      Total compra del lote:{' '}
                      <strong className="mono text-cyan">
                        {formatMoney(batchTotal, buyOpt.symbol)} {d.purchaseCurrency}
                      </strong>
                    </span>
                    <span>
                      Costo real por {d.unitLabel}:{' '}
                      <strong className="mono">
                        {formatMoney(effectiveUnitCost, buyOpt.symbol)} {d.purchaseCurrency}
                      </strong>
                    </span>
                  </div>
                )}

                {/* Row 2: Multi-Currency Target Selling Prices + Live Profit Preview */}
                <div style={{ marginTop: '10px' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '6px',
                      marginBottom: '6px',
                    }}
                  >
                    <label className="field-label" style={{ marginBottom: 0 }}>
                      ¿A cuánto piensas vender cada {d.unitLabel}? (puedes fijar 1 o más monedas)
                    </label>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                      {addableCurrs.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="btn btn-sm btn-ghost"
                          style={{ padding: '2px 7px', fontSize: '0.72rem' }}
                          onClick={() => updateDraftSalePrice(setter, d.id, c, '')}
                        >
                          + Precio en {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="merch-sale-prices-grid" data-tour="investment-sale-prices">
                    {salePriceCurrs.map((sCurr) => {
                      const sOpt = findCurrencyOption(sCurr);
                      const rawP = d.salePrices[sCurr] || '';
                      const unitSaleP = Math.max(0, parseFloat(rawP) || 0);
                      const totalRev = round2(qty * unitSaleP);
                      const costConv = convertCurrencyAmount(
                        batchTotal,
                        d.purchaseCurrency,
                        sCurr,
                        exchangeRates,
                        'efectivo'
                      );
                      const estProfit = round2(totalRev - costConv.converted);
                      const marginPct =
                        costConv.converted > 0
                          ? round2((estProfit / costConv.converted) * 100)
                          : 0;
                      const breakEvenUds =
                        unitSaleP > 0 && costConv.converted > 0
                          ? Math.ceil(costConv.converted / unitSaleP)
                          : 0;

                      return (
                        <div key={sCurr} className="merch-sale-price-item">
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns:
                                salePriceCurrs.length > 1
                                  ? 'auto minmax(0, 1fr) minmax(0, 1fr) auto'
                                  : 'auto minmax(0, 1fr) minmax(0, 1fr)',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <span className="context-currency-pill">{sCurr}</span>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="neon-input mono-input"
                              style={{ padding: '6px 9px', fontSize: '0.82rem' }}
                              placeholder={`Efectivo (${sOpt.symbol})`}
                              title={`Precio unitario en Efectivo (${sCurr})`}
                              value={rawP}
                              onChange={(e) =>
                                updateDraftSalePrice(setter, d.id, sCurr, e.target.value)
                              }
                            />
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="neon-input mono-input"
                              style={{ padding: '6px 9px', fontSize: '0.82rem' }}
                              placeholder={`Transf. opc. (${sOpt.symbol})`}
                              title={`Precio diferenciado opcional por Transferencia (${sCurr})`}
                              value={d.transferSalePrices?.[sCurr] || ''}
                              onChange={(e) =>
                                updateDraftTransferPrice(setter, d.id, sCurr, e.target.value)
                              }
                            />
                            {salePriceCurrs.length > 1 && (
                              <button
                                type="button"
                                className="icon-btn"
                                title={`Quitar ${sCurr}`}
                                onClick={() => removeDraftSaleCurrency(setter, d.id, sCurr)}
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>

                          {unitSaleP > 0 && qty > 0 && (
                            <div className="merch-sale-projection-line">
                              {!costConv.rateAvailable ? (
                                <span className="text-amber">
                                  Ingreso: {formatMoney(totalRev, sOpt.symbol)} {sCurr} (fija tasa{' '}
                                  {d.purchaseCurrency}/{sCurr} en Cambio de Divisas para ver ganancia)
                                </span>
                              ) : (
                                <>
                                  <span
                                    className={estProfit >= 0 ? 'text-emerald' : 'text-magenta'}
                                  >
                                    Ganancia: {formatMoney(estProfit, sOpt.symbol, true)} {sCurr} (
                                    {marginPct >= 0 ? `+${marginPct}%` : `${marginPct}%`})
                                  </span>
                                  <span>
                                    · Recuperación: <strong>{breakEvenUds}</strong> {d.unitLabel}
                                  </span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      marginTop: '8px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Recargo % automático por Transferencia (si no fijaste precio Transf.):
                    </span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="100"
                      className="neon-input mono-input"
                      style={{ width: '92px', padding: '4px 8px', fontSize: '0.8rem' }}
                      placeholder="0 %"
                      value={d.transferSurchargeStr || ''}
                      onChange={(e) =>
                        updateDraftField(setter, d.id, {
                          transferSurchargeStr: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const merchCount = analytics.items.filter((i) => i.isMerchandise).length;
  const generalCount = analytics.items.filter((i) => !i.isMerchandise).length;
  const activeCount = analytics.items.filter((i) => i.activeValueInPlay > 0 || i.investment.active).length;
  const profitableCount = analytics.items.filter((i) => i.netProfitLoss > 0.009).length;

  return (
    <div>
      {budgetRuleAnalytics && budgetRuleAnalytics.incomeBase > 0 && (
        <div className="future-rule-mini-strip" style={{ marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="budget-rule-badge cyan">
              Meta {budgetRuleAnalytics.config.futurePct}% del mes (Ahorro + Inversión)
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Cuota sugerida para Invertir:{' '}
              <strong className="mono text-cyan">
                {formatMoney(budgetRuleAnalytics.targetFutureInvestments, currencySymbol)}
              </strong>{' '}
              · Invertido este mes:{' '}
              <strong className="mono text-emerald">
                {formatMoney(budgetRuleAnalytics.actualFutureInvestments, currencySymbol)}
              </strong>{' '}
              (+ {formatMoney(budgetRuleAnalytics.actualFutureSavings, currencySymbol)} en
              Alcancías)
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

      {/* 1. 4-Card Summary Row (no redundant inner header) */}
      <div className="debts-kpi-grid" style={{ marginBottom: '16px' }}>
        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Capital Invertido</span>
            <Wallet size={15} className="text-cyan" />
          </div>
          <div className="kpi-value text-cyan">
            {formatMoney(analytics.totalInvestedAllTime, currencySymbol)}
          </div>
          <div className="kpi-sub">
            <span>
              Este mes:{' '}
              <strong className="mono">
                {formatMoney(summary.envelopes.inversiones.spent, currencySymbol)}
              </strong>
            </span>
            <span>
              Activas: <strong className="mono">{activeCount}</strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Valor en Juego + Cobrado</span>
            <ShoppingBag size={15} className="text-violet" />
          </div>
          <div className="kpi-value">
            {formatMoney(
              round2(analytics.totalActiveValueInPlay + analytics.totalReturnedToHand),
              currencySymbol
            )}
          </div>
          <div className="kpi-sub">
            <span>
              En stock/activo:{' '}
              <strong className="mono text-violet">
                {formatMoney(analytics.totalActiveValueInPlay, currencySymbol)}
              </strong>
            </span>
            <span>
              Ya cobrado:{' '}
              <strong className="mono text-emerald">
                {formatMoney(analytics.totalReturnedToHand, currencySymbol)}
              </strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Ganancia / Pérdida Neta</span>
            <TrendingUp size={15} className="text-emerald" />
          </div>
          <div
            className={`kpi-value ${
              analytics.totalNetProfitLoss > 0.009
                ? 'text-emerald'
                : analytics.totalNetProfitLoss < -0.009
                  ? 'text-magenta'
                  : ''
            }`}
          >
            {formatMoney(analytics.totalNetProfitLoss, currencySymbol, true)}
          </div>
          <div className="kpi-sub">
            <span>
              Retorno:{' '}
              <strong
                className={`mono ${
                  analytics.overallRoiPercent >= 0 ? 'text-emerald' : 'text-magenta'
                }`}
              >
                {analytics.overallRoiPercent >= 0 ? '+' : ''}
                {analytics.overallRoiPercent}%
              </strong>
            </span>
            <span>
              Ganadoras: <strong className="mono">{profitableCount}</strong>
            </span>
          </div>
        </div>

        <div className="neon-card">
          <div className="kpi-header">
            <span className="kpi-label">Nivel de Riesgo</span>
            <ShieldAlert size={15} className="text-amber" />
          </div>
          <div className={`kpi-value ${riskThermometer.colorClass}`}>
            {riskThermometer.label}
          </div>
          <div className="kpi-sub">
            <span>
              Alertas:{' '}
              <strong className={alertPositions.length > 0 ? 'text-magenta' : 'text-emerald'}>
                {alertPositions.length}
              </strong>
            </span>
            <span>
              Compra-venta: <strong className="mono">{merchCount}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Risk Alert Banner when any investment breaches its loss limit */}
      {alertPositions.length > 0 && (
        <div className="inv-stop-loss-banner" style={{ marginBottom: '16px' }}>
          <AlertTriangle size={18} className="text-magenta" style={{ flexShrink: 0 }} />
          <div>
            <strong>Alerta de tope de pérdida:</strong>{' '}
            {alertPositions
              .map(
                (p) =>
                  `${p.investment.name} (${p.roiPercent.toFixed(1)}% vs tope -${p.effectiveMaxLossPct}%)`
              )
              .join(' · ')}
          </div>
        </div>
      )}

      {/* 2. Toolbar & Filter Pills */}
      <div className="debts-toolbar" data-tour="investments-toolbar">
        <div className="segmented-control">
          <button
            type="button"
            className={`seg-btn ${portfolioFilter === 'all' ? 'active' : ''}`}
            onClick={() => setPortfolioFilter('all')}
          >
            Todas <span className="seg-count">{analytics.items.length}</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${portfolioFilter === 'merchandise' ? 'active' : ''}`}
            onClick={() => setPortfolioFilter('merchandise')}
          >
            <Package size={14} /> Compra-Venta <span className="seg-count">{merchCount}</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${portfolioFilter === 'general' ? 'active' : ''}`}
            onClick={() => setPortfolioFilter('general')}
          >
            Ahorro / Capital <span className="seg-count">{generalCount}</span>
          </button>
          <button
            type="button"
            className={`seg-btn ${portfolioFilter === 'profitable' ? 'active' : ''}`}
            onClick={() => setPortfolioFilter('profitable')}
          >
            Con Ganancia <span className="seg-count">{profitableCount}</span>
          </button>
          {alertPositions.length > 0 && (
            <button
              type="button"
              className={`seg-btn ${portfolioFilter === 'alert' ? 'active' : ''}`}
              onClick={() => setPortfolioFilter('alert')}
            >
              En Alerta <span className="seg-count">{alertPositions.length}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          className={`btn ${isCreatorOpen ? 'btn-ghost' : 'btn-cyan'}`}
          data-tour="investments-create-button"
          onClick={() => setIsCreatorOpen((v) => !v)}
        >
          {isCreatorOpen ? (
            <>
              <ChevronUp size={16} /> Ocultar Formulario
            </>
          ) : (
            <>
              <Plus size={16} /> Nueva Inversión
            </>
          )}
        </button>
      </div>

      {/* 3. Collapsible Creator Panel */}
      {isCreatorOpen && (
        <form
          onSubmit={handleCreate}
          className="neon-card debts-creator-card"
          data-tour="investments-create-form"
        >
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
            <h4 style={{ margin: 0, fontSize: '0.98rem' }}>Registrar Nueva Inversión</h4>

            <div className="segmented-control" data-tour="investment-mode">
              <button
                type="button"
                className={`seg-btn ${invMode === 'merchandise' ? 'active' : ''}`}
                onClick={() => {
                  setInvMode('merchandise');
                  setCategory('negocio');
                }}
              >
                <Package size={14} /> Compra-Venta de Productos
              </button>
              <button
                type="button"
                className={`seg-btn ${invMode === 'general' ? 'active' : ''}`}
                onClick={() => setInvMode('general')}
              >
                <Wallet size={14} /> Ahorro / Capital General
              </button>
            </div>
          </div>

          <div className="debts-form-grid">
            <div>
              <label className="field-label">
                {invMode === 'merchandise'
                  ? 'Nombre del lote o negocio'
                  : 'Nombre de la inversión'}
              </label>
              <input
                type="text"
                required
                className="neon-input"
                placeholder={
                  invMode === 'merchandise'
                    ? 'Ej. Lote Audífonos y Cables, Compra-Venta Ropa...'
                    : 'Ej. Fondo en USD, Plazo Fijo, Reserva...'
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            {invMode === 'general' && (
              <div>
                <label className="field-label">Categoría</label>
                <select
                  className="neon-select"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value as InvestmentCategory)}
                >
                  {(Object.keys(INVESTMENT_CATEGORIES) as InvestmentCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {INVESTMENT_CATEGORIES[k].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="field-label">
                Aporte mensual planeado ({currencySymbol}) (Opcional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="neon-input mono-input"
                placeholder="0.00"
                value={targetStr}
                onChange={(e) => setTargetStr(e.target.value)}
              />
            </div>

            <div>
              <label className="field-label">Dónde o cómo opera (Opcional)</label>
              <input
                type="text"
                className="neon-input"
                placeholder="Ej. Efectivo y Transfermóvil, Casa..."
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
              />
            </div>
          </div>

          {/* Merchandise Products Breakdown Builder */}
          {invMode === 'merchandise' && (
            <div style={{ marginTop: '14px' }}>
              {renderProductDraftsEditor(productDrafts, setProductDrafts)}
            </div>
          )}

          {/* Collapsible Advanced Risk & Loss Limit Settings */}
          <div style={{ marginTop: '12px' }}>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              data-tour="investment-advanced-toggle"
              onClick={() => setShowAdvancedRisk((v) => !v)}
            >
              <SlidersHorizontal size={13} />{' '}
              {showAdvancedRisk
                ? 'Ocultar riesgo, liquidez y notas'
                : 'Ajustar riesgo, tope de pérdida y notas (opcional)'}
            </button>

            {showAdvancedRisk && (
              <div
                className="debts-form-grid"
                data-tour="investment-advanced-options"
                style={{ marginTop: '10px' }}
              >
                <div>
                  <label className="field-label">Nivel de riesgo</label>
                  <select
                    className="neon-select"
                    value={riskLevel}
                    onChange={(e) => setRiskLevel(e.target.value as InvestmentRiskLevel)}
                  >
                    {RISK_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {INVESTMENT_RISK_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Disponibilidad / Liquidez</label>
                  <select
                    className="neon-select"
                    value={liquidity}
                    onChange={(e) => setLiquidity(e.target.value as InvestmentLiquidity)}
                  >
                    {LIQUIDITY_ORDER.map((l) => (
                      <option key={l} value={l}>
                        {INVESTMENT_LIQUIDITY_META[l].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Ganancia esperada (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    className="neon-input mono-input"
                    value={expectedRoiStr}
                    onChange={(e) => setExpectedRoiStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Tope de pérdida permitido (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    className="neon-input mono-input"
                    value={maxLossStr}
                    onChange={(e) => setMaxLossStr(e.target.value)}
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label className="field-label">Notas</label>
                  <input
                    type="text"
                    className="neon-input"
                    placeholder="Proveedores, detalles o recordatorios..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            )}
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
            {invMode === 'merchandise' ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div
                  className="neon-switch"
                  onClick={() => setDeductPurchaseLedger((v) => !v)}
                  role="switch"
                  aria-checked={deductPurchaseLedger}
                >
                  <div className={`switch-track ${deductPurchaseLedger ? 'on' : ''}`}>
                    <div className="switch-thumb" />
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    Descontar esta compra hoy del Libro Diario (en la moneda elegida de cada producto)
                  </span>
                </div>

                {deductPurchaseLedger && (
                  <div style={{ display: 'inline-flex', gap: '6px' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        purchaseMethod === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                      }`}
                      onClick={() => setPurchaseMethod('efectivo')}
                    >
                      <Banknote size={13} /> Efectivo
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        purchaseMethod === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                      }`}
                      onClick={() => setPurchaseMethod('transferencia')}
                    >
                      <Smartphone size={13} /> Transferencia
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
                data-tour="investments-save"
              >
                <Check size={15} /> {creating ? 'Guardando...' : 'Guardar Inversión'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 4. Investment Cards Grid */}
      {filteredPositions.length === 0 ? (
        <div className="neon-card empty-state" data-tour="investments-list">
          <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>
            No hay inversiones en esta vista
          </h4>
          <p style={{ margin: 0, fontSize: '0.86rem' }}>
            Usa el botón «+ Nueva Inversión» para crear una operación de Compra-Venta de Productos
            (comprando en la moneda que decidas y vendiendo en una o varias monedas) o un fondo de
            ahorro.
          </p>
        </div>
      ) : (
        <div className="debts-cards-grid" data-tour="investments-list">
          {filteredPositions.map((pos) => {
            const inv = pos.investment;
            const riskMeta = INVESTMENT_RISK_META[pos.riskLevel];
            const liqMeta = INVESTMENT_LIQUIDITY_META[pos.liquidity];
            const catMeta =
              INVESTMENT_CATEGORIES[inv.category] || INVESTMENT_CATEGORIES.otro;
            const monthStatus = statusMap.get(inv.id);
            const eventsList = inv.events || [];
            const isHistoryOpen = Boolean(expandedHistoryIds[inv.id]);
            const collectedEntries = Object.entries(pos.collectedByCurrency || {});

            return (
              <div
                key={inv.id}
                className={`neon-card debt-card ${
                  pos.isStopLossBreached ? 'card-magenta' : ''
                }`}
              >
                {/* Top Header */}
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
                      <span className="debt-kind-tag receivable">
                        {pos.isMerchandise ? 'COMPRA-VENTA' : catMeta.badge}
                      </span>
                      <span className={`inv-risk-pill ${riskMeta.badgeClass}`}>
                        {riskMeta.shortLabel}
                      </span>
                      <span className="debt-status-chip on-track">{liqMeta.shortLabel}</span>
                      {!inv.active && (
                        <span className="debt-status-chip overdue">Archivada</span>
                      )}
                    </div>

                    <h4 style={{ margin: '0 0 3px', fontSize: '1.05rem' }}>{inv.name}</h4>
                    {(inv.platform || inv.notes) && (
                      <div className="debt-counterparty-line">
                        {inv.platform && <span>{inv.platform}</span>}
                        {inv.platform && inv.notes && <span>·</span>}
                        {inv.notes && <span>{inv.notes}</span>}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Editar inversión o productos"
                      onClick={() => openEdit(pos)}
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      title="Eliminar o archivar"
                      onClick={() => onDeleteInvestment(inv.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                {/* Key Financial Numbers */}
                <div className="debt-numbers-row">
                  <div>
                    <span className="debt-num-label">Invertido</span>
                    <strong className="mono">
                      {formatMoney(pos.totalInvested, currencySymbol)}
                    </strong>
                  </div>
                  <div>
                    <span className="debt-num-label">
                      {pos.isMerchandise ? 'Valor Stock + Cobrado' : 'Valor + Cobrado'}
                    </span>
                    <strong className="mono text-cyan">
                      {formatMoney(pos.totalWealthGenerated, currencySymbol)}
                    </strong>
                  </div>
                  <div>
                    <span className="debt-num-label">Ganancia / Pérdida</span>
                    <strong
                      className={`mono ${
                        pos.netProfitLoss > 0.009
                          ? 'text-emerald'
                          : pos.netProfitLoss < -0.009
                            ? 'text-magenta'
                            : ''
                      }`}
                    >
                      {formatMoney(pos.netProfitLoss, currencySymbol, true)} (
                      {pos.roiPercent >= 0 ? '+' : ''}
                      {pos.roiPercent}%)
                    </strong>
                  </div>
                </div>

                {/* Multi-currency collected summary strip */}
                {collectedEntries.length > 0 && (
                  <div className="debt-interest-breakdown" style={{ marginTop: '8px' }}>
                    <span>Cobrado por ventas:</span>
                    {collectedEntries.map(([curr, val]) => (
                      <strong key={curr} className="mono text-emerald">
                        +{formatMoney(val, findCurrencyOption(curr).symbol)} {curr}
                      </strong>
                    ))}
                  </div>
                )}

                {/* MERCHANDISE PRODUCTS BREAKDOWN */}
                {pos.isMerchandise && pos.productsMetrics.length > 0 && (
                  <div className="merch-products-list">
                    {pos.productsMetrics.map((pm) => {
                      const p = pm.product;
                      const buySym = findCurrencyOption(p.purchaseCurrency).symbol;
                      const soldEntries = Object.entries(pm.collectedByCurrency);

                      return (
                        <div key={p.id} className="merch-product-row">
                          <div className="merch-product-row-top">
                            <div>
                              <strong style={{ fontSize: '0.88rem' }}>{p.name}</strong>
                              <div
                                style={{
                                  fontSize: '0.75rem',
                                  color: 'var(--text-secondary)',
                                  marginTop: '2px',
                                }}
                              >
                                Compra: {pm.unitsBought} {p.unitLabel} · Costo real/{p.unitLabel}:{' '}
                                <strong className="mono">
                                  {formatMoney(pm.effectiveUnitCostInPurchaseCurrency, buySym)}{' '}
                                  {p.purchaseCurrency}
                                </strong>{' '}
                                (Lote: {formatMoney(pm.batchCostInPurchaseCurrency, buySym)}{' '}
                                {p.purchaseCurrency})
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <span
                                className={`debt-status-chip ${
                                  pm.unitsRemaining > 0 ? 'on-track' : 'settled'
                                }`}
                              >
                                {pm.unitsRemaining > 0
                                  ? `Stock: ${pm.unitsRemaining} de ${pm.unitsBought} ${p.unitLabel}`
                                  : `Agotado (${pm.unitsSold} vend.)`}
                              </span>

                              {pm.unitsRemaining > 0 && inv.active && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-emerald"
                                  style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                                  onClick={() => openSaleModal(pos, 'product_sale', p.id)}
                                >
                                  Vender
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Target selling prices & break-even per currency */}
                          {pm.projections.length > 0 && (
                            <div className="merch-projections-pills">
                              {pm.projections.map((proj) => {
                                const sSym = findCurrencyOption(proj.currencyCode).symbol;
                                return (
                                  <span key={proj.currencyCode} className="merch-proj-pill">
                                    Venta <strong>{proj.currencyCode}</strong>:{' '}
                                    <span className="mono">
                                      {formatMoney(proj.unitSalePrice, sSym)}
                                    </span>
                                    {proj.transferUnitSalePrice !== undefined && (
                                      <span className="text-violet">
                                        {' · '}Transf.:{' '}
                                        <strong className="mono">
                                          {formatMoney(proj.transferUnitSalePrice, sSym)}
                                        </strong>
                                      </span>
                                    )}
                                    {proj.rateAvailable && (
                                      <>
                                        {' · '}
                                        <span
                                          className={
                                            proj.projectedTotalProfitInSaleCurrency >= 0
                                              ? 'text-emerald'
                                              : 'text-magenta'
                                          }
                                        >
                                          {proj.marginPercent >= 0 ? '+' : ''}
                                          {proj.marginPercent}%
                                        </span>
                                        {proj.breakEvenUnits > 0 && (
                                          <span>
                                            {' · '}Recupera con {proj.breakEvenUnits} {p.unitLabel}
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {(pm.unitsSold > 0 || pm.unitsShrinkage > 0) && (
                            <div
                              style={{
                                fontSize: '0.74rem',
                                color: 'var(--text-muted)',
                                marginTop: '5px',
                                display: 'flex',
                                gap: '10px',
                                flexWrap: 'wrap',
                              }}
                            >
                              <span>
                                Vendidas: <strong>{pm.unitsSold}</strong> {p.unitLabel}
                              </span>
                              {pm.unitsShrinkage > 0 && (
                                <span className="text-magenta">
                                  Merma: {pm.unitsShrinkage} {p.unitLabel}
                                </span>
                              )}
                              {soldEntries.length > 0 && (
                                <span className="text-emerald">
                                  Cobrado:{' '}
                                  {soldEntries
                                    .map(
                                      ([c, v]) =>
                                        `${formatMoney(v, findCurrencyOption(c).symbol)} ${c}`
                                    )
                                    .join(' · ')}
                                </span>
                              )}
                              {pm.collectedEfectivoInPortfolioCurrency > 0 && (
                                <span>
                                  Efec:{' '}
                                  <strong className="mono text-emerald">
                                    {formatMoney(
                                      pm.collectedEfectivoInPortfolioCurrency,
                                      currencySymbol
                                    )}
                                  </strong>
                                </span>
                              )}
                              {pm.collectedTransferenciaInPortfolioCurrency > 0 && (
                                <span>
                                  Transf.:{' '}
                                  <strong className="mono text-violet">
                                    {formatMoney(
                                      pm.collectedTransferenciaInPortfolioCurrency,
                                      currencySymbol
                                    )}
                                  </strong>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Monthly contribution bar if monthlyTarget > 0 */}
                {inv.monthlyTarget > 0 && monthStatus && (
                  <div style={{ margin: '10px 0' }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.75rem',
                        color: 'var(--text-secondary)',
                        marginBottom: '4px',
                      }}
                    >
                      <span>
                        Aporte este mes:{' '}
                        <strong className="mono">
                          {formatMoney(monthStatus.contributedThisMonth, currencySymbol)}
                        </strong>{' '}
                        de {formatMoney(inv.monthlyTarget, currencySymbol)}
                      </span>
                      <span>{monthStatus.percentCompleted}%</span>
                    </div>
                    <div className="progress-track" style={{ height: '6px' }}>
                      <div
                        className="progress-fill fill-violet"
                        style={{ width: `${Math.min(100, monthStatus.percentCompleted)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Inline Quick Contribute Drawer */}
                {contribInvId === inv.id && (
                  <div
                    className="debt-interest-config-box"
                    style={{ marginTop: '10px', marginBottom: '8px' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        gap: '8px',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                      }}
                    >
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        autoFocus
                        className="neon-input mono-input"
                        style={{ width: '130px' }}
                        placeholder={`Monto (${currencySymbol})`}
                        value={contribAmountStr}
                        onChange={(e) => setContribAmountStr(e.target.value)}
                      />
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          contribMethod === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                        }`}
                        onClick={() => setContribMethod('efectivo')}
                      >
                        Efectivo
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          contribMethod === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                        }`}
                        onClick={() => setContribMethod('transferencia')}
                      >
                        Transferencia
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-cyan"
                        onClick={async () => {
                          const amt = parseFloat(contribAmountStr);
                          if (!Number.isNaN(amt) && amt > 0) {
                            await onQuickContribute(inv, amt, contribMethod);
                            setContribInvId(null);
                            setContribAmountStr('');
                          }
                        }}
                      >
                        <Check size={14} /> Aportar
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => setContribInvId(null)}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Strip */}
                <div className="debt-card-actions" style={{ marginTop: '12px' }}>
                  {inv.active && pos.isMerchandise && pos.productsMetrics.length > 0 && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-emerald"
                        onClick={() => openSaleModal(pos, 'product_sale')}
                      >
                        <ShoppingBag size={14} /> Registrar Venta
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-cyan"
                        onClick={() => openSaleModal(pos, 'product_restock')}
                        title="Comprar nuevo lote y sumar unidades al stock"
                      >
                        <Plus size={14} /> Reabastecer
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => openSaleModal(pos, 'product_shrinkage')}
                      >
                        Merma
                      </button>
                    </>
                  )}

                  {inv.active && (
                    <>
                      {!pos.isMerchandise && (
                        <button
                          type="button"
                          className="btn btn-sm btn-emerald"
                          onClick={() => openEventModal(pos, 'return_payout')}
                        >
                          <TrendingUp size={14} /> Registrar Ganancia
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-sm btn-cyan"
                        onClick={() => {
                          setContribInvId(contribInvId === inv.id ? null : inv.id);
                          setContribAmountStr(
                            inv.monthlyTarget > 0 ? String(inv.monthlyTarget) : ''
                          );
                        }}
                      >
                        <Plus size={14} /> Aportar
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() =>
                          openEventModal(
                            pos,
                            pos.isMerchandise ? 'return_payout' : 'valuation_sync'
                          )
                        }
                      >
                        Más Movimientos
                      </button>
                    </>
                  )}

                  {eventsList.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ marginLeft: 'auto' }}
                      onClick={() =>
                        setExpandedHistoryIds((prev) => ({
                          ...prev,
                          [inv.id]: !prev[inv.id],
                        }))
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
                        const meta =
                          INVESTMENT_EVENT_META[ev.kind] ||
                          INVESTMENT_EVENT_META.return_payout;
                        const prodName = ev.productId
                          ? (inv.products || []).find((x) => x.id === ev.productId)?.name
                          : undefined;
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
                                <span className={`inv-ev-badge tone-${meta.tone}`}>
                                  {meta.badge}
                                </span>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  {formatShortDate(ev.date)}
                                </span>
                                {prodName && (
                                  <strong style={{ fontSize: '0.76rem' }}>
                                    {ev.unitsCount ? `${ev.unitsCount}× ` : ''}
                                    {prodName}
                                  </strong>
                                )}
                                {(ev.paymentCollectionMode || ev.paymentMethod) && (
                                  <span className="inv-ev-ledger-chip">
                                    {ev.creditedToLedger
                                      ? `Libro Diario (${ev.linkedCurrencyCode || currencyCode}) · `
                                      : ''}
                                    {ev.paymentCollectionMode === 'split'
                                      ? 'Mixto (Efec + Transf)'
                                      : getPaymentMethodLabel(
                                          ev.paymentCollectionMode === 'transferencia'
                                            ? 'transferencia'
                                            : ev.paymentMethod || 'efectivo'
                                        )}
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
                              {ev.kind === 'product_sale' && ev.saleCurrency ? (
                                <strong className="mono text-emerald" style={{ fontSize: '0.84rem' }}>
                                  +
                                  {formatMoney(
                                    ev.amountInSaleCurrency ?? ev.amount,
                                    findCurrencyOption(ev.saleCurrency).symbol
                                  )}{' '}
                                  {ev.saleCurrency}
                                </strong>
                              ) : ev.kind === 'product_restock' ? (
                                <strong className="mono text-cyan" style={{ fontSize: '0.84rem' }}>
                                  +{ev.unitsCount} uds ·{' '}
                                  {formatMoney(
                                    ev.amountInSaleCurrency ?? ev.amount,
                                    findCurrencyOption(ev.saleCurrency || currencyCode).symbol
                                  )}{' '}
                                  {ev.saleCurrency || currencyCode}
                                </strong>
                              ) : ev.kind === 'product_shrinkage' ? (
                                <span className="mono text-magenta" style={{ fontSize: '0.8rem' }}>
                                  -{ev.unitsCount} uds
                                </span>
                              ) : (
                                <strong className="mono" style={{ fontSize: '0.84rem' }}>
                                  {formatMoney(ev.amount, currencySymbol)}
                                </strong>
                              )}
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Revertir movimiento"
                                onClick={() => onDeleteInvestmentEvent(inv.id, ev.id)}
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

      {/* 5. Protected Modal: Merchandise Multi-Currency Sale / Shrinkage */}
      {saleModalPos && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '540px' }}>
            <div className="modal-header">
              <h3>
                {saleActionKind === 'product_sale'
                  ? `Registrar Venta · ${saleModalPos.investment.name}`
                  : saleActionKind === 'product_restock'
                    ? `Reabastecer Stock · ${saleModalPos.investment.name}`
                    : `Registrar Merma · ${saleModalPos.investment.name}`}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSaleModalPos(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="inv-modal-kind-tabs" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
              <button
                type="button"
                className={`inv-modal-kind-btn ${
                  saleActionKind === 'product_sale' ? 'active' : ''
                }`}
                onClick={() => setSaleActionKind('product_sale')}
              >
                Venta
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${
                  saleActionKind === 'product_restock' ? 'active' : ''
                }`}
                onClick={() => setSaleActionKind('product_restock')}
              >
                + Reabastecer Stock
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${
                  saleActionKind === 'product_shrinkage' ? 'active' : ''
                }`}
                onClick={() => setSaleActionKind('product_shrinkage')}
              >
                Merma / Daño
              </button>
            </div>

            <form
              onSubmit={handleSaveSaleOrShrinkage}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}
            >
              <div>
                <label className="field-label">Producto</label>
                <select
                  className="neon-select"
                  value={saleProductId}
                  onChange={(e) => handleSelectSaleProduct(e.target.value)}
                >
                  {saleModalPos.productsMetrics.map((pm) => (
                    <option key={pm.product.id} value={pm.product.id}>
                      {pm.product.name} (Disponible: {pm.unitsRemaining} {pm.product.unitLabel})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '12px' }}>
                <div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      marginBottom: '4px',
                    }}
                  >
                    <label className="field-label" style={{ margin: 0 }}>
                      {saleActionKind === 'product_restock'
                        ? 'Unidades reales de este lote'
                        : 'Cantidad de unidades'}
                    </label>
                    {saleActionKind === 'product_restock' && (
                      <button
                        type="button"
                        className="quick-preset-add-trigger"
                        style={{ padding: '2px 7px', fontSize: '0.7rem' }}
                        onClick={() => setShowPackCalc((v) => !v)}
                        title="Calcular automáticamente si compraste por cajas, paquetes o sacos variables"
                      >
                        <Boxes size={11} /> {showPackCalc ? 'Ocultar cajas' : 'Por cajas/paq.'}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    autoFocus
                    placeholder={saleActionKind === 'product_restock' ? 'Ej. 18, 27.5, 40...' : '1'}
                    className="neon-input mono-input"
                    value={saleUnitsStr}
                    onChange={(e) => setSaleUnitsStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Fecha</label>
                  <input
                    type="date"
                    required
                    className="neon-input"
                    value={saleDate}
                    onChange={(e) => setSaleDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Calculadora opcional de Cajas / Paquetes Variables al reabastecer */}
              {saleActionKind === 'product_restock' && showPackCalc && (
                <div className="split-payment-box" style={{ marginBottom: 0 }}>
                  <div>
                    <label className="field-label">Cant. paquetes / cajas</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="neon-input mono-input"
                      placeholder="Ej. 3"
                      value={packCountStr}
                      onChange={(e) =>
                        applyPackCalculation(e.target.value, unitsPerPackStr, looseUnitsStr)
                      }
                    />
                  </div>
                  <div>
                    <label className="field-label">Uds por paquete</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="neon-input mono-input"
                      placeholder="Ej. 12"
                      value={unitsPerPackStr}
                      onChange={(e) =>
                        applyPackCalculation(packCountStr, e.target.value, looseUnitsStr)
                      }
                    />
                  </div>
                  <div>
                    <label className="field-label">+ Sueltas extra</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      className="neon-input mono-input"
                      placeholder="0"
                      value={looseUnitsStr}
                      onChange={(e) =>
                        applyPackCalculation(packCountStr, unitsPerPackStr, e.target.value)
                      }
                    />
                  </div>
                </div>
              )}

              {saleActionKind === 'product_restock' && (() => {
                const selMetric = saleModalPos.productsMetrics.find(
                  (m) => m.product.id === saleProductId
                );
                const buyCurr = restockCurrency || selMetric?.product.purchaseCurrency || currencyCode;
                const buySym = findCurrencyOption(buyCurr).symbol;
                const addUnits = Math.max(0, parseFloat(saleUnitsStr) || 0);
                const uCost = Math.max(0, parseFloat(restockUnitCostStr) || 0);
                const bulkCost = Math.max(0, parseFloat(restockTotalLotStr) || 0);
                const xCost = Math.max(0, parseFloat(restockExtraCostStr) || 0);
                const merchCost =
                  restockCostMode === 'total_lot' ? bulkCost : round2(addUnits * uCost);
                const lotTotal = round2(merchCost + xCost);
                const impliedUnitCost =
                  addUnits > 0 ? round2(lotTotal / addUnits) : 0;
                const nextStock = round2((selMetric?.unitsRemaining || 0) + addUnits);

                return (
                  <>
                    {/* Moneda en la que compraste este lote */}
                    <div>
                      <label className="field-label">¿En qué moneda pagaste este lote?</label>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {quickSaleCurrencies.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`btn btn-sm ${
                              restockCurrency === c ? 'btn-cyan' : 'btn-ghost'
                            }`}
                            onClick={() => setRestockCurrency(c)}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Selector: Costo Unitario vs Costo Total del Bulto Variable */}
                    <div className="type-switch" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                      <button
                        type="button"
                        className={`type-switch-btn ${
                          restockCostMode === 'unit' ? 'active-income' : ''
                        }`}
                        style={{ justifyContent: 'center' }}
                        onClick={() => setRestockCostMode('unit')}
                      >
                        Por Costo Unitario
                      </button>
                      <button
                        type="button"
                        className={`type-switch-btn ${
                          restockCostMode === 'total_lot' ? 'active-transfer' : ''
                        }`}
                        style={{ justifyContent: 'center' }}
                        onClick={() => setRestockCostMode('total_lot')}
                      >
                        Por Costo Total del Bulto
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      {restockCostMode === 'unit' ? (
                        <div>
                          <label className="field-label">
                            Costo por unidad ({buySym} {buyCurr})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            className="neon-input mono-input"
                            placeholder="0.00"
                            value={restockUnitCostStr}
                            onChange={(e) => setRestockUnitCostStr(e.target.value)}
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="field-label">
                            Total pagado por el bulto ({buySym} {buyCurr})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            className="neon-input mono-input"
                            placeholder="Ej. 140.00"
                            value={restockTotalLotStr}
                            onChange={(e) => setRestockTotalLotStr(e.target.value)}
                          />
                        </div>
                      )}

                      <div>
                        <label className="field-label">
                          Gastos extra del lote ({buySym}) (Opc.)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="neon-input mono-input"
                          placeholder="Envío / transporte (0.00)"
                          value={restockExtraCostStr}
                          onChange={(e) => setRestockExtraCostStr(e.target.value)}
                        />
                      </div>
                    </div>

                    {lotTotal > 0 && (
                      <div className="merch-cost-summary-strip">
                        <span>
                          Total lote:{' '}
                          <strong className="mono text-cyan">
                            {formatMoney(lotTotal, buySym)} {buyCurr}
                          </strong>{' '}
                          {addUnits > 0 && (
                            <small>
                              ({formatMoney(impliedUnitCost, buySym)}/{selMetric?.product.unitLabel || 'ud'})
                            </small>
                          )}
                        </span>
                        <span>
                          Nuevo stock:{' '}
                          <strong className="mono text-emerald">
                            {nextStock} {selMetric?.product.unitLabel || 'uds'}
                          </strong>
                        </span>
                      </div>
                    )}

                    {/* Forma de pago de este reabastecimiento */}
                    <div>
                      <label className="field-label">¿Cómo pagaste esta recompra?</label>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            saleCollectionMode === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                          }`}
                          style={{ flex: 1 }}
                          onClick={() => handleSelectCollectionMode('efectivo')}
                        >
                          <Banknote size={14} /> Efectivo
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            saleCollectionMode === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                          }`}
                          style={{ flex: 1 }}
                          onClick={() => handleSelectCollectionMode('transferencia')}
                        >
                          <Smartphone size={14} /> Transferencia
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${
                            saleCollectionMode === 'split' ? 'btn-cyan' : 'btn-ghost'
                          }`}
                          style={{ flex: 1 }}
                          onClick={() => handleSelectCollectionMode('split')}
                        >
                          <Sparkles size={14} /> Mixto
                        </button>
                      </div>
                    </div>

                    {saleCollectionMode === 'split' && (
                      <div className="split-payment-box" style={{ marginBottom: 0 }}>
                        <div>
                          <label className="field-label" style={{ color: 'var(--neon-emerald)' }}>
                            Efectivo ({buySym})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="neon-input mono-input"
                            placeholder="0.00"
                            value={saleSplitEfStr}
                            onChange={(e) => {
                              const ef = Math.max(0, parseFloat(e.target.value) || 0);
                              setSaleSplitEfStr(e.target.value);
                              if (lotTotal > 0 && ef <= lotTotal) {
                                setSaleSplitTrStr(String(round2(lotTotal - ef)));
                              }
                            }}
                          />
                        </div>
                        <div>
                          <label className="field-label" style={{ color: 'var(--neon-violet)' }}>
                            Transferencia ({buySym})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            className="neon-input mono-input"
                            placeholder="0.00"
                            value={saleSplitTrStr}
                            onChange={(e) => setSaleSplitTrStr(e.target.value)}
                          />
                        </div>
                        <div className="split-payment-total">
                          <span className="field-label">Suma</span>
                          <strong className="mono text-cyan">
                            {formatMoney(
                              round2(
                                (parseFloat(saleSplitEfStr) || 0) +
                                  (parseFloat(saleSplitTrStr) || 0)
                              ),
                              buySym
                            )}
                          </strong>
                        </div>
                      </div>
                    )}

                    {/* Actualizar precios de venta si cambió el costo del lote */}
                    <div className="inv-ledger-credit-box">
                      <div
                        className="neon-switch"
                        onClick={() => setUpdatePricesOnRestock((v) => !v)}
                        role="switch"
                        aria-checked={updatePricesOnRestock}
                      >
                        <div className={`switch-track ${updatePricesOnRestock ? 'on' : ''}`}>
                          <div className="switch-thumb" />
                        </div>
                        <span>
                          Ajustar precio de venta ({saleCurrency}) con este nuevo lote
                        </span>
                      </div>

                      {updatePricesOnRestock && (
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '10px',
                            marginTop: '10px',
                          }}
                        >
                          <div>
                            <label className="field-label">
                              Nuevo precio Efectivo ({saleCurrency})
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="neon-input mono-input"
                              value={restockNewSalePriceStr}
                              onChange={(e) => setRestockNewSalePriceStr(e.target.value)}
                            />
                          </div>
                          <div>
                            <label className="field-label">
                              Nuevo precio Transf. ({saleCurrency})
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              className="neon-input mono-input"
                              placeholder="Opcional"
                              value={restockNewTransferPriceStr}
                              onChange={(e) => setRestockNewTransferPriceStr(e.target.value)}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="inv-ledger-credit-box">
                      <div
                        className="neon-switch"
                        onClick={() => setSaleCreditLedger((v) => !v)}
                        role="switch"
                        aria-checked={saleCreditLedger}
                      >
                        <div className={`switch-track ${saleCreditLedger ? 'on' : ''}`}>
                          <div className="switch-thumb" />
                        </div>
                        <span>
                          Descontar esta recompra de mi Libro Diario en{' '}
                          <strong>{buyCurr}</strong> (
                          {saleCollectionMode === 'split'
                            ? 'Mixto: Efec + Transf'
                            : saleCollectionMode === 'transferencia'
                              ? 'Por Transferencia'
                              : 'En Efectivo'}
                          )
                        </span>
                      </div>
                    </div>
                  </>
                );
              })()}

              {saleActionKind === 'product_sale' && (
                <>
                  {/* Selector SIEMPRE VISIBLE: Efectivo, Transferencia o Mixto */}
                  <div>
                    <label className="field-label">¿Cómo te pagaron esta venta?</label>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          saleCollectionMode === 'efectivo' ? 'btn-emerald' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        onClick={() => handleSelectCollectionMode('efectivo')}
                      >
                        <Banknote size={14} /> Efectivo
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          saleCollectionMode === 'transferencia' ? 'btn-violet' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        onClick={() => handleSelectCollectionMode('transferencia')}
                      >
                        <Smartphone size={14} /> Transferencia
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${
                          saleCollectionMode === 'split' ? 'btn-cyan' : 'btn-ghost'
                        }`}
                        style={{ flex: 1 }}
                        onClick={() => handleSelectCollectionMode('split')}
                      >
                        <Sparkles size={14} /> Mixto (Efec + Transf)
                      </button>
                    </div>
                  </div>

                  {/* Multi-Currency Sale Selector */}
                  <div>
                    <label className="field-label">¿En qué moneda cobraste esta venta?</label>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {quickSaleCurrencies.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className={`btn btn-sm ${
                            saleCurrency === c ? 'btn-cyan' : 'btn-ghost'
                          }`}
                          onClick={() => handleSelectSaleCurrency(c)}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: saleCurrency !== currencyCode ? '1fr 1fr' : '1fr',
                      gap: '12px',
                    }}
                  >
                    <div>
                      <label className="field-label">
                        Precio unitario cobrado ({findCurrencyOption(saleCurrency).symbol}{' '}
                        {saleCurrency} ·{' '}
                        {saleCollectionMode === 'transferencia'
                          ? 'Transferencia'
                          : saleCollectionMode === 'split'
                            ? 'Base Mixto'
                            : 'Efectivo'}
                        )
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required={saleCollectionMode !== 'split'}
                        className="neon-input mono-input"
                        placeholder="0.00"
                        value={saleUnitPriceStr}
                        onChange={(e) => {
                          setSaleUnitPriceStr(e.target.value);
                          if (saleCollectionMode === 'split') {
                            const u = Math.max(0, parseFloat(saleUnitsStr) || 0);
                            const p = Math.max(0, parseFloat(e.target.value) || 0);
                            const tot = round2(u * p);
                            if (tot > 0) {
                              const ef = Math.min(tot, Math.max(0, parseFloat(saleSplitEfStr) || 0));
                              setSaleSplitTrStr(String(round2(tot - ef)));
                            }
                          }
                        }}
                      />
                      {liveSaleSummary?.isCustomTransferPrice && (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--neon-violet)',
                            marginTop: '3px',
                          }}
                        >
                          Precio diferenciado por Transferencia cargado automáticamente (editable).
                        </div>
                      )}
                    </div>

                    {saleCurrency !== currencyCode && (
                      <div>
                        <label className="field-label">
                          Tasa opcional (CUP por 1 divisa)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="neon-input mono-input"
                          placeholder={
                            saleCollectionMode === 'transferencia'
                              ? 'Usa tasa Transferencia'
                              : 'Usa tasa Efectivo'
                          }
                          value={saleCustomRateStr}
                          onChange={(e) => setSaleCustomRateStr(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

                  {/* Desglose cuando la venta es Mixta (Efectivo + Transferencia) */}
                  {saleCollectionMode === 'split' && (
                    <div className="split-payment-box" style={{ marginBottom: 0 }}>
                      <div>
                        <label className="field-label" style={{ color: 'var(--neon-emerald)' }}>
                          Cobrado en Efectivo ({findCurrencyOption(saleCurrency).symbol})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="neon-input mono-input"
                          placeholder="0.00"
                          value={saleSplitEfStr}
                          onChange={(e) => {
                            const ef = Math.max(0, parseFloat(e.target.value) || 0);
                            setSaleSplitEfStr(e.target.value);
                            const baseTot = round2(
                              (parseFloat(saleUnitsStr) || 0) *
                                (parseFloat(saleUnitPriceStr) || 0)
                            );
                            if (baseTot > 0 && ef <= baseTot) {
                              setSaleSplitTrStr(String(round2(baseTot - ef)));
                            }
                          }}
                        />
                      </div>
                      <div>
                        <label className="field-label" style={{ color: 'var(--neon-violet)' }}>
                          Cobrado en Transf. ({findCurrencyOption(saleCurrency).symbol})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="neon-input mono-input"
                          placeholder="0.00"
                          value={saleSplitTrStr}
                          onChange={(e) => setSaleSplitTrStr(e.target.value)}
                        />
                      </div>
                      <div className="split-payment-total">
                        <span className="field-label">Total Venta</span>
                        <strong className="mono text-emerald">
                          {formatMoney(
                            round2(
                              (parseFloat(saleSplitEfStr) || 0) +
                                (parseFloat(saleSplitTrStr) || 0)
                            ),
                            findCurrencyOption(saleCurrency).symbol
                          )}
                        </strong>
                      </div>
                    </div>
                  )}

                  {liveSaleSummary && liveSaleSummary.totalInSaleCurr > 0 && (
                    <div className="merch-cost-summary-strip">
                      <span>
                        Total cobrado:{' '}
                        <strong className="mono text-emerald">
                          +
                          {formatMoney(
                            liveSaleSummary.totalInSaleCurr,
                            findCurrencyOption(saleCurrency).symbol
                          )}{' '}
                          {saleCurrency}
                        </strong>
                      </span>
                      {saleCurrency !== currencyCode && (
                        <span>
                          Equivalente cartera:{' '}
                          <strong className="mono text-cyan">
                            {formatMoney(liveSaleSummary.portfolioEquiv, currencySymbol)}{' '}
                            {currencyCode}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}

                  <div className="inv-ledger-credit-box">
                    <div
                      className="neon-switch"
                      onClick={() => setSaleCreditLedger((v) => !v)}
                      role="switch"
                      aria-checked={saleCreditLedger}
                    >
                      <div className={`switch-track ${saleCreditLedger ? 'on' : ''}`}>
                        <div className="switch-thumb" />
                      </div>
                      <span>
                        Sumar este cobro automáticamente a mi Libro Diario en{' '}
                        <strong>{saleCurrency}</strong> (
                        {saleCollectionMode === 'split'
                          ? 'Dividido en Efectivo + Transferencia'
                          : saleCollectionMode === 'transferencia'
                            ? 'Por Transferencia'
                            : 'En Efectivo'}
                        )
                      </span>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="field-label">Nota opcional</label>
                <input
                  type="text"
                  className="neon-input"
                  placeholder={
                    saleActionKind === 'product_sale'
                      ? 'Ej. Cliente habitual, entrega a domicilio...'
                      : 'Ej. Unidad defectuosa, regalo o uso propio...'
                  }
                  value={saleNote}
                  onChange={(e) => setSaleNote(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '4px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSaleModalPos(null)}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={savingSale} className="btn btn-emerald">
                  <Check size={15} />{' '}
                  {savingSale
                    ? 'Guardando...'
                    : saleActionKind === 'product_sale'
                      ? 'Confirmar Venta'
                      : saleActionKind === 'product_restock'
                        ? 'Confirmar Reabastecimiento'
                        : 'Registrar Merma'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Protected Modal: General Investment Event (Profit / Withdraw / Loss / Value) */}
      {eventModalInv && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <h3>{eventModalInv.investment.name}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setEventModalInv(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="inv-modal-kind-tabs" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'return_payout' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('return_payout');
                  setEventCreditToLedger(true);
                  setEventAmountStr('');
                }}
              >
                Ganancia
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${
                  eventKind === 'capital_withdraw' ? 'active' : ''
                }`}
                onClick={() => {
                  setEventKind('capital_withdraw');
                  setEventCreditToLedger(true);
                  setEventAmountStr('');
                }}
              >
                Retiro
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'loss_writeoff' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('loss_writeoff');
                  setEventCreditToLedger(false);
                  setEventAmountStr('');
                }}
              >
                Pérdida
              </button>
              <button
                type="button"
                className={`inv-modal-kind-btn ${eventKind === 'valuation_sync' ? 'active' : ''}`}
                onClick={() => {
                  setEventKind('valuation_sync');
                  setEventCreditToLedger(false);
                  setEventAmountStr(String(eventModalInv.activeValueInPlay));
                }}
              >
                Valor Actual
              </button>
            </div>

            <form
              onSubmit={handleSaveEvent}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}
            >
              <div className="inv-modal-explainer">
                {eventKind === 'return_payout' &&
                  'Registra una ganancia o rendimiento cobrado de esta inversión.'}
                {eventKind === 'capital_withdraw' &&
                  'Registra capital que retiraste de la inversión de vuelta a tu bolsillo.'}
                {eventKind === 'loss_writeoff' &&
                  'Registra una pérdida o baja de valor sobre el capital invertido.'}
                {eventKind === 'valuation_sync' &&
                  'Actualiza cuánto vale hoy esta inversión para calcular tu retorno real.'}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label className="field-label">Monto ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min={eventKind === 'valuation_sync' ? '0' : '0.01'}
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

              {(eventKind === 'return_payout' || eventKind === 'capital_withdraw') && (
                <div className="inv-ledger-credit-box">
                  <div
                    className="neon-switch"
                    onClick={() => setEventCreditToLedger((v) => !v)}
                    role="switch"
                    aria-checked={eventCreditToLedger}
                  >
                    <div className={`switch-track ${eventCreditToLedger ? 'on' : ''}`}>
                      <div className="switch-thumb" />
                    </div>
                    <span>Sumar esta entrada a mi Libro Diario</span>
                  </div>

                  {eventCreditToLedger && (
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
                  placeholder="Detalle del movimiento..."
                  value={eventNote}
                  onChange={(e) => setEventNote(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '4px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEventModalInv(null)}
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

      {/* 7. Protected Modal: Edit Investment & Products */}
      {editingInv && (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: '780px' }}>
            <div className="modal-header">
              <h3>Editar Inversión</h3>
              <button type="button" className="icon-btn" onClick={() => setEditingInv(null)}>
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`seg-btn ${editMode === 'merchandise' ? 'active' : ''}`}
                    onClick={() => setEditMode('merchandise')}
                  >
                    <Package size={14} /> Compra-Venta de Productos
                  </button>
                  <button
                    type="button"
                    className={`seg-btn ${editMode === 'general' ? 'active' : ''}`}
                    onClick={() => setEditMode('general')}
                  >
                    Ahorro / Capital General
                  </button>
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
                  <span>Activa</span>
                </div>
              </div>

              <div className="debts-form-grid">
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

                <div>
                  <label className="field-label">Aporte mensual ({currencySymbol})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="neon-input mono-input"
                    value={editTargetStr}
                    onChange={(e) => setEditTargetStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Riesgo</label>
                  <select
                    className="neon-select"
                    value={editRiskLevel}
                    onChange={(e) => setEditRiskLevel(e.target.value as InvestmentRiskLevel)}
                  >
                    {RISK_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {INVESTMENT_RISK_META[r].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="field-label">Tope de pérdida (%)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    className="neon-input mono-input"
                    value={editMaxLossStr}
                    onChange={(e) => setEditMaxLossStr(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label">Dónde opera</label>
                  <input
                    type="text"
                    className="neon-input"
                    value={editPlatform}
                    onChange={(e) => setEditPlatform(e.target.value)}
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

              {editMode === 'merchandise' &&
                renderProductDraftsEditor(editProductDrafts, setEditProductDrafts)}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  marginTop: '6px',
                }}
              >
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingInv(null)}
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
