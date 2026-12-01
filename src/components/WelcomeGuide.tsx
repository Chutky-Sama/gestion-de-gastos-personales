import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  PieChart,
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
    icon: Wallet,
    eyebrow: 'PASO 1 · TU LIBRETA',
    title: 'Organiza cada mes y cada moneda',
    description:
      'Elige el mes y la moneda desde el menú lateral. Cada moneda conserva su propia libreta, con sus ingresos, gastos y saldos.',
    tip: 'Empieza por “Salario y Ajustes” para ponerle nombre a tu libreta y configurar tu ingreso habitual.',
  },
  {
    icon: BookOpen,
    eyebrow: 'PASO 2 · LIBRO DIARIO',
    title: 'Anota lo que entra y lo que sale',
    description:
      'Registra ingresos, gastos y ajustes a medida que ocurren. Indica el importe y si el movimiento fue en efectivo o por transferencia para mantener ambos saldos separados.',
    tip: 'Los cambios se guardan localmente mientras usas la aplicación; en la versión de escritorio puedes trabajar sin conexión.',
  },
  {
    icon: ArrowLeftRight,
    eyebrow: 'PASO 3 · PRESUPUESTO',
    title: 'Planifica y arrastra tus saldos',
    description:
      'Distribuye el dinero en sobres para el hogar, deudas, manutenciones, inversiones y otros objetivos. El saldo que queda al cierre pasa automáticamente al mes siguiente.',
    tip: 'El arrastre conserva por separado efectivo y transferencia. Puedes desactivarlo en el Presupuesto si necesitas fijar el saldo inicial manualmente.',
  },
  {
    icon: PieChart,
    eyebrow: 'PASO 4 · REVISA Y AJUSTA',
    title: 'Consulta tus avances cuando quieras',
    description:
      'Explora Informes e Historial para entender tus hábitos y revisar meses anteriores. También puedes llevar tus deudas, inversiones y metas de ahorro.',
    tip: '¿Quieres volver a ver esta guía? Abre “Tutorial de inicio” en el menú lateral.',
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
          <span>NEON KAKEIBO · GUÍA RÁPIDA</span>
        </div>

        <div className="welcome-guide-progress" aria-label={`Paso ${stepIndex + 1} de ${GUIDE_STEPS.length}`}>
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
              {isLastStep ? 'Empezar a usar Neon Kakeibo' : 'Siguiente'}
              {!isLastStep && <ChevronRight size={16} />}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
