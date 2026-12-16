export type MaintenanceStatus = 'ok' | 'warning' | 'overdue';
export type EngineProfile = 'aspirado' | 'turbo' | 'flex_antigo';

export interface MaintenanceItem {
  id: string;
  name: string;
  category: 'Motor' | 'Freios' | 'Filtros' | 'Suspensão/Pneus' | 'Elétrica' | 'Documentação';
  intervalKm: number;
  intervalMonths: number;
  lastDoneKm: number;
  lastDoneDate: string;
  estimatedCost: number;
  notes?: string;
}

export interface ExpenseRecord {
  id: string;
  vehicleId: string;
  date: string;
  category: 'Revisão/Oficina' | 'Combustível' | 'IPVA/Licenciamento' | 'Estética/Cuidados' | 'Seguro/Outros';
  description: string;
  amount: number;
  kmAtTime: number;
}

export interface FuelLog {
  id: string;
  vehicleId: string;
  date: string;
  fuelType: 'Gasolina Comum' | 'Gasolina Aditivada' | 'Etanol' | 'Diesel' | 'GNV';
  liters: number;
  pricePerLiter: number;
  totalAmount: number;
  kmAtTime: number;
  fullTank: boolean;
}

export interface Vehicle {
  id: string;
  plate: string;
  brandModel: string;
  year: string;
  fuel: string;
  color?: string;
  cityState?: string;
  engineType: EngineProfile;
  currentKm: number;
  monthlyAvgKm: number;
  maintenancePlan: MaintenanceItem[];
}
