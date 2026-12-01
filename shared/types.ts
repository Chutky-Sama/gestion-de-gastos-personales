import { HogarCategoryDef } from './hogarCategories';

export type CoreDivisionId =
  | 'hogar'
  | 'deudas'
  | 'manutenciones'
  | 'inversiones'
  | 'bolsillo'
  | 'general';

export type DivisionId = CoreDivisionId | string;

export type PaymentMethod = 'efectivo' | 'transferencia';

export type TransferDirection = 'transf_to_cash' | 'cash_to_transf';

export type InvestmentCategory =
  | 'acciones_etf'
  | 'cripto'
  | 'renta_fija'
  | 'negocio'
  | 'bienes_raices'
  | 'ahorro_meta'
  | 'divisas'
  | 'otro';

export type KakeiboPillar =
  | 'supervivencia' // 必需 · Necesidad básica
  | 'opcional'      // 娯楽 · Deseo / Ocio
  | 'cultura'       // 教養 · Cultura / Salud / Educación
  | 'imprevisto'    // 特別 · Emergencia / Extra
  | 'patrimonio'    // 資産 · Inversión / Deuda
  | 'ingreso'       // 収入 · Entrada de dinero
  | 'ajuste'        // 調整 · Arqueo / Ajuste de saldo
  | 'traspaso';     // 振替 · Cambio entre Efectivo y Transferencia

export type EntryType =
  | 'income'           // (+) Entrada / Ingreso adicional al mes
  | 'expense'          // (-) Gasto / Pago / Aporte ejecutado
  | 'adjustment_up'    // (+) Ajuste manual al alza
  | 'adjustment_down'  // (-) Ajuste manual a la baja
  | 'channel_transfer';// (⇄) Paso de dinero entre Efectivo y Transferencia

export interface SubItem {
  id: string;
  name: string;
  amount: number;
  hogarCategoryId?: string;
}

export type InvestmentRiskLevel = 'bajo' | 'moderado' | 'alto' | 'especulativo';

export type InvestmentLiquidity =
  | 'inmediata'
  | 'corto_plazo'
  | 'mediano_plazo'
  | 'largo_plazo';

export type InvestmentMode = 'general' | 'merchandise';

export type PaymentCollectionMode = 'efectivo' | 'transferencia' | 'split';

export interface InvestmentProductItem {
  id: string;
  name: string;                       // Nombre del producto (ej. "Audífonos", "Cajas de Pollo")
  purchaseCurrency: string;           // Moneda de compra decidida por el usuario ('USD', 'CUP', 'MLC', 'EUR'...)
  quantityBought: number;             // Cantidad comprada acumulada
  unitLabel?: string;                 // Ej. "uds", "cajas", "lb", "paquetes"
  unitPurchaseCost: number;           // Costo de compra ponderado por unidad (en purchaseCurrency)
  extraCost: number;                  // Gasto extra acumulado: transporte, envío, comisión (en purchaseCurrency)
  salePricesByCurrency: Record<string, number>; // Precios de venta base / Efectivo en 1 o más monedas ({ CUP: 4500, USD: 14 })
  transferSalePricesByCurrency?: Record<string, number>; // Precios de venta diferenciados por Transferencia ({ CUP: 4850 })
  transferSurchargePercent?: number;  // % de recargo opcional al vender por Transferencia si no se fijó precio distinto
  notes?: string;
  createdAt: string;
}

export type InvestmentEventKind =
  | 'return_payout'     // (+) Ganancia / dividendo cobrado
  | 'capital_withdraw'  // (+) Recuperación / retiro de capital
  | 'loss_writeoff'     // (-) Pérdida / merma monetaria
  | 'valuation_sync'    // (=) Actualización manual del valor actual estimado
  | 'product_sale'      // (+) Venta de N unidades de un producto (Efectivo, Transferencia o Mixto)
  | 'product_shrinkage' // (-) Baja / merma de N unidades (rotura, vencimiento, consumo propio)
  | 'product_restock';  // (+) Reabastecimiento / compra de nuevo lote de volumen variable

export interface InvestmentEventRecord {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  kind: InvestmentEventKind;
  amount: number; // Monto equivalente en la moneda de la cartera donde vive la inversión
  paymentMethod?: PaymentMethod;
  paymentCollectionMode?: PaymentCollectionMode; // 'efectivo' | 'transferencia' | 'split'
  efectivoPortionInSaleCurrency?: number;        // Monto en Efectivo (moneda de venta/recompra)
  transferenciaPortionInSaleCurrency?: number;   // Monto en Transferencia (moneda de venta/recompra)
  creditedToLedger?: boolean;
  linkedCurrencyCode?: string; // Moneda de la libreta donde se registró el asiento real (ej. 'CUP' al vender en CUP)
  linkedMonthKey?: string;
  linkedEntryId?: string;
  linkedSplitEntryId?: string; // Segundo asiento contable cuando la venta o recompra fue Mixta (Efectivo + Transferencia)
  // Campos opcionales cuando es venta, merma o recompra de productos (Compra-Venta)
  productId?: string;
  unitsCount?: number;
  saleCurrency?: string;
  unitPriceInSaleCurrency?: number;
  amountInSaleCurrency?: number;
  exchangeRateUsed?: number; // Tasa CUP usada para equivalencia si saleCurrency !== moneda de cartera
  restockCurrency?: string;  // Moneda en la que se pagó realmente este lote al reabastecer
  restockTotalInRestockCurrency?: number;
  restockUnitCost?: number;  // Costo unitario equivalente en purchaseCurrency del producto
  restockExtraCost?: number; // Gasto extra equivalente en purchaseCurrency del producto
  prevQuantityBought?: number;
  prevUnitPurchaseCost?: number;
  prevExtraCost?: number;
  prevSalePricesByCurrency?: Record<string, number>;
  prevTransferSalePricesByCurrency?: Record<string, number>;
  note?: string;
}

export interface InvestmentDefinition {
  id: string;
  name: string;
  category: InvestmentCategory;
  monthlyTarget: number;
  platform?: string;
  notes?: string;
  active: boolean;
  createdAt: string;
  investmentMode?: InvestmentMode;
  products?: InvestmentProductItem[];
  riskLevel?: InvestmentRiskLevel;
  liquidity?: InvestmentLiquidity;
  expectedRoiPercent?: number;
  maxAcceptableLossPercent?: number;
  currentEstimatedValue?: number; // Si es undefined, usa el valor en libros automático
  events?: InvestmentEventRecord[];
}

export type DebtKind = 'payable' | 'receivable'; // payable = Yo debo · receivable = Me deben

export type DebtPriority = 'baja' | 'media' | 'alta' | 'urgente';

export type DebtInterestMode =
  | 'none'             // Sin intereses (solo capital)
  | 'fixed_total'      // Recargo fijo total pactado (% o monto fijo $)
  | 'simple_monthly'   // Interés simple mensual (% cada mes sobre capital pendiente)
  | 'compound_monthly';// Interés acumulativo / compuesto mensual (% sobre saldo total pendiente)

export type DebtEventKind =
  | 'payment'         // Abono pagado (en payable) o cobro recibido (en receivable)
  | 'increase'        // Ampliación de capital prestado
  | 'interest_charge' // Interés generado / cargado en el período
  | 'forgiven';       // Descuento o ajuste a la baja del saldo pendiente

export interface DebtEventRecord {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  kind: DebtEventKind;
  amount: number;
  interestPortion?: number; // En 'payment': cuánto del pago cubrió intereses vs. capital
  paymentMethod?: PaymentMethod;
  syncedToLedger?: boolean;
  linkedMonthKey?: string;
  linkedEntryId?: string;
  note?: string;
}

export interface DebtDefinition {
  id: string;
  kind: DebtKind;
  name: string;             // Concepto
  counterparty: string;     // Persona o entidad
  principalAmount: number;  // Capital inicial acordado
  monthlyTarget: number;    // Cuota mensual planeada (0 si es libre)
  dueDate?: string;         // Fecha límite opcional YYYY-MM-DD
  priority: DebtPriority;
  interestMode?: DebtInterestMode;
  interestRatePercent?: number; // % de interés (en fixed_total, simple_monthly o compound_monthly)
  fixedInterestAmount?: number; // Monto fijo $ de interés pactado (alternativa o resultado en fixed_total)
  notes?: string;
  active: boolean;          // false si fue archivada
  createdAt: string;
  events?: DebtEventRecord[];
}

export interface CustomEnvelope {
  id: string;
  name: string;
  allocated: number;
  color: string;
}

export interface LedgerEntry {
  id: string;
  monthKey: string; // YYYY-MM
  date: string;     // YYYY-MM-DD
  createdAt: string;
  type: EntryType;
  amount: number;   // Positive number (monto principal)
  paymentMethod: PaymentMethod;
  transferDirection?: TransferDirection; // Para type === 'channel_transfer'
  transferFee?: number;                  // Comisión o descuento en monto al cambiar efectivo <-> transferencia
  transferFeePercent?: number;           // Porcentaje (%) de comisión aplicado en el cambio
  concept: string;
  division: DivisionId;
  hogarCategoryId?: string;              // Categoría visual de Gastos del Hogar (estilo Mis Gastos)
  investmentId?: string;
  debtId?: string;                       // Vinculación opcional a una deuda o cuenta por cobrar
  fixedBillId?: string;                  // Vinculación opcional a una plantilla de gasto fijo mensual
  goalId?: string;                       // Vinculación opcional a una meta / alcancía de ahorro
  splitGroupId?: string;                 // Vinculación de operación mixta (Efectivo + Transferencia)
  pillar: KakeiboPillar;
  note?: string;
}

export interface QuickExpensePreset {
  id: string;
  name: string;
  defaultAmount?: number; // 0 o undefined si el monto varía cada vez
  paymentMethod: PaymentMethod;
  division: DivisionId;
  hogarCategoryId?: string;
  pillar: KakeiboPillar;
  createdAt: string;
}

export interface FixedBillTemplate {
  id: string;
  name: string;
  defaultAmount: number;
  paymentMethod: PaymentMethod;
  division: DivisionId;
  hogarCategoryId?: string;
  pillar: KakeiboPillar;
  dayOfMonth?: number; // 1..31 opcional
  note?: string;
  active: boolean;
  createdAt: string;
}

export type SavingsGoalEventKind = 'deposit' | 'withdraw';

export interface SavingsGoalEvent {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  kind: SavingsGoalEventKind;
  amount: number;
  paymentMethod?: PaymentMethod;
  syncedToLedger?: boolean;
  linkedMonthKey?: string;
  linkedEntryId?: string;
  note?: string;
}

export type SavingsGoalColor = 'cyan' | 'emerald' | 'violet' | 'amber';

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetDate?: string; // YYYY-MM-DD opcional
  color: SavingsGoalColor;
  notes?: string;
  active: boolean;
  createdAt: string;
  events: SavingsGoalEvent[];
}

export interface LedgerEntryWithBalance extends LedgerEntry {
  signedAmount: number;
  efectivoDelta: number;
  transferenciaDelta: number;
  runningEfectivo: number;
  runningTransferencia: number;
  runningBalance: number;
}

export interface MonthAllocations {
  hogar: number;
  deudas: number;
  manutenciones: number;
  hogarItems: SubItem[];
  deudasItems: SubItem[];
  manutencionesItems: SubItem[];
  investmentTargets: Record<string, number>;
  customEnvelopes: CustomEnvelope[];
}

export interface MonthReflection {
  howMuchCanISave: string;
  improvementPlan: string;
  closingNotes: string;
  mood: 'excelente' | 'estable' | 'ajustado' | 'critico' | '';
}

export interface MonthRecord {
  monthKey: string; // YYYY-MM
  salary: number;
  salaryEfectivo: number;
  salaryTransferencia: number;
  carryover: number;
  carryoverEfectivo: number;
  carryoverTransferencia: number;
  /** Sincroniza automáticamente el saldo de apertura con el cierre del mes anterior. */
  autoCarryover: boolean;
  hasManutenciones: boolean;
  allocations: MonthAllocations;
  reflection: MonthReflection;
  entries: LedgerEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CurrencyLedgerWorkspace {
  currencyCode: string;
  currencySymbol: string;
  currentSalary: number;
  currentSalaryEfectivo: number;
  currentSalaryTransferencia: number;
  hasManutencionesDefault: boolean;
  investments: InvestmentDefinition[];
  debts: DebtDefinition[];
  fixedBills?: FixedBillTemplate[];
  savingsGoals?: SavingsGoal[];
  quickPresets?: QuickExpensePreset[];
  months: Record<string, MonthRecord>;
}

export interface HistoricalEvent {
  id: string;
  timestamp: string;
  monthKey?: string;
  currencyCode?: string;
  eventType:
    | 'first_day'
    | 'salary_updated'
    | 'month_opened'
    | 'investment_created'
    | 'investment_removed'
    | 'investment_event'
    | 'debt_created'
    | 'debt_event'
    | 'debt_removed'
    | 'fixed_bill_applied'
    | 'goal_created'
    | 'goal_event'
    | 'goal_removed'
    | 'split_entry_added'
    | 'balance_adjusted'
    | 'channel_transfer'
    | 'exchange_rate_updated'
    | 'currency_exchanged'
    | 'demo_started'
    | 'demo_exited'
    | 'backup_restored';
  title: string;
  detail: string;
  amount?: number;
}

export interface ManualCurrencyRate {
  currencyCode: string;        // Ej. 'USD', 'MLC', 'EUR' (1 unidad = X CUP)
  rateEfectivo: number;        // Cuántos CUP vale 1 unidad en Efectivo
  rateTransferencia: number;   // Cuántos CUP vale 1 unidad por Transferencia
  useSeparateChannels: boolean;// Si es false, usa la misma tasa para Efectivo y Transferencia
  updatedAt: string;
  note?: string;
}

export interface ExchangeRateLogEntry {
  id: string;
  timestamp: string;
  currencyCode: string;
  previousEfectivo: number;
  newEfectivo: number;
  previousTransferencia: number;
  newTransferencia: number;
  note?: string;
}

export interface ExchangeOperationRecord {
  id: string;
  timestamp: string;
  date: string;
  monthKey: string;
  fromCurrency: string;
  fromMethod: PaymentMethod;
  fromAmount: number;
  toCurrency: string;
  toMethod: PaymentMethod;
  toAmount: number;
  effectiveCupRate: number;
  appliedToLedgers: boolean;
  note?: string;
}

export interface ExchangeControlState {
  baseCurrency: 'CUP';
  rates: Record<string, ManualCurrencyRate>;
  rateHistory: ExchangeRateLogEntry[];
  operations: ExchangeOperationRecord[];
}

export type AppThemeId =
  | 'neon'
  | 'classic-light'
  | 'classic-dark'
  | 'executive-mix'
  | 'catppuccin-mocha'
  | 'catppuccin-latte'
  | 'dracula'
  | 'nord'
  | 'tokyo-night'
  | 'gruvbox-dark';

export type BudgetRuleDebtMode =
  | 'in_needs'   // Base recomendada: Deudas en Necesidades (50%) para dejar el 20% puro a Ahorro + Inversiones
  | 'in_future'  // Variante anglosajona: Abonos a Deudas cuentan dentro del 20% Futuro
  | 'excluded';  // Separado: Deudas fuera del reparto porcentual

export interface BudgetRuleConfig {
  needsPct: number;                // Default 50
  wantsPct: number;                // Default 30
  futurePct: number;               // Default 20 (Ahorro + Inversiones)
  savingsShareOfFuturePct: number; // Default 50 (Mitad Ahorro en Alcancías, mitad Inversiones)
  includeCarryover: boolean;       // Botón para incluir/excluir el dinero acumulado del mes anterior
  debtMode: BudgetRuleDebtMode;    // Default 'in_needs'
}

export interface UserProfile {
  ledgerName: string;
  currencyCode: string;     // Active currency code (e.g. 'CUP', 'USD')
  currencySymbol: string;   // Active currency symbol
  enabledCurrencies: string[]; // e.g. ['CUP', 'USD']
  currentSalary: number;
  currentSalaryEfectivo: number;
  currentSalaryTransferencia: number;
  hasManutencionesDefault: boolean;
  customHogarCategories?: HogarCategoryDef[];
  themeId?: AppThemeId;
  budgetRule?: BudgetRuleConfig;
  /** Evita volver a abrir la guía inicial después de completarla o descartarla. */
  welcomeGuideSeen?: boolean;
}

export interface AppDatabase {
  version: number;
  firstUseDate: string;
  lastUpdatedAt: string;
  demoUsed: boolean;
  isDemoActive: boolean;
  demoResetUsed: boolean;
  profile: UserProfile;
  // Active currency mirror fields for convenient reading
  investments: InvestmentDefinition[];
  debts: DebtDefinition[];
  fixedBills?: FixedBillTemplate[];
  savingsGoals?: SavingsGoal[];
  quickPresets?: QuickExpensePreset[];
  months: Record<string, MonthRecord>;
  // Multi-currency parallel workspaces (CUP, USD, MLC, EUR, etc.)
  currencyWorkspaces: Record<string, CurrencyLedgerWorkspace>;
  // 100% offline manual exchange board using CUP as native base currency
  exchangeControl: ExchangeControlState;
  historyLog: HistoricalEvent[];
}

export type BackupFrequency = 'daily' | 'weekly' | 'monthly';

export interface BackupFileEntry {
  fileName: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface AutoBackupConfig {
  enabled: boolean;
  frequency: BackupFrequency;
  dayOfWeek: number; // 1 = Lunes ... 7 = Domingo
  dayOfMonth: number; // 1 .. 28
  hour: number; // 0 .. 23
  minute: number; // 0 .. 59
  targetDir: string;
  maxBackups: number; // ej. 5, 12, 24, 50
  runOnStartupIfMissed: boolean;
  lastBackupAt?: string;
  lastBackupFile?: string;
  lastError?: string;
  registeredExePath?: string;
  taskRegistered?: boolean;
  recentBackups?: BackupFileEntry[];
}

