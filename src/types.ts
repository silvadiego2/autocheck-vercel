export type MaintenanceStatus = 'ok' | 'warning' | 'overdue';
export type EngineProfile = 'aspirado' | 'turbo' | 'flex_antigo';

export type ExpenseCategory =
  | 'Revisão/Oficina'
  | 'IPVA/Licenciamento'
  | 'Seguro/Multas'
  | 'Estética/Cuidados'
  | 'Acessórios/Outros';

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
  category: ExpenseCategory;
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
  gasCityKmL: number;
  ethCityKmL: number;
  gasHwyKmL: number;
  ethHwyKmL: number;
  maintenancePlan: MaintenanceItem[];
}
