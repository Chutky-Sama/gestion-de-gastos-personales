import {
  AppDatabase,
  BudgetRuleConfig,
  BudgetRuleDebtMode,
  CurrencyLedgerWorkspace,
  DebtDefinition,
  DebtInterestMode,
  DebtPriority,
  FixedBillTemplate,
  InvestmentCategory,
  InvestmentDefinition,
  InvestmentLiquidity,
  InvestmentProductItem,
  InvestmentRiskLevel,
  KakeiboPillar,
  LedgerEntry,
  LedgerEntryWithBalance,
  ManualCurrencyRate,
  MonthRecord,
  PaymentMethod,
  SavingsGoal,
} from './types';

/**
 * Convierte un monto entre dos monedas usando la pizarra local de tasas en base CUP.
 * Si falta una tasa, retorna el monto sin escalar (1:1) con bandera rateAvailable=false.
 */
export function convertCurrencyAmount(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  ratesMap: Record<string, ManualCurrencyRate> = {},
  method: PaymentMethod = 'efectivo'
): { converted: number; effectiveRate: number; rateAvailable: boolean } {
  const cleanAmt = Number.isFinite(amount) ? amount : 0;
  const from = (fromCurrency || 'CUP').toUpperCase();
  const to = (toCurrency || 'CUP').toUpperCase();
  if (from === to) {
    return { converted: round2(cleanAmt), effectiveRate: 1, rateAvailable: true };
  }

  const getCupPerUnit = (code: string): number => {
    if (code === 'CUP') return 1;
    const r = ratesMap[code];
    if (!r) return 0;
    if (r.useSeparateChannels) {
      return method === 'transferencia'
        ? Number(r.rateTransferencia) || Number(r.rateEfectivo) || 0
        : Number(r.rateEfectivo) || 0;
    }
    return Number(r.rateEfectivo) || 0;
  };

  const fromCup = getCupPerUnit(from);
  const toCup = getCupPerUnit(to);
  if (fromCup <= 0 || toCup <= 0) {
    return { converted: round2(cleanAmt), effectiveRate: 1, rateAvailable: false };
  }

  const effectiveRate = fromCup / toCup;
  return {
    converted: round2(cleanAmt * effectiveRate),
    effectiveRate: Math.round(effectiveRate * 1000000) / 1000000,
    rateAvailable: true,
  };
}

export interface EnvelopeStatus {
  id: string;
  label: string;
  kanji: string;
  planned: number;
  spent: number;
  spentEfectivo: number;
  spentTransferencia: number;
  remaining: number;
  percentUsed: number;
  isOverBudget: boolean;
  enabled: boolean;
}

export interface InvestmentMonthStatus {
  investment: InvestmentDefinition;
  plannedThisMonth: number;
  contributedThisMonth: number;
  remainingThisMonth: number;
  percentCompleted: number;
  totalAllTime: number;
}

export interface WeekSummary {
  weekNumber: number;
  label: string;
  rangeLabel: string;
  income: number;
  expense: number;
  net: number;
}

export interface MonthComputedSummary {
  monthKey: string;
  salary: number;
  salaryEfectivo: number;
  salaryTransferencia: number;
  carryover: number;
  carryoverEfectivo: number;
  carryoverTransferencia: number;
  openingEfectivo: number;
  openingTransferencia: number;
  openingBalance: number;
  totalExtraIncome: number;
  totalAdjustmentsUp: number;
  totalAdjustmentsDown: number;
  generalDirectOutflow: number;
  grossAvailableForMonth: number;
  totalOutflowAll: number;
  totalInflowAll: number;
  inflowEfectivo: number;
  outflowEfectivo: number;
  inflowTransferencia: number;
  outflowTransferencia: number;
  currentEfectivoBalance: number;
  currentTransferenciaBalance: number;
  currentGeneralBalance: number;
  committedBudgetTotal: number;
  overBudgetExcess: number;
  pocketMoneyPlanned: number;
  pocketMoneySpent: number;
  pocketMoneyRemaining: number;
  budgetDeficit: number;
  pocketStatus: 'surplus' | 'exact' | 'deficit';
  envelopes: {
    hogar: EnvelopeStatus;
    deudas: EnvelopeStatus;
    manutenciones: EnvelopeStatus;
    inversiones: EnvelopeStatus;
    bolsillo: EnvelopeStatus;
    custom: EnvelopeStatus[];
  };
  investmentBreakdown: InvestmentMonthStatus[];
  ledgerAscending: LedgerEntryWithBalance[];
  ledgerDescending: LedgerEntryWithBalance[];
  weeklyBreakdown: WeekSummary[];
  pillarTotals: Record<KakeiboPillar, number>;
}

export function isPositiveEntry(type: LedgerEntry['type']): boolean {
  return type === 'income' || type === 'adjustment_up';
}

export function sortEntriesChronologically(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function computeAllTimeInvestmentTotals(
  monthsMap: Record<string, MonthRecord>,
  investments: InvestmentDefinition[]
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const inv of investments) {
    totals[inv.id] = 0;
  }
  for (const month of Object.values(monthsMap)) {
    for (const entry of month.entries) {
      if (
        (entry.type === 'expense' || entry.type === 'adjustment_down') &&
        entry.division === 'inversiones' &&
        entry.investmentId
      ) {
        totals[entry.investmentId] = round2((totals[entry.investmentId] || 0) + entry.amount);
      }
    }
  }
  return totals;
}

export const DEFAULT_RISK_DRAWDOWN_PCT: Record<InvestmentRiskLevel, number> = {
  bajo: 5,
  moderado: 15,
  alto: 35,
  especulativo: 70,
};

export const DEFAULT_EXPECTED_ROI_PCT: Record<InvestmentRiskLevel, number> = {
  bajo: 6,
  moderado: 14,
  alto: 25,
  especulativo: 45,
};

const RISK_SCORE_WEIGHTS: Record<InvestmentRiskLevel, number> = {
  bajo: 18,
  moderado: 45,
  alto: 74,
  especulativo: 95,
};

export function inferDefaultRiskByCategory(category: InvestmentCategory): InvestmentRiskLevel {
  switch (category) {
    case 'ahorro_meta':
    case 'renta_fija':
      return 'bajo';
    case 'divisas':
    case 'bienes_raices':
      return 'moderado';
    case 'cripto':
      return 'especulativo';
    case 'negocio':
    case 'acciones_etf':
    default:
      return 'alto';
  }
}

export function inferDefaultLiquidityByCategory(
  category: InvestmentCategory
): InvestmentLiquidity {
  switch (category) {
    case 'divisas':
    case 'ahorro_meta':
    case 'cripto':
      return 'inmediata';
    case 'negocio':
    case 'acciones_etf':
      return 'corto_plazo';
    case 'renta_fija':
      return 'mediano_plazo';
    case 'bienes_raices':
      return 'largo_plazo';
    default:
      return 'corto_plazo';
  }
}

export function resolveProductUnitSalePrice(
  product: InvestmentProductItem,
  saleCurrency: string,
  channel: PaymentMethod = 'efectivo'
): { price: number; isCustomTransferPrice: boolean } {
  const code = (saleCurrency || 'CUP').toUpperCase();
  const basePrice = round2(Math.max(0, Number(product.salePricesByCurrency?.[code]) || 0));
  if (channel === 'transferencia') {
    const explicitTr = round2(
      Math.max(0, Number(product.transferSalePricesByCurrency?.[code]) || 0)
    );
    if (explicitTr > 0) {
      return { price: explicitTr, isCustomTransferPrice: Math.abs(explicitTr - basePrice) > 0.009 };
    }
    const surchargePct = Math.max(0, Number(product.transferSurchargePercent) || 0);
    if (surchargePct > 0 && basePrice > 0) {
      return {
        price: round2(basePrice * (1 + surchargePct / 100)),
        isCustomTransferPrice: true,
      };
    }
  }
  return { price: basePrice, isCustomTransferPrice: false };
}

export interface ProductSaleProjection {
  currencyCode: string;
  unitSalePrice: number;
  transferUnitSalePrice?: number;
  unitCostInSaleCurrency: number;
  unitProfitInSaleCurrency: number;
  marginPercent: number;
  projectedTotalProfitInSaleCurrency: number;
  breakEvenUnits: number;
  rateAvailable: boolean;
}

export interface ProductComputedMetrics {
  product: InvestmentProductItem;
  batchCostInPurchaseCurrency: number;
  effectiveUnitCostInPurchaseCurrency: number; // Costo unitario real incluyendo transporte/envío
  batchCostInPortfolioCurrency: number;
  effectiveUnitCostInPortfolioCurrency: number;
  unitsBought: number;
  unitsSold: number;
  unitsShrinkage: number;
  unitsRemaining: number;
  stockSoldPercent: number;
  collectedByCurrency: Record<string, number>;
  collectedEfectivoByCurrency: Record<string, number>;
  collectedTransferenciaByCurrency: Record<string, number>;
  collectedEfectivoInPortfolioCurrency: number;
  collectedTransferenciaInPortfolioCurrency: number;
  revenueInPortfolioCurrency: number;
  realizedProfitInPortfolioCurrency: number;
  recoveredCapitalInPortfolioCurrency: number;
  shrinkageLossInPortfolioCurrency: number;
  remainingStockValueInPortfolioCurrency: number;
  projections: ProductSaleProjection[];
}

export interface InvestmentPerformanceMetrics {
  investment: InvestmentDefinition;
  isMerchandise: boolean;
  productsMetrics: ProductComputedMetrics[];
  collectedByCurrency: Record<string, number>;
  collectedEfectivoInPortfolioCurrency: number;
  collectedTransferenciaInPortfolioCurrency: number;
  riskLevel: InvestmentRiskLevel;
  liquidity: InvestmentLiquidity;
  totalInvested: number;
  realizedProfit: number;
  withdrawnPrincipal: number;
  recordedLosses: number;
  totalReturnedToHand: number;
  autoBookValue: number;
  hasManualValuation: boolean;
  activeValueInPlay: number;
  totalWealthGenerated: number;
  netProfitLoss: number;
  roiPercent: number;
  expectedRoiPercent: number;
  capitalRecoveryPercent: number;
  effectiveMaxLossPct: number;
  potentialAdverseLossAmount: number;
  currentDrawdownPct: number;
  isStopLossBreached: boolean;
}

export interface PortfolioAnalyticsSummary {
  items: InvestmentPerformanceMetrics[];
  byId: Record<string, InvestmentPerformanceMetrics>;
  totalInvestedAllTime: number;
  totalActiveValueInPlay: number;
  totalReturnedToHand: number;
  totalCollectedEfectivo: number;
  totalCollectedTransferencia: number;
  totalRealizedProfit: number;
  totalRecordedLosses: number;
  totalNetProfitLoss: number;
  overallRoiPercent: number;
  overallRecoveryPercent: number;
  totalAdverseRiskAmount: number;
  capitalByRisk: Record<InvestmentRiskLevel, number>;
  capitalByLiquidity: Record<InvestmentLiquidity, number>;
  usingPlannedWeightsForRiskMap: boolean;
  highRiskSharePercent: number;
  weightedRiskScore: number;
  stopLossAlertsCount: number;
}

export function computePortfolioAnalytics(
  monthsMap: Record<string, MonthRecord>,
  investments: InvestmentDefinition[],
  portfolioCurrency = 'CUP',
  ratesMap: Record<string, ManualCurrencyRate> = {}
): PortfolioAnalyticsSummary {
  const allTimeTotals = computeAllTimeInvestmentTotals(monthsMap, investments);

  const items: InvestmentPerformanceMetrics[] = investments.map((inv) => {
    const riskLevel = inv.riskLevel || inferDefaultRiskByCategory(inv.category);
    const liquidity = inv.liquidity || inferDefaultLiquidityByCategory(inv.category);
    const isMerchandise =
      inv.investmentMode === 'merchandise' || (inv.products !== undefined && inv.products.length > 0);
    const rawProducts = inv.products || [];

    const invCollectedByCurrency: Record<string, number> = {};
    let invCollectedEfPortfolio = 0;
    let invCollectedTrPortfolio = 0;

    // Build per-product unit economics & live stock
    const productsMetrics: ProductComputedMetrics[] = rawProducts.map((prod) => {
      const qtyBought = Math.max(0, Number(prod.quantityBought) || 0);
      const unitPurchase = Math.max(0, Number(prod.unitPurchaseCost) || 0);
      const extraCost = Math.max(0, Number(prod.extraCost) || 0);
      const batchCostInPurchaseCurrency = round2(qtyBought * unitPurchase + extraCost);
      const effectiveUnitCostInPurchaseCurrency =
        qtyBought > 0 ? round2(batchCostInPurchaseCurrency / qtyBought) : 0;

      const convToPortfolio = convertCurrencyAmount(
        batchCostInPurchaseCurrency,
        prod.purchaseCurrency || portfolioCurrency,
        portfolioCurrency,
        ratesMap
      );
      const batchCostInPortfolioCurrency = convToPortfolio.converted;
      const effectiveUnitCostInPortfolioCurrency =
        qtyBought > 0 ? round2(batchCostInPortfolioCurrency / qtyBought) : 0;

      let unitsSold = 0;
      let unitsShrinkage = 0;
      let revenueInPortfolioCurrency = 0;
      let prodCollectedEfPortfolio = 0;
      let prodCollectedTrPortfolio = 0;
      const prodCollectedByCurrency: Record<string, number> = {};
      const prodCollectedEfByCurrency: Record<string, number> = {};
      const prodCollectedTrByCurrency: Record<string, number> = {};

      for (const ev of inv.events || []) {
        if (ev.productId !== prod.id) continue;
        const units = Math.max(0, Number(ev.unitsCount) || 0);
        const evAmtPortfolio = round2(Math.max(0, Number(ev.amount) || 0));
        if (ev.kind === 'product_sale') {
          unitsSold = round2(unitsSold + units);
          revenueInPortfolioCurrency = round2(revenueInPortfolioCurrency + evAmtPortfolio);
          const sCurr = (ev.saleCurrency || portfolioCurrency).toUpperCase();
          const rawSaleAmt =
            ev.amountInSaleCurrency !== undefined && Number.isFinite(Number(ev.amountInSaleCurrency))
              ? round2(Math.max(0, Number(ev.amountInSaleCurrency)))
              : evAmtPortfolio;
          prodCollectedByCurrency[sCurr] = round2(
            (prodCollectedByCurrency[sCurr] || 0) + rawSaleAmt
          );
          invCollectedByCurrency[sCurr] = round2(
            (invCollectedByCurrency[sCurr] || 0) + rawSaleAmt
          );

          // Split cash vs transfer collection tracking
          const colMode =
            ev.paymentCollectionMode ||
            (ev.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo');
          let efSalePart = 0;
          let trSalePart = 0;
          if (colMode === 'split') {
            efSalePart = round2(Math.max(0, Number(ev.efectivoPortionInSaleCurrency) || 0));
            trSalePart = round2(Math.max(0, Number(ev.transferenciaPortionInSaleCurrency) || 0));
            if (efSalePart + trSalePart <= 0) {
              efSalePart = rawSaleAmt;
            }
          } else if (colMode === 'transferencia') {
            trSalePart = rawSaleAmt;
          } else {
            efSalePart = rawSaleAmt;
          }

          if (efSalePart > 0) {
            prodCollectedEfByCurrency[sCurr] = round2(
              (prodCollectedEfByCurrency[sCurr] || 0) + efSalePart
            );
          }
          if (trSalePart > 0) {
            prodCollectedTrByCurrency[sCurr] = round2(
              (prodCollectedTrByCurrency[sCurr] || 0) + trSalePart
            );
          }

          const totalParts = efSalePart + trSalePart;
          const efShare = totalParts > 0 ? efSalePart / totalParts : 1;
          const efPortAmt = round2(evAmtPortfolio * efShare);
          const trPortAmt = round2(evAmtPortfolio - efPortAmt);
          prodCollectedEfPortfolio = round2(prodCollectedEfPortfolio + efPortAmt);
          prodCollectedTrPortfolio = round2(prodCollectedTrPortfolio + trPortAmt);
          invCollectedEfPortfolio = round2(invCollectedEfPortfolio + efPortAmt);
          invCollectedTrPortfolio = round2(invCollectedTrPortfolio + trPortAmt);
        } else if (ev.kind === 'product_shrinkage') {
          unitsShrinkage = round2(unitsShrinkage + units);
        }
      }

      const unitsRemaining = round2(Math.max(0, qtyBought - unitsSold - unitsShrinkage));
      const stockSoldPercent =
        qtyBought > 0
          ? Math.min(100, Math.round(((unitsSold + unitsShrinkage) / qtyBought) * 100))
          : 0;

      const costOfUnitsSoldPortfolio = round2(unitsSold * effectiveUnitCostInPortfolioCurrency);
      const recoveredCapitalInPortfolioCurrency = round2(
        Math.min(revenueInPortfolioCurrency, costOfUnitsSoldPortfolio)
      );
      const realizedProfitInPortfolioCurrency = round2(
        revenueInPortfolioCurrency - costOfUnitsSoldPortfolio
      );
      const shrinkageLossInPortfolioCurrency = round2(
        unitsShrinkage * effectiveUnitCostInPortfolioCurrency
      );
      const remainingStockValueInPortfolioCurrency = round2(
        unitsRemaining * effectiveUnitCostInPortfolioCurrency
      );

      const projections: ProductSaleProjection[] = Object.entries(
        prod.salePricesByCurrency || {}
      )
        .filter(([, p]) => Number(p) > 0)
        .map(([curr, priceRaw]) => {
          const unitSalePrice = round2(Number(priceRaw) || 0);
          const costConv = convertCurrencyAmount(
            effectiveUnitCostInPurchaseCurrency,
            prod.purchaseCurrency || portfolioCurrency,
            curr,
            ratesMap
          );
          const unitCostInSaleCurrency = costConv.converted;
          const unitProfitInSaleCurrency = round2(unitSalePrice - unitCostInSaleCurrency);
          const marginPercent =
            unitCostInSaleCurrency > 0
              ? round2((unitProfitInSaleCurrency / unitCostInSaleCurrency) * 100)
              : 0;
          const projectedTotalProfitInSaleCurrency = round2(
            unitProfitInSaleCurrency * qtyBought
          );
          const totalCostInSaleCurrency = unitCostInSaleCurrency * qtyBought;
          const breakEvenUnits =
            unitSalePrice > 0 && qtyBought > 0
              ? Math.min(qtyBought, Math.max(1, Math.ceil(totalCostInSaleCurrency / unitSalePrice - 1e-9)))
              : qtyBought;

          const trResolved = resolveProductUnitSalePrice(prod, curr, 'transferencia');
          return {
            currencyCode: curr.toUpperCase(),
            unitSalePrice,
            transferUnitSalePrice: trResolved.isCustomTransferPrice
              ? trResolved.price
              : undefined,
            unitCostInSaleCurrency,
            unitProfitInSaleCurrency,
            marginPercent,
            projectedTotalProfitInSaleCurrency,
            breakEvenUnits,
            rateAvailable: costConv.rateAvailable,
          };
        });

      return {
        product: prod,
        batchCostInPurchaseCurrency,
        effectiveUnitCostInPurchaseCurrency,
        batchCostInPortfolioCurrency,
        effectiveUnitCostInPortfolioCurrency,
        unitsBought: qtyBought,
        unitsSold,
        unitsShrinkage,
        unitsRemaining,
        stockSoldPercent,
        collectedByCurrency: prodCollectedByCurrency,
        collectedEfectivoByCurrency: prodCollectedEfByCurrency,
        collectedTransferenciaByCurrency: prodCollectedTrByCurrency,
        collectedEfectivoInPortfolioCurrency: prodCollectedEfPortfolio,
        collectedTransferenciaInPortfolioCurrency: prodCollectedTrPortfolio,
        revenueInPortfolioCurrency,
        realizedProfitInPortfolioCurrency,
        recoveredCapitalInPortfolioCurrency,
        shrinkageLossInPortfolioCurrency,
        remainingStockValueInPortfolioCurrency,
        projections,
      };
    });

    const ledgerInvested = round2(allTimeTotals[inv.id] || 0);
    const productsBatchInvested = round2(
      productsMetrics.reduce((acc, pm) => acc + pm.batchCostInPortfolioCurrency, 0)
    );

    const totalInvested =
      isMerchandise && productsMetrics.length > 0
        ? round2(Math.max(ledgerInvested, productsBatchInvested))
        : ledgerInvested;

    let realizedProfit = 0;
    let withdrawnPrincipal = 0;
    let recordedLosses = 0;

    if (isMerchandise && productsMetrics.length > 0) {
      for (const pm of productsMetrics) {
        if (pm.realizedProfitInPortfolioCurrency >= 0) {
          realizedProfit = round2(realizedProfit + pm.realizedProfitInPortfolioCurrency);
        } else {
          recordedLosses = round2(
            recordedLosses + Math.abs(pm.realizedProfitInPortfolioCurrency)
          );
        }
        withdrawnPrincipal = round2(
          withdrawnPrincipal + pm.recoveredCapitalInPortfolioCurrency
        );
        recordedLosses = round2(recordedLosses + pm.shrinkageLossInPortfolioCurrency);
      }
    }

    for (const ev of inv.events || []) {
      const amt = round2(Math.max(0, Number(ev.amount) || 0));
      if (ev.kind === 'return_payout') {
        realizedProfit = round2(realizedProfit + amt);
        const sCurr = (ev.saleCurrency || portfolioCurrency).toUpperCase();
        invCollectedByCurrency[sCurr] = round2((invCollectedByCurrency[sCurr] || 0) + amt);
        if (ev.paymentMethod === 'transferencia') {
          invCollectedTrPortfolio = round2(invCollectedTrPortfolio + amt);
        } else {
          invCollectedEfPortfolio = round2(invCollectedEfPortfolio + amt);
        }
      } else if (ev.kind === 'capital_withdraw') {
        withdrawnPrincipal = round2(withdrawnPrincipal + amt);
        const sCurr = (ev.saleCurrency || portfolioCurrency).toUpperCase();
        invCollectedByCurrency[sCurr] = round2((invCollectedByCurrency[sCurr] || 0) + amt);
        if (ev.paymentMethod === 'transferencia') {
          invCollectedTrPortfolio = round2(invCollectedTrPortfolio + amt);
        } else {
          invCollectedEfPortfolio = round2(invCollectedEfPortfolio + amt);
        }
      } else if (ev.kind === 'loss_writeoff') {
        recordedLosses = round2(recordedLosses + amt);
      }
    }

    const totalReturnedToHand = round2(realizedProfit + withdrawnPrincipal);
    const autoBookValue =
      isMerchandise && productsMetrics.length > 0
        ? round2(
            productsMetrics.reduce(
              (acc, pm) => acc + pm.remainingStockValueInPortfolioCurrency,
              0
            )
          )
        : round2(Math.max(0, totalInvested - withdrawnPrincipal - recordedLosses));
    const hasManualValuation =
      inv.currentEstimatedValue !== undefined &&
      inv.currentEstimatedValue !== null &&
      Number.isFinite(Number(inv.currentEstimatedValue));

    const activeValueInPlay = hasManualValuation
      ? round2(Math.max(0, Number(inv.currentEstimatedValue)))
      : autoBookValue;

    const totalWealthGenerated = round2(activeValueInPlay + totalReturnedToHand);
    const netProfitLoss = round2(totalWealthGenerated - totalInvested);
    const roiPercent =
      totalInvested > 0 ? round2((netProfitLoss / totalInvested) * 100) : 0;
    const capitalRecoveryPercent =
      totalInvested > 0 ? round2((totalReturnedToHand / totalInvested) * 100) : 0;

    const expectedRoiPercent =
      inv.expectedRoiPercent !== undefined
        ? round2(Math.max(0, Number(inv.expectedRoiPercent) || 0))
        : DEFAULT_EXPECTED_ROI_PCT[riskLevel];

    const effectiveMaxLossPct =
      inv.maxAcceptableLossPercent !== undefined
        ? round2(Math.max(0, Number(inv.maxAcceptableLossPercent) || 0))
        : DEFAULT_RISK_DRAWDOWN_PCT[riskLevel];

    const potentialAdverseLossAmount = round2(
      (activeValueInPlay * effectiveMaxLossPct) / 100
    );

    const currentDrawdownPct =
      netProfitLoss < 0 && totalInvested > 0
        ? round2((Math.abs(netProfitLoss) / totalInvested) * 100)
        : 0;

    const isStopLossBreached =
      totalInvested > 0 &&
      effectiveMaxLossPct > 0 &&
      currentDrawdownPct >= effectiveMaxLossPct;

    return {
      investment: inv,
      isMerchandise,
      productsMetrics,
      collectedByCurrency: invCollectedByCurrency,
      collectedEfectivoInPortfolioCurrency: invCollectedEfPortfolio,
      collectedTransferenciaInPortfolioCurrency: invCollectedTrPortfolio,
      riskLevel,
      liquidity,
      totalInvested,
      realizedProfit,
      withdrawnPrincipal,
      recordedLosses,
      totalReturnedToHand,
      autoBookValue,
      hasManualValuation,
      activeValueInPlay,
      totalWealthGenerated,
      netProfitLoss,
      roiPercent,
      expectedRoiPercent,
      capitalRecoveryPercent,
      effectiveMaxLossPct,
      potentialAdverseLossAmount,
      currentDrawdownPct,
      isStopLossBreached,
    };
  });

  const byId: Record<string, InvestmentPerformanceMetrics> = {};
  let totalInvestedAllTime = 0;
  let totalActiveValueInPlay = 0;
  let totalReturnedToHand = 0;
  let totalCollectedEfectivo = 0;
  let totalCollectedTransferencia = 0;
  let totalRealizedProfit = 0;
  let totalRecordedLosses = 0;
  let totalNetProfitLoss = 0;
  let totalAdverseRiskAmount = 0;
  let stopLossAlertsCount = 0;

  for (const m of items) {
    byId[m.investment.id] = m;
    totalInvestedAllTime = round2(totalInvestedAllTime + m.totalInvested);
    totalActiveValueInPlay = round2(totalActiveValueInPlay + m.activeValueInPlay);
    totalReturnedToHand = round2(totalReturnedToHand + m.totalReturnedToHand);
    totalCollectedEfectivo = round2(
      totalCollectedEfectivo + m.collectedEfectivoInPortfolioCurrency
    );
    totalCollectedTransferencia = round2(
      totalCollectedTransferencia + m.collectedTransferenciaInPortfolioCurrency
    );
    totalRealizedProfit = round2(totalRealizedProfit + m.realizedProfit);
    totalRecordedLosses = round2(totalRecordedLosses + m.recordedLosses);
    totalNetProfitLoss = round2(totalNetProfitLoss + m.netProfitLoss);
    totalAdverseRiskAmount = round2(totalAdverseRiskAmount + m.potentialAdverseLossAmount);
    if (m.isStopLossBreached) stopLossAlertsCount += 1;
  }

  const overallRoiPercent =
    totalInvestedAllTime > 0
      ? round2((totalNetProfitLoss / totalInvestedAllTime) * 100)
      : 0;
  const overallRecoveryPercent =
    totalInvestedAllTime > 0
      ? round2((totalReturnedToHand / totalInvestedAllTime) * 100)
      : 0;

  const capitalByRisk: Record<InvestmentRiskLevel, number> = {
    bajo: 0,
    moderado: 0,
    alto: 0,
    especulativo: 0,
  };

  const capitalByLiquidity: Record<InvestmentLiquidity, number> = {
    inmediata: 0,
    corto_plazo: 0,
    mediano_plazo: 0,
    largo_plazo: 0,
  };

  const usingPlannedWeightsForRiskMap = totalActiveValueInPlay <= 0;
  let weightDenominator = 0;
  let weightedScoreAccumulator = 0;

  for (const m of items) {
    capitalByLiquidity[m.liquidity] = round2(
      capitalByLiquidity[m.liquidity] + m.activeValueInPlay
    );
    if (!m.investment.active && m.activeValueInPlay <= 0) continue;
    const weight = usingPlannedWeightsForRiskMap
      ? round2(Math.max(0, m.investment.monthlyTarget || 0))
      : m.activeValueInPlay;
    if (weight <= 0) continue;
    capitalByRisk[m.riskLevel] = round2(capitalByRisk[m.riskLevel] + weight);
    weightDenominator = round2(weightDenominator + weight);
    weightedScoreAccumulator += weight * RISK_SCORE_WEIGHTS[m.riskLevel];
  }

  const highRiskCap = round2(capitalByRisk.alto + capitalByRisk.especulativo);
  const highRiskSharePercent =
    weightDenominator > 0 ? round2((highRiskCap / weightDenominator) * 100) : 0;
  const weightedRiskScore =
    weightDenominator > 0 ? Math.round(weightedScoreAccumulator / weightDenominator) : 0;

  return {
    items,
    byId,
    totalInvestedAllTime,
    totalActiveValueInPlay,
    totalReturnedToHand,
    totalCollectedEfectivo,
    totalCollectedTransferencia,
    totalRealizedProfit,
    totalRecordedLosses,
    totalNetProfitLoss,
    overallRoiPercent,
    overallRecoveryPercent,
    totalAdverseRiskAmount,
    capitalByRisk,
    capitalByLiquidity,
    usingPlannedWeightsForRiskMap,
    highRiskSharePercent,
    weightedRiskScore,
    stopLossAlertsCount,
  };
}

export function getEffectiveAllocation(
  directAmount: number,
  subItems: { amount: number }[]
): number {
  if (subItems && subItems.length > 0) {
    const sum = subItems.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);
    if (sum > 0) return sum;
  }
  return Number(directAmount) || 0;
}

export function resolveMonthOpeningSplits(month: MonthRecord): {
  salaryEfectivo: number;
  salaryTransferencia: number;
  salaryTotal: number;
  carryoverEfectivo: number;
  carryoverTransferencia: number;
  carryoverTotal: number;
} {
  const hasSalarySplit =
    month.salaryEfectivo !== undefined || month.salaryTransferencia !== undefined;
  const salEf = hasSalarySplit
    ? round2(Number(month.salaryEfectivo) || 0)
    : round2(Number(month.salary) || 0);
  const salTr = hasSalarySplit ? round2(Number(month.salaryTransferencia) || 0) : 0;
  const salaryTotal = round2(salEf + salTr);

  const hasCarrySplit =
    month.carryoverEfectivo !== undefined || month.carryoverTransferencia !== undefined;
  const carEf = hasCarrySplit
    ? round2(Number(month.carryoverEfectivo) || 0)
    : round2(Number(month.carryover) || 0);
  const carTr = hasCarrySplit ? round2(Number(month.carryoverTransferencia) || 0) : 0;
  const carryoverTotal = round2(carEf + carTr);

  return {
    salaryEfectivo: salEf,
    salaryTransferencia: salTr,
    salaryTotal,
    carryoverEfectivo: carEf,
    carryoverTransferencia: carTr,
    carryoverTotal,
  };
}

export function computeMonthSummary(
  month: MonthRecord,
  investments: InvestmentDefinition[],
  allTimeInvestmentTotals: Record<string, number> = {}
): MonthComputedSummary {
  const splits = resolveMonthOpeningSplits(month);
  const openingEfectivo = round2(splits.salaryEfectivo + splits.carryoverEfectivo);
  const openingTransferencia = round2(
    splits.salaryTransferencia + splits.carryoverTransferencia
  );
  const openingBalance = round2(openingEfectivo + openingTransferencia);

  const sorted = sortEntriesChronologically(month.entries);

  let runEf = openingEfectivo;
  let runTr = openingTransferencia;

  let totalExtraIncome = 0;
  let totalAdjustmentsUp = 0;
  let totalAdjustmentsDown = 0;
  let generalDirectOutflow = 0;
  let totalOutflowAll = 0;

  let inflowEfectivo = Math.max(0, openingEfectivo);
  let outflowEfectivo = openingEfectivo < 0 ? Math.abs(openingEfectivo) : 0;
  let inflowTransferencia = Math.max(0, openingTransferencia);
  let outflowTransferencia = openingTransferencia < 0 ? Math.abs(openingTransferencia) : 0;

  const spentByDivision: Record<string, number> = {
    hogar: 0,
    deudas: 0,
    manutenciones: 0,
    inversiones: 0,
    bolsillo: 0,
    general: 0,
  };
  const spentEfByDivision: Record<string, number> = {};
  const spentTrByDivision: Record<string, number> = {};

  const contributedByInvestment: Record<string, number> = {};

  const pillarTotals: Record<KakeiboPillar, number> = {
    supervivencia: 0,
    opcional: 0,
    cultura: 0,
    imprevisto: 0,
    patrimonio: 0,
    ingreso: 0,
    ajuste: 0,
    traspaso: 0,
  };

  const weeks: WeekSummary[] = [
    { weekNumber: 1, label: 'Semana 1', rangeLabel: 'Días 01–07', income: 0, expense: 0, net: 0 },
    { weekNumber: 2, label: 'Semana 2', rangeLabel: 'Días 08–14', income: 0, expense: 0, net: 0 },
    { weekNumber: 3, label: 'Semana 3', rangeLabel: 'Días 15–21', income: 0, expense: 0, net: 0 },
    { weekNumber: 4, label: 'Semana 4', rangeLabel: 'Días 22–28', income: 0, expense: 0, net: 0 },
    { weekNumber: 5, label: 'Semana 5', rangeLabel: 'Días 29–31', income: 0, expense: 0, net: 0 },
  ];

  const addDivisionSpend = (div: string, method: PaymentMethod, amt: number) => {
    if (div === 'general' || !div) {
      generalDirectOutflow = round2(generalDirectOutflow + amt);
    } else {
      spentByDivision[div] = round2((spentByDivision[div] || 0) + amt);
      if (method === 'transferencia') {
        spentTrByDivision[div] = round2((spentTrByDivision[div] || 0) + amt);
      } else {
        spentEfByDivision[div] = round2((spentEfByDivision[div] || 0) + amt);
      }
    }
  };

  const ledgerAscending: LedgerEntryWithBalance[] = sorted.map((entry) => {
    const amt = round2(Math.abs(Number(entry.amount) || 0));
    const method: PaymentMethod =
      entry.paymentMethod === 'transferencia' ? 'transferencia' : 'efectivo';
    const dayNum = parseInt(entry.date.split('-')[2] || '1', 10) || 1;
    const weekIdx = Math.min(4, Math.max(0, Math.floor((dayNum - 1) / 7)));

    let efDelta = 0;
    let trDelta = 0;
    let signedAmount = 0;

    if (entry.type === 'channel_transfer') {
      const dir = entry.transferDirection || 'transf_to_cash';
      const fee = round2(Math.max(0, Number(entry.transferFee) || 0));
      const netReceived = round2(Math.max(0, amt - fee));

      if (dir === 'transf_to_cash') {
        // Sale de transferencia, entra en efectivo (descontando comisión si hubo)
        trDelta = -amt;
        efDelta = netReceived;
        outflowTransferencia = round2(outflowTransferencia + amt);
        inflowEfectivo = round2(inflowEfectivo + netReceived);
        if (fee > 0) {
          totalOutflowAll = round2(totalOutflowAll + fee);
          addDivisionSpend(entry.division || 'bolsillo', 'transferencia', fee);
          weeks[weekIdx].expense = round2(weeks[weekIdx].expense + fee);
        }
      } else {
        // Sale de efectivo, entra en transferencia (descontando comisión si hubo)
        efDelta = -amt;
        trDelta = netReceived;
        outflowEfectivo = round2(outflowEfectivo + amt);
        inflowTransferencia = round2(inflowTransferencia + netReceived);
        if (fee > 0) {
          totalOutflowAll = round2(totalOutflowAll + fee);
          addDivisionSpend(entry.division || 'bolsillo', 'efectivo', fee);
          weeks[weekIdx].expense = round2(weeks[weekIdx].expense + fee);
        }
      }
      signedAmount = round2(efDelta + trDelta); // 0 if no fee, -fee if fee > 0
      pillarTotals.traspaso = round2((pillarTotals.traspaso || 0) + amt);
    } else if (entry.type === 'income' || entry.type === 'adjustment_up') {
      signedAmount = amt;
      if (method === 'transferencia') {
        trDelta = amt;
        inflowTransferencia = round2(inflowTransferencia + amt);
      } else {
        efDelta = amt;
        inflowEfectivo = round2(inflowEfectivo + amt);
      }
      if (entry.type === 'income') {
        totalExtraIncome = round2(totalExtraIncome + amt);
      } else {
        totalAdjustmentsUp = round2(totalAdjustmentsUp + amt);
      }
      const pk = entry.pillar || 'ingreso';
      pillarTotals[pk] = round2((pillarTotals[pk] || 0) + amt);
      weeks[weekIdx].income = round2(weeks[weekIdx].income + amt);
    } else {
      // expense or adjustment_down
      signedAmount = -amt;
      if (method === 'transferencia') {
        trDelta = -amt;
        outflowTransferencia = round2(outflowTransferencia + amt);
      } else {
        efDelta = -amt;
        outflowEfectivo = round2(outflowEfectivo + amt);
      }
      totalOutflowAll = round2(totalOutflowAll + amt);
      if (entry.type === 'adjustment_down') {
        totalAdjustmentsDown = round2(totalAdjustmentsDown + amt);
      }
      const div = entry.division || 'general';
      addDivisionSpend(div, method, amt);

      if (entry.type === 'expense' && div === 'inversiones' && entry.investmentId) {
        contributedByInvestment[entry.investmentId] = round2(
          (contributedByInvestment[entry.investmentId] || 0) + amt
        );
      }

      const pk = entry.pillar || 'supervivencia';
      pillarTotals[pk] = round2((pillarTotals[pk] || 0) + amt);
      weeks[weekIdx].expense = round2(weeks[weekIdx].expense + amt);
    }

    weeks[weekIdx].net = round2(weeks[weekIdx].income - weeks[weekIdx].expense);

    runEf = round2(runEf + efDelta);
    runTr = round2(runTr + trDelta);
    const runTotal = round2(runEf + runTr);

    return {
      ...entry,
      paymentMethod: method,
      amount: amt,
      signedAmount,
      efectivoDelta: efDelta,
      transferenciaDelta: trDelta,
      runningEfectivo: runEf,
      runningTransferencia: runTr,
      runningBalance: runTotal,
    };
  });

  const currentEfectivoBalance = runEf;
  const currentTransferenciaBalance = runTr;
  const currentGeneralBalance = round2(runEf + runTr);
  const totalInflowAll = round2(openingBalance + totalExtraIncome + totalAdjustmentsUp);
  const grossAvailableForMonth = round2(totalInflowAll - generalDirectOutflow);

  const plannedHogar = round2(
    getEffectiveAllocation(month.allocations.hogar, month.allocations.hogarItems)
  );
  const plannedDeudas = round2(
    getEffectiveAllocation(month.allocations.deudas, month.allocations.deudasItems)
  );
  const plannedManutenciones = month.hasManutenciones
    ? round2(
        getEffectiveAllocation(
          month.allocations.manutenciones,
          month.allocations.manutencionesItems
        )
      )
    : 0;

  const activeOrRelevantInvestments = investments.filter(
    (inv) =>
      inv.active ||
      (month.allocations.investmentTargets &&
        month.allocations.investmentTargets[inv.id] !== undefined) ||
      (contributedByInvestment[inv.id] || 0) > 0
  );

  const investmentBreakdown: InvestmentMonthStatus[] = activeOrRelevantInvestments.map((inv) => {
    const customTarget = month.allocations.investmentTargets?.[inv.id];
    const plannedThisMonth = round2(
      customTarget !== undefined ? Number(customTarget) || 0 : inv.active ? inv.monthlyTarget : 0
    );
    const contributedThisMonth = round2(contributedByInvestment[inv.id] || 0);
    const remainingThisMonth = round2(Math.max(0, plannedThisMonth - contributedThisMonth));
    const percentCompleted =
      plannedThisMonth > 0
        ? Math.min(100, Math.round((contributedThisMonth / plannedThisMonth) * 100))
        : contributedThisMonth > 0
        ? 100
        : 0;

    return {
      investment: inv,
      plannedThisMonth,
      contributedThisMonth,
      remainingThisMonth,
      percentCompleted,
      totalAllTime: round2(allTimeInvestmentTotals[inv.id] || 0),
    };
  });

  const plannedInversiones = round2(
    investmentBreakdown.reduce((acc, item) => acc + item.plannedThisMonth, 0)
  );

  const customStatuses: EnvelopeStatus[] = (month.allocations.customEnvelopes || []).map((ce) => {
    const planned = round2(Number(ce.allocated) || 0);
    return buildEnvelopeStatus(
      ce.id,
      ce.name,
      '特別',
      planned,
      spentByDivision[ce.id] || 0,
      spentEfByDivision[ce.id] || 0,
      spentTrByDivision[ce.id] || 0,
      true
    );
  });

  const plannedCustomTotal = round2(
    customStatuses.reduce((acc, item) => acc + item.planned, 0)
  );

  const committedBudgetTotal = round2(
    plannedHogar + plannedDeudas + plannedManutenciones + plannedInversiones + plannedCustomTotal
  );

  const hogarEnv = buildEnvelopeStatus(
    'hogar',
    'Gastos del Hogar',
    '家計',
    plannedHogar,
    spentByDivision.hogar || 0,
    spentEfByDivision.hogar || 0,
    spentTrByDivision.hogar || 0,
    true
  );
  const deudasEnv = buildEnvelopeStatus(
    'deudas',
    'Deudas y Cuotas',
    '負債',
    plannedDeudas,
    spentByDivision.deudas || 0,
    spentEfByDivision.deudas || 0,
    spentTrByDivision.deudas || 0,
    true
  );
  const manutencionesEnv = buildEnvelopeStatus(
    'manutenciones',
    'Manutenciones',
    '扶養',
    plannedManutenciones,
    spentByDivision.manutenciones || 0,
    spentEfByDivision.manutenciones || 0,
    spentTrByDivision.manutenciones || 0,
    month.hasManutenciones
  );
  const inversionesEnv = buildEnvelopeStatus(
    'inversiones',
    'Inversiones',
    '投資',
    plannedInversiones,
    spentByDivision.inversiones || 0,
    spentEfByDivision.inversiones || 0,
    spentTrByDivision.inversiones || 0,
    true
  );

  const overBudgetExcess = round2(
    Math.max(0, hogarEnv.spent - hogarEnv.planned) +
      Math.max(0, deudasEnv.spent - deudasEnv.planned) +
      (month.hasManutenciones
        ? Math.max(0, manutencionesEnv.spent - manutencionesEnv.planned)
        : manutencionesEnv.spent) +
      Math.max(0, inversionesEnv.spent - inversionesEnv.planned) +
      customStatuses.reduce((acc, c) => acc + Math.max(0, c.spent - c.planned), 0)
  );

  const rawRemainder = round2(grossAvailableForMonth - committedBudgetTotal - overBudgetExcess);
  const pocketMoneyPlanned = round2(Math.max(0, rawRemainder));
  const budgetDeficit = rawRemainder < 0 ? round2(Math.abs(rawRemainder)) : 0;

  let pocketStatus: 'surplus' | 'exact' | 'deficit' = 'exact';
  if (rawRemainder > 0.009) {
    pocketStatus = 'surplus';
  } else if (rawRemainder < -0.009) {
    pocketStatus = 'deficit';
  }

  const pocketMoneySpent = round2(spentByDivision.bolsillo || 0);
  const bolsilloEnv = buildEnvelopeStatus(
    'bolsillo',
    'Dinero Libre',
    '小遣',
    pocketMoneyPlanned,
    pocketMoneySpent,
    spentEfByDivision.bolsillo || 0,
    spentTrByDivision.bolsillo || 0,
    true
  );

  return {
    monthKey: month.monthKey,
    salary: splits.salaryTotal,
    salaryEfectivo: splits.salaryEfectivo,
    salaryTransferencia: splits.salaryTransferencia,
    carryover: splits.carryoverTotal,
    carryoverEfectivo: splits.carryoverEfectivo,
    carryoverTransferencia: splits.carryoverTransferencia,
    openingEfectivo,
    openingTransferencia,
    openingBalance,
    totalExtraIncome,
    totalAdjustmentsUp,
    totalAdjustmentsDown,
    generalDirectOutflow,
    grossAvailableForMonth,
    totalOutflowAll,
    totalInflowAll,
    inflowEfectivo,
    outflowEfectivo,
    inflowTransferencia,
    outflowTransferencia,
    currentEfectivoBalance,
    currentTransferenciaBalance,
    currentGeneralBalance,
    committedBudgetTotal,
    overBudgetExcess,
    pocketMoneyPlanned,
    pocketMoneySpent,
    pocketMoneyRemaining: bolsilloEnv.remaining,
    budgetDeficit,
    pocketStatus,
    envelopes: {
      hogar: hogarEnv,
      deudas: deudasEnv,
      manutenciones: manutencionesEnv,
      inversiones: inversionesEnv,
      bolsillo: bolsilloEnv,
      custom: customStatuses,
    },
    investmentBreakdown,
    ledgerAscending,
    ledgerDescending: [...ledgerAscending].reverse(),
    weeklyBreakdown: weeks,
    pillarTotals,
  };
}

function buildEnvelopeStatus(
  id: string,
  label: string,
  kanji: string,
  planned: number,
  spent: number,
  spentEfectivo: number,
  spentTransferencia: number,
  enabled: boolean
): EnvelopeStatus {
  const rem = round2(planned - spent);
  const pct =
    planned > 0
      ? Math.round((spent / planned) * 100)
      : spent > 0
      ? 100
      : 0;
  return {
    id,
    label,
    kanji,
    planned,
    spent: round2(spent),
    spentEfectivo: round2(spentEfectivo),
    spentTransferencia: round2(spentTransferencia),
    remaining: rem,
    percentUsed: pct,
    isOverBudget: spent > planned + 0.009,
    enabled,
  };
}

export type DebtDueStatus = 'settled' | 'overdue' | 'due_soon' | 'on_track' | 'no_date';

export interface DebtComputedMetrics {
  debt: DebtDefinition;
  interestMode: DebtInterestMode;
  principalAgreed: number;
  totalInterestCharged: number;
  totalAgreed: number;
  totalPaidOrCollected: number;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  pendingInterest: number;
  remainingPrincipal: number;
  totalForgiven: number;
  paidThisMonth: number;
  remainingBalance: number;
  estimatedMonthlyInterest: number;
  quotaInsufficientWarning: boolean;
  progressPercent: number;
  isSettled: boolean;
  dueStatus: DebtDueStatus;
  daysUntilDue: number | null;
}

export interface DebtPortfolioSummary {
  items: DebtComputedMetrics[];
  byId: Record<string, DebtComputedMetrics>;
  totalPayableRemaining: number;
  totalPayablePaid: number;
  totalPayableInterestPaid: number;
  totalPayablePendingInterest: number;
  totalPayableMonthlyTarget: number;
  payablePaidThisMonth: number;
  activePayableCount: number;
  totalReceivableRemaining: number;
  totalReceivableCollected: number;
  totalReceivableInterestEarned: number;
  totalReceivablePendingInterest: number;
  activeReceivableCount: number;
  netDebtPosition: number;
  settledCount: number;
  overdueCount: number;
  dueSoonCount: number;
  insufficientQuotaCount: number;
}

export function computeDebtAnalytics(
  monthsMap: Record<string, MonthRecord>,
  debts: DebtDefinition[] = [],
  activeMonthKey?: string
): DebtPortfolioSummary {
  const todayStr = getTodayDateString();
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);

  // Collect all linked entry IDs from debt events so manual ledger entries aren't double-counted
  const linkedIds = new Set<string>();
  for (const d of debts) {
    for (const ev of d.events || []) {
      if (ev.linkedEntryId) linkedIds.add(ev.linkedEntryId);
    }
  }

  // Sum manual unlinked ledger entries that reference debtId
  const manualPaidAllTime: Record<string, number> = {};
  const manualPaidActiveMonth: Record<string, number> = {};
  for (const [mk, mRec] of Object.entries(monthsMap || {})) {
    for (const entry of mRec.entries || []) {
      if (!entry.debtId || linkedIds.has(entry.id)) continue;
      if (entry.type === 'expense' || entry.type === 'income') {
        manualPaidAllTime[entry.debtId] = round2(
          (manualPaidAllTime[entry.debtId] || 0) + entry.amount
        );
        if (activeMonthKey && mk === activeMonthKey) {
          manualPaidActiveMonth[entry.debtId] = round2(
            (manualPaidActiveMonth[entry.debtId] || 0) + entry.amount
          );
        }
      }
    }
  }

  const priorityRank: Record<DebtPriority, number> = {
    urgente: 0,
    alta: 1,
    media: 2,
    baja: 3,
  };

  const items: DebtComputedMetrics[] = debts
    .map((debt) => {
      const interestMode: DebtInterestMode = debt.interestMode || 'none';
      const ratePct = Math.max(0, Number(debt.interestRatePercent) || 0);
      const basePrincipal = round2(Math.max(0, Number(debt.principalAmount) || 0));

      let initialFixedInterest = 0;
      if (interestMode === 'fixed_total') {
        if (debt.fixedInterestAmount !== undefined && Number(debt.fixedInterestAmount) > 0) {
          initialFixedInterest = round2(Number(debt.fixedInterestAmount));
        } else if (ratePct > 0) {
          initialFixedInterest = round2((basePrincipal * ratePct) / 100);
        }
      }

      let increased = 0;
      let interestChargedEvents = 0;
      let totalInterestPaid = 0;
      let totalPrincipalPaid = 0;
      let evPaid = 0;
      let evPaidThisMonth = 0;
      let forgiven = 0;

      let runningPrincipal = basePrincipal;
      let runningInterest = initialFixedInterest;

      const sortedEvents = [...(debt.events || [])].sort((a, b) => {
        const dc = a.date.localeCompare(b.date);
        return dc !== 0 ? dc : a.createdAt.localeCompare(b.createdAt);
      });

      for (const ev of sortedEvents) {
        const amt = round2(Math.max(0, Number(ev.amount) || 0));
        if (ev.kind === 'increase') {
          increased = round2(increased + amt);
          runningPrincipal = round2(runningPrincipal + amt);
        } else if (ev.kind === 'interest_charge') {
          interestChargedEvents = round2(interestChargedEvents + amt);
          runningInterest = round2(runningInterest + amt);
        } else if (ev.kind === 'forgiven') {
          forgiven = round2(forgiven + amt);
          const forgiveInt = round2(Math.min(amt, runningInterest));
          runningInterest = round2(Math.max(0, runningInterest - forgiveInt));
          const forgivePrin = round2(amt - forgiveInt);
          runningPrincipal = round2(Math.max(0, runningPrincipal - forgivePrin));
        } else if (ev.kind === 'payment') {
          evPaid = round2(evPaid + amt);
          if (activeMonthKey && ev.date.startsWith(activeMonthKey)) {
            evPaidThisMonth = round2(evPaidThisMonth + amt);
          }
          const intCovered =
            ev.interestPortion !== undefined && Number.isFinite(Number(ev.interestPortion))
              ? round2(Math.min(amt, Math.max(0, Number(ev.interestPortion))))
              : round2(Math.min(amt, runningInterest));
          runningInterest = round2(Math.max(0, runningInterest - intCovered));
          const prinCovered = round2(amt - intCovered);
          runningPrincipal = round2(Math.max(0, runningPrincipal - prinCovered));
          totalInterestPaid = round2(totalInterestPaid + intCovered);
          totalPrincipalPaid = round2(totalPrincipalPaid + prinCovered);
        }
      }

      const manualAmt = round2(manualPaidAllTime[debt.id] || 0);
      if (manualAmt > 0) {
        const intCovered = round2(Math.min(manualAmt, runningInterest));
        runningInterest = round2(Math.max(0, runningInterest - intCovered));
        const prinCovered = round2(manualAmt - intCovered);
        runningPrincipal = round2(Math.max(0, runningPrincipal - prinCovered));
        totalInterestPaid = round2(totalInterestPaid + intCovered);
        totalPrincipalPaid = round2(totalPrincipalPaid + prinCovered);
      }

      const principalAgreed = round2(basePrincipal + increased);
      const totalInterestCharged = round2(initialFixedInterest + interestChargedEvents);
      const totalAgreed = round2(principalAgreed + totalInterestCharged);
      const totalPaidOrCollected = round2(evPaid + manualAmt);
      const paidThisMonth = round2(evPaidThisMonth + (manualPaidActiveMonth[debt.id] || 0));

      const pendingInterest = round2(Math.max(0, runningInterest));
      const remainingPrincipal = round2(Math.max(0, runningPrincipal));
      const remainingBalance = round2(remainingPrincipal + pendingInterest);

      const isSettled = totalAgreed > 0 && remainingBalance <= 0.009;
      const progressPercent =
        totalAgreed > 0
          ? Math.min(100, Math.round(((totalPaidOrCollected + forgiven) / totalAgreed) * 100))
          : 0;

      let estimatedMonthlyInterest = 0;
      if (!isSettled && ratePct > 0) {
        if (interestMode === 'simple_monthly') {
          estimatedMonthlyInterest = round2((remainingPrincipal * ratePct) / 100);
        } else if (interestMode === 'compound_monthly') {
          estimatedMonthlyInterest = round2((remainingBalance * ratePct) / 100);
        }
      }

      const quotaInsufficientWarning = Boolean(
        !isSettled &&
          estimatedMonthlyInterest > 0 &&
          (debt.monthlyTarget || 0) > 0 &&
          (debt.monthlyTarget || 0) <= estimatedMonthlyInterest + 0.009
      );

      let daysUntilDue: number | null = null;
      let dueStatus: DebtDueStatus = 'no_date';

      if (isSettled) {
        dueStatus = 'settled';
      } else if (debt.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(debt.dueDate)) {
        const dueMs = Date.parse(`${debt.dueDate}T00:00:00Z`);
        if (Number.isFinite(dueMs)) {
          daysUntilDue = Math.round((dueMs - todayMs) / (1000 * 60 * 60 * 24));
          if (daysUntilDue < 0) {
            dueStatus = 'overdue';
          } else if (daysUntilDue <= 7) {
            dueStatus = 'due_soon';
          } else {
            dueStatus = 'on_track';
          }
        }
      }

      return {
        debt,
        interestMode,
        principalAgreed,
        totalInterestCharged,
        totalAgreed,
        totalPaidOrCollected,
        totalPrincipalPaid,
        totalInterestPaid,
        pendingInterest,
        remainingPrincipal,
        totalForgiven: forgiven,
        paidThisMonth,
        remainingBalance,
        estimatedMonthlyInterest,
        quotaInsufficientWarning,
        progressPercent,
        isSettled,
        dueStatus,
        daysUntilDue,
      };
    })
    .sort((a, b) => {
      if (a.isSettled !== b.isSettled) return a.isSettled ? 1 : -1;
      if (a.dueStatus === 'overdue' && b.dueStatus !== 'overdue') return -1;
      if (b.dueStatus === 'overdue' && a.dueStatus !== 'overdue') return 1;
      return (priorityRank[a.debt.priority] ?? 2) - (priorityRank[b.debt.priority] ?? 2);
    });

  const byId: Record<string, DebtComputedMetrics> = {};
  let totalPayableRemaining = 0;
  let totalPayablePaid = 0;
  let totalPayableInterestPaid = 0;
  let totalPayablePendingInterest = 0;
  let totalPayableMonthlyTarget = 0;
  let payablePaidThisMonth = 0;
  let activePayableCount = 0;

  let totalReceivableRemaining = 0;
  let totalReceivableCollected = 0;
  let totalReceivableInterestEarned = 0;
  let totalReceivablePendingInterest = 0;
  let activeReceivableCount = 0;

  let settledCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;
  let insufficientQuotaCount = 0;

  for (const item of items) {
    byId[item.debt.id] = item;
    if (item.isSettled) {
      settledCount += 1;
    } else if (item.debt.active) {
      if (item.dueStatus === 'overdue') overdueCount += 1;
      if (item.dueStatus === 'due_soon') dueSoonCount += 1;
      if (item.quotaInsufficientWarning) insufficientQuotaCount += 1;
    }

    if (item.debt.kind === 'receivable') {
      totalReceivableCollected = round2(totalReceivableCollected + item.totalPaidOrCollected);
      totalReceivableInterestEarned = round2(
        totalReceivableInterestEarned + item.totalInterestPaid
      );
      if (item.debt.active && !item.isSettled) {
        totalReceivableRemaining = round2(totalReceivableRemaining + item.remainingBalance);
        totalReceivablePendingInterest = round2(
          totalReceivablePendingInterest + item.pendingInterest
        );
        activeReceivableCount += 1;
      }
    } else {
      totalPayablePaid = round2(totalPayablePaid + item.totalPaidOrCollected);
      totalPayableInterestPaid = round2(totalPayableInterestPaid + item.totalInterestPaid);
      payablePaidThisMonth = round2(payablePaidThisMonth + item.paidThisMonth);
      if (item.debt.active && !item.isSettled) {
        totalPayableRemaining = round2(totalPayableRemaining + item.remainingBalance);
        totalPayablePendingInterest = round2(
          totalPayablePendingInterest + item.pendingInterest
        );
        totalPayableMonthlyTarget = round2(
          totalPayableMonthlyTarget + Math.min(item.remainingBalance, item.debt.monthlyTarget || 0)
        );
        activePayableCount += 1;
      }
    }
  }

  return {
    items,
    byId,
    totalPayableRemaining,
    totalPayablePaid,
    totalPayableInterestPaid,
    totalPayablePendingInterest,
    totalPayableMonthlyTarget,
    payablePaidThisMonth,
    activePayableCount,
    totalReceivableRemaining,
    totalReceivableCollected,
    totalReceivableInterestEarned,
    totalReceivablePendingInterest,
    activeReceivableCount,
    netDebtPosition: round2(totalReceivableRemaining - totalPayableRemaining),
    settledCount,
    overdueCount,
    dueSoonCount,
    insufficientQuotaCount,
  };
}

export function hasRealUserData(db: AppDatabase): boolean {
  if (db.isDemoActive) return false;
  if (db.exchangeControl) {
    for (const r of Object.values(db.exchangeControl.rates || {})) {
      if ((r.rateEfectivo || 0) > 0 || (r.rateTransferencia || 0) > 0) return true;
    }
    if ((db.exchangeControl.operations || []).length > 0) return true;
  }
  const workspaces = Object.values(db.currencyWorkspaces || {});
  for (const ws of workspaces) {
    if ((ws.currentSalary || 0) > 0) return true;
    if (ws.investments && ws.investments.length > 0) return true;
    if (ws.debts && ws.debts.length > 0) return true;
    for (const m of Object.values(ws.months || {})) {
      if ((m.salary || 0) > 0 || (m.carryover || 0) !== 0) return true;
      if (m.entries && m.entries.length > 0) return true;
      if (
        (m.allocations?.hogar || 0) > 0 ||
        (m.allocations?.deudas || 0) > 0 ||
        (m.allocations?.manutenciones || 0) > 0
      ) {
        return true;
      }
    }
  }
  return false;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const names = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];
  return `${names[m - 1] || monthKey} ${y}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

export function daysSinceFirstUse(firstUseDateIso: string): number {
  const start = new Date(firstUseDateIso);
  const now = new Date();
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const nowDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.floor((nowDay - startDay) / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays + 1);
}

/* =========================================================================
   v2.7.0 (Bloque 2) — Pagos Fijos, Metas/Alcancías, Detector de Fugas y Búsqueda Global
   ========================================================================= */

export interface FixedBillMonthStatus {
  bill: FixedBillTemplate;
  isPaid: boolean;
  paidAmount: number;
  paidDate?: string;
  paidEntryId?: string;
}

export interface FixedBillsSummary {
  items: FixedBillMonthStatus[];
  pendingCount: number;
  paidCount: number;
  totalPendingAmount: number;
  totalPaidAmount: number;
}

export function computeFixedBillsStatus(
  fixedBills: FixedBillTemplate[] = [],
  month: MonthRecord | null
): FixedBillsSummary {
  const activeBills = fixedBills.filter((b) => b.active);
  const entries = month?.entries || [];

  const items: FixedBillMonthStatus[] = activeBills.map((bill) => {
    const normName = bill.name.trim().toLowerCase();
    const matched = entries.find(
      (e) =>
        e.type === 'expense' &&
        (e.fixedBillId === bill.id ||
          (normName.length > 0 && e.concept.trim().toLowerCase() === normName))
    );
    return {
      bill,
      isPaid: Boolean(matched),
      paidAmount: matched ? round2(matched.amount) : 0,
      paidDate: matched?.date,
      paidEntryId: matched?.id,
    };
  });

  let pendingCount = 0;
  let paidCount = 0;
  let totalPendingAmount = 0;
  let totalPaidAmount = 0;

  for (const it of items) {
    if (it.isPaid) {
      paidCount += 1;
      totalPaidAmount = round2(totalPaidAmount + it.paidAmount);
    } else {
      pendingCount += 1;
      totalPendingAmount = round2(totalPendingAmount + it.bill.defaultAmount);
    }
  }

  return {
    items,
    pendingCount,
    paidCount,
    totalPendingAmount,
    totalPaidAmount,
  };
}

export interface SavingsGoalComputedMetrics {
  goal: SavingsGoal;
  savedAmount: number;
  remainingAmount: number;
  progressPercent: number;
  isCompleted: boolean;
  daysLeft: number | null;
  monthsLeft: number | null;
  suggestedMonthlySave: number;
}

export interface SavingsGoalsPortfolioSummary {
  items: SavingsGoalComputedMetrics[];
  totalSaved: number;
  totalTarget: number;
  overallPercent: number;
  activeCount: number;
  completedCount: number;
}

export function computeSavingsGoalsSummary(
  goals: SavingsGoal[] = []
): SavingsGoalsPortfolioSummary {
  const todayStr = getTodayDateString();
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`);

  const items: SavingsGoalComputedMetrics[] = goals.map((goal) => {
    let saved = 0;
    for (const ev of goal.events || []) {
      const amt = Math.max(0, Number(ev.amount) || 0);
      if (ev.kind === 'deposit') saved = round2(saved + amt);
      else saved = round2(Math.max(0, saved - amt));
    }

    const target = round2(Math.max(0.01, Number(goal.targetAmount) || 0));
    const remainingAmount = round2(Math.max(0, target - saved));
    const isCompleted = remainingAmount <= 0.009;
    const progressPercent = Math.min(100, Math.round((saved / target) * 100));

    let daysLeft: number | null = null;
    let monthsLeft: number | null = null;
    let suggestedMonthlySave = 0;

    if (goal.targetDate && /^\d{4}-\d{2}-\d{2}$/.test(goal.targetDate)) {
      const targetMs = Date.parse(`${goal.targetDate}T00:00:00Z`);
      if (Number.isFinite(targetMs)) {
        daysLeft = Math.round((targetMs - todayMs) / (1000 * 60 * 60 * 24));
        monthsLeft = Math.max(1, Math.ceil(Math.max(1, daysLeft) / 30));
        if (!isCompleted) {
          suggestedMonthlySave = round2(remainingAmount / monthsLeft);
        }
      }
    }

    return {
      goal,
      savedAmount: saved,
      remainingAmount,
      progressPercent,
      isCompleted,
      daysLeft,
      monthsLeft,
      suggestedMonthlySave,
    };
  });

  let totalSaved = 0;
  let totalTarget = 0;
  let activeCount = 0;
  let completedCount = 0;

  for (const it of items) {
    if (!it.goal.active) continue;
    totalSaved = round2(totalSaved + it.savedAmount);
    totalTarget = round2(totalTarget + it.goal.targetAmount);
    if (it.isCompleted) completedCount += 1;
    else activeCount += 1;
  }

  const overallPercent =
    totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  return {
    items,
    totalSaved,
    totalTarget,
    overallPercent,
    activeCount,
    completedCount,
  };
}

export interface LeakAlertItem {
  id: string;
  severity: 'high' | 'medium' | 'good';
  title: string;
  detail: string;
  amount?: number;
}

export interface FinancialLeaksReport {
  transferFeesTotal: number;
  transferFeesCount: number;
  discretionaryTotal: number;
  discretionaryCount: number;
  discretionarySharePercent: number;
  dailyBurnRate: number;
  projectedMonthOutflow: number;
  estimatedRunwayDays: number | null;
  alerts: LeakAlertItem[];
}

export function detectFinancialLeaks(
  workspace: CurrencyLedgerWorkspace,
  activeMonthKey: string,
  hogarLabelsMap: Record<string, string> = {}
): FinancialLeaksReport {
  const month = workspace.months[activeMonthKey];
  if (!month) {
    return {
      transferFeesTotal: 0,
      transferFeesCount: 0,
      discretionaryTotal: 0,
      discretionaryCount: 0,
      discretionarySharePercent: 0,
      dailyBurnRate: 0,
      projectedMonthOutflow: 0,
      estimatedRunwayDays: null,
      alerts: [],
    };
  }

  const summary = computeMonthSummary(month, workspace.investments);
  const [y, m] = activeMonthKey.split('-').map(Number);
  const daysInMonth = new Date(y || 2026, m || 1, 0).getDate();
  const todayStr = getTodayDateString();
  const elapsedDays = todayStr.startsWith(activeMonthKey)
    ? Math.max(1, parseInt(todayStr.slice(8, 10), 10) || 1)
    : daysInMonth;

  let transferFeesTotal = 0;
  let transferFeesCount = 0;
  let discretionaryTotal = 0;
  let discretionaryCount = 0;
  const currentCatSpend: Record<string, number> = {};

  for (const e of month.entries) {
    if (e.type === 'channel_transfer' && e.transferFee && e.transferFee > 0) {
      transferFeesTotal = round2(transferFeesTotal + e.transferFee);
      transferFeesCount += 1;
    }
    if (e.type === 'expense') {
      if (e.pillar === 'opcional' || e.pillar === 'imprevisto') {
        discretionaryTotal = round2(discretionaryTotal + e.amount);
        discretionaryCount += 1;
      }
      if (e.division === 'hogar' && e.hogarCategoryId) {
        currentCatSpend[e.hogarCategoryId] = round2(
          (currentCatSpend[e.hogarCategoryId] || 0) + e.amount
        );
      }
    }
  }

  const discretionarySharePercent =
    summary.totalOutflowAll > 0
      ? round2((discretionaryTotal / summary.totalOutflowAll) * 100)
      : 0;

  const dailyBurnRate =
    elapsedDays > 0 ? round2(summary.totalOutflowAll / elapsedDays) : 0;
  const projectedMonthOutflow = round2(dailyBurnRate * daysInMonth);
  const estimatedRunwayDays =
    dailyBurnRate > 0 && summary.currentGeneralBalance > 0
      ? Math.floor(summary.currentGeneralBalance / dailyBurnRate)
      : null;

  const alerts: LeakAlertItem[] = [];

  // 1. Transfer fees leak
  if (transferFeesTotal > 0) {
    alerts.push({
      id: 'leak_fees',
      severity: transferFeesTotal >= summary.totalOutflowAll * 0.05 ? 'high' : 'medium',
      title: `Comisiones al cambiar Efectivo ⇄ Transferencia (${transferFeesCount} oper.)`,
      detail: 'Dinero descontado en extracciones o cambios de canal este mes.',
      amount: transferFeesTotal,
    });
  }

  // 2. Discretionary / Gustos + Imprevistos share
  if (discretionaryCount >= 3 || discretionarySharePercent >= 25) {
    alerts.push({
      id: 'leak_discretionary',
      severity: discretionarySharePercent >= 35 ? 'high' : 'medium',
      title: `Gustos e imprevistos frecuentes (${discretionaryCount} gastos · ${discretionarySharePercent}% del total)`,
      detail: 'Pequeñas salidas no esenciales acumuladas durante el mes.',
      amount: discretionaryTotal,
    });
  }

  // 3. Over-budget envelopes
  const envList = [
    summary.envelopes.hogar,
    summary.envelopes.deudas,
    ...(month.hasManutenciones ? [summary.envelopes.manutenciones] : []),
    ...summary.envelopes.custom,
  ];
  for (const env of envList) {
    if (env.planned > 0 && env.isOverBudget) {
      const excess = round2(env.spent - env.planned);
      alerts.push({
        id: `over_${env.id}`,
        severity: 'high',
        title: `Apartado «${env.label}» excedido`,
        detail: `Gastaste ${env.percentUsed}% de lo planeado en este apartado.`,
        amount: excess,
      });
    }
  }

  // 4. Month-over-month Hogar category spike
  const prevMk = shiftMonthKey(activeMonthKey, -1);
  const prevMonth = workspace.months[prevMk];
  if (prevMonth) {
    const prevCatSpend: Record<string, number> = {};
    for (const e of prevMonth.entries) {
      if (e.type === 'expense' && e.division === 'hogar' && e.hogarCategoryId) {
        prevCatSpend[e.hogarCategoryId] = round2(
          (prevCatSpend[e.hogarCategoryId] || 0) + e.amount
        );
      }
    }
    for (const [catId, curVal] of Object.entries(currentCatSpend)) {
      const prevVal = prevCatSpend[catId] || 0;
      if (prevVal > 0 && curVal > prevVal * 1.25) {
        const diff = round2(curVal - prevVal);
        const pctJump = Math.round(((curVal - prevVal) / prevVal) * 100);
        const catLabel = hogarLabelsMap[catId] || catId;
        alerts.push({
          id: `spike_${catId}`,
          severity: pctJump >= 50 ? 'high' : 'medium',
          title: `Subida en ${catLabel} (+${pctJump}% vs mes anterior)`,
          detail: `Pasó de ${prevVal.toFixed(2)} el mes pasado a ${curVal.toFixed(2)} este mes.`,
          amount: diff,
        });
      }
    }
  }

  if (alerts.length === 0 && summary.totalOutflowAll > 0) {
    alerts.push({
      id: 'all_good',
      severity: 'good',
      title: 'Sin fugas detectadas este mes',
      detail:
        'Tus apartados están dentro de lo previsto y no hay exceso en comisiones ni gastos hormiga.',
    });
  }

  return {
    transferFeesTotal,
    transferFeesCount,
    discretionaryTotal,
    discretionaryCount,
    discretionarySharePercent,
    dailyBurnRate,
    projectedMonthOutflow,
    estimatedRunwayDays,
    alerts,
  };
}

export interface GlobalSearchMatch {
  entry: LedgerEntry;
  monthKey: string;
  currencyCode: string;
  currencySymbol: string;
}

export interface GlobalSearchResult {
  matches: GlobalSearchMatch[];
  totalsByCurrency: Record<string, { inflow: number; outflow: number; count: number; symbol: string }>;
}

export function searchGlobalEntries(
  db: AppDatabase,
  rawQuery: string,
  currencyFilter = 'ALL'
): GlobalSearchResult {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return { matches: [], totalsByCurrency: {} };

  const matches: GlobalSearchMatch[] = [];
  const totalsByCurrency: Record<
    string,
    { inflow: number; outflow: number; count: number; symbol: string }
  > = {};

  for (const ws of Object.values(db.currencyWorkspaces || {})) {
    if (currencyFilter !== 'ALL' && ws.currencyCode !== currencyFilter) continue;
    for (const [mk, mRec] of Object.entries(ws.months || {})) {
      for (const e of mRec.entries || []) {
        const hay = `${e.concept} ${e.note || ''} ${e.division} ${e.hogarCategoryId || ''} ${e.date}`.toLowerCase();
        if (!hay.includes(q)) continue;

        matches.push({
          entry: e,
          monthKey: mk,
          currencyCode: ws.currencyCode,
          currencySymbol: ws.currencySymbol,
        });

        if (!totalsByCurrency[ws.currencyCode]) {
          totalsByCurrency[ws.currencyCode] = {
            inflow: 0,
            outflow: 0,
            count: 0,
            symbol: ws.currencySymbol,
          };
        }
        totalsByCurrency[ws.currencyCode].count += 1;
        if (e.type === 'income' || e.type === 'adjustment_up') {
          totalsByCurrency[ws.currencyCode].inflow = round2(
            totalsByCurrency[ws.currencyCode].inflow + e.amount
          );
        } else if (e.type === 'expense' || e.type === 'adjustment_down') {
          totalsByCurrency[ws.currencyCode].outflow = round2(
            totalsByCurrency[ws.currencyCode].outflow + e.amount
          );
        }
      }
    }
  }

  matches.sort((a, b) => b.entry.date.localeCompare(a.entry.date));
  return { matches, totalsByCurrency };
}

export interface SmartReminderItem {
  id: string;
  severity: 'urgent' | 'soon';
  targetTab: 'ledger' | 'debts';
  title: string;
  detail: string;
  amount?: number;
}

export function computeSmartReminders(
  workspace: CurrencyLedgerWorkspace,
  activeMonthKey: string
): SmartReminderItem[] {
  const reminders: SmartReminderItem[] = [];
  const todayStr = getTodayDateString();
  const currentMk = getCurrentMonthKey();
  const todayDay = parseInt(todayStr.slice(8, 10), 10) || 1;

  // 1. Check pending Fixed Bills with dayOfMonth due or due within 3 days
  const month = workspace.months[activeMonthKey];
  if (month && activeMonthKey <= currentMk) {
    const fbStatus = computeFixedBillsStatus(workspace.fixedBills || [], month);
    for (const item of fbStatus.items) {
      if (item.isPaid) continue;
      const dom = item.bill.dayOfMonth;
      if (!dom || dom < 1 || dom > 31) continue;

      if (activeMonthKey < currentMk || dom < todayDay) {
        reminders.push({
          id: `fb_${item.bill.id}`,
          severity: 'urgent',
          targetTab: 'ledger',
          title: `Pago fijo pendiente: ${item.bill.name}`,
          detail: `Previsto para el día ${dom}. Ábrelo en Libro Diario para aplicarlo en 1 clic.`,
          amount: item.bill.defaultAmount,
        });
      } else if (dom - todayDay <= 3) {
        reminders.push({
          id: `fb_${item.bill.id}`,
          severity: 'soon',
          targetTab: 'ledger',
          title:
            dom === todayDay
              ? `Hoy toca pago fijo: ${item.bill.name}`
              : `Próximo pago fijo: ${item.bill.name}`,
          detail:
            dom === todayDay
              ? `Programado para hoy (día ${dom}).`
              : `Vence en ${dom - todayDay} día(s) (día ${dom}).`,
          amount: item.bill.defaultAmount,
        });
      }
    }
  }

  // 2. Check Debts & Receivables overdue or due soon
  const debtSum = computeDebtAnalytics(
    workspace.months,
    workspace.debts || [],
    activeMonthKey
  );
  for (const dItem of debtSum.items) {
    if (!dItem.debt.active || dItem.isSettled) continue;
    if (dItem.dueStatus === 'overdue') {
      const daysLate = Math.abs(dItem.daysUntilDue || 0);
      reminders.push({
        id: `debt_${dItem.debt.id}`,
        severity: 'urgent',
        targetTab: 'debts',
        title: `${
          dItem.debt.kind === 'payable' ? 'Deuda vencida' : 'Cobro vencido'
        }: ${dItem.debt.name}`,
        detail: `${dItem.debt.counterparty} · ${daysLate} día(s) de atraso.`,
        amount: dItem.remainingBalance,
      });
    } else if (dItem.dueStatus === 'due_soon') {
      const daysLeft = Math.max(0, dItem.daysUntilDue || 0);
      reminders.push({
        id: `debt_${dItem.debt.id}`,
        severity: 'soon',
        targetTab: 'debts',
        title: `${
          dItem.debt.kind === 'payable' ? 'Deuda próxima' : 'Cobro próximo'
        }: ${dItem.debt.name}`,
        detail:
          daysLeft === 0
            ? `Vence hoy (${dItem.debt.counterparty}).`
            : `Vence en ${daysLeft} día(s) (${dItem.debt.counterparty}).`,
        amount: dItem.remainingBalance,
      });
    }
  }

  reminders.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === 'urgent' ? -1 : 1;
    return 0;
  });

  return reminders;
}

/* ============================================================================
   v2.9.0 — Regla 50 / 30 / 20 (Necesidades · Deseos · Ahorro + Inversiones)
   ============================================================================ */

export const DEFAULT_BUDGET_RULE_CONFIG: BudgetRuleConfig = {
  needsPct: 50,
  wantsPct: 30,
  futurePct: 20,
  savingsShareOfFuturePct: 50,
  includeCarryover: false,
  debtMode: 'in_needs',
};

export function normalizeBudgetRuleConfig(
  raw?: Partial<BudgetRuleConfig>
): BudgetRuleConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BUDGET_RULE_CONFIG };
  }
  const n = Math.max(0, Math.min(100, round2(Number(raw.needsPct ?? 50))));
  const w = Math.max(0, Math.min(100, round2(Number(raw.wantsPct ?? 30))));
  const f =
    raw.futurePct !== undefined
      ? Math.max(0, Math.min(100, round2(Number(raw.futurePct))))
      : Math.max(0, round2(100 - n - w));
  const savShare = Math.max(
    0,
    Math.min(100, round2(Number(raw.savingsShareOfFuturePct ?? 50)))
  );
  const debtMode: BudgetRuleDebtMode =
    raw.debtMode === 'in_future' || raw.debtMode === 'excluded'
      ? raw.debtMode
      : 'in_needs';

  return {
    needsPct: n,
    wantsPct: w,
    futurePct: f,
    savingsShareOfFuturePct: savShare,
    includeCarryover: Boolean(raw.includeCarryover),
    debtMode,
  };
}

export interface BudgetRuleBucketMetrics {
  targetPct: number;
  targetAmount: number;
  plannedAmount: number;
  plannedPctOfBase: number;
  actualAmount: number;
  actualPctOfBase: number;
  remainingVsTarget: number;
  isOverTarget: boolean;
}

export interface BudgetRuleAnalytics {
  config: BudgetRuleConfig;
  monthFreshIncome: number; // Salario real del mes + Ingresos adicionales del mes
  carryoverAvailable: number; // Saldo positivo arrastrado del mes anterior
  incomeBase: number; // Base activa según includeCarryover
  needs: BudgetRuleBucketMetrics;
  wants: BudgetRuleBucketMetrics;
  future: BudgetRuleBucketMetrics;
  // Desglose interno del 20% (Ahorro en Alcancías vs. Inversiones + Deudas opcionales)
  targetFutureSavings: number;
  targetFutureInvestments: number;
  actualFutureSavings: number;
  actualFutureInvestments: number;
  actualDebtPayments: number;
  plannedFutureSavingsReserve: number;
  plannedFutureInvestments: number;
}

export function computeBudgetRuleAnalytics(
  workspace: CurrencyLedgerWorkspace,
  month: MonthRecord,
  summary: MonthComputedSummary,
  rawConfig?: Partial<BudgetRuleConfig>
): BudgetRuleAnalytics {
  const config = normalizeBudgetRuleConfig(rawConfig);

  const monthFreshIncome = round2(
    Math.max(0, (Number(summary.salary) || 0) + (Number(summary.totalExtraIncome) || 0))
  );
  const carryoverAvailable = round2(Math.max(0, Number(summary.carryover) || 0));
  const incomeBase = config.includeCarryover
    ? round2(monthFreshIncome + carryoverAvailable)
    : monthFreshIncome;

  const targetNeeds = round2((incomeBase * config.needsPct) / 100);
  const targetWants = round2((incomeBase * config.wantsPct) / 100);
  const targetFuture = round2((incomeBase * config.futurePct) / 100);
  const targetFutureSavings = round2(
    (targetFuture * config.savingsShareOfFuturePct) / 100
  );
  const targetFutureInvestments = round2(Math.max(0, targetFuture - targetFutureSavings));

  // 1. Planned Envelopes mapping
  const planHogar = summary.envelopes.hogar.planned;
  const planManut = month.hasManutenciones ? summary.envelopes.manutenciones.planned : 0;
  const planDeudas = summary.envelopes.deudas.planned;
  const planInversiones = summary.envelopes.inversiones.planned;
  const planCustoms = round2(
    (month.allocations.customEnvelopes || []).reduce(
      (acc, ce) => acc + (Number(ce.allocated) || 0),
      0
    )
  );

  const plannedNeeds = round2(
    planHogar + planManut + (config.debtMode === 'in_needs' ? planDeudas : 0)
  );

  // Sum monthly target savings across active savingsGoals if any, capped to free pool
  const goalsSuggestedMonthly = round2(
    (workspace.savingsGoals || [])
      .filter((g) => g.active)
      .reduce((acc, g) => {
        const curSaved = g.events.reduce(
          (s, ev) => (ev.kind === 'deposit' ? s + ev.amount : s - ev.amount),
          0
        );
        const rem = Math.max(0, g.targetAmount - curSaved);
        if (rem <= 0 || !g.targetDate) return acc;
        const [ty, tm] = g.targetDate.slice(0, 7).split('-').map(Number);
        const [cy, cm] = month.monthKey.split('-').map(Number);
        const mLeft = Math.max(1, (ty - cy) * 12 + (tm - cm) + 1);
        return acc + rem / mLeft;
      }, 0)
  );

  const freePoolForWantsAndSavings = round2(Math.max(0, summary.envelopes.bolsillo.planned));
  const plannedFutureSavingsReserve = round2(
    Math.min(
      freePoolForWantsAndSavings,
      goalsSuggestedMonthly > 0 ? goalsSuggestedMonthly : targetFutureSavings
    )
  );
  const plannedFutureInvestments = planInversiones;
  const plannedFuture = round2(
    plannedFutureInvestments +
      plannedFutureSavingsReserve +
      (config.debtMode === 'in_future' ? planDeudas : 0)
  );
  const plannedWants = round2(
    planCustoms + Math.max(0, freePoolForWantsAndSavings - plannedFutureSavingsReserve)
  );

  // 2. Executed Real Month mapping (zero double counting)
  let netGoalDepositsThisMonth = 0;
  const linkedGoalEntryIds = new Set<string>();
  for (const g of workspace.savingsGoals || []) {
    for (const ev of g.events || []) {
      if (ev.linkedEntryId) linkedGoalEntryIds.add(ev.linkedEntryId);
      if (ev.date.slice(0, 7) !== month.monthKey) continue;
      if (ev.kind === 'deposit') {
        netGoalDepositsThisMonth = round2(netGoalDepositsThisMonth + ev.amount);
      } else if (ev.kind === 'withdraw') {
        netGoalDepositsThisMonth = round2(netGoalDepositsThisMonth - ev.amount);
      }
    }
  }

  let extraDirectGoalEntries = 0;
  let actualFutureInvestments = 0;
  let actualDebtPayments = 0;
  let rawNeedsSpent = 0;
  let rawWantsSpent = 0;

  for (const e of month.entries || []) {
    if (e.type !== 'expense') continue;
    if (e.goalId) {
      if (!linkedGoalEntryIds.has(e.id)) {
        extraDirectGoalEntries = round2(extraDirectGoalEntries + e.amount);
      }
      continue;
    }
    if (e.division === 'inversiones' || Boolean(e.investmentId)) {
      actualFutureInvestments = round2(actualFutureInvestments + e.amount);
      continue;
    }
    if (e.division === 'deudas' || Boolean(e.debtId)) {
      actualDebtPayments = round2(actualDebtPayments + e.amount);
      continue;
    }

    // Needs vs Wants by Kakeibo pillar & envelope
    if (
      e.pillar === 'supervivencia' ||
      e.division === 'manutenciones' ||
      (e.division === 'hogar' && e.pillar !== 'opcional' && e.pillar !== 'cultura')
    ) {
      rawNeedsSpent = round2(rawNeedsSpent + e.amount);
    } else {
      rawWantsSpent = round2(rawWantsSpent + e.amount);
    }
  }

  // Also include non-ledger restock outlays in this month if any
  for (const inv of workspace.investments || []) {
    for (const ev of inv.events || []) {
      if (
        ev.kind === 'product_restock' &&
        !ev.creditedToLedger &&
        ev.date.slice(0, 7) === month.monthKey
      ) {
        actualFutureInvestments = round2(actualFutureInvestments + (Number(ev.amount) || 0));
      }
    }
  }

  const actualFutureSavings = round2(
    Math.max(0, netGoalDepositsThisMonth) + extraDirectGoalEntries
  );
  const actualNeeds = round2(
    rawNeedsSpent + (config.debtMode === 'in_needs' ? actualDebtPayments : 0)
  );
  const actualWants = rawWantsSpent;
  const actualFuture = round2(
    actualFutureSavings +
      actualFutureInvestments +
      (config.debtMode === 'in_future' ? actualDebtPayments : 0)
  );

  const buildBucket = (
    pct: number,
    target: number,
    planned: number,
    actual: number,
    higherIsBetter = false
  ): BudgetRuleBucketMetrics => ({
    targetPct: pct,
    targetAmount: target,
    plannedAmount: planned,
    plannedPctOfBase: incomeBase > 0 ? round2((planned / incomeBase) * 100) : 0,
    actualAmount: actual,
    actualPctOfBase: incomeBase > 0 ? round2((actual / incomeBase) * 100) : 0,
    remainingVsTarget: round2(target - actual),
    isOverTarget: higherIsBetter ? false : target > 0 && actual > target + 0.009,
  });

  return {
    config,
    monthFreshIncome,
    carryoverAvailable,
    incomeBase,
    needs: buildBucket(config.needsPct, targetNeeds, plannedNeeds, actualNeeds, false),
    wants: buildBucket(config.wantsPct, targetWants, plannedWants, actualWants, false),
    future: buildBucket(config.futurePct, targetFuture, plannedFuture, actualFuture, true),
    targetFutureSavings,
    targetFutureInvestments,
    actualFutureSavings,
    actualFutureInvestments,
    actualDebtPayments,
    plannedFutureSavingsReserve,
    plannedFutureInvestments,
  };
}



