import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Layers,
  PiggyBank,
  PieChart,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface GuideCard {
  title: string;
  body: string;
  icon: LucideIcon;
}

interface GuideStep {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  cards: GuideCard[];
  reminder?: string;
}

interface QuickStartGuideProps {
  onDismiss: () => void;
  onStart: () => void;
}

const GUIDE_STEPS: GuideStep[] = [
  {
    eyebrow: 'Bienvenido · 1 de 6',
    title: 'Tu dinero, en una libreta clara',
    description:
      'No tienes que aprenderlo todo hoy. Neon Kakeibo sirve para saber cuánto tienes, a dónde va tu dinero y qué quieres lograr con él.',
    icon: Sparkles,
    cards: [
      {
        title: 'Empieza con lo esencial',
        body: 'Configura tu salario y anota ingresos y gastos. Con eso ya puedes usar el programa.',
        icon: Wallet,
      },
      {
        title: 'Avanza a tu ritmo',
        body: 'Deudas, inversiones, alcancías e informes son herramientas opcionales: usa solo las que te hagan falta.',
        icon: CheckCircle2,
      },
    ],
    reminder: 'Esta guía toma unos minutos y puedes volver a abrirla cuando quieras desde “Guía para empezar”.',
  },
  {
    eyebrow: 'Conoce la libreta · 2 de 6',
    title: '¿Qué significa cada sección?',
    description: 'Piensa en el programa como cuatro espacios para tareas distintas:',
    icon: BookOpen,
    cards: [
      {
        title: 'Libro Diario',
        body: 'Apunta el dinero que entra y sale. Aquí ves tus saldos disponibles.',
        icon: BookOpen,
      },
      {
        title: 'Presupuesto',
        body: 'Planifica el mes y reparte el dinero en sobres. Es una guía, no una obligación.',
        icon: Layers,
      },
      {
        title: 'Organización',
        body: 'Registra deudas, metas de ahorro o inversiones solo si forman parte de tu vida.',
        icon: PiggyBank,
      },
      {
        title: 'Informes e Historial',
        body: 'Revisa cómo te fue, busca meses anteriores y guarda copias de tus datos.',
        icon: PieChart,
      },
    ],
  },
  {
    eyebrow: 'Primer paso · 3 de 6',
    title: 'Configura moneda e ingresos',
    description:
      'Abre “Salario y Ajustes” en el menú. Elige la moneda que usarás y, si te conviene, separa el salario entre efectivo y transferencia.',
    icon: Wallet,
    cards: [
      {
        title: 'Tu salario puede cambiar',
        body: 'Ajusta el salario cada mes en Presupuesto si recibes incentivos, descuentos o un monto distinto.',
        icon: TrendingUp,
      },
      {
        title: 'Un saldo por canal',
        body: 'El efectivo y la transferencia se controlan por separado para que cuadren con tu realidad.',
        icon: CreditCard,
      },
    ],
    reminder: 'Si todavía no conoces un monto exacto, puedes dejarlo en cero y comenzar registrando tus movimientos.',
  },
  {
    eyebrow: 'Rutina diaria · 4 de 6',
    title: 'Anota lo que entra y sale',
    description:
      'En “Libro Diario”, registra cada ingreso o gasto con su monto y elige si fue en efectivo o por transferencia.',
    icon: BookOpen,
    cards: [
      {
        title: 'Sé constante, no perfecto',
        body: 'Anotar el movimiento el mismo día ayuda a que el saldo disponible sea más útil.',
        icon: CheckCircle2,
      },
      {
        title: 'Elige el canal correcto',
        body: 'Si pagaste usando ambos canales, utiliza la opción Mixto para separar las cantidades.',
        icon: CreditCard,
      },
    ],
    reminder: 'El saldo disponible se calcula con tu saldo inicial, los ingresos y ajustes, menos los gastos registrados.',
  },
  {
    eyebrow: 'Planifica sin presión · 5 de 6',
    title: 'Usa el presupuesto como brújula',
    description:
      'En “Presupuesto” puedes organizar el mes. La regla 50/30/20 es un punto de partida que puedes adaptar a tu situación.',
    icon: Layers,
    cards: [
      {
        title: '50% · Necesidades',
        body: 'Gastos básicos como vivienda, alimentos, servicios y deudas en la configuración predeterminada.',
        icon: Wallet,
      },
      {
        title: '30% · Deseos',
        body: 'Gastos opcionales, gustos y actividades que disfrutas.',
        icon: Sparkles,
      },
      {
        title: '20% · Futuro',
        body: 'Ahorro en alcancías e inversiones. Puedes ajustar los porcentajes desde la regla.',
        icon: PiggyBank,
      },
    ],
    reminder:
      'El saldo sobrante pasa automáticamente al mes siguiente. El botón “Incluir saldo anterior” de la regla solo cambia el cálculo de la regla; no mueve dinero por sí mismo.',
  },
  {
    eyebrow: 'A tu ritmo · 6 de 6',
    title: 'Lo demás puede esperar',
    description:
      'No necesitas rellenar todas las pantallas para empezar. Vuelve a estas herramientas cuando las necesites:',
    icon: ShieldCheck,
    cards: [
      {
        title: 'Deudas y préstamos',
        body: 'Para llevar la cuenta de lo que debes o te deben.',
        icon: CreditCard,
      },
      {
        title: 'Metas e inversiones',
        body: 'Para separar ahorro con propósito o seguir una inversión y su mercancía.',
        icon: TrendingUp,
      },
      {
        title: 'Informes y respaldos',
        body: 'Para entender tus hábitos y guardar una copia desde Historial y Respaldo.',
        icon: ShieldCheck,
      },
    ],
    reminder: 'Consejo: comienza con el Libro Diario durante una semana. Después agrega las funciones que realmente te aporten.',
  },
];

export const QuickStartGuide: React.FC<QuickStartGuideProps> = ({ onDismiss, onStart }) => {
  const [stepIndex, setStepIndex] = useState(0);
  const step = GUIDE_STEPS[stepIndex];
  const StepIcon = step.icon;
  const isLastStep = stepIndex === GUIDE_STEPS.length - 1;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
      if (event.key === 'ArrowRight') {
        setStepIndex((current) => Math.min(GUIDE_STEPS.length - 1, current + 1));
      }
      if (event.key === 'ArrowLeft') {
        setStepIndex((current) => Math.max(0, current - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  return (
    <div className="quick-guide-backdrop no-print">
      <section
        className="quick-guide-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        aria-describedby="quick-guide-description"
      >
        <header className="quick-guide-header">
          <div className="quick-guide-brand">
            <span className="quick-guide-brand-icon"><Sparkles size={16} /></span>
            <div>
              <strong>GUÍA PARA EMPEZAR</strong>
              <span>{step.eyebrow}</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn quick-guide-close"
            aria-label="Cerrar guía"
            title="Cerrar guía"
            onClick={onDismiss}
          >
            <X size={17} />
          </button>
        </header>

        <div
          className="quick-guide-progress"
          role="progressbar"
          aria-label="Progreso de la guía"
          aria-valuemin={1}
          aria-valuemax={GUIDE_STEPS.length}
          aria-valuenow={stepIndex + 1}
        >
          <span style={{ width: `${((stepIndex + 1) / GUIDE_STEPS.length) * 100}%` }} />
        </div>

        <div className="quick-guide-content" key={stepIndex}>
          <div className="quick-guide-step-heading">
            <div className="quick-guide-step-icon"><StepIcon size={24} strokeWidth={1.8} /></div>
            <div className="quick-guide-heading-copy">
              <span className="quick-guide-eyebrow">{step.eyebrow}</span>
              <h2 id="quick-guide-title">{step.title}</h2>
              <p id="quick-guide-description">{step.description}</p>
            </div>
          </div>

          <div className={`quick-guide-card-grid cards-${step.cards.length}`}>
            {step.cards.map((card) => {
              const CardIcon = card.icon;
              return (
                <article className="quick-guide-card" key={card.title}>
                  <div className="quick-guide-card-icon"><CardIcon size={17} strokeWidth={1.9} /></div>
                  <div>
                    <h3>{card.title}</h3>
                    <p>{card.body}</p>
                  </div>
                </article>
              );
            })}
          </div>

          {step.reminder && (
            <div className="quick-guide-reminder">
              <Sparkles size={16} />
              <p><strong>En pocas palabras:</strong> {step.reminder}</p>
            </div>
          )}
        </div>

        <footer className="quick-guide-footer">
          <button type="button" className="quick-guide-skip" onClick={onDismiss}>
            Ahora no
          </button>
          <div className="quick-guide-actions">
            {stepIndex > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-ghost quick-guide-back"
                onClick={() => setStepIndex((current) => Math.max(0, current - 1))}
              >
                <ChevronLeft size={16} /> Anterior
              </button>
            )}
            {isLastStep ? (
              <button type="button" className="btn btn-sm btn-cyan" onClick={onStart}>
                Empezar con lo básico <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-cyan"
                onClick={() => setStepIndex((current) => Math.min(GUIDE_STEPS.length - 1, current + 1))}
              >
                Siguiente <ChevronRight size={16} />
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
};
