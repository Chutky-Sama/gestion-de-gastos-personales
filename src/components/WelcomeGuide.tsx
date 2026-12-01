import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  History,
  Layers,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

interface WelcomeGuideProps {
  isOpen: boolean;
  onDismiss: () => void;
}

const GUIDE_STEPS = [
  {
    icon: Sparkles,
    eyebrow: 'PASO 1 · PRIMER RECORRIDO',
    title: 'Primero, ubícate en tu libreta',
    description:
      'La aplicación se organiza por libreta, moneda y mes. El encabezado muestra el período y los saldos disponibles; el menú lateral abre cada herramienta.',
    points: [
      'El mes activo es el período cuyos movimientos y presupuesto estás viendo. Puedes cambiarlo desde el selector del encabezado.',
      'La moneda activa aparece en el menú lateral. Cada moneda tiene sus propios ingresos, gastos y saldos.',
      'Libro Diario registra lo que ocurrió; Presupuesto planifica cómo quieres distribuir el dinero.',
    ],
    example:
      'Para un recorrido sencillo, comienza en el mes actual, revisa Libro Diario y después abre Presupuesto.',
    tip: 'No tienes que llenar todos los módulos hoy. Puedes empezar con salario, gastos y efectivo / transferencia.',
  },
  {
    icon: Settings,
    eyebrow: 'PASO 2 · PREPARACIÓN',
    title: 'Configura el nombre y el salario',
    description:
      'Abre “Salario y Ajustes” en la parte inferior del menú lateral —también puedes pulsar el nombre de tu libreta— para preparar la moneda y el ingreso habitual.',
    points: [
      'Ponle un nombre fácil de reconocer a tu libreta, por ejemplo “Gastos de casa”.',
      'Activa las monedas que realmente usas. Puedes habilitar otras más adelante.',
      'Divide tu salario mensual entre efectivo y transferencia. Si cambias de moneda en el formulario, estarás editando esa libreta.',
    ],
    example:
      'Si recibes 300 en efectivo y 200 por transferencia, anota cada parte en su campo: el total será 500, pero los canales seguirán separados.',
    tip: 'El salario es la base de tu plan mensual. Si un mes varía, puedes corregirlo desde Presupuesto sin cambiar tus movimientos ya anotados.',
  },
  {
    icon: Coins,
    eyebrow: 'PASO 3 · MES Y MONEDAS',
    title: 'Cambia de período o de moneda con cuidado',
    description:
      'Los meses y las monedas son espacios de trabajo independientes. Cambiar de vista no convierte ni mezcla automáticamente los importes.',
    points: [
      'Usa el selector del encabezado para abrir un mes anterior o futuro. Al abrir un mes nuevo, la aplicación lo prepara para esa moneda.',
      'Usa las fichas CUP, USD u otras del menú lateral para cambiar de libreta.',
      'En “Cambio de Divisas” puedes registrar tasas manuales y dejar constancia de una conversión real entre libretas.',
    ],
    example:
      'Un gasto de 10 USD afecta la libreta USD, no el saldo CUP. Para reflejar un cambio real entre monedas, registra la operación en Cambio de Divisas.',
    tip: 'Antes de anotar un movimiento, confirma en el encabezado que elegiste el mes y la moneda correctos.',
  },
  {
    icon: BookOpen,
    eyebrow: 'PASO 4 · LIBRO DIARIO',
    title: 'Registra cada ingreso o gasto',
    description:
      'En “Libro Diario” anota los movimientos cuando ocurren. Así el saldo de cada canal refleja lo que has registrado, en lugar de depender de cálculos de memoria al final del mes.',
    points: [
      'Elige “Gasto (-)” o “Ingreso (+)”, escribe el concepto y el importe, y confirma la fecha.',
      'Selecciona el canal de pago y la división que mejor describe el movimiento: Hogar, Deudas, Inversiones, Bolsillo o General.',
      'Revisa el registro en la lista del diario. Si te equivocaste, puedes editarlo o eliminarlo.',
    ],
    example:
      'Para una compra de alimentos de 25 en efectivo, registra un gasto de 25, elige Efectivo y clasifícalo en Hogar.',
    tip: 'Usa conceptos concretos —por ejemplo “mercado semanal”— para encontrar y entender los gastos después.',
  },
  {
    icon: ArrowLeftRight,
    eyebrow: 'PASO 5 · EFECTIVO Y TRANSFERENCIA',
    title: 'Mantén claros los dos canales',
    description:
      'Neon Kakeibo calcula el efectivo y la transferencia por separado. También puedes registrar pagos mixtos y traspasos sin confundirlos con ingresos nuevos.',
    points: [
      'En un pago mixto, indica cuánto salió de cada canal; ambas partes quedan asociadas a la misma operación.',
      'Un traspaso mueve dinero de un canal al otro. Si hubo comisión, regístrala para que el saldo resultante sea correcto.',
      'Usa el ajuste de saldo cuando necesites cuadrar la libreta con el dinero que realmente tienes; anota una nota que explique la diferencia.',
    ],
    example:
      'Si una compra de 40 se pagó con 15 en efectivo y 25 por transferencia, usa la opción Mixto en lugar de registrar dos gastos sin relación.',
    tip: 'Un cambio de efectivo a transferencia no es un ingreso: es el mismo dinero moviéndose entre canales.',
  },
  {
    icon: Wallet,
    eyebrow: 'PASO 6 · PRESUPUESTO',
    title: 'Planifica el mes y deja que el saldo pase',
    description:
      'En “Presupuesto” reparte el dinero disponible entre los sobres y objetivos. El presupuesto es un plan; los gastos reales se anotan en Libro Diario.',
    points: [
      'Revisa por separado el salario de efectivo, el de transferencia y el saldo inicial que aparece para cada canal.',
      'Asigna montos a Hogar, Deudas, Manutenciones, Inversiones y otros sobres. En Hogar puedes repartirlo por categorías.',
      '“Arrastrar automáticamente el saldo del mes anterior” viene activado: el cierre se copia al siguiente mes como efectivo y transferencia, y se actualiza cuando cambian los movimientos.',
    ],
    example:
      'Si al cierre quedan 30 en efectivo y 12 por transferencia, el siguiente mes recibe 30 y 12 en sus campos respectivos, no un único total de 42.',
    tip: 'Si necesitas fijar una cantidad distinta, desactiva el arrastre en ese mes, guarda el plan y edita los dos saldos iniciales.',
  },
  {
    icon: Layers,
    eyebrow: 'PASO 7 · HERRAMIENTAS',
    title: 'Aprovecha los módulos según los necesites',
    description:
      'Los demás módulos te ayudan a seguir compromisos y metas. Puedes usarlos poco a poco: no son requisitos para llevar tu Libro Diario.',
    points: [
      '“Deudas y Préstamos” ayuda a registrar lo que debes, lo que te deben y los abonos.',
      '“Inversiones” organiza aportes y operaciones; “Metas de Ahorro” permite dar seguimiento a objetivos concretos.',
      'En Libro Diario también encontrarás pagos fijos y fichas rápidas para movimientos frecuentes, si decides configurarlos.',
    ],
    example:
      'Puedes crear una meta para un fondo de emergencia y revisar su avance sin dejar de registrar los movimientos diarios en la libreta.',
    tip: 'Empieza con el módulo que resuelva una necesidad real tuya; puedes dejar vacíos los demás.',
  },
  {
    icon: History,
    eyebrow: 'PASO 8 · INFORMES Y RESPALDOS',
    title: 'Revisa resultados y protege tus datos',
    description:
      '“Informes” resume patrones del mes y “Historial y Respaldo” sirve para buscar, volver a períodos anteriores y guardar copias de tus datos.',
    points: [
      'Usa Informes para revisar categorías, ritmo de gastos y diferencias entre efectivo y transferencia.',
      'En Historial y Respaldo puedes consultar meses previos y buscar movimientos; también encontrarás opciones de exportación y respaldo.',
      'Si vas a cambiar de equipo o reinstalar, crea y conserva una copia de seguridad antes.',
    ],
    example:
      'Si no recuerdas cuánto gastaste en transporte el mes pasado, vuelve a ese mes y revisa el diario o el informe correspondiente.',
    tip: 'Una copia de seguridad guardada fuera del equipo es más útil si el dispositivo se daña o se reemplaza.',
  },
  {
    icon: Check,
    eyebrow: 'PASO 9 · RUTINA SUGERIDA',
    title: 'Un hábito simple para mantenerla al día',
    description:
      'No necesitas hacer un cierre complicado. Unos minutos de registro frecuente mantienen los saldos y el presupuesto más confiables.',
    points: [
      'Al comenzar el mes, confirma el período, la moneda, el salario y los saldos iniciales.',
      'Durante el mes, registra ingresos, gastos, pagos mixtos y ajustes cuando ocurran.',
      'De vez en cuando, compara los saldos de la libreta con los reales. Al pasar al mes siguiente, el arrastre conserva cada canal por separado.',
    ],
    example:
      'Si algo no cuadra, revisa los últimos movimientos y registra un ajuste con una nota; no hace falta borrar todo el mes para corregirlo.',
    tip: 'Puedes saltar pasos ahora y volver al tutorial desde “Tutorial de inicio” en el menú lateral cuando quieras.',
  },
];

export const WelcomeGuide: React.FC<WelcomeGuideProps> = ({ isOpen, onDismiss }) => {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isOpen) setStepIndex(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
      if (event.key === 'ArrowRight') {
        setStepIndex((index) => Math.min(GUIDE_STEPS.length - 1, index + 1));
      }
      if (event.key === 'ArrowLeft') {
        setStepIndex((index) => Math.max(0, index - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onDismiss]);

  if (!isOpen) return null;

  const step = GUIDE_STEPS[stepIndex];
  const StepIcon = step.icon;
  const isLastStep = stepIndex === GUIDE_STEPS.length - 1;

  return (
    <div className="welcome-guide-backdrop">
      <section
        className="welcome-guide-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-guide-title"
        aria-describedby="welcome-guide-description"
      >
        <button
          type="button"
          className="welcome-guide-close"
          onClick={onDismiss}
          aria-label="Cerrar tutorial"
        >
          <X size={18} />
        </button>

        <div className="welcome-guide-brand">
          <span className="welcome-guide-icon"><Sparkles size={18} /></span>
          <span>NEON KAKEIBO · TUTORIAL DETALLADO</span>
          <span className="welcome-guide-duration">9 pasos · 5 min</span>
        </div>

        <div className="welcome-guide-progress-row">
          <span>Paso {stepIndex + 1} de {GUIDE_STEPS.length}</span>
          <span>Usa ← y → para avanzar</span>
        </div>
        <div
          className="welcome-guide-progress"
          role="progressbar"
          aria-label={`Paso ${stepIndex + 1} de ${GUIDE_STEPS.length}`}
          aria-valuemin={1}
          aria-valuemax={GUIDE_STEPS.length}
          aria-valuenow={stepIndex + 1}
        >
          {GUIDE_STEPS.map((item, index) => (
            <span
              key={item.eyebrow}
              className={`welcome-guide-progress-segment ${index <= stepIndex ? 'active' : ''}`}
            />
          ))}
        </div>

        <div className="welcome-guide-step-content" key={step.eyebrow}>
          <div className="welcome-guide-step-icon"><StepIcon size={25} /></div>
          <div className="welcome-guide-eyebrow">{step.eyebrow}</div>
          <h2 id="welcome-guide-title">{step.title}</h2>
          <p id="welcome-guide-description" className="welcome-guide-description">
            {step.description}
          </p>
          <ul className="welcome-guide-points">
            {step.points.map((point) => <li key={point}>{point}</li>)}
          </ul>
          <div className="welcome-guide-example">
            <strong>Ejemplo práctico</strong>
            <span>{step.example}</span>
          </div>
          <div className="welcome-guide-tip">
            <strong>Consejo</strong>
            <span>{step.tip}</span>
          </div>
        </div>

        <div className="welcome-guide-footer">
          <button type="button" className="welcome-guide-skip" onClick={onDismiss}>
            Omitir tutorial
          </button>
          <div className="welcome-guide-navigation">
            {stepIndex > 0 && (
              <button
                type="button"
                className="welcome-guide-back"
                onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
              >
                <ChevronLeft size={16} /> Atrás
              </button>
            )}
            <button
              type="button"
              className="btn btn-cyan welcome-guide-next"
              onClick={() => (isLastStep ? onDismiss() : setStepIndex((index) => index + 1))}
            >
              {isLastStep ? 'Terminar y empezar' : 'Siguiente'}
              {!isLastStep && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
