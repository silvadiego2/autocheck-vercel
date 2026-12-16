import React, { useState, useEffect, useMemo } from 'react';
import {
  Wrench,
  Plus,
  Receipt,
  Bot,
  MessageCircle,
  Printer,
  Gauge,
  Trash2,
  Check,
  Send,
  ShieldCheck,
  TrendingUp,
  Search,
  Loader2,
  CheckCircle2,
  Lock,
  LogOut,
  Fuel,
  Pencil,
  AlertOctagon,
  Clock,
  ChevronRight,
  CalendarClock
} from 'lucide-react';
import {
  Vehicle,
  MaintenanceItem,
  ExpenseRecord,
  ExpenseCategory,
  FuelLog,
  MaintenanceStatus,
  EngineProfile
} from './types';
import { createPlanByProfile } from './data/defaultPlans';
import { inferConsumptionByModel } from './data/consumptionPresets';

const STORAGE_VEHICLES = 'autocheck_vehicles_v3';
const STORAGE_EXPENSES = 'autocheck_expenses_v3';
const STORAGE_FUEL = 'autocheck_fuel_v3';

function addMonthsToDateStr(baseDateStr: string, monthsToAdd: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + monthsToAdd, d, 12, 0, 0);
  if (dt.getDate() !== d) {
    dt.setDate(0);
  }
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function evaluateItem(item: MaintenanceItem, currentKm: number) {
  const nextKm = item.lastDoneKm + item.intervalKm;
  const kmRemaining = nextKm - currentKm;
  const kmUsed = Math.max(0, currentKm - item.lastDoneKm);
  const kmProgress =
    item.intervalKm >= 999999 ? 0 : Math.min(100, Math.round((kmUsed / item.intervalKm) * 100));

  const lastDate = new Date(item.lastDoneDate + 'T12:00:00');
  const nextDate = new Date(lastDate);
  nextDate.setMonth(nextDate.getMonth() + item.intervalMonths);

  const today = new Date();
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysRemaining = Math.ceil((nextDate.getTime() - today.getTime()) / msPerDay);
  const totalDays = Math.max(1, Math.ceil((nextDate.getTime() - lastDate.getTime()) / msPerDay));
  const daysElapsed = Math.max(0, totalDays - daysRemaining);
  const dateProgress = Math.min(100, Math.round((daysElapsed / totalDays) * 100));

  const wearPercent = Math.max(kmProgress, dateProgress);

  let status: MaintenanceStatus = 'ok';
  if (kmRemaining <= 0 || daysRemaining <= 0) {
    status = 'overdue';
  } else if (kmRemaining <= 1000 || daysRemaining <= 30) {
    status = 'warning';
  }

  return {
    nextKm,
    kmRemaining,
    nextDateFormatted: nextDate.toLocaleDateString('pt-BR'),
    daysRemaining,
    wearPercent,
    status
  };
}

async function syncGarage(action: string, payload: unknown) {
  try {
    await fetch('/api/garage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, payload })
    });
  } catch (err) {
    console.error('Falha ao sincronizar com Postgres Vercel:', err);
  }
}

export default function App() {
  const [authStatus, setAuthStatus] = useState<'checking' | 'locked' | 'unlocked'>('checking');
  const [authRequired, setAuthRequired] = useState(false);
  const [loginUser, setLoginUser] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>(() => {
    const saved = localStorage.getItem(STORAGE_VEHICLES);
    if (saved) return JSON.parse(saved);
    return [
      {
        id: 'veh-default',
        plate: 'ABC1D23',
        brandModel: 'Citroën Basalt Dark 1.0 MT',
        year: '2026/2027',
        fuel: 'Flex',
        engineType: 'aspirado',
        currentKm: 1200,
        monthlyAvgKm: 1000,
        gasCityKmL: 13.5,
        ethCityKmL: 9.4,
        gasHwyKmL: 14.9,
        ethHwyKmL: 10.5,
        maintenancePlan: createPlanByProfile(0, 'aspirado')
      }
    ];
  });

  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => {
    const saved = localStorage.getItem(STORAGE_EXPENSES);
    return saved ? JSON.parse(saved) : [];
  });

  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>(() => {
    const saved = localStorage.getItem(STORAGE_FUEL);
    return saved ? JSON.parse(saved) : [];
  });

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => vehicles[0]?.id || '');
  const [activeTab, setActiveTab] = useState<'plan' | 'fuel' | 'expenses' | 'copilot' | 'report'>(
    'plan'
  );

  // Modal Cadastro Placa
  const [showNewVehicle, setShowNewVehicle] = useState(false);
  const [plateInput, setPlateInput] = useState('');
  const [isSearchingPlate, setIsSearchingPlate] = useState(false);
  const [plateLookupDone, setPlateLookupDone] = useState(false);
  const [plateSourceBadge, setPlateSourceBadge] = useState<'detran_api' | 'fallback_manual' | null>(
    null
  );
  const [plateError, setPlateError] = useState('');

  const [newModel, setNewModel] = useState('');
  const [newYear, setNewYear] = useState('2026');
  const [newFuel, setNewFuel] = useState('Flex');
  const [newColor, setNewColor] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [newEngineType, setNewEngineType] = useState<EngineProfile>('aspirado');
  const [newKm, setNewKm] = useState('');

  // Modal Editar / Excluir Veículo
  const [showEditVehicle, setShowEditVehicle] = useState(false);
  const [editPlate, setEditPlate] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editFuel, setEditFuel] = useState('');
  const [editEngineType, setEditEngineType] = useState<EngineProfile>('aspirado');
  const [editKm, setEditKm] = useState('');
  const [editMonthlyAvgKm, setEditMonthlyAvgKm] = useState('');
  const [editGasCityKmL, setEditGasCityKmL] = useState('13.5');
  const [editEthCityKmL, setEditEthCityKmL] = useState('9.4');
  const [editGasHwyKmL, setEditGasHwyKmL] = useState('14.9');
  const [editEthHwyKmL, setEditEthHwyKmL] = useState('10.5');

  // Novo Item Preventivo
  const [showNewItem, setShowNewItem] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<MaintenanceItem['category']>('Motor');
  const [itemKm, setItemKm] = useState('10000');
  const [itemMonths, setItemMonths] = useState('12');
  const [itemCost, setItemCost] = useState('250');

  // Abastecimento & Comparador Automático
  const [fuelType, setFuelType] = useState<FuelLog['fuelType']>('Gasolina Comum');
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [fuelKm, setFuelKm] = useState('');
  const [fuelFullTank, setFuelFullTank] = useState(true);

  const [compDriveMode, setCompDriveMode] = useState<'city' | 'mixed' | 'highway' | 'real'>('city');
  const [compGasPrice, setCompGasPrice] = useState('6.19');
  const [compEthPrice, setCompEthPrice] = useState('4.19');
  const [compGasKmL, setCompGasKmL] = useState('13.5');
  const [compEthKmL, setCompEthKmL] = useState('9.4');

  // Despesas & Parcelas
  const [expDesc, setExpDesc] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('Revisão/Oficina');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expInstallments, setExpInstallments] = useState<number>(1);
  const [expFilter, setExpFilter] = useState<string>('Todos');

  // Copiloto
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'bot'; text: string }[]>([
    {
      role: 'bot',
      text: 'Telemetria pronta. Pergunte sobre luzes do painel, ruídos mecânicos, viscosidade de óleo ou peça um checklist pré-viagem.'
    }
  ]);
  const [isThinking, setIsThinking] = useState(false);

  useEffect(() => {
    fetch('/api/auth')
      .then((r) => (r.ok ? r.json() : { authenticated: true, authRequired: false }))
      .then((data) => {
        setAuthRequired(Boolean(data.authRequired));
        setAuthStatus(data.authenticated ? 'unlocked' : 'locked');
      })
      .catch(() => {
        setAuthStatus('unlocked');
      });
  }, []);

  useEffect(() => {
    if (authStatus !== 'unlocked') return;

    fetch('/api/garage')
      .then((r) => {
        if (r.status === 401) {
          setAuthStatus('locked');
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (data?.vehicles?.length > 0) {
          setVehicles(data.vehicles);
          setSelectedVehicleId(data.vehicles[0].id);
        }
        if (Array.isArray(data?.expenses)) {
          setExpenses(data.expenses);
        }
        if (Array.isArray(data?.fuelLogs)) {
          setFuelLogs(data.fuelLogs);
        }
      })
      .catch(() => {});
  }, [authStatus]);

  useEffect(() => {
    localStorage.setItem(STORAGE_VEHICLES, JSON.stringify(vehicles));
  }, [vehicles]);

  useEffect(() => {
    localStorage.setItem(STORAGE_EXPENSES, JSON.stringify(expenses));
  }, [expenses]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FUEL, JSON.stringify(fuelLogs));
  }, [fuelLogs]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginUser.trim() || !loginPassword.trim()) return;

    setIsLoggingIn(true);
    setLoginError('');

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser, password: loginPassword })
      });

      if (res.ok) {
        setLoginPassword('');
        setAuthStatus('unlocked');
      } else {
        const data = await res.json();
        setLoginError(data.error || 'Usuário ou senha incorretos.');
      }
    } catch {
      setLoginError('Falha de conexão com o servidor.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth', { method: 'DELETE' });
    setAuthStatus('locked');
  };

  const currentVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0],
    [vehicles, selectedVehicleId]
  );

  const vehicleExpenses = useMemo(
    () =>
      expenses
        .filter((e) => e.vehicleId === currentVehicle?.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses, currentVehicle]
  );

  const upcomingInstallments = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    return vehicleExpenses
      .filter((e) => e.date > todayStr)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [vehicleExpenses]);

  const vehicleFuelLogs = useMemo(
    () =>
      fuelLogs
        .filter((f) => f.vehicleId === currentVehicle?.id)
        .sort((a, b) => b.kmAtTime - a.kmAtTime || b.date.localeCompare(a.date)),
    [fuelLogs, currentVehicle]
  );

  const fuelMetrics = useMemo(() => {
    const sortedAsc = [...vehicleFuelLogs].sort((a, b) => a.kmAtTime - b.kmAtTime);
    const enriched = sortedAsc.map((log, idx) => {
      if (idx === 0 || !log.fullTank || !sortedAsc[idx - 1].fullTank) {
        return {
          ...log,
          kmDriven: 0,
          kmPerLiter: null as number | null,
          costPerKm: null as number | null
        };
      }
      const kmDriven = log.kmAtTime - sortedAsc[idx - 1].kmAtTime;
      if (kmDriven <= 0 || log.liters <= 0) {
        return { ...log, kmDriven: 0, kmPerLiter: null, costPerKm: null };
      }
      const kmPerLiter = kmDriven / log.liters;
      const costPerKm = log.totalAmount / kmDriven;
      return { ...log, kmDriven, kmPerLiter, costPerKm };
    });

    const validSegments = enriched.filter((e) => e.kmPerLiter !== null);
    const avgKmL =
      validSegments.length > 0
        ? validSegments.reduce((acc, s) => acc + (s.kmPerLiter || 0), 0) / validSegments.length
        : null;
    const avgCostKm =
      validSegments.length > 0
        ? validSegments.reduce((acc, s) => acc + (s.costPerKm || 0), 0) / validSegments.length
        : null;

    const totalFuelSpent = vehicleFuelLogs.reduce((acc, l) => acc + l.totalAmount, 0);
    const kmSpan =
      sortedAsc.length >= 2 ? sortedAsc[sortedAsc.length - 1].kmAtTime - sortedAsc[0].kmAtTime : 0;
    const totalMaintenanceSpent = vehicleExpenses.reduce((acc, e) => acc + e.amount, 0);
    const tcoPerKm = kmSpan > 0 ? (totalFuelSpent + totalMaintenanceSpent) / kmSpan : null;

    return {
      list: enriched.reverse(),
      avgKmL,
      avgCostKm,
      totalFuelSpent,
      tcoPerKm
    };
  }, [vehicleFuelLogs, vehicleExpenses]);

  // Automação: puxa médias do veículo ativo + últimos preços da bomba
  useEffect(() => {
    if (!currentVehicle) return;

    const lastGasLog = vehicleFuelLogs.find((l) => l.fuelType.startsWith('Gasolina'));
    const lastEthLog = vehicleFuelLogs.find((l) => l.fuelType === 'Etanol');
    if (lastGasLog) setCompGasPrice(lastGasLog.pricePerLiter.toFixed(2));
    if (lastEthLog) setCompEthPrice(lastEthLog.pricePerLiter.toFixed(2));

    const gasLogsWithAvg = fuelMetrics.list.filter(
      (l) => l.fuelType.startsWith('Gasolina') && l.kmPerLiter !== null
    );
    const ethLogsWithAvg = fuelMetrics.list.filter(
      (l) => l.fuelType === 'Etanol' && l.kmPerLiter !== null
    );

    const realGasAvg =
      gasLogsWithAvg.length > 0
        ? gasLogsWithAvg.reduce((a, b) => a + (b.kmPerLiter || 0), 0) / gasLogsWithAvg.length
        : null;
    const realEthAvg =
      ethLogsWithAvg.length > 0
        ? ethLogsWithAvg.reduce((a, b) => a + (b.kmPerLiter || 0), 0) / ethLogsWithAvg.length
        : null;

    const preset = inferConsumptionByModel(currentVehicle.brandModel, currentVehicle.engineType);
    const gCity = currentVehicle.gasCityKmL || preset.gasCityKmL;
    const eCity = currentVehicle.ethCityKmL || preset.ethCityKmL;
    const gHwy = currentVehicle.gasHwyKmL || preset.gasHwyKmL;
    const eHwy = currentVehicle.ethHwyKmL || preset.ethHwyKmL;

    if (compDriveMode === 'real' && (realGasAvg || realEthAvg)) {
      setCompGasKmL((realGasAvg || gCity).toFixed(1));
      setCompEthKmL((realEthAvg || eCity).toFixed(1));
    } else if (compDriveMode === 'highway') {
      setCompGasKmL(gHwy.toFixed(1));
      setCompEthKmL(eHwy.toFixed(1));
    } else if (compDriveMode === 'mixed') {
      setCompGasKmL(((gCity + gHwy) / 2).toFixed(1));
      setCompEthKmL(((eCity + eHwy) / 2).toFixed(1));
    } else {
      setCompGasKmL(gCity.toFixed(1));
      setCompEthKmL(eCity.toFixed(1));
    }
  }, [currentVehicle, compDriveMode, vehicleFuelLogs, fuelMetrics]);

  const stats = useMemo(() => {
    if (!currentVehicle) return { ok: 0, warning: 0, overdue: 0, annualForecast: 0 };
    let ok = 0,
      warning = 0,
      overdue = 0,
      annualForecast = 0;

    currentVehicle.maintenancePlan.forEach((item) => {
      const ev = evaluateItem(item, currentVehicle.currentKm);
      if (ev.status === 'ok') ok++;
      if (ev.status === 'warning') warning++;
      if (ev.status === 'overdue') overdue++;

      const cyclesPerYear = Math.max(
        12 / item.intervalMonths,
        (currentVehicle.monthlyAvgKm * 12) / item.intervalKm
      );
      annualForecast += item.estimatedCost * cyclesPerYear;
    });

    return { ok, warning, overdue, annualForecast: Math.round(annualForecast) };
  }, [currentVehicle]);

  const handleSearchPlate = async () => {
    const clean = plateInput.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (clean.length < 7) {
      setPlateError('Informe os 7 caracteres da placa.');
      return;
    }

    setIsSearchingPlate(true);
    setPlateError('');

    try {
      const res = await fetch(`/api/placa?plate=${encodeURIComponent(clean)}`);
      if (res.status === 401) {
        setAuthStatus('locked');
        return;
      }
      const data = await res.json();

      if (!res.ok) {
        setPlateError(data.error || 'Placa inválida.');
        setIsSearchingPlate(false);
        return;
      }

      setPlateLookupDone(true);
      setPlateSourceBadge(data.source);
      if (data.brandModel) setNewModel(data.brandModel);
      if (data.year) setNewYear(data.year);
      if (data.fuel) setNewFuel(data.fuel);
      if (data.color) setNewColor(data.color);
      if (data.cityState) setNewCityState(data.cityState);
      if (data.engineType) setNewEngineType(data.engineType);
    } catch {
      setPlateLookupDone(true);
      setPlateSourceBadge('fallback_manual');
    } finally {
      setIsSearchingPlate(false);
    }
  };

  const handleCreateVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModel.trim()) return;
    const kmNum = Number(newKm) || 0;
    const preset = inferConsumptionByModel(newModel.trim(), newEngineType);

    const created: Vehicle = {
      id: crypto.randomUUID(),
      plate: plateInput.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'SEM-PLACA',
      brandModel: newModel.trim(),
      year: newYear,
      fuel: newFuel,
      color: newColor,
      cityState: newCityState,
      engineType: newEngineType,
      currentKm: kmNum,
      monthlyAvgKm: 1000,
      gasCityKmL: preset.gasCityKmL,
      ethCityKmL: preset.ethCityKmL,
      gasHwyKmL: preset.gasHwyKmL,
      ethHwyKmL: preset.ethHwyKmL,
      maintenancePlan: createPlanByProfile(kmNum, newEngineType)
    };

    setVehicles((prev) => [...prev, created]);
    setSelectedVehicleId(created.id);
    syncGarage('CREATE_VEHICLE', { vehicle: created });
    resetVehicleModal();
  };

  const resetVehicleModal = () => {
    setShowNewVehicle(false);
    setPlateInput('');
    setPlateLookupDone(false);
    setPlateSourceBadge(null);
    setPlateError('');
    setNewModel('');
    setNewYear('2026');
    setNewFuel('Flex');
    setNewColor('');
    setNewCityState('');
    setNewKm('');
  };

  const openEditVehicleModal = () => {
    if (!currentVehicle) return;
    const preset = inferConsumptionByModel(currentVehicle.brandModel, currentVehicle.engineType);
    setEditPlate(currentVehicle.plate);
    setEditModel(currentVehicle.brandModel);
    setEditYear(currentVehicle.year);
    setEditFuel(currentVehicle.fuel);
    setEditEngineType(currentVehicle.engineType);
    setEditKm(String(currentVehicle.currentKm));
    setEditMonthlyAvgKm(String(currentVehicle.monthlyAvgKm || 1000));
    setEditGasCityKmL(String(currentVehicle.gasCityKmL || preset.gasCityKmL));
    setEditEthCityKmL(String(currentVehicle.ethCityKmL || preset.ethCityKmL));
    setEditGasHwyKmL(String(currentVehicle.gasHwyKmL || preset.gasHwyKmL));
    setEditEthHwyKmL(String(currentVehicle.ethHwyKmL || preset.ethHwyKmL));
    setShowEditVehicle(true);
  };

  const handleSaveEditVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVehicle || !editModel.trim()) return;

    const updated: Vehicle = {
      ...currentVehicle,
      plate: editPlate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || currentVehicle.plate,
      brandModel: editModel.trim(),
      year: editYear.trim() || currentVehicle.year,
      fuel: editFuel.trim() || currentVehicle.fuel,
      engineType: editEngineType,
      currentKm: Math.max(0, Number(editKm) || 0),
      monthlyAvgKm: Math.max(100, Number(editMonthlyAvgKm) || 1000),
      gasCityKmL: Math.max(1, Number(editGasCityKmL) || 13.5),
      ethCityKmL: Math.max(1, Number(editEthCityKmL) || 9.4),
      gasHwyKmL: Math.max(1, Number(editGasHwyKmL) || 14.9),
      ethHwyKmL: Math.max(1, Number(editEthHwyKmL) || 10.5)
    };

    setVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    syncGarage('UPDATE_VEHICLE', { vehicle: updated });
    setShowEditVehicle(false);
  };

  const handleDeleteVehicle = () => {
    if (!currentVehicle) return;
    if (vehicles.length <= 1) {
      alert('Cadastre outro veículo antes de excluir o único veículo da garagem.');
      return;
    }
    const confirmed = window.confirm(
      `Excluir permanentemente ${currentVehicle.brandModel} (${currentVehicle.plate}) e todo o seu histórico?`
    );
    if (!confirmed) return;

    const targetId = currentVehicle.id;
    const remaining = vehicles.filter((v) => v.id !== targetId);
    setVehicles(remaining);
    setSelectedVehicleId(remaining[0].id);
    setExpenses((prev) => prev.filter((e) => e.vehicleId !== targetId));
    setFuelLogs((prev) => prev.filter((f) => f.vehicleId !== targetId));
    syncGarage('DELETE_VEHICLE', { vehicleId: targetId });
    setShowEditVehicle(false);
  };

  const handleUpdateKm = (newVal: number) => {
    if (!currentVehicle || isNaN(newVal) || newVal < 0) return;
    setVehicles((prev) =>
      prev.map((v) => (v.id === currentVehicle.id ? { ...v, currentKm: newVal } : v))
    );
    syncGarage('UPDATE_KM', { vehicleId: currentVehicle.id, currentKm: newVal });
  };

  const handleMarkDone = (item: MaintenanceItem) => {
    if (!currentVehicle) return;
    const today = new Date().toISOString().split('T')[0];

    setVehicles((prev) =>
      prev.map((v) => {
        if (v.id !== currentVehicle.id) return v;
        return {
          ...v,
          maintenancePlan: v.maintenancePlan.map((m) =>
            m.id === item.id ? { ...m, lastDoneKm: v.currentKm, lastDoneDate: today } : m
          )
        };
      })
    );

    const newExp: ExpenseRecord = {
      id: crypto.randomUUID(),
      vehicleId: currentVehicle.id,
      date: today,
      category: item.category === 'Documentação' ? 'IPVA/Licenciamento' : 'Revisão/Oficina',
      description: `Manutenção: ${item.name}`,
      amount: item.estimatedCost,
      kmAtTime: currentVehicle.currentKm
    };
    setExpenses((prev) => [newExp, ...prev]);

    syncGarage('MARK_DONE', {
      itemId: item.id,
      lastDoneKm: currentVehicle.currentKm,
      lastDoneDate: today,
      expense: newExp
    });
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVehicle || !itemName.trim()) return;
    const newItem: MaintenanceItem = {
      id: crypto.randomUUID(),
      name: itemName,
      category: itemCategory,
      intervalKm: Number(itemKm) || 10000,
      intervalMonths: Number(itemMonths) || 12,
      lastDoneKm: currentVehicle.currentKm,
      lastDoneDate: new Date().toISOString().split('T')[0],
      estimatedCost: Number(itemCost) || 0
    };
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === currentVehicle.id
          ? { ...v, maintenancePlan: [newItem, ...v.maintenancePlan] }
          : v
      )
    );
    syncGarage('ADD_ITEM', { vehicleId: currentVehicle.id, item: newItem });
    setShowNewItem(false);
    setItemName('');
  };

  const handleAddFuelLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVehicle) return;
    const liters = Number(fuelLiters);
    const price = Number(fuelPrice);
    const km = Number(fuelKm) || currentVehicle.currentKm;
    if (liters <= 0 || price <= 0) return;

    const totalAmount = Number((liters * price).toFixed(2));
    const newLog: FuelLog = {
      id: crypto.randomUUID(),
      vehicleId: currentVehicle.id,
      date: new Date().toISOString().split('T')[0],
      fuelType,
      liters,
      pricePerLiter: price,
      totalAmount,
      kmAtTime: km,
      fullTank: fuelFullTank
    };

    setFuelLogs((prev) => [newLog, ...prev]);

    const shouldUpdateKm = km > currentVehicle.currentKm;
    if (shouldUpdateKm) {
      setVehicles((prev) =>
        prev.map((v) => (v.id === currentVehicle.id ? { ...v, currentKm: km } : v))
      );
    }

    syncGarage('ADD_FUEL', { fuelLog: newLog, updateVehicleKm: shouldUpdateKm });
    setFuelLiters('');
    setFuelPrice('');
    setFuelKm('');
  };

  const handleDeleteFuelLog = (fuelLogId: string) => {
    setFuelLogs((prev) => prev.filter((f) => f.id !== fuelLogId));
    syncGarage('DELETE_FUEL', { fuelLogId });
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVehicle || !expDesc.trim() || !expAmount) return;

    const totalValue = Number(expAmount);
    const parcelas = Math.max(1, Math.min(12, Number(expInstallments) || 1));
    const baseDate = expDate || new Date().toISOString().split('T')[0];
    const installmentAmount = Number((totalValue / parcelas).toFixed(2));

    const generatedRecords: ExpenseRecord[] = [];

    for (let i = 0; i < parcelas; i++) {
      const isLast = i === parcelas - 1;
      const amountForThis = isLast
        ? Number((totalValue - installmentAmount * (parcelas - 1)).toFixed(2))
        : installmentAmount;

      const rec: ExpenseRecord = {
        id: crypto.randomUUID(),
        vehicleId: currentVehicle.id,
        date: addMonthsToDateStr(baseDate, i),
        category: expCategory,
        description:
          parcelas > 1 ? `${expDesc.trim()} (Parcela ${i + 1}/${parcelas})` : expDesc.trim(),
        amount: amountForThis,
        kmAtTime: currentVehicle.currentKm
      };
      generatedRecords.push(rec);
    }

    setExpenses((prev) => [...generatedRecords.reverse(), ...prev]);
    generatedRecords.forEach((rec) => {
      syncGarage('ADD_EXPENSE', { expense: rec });
    });

    setExpDesc('');
    setExpAmount('');
    setExpInstallments(1);
  };

  const handleDeleteExpense = (expenseId: string) => {
    setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
    syncGarage('DELETE_EXPENSE', { expenseId });
  };

  const sendInstallmentReminderWhatsApp = () => {
    if (!currentVehicle || upcomingInstallments.length === 0) return;

    let msg = `*AutoCheck — Lembrete de Parcelas*\n`;
    msg += `Veículo: *${currentVehicle.brandModel}* (${currentVehicle.plate})\n\n`;
    upcomingInstallments.slice(0, 6).forEach((inst) => {
      const dt = new Date(inst.date + 'T12:00:00').toLocaleDateString('pt-BR');
      msg += `• ${dt}: ${inst.description} — *R$ ${inst.amount.toLocaleString('pt-BR', {
        minimumFractionDigits: 2
      })}*\n`;
    });

    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const sendWhatsAppSummary = () => {
    if (!currentVehicle) return;
    const alerts = currentVehicle.maintenancePlan
      .map((item) => ({ item, ev: evaluateItem(item, currentVehicle.currentKm) }))
      .filter(({ ev }) => ev.status !== 'ok');

    let msg = `*AutoCheck — Telemetria Preventiva*\n`;
    msg += `Veículo: *${currentVehicle.brandModel}* (${currentVehicle.plate})\n`;
    msg += `Hodômetro: ${currentVehicle.currentKm.toLocaleString('pt-BR')} km\n\n`;

    if (alerts.length === 0) {
      msg += `Todos os sistemas em dia conforme o plano preventivo.`;
    } else {
      msg += `*Alertas de Manutenção:*\n`;
      alerts.forEach(({ item, ev }) => {
        const tag = ev.status === 'overdue' ? '[VENCIDO]' : '[PRÓXIMO]';
        msg += `${tag} ${item.name} — ${ev.nextKm.toLocaleString('pt-BR')} km ou ${ev.nextDateFormatted}\n`;
      });
    }

    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const handleAskCopilot = async (preset?: string) => {
    const question = (preset || chatInput).trim();
    if (!question || !currentVehicle) return;

    setChatMessages((prev) => [...prev, { role: 'user', text: question }]);
    setChatInput('');
    setIsThinking(true);

    try {
      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          vehicle: {
            brandModel: currentVehicle.brandModel,
            year: currentVehicle.year,
            fuel: currentVehicle.fuel,
            currentKm: currentVehicle.currentKm
          }
        })
      });
      if (res.status === 401) {
        setAuthStatus('locked');
        return;
      }
      const data = await res.json();
      setChatMessages((prev) => [
        ...prev,
        { role: 'bot', text: data.reply || 'Sem diagnóstico no momento.' }
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'bot', text: 'Falha de comunicação com o servidor.' }
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-[#0B0D10] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-amber-500" />
      </div>
    );
  }

  if (authStatus === 'locked') {
    return (
      <div className="min-h-screen bg-[#0B0D10] flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="bg-[#14181F] border border-zinc-800 rounded-3xl max-w-sm w-full p-7 space-y-6 shadow-2xl"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-mono-tech uppercase tracking-wider">
              <Lock className="w-3.5 h-3.5" />
              Acesso Restrito
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">AutoCheck</h1>
            <p className="text-xs text-zinc-400">
              Identifique-se para acessar a garagem e telemetria dos veículos.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Usuário
              </label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                placeholder="Seu usuário"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full bg-[#0B0D10] border border-zinc-800 text-white rounded-xl px-4 py-3 text-base sm:text-sm focus:border-amber-500 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                Senha
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full bg-[#0B0D10] border border-zinc-800 text-white rounded-xl px-4 py-3 text-base sm:text-sm focus:border-amber-500 outline-none transition"
              />
            </div>

            {loginError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-2 rounded-lg">
                {loginError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-zinc-950 font-bold py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {isLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Entrar na Garagem'}
          </button>
        </form>
      </div>
    );
  }

  if (!currentVehicle) return null;
  const totalSpent = vehicleExpenses.reduce((acc, item) => acc + item.amount, 0);

  const navItems = [
    { id: 'plan', label: 'Plano', fullLabel: 'Plano Preventivo', icon: Wrench, badge: stats.overdue },
    { id: 'fuel', label: 'Abastecer', fullLabel: 'Abastecimento & KM', icon: Fuel, badge: 0 },
    {
      id: 'expenses',
      label: 'Despesas',
      fullLabel: 'Despesas & Parcelas',
      icon: Receipt,
      badge: upcomingInstallments.length
    },
    { id: 'copilot', label: 'Copiloto', fullLabel: 'Copiloto IA', icon: Bot, badge: 0 },
    { id: 'report', label: 'Laudo', fullLabel: 'Dossiê Revenda', icon: ShieldCheck, badge: 0 }
  ] as const;

  return (
    <div className="min-h-screen bg-[#0B0D10] text-zinc-100 pb-24 md:pb-12">
      {/* Top Bar Compacta */}
      <header className="sticky top-0 z-30 bg-[#0B0D10]/90 backdrop-blur-md border-b border-zinc-800/80 no-print">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-zinc-950 font-black text-sm shadow-lg shadow-amber-500/20">
              AC
            </div>
            <span className="font-extrabold tracking-tight text-base text-white hidden sm:inline">
              AutoCheck
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-1 max-w-md justify-end">
            <select
              value={currentVehicle.id}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="bg-[#14181F] border border-zinc-800 text-xs sm:text-sm font-semibold rounded-xl px-3 py-2 text-zinc-100 focus:border-amber-500 outline-none truncate max-w-[175px] sm:max-w-[240px]"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brandModel} • {v.plate}
                </option>
              ))}
            </select>

            <button
              onClick={openEditVehicleModal}
              title="Editar ou excluir veículo"
              className="p-2.5 rounded-xl bg-[#14181F] border border-zinc-800 text-zinc-300 hover:text-amber-400 hover:border-zinc-700 transition"
            >
              <Pencil className="w-4 h-4" />
            </button>

            <button
              onClick={() => setShowNewVehicle(true)}
              className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-bold flex items-center gap-1 shrink-0 transition"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden xs:inline">Placa</span>
            </button>

            {authRequired && (
              <button
                onClick={handleLogout}
                title="Bloquear"
                className="p-2.5 rounded-xl bg-[#14181F] border border-zinc-800 text-zinc-400 hover:text-rose-400 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        {/* Cluster Principal do Veículo */}
        <section className="bg-[#14181F] border border-zinc-800/90 rounded-3xl p-5 print-light relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="inline-flex flex-col rounded-md overflow-hidden border border-zinc-400 bg-white text-zinc-950 shadow-sm shrink-0">
                  <div className="bg-[#003399] text-[7px] font-bold tracking-widest text-white text-center px-2 py-[1px]">
                    BRASIL
                  </div>
                  <div className="font-mono-tech font-bold text-xs px-2.5 py-0.5 tracking-wider">
                    {currentVehicle.plate}
                  </div>
                </div>

                <span className="text-xs font-medium text-zinc-400">
                  {currentVehicle.year} • {currentVehicle.fuel}
                  {currentVehicle.cityState ? ` • ${currentVehicle.cityState}` : ''}
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white print-light">
                {currentVehicle.brandModel}
              </h2>

              <div className="inline-flex items-center gap-2.5 bg-[#0B0D10] border border-zinc-800 rounded-2xl px-3.5 py-2 no-print">
                <Gauge className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                  KM
                </span>
                <input
                  type="number"
                  value={currentVehicle.currentKm}
                  onChange={(e) => handleUpdateKm(Number(e.target.value))}
                  className="w-28 bg-transparent font-mono-tech font-bold text-base text-amber-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <div className="bg-[#0B0D10] border border-zinc-800/90 rounded-2xl p-3.5 text-center">
                <div className="font-mono-tech text-2xl font-bold text-emerald-400">{stats.ok}</div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mt-0.5">
                  Em dia
                </div>
              </div>
              <div className="bg-[#0B0D10] border border-zinc-800/90 rounded-2xl p-3.5 text-center">
                <div className="font-mono-tech text-2xl font-bold text-amber-400">
                  {stats.warning}
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mt-0.5">
                  Próximos
                </div>
              </div>
              <div className="bg-[#0B0D10] border border-zinc-800/90 rounded-2xl p-3.5 text-center">
                <div className="font-mono-tech text-2xl font-bold text-rose-400">
                  {stats.overdue}
                </div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mt-0.5">
                  Vencidos
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 no-print">
              <button
                onClick={sendWhatsAppSummary}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp</span>
              </button>
              <button
                onClick={() => {
                  setActiveTab('report');
                  setTimeout(() => window.print(), 200);
                }}
                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Laudo PDF</span>
              </button>
            </div>
          </div>
        </section>

        {/* Navegação Desktop */}
        <nav className="hidden md:flex items-center gap-1.5 bg-[#14181F] p-1.5 rounded-2xl border border-zinc-800/90 no-print">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-bold transition ${
                  active
                    ? 'bg-amber-500 text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.fullLabel}</span>
                {tab.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono-tech ${
                      active ? 'bg-zinc-950 text-amber-400' : 'bg-rose-500 text-white'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* ABA 1: PLANO DO MANUAL */}
        {activeTab === 'plan' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base text-white">Plano de Manutenção</h3>
                <p className="text-xs text-zinc-500">
                  Perfil: <span className="uppercase text-zinc-300">{currentVehicle.engineType}</span> • O que vencer primeiro
                </p>
              </div>
              <button
                onClick={() => setShowNewItem(!showNewItem)}
                className="text-xs font-bold bg-[#14181F] hover:bg-zinc-800 border border-zinc-700 text-amber-400 px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                Item
              </button>
            </div>

            {showNewItem && (
              <form
                onSubmit={handleAddCustomItem}
                className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800 grid grid-cols-1 sm:grid-cols-5 gap-3"
              >
                <input
                  required
                  placeholder="Nome do item (ex: Correia)"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="sm:col-span-2 bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white outline-none focus:border-amber-500"
                />
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as any)}
                  className="bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                >
                  <option>Motor</option>
                  <option>Freios</option>
                  <option>Filtros</option>
                  <option>Suspensão/Pneus</option>
                  <option>Elétrica</option>
                  <option>Documentação</option>
                </select>
                <input
                  type="number"
                  placeholder="Intervalo KM"
                  value={itemKm}
                  onChange={(e) => setItemKm(e.target.value)}
                  className="bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Meses"
                    value={itemMonths}
                    onChange={(e) => setItemMonths(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                  />
                  <button
                    type="submit"
                    className="bg-amber-500 text-zinc-950 font-bold px-4 py-2.5 rounded-xl text-sm shrink-0"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {currentVehicle.maintenancePlan.map((item) => {
                const ev = evaluateItem(item, currentVehicle.currentKm);

                const barColor = {
                  ok: 'bg-emerald-500',
                  warning: 'bg-amber-500',
                  overdue: 'bg-rose-500'
                }[ev.status];

                const pillStyle = {
                  ok: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
                  warning: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
                  overdue: 'text-rose-400 bg-rose-500/10 border-rose-500/20'
                }[ev.status];

                const pillLabel = {
                  ok: 'OK',
                  warning: 'Atenção',
                  overdue: 'Vencido'
                }[ev.status];

                return (
                  <div
                    key={item.id}
                    className="bg-[#14181F] border border-zinc-800/90 rounded-2xl p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
                          {item.category}
                        </span>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${pillStyle}`}
                        >
                          {ev.status === 'overdue' && <AlertOctagon className="w-3 h-3" />}
                          {ev.status === 'warning' && <Clock className="w-3 h-3" />}
                          {pillLabel}
                        </span>
                      </div>

                      <h4 className="font-bold text-zinc-100 text-sm sm:text-base leading-snug">
                        {item.name}
                      </h4>

                      <div className="space-y-1">
                        <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${ev.wearPercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                        <div className="bg-[#0B0D10] p-2.5 rounded-xl border border-zinc-800/70">
                          <span className="text-[10px] uppercase text-zinc-500 block">
                            Limite KM
                          </span>
                          <span className="font-mono-tech font-bold text-zinc-200">
                            {item.intervalKm >= 999999
                              ? 'Por data'
                              : `${ev.nextKm.toLocaleString('pt-BR')} km`}
                          </span>
                          {item.intervalKm < 999999 && (
                            <span
                              className={`block text-[11px] mt-0.5 ${
                                ev.kmRemaining < 0 ? 'text-rose-400' : 'text-zinc-400'
                              }`}
                            >
                              {ev.kmRemaining >= 0
                                ? `Restam ${ev.kmRemaining.toLocaleString('pt-BR')} km`
                                : `Passou ${Math.abs(ev.kmRemaining).toLocaleString('pt-BR')} km`}
                            </span>
                          )}
                        </div>

                        <div className="bg-[#0B0D10] p-2.5 rounded-xl border border-zinc-800/70">
                          <span className="text-[10px] uppercase text-zinc-500 block">
                            Limite Data
                          </span>
                          <span className="font-mono-tech font-bold text-zinc-200">
                            {ev.nextDateFormatted}
                          </span>
                          <span
                            className={`block text-[11px] mt-0.5 ${
                              ev.daysRemaining < 0 ? 'text-rose-400' : 'text-zinc-400'
                            }`}
                          >
                            {ev.daysRemaining >= 0
                              ? `Em ${ev.daysRemaining} dias`
                              : `Há ${Math.abs(ev.daysRemaining)} dias`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                      <span className="text-xs text-zinc-400 font-mono-tech">
                        Est. R$ {item.estimatedCost}
                      </span>
                      <button
                        onClick={() => handleMarkDone(item)}
                        className="text-xs font-bold bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-zinc-100 px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Dar Baixa Hoje
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ABA 2: ABASTECIMENTO & CUSTO POR KM */}
        {activeTab === 'fuel' && (
          <section className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                  Média Real
                </span>
                <strong className="font-mono-tech text-xl font-bold text-white mt-1 block">
                  {fuelMetrics.avgKmL ? `${fuelMetrics.avgKmL.toFixed(2)} km/L` : '—'}
                </strong>
              </div>
              <div className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                  Custo Combustível
                </span>
                <strong className="font-mono-tech text-xl font-bold text-amber-400 mt-1 block">
                  {fuelMetrics.avgCostKm ? `R$ ${fuelMetrics.avgCostKm.toFixed(2)}/km` : '—'}
                </strong>
              </div>
              <div className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                  Custo Total (TCO)
                </span>
                <strong className="font-mono-tech text-xl font-bold text-white mt-1 block">
                  {fuelMetrics.tcoPerKm ? `R$ ${fuelMetrics.tcoPerKm.toFixed(2)}/km` : '—'}
                </strong>
              </div>
              <div className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                  Total Abastecido
                </span>
                <strong className="font-mono-tech text-xl font-bold text-white mt-1 block">
                  R${' '}
                  {fuelMetrics.totalFuelSpent.toLocaleString('pt-BR', { minimumFractionDigits: 0 })}
                </strong>
              </div>
            </div>

            {(() => {
              const gPrice = Number(compGasPrice) || 0;
              const ePrice = Number(compEthPrice) || 0;
              const gKmL = Number(compGasKmL) || 1;
              const eKmL = Number(compEthKmL) || 1;
              const gasCostKm = gPrice / gKmL;
              const ethCostKm = ePrice / eKmL;
              const parity = gPrice > 0 ? (ePrice / gPrice) * 100 : 0;
              const ethWins = ethCostKm < gasCostKm;

              return (
                <div className="bg-[#14181F] p-5 rounded-3xl border border-zinc-800 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-white text-sm">
                        Etanol vs. Gasolina — {currentVehicle.brandModel}
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Médias puxadas automaticamente da ficha do veículo e últimos abastecimentos.
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono-tech font-bold px-3 py-1.5 rounded-xl border self-start ${
                        ethWins
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      }`}
                    >
                      {ethWins
                        ? `ETANOL R$ ${ethCostKm.toFixed(2)}/km`
                        : `GASOLINA R$ ${gasCostKm.toFixed(2)}/km`}{' '}
                      ({parity.toFixed(0)}%)
                    </span>
                  </div>

                  {/* Seletor de Ciclo */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'city', label: 'Urbano (INMETRO)' },
                      { id: 'mixed', label: 'Misto 50/50' },
                      { id: 'highway', label: 'Estrada' },
                      { id: 'real', label: 'Média Real Bomba' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setCompDriveMode(mode.id as any)}
                        className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg transition ${
                          compDriveMode === mode.id
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-[#0B0D10] text-zinc-400 hover:text-zinc-200 border border-zinc-800'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="text-zinc-400 block mb-1">Gasolina (R$/L)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={compGasPrice}
                        onChange={(e) => setCompGasPrice(e.target.value)}
                        className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 font-mono-tech font-bold text-white text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-zinc-400 block mb-1">Média Gas. (km/L)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={compGasKmL}
                        onChange={(e) => setCompGasKmL(e.target.value)}
                        className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 font-mono-tech font-bold text-white text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-zinc-400 block mb-1">Etanol (R$/L)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={compEthPrice}
                        onChange={(e) => setCompEthPrice(e.target.value)}
                        className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 font-mono-tech font-bold text-white text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-zinc-400 block mb-1">Média Eta. (km/L)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={compEthKmL}
                        onChange={(e) => setCompEthKmL(e.target.value)}
                        className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 font-mono-tech font-bold text-white text-base sm:text-sm"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            <form
              onSubmit={handleAddFuelLog}
              className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
            >
              <div className="col-span-2 sm:col-span-1">
                <label className="text-[11px] text-zinc-400 block mb-1">Combustível</label>
                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelLog['fuelType'])}
                  className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                >
                  <option>Gasolina Comum</option>
                  <option>Gasolina Aditivada</option>
                  <option>Etanol</option>
                  <option>Diesel</option>
                  <option>GNV</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Litros</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="38.50"
                  value={fuelLiters}
                  onChange={(e) => setFuelLiters(e.target.value)}
                  className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">Preço/L</label>
                <input
                  required
                  type="number"
                  step="0.001"
                  placeholder="6.19"
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(e.target.value)}
                  className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1">KM Atual</label>
                <input
                  required
                  type="number"
                  placeholder={String(currentVehicle.currentKm)}
                  value={fuelKm}
                  onChange={(e) => setFuelKm(e.target.value)}
                  className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-300 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fuelFullTank}
                  onChange={(e) => setFuelFullTank(e.target.checked)}
                  className="rounded accent-amber-500 w-4 h-4"
                />
                Tanque cheio
              </label>
              <button
                type="submit"
                className="col-span-2 sm:col-span-1 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-xl px-4 py-2.5 text-sm transition"
              >
                Lançar
              </button>
            </form>

            <div className="bg-[#14181F] rounded-2xl border border-zinc-800 overflow-hidden">
              <div className="p-4 border-b border-zinc-800 font-bold text-xs uppercase tracking-wider text-zinc-400">
                Registros de Abastecimento ({fuelMetrics.list.length})
              </div>
              {fuelMetrics.list.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-500">
                  Lance dois abastecimentos de tanque cheio para calcular a média km/L automaticamente.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/80">
                  {fuelMetrics.list.map((log) => (
                    <div key={log.id} className="p-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-zinc-200">{log.fuelType}</span>
                          {log.kmPerLiter && (
                            <span className="font-mono-tech text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2 py-0.5 rounded-md">
                              {log.kmPerLiter.toFixed(2)} km/L • R$ {log.costPerKm?.toFixed(2)}/km
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 mt-1 font-mono-tech">
                          {new Date(log.date + 'T12:00:00').toLocaleDateString('pt-BR')} •{' '}
                          {log.kmAtTime.toLocaleString('pt-BR')} km • {log.liters.toFixed(1)}L
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-tech font-bold text-white text-sm">
                          R$ {log.totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        <button
                          onClick={() => handleDeleteFuelLog(log.id)}
                          className="text-zinc-600 hover:text-rose-400 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ABA 3: DESPESAS, SERVIÇOS & LEMBRETES DE PARCELAS */}
        {activeTab === 'expenses' &&
          (() => {
            const todayStr = new Date().toISOString().split('T')[0];

            const sumOficina = vehicleExpenses
              .filter((e) => e.category === 'Revisão/Oficina')
              .reduce((acc, e) => acc + e.amount, 0);
            const sumDocs = vehicleExpenses
              .filter((e) => e.category === 'IPVA/Licenciamento' || e.category === 'Seguro/Multas')
              .reduce((acc, e) => acc + e.amount, 0);
            const sumEstetica = vehicleExpenses
              .filter(
                (e) => e.category === 'Estética/Cuidados' || e.category === 'Acessórios/Outros'
              )
              .reduce((acc, e) => acc + e.amount, 0);

            const totalFutureInstallments = upcomingInstallments.reduce(
              (acc, e) => acc + e.amount,
              0
            );

            const filteredExpenses =
              expFilter === 'Todos'
                ? vehicleExpenses
                : expFilter === 'Parcelas Futuras'
                ? upcomingInstallments
                : vehicleExpenses.filter((e) => e.category === expFilter);

            const perInstallmentPreview =
              Number(expAmount) > 0 && expInstallments > 1
                ? Number(expAmount) / expInstallments
                : null;

            return (
              <section className="space-y-5">
                {upcomingInstallments.length > 0 && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="w-5 h-5 text-amber-400 shrink-0" />
                        <div>
                          <h3 className="font-bold text-sm text-amber-300">
                            Lembrete de Parcelas a Vencer ({upcomingInstallments.length})
                          </h3>
                          <p className="text-xs text-amber-200/80">
                            Próximo vencimento em{' '}
                            <strong className="font-mono-tech">
                              {new Date(
                                upcomingInstallments[0].date + 'T12:00:00'
                              ).toLocaleDateString('pt-BR')}
                            </strong>{' '}
                            • Saldo futuro:{' '}
                            <strong className="font-mono-tech">
                              R${' '}
                              {totalFutureInstallments.toLocaleString('pt-BR', {
                                minimumFractionDigits: 2
                              })}
                            </strong>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={sendInstallmentReminderWhatsApp}
                        className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Enviar Lembrete WhatsApp
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {upcomingInstallments.slice(0, 3).map((inst) => (
                        <div
                          key={inst.id}
                          className="bg-[#0B0D10]/80 border border-amber-500/20 rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="truncate">
                            <span className="font-mono-tech text-[11px] text-amber-400 block">
                              {new Date(inst.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                            </span>
                            <span className="text-zinc-200 font-medium truncate block">
                              {inst.description}
                            </span>
                          </div>
                          <span className="font-mono-tech font-bold text-white shrink-0">
                            R$ {inst.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-[#14181F] border border-zinc-800 rounded-2xl p-4 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-white text-sm">
                        Despesas & Serviços (exceto combustível)
                      </h3>
                      <p className="text-xs text-zinc-400">
                        Lance revisões, IPVA, seguro ou estética à vista ou parcelado (1x a 12x).
                      </p>
                    </div>
                    <div className="bg-[#0B0D10] border border-zinc-800 px-3.5 py-2 rounded-xl shrink-0">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Total Registrado
                      </span>
                      <span className="font-mono-tech font-bold text-base text-amber-400">
                        R$ {totalSpent.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-[#0B0D10] border border-zinc-800/80 rounded-xl p-3">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Oficina & Peças
                      </span>
                      <strong className="font-mono-tech text-sm sm:text-base text-zinc-100 mt-0.5 block">
                        R$ {sumOficina.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    <div className="bg-[#0B0D10] border border-zinc-800/80 rounded-xl p-3">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        IPVA & Seguro
                      </span>
                      <strong className="font-mono-tech text-sm sm:text-base text-zinc-100 mt-0.5 block">
                        R$ {sumDocs.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                    <div className="bg-[#0B0D10] border border-zinc-800/80 rounded-xl p-3">
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                        Estética & Extras
                      </span>
                      <strong className="font-mono-tech text-sm sm:text-base text-zinc-100 mt-0.5 block">
                        R$ {sumEstetica.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                </div>

                <form
                  onSubmit={handleAddExpense}
                  className="bg-[#14181F] p-4 rounded-2xl border border-zinc-800 grid grid-cols-2 sm:grid-cols-6 gap-3 items-end"
                >
                  <div className="col-span-2 sm:col-span-2">
                    <label className="text-[11px] text-zinc-400 block mb-1">Categoria</label>
                    <select
                      value={expCategory}
                      onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                    >
                      <option value="Revisão/Oficina">Revisão / Oficina / Peças</option>
                      <option value="IPVA/Licenciamento">IPVA / Licenciamento</option>
                      <option value="Seguro/Multas">Seguro / Multas</option>
                      <option value="Estética/Cuidados">Estética / Lavagem / Selante</option>
                      <option value="Acessórios/Outros">Acessórios / Outros</option>
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-2">
                    <label className="text-[11px] text-zinc-400 block mb-1">
                      Descrição do Serviço
                    </label>
                    <input
                      required
                      placeholder="Ex: IPVA 2027 / Seguro / Revisão"
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">1º Vencimento</label>
                    <input
                      type="date"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Valor Total (R$)</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-2">
                    <label className="text-[11px] text-zinc-400 block mb-1">Parcelamento</label>
                    <select
                      value={expInstallments}
                      onChange={(e) => setExpInstallments(Number(e.target.value))}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2.5 text-base sm:text-sm text-white font-mono-tech"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? '1x (À vista)' : `${n}x mensais`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="col-span-2 sm:col-span-4 flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-400 font-mono-tech">
                      {perInstallmentPreview
                        ? `${expInstallments}x de R$ ${perInstallmentPreview.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2
                          })}`
                        : 'Lançamento único'}
                    </span>
                    <button
                      type="submit"
                      className="bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold rounded-xl px-5 py-2.5 text-sm transition"
                    >
                      {expInstallments > 1 ? `Gerar ${expInstallments} Parcelas` : 'Registrar'}
                    </button>
                  </div>
                </form>

                <div className="bg-[#14181F] rounded-2xl border border-zinc-800 overflow-hidden">
                  <div className="p-3.5 border-b border-zinc-800 flex flex-wrap items-center gap-1.5">
                    {[
                      'Todos',
                      'Parcelas Futuras',
                      'Revisão/Oficina',
                      'IPVA/Licenciamento',
                      'Seguro/Multas',
                      'Estética/Cuidados',
                      'Acessórios/Outros'
                    ].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setExpFilter(cat)}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition ${
                          expFilter === cat
                            ? 'bg-amber-500 text-zinc-950'
                            : 'bg-[#0B0D10] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {filteredExpenses.length === 0 ? (
                    <p className="p-8 text-center text-xs text-zinc-500">
                      Nenhum lançamento encontrado neste filtro.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-800/80">
                      {filteredExpenses.map((exp) => {
                        const isScheduled = exp.date > todayStr;
                        return (
                          <div key={exp.id} className="p-4 flex items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                                  {exp.category}
                                </span>
                                {isScheduled && (
                                  <span className="text-[10px] font-bold text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded">
                                    A Vencer
                                  </span>
                                )}
                              </div>
                              <p className="font-semibold text-zinc-100 text-sm mt-1">
                                {exp.description}
                              </p>
                              <span className="text-xs text-zinc-500 font-mono-tech">
                                {new Date(exp.date + 'T12:00:00').toLocaleDateString('pt-BR')} •{' '}
                                {exp.kmAtTime.toLocaleString('pt-BR')} km
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-mono-tech font-bold text-white text-sm">
                                R$ {exp.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </span>
                              <button
                                onClick={() => handleDeleteExpense(exp.id)}
                                className="text-zinc-600 hover:text-rose-400 p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            );
          })()}

        {/* ABA 4: COPILOTO MECÂNICO */}
        {activeTab === 'copilot' && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Consultas Rápidas
              </h3>
              {[
                'Luz amarela da injeção acendeu no painel',
                'Chiado agudo ao pisar no freio',
                'Qual óleo usar e quando trocar no meu carro?',
                'Checklist preventivo antes de pegar estrada'
              ].map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => handleAskCopilot(q)}
                  className="w-full text-left text-xs bg-[#14181F] hover:border-amber-500/50 border border-zinc-800 p-3.5 rounded-2xl transition text-zinc-200 font-medium flex items-center justify-between gap-2"
                >
                  <span>{q}</span>
                  <ChevronRight className="w-4 h-4 text-zinc-600 shrink-0" />
                </button>
              ))}
            </div>

            <div className="md:col-span-2 bg-[#14181F] rounded-3xl border border-zinc-800 flex flex-col h-[430px]">
              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {chatMessages.map((m, i) => (
                  <div
                    key={i}
                    className={`p-3.5 rounded-2xl text-sm whitespace-pre-line max-w-[88%] ${
                      m.role === 'user'
                        ? 'bg-amber-500 text-zinc-950 font-medium ml-auto'
                        : 'bg-[#0B0D10] border border-zinc-800 text-zinc-200'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
                {isThinking && (
                  <div className="text-xs text-amber-400 font-mono-tech">
                    Analisando telemetria...
                  </div>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskCopilot();
                }}
                className="p-3 border-t border-zinc-800 flex gap-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Descreva um sintoma ou dúvida..."
                  className="flex-1 bg-[#0B0D10] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-2.5 rounded-xl font-bold transition"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </section>
        )}

        {/* ABA 5: DOSSIÊ / LAUDO REVENDA */}
        {activeTab === 'report' && (
          <section className="bg-[#14181F] print-light rounded-3xl border border-zinc-800 p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-4 border-b border-zinc-800 print-light pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-white print-light">
                  Dossiê de Manutenção & Saúde Veicular
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {currentVehicle.brandModel} • Placa {currentVehicle.plate} •{' '}
                  {currentVehicle.currentKm.toLocaleString('pt-BR')} km
                </p>
              </div>
              <div className="sm:text-right">
                <span className="text-[11px] uppercase tracking-wider text-zinc-500 block">
                  Projeção Anual Preventiva
                </span>
                <span className="font-mono-tech text-lg font-bold text-amber-400 inline-flex items-center gap-1">
                  <TrendingUp className="w-4 h-4" />
                  R$ {stats.annualForecast.toLocaleString('pt-BR')}/ano
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                    <th className="py-2.5">Data</th>
                    <th className="py-2.5">KM</th>
                    <th className="py-2.5">Serviço / Despesa</th>
                    <th className="py-2.5 text-right">Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {vehicleExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 font-mono-tech text-xs">
                        {new Date(e.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-2.5 font-mono-tech text-xs">
                        {e.kmAtTime.toLocaleString('pt-BR')} km
                      </td>
                      <td className="py-2.5">{e.description}</td>
                      <td className="py-2.5 text-right font-mono-tech font-bold">
                        R$ {e.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Tab Bar Fixa */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#14181F]/95 backdrop-blur-lg border-t border-zinc-800 px-2 pt-2 pb-safe no-print">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                  active ? 'text-amber-400' : 'text-zinc-500 active:text-zinc-300'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[10px] font-bold mt-1">{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="absolute top-1 right-3 w-2 h-2 rounded-full bg-rose-500" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal Busca por Placa */}
      {showNewVehicle && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
          <form
            onSubmit={handleCreateVehicle}
            className="bg-[#14181F] border border-zinc-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-extrabold text-lg text-white">Adicionar Veículo pela Placa</h3>

            <div>
              <label className="text-xs font-semibold text-zinc-400">Placa Mercosul ou Antiga</label>
              <div className="flex gap-2 mt-1.5">
                <input
                  required
                  maxLength={8}
                  placeholder="ABC1D23"
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                  className="flex-1 bg-[#0B0D10] border border-zinc-700 rounded-xl px-3.5 py-2.5 text-base font-mono-tech font-bold uppercase tracking-widest text-white outline-none focus:border-amber-500"
                />
                <button
                  type="button"
                  onClick={handleSearchPlate}
                  disabled={isSearchingPlate}
                  className="bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSearchingPlate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Buscar
                </button>
              </div>
              {plateError && <p className="text-xs text-rose-400 mt-1.5">{plateError}</p>}
            </div>

            {plateLookupDone && (
              <div className="space-y-3 pt-3 border-t border-zinc-800">
                <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {plateSourceBadge === 'detran_api'
                      ? 'Dados recuperados da base veicular.'
                      : 'Placa validada. Confirme o modelo e KM.'}
                  </span>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-400">Marca / Modelo</label>
                  <input
                    required
                    placeholder="Ex: Renault Logan Expression 1.6"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white mt-1"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-zinc-400">Ano</label>
                    <input
                      value={newYear}
                      onChange={(e) => setNewYear(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-zinc-400">Motorização</label>
                    <select
                      value={newEngineType}
                      onChange={(e) => setNewEngineType(e.target.value as EngineProfile)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white mt-1"
                    >
                      <option value="aspirado">Aspirado (1.0 / 1.6)</option>
                      <option value="turbo">Turbo (TSI / T200)</option>
                      <option value="flex_antigo">Correia / Pré-2016</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-400">KM Atual</label>
                  <input
                    required
                    type="number"
                    placeholder="Ex: 58000"
                    value={newKm}
                    onChange={(e) => setNewKm(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3.5 py-2.5 text-base sm:text-sm font-mono-tech font-bold text-amber-400 mt-1"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetVehicleModal}
                className="px-4 py-2.5 text-sm text-zinc-400 hover:text-white rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!plateLookupDone}
                className="px-5 py-2.5 text-sm bg-amber-500 text-zinc-950 font-bold rounded-xl hover:bg-amber-400 disabled:opacity-40"
              >
                Criar Plano
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Editar / Excluir Veículo + Médias INMETRO */}
      {showEditVehicle && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
          <form
            onSubmit={handleSaveEditVehicle}
            className="bg-[#14181F] border border-zinc-800 rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg text-white">Configurar Veículo</h3>
              <button
                type="button"
                onClick={handleDeleteVehicle}
                className="text-xs font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-xl flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-400">Placa</label>
                  <input
                    required
                    maxLength={8}
                    value={editPlate}
                    onChange={(e) => setEditPlate(e.target.value.toUpperCase())}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm font-mono-tech uppercase text-white mt-1"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-zinc-400">Marca / Modelo</label>
                  <input
                    required
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm text-white mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-400">Ano</label>
                  <input
                    value={editYear}
                    onChange={(e) => setEditYear(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm text-white mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-zinc-400">Combustível</label>
                  <input
                    value={editFuel}
                    onChange={(e) => setEditFuel(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm text-white mt-1"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-zinc-400">Motorização</label>
                  <select
                    value={editEngineType}
                    onChange={(e) => setEditEngineType(e.target.value as EngineProfile)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm text-white mt-1"
                  >
                    <option value="aspirado">Aspirado (1.0 / 1.6)</option>
                    <option value="turbo">Turbo (TSI / T200)</option>
                    <option value="flex_antigo">Correia / Pré-2016</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-zinc-400">Hodômetro (km)</label>
                  <input
                    type="number"
                    value={editKm}
                    onChange={(e) => setEditKm(e.target.value)}
                    className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 text-base sm:text-sm font-mono-tech font-bold text-amber-400 mt-1"
                  />
                </div>
              </div>

              {/* Médias de Referência INMETRO / Ficha Técnica */}
              <div className="pt-2 border-t border-zinc-800">
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 block mb-2">
                  Consumo de Referência (km/L)
                </span>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="text-zinc-500 block">Gasolina Cidade</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editGasCityKmL}
                      onChange={(e) => setEditGasCityKmL(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 font-mono-tech text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-500 block">Etanol Cidade</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editEthCityKmL}
                      onChange={(e) => setEditEthCityKmL(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 font-mono-tech text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-500 block">Gasolina Estrada</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editGasHwyKmL}
                      onChange={(e) => setEditGasHwyKmL(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 font-mono-tech text-white mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-500 block">Etanol Estrada</label>
                    <input
                      type="number"
                      step="0.1"
                      value={editEthHwyKmL}
                      onChange={(e) => setEditEthHwyKmL(e.target.value)}
                      className="w-full bg-[#0B0D10] border border-zinc-800 rounded-xl px-3 py-2 font-mono-tech text-white mt-1"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditVehicle(false)}
                className="px-4 py-2.5 text-sm text-zinc-400 hover:text-white rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm bg-amber-500 text-zinc-950 font-bold rounded-xl hover:bg-amber-400"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
