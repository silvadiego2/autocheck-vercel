import { EngineProfile, MaintenanceItem } from '../types';

export const createPlanByProfile = (
  currentKm: number,
  profile: EngineProfile = 'aspirado'
): MaintenanceItem[] => {
  const today = new Date().toISOString().split('T')[0];

  const oilIntervalKm = profile === 'turbo' ? 10000 : profile === 'flex_antigo' ? 7500 : 10000;
  const sparkIntervalKm = profile === 'turbo' ? 30000 : 40000;

  const base: MaintenanceItem[] = [
    {
      id: crypto.randomUUID(),
      name:
        profile === 'turbo'
          ? 'Óleo 100% Sintético (Norma Turbo) + Filtro de Óleo'
          : 'Óleo do Motor + Filtro de Óleo',
      category: 'Motor',
      intervalKm: oilIntervalKm,
      intervalMonths: 12,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: profile === 'turbo' ? 480 : 350,
      notes: 'Respeitar rigorosamente a especificação API/ACEA do manual.'
    },
    {
      id: crypto.randomUUID(),
      name: 'Filtro de Combustível (Crítico para Etanol/Flex)',
      category: 'Filtros',
      intervalKm: 10000,
      intervalMonths: 12,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 95
    },
    {
      id: crypto.randomUUID(),
      name: 'Filtro de Ar do Motor & Filtro de Cabine',
      category: 'Filtros',
      intervalKm: 15000,
      intervalMonths: 12,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 165
    },
    {
      id: crypto.randomUUID(),
      name: 'Alinhamento, Balanceamento e Rodízio de Pneus',
      category: 'Suspensão/Pneus',
      intervalKm: 10000,
      intervalMonths: 6,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 180
    },
    {
      id: crypto.randomUUID(),
      name: 'Fluido de Freio DOT 4 + Inspeção de Pastilhas',
      category: 'Freios',
      intervalKm: 30000,
      intervalMonths: 24,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 230
    },
    {
      id: crypto.randomUUID(),
      name: profile === 'turbo' ? 'Velas de Ignição (Irídio/Platina)' : 'Velas de Ignição',
      category: 'Motor',
      intervalKm: sparkIntervalKm,
      intervalMonths: 36,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: profile === 'turbo' ? 540 : 280
    },
    {
      id: crypto.randomUUID(),
      name: 'Licenciamento Anual / IPVA',
      category: 'Documentação',
      intervalKm: 999999,
      intervalMonths: 12,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 1450
    }
  ];

  if (profile === 'flex_antigo') {
    base.splice(3, 0, {
      id: crypto.randomUUID(),
      name: 'Correia Dentada + Tensor + Bomba d’Água',
      category: 'Motor',
      intervalKm: 50000,
      intervalMonths: 48,
      lastDoneKm: currentKm,
      lastDoneDate: today,
      estimatedCost: 780
    });
  }

  return base;
};
