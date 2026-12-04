import React, { CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  Award,
  Banknote,
  BookOpen,
  Calculator,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Compass,
  HandCoins,
  History,
  Layers,
  Palette,
  PieChart,
  PiggyBank,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';

export type GuideTab =
  | 'ledger'
  | 'envelopes'
  | 'debts'
  | 'investments'
  | 'goals'
  | 'reports'
  | 'exchange'
  | 'history';

interface WelcomeGuideProps {
  isOpen: boolean;
  activeTab: GuideTab;
  onNavigateTab: (tab: GuideTab) => void;
  onOpenNavigation: () => void;
  onCloseNavigation: () => void;
  onOpenSalarySettings: () => void;
  onCloseSalarySettings: () => void;
  onDismiss: () => void;
}

interface GuideStep {
  section: string;
  tab?: GuideTab;
  target: string;
  fallbackTarget?: string;
  clickTarget?: string;
  formGroup?: string;
  openNavigation?: boolean;
  openModal?: boolean;
  icon: LucideIcon;
  title: string;
  message: string;
  example: string;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    section: 'EMPEZAMOS',
    tab: 'ledger',
    target: 'app-header',
    icon: Compass,
    title: '¡Hola! Esta es tu libreta',
    message: 'Te mostraré las zonas principales. El paseo es solo de lectura: no guarda movimientos ni cambia tus saldos.',
    example: 'Avanza con «Siguiente»; puedes salir y volver a abrir el tutorial cuando quieras.',
  },
  {
    section: 'SALDOS',
    tab: 'ledger',
    target: 'balances',
    icon: Wallet,
    title: 'Efectivo, Transferencia y Total',
    message: 'Efectivo y Transferencia son saldos separados; Total es su suma.',
    example: '20 en efectivo y 30 por transferencia dan un total de 50.',
  },
  {
    section: 'MES Y MONEDA',
    tab: 'ledger',
    target: 'month-picker',
    fallbackTarget: 'active-currency',
    icon: CalendarDays,
    title: 'Elige el período y la moneda',
    message: 'Las flechas y el calendario cambian el mes, año o día que consultas. La etiqueta muestra la moneda activa: cada moneda mantiene sus propios movimientos y saldos.',
    example: 'Cambiar de mes no borra apuntes, y 5 USD no se restan de tu libreta en CUP.',
  },
  {
    section: 'APARIENCIA',
    target: 'theme-picker',
    icon: Palette,
    title: 'Cambia el tema visual',
    message: 'La paleta permite elegir otro aspecto. El tema solo cambia los colores, no tus datos.',
    example: 'Elige el tema que te resulte más cómodo para leer.',
  },
  {
    section: 'NAVEGACIÓN',
    target: 'sidebar-navigation',
    openNavigation: true,
    icon: Layers,
    title: 'El menú abre cada sección',
    message: 'Desde aquí cambias entre el Libro Diario, el presupuesto, los módulos y las herramientas. Durante el paseo iremos entrando en cada área.',
    example: 'No hace falta memorizar el menú; puedes volver a cualquier sección cuando quieras.',
  },
  {
    section: 'CONFIGURACIÓN',
    target: 'salary-settings-button',
    openNavigation: true,
    icon: Settings,
    title: 'Prepara tu libreta',
    message: 'En «Salario y Ajustes» defines el nombre, las monedas que usas y el salario. En las próximas paradas veremos el formulario.',
    example: 'Solo se conservan cambios cuando eliges «Guardar».',
  },
  {
    section: 'NOMBRE Y MONEDAS',
    target: 'salary-settings-form',
    fallbackTarget: 'salary-settings-currencies',
    openNavigation: true,
    openModal: true,
    icon: BookOpen,
    title: 'Identifica la libreta y activa tus monedas',
    message: 'Ponle un nombre fácil de reconocer. Activa solo las monedas que manejas; ✓ indica una moneda activa y + permite agregar otra.',
    example: 'Si usas CUP y USD, activa esas dos y deja las demás apagadas.',
  },
  {
    section: 'SALARIO Y OPCIONES',
    target: 'salary-settings-salary',
    fallbackTarget: 'salary-settings-options',
    openNavigation: true,
    openModal: true,
    icon: Banknote,
    title: 'Separa el salario y guarda los ajustes',
    message: 'Para la moneda activa, divide el salario entre Efectivo y Transferencia. Los interruptores indican si hay manutenciones y a qué mes se aplica; «Guardar» conserva los cambios y «Cancelar» los descarta.',
    example: '100 en efectivo y 50 por transferencia suman 150, sin mezclar los saldos.',
  },
  {
    section: 'MOVIMIENTOS Y PAGO',
    tab: 'ledger',
    target: 'ledger-entry-kind',
    icon: ArrowLeftRight,
    title: 'Indica qué pasó y cómo pagaste',
    message: 'Un Gasto resta, un Ingreso suma y un Traspaso mueve dinero entre Efectivo y Transferencia sin cambiar el total. Para gastos e ingresos, marca Efectivo, Transferencia o Mixto.',
    example: 'En una compra de 10 puedes poner 4 en efectivo y 6 por transferencia.',
  },
  {
    section: 'AJUSTAR SALDO',
    tab: 'ledger',
    target: 'ledger-balance-adjust',
    icon: SlidersHorizontal,
    title: 'Corrige una diferencia con «Cuadrar Saldo»',
    message: 'Úsalo si el saldo de la libreta no coincide con el dinero real. Es una corrección, no un movimiento de compra.',
    example: 'Después de cuadrar, el saldo de la libreta vuelve a coincidir con el que tienes.',
  },
  {
    section: 'PAGOS FIJOS',
    tab: 'ledger',
    target: 'fixed-bills-pay',
    fallbackTarget: 'fixed-bills-add',
    clickTarget: 'fixed-bills-toggle',
    formGroup: 'fixed-bills',
    icon: CalendarCheck,
    title: 'Configura y registra cuentas recurrentes',
    message: 'Agrega una plantilla con nombre, monto habitual, forma de pago y día opcional. No se cobra automáticamente: ajusta el monto del mes y pulsa «Pagar»; «Aplicar pendientes» registra varias cuentas.',
    example: 'Si Internet suele costar 30 y este mes llegó a 32, cambia el monto antes de pagarlo.',
  },
  {
    section: 'ATAJOS Y APUNTES',
    tab: 'ledger',
    target: 'ledger-quick-presets',
    fallbackTarget: 'ledger-entry-form',
    icon: Sparkles,
    title: 'Acelera y guarda tus movimientos',
    message: 'Las fichas frecuentes completan concepto, apartado, categoría y canal. También puedes escribir esos datos, el monto y la fecha; «Anotar» guarda un gasto y «Sumar» un ingreso.',
    example: 'Una ficha «Pasaje» ahorra escritura. Revisa los datos; el paseo no guardará el apunte.',
  },
  {
    section: 'HISTORIAL DEL MES',
    tab: 'ledger',
    target: 'ledger-history',
    icon: History,
    title: 'Revisa los movimientos del mes',
    message: 'El Libro Diario reúne tus apuntes. Puedes buscar, filtrar y abrir uno para consultar sus detalles.',
    example: 'Busca un concepto para recordar cuánto costó.',
  },
  {
    section: 'REGLA DE PRESUPUESTO',
    tab: 'envelopes',
    target: 'budget-rule',
    icon: Compass,
    title: 'La regla 50 / 30 / 20 es flexible',
    message: 'La brújula sugiere repartir entre necesidades, gustos y futuro. Puedes ajustar los porcentajes, el tratamiento de las deudas y si incluyes el saldo anterior.',
    example: 'Es una guía para organizarte, no una obligación.',
  },
  {
    section: 'SOBRES Y PLAN DEL MES',
    tab: 'envelopes',
    target: 'budget-plan',
    fallbackTarget: 'budget-envelopes',
    icon: Wallet,
    title: 'Reparte y guarda tu plan',
    message: 'Revisa el salario y el saldo anterior; el cierre puede arrastrarse automáticamente al mes siguiente. Reparte entre Hogar, Deudas, Inversiones, Bolsillo y otros sobres; «Guardar Cambios de División» conserva el plan, no registra gastos.',
    example: 'El sobre Hogar puede incluir comida, transporte y servicios.',
  },
  {
    section: 'CREAR UNA DEUDA',
    tab: 'debts',
    target: 'debts-create-form',
    clickTarget: 'debts-create-button',
    formGroup: 'debts-create',
    icon: HandCoins,
    title: 'Anota lo que debes o te deben',
    message: 'Las pestañas separan cuentas por pagar, por cobrar y saldadas. En «Nueva Cuenta» registra el nombre, monto y fecha prevista.',
    example: 'Si prestaste 20, anota el acuerdo y registra cada devolución como abono.',
  },
  {
    section: 'ABONOS',
    tab: 'debts',
    target: 'debts-payment-button',
    fallbackTarget: 'debts-list',
    icon: Check,
    title: 'Registra pagos parciales y revisa el saldo',
    message: 'Cada abono actualiza lo pendiente y queda en el historial. Si configuraste intereses, puedes distinguir lo que reduce capital de lo que cubre intereses.',
    example: 'De una deuda de 20, un abono de 5 deja 15 pendientes.',
  },
  {
    section: 'TIPO Y COSTO DE INVERSIÓN',
    tab: 'investments',
    target: 'investment-mode',
    clickTarget: 'investments-create-button',
    formGroup: 'investment-create',
    icon: TrendingUp,
    title: 'Elige el tipo y registra el costo',
    message: 'Compra-Venta sigue productos: indica nombre, moneda, unidad, cantidad, costo y gastos extra. Ahorro / Capital registra una reserva sin inventario.',
    example: 'Dos unidades a 5 más 2 de envío cuestan 12 en total.',
  },
  {
    section: 'VENTA Y GANANCIA',
    tab: 'investments',
    target: 'investment-sale-prices',
    fallbackTarget: 'investment-advanced-toggle',
    formGroup: 'investment-create',
    icon: Coins,
    title: 'Estima el precio de venta',
    message: 'Define el precio por unidad y moneda: la vista previa calcula la ganancia y cuántas unidades necesitas vender para recuperar el costo.',
    example: 'Si una unidad cuesta 5 y se vende a 8, la diferencia estimada es 3.',
  },
  {
    section: 'OPCIONES Y GUARDADO',
    tab: 'investments',
    target: 'investment-advanced-options',
    clickTarget: 'investment-advanced-toggle',
    formGroup: 'investment-create',
    icon: SlidersHorizontal,
    title: 'Completa los detalles solo si los necesitas',
    message: 'Riesgo, liquidez, ganancia esperada, tope de pérdida y notas son opcionales. Decide si anotar la compra como gasto en el Libro Diario. «Guardar Inversión» crea la tarjeta para registrar ventas, reabastecimientos, mermas o aportes y retiros de capital.',
    example: 'Revisa los datos antes de guardar; no es necesario completar el formulario durante el paseo.',
  },
  {
    section: 'METAS',
    tab: 'goals',
    target: 'goals-create-form',
    clickTarget: 'goals-create-button',
    formGroup: 'goals-create',
    icon: PiggyBank,
    title: 'Crea una meta de ahorro',
    message: 'Indica nombre y monto; la fecha es opcional y la app sugiere un ritmo mensual. Puedes descontar el ahorro inicial del Libro Diario; las pestañas separan metas activas y completadas.',
    example: 'Una meta puede ser reunir 100 para un viaje.',
  },
  {
    section: 'APORTES A LA META',
    tab: 'goals',
    target: 'goals-deposit-button',
    fallbackTarget: 'goals-list',
    icon: Award,
    title: 'Suma o retira dinero de una meta',
    message: 'Cada aporte o retiro actualiza el progreso de la alcancía; la barra muestra cuánto falta para llegar al objetivo.',
    example: 'Si ahorras 10 de una meta de 100, faltan 90.',
  },
  {
    section: 'INFORMES',
    tab: 'reports',
    target: 'reports-controls',
    icon: PieChart,
    title: 'Filtra, explora y exporta un informe',
    message: 'Elige un mes o todo el historial y filtra por canal. Las tarjetas resumen tus módulos y los gráficos comparan gastos y tendencias; puedes imprimir o guardar como PDF.',
    example: 'Revisa solo compras en efectivo y compara sus categorías.',
  },
  {
    section: 'TASAS DE CAMBIO',
    tab: 'exchange',
    target: 'exchange-rates',
    icon: Coins,
    title: 'Fija las tasas que usas',
    message: 'Introduce la tasa manualmente y pulsa «Fijar Tasa». Si Efectivo y Transferencia tienen valores distintos, activa la doble tasa; agrega monedas habilitadas a la pizarra. La bitácora local conserva tasas y cambios registrados.',
    example: 'Si 1 USD vale 300 CUP, registra 300 para USD.',
  },
  {
    section: 'CONVERTIR Y COMPARAR',
    tab: 'exchange',
    target: 'exchange-calculator',
    fallbackTarget: 'exchange-comparator',
    icon: Calculator,
    title: 'Convierte o compara antes de pagar',
    message: 'La calculadora convierte entre monedas; invertirlas cambia la dirección. Confirma solo si realizas un cambio real. El comparador enfrenta precios en CUP y divisa según la tasa de Efectivo o Transferencia.',
    example: 'Compara ambos precios para ver cuál forma de pago te conviene.',
  },
  {
    section: 'HISTORIAL Y RESPALDOS',
    tab: 'history',
    target: 'history-backups',
    fallbackTarget: 'history-search',
    icon: ShieldCheck,
    title: 'Busca tus apuntes y protege tus datos',
    message: 'Busca por concepto y moneda entre meses; el resultado abre el período correspondiente. La aplicación guarda en este dispositivo: exporta JSON para restaurar una copia o CSV como tabla, e importa un respaldo al cambiar de equipo.',
    example: 'Guarda una copia fuera del teléfono o la computadora.',
  },
  {
    section: '¡TERMINAMOS!',
    tab: 'ledger',
    target: 'app-header',
    icon: Check,
    title: 'Ya conoces el recorrido',
    message: 'Puedes volver a abrir el paseo desde «Tutorial de inicio». Empieza con un apunte sencillo y explora los demás módulos cuando los necesites.',
    example: 'Avanza con «Terminar paseo» para volver a la libreta.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const findTourElement = (id?: string): HTMLElement | null => {
  if (!id) return null;
  const elements = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
  for (const element of elements) {
    if (element.getClientRects().length === 0) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return element;
  }
  return null;
};

export const WelcomeGuide: React.FC<WelcomeGuideProps> = ({
  isOpen,
  activeTab,
  onNavigateTab,
  onOpenNavigation,
  onCloseNavigation,
  onOpenSalarySettings,
  onCloseSalarySettings,
  onDismiss,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [cardPosition, setCardPosition] = useState<CSSProperties>({});
  const cardRef = useRef<HTMLElement | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const autoOpenedControls = useRef<string[]>([]);

  const cleanupAutoOpenedControls = useCallback((target?: string) => {
    if (!target || !autoOpenedControls.current.includes(target)) return;
    findTourElement(target)?.click();
    autoOpenedControls.current = autoOpenedControls.current.filter((id) => id !== target);
  }, []);

  const cleanupAllAutoOpenedControls = useCallback(() => {
    [...autoOpenedControls.current].reverse().forEach(cleanupAutoOpenedControls);
  }, [cleanupAutoOpenedControls]);

  const step = GUIDE_STEPS[stepIndex];
  const StepIcon = step.icon;
  const isLastStep = stepIndex === GUIDE_STEPS.length - 1;

  const goToStep = useCallback(
    (requestedIndex: number) => {
      const nextIndex = Math.max(0, Math.min(GUIDE_STEPS.length - 1, requestedIndex));
      const currentStep = GUIDE_STEPS[stepIndex];
      const nextStep = GUIDE_STEPS[nextIndex];

      if (currentStep.formGroup && currentStep.formGroup !== nextStep.formGroup) {
        cleanupAllAutoOpenedControls();
      }
      if (currentStep.openModal && !nextStep.openModal) onCloseSalarySettings();
      if (!currentStep.openModal && nextStep.openModal) onOpenSalarySettings();
      if (currentStep.openNavigation && !nextStep.openNavigation) onCloseNavigation();

      setSpotlight(null);
      setStepIndex(nextIndex);
      if (nextStep.tab && nextStep.tab !== activeTab) onNavigateTab(nextStep.tab);
      if (nextStep.openNavigation) onOpenNavigation();
    },
    [
      activeTab,
      cleanupAllAutoOpenedControls,
      onCloseNavigation,
      onCloseSalarySettings,
      onNavigateTab,
      onOpenNavigation,
      onOpenSalarySettings,
      stepIndex,
    ]
  );

  const dismissGuide = useCallback(() => {
    cleanupAllAutoOpenedControls();
    onCloseSalarySettings();
    onCloseNavigation();
    setSpotlight(null);
    onDismiss();
  }, [cleanupAllAutoOpenedControls, onCloseNavigation, onCloseSalarySettings, onDismiss]);

  useEffect(() => {
    if (!isOpen) return;
    setStepIndex(0);
    setSpotlight(null);
    onCloseSalarySettings();
    onCloseNavigation();
  }, [isOpen, onCloseNavigation, onCloseSalarySettings]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let attempts = 0;
    let clickAttempted = false;
    let timer: number | undefined;

    const updateSpotlight = () => {
      const element = findTourElement(step.target) || findTourElement(step.fallbackTarget);
      if (!element || cancelled) return;
      const rect = element.getBoundingClientRect();
      const left = Math.max(0, Math.min(rect.left - 8, window.innerWidth - 24));
      const top = Math.max(0, Math.min(rect.top - 8, window.innerHeight - 24));
      const right = Math.max(left + 24, Math.min(window.innerWidth, rect.right + 8));
      const bottom = Math.max(top + 24, Math.min(window.innerHeight, rect.bottom + 8));
      setSpotlight({ top, left, width: right - left, height: bottom - top });
    };

    const locateTarget = () => {
      if (cancelled) return;
      const primaryTarget = findTourElement(step.target);

      const fallbackTarget = findTourElement(step.fallbackTarget);
      if (!primaryTarget && !fallbackTarget && step.clickTarget && !clickAttempted) {
        const opener = findTourElement(step.clickTarget);
        if (opener) {
          clickAttempted = true;
          if (!autoOpenedControls.current.includes(step.clickTarget)) {
            autoOpenedControls.current.push(step.clickTarget);
          }
          opener.click();
          timer = window.setTimeout(locateTarget, 140);
          return;
        }
      }

      const target = primaryTarget || fallbackTarget;
      if (!target && attempts < 24) {
        attempts += 1;
        timer = window.setTimeout(locateTarget, 100);
        return;
      }
      if (!target) {
        setSpotlight(null);
        return;
      }

      target.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      timer = window.setTimeout(updateSpotlight, 260);
    };

    const handleViewportChange = () => window.requestAnimationFrame(updateSpotlight);
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    timer = window.setTimeout(locateTarget, 80);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [activeTab, isOpen, step.fallbackTarget, step.target, step.clickTarget, stepIndex]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!isOpen || !card) return;

    const margin = 12;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const cardRect = card.getBoundingClientRect();
    let top = Math.max(margin, (viewportHeight - cardRect.height) / 2);
    let left = Math.max(margin, (viewportWidth - cardRect.width) / 2);

    if (spotlight) {
      const spaceAbove = Math.max(0, spotlight.top - margin);
      const spaceBelow = Math.max(
        0,
        viewportHeight - spotlight.top - spotlight.height - margin
      );
      const fitsAbove = spaceAbove >= cardRect.height;
      const fitsBelow = spaceBelow >= cardRect.height;

      if (fitsBelow && (!fitsAbove || spaceBelow >= spaceAbove)) {
        top = viewportHeight - margin - cardRect.height;
      } else if (fitsAbove) {
        top = margin;
      } else if (fitsBelow) {
        top = viewportHeight - margin - cardRect.height;
      } else {
        const spaceLeft = Math.max(0, spotlight.left - margin);
        const spaceRight = Math.max(
          0,
          viewportWidth - spotlight.left - spotlight.width - margin
        );
        if (spaceLeft >= cardRect.width || spaceRight >= cardRect.width) {
          left = spaceLeft >= spaceRight ? margin : viewportWidth - margin - cardRect.width;
          top = spotlight.top + (spotlight.height - cardRect.height) / 2;
        } else {
          top = spaceBelow >= spaceAbove
            ? viewportHeight - margin - cardRect.height
            : margin;
        }
      }
    }

    const nextPosition: CSSProperties = {
      top: Math.max(margin, Math.min(viewportHeight - cardRect.height - margin, top)),
      left: Math.max(margin, Math.min(viewportWidth - cardRect.width - margin, left)),
      transform: 'none',
    };
    setCardPosition((current) =>
      current.top === nextPosition.top && current.left === nextPosition.left
        ? current
        : nextPosition
    );
  }, [isOpen, spotlight, stepIndex]);

  useEffect(() => {
    if (isOpen) nextButtonRef.current?.focus({ preventScroll: true });
  }, [isOpen, stepIndex]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismissGuide();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToStep(stepIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToStep(stepIndex - 1);
      } else if (event.key === 'Tab') {
        const focusable = cardRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (!focusable?.length) {
          event.preventDefault();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const activeElement = document.activeElement;
        if (!cardRef.current?.contains(activeElement)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissGuide, goToStep, isOpen, stepIndex]);

  if (!isOpen) return null;

  const right = spotlight ? spotlight.left + spotlight.width : 0;
  const bottom = spotlight ? spotlight.top + spotlight.height : 0;
  const shadeStyles: CSSProperties[] = spotlight
    ? [
        { top: 0, left: 0, width: '100vw', height: spotlight.top },
        { top: spotlight.top, left: 0, width: spotlight.left, height: spotlight.height },
        {
          top: spotlight.top,
          left: right,
          width: Math.max(0, window.innerWidth - right),
          height: spotlight.height,
        },
        {
          top: bottom,
          left: 0,
          width: '100vw',
          height: Math.max(0, window.innerHeight - bottom),
        },
      ]
    : [{ top: 0, left: 0, width: '100vw', height: '100vh' }];

  return (
    <div className="welcome-guide-backdrop">
      {shadeStyles.map((style, index) => (
        <div key={index} className="welcome-guide-shade" style={style} aria-hidden="true" />
      ))}

      {spotlight && (
        <div
          className="welcome-guide-spotlight"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
          aria-hidden="true"
        />
      )}

      <section
        ref={cardRef}
        style={cardPosition}
        className="welcome-guide-card"
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-label="Paseo guiado por Neon Kakeibo"
        aria-labelledby="welcome-guide-title"
        aria-describedby="welcome-guide-description"
      >
        <button
          type="button"
          className="welcome-guide-close"
          onClick={dismissGuide}
          aria-label="Cerrar paseo guiado"
        >
          <X size={18} />
        </button>

        <div className="welcome-guide-brand">
          <span className="welcome-guide-icon"><StepIcon size={17} /></span>
          <span>UN PASO A LA VEZ</span>
          <span className="welcome-guide-duration">{GUIDE_STEPS.length} paradas</span>
        </div>

        <div className="welcome-guide-progress-row">
          <span>Parada {stepIndex + 1} de {GUIDE_STEPS.length}</span>
          <span>{step.section}</span>
        </div>
        <div
          className="welcome-guide-progress"
          role="progressbar"
          aria-label={`Parada ${stepIndex + 1} de ${GUIDE_STEPS.length}`}
          aria-valuemin={1}
          aria-valuemax={GUIDE_STEPS.length}
          aria-valuenow={stepIndex + 1}
        >
          {GUIDE_STEPS.map((item, index) => (
            <span
              key={`${item.section}-${index}`}
              className={`welcome-guide-progress-segment ${index <= stepIndex ? 'active' : ''}`}
            />
          ))}
        </div>

        <div className="welcome-guide-step-content" key={step.section} aria-live="polite">
          <div className="welcome-guide-eyebrow">PARADA {stepIndex + 1} · {step.section}</div>
          <h2 id="welcome-guide-title">{step.title}</h2>
          <p id="welcome-guide-description" className="welcome-guide-description">
            {step.message}
          </p>
          <div className="welcome-guide-example">
            <strong>Por ejemplo</strong>
            <span>{step.example}</span>
          </div>
        </div>

        <div className="welcome-guide-footer">
          <button type="button" className="welcome-guide-skip" onClick={dismissGuide}>
            Salir por ahora
          </button>
          <div className="welcome-guide-navigation">
            {stepIndex > 0 && (
              <button
                type="button"
                className="welcome-guide-back"
                onClick={() => goToStep(stepIndex - 1)}
              >
                <ChevronLeft size={16} /> Atrás
              </button>
            )}
            <button
              ref={nextButtonRef}
              type="button"
              className="btn btn-cyan welcome-guide-next"
              onClick={() => (isLastStep ? dismissGuide() : goToStep(stepIndex + 1))}
            >
              {isLastStep ? 'Terminar paseo' : 'Siguiente'}
              {!isLastStep && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
