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
  CreditCard,
  HandCoins,
  History,
  Layers,
  Palette,
  PieChart,
  PiggyBank,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Target,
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
    message: 'Vamos a dar un paseo. Te mostraré qué hace cada zona y los botones importantes. Solo miraremos: este paseo no cambia tu dinero.',
    example: 'Pulsa «Siguiente» para encender la linterna y ver cada parte.',
  },
  {
    section: 'TUS SALDOS',
    tab: 'ledger',
    target: 'balances',
    icon: Wallet,
    title: 'Tus tres cajitas de dinero',
    message: 'Aquí ves cuánto tienes en Efectivo, cuánto en Transferencia y el Total. Toca un saldo fuera del paseo para cuadrarlo con tu dinero real.',
    example: 'Si tienes 20 en efectivo y 30 en transferencia, el total es 50.',
  },
  {
    section: 'EL CALENDARIO',
    tab: 'ledger',
    target: 'month-picker',
    icon: CalendarDays,
    title: 'Elige qué mes quieres mirar',
    message: 'Las flechas cambian de mes. El botón del calendario abre el selector de meses, años y días.',
    example: 'Si quieres revisar abril, busca abril en el calendario. Tus apuntes de diciembre no se borran.',
  },
  {
    section: 'LA MONEDA',
    target: 'active-currency',
    icon: Coins,
    title: 'Una moneda por cada libreta',
    message: 'La etiqueta muestra la moneda que estás usando ahora. CUP, USD y las demás monedas guardan sus saldos por separado.',
    example: 'Un gasto de 5 USD no resta 5 CUP: son libretas diferentes.',
  },
  {
    section: 'LOS COLORES',
    target: 'theme-picker',
    icon: Palette,
    title: 'Cambia el aspecto si quieres',
    message: 'El botón de la paleta permite escoger otro tema de colores. Solo cambia cómo se ve la aplicación.',
    example: 'Cambiar el color no cambia tus gastos ni tus saldos.',
  },
  {
    section: 'EL MAPA',
    target: 'sidebar-navigation',
    openNavigation: true,
    icon: Layers,
    title: 'Este menú lleva a cada habitación',
    message: 'Cada opción abre una parte: Libro Diario, Presupuesto, Deudas, Inversiones, Metas, Informes, Cambio de Divisas e Historial.',
    example: 'Piensa en cada opción como una habitación distinta de la misma casa.',
  },
  {
    section: 'PREPARAR LA LIBRETA',
    target: 'salary-settings-button',
    openNavigation: true,
    icon: Settings,
    title: 'Aquí se prepara tu libreta',
    message: '«Salario y Ajustes» sirve para poner el nombre, las monedas que usas y tu salario habitual.',
    example: 'Puedes mirar el botón ahora; todavía no vamos a guardar nada.',
  },
  {
    section: 'Nombre de la libreta',
    target: 'salary-settings-form',
    openNavigation: true,
    openModal: true,
    icon: BookOpen,
    title: 'Ponle un nombre fácil de reconocer',
    message: 'Esta casilla cambia el nombre que aparece en el menú. Puedes usar tu nombre o una frase como «Gastos de casa».',
    example: 'Cambiar el nombre no cambia tus apuntes ni saldos.',
  },
  {
    section: 'Monedas que usas',
    target: 'salary-settings-currencies',
    openNavigation: true,
    openModal: true,
    icon: Coins,
    title: 'Activa solo las monedas que necesitas',
    message: 'Los botones con ✓ están activos y aparecen en el menú. Los botones con + agregan una moneda. Aquí solo configuramos la lista; todavía no se guarda.',
    example: 'Si manejas CUP y USD, puedes activar esas dos y dejar las demás apagadas.',
  },
  {
    section: 'Salario mensual',
    target: 'salary-settings-salary',
    openNavigation: true,
    openModal: true,
    icon: Banknote,
    title: 'Separa billetes y transferencias',
    message: 'Elige arriba la moneda y escribe cuánto recibes en Efectivo y cuánto por Transferencia. El total se calcula solo.',
    example: 'Si recibes 100 en efectivo y 50 en transferencia, el total será 150.',
  },
  {
    section: 'Opciones del salario',
    target: 'salary-settings-options',
    openNavigation: true,
    openModal: true,
    icon: SlidersHorizontal,
    title: 'Dos interruptores opcionales',
    message: 'El primero indica si tienes pagos de manutención en esa moneda. El segundo decide si este salario se aplica al mes que aparece en pantalla.',
    example: 'Déjalos como están si no estás seguro; podrás volver a cambiarlos.',
  },
  {
    section: 'Guardar los ajustes',
    target: 'salary-settings-actions',
    openNavigation: true,
    openModal: true,
    icon: Check,
    title: 'Guardar aplica; Cancelar descarta',
    message: '«Guardar» conserva los cambios para la moneda seleccionada. «Cancelar» cierra la ventana sin guardarlos. Durante el paseo no pulses ninguno.',
    example: 'Tus datos se quedan igual mientras sigues aprendiendo.',
  },
  {
    section: 'LIBRO DIARIO',
    tab: 'ledger',
    target: 'ledger-entry-kind',
    icon: BookOpen,
    title: 'Primero: ¿el dinero entra o sale?',
    message: '«Gasto» resta dinero; «Ingreso» suma dinero. «Pasar Efectivo ⇄ Transf.» mueve el mismo dinero entre canales.',
    example: 'Comprar pan es un gasto. Recibir salario es un ingreso.',
  },
  {
    section: 'CÓMO PAGASTE',
    tab: 'ledger',
    target: 'ledger-payment-kind',
    icon: Banknote,
    title: 'Elige de qué cajita salió',
    message: 'Marca Efectivo, Transferencia o Mixto. Mixto sirve cuando una compra se pagó usando las dos formas.',
    example: 'Una compra de 10: 4 en efectivo y 6 por transferencia.',
  },
  {
    section: 'CUADRAR Y PAGOS FIJOS',
    tab: 'ledger',
    target: 'ledger-balance-adjust',
    icon: SlidersHorizontal,
    title: 'Este botón arregla una diferencia',
    message: '«Cuadrar Saldo» sirve si la libreta y el dinero que tienes no coinciden. Justo debajo está Pagos Fijos para preparar cuentas que se repiten.',
    example: 'Si pagas internet todos los meses, puedes guardarlo como pago fijo y anotarlo con menos pasos.',
  },
  {
    section: 'Pagos fijos del mes',
    tab: 'ledger',
    target: 'fixed-bills-toggle',
    icon: CalendarCheck,
    title: 'Una cuenta que se repite',
    message: '«Pagos Fijos» guarda cuentas como electricidad, alquiler o internet para que no tengas que volver a escribirlas cada mes. El botón «Ver / Configurar» abre esa sección.',
    example: 'Un pago fijo es una plantilla: solo se registra como gasto cuando pulsas «Pagar».',
  },
  {
    section: 'Preparar un pago fijo',
    tab: 'ledger',
    target: 'fixed-bills-add',
    clickTarget: 'fixed-bills-toggle',
    formGroup: 'fixed-bills',
    icon: CalendarCheck,
    title: 'Anota sus datos habituales',
    message: '«Agregar pago fijo recurrente» permite guardar el nombre, el monto aproximado, la forma de pago y, si quieres, el día del mes. No se cobra automáticamente.',
    example: 'Puedes poner «Internet», 30, Transferencia y día 10.',
  },
  {
    section: 'Marcar el pago',
    tab: 'ledger',
    target: 'fixed-bills-pay',
    fallbackTarget: 'fixed-bills-toggle',
    clickTarget: 'fixed-bills-toggle',
    formGroup: 'fixed-bills',
    icon: Check,
    title: 'El botón «Pagar» sí anota el gasto',
    message: 'Antes de pagar puedes ajustar el monto de este mes. «Aplicar pendientes» registra de una vez varias cuentas; el botón de papelera quita una plantilla, no el dinero del pasado.',
    example: 'Si el recibo llegó por 32 en vez de 30, cambia el monto y luego pulsa «Pagar».',
  },
  {
    section: 'ATAJOS',
    tab: 'ledger',
    target: 'ledger-quick-presets',
    icon: Sparkles,
    title: 'Tus fichas son botones de acceso rápido',
    message: 'Guarda aquí compras que repites mucho. «Nueva ficha» crea un atajo; al tocarlo, rellena el concepto y el monto por ti.',
    example: 'Una ficha llamada «Pasaje» te evita escribir «Pasaje» cada vez.',
  },
  {
    section: 'ANOTAR UN MOVIMIENTO',
    tab: 'ledger',
    target: 'ledger-entry-form',
    icon: BookOpen,
    title: 'Completa las casillas de la compra',
    message: 'Escribe qué pasó, cuánto fue, en qué apartado va y qué día ocurrió. Si es un gasto del hogar, también puedes escoger su categoría.',
    example: '«Mercado», 25, Hogar, Efectivo, hoy.',
  },
  {
    section: 'GUARDAR',
    tab: 'ledger',
    target: 'ledger-save-entry',
    icon: Check,
    title: 'Este botón anota el movimiento',
    message: '«Anotar» guarda un gasto; «Sumar» guarda un ingreso. Después de usarlo, la libreta actualiza el saldo.',
    example: 'Durante este paseo no lo pulses: solo estamos aprendiendo dónde está.',
  },
  {
    section: 'VER LO QUE ANOTASTE',
    tab: 'ledger',
    target: 'ledger-history',
    icon: History,
    title: 'Aquí queda la lista del mes',
    message: 'El Libro Diario muestra tus movimientos. Puedes buscar, filtrar y revisar los detalles para encontrar un apunte.',
    example: 'Si olvidaste cuánto costó algo, busca su nombre en la lista.',
  },
  {
    section: 'PRESUPUESTO',
    tab: 'envelopes',
    target: 'budget-rule',
    icon: Compass,
    title: 'El presupuesto es un plan',
    message: 'Esta brújula reparte el dinero en grupos: necesidades, gustos y futuro. Los botones permiten cambiar el plan; puedes dejarlo como está.',
    example: 'Es como separar monedas en frascos antes de empezar el mes.',
  },
  {
    section: 'PLAN DEL MES',
    tab: 'envelopes',
    target: 'budget-plan',
    icon: Wallet,
    title: 'Primero mira cuánto tienes',
    message: 'Aquí aparecen los salarios y el saldo que viene del mes anterior. Abajo puedes repartir el dinero y guardar el plan.',
    example: 'Un plan dice cuánto quieres gastar; el Libro Diario cuenta lo que gastaste de verdad.',
  },
  {
    section: 'Guardar el plan',
    tab: 'envelopes',
    target: 'budget-save',
    icon: Check,
    title: 'El botón verde guarda tu reparto',
    message: 'Cuando cambias salarios o montos, la aplicación marca el plan como pendiente. Pulsa «Guardar Cambios de División» para conservarlo; el dinero no se mueve por cambiar el plan.',
    example: 'Primero reparte; cuando estés conforme, guarda. Puedes revisar el resultado después.',
  },
  {
    section: 'LOS SOBRES',
    tab: 'envelopes',
    target: 'budget-envelopes',
    fallbackTarget: 'budget-plan',
    icon: Layers,
    title: 'Cada sobre tiene un trabajo',
    message: 'Hogar, Deudas, Inversiones y otros apartados te ayudan a organizar el dinero. Puedes cambiar los montos y guardar cuando estés listo.',
    example: 'El sobre Hogar puede tener subcategorías como comida o electricidad.',
  },
  {
    section: 'DEUDAS Y PRÉSTAMOS',
    tab: 'debts',
    target: 'debts-toolbar',
    icon: CreditCard,
    title: 'Separa lo que debes de lo que te deben',
    message: 'Las pestañas muestran deudas por pagar, dinero por cobrar y cuentas saldadas. «Nueva Cuenta» abre un formulario.',
    example: 'Así no confundes un préstamo que diste con una deuda que tienes.',
  },
  {
    section: 'CREAR UNA CUENTA',
    tab: 'debts',
    target: 'debts-create-form',
    clickTarget: 'debts-create-button',
    formGroup: 'debts-create',
    icon: HandCoins,
    title: 'El formulario pide los datos',
    message: 'Escribe el nombre, la cantidad y cuándo esperas pagar o cobrar. Después puedes usar «Registrar Abono» para apuntar cada pago.',
    example: 'Cada abono baja lo que falta; no tienes que calcularlo en la cabeza.',
  },
  {
    section: 'PAGOS DE DEUDA',
    tab: 'debts',
    target: 'debts-payment-button',
    fallbackTarget: 'debts-list',
    icon: Check,
    title: 'Un abono es una parte pagada',
    message: 'En cada cuenta puedes registrar un abono, un cobro o ver opciones e historial. Si aún no tienes cuentas, verás aquí un mensaje de ayuda.',
    example: 'Debías 20 y pagaste 5: ahora faltan 15.',
  },
  {
    section: 'INVERSIONES',
    tab: 'investments',
    target: 'investments-toolbar',
    icon: TrendingUp,
    title: 'Aquí viven tus inversiones',
    message: 'Los botones separan compra-venta de productos y ahorro o capital. «Nueva Inversión» abre las casillas para crear una.',
    example: 'Puedes usarlo para seguir mercancía o un fondo que guardas.',
  },
  {
    section: 'Elegir tipo de inversión',
    tab: 'investments',
    target: 'investment-mode',
    icon: Layers,
    title: 'Hay dos formas de registrar una inversión',
    message: '«Compra-Venta de Productos» sigue lotes, cantidades, costos y ventas. «Ahorro / Capital General» sirve para una reserva o inversión sin inventario.',
    example: 'Un lote de audífonos usa Compra-Venta; un fondo guardado usa Ahorro / Capital.',
  },
  {
    section: 'CREAR UNA INVERSIÓN',
    tab: 'investments',
    target: 'investment-product-details',
    formGroup: 'investment-create',
    clickTarget: 'investments-create-button',
    fallbackTarget: 'investments-create-form',
    icon: ShoppingBag,
    title: 'Ponle nombre a lo que vas a seguir',
    message: 'En Compra-Venta escribe el producto, la moneda y la unidad. Si eliges Ahorro / Capital, el formulario cambia para esa clase de inversión.',
    example: 'Puedes llamar un lote «Audífonos» y marcar que compras unidades.',
  },
  {
    section: 'COSTO Y PRECIO',
    tab: 'investments',
    target: 'investment-product-costs',
    formGroup: 'investment-create',
    icon: Coins,
    title: 'Cuenta cuánto compraste y cuánto costó',
    message: 'Cantidad, costo y gastos extra calculan cuánto te costó el lote. El precio de venta sirve para estimar si ganas o pierdes.',
    example: 'Si compras 2 cosas a 5 cada una, el costo empieza en 10, más el envío.',
  },
  {
    section: 'Poner precio de venta',
    tab: 'investments',
    target: 'investment-sale-prices',
    formGroup: 'investment-create',
    icon: Coins,
    title: 'Calcula el precio y la posible ganancia',
    message: 'Añade el precio por unidad en una o más monedas. Puedes poner un precio diferente para Transferencia; la vista previa estima ganancia y cuántas unidades necesitas vender para recuperar el costo.',
    example: 'Si cada unidad costó 5 y la vendes a 8, la diferencia estimada es 3 antes de otros ajustes.',
  },
  {
    section: 'Riesgo y notas opcionales',
    tab: 'investments',
    target: 'investment-advanced-options',
    clickTarget: 'investment-advanced-toggle',
    formGroup: 'investment-create',
    icon: SlidersHorizontal,
    title: 'Estos controles son opcionales',
    message: 'Puedes indicar riesgo, facilidad para recuperar el dinero, ganancia esperada, pérdida máxima y notas. La opción de descontar la compra del Libro Diario registra ese gasto al guardar.',
    example: 'Si no necesitas esos detalles, puedes dejar los valores iniciales.',
  },
  {
    section: 'GUARDAR INVERSIÓN',
    tab: 'investments',
    target: 'investments-save',
    formGroup: 'investment-create',
    fallbackTarget: 'investments-list',
    icon: Check,
    title: 'Guarda cuando termines de revisar',
    message: '«Guardar Inversión» crea el registro. Luego verás su tarjeta con el avance y los botones para anotar cobros o cambios.',
    example: 'No guardaremos una inversión durante el paseo.',
  },
  {
    section: 'METAS DE AHORRO',
    tab: 'goals',
    target: 'goals-toolbar',
    icon: PiggyBank,
    title: 'Una alcancía para cada sueño',
    message: '«Nueva Alcancía» crea una meta. Las pestañas separan las que siguen en curso de las que ya completaste.',
    example: 'Puedes crear una meta para una bicicleta o para emergencias.',
  },
  {
    section: 'CREAR UNA META',
    tab: 'goals',
    target: 'goals-create-form',
    clickTarget: 'goals-create-button',
    formGroup: 'goals-create',
    icon: Target,
    title: 'Pon el nombre y el objetivo',
    message: 'Escribe para qué ahorras y cuánto necesitas. La aplicación te muestra cuánto falta y puedes añadir dinero poco a poco.',
    example: 'Meta: 100 para un viaje. Si guardas 10, faltan 90.',
  },
  {
    section: 'ALIMENTAR LA ALCANCÍA',
    tab: 'goals',
    target: 'goals-deposit-button',
    fallbackTarget: 'goals-list',
    icon: Award,
    title: '«Guardar Dinero» suma a tu meta',
    message: 'En una meta activa puedes añadir dinero o retirar una parte. La barra de colores enseña qué tan cerca estás.',
    example: 'Cada vez que ahorres 5, anota esos 5 para ver crecer la barra.',
  },
  {
    section: 'INFORMES',
    tab: 'reports',
    target: 'reports-controls',
    icon: PieChart,
    title: 'Los informes convierten apuntes en dibujos',
    message: 'Elige un mes o todo el historial y filtra por canal. «Imprimir / Guardar PDF» crea una copia del informe.',
    example: 'El gráfico ayuda a ver qué apartado usó más dinero.',
  },
  {
    section: 'Resumen del mes',
    tab: 'reports',
    target: 'reports-summary',
    icon: TrendingUp,
    title: 'Primero mira las cifras importantes',
    message: 'Estas tarjetas resumen inversiones, metas de ahorro, deudas y pagos fijos. Sirven como una mirada rápida antes de entrar en los gráficos.',
    example: 'Si aparece una deuda vencida, puedes ir a «Deudas y Préstamos» para revisar su cuenta.',
  },
  {
    section: 'LEER LOS GRÁFICOS',
    tab: 'reports',
    target: 'reports-charts',
    icon: PieChart,
    title: 'Cada color cuenta una parte',
    message: 'El anillo y los gráficos muestran cómo se repartieron tus gastos. Si aún no anotaste nada, verás un mensaje en vez del dibujo.',
    example: 'Un sector más grande significa que esa parte tuvo más gastos.',
  },
  {
    section: 'CAMBIO DE DIVISAS',
    tab: 'exchange',
    target: 'exchange-rates',
    icon: Coins,
    title: 'Aquí escribes la tasa que conoces',
    message: 'La pizarra guarda cuánto vale una moneda frente a otra. «Agregar a pizarra» añade una moneda; «Fijar Tasa» guarda el número.',
    example: 'Si 1 USD vale 300 CUP, escribe 300 en la casilla de USD.',
  },
  {
    section: 'CALCULADORA',
    tab: 'exchange',
    target: 'exchange-calculator',
    icon: Calculator,
    title: 'La calculadora ayuda a cambiar',
    message: 'Escribe cuánto entregas, de qué moneda y qué moneda recibes. «Invertir Monedas» cambia el sentido; el botón final registra el cambio si tú lo confirmas.',
    example: 'Sirve para saber cuánto recibes usando la tasa que guardaste.',
  },
  {
    section: 'COMPARAR PRECIOS',
    tab: 'exchange',
    target: 'exchange-comparator',
    icon: Scale,
    title: 'Compara antes de pagar',
    message: 'Pon el precio en CUP y el precio en otra moneda. Los botones de Efectivo y Transferencia eligen qué tasa usar.',
    example: 'La aplicación te dice cuál de los dos precios cuesta menos.',
  },
  {
    section: 'CAMBIOS ANTERIORES',
    tab: 'exchange',
    target: 'exchange-history',
    icon: History,
    title: 'Aquí queda la bitácora del cambio',
    message: 'La lista conserva las tasas y conversiones que guardaste, para que puedas revisar cuándo cambió un valor.',
    example: 'Es como un cuaderno dentro del cuaderno.',
  },
  {
    section: 'BUSCAR',
    tab: 'history',
    target: 'history-search',
    icon: Search,
    title: 'El buscador revisa muchos meses',
    message: 'Escribe una palabra y escoge la moneda para encontrar gastos o ingresos antiguos. También puedes abrir el mes donde ocurrió.',
    example: 'Busca «electricidad» para encontrar recibos anteriores.',
  },
  {
    section: 'Guardado continuo',
    tab: 'history',
    target: 'history-continuity',
    icon: ShieldCheck,
    title: 'Tus apuntes se guardan en este dispositivo',
    message: 'Este panel muestra desde cuándo usas la libreta y cuándo se guardó por última vez. El guardado es automático; aun así, conviene tener una copia aparte.',
    example: 'Si cambias de teléfono, una copia de seguridad ayuda a llevar tus datos contigo.',
  },
  {
    section: 'COPIAS DE SEGURIDAD',
    tab: 'history',
    target: 'history-backups',
    icon: ShieldCheck,
    title: 'Guarda una copia para estar tranquilo',
    message: '«Respaldo JSON» guarda una copia que puedes restaurar. «Exportar CSV» crea una tabla; «Importar Respaldo» carga un archivo guardado.',
    example: 'Guarda la copia en un lugar seguro fuera del teléfono.',
  },
  {
    section: '¡TERMINAMOS!',
    tab: 'ledger',
    target: 'app-header',
    icon: Check,
    title: 'Ya conoces el recorrido',
    message: 'Puedes volver a este paseo desde «Tutorial de inicio» cuando quieras. Empieza anotando un movimiento sencillo y explora los demás botones poco a poco.',
    example: 'El paseo termina aquí. Tus datos no se tocaron.',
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
