import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { CURRENCY_OPTIONS, CurrencyOption, findCurrencyOption } from '../../shared/currencies';
import {
  AppDatabase,
  InvestmentCategory,
  InvestmentEventKind,
  InvestmentLiquidity,
  InvestmentRiskLevel,
  KakeiboPillar,
  PaymentMethod,
} from '../../shared/types';

export { CURRENCY_OPTIONS, findCurrencyOption };
export type { CurrencyOption };

interface AndroidBackupExporterPlugin {
  saveJson(options: { fileName: string; content: string }): Promise<{ cancelled: boolean }>;
}

const AndroidBackupExporter = registerPlugin<AndroidBackupExporterPlugin>('AndroidBackup');

export function formatMoney(amount: number, symbol = '$', showPlus = false): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(num);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (num < -0.004) return `-${symbol}${formatted}`;
  if (showPlus && num > 0.004) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const [, m, d] = parts;
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const mIdx = parseInt(m, 10) - 1;
  return `${d} ${months[mIdx] || m}`;
}

export function formatFullDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return method === 'transferencia' ? 'Transferencia' : 'Efectivo';
}

export const KAKEIBO_PILLARS: Record<
  KakeiboPillar,
  { label: string; asianTag: string; colorClass: string; desc: string }
> = {
  supervivencia: {
    label: 'Necesario',
    asianTag: '必需',
    colorClass: 'pillar-cyan',
    desc: 'Vivienda, alimentación básica, transporte esencial y servicios.',
  },
  opcional: {
    label: 'Gusto',
    asianTag: '娯楽',
    colorClass: 'pillar-emerald',
    desc: 'Salidas, antojos, compras personales y entretenimiento.',
  },
  cultura: {
    label: 'Cultura y Mejora',
    asianTag: '教養',
    colorClass: 'pillar-violet',
    desc: 'Libros, cursos, salud preventiva y crecimiento personal.',
  },
  imprevisto: {
    label: 'Imprevisto',
    asianTag: '特別',
    colorClass: 'pillar-amber',
    desc: 'Reparaciones, emergencias, regalos o eventos únicos.',
  },
  patrimonio: {
    label: 'Patrimonio y Deuda',
    asianTag: '資産',
    colorClass: 'pillar-violet',
    desc: 'Aportes a inversiones o pagos de deudas.',
  },
  ingreso: {
    label: 'Ingreso',
    asianTag: '収入',
    colorClass: 'pillar-emerald',
    desc: 'Entradas extra, bonos, ventas o reembolsos.',
  },
  ajuste: {
    label: 'Cuadre',
    asianTag: '調整',
    colorClass: 'pillar-magenta',
    desc: 'Cuadre directo del saldo en Efectivo o Transferencia.',
  },
  traspaso: {
    label: 'Efectivo ⇄ Transf.',
    asianTag: '振替',
    colorClass: 'pillar-cyan',
    desc: 'Paso de dinero entre Efectivo y Transferencia.',
  },
};

export const INVESTMENT_CATEGORIES: Record<
  InvestmentCategory,
  { label: string; badge: string }
> = {
  negocio: { label: 'Compra-Venta / Negocio Propio', badge: 'NEGOCIO' },
  divisas: { label: 'Compra y Ahorro de Divisas', badge: 'DIVISAS' },
  ahorro_meta: { label: 'Fondo de Reserva / Meta', badge: 'FONDO' },
  cripto: { label: 'Criptoactivos (USDT, BTC...)', badge: 'CRIPTO' },
  acciones_etf: { label: 'Acciones y Fondos', badge: 'BOLSA' },
  renta_fija: { label: 'Plazo Fijo / Interés Fijo', badge: 'PLAZO FIJO' },
  bienes_raices: { label: 'Inmuebles y Equipos', badge: 'ACTIVOS' },
  otro: { label: 'Otra Inversión', badge: 'OTRO' },
};

export const INVESTMENT_RISK_META: Record<
  InvestmentRiskLevel,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    hex: string;
    desc: string;
  }
> = {
  bajo: {
    label: 'Riesgo Bajo',
    shortLabel: 'Bajo',
    badgeClass: 'risk-low',
    hex: 'var(--neon-emerald)',
    desc: 'Reserva estable con muy poca probabilidad de pérdida.',
  },
  moderado: {
    label: 'Riesgo Moderado',
    shortLabel: 'Moderado',
    badgeClass: 'risk-medium',
    hex: 'var(--neon-cyan)',
    desc: 'Divisas o activos equilibrados con variación moderada.',
  },
  alto: {
    label: 'Riesgo Alto',
    shortLabel: 'Alto',
    badgeClass: 'risk-high',
    hex: 'var(--neon-amber)',
    desc: 'Mercancía o negocio sujeto a ritmo de ventas y mermas.',
  },
  especulativo: {
    label: 'Riesgo Muy Alto',
    shortLabel: 'Muy Alto',
    badgeClass: 'risk-speculative',
    hex: 'var(--neon-magenta)',
    desc: 'Activos volátiles donde el capital puede variar fuerte.',
  },
};

export const INVESTMENT_LIQUIDITY_META: Record<
  InvestmentLiquidity,
  { label: string; shortLabel: string; desc: string }
> = {
  inmediata: {
    label: 'Inmediata (hoy mismo)',
    shortLabel: 'Inmediata',
    desc: 'Disponible de inmediato en Efectivo o Transferencia.',
  },
  corto_plazo: {
    label: 'Corto plazo (7–30 días)',
    shortLabel: '7–30 días',
    desc: 'Requiere vender unidades o esperar cierre corto.',
  },
  mediano_plazo: {
    label: 'Mediano plazo (1–6 meses)',
    shortLabel: '1–6 meses',
    desc: 'Ciclos de retorno de varios meses.',
  },
  largo_plazo: {
    label: 'Largo plazo',
    shortLabel: 'Largo plazo',
    desc: 'Capital invertido en equipos o plazos largos.',
  },
};

export const INVESTMENT_EVENT_META: Record<
  InvestmentEventKind,
  { label: string; badge: string; tone: 'emerald' | 'cyan' | 'rose' | 'violet' }
> = {
  return_payout: {
    label: 'Ganancia Cobrada',
    badge: 'GANANCIA',
    tone: 'emerald',
  },
  capital_withdraw: {
    label: 'Retiro de Capital',
    badge: 'RETIRO',
    tone: 'cyan',
  },
  loss_writeoff: {
    label: 'Pérdida de Capital',
    badge: 'PÉRDIDA',
    tone: 'rose',
  },
  valuation_sync: {
    label: 'Valor Actualizado',
    badge: 'VALOR',
    tone: 'violet',
  },
  product_sale: {
    label: 'Venta de Producto',
    badge: 'VENTA',
    tone: 'emerald',
  },
  product_shrinkage: {
    label: 'Merma de Stock',
    badge: 'MERMA',
    tone: 'rose',
  },
  product_restock: {
    label: 'Recompra de Stock',
    badge: 'RECOMPRA',
    tone: 'cyan',
  },
};

export function getDivisionLabel(
  division: string,
  customEnvelopes: { id: string; name: string }[] = []
): string {
  switch (division) {
    case 'hogar':
      return 'Gastos del Hogar';
    case 'deudas':
      return 'Deudas';
    case 'manutenciones':
      return 'Manutenciones';
    case 'inversiones':
      return 'Inversiones';
    case 'bolsillo':
      return 'Dinero Libre';
    case 'general':
      return 'Saldo Total';
    default: {
      const found = customEnvelopes.find((c) => c.id === division);
      return found ? found.name : division;
    }
  }
}

export function getDivisionColorClass(division: string): string {
  switch (division) {
    case 'hogar':
      return 'div-amber';
    case 'deudas':
      return 'div-magenta';
    case 'manutenciones':
      return 'div-orange';
    case 'inversiones':
      return 'div-violet';
    case 'bolsillo':
      return 'div-emerald';
    case 'general':
    default:
      return 'div-cyan';
  }
}

async function exportFile(filename: string, content: string, mimeType: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const saved = await Filesystem.writeFile({
      path: filename,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
      data: content,
    });
    await Share.share({
      title: filename,
      text: 'Archivo de Neon Kakeibo',
      files: [saved.uri],
      dialogTitle: 'Compartir o guardar archivo',
    });
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function exportDatabaseAsJson(
  db: AppDatabase
): Promise<{ cancelled: boolean; savedToPhone: boolean }> {
  const filename = `libreta-kakeibo-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  const content = JSON.stringify(db, null, 2);

  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    const result = await AndroidBackupExporter.saveJson({ fileName: filename, content });
    return { cancelled: result.cancelled, savedToPhone: true };
  }

  await exportFile(filename, content, 'application/json');
  return { cancelled: false, savedToPhone: false };
}

export async function exportAllEntriesAsCsv(db: AppDatabase): Promise<void> {
  const rows: string[][] = [
    [
      'Moneda',
      'Mes',
      'Fecha',
      'Tipo',
      'Via de Pago',
      'Concepto',
      'Division',
      'Inversion',
      'Pilar Kakeibo',
      'Monto',
      'Comision Traspaso',
      'Nota',
    ],
  ];

  const workspaces = Object.values(db.currencyWorkspaces || {});
  for (const ws of workspaces) {
    const invMap = new Map(ws.investments.map((i) => [i.id, i.name]));
    const sortedMonths = Object.keys(ws.months).sort();

    for (const mk of sortedMonths) {
      const m = ws.months[mk];
      for (const e of m.entries) {
        const signed =
          e.type === 'channel_transfer'
            ? e.amount
            : e.type === 'income' || e.type === 'adjustment_up'
            ? e.amount
            : -e.amount;

        rows.push([
          ws.currencyCode,
          mk,
          e.date,
          e.type,
          e.type === 'channel_transfer'
            ? e.transferDirection === 'cash_to_transf'
              ? 'Efectivo -> Transferencia'
              : 'Transferencia -> Efectivo'
            : getPaymentMethodLabel(e.paymentMethod),
          e.concept,
          getDivisionLabel(e.division, m.allocations.customEnvelopes),
          e.investmentId ? invMap.get(e.investmentId) || '' : '',
          KAKEIBO_PILLARS[e.pillar]?.label || e.pillar,
          signed.toFixed(2),
          e.transferFee ? e.transferFee.toFixed(2) : '0.00',
          e.note || '',
        ]);
      }
    }
  }

  const csvContent = rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const filename = `libreta-kakeibo-movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
  await exportFile(filename, '\uFEFF' + csvContent, 'text/csv;charset=utf-8;');
}
