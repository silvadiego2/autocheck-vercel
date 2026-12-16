import React, { useState, useEffect, useMemo } from 'react';
import {
  Car,
  Wrench,
  Plus,
  Receipt,
  Bot,
  MessageCircle,
  Printer,
  Gauge,
  Trash2,
  RefreshCw,
  Send,
  ShieldCheck,
  TrendingUp,
  Search,
  Loader2,
  CheckCircle2,
  Lock,
  LogOut,
  Fuel,
  Pencil
} from 'lucide-react';
import {
  Vehicle,
  MaintenanceItem,
  ExpenseRecord,
  FuelLog,
  MaintenanceStatus,
  EngineProfile
} from './types';
import { createPlanByProfile } from './data/defaultPlans';

const STORAGE_VEHICLES = 'autocheck_vehicles_v3';
const STORAGE_EXPENSES = 'autocheck_expenses_v3';
const STORAGE_FUEL = 'autocheck_fuel_v3';

function evaluateItem(item: MaintenanceItem, currentKm: number) {
  const nextKm = item.lastDoneKm + item.intervalKm;
  const kmRemaining = nextKm - currentKm;

  const lastDate = new Date(item.lastDoneDate + 'T12:00:00');
  const nextDate = new Date(lastDate);
  nextDate.setMonth(nextDate.getMonth() + item.intervalMonths);

  const today = new Date();
  const daysRemaining = Math.ceil((nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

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
  // Autenticação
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

  // Modal de Cadastro com Busca por Placa (/api/placa)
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

  // Modal de Edição / Exclusão de Veículo
  const [showEditVehicle, setShowEditVehicle] = useState(false);
  const [editPlate, setEditPlate] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editYear, setEditYear] = useState('');
  const [editFuel, setEditFuel] = useState('');
  const [editEngineType, setEditEngineType] = useState<EngineProfile>('aspirado');
  const [editKm, setEditKm] = useState('');
  const [editMonthlyAvgKm, setEditMonthlyAvgKm] = useState('');

  // Novo Item Preventivo
  const [showNewItem, setShowNewItem] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<MaintenanceItem['category']>('Motor');
  const [itemKm, setItemKm] = useState('10000');
  const [itemMonths, setItemMonths] = useState('12');
  const [itemCost, setItemCost] = useState('250');

  // Abastecimento & Comparador
  const [fuelType, setFuelType] = useState<FuelLog['fuelType']>('Gasolina Comum');
  const [fuelLiters, setFuelLiters] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [fuelKm, setFuelKm] = useState('');
  const [fuelFullTank, setFuelFullTank] = useState(true);

  const [compGasPrice, setCompGasPrice] = useState('6.19');
  const [compEthPrice, setCompEthPrice] = useState('4.19');
  const [compGasKmL, setCompGasKmL] = useState('13.5');
  const [compEthKmL, setCompEthKmL] = useState('9.4');

  // Gastos
  const [expDesc, setExpDesc] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('Revisão/Oficina');
  const [expAmount, setExpAmount] = useState('');

  // Copiloto IA (/api/copilot)
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'bot'; text: string }[]>([
    {
      role: 'bot',
      text: 'Olá! Sou seu Copiloto Mecânico conectado ao servidor. Pergunte sobre luzes do painel, barulhos ou prazos do seu veículo.'
    }
  ]);
  const [isThinking, setIsThinking] = useState(false);

  // Verifica sessão ao abrir o app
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

  // Carregamento inicial do Postgres da Vercel após desbloquear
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
      setLoginError('Erro ao conectar com o servidor.');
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
      setPlateError('Digite os 7 caracteres da placa (ex: ABC1D23).');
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
        setPlateError(data.error || 'Não foi possível validar a placa.');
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
    setEditPlate(currentVehicle.plate);
    setEditModel(currentVehicle.brandModel);
    setEditYear(currentVehicle.year);
    setEditFuel(currentVehicle.fuel);
    setEditEngineType(currentVehicle.engineType);
    setEditKm(String(currentVehicle.currentKm));
    setEditMonthlyAvgKm(String(currentVehicle.monthlyAvgKm || 1000));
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
      monthlyAvgKm: Math.max(100, Number(editMonthlyAvgKm) || 1000)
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
    const rec: ExpenseRecord = {
      id: crypto.randomUUID(),
      vehicleId: currentVehicle.id,
      date: new Date().toISOString().split('T')[0],
      category: expCategory,
      description: expDesc,
      amount: Number(expAmount),
      kmAtTime: currentVehicle.currentKm
    };
    setExpenses((prev) => [rec, ...prev]);
    syncGarage('ADD_EXPENSE', { expense: rec });
    setExpDesc('');
    setExpAmount('');
  };

  const handleDeleteExpense = (expenseId: string) => {
    setExpenses((prev) => prev.filter((item) => item.id !== expenseId));
    syncGarage('DELETE_EXPENSE', { expenseId });
  };

  const sendWhatsAppSummary = () => {
    if (!currentVehicle) return;
    const alerts = currentVehicle.maintenancePlan
      .map((item) => ({ item, ev: evaluateItem(item, currentVehicle.currentKm) }))
      .filter(({ ev }) => ev.status !== 'ok');

    let msg = `*AutoCheck — Plano Preventivo*\n`;
    msg += `Veículo: *${currentVehicle.brandModel}* (${currentVehicle.plate})\n`;
    msg += `Hodômetro atual: ${currentVehicle.currentKm.toLocaleString('pt-BR')} km\n\n`;

    if (alerts.length === 0) {
      msg += `Tudo em dia conforme o plano do manual!`;
    } else {
      msg += `*Itens próximos ou vencidos:*\n`;
      alerts.forEach(({ item, ev }) => {
        const tag = ev.status === 'overdue' ? '[ATRASADO]' : '[PRÓXIMO]';
        msg += `${tag} ${item.name} — Vence em ${ev.nextKm.toLocaleString('pt-BR')} km ou ${ev.nextDateFormatted}\n`;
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
        { role: 'bot', text: data.reply || 'Não consegui analisar agora.' }
      ]);
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { role: 'bot', text: 'Erro de comunicação com o servidor Vercel.' }
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  if (authStatus === 'checking') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (authStatus === 'locked') {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <form
          onSubmit={handleUnlock}
          className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-5 shadow-2xl"
        >
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="bg-emerald-100 text-emerald-700 p-3 rounded-2xl">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Acesso ao AutoCheck</h1>
            <p className="text-xs text-slate-500">
              Informe seu usuário e senha configurados na Vercel.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Usuário ou E-mail
              </label>
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                placeholder="Seu usuário"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Senha</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {loginError && <p className="text-xs text-rose-600 font-medium">{loginError}</p>}
          </div>

          <button
            type="submit"
            disabled={isLoggingIn}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 rounded-xl text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            {isLoggingIn ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Entrar na Garagem'}
          </button>
        </form>
      </div>
    );
  }

  if (!currentVehicle) return null;
  const totalSpent = vehicleExpenses.reduce((acc, item) => acc + item.amount, 0);

  return (
    <div className="min-h-screen pb-16">
      {/* Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800 no-print">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="bg-emerald-500 p-2 rounded-xl text-slate-950">
              <Car className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight leading-none">AutoCheck</h1>
              <span className="text-xs text-slate-400">Consulta DETRAN & Plano Preventivo</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={currentVehicle.id}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="bg-slate-800 border border-slate-700 text-sm rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brandModel} ({v.plate})
                </option>
              ))}
            </select>
            <button
              onClick={openEditVehicleModal}
              title="Editar ou excluir veículo atual"
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 p-2 rounded-lg transition"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowNewVehicle(true)}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5"
            >
              <Search className="w-4 h-4" />
              <span>Buscar Placa</span>
            </button>
            {authRequired && (
              <button
                onClick={handleLogout}
                title="Sair / Bloquear"
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-2 rounded-lg transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-6 space-y-6">
        {/* Card do Veículo */}
        <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 text-xs font-mono font-bold bg-slate-100 border border-slate-300 rounded text-slate-800">
                {currentVehicle.plate}
              </span>
              <span className="text-xs text-slate-500">
                {currentVehicle.year} • {currentVehicle.fuel}
                {currentVehicle.cityState ? ` • ${currentVehicle.cityState}` : ''}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900">{currentVehicle.brandModel}</h2>

            <div className="pt-2 flex items-center gap-2 no-print">
              <Gauge className="w-4 h-4 text-emerald-600" />
              <label className="text-xs font-medium text-slate-600">Hodômetro atual (km):</label>
              <input
                type="number"
                value={currentVehicle.currentKm}
                onChange={(e) => handleUpdateKm(Number(e.target.value))}
                className="w-32 border border-slate-300 rounded-lg px-2.5 py-1 text-sm font-semibold text-slate-900 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
              <div className="text-2xl font-bold text-emerald-700">{stats.ok}</div>
              <div className="text-xs font-medium text-emerald-800">Em dia</div>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
              <div className="text-2xl font-bold text-amber-700">{stats.warning}</div>
              <div className="text-xs font-medium text-amber-800">Próximos</div>
            </div>
            <div className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">
              <div className="text-2xl font-bold text-rose-700">{stats.overdue}</div>
              <div className="text-xs font-medium text-rose-800">Atrasados</div>
            </div>
          </div>

          <div className="flex flex-col gap-2 no-print">
            <button
              onClick={sendWhatsAppSummary}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 transition"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar Alerta WhatsApp
            </button>
            <button
              onClick={() => {
                setActiveTab('report');
                setTimeout(() => window.print(), 200);
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium px-4 py-2 rounded-xl flex items-center justify-center gap-2 transition"
            >
              <Printer className="w-4 h-4" />
              Laudo PDF Revenda
            </button>
          </div>
        </section>

        {/* Navegação */}
        <nav className="flex gap-2 border-b border-slate-200 overflow-x-auto no-print">
          {[
            { id: 'plan', label: 'Plano do Manual', icon: Wrench },
            { id: 'fuel', label: 'Abastecimento & KM', icon: Fuel },
            { id: 'expenses', label: 'Gastos & Histórico', icon: Receipt },
            { id: 'copilot', label: 'Copiloto Mecânico', icon: Bot },
            { id: 'report', label: 'Dossiê / Previsão', icon: ShieldCheck }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                  active
                    ? 'border-emerald-600 text-emerald-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* ABA 1: PLANO DO MANUAL */}
        {activeTab === 'plan' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">
                Cronograma Preventivo ({currentVehicle.engineType.toUpperCase()})
              </h3>
              <button
                onClick={() => setShowNewItem(!showNewItem)}
                className="text-sm bg-slate-900 text-white px-3 py-1.5 rounded-lg hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Novo Item
              </button>
            </div>

            {showNewItem && (
              <form
                onSubmit={handleAddCustomItem}
                className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3"
              >
                <input
                  required
                  placeholder="Ex: Fluido Câmbio"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="sm:col-span-2 border rounded-lg px-3 py-2 text-sm"
                />
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value as any)}
                  className="border rounded-lg px-3 py-2 text-sm"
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
                  placeholder="A cada (km)"
                  value={itemKm}
                  onChange={(e) => setItemKm(e.target.value)}
                  className="border rounded-lg px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Meses"
                    value={itemMonths}
                    onChange={(e) => setItemMonths(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="bg-emerald-600 text-white px-4 py-2 rounded-lg text-sm font-medium"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {currentVehicle.maintenancePlan.map((item) => {
                const ev = evaluateItem(item, currentVehicle.currentKm);
                const badgeStyles = {
                  ok: 'bg-emerald-100 text-emerald-800 border-emerald-200',
                  warning: 'bg-amber-100 text-amber-800 border-amber-200',
                  overdue: 'bg-rose-100 text-rose-800 border-rose-200'
                }[ev.status];

                const badgeLabel = {
                  ok: 'Em dia',
                  warning: 'Próximo do prazo',
                  overdue: 'Vencido / Atrasado'
                }[ev.status];

                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                          {item.category}
                        </span>
                        <span
                          className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${badgeStyles}`}
                        >
                          {badgeLabel}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 mt-1">{item.name}</h4>

                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg">
                        <div>
                          <span className="block text-slate-400">Vence por KM:</span>
                          <strong className="text-slate-800">
                            {item.intervalKm >= 999999
                              ? 'Apenas por data'
                              : `${ev.nextKm.toLocaleString('pt-BR')} km (${
                                  ev.kmRemaining >= 0
                                    ? `faltam ${ev.kmRemaining.toLocaleString('pt-BR')} km`
                                    : `passou ${Math.abs(ev.kmRemaining).toLocaleString('pt-BR')} km`
                                })`}
                          </strong>
                        </div>
                        <div>
                          <span className="block text-slate-400">Vence por Data:</span>
                          <strong className="text-slate-800">
                            {ev.nextDateFormatted} ({ev.daysRemaining} dias)
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-xs text-slate-500">
                        Estimativa: <strong>R$ {item.estimatedCost}</strong>
                      </span>
                      <button
                        onClick={() => handleMarkDone(item)}
                        className="text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Marcar como Feito Hoje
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
          <section className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Média Real (Tanque Cheio)</span>
                <strong className="text-xl font-bold text-slate-900">
                  {fuelMetrics.avgKmL ? `${fuelMetrics.avgKmL.toFixed(2)} km/L` : '—'}
                </strong>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Custo Combustível / KM</span>
                <strong className="text-xl font-bold text-emerald-700">
                  {fuelMetrics.avgCostKm ? `R$ ${fuelMetrics.avgCostKm.toFixed(2)}/km` : '—'}
                </strong>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Custo Total (Fuel + Oficina)</span>
                <strong className="text-xl font-bold text-slate-900">
                  {fuelMetrics.tcoPerKm ? `R$ ${fuelMetrics.tcoPerKm.toFixed(2)}/km` : '—'}
                </strong>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <span className="text-xs text-slate-500 block">Total Abastecido</span>
                <strong className="text-xl font-bold text-slate-900">
                  R$ {fuelMetrics.totalFuelSpent.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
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
                <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">
                        Comparador Real: Etanol vs. Gasolina (Custo por KM)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Calcula pelo rendimento real do veículo em vez da regra genérica de 70%.
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold px-3 py-1.5 rounded-full ${
                        ethWins
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {ethWins
                        ? `Compensa ETANOL (R$ ${ethCostKm.toFixed(2)}/km vs R$ ${gasCostKm.toFixed(2)}/km)`
                        : `Compensa GASOLINA (R$ ${gasCostKm.toFixed(2)}/km vs R$ ${ethCostKm.toFixed(2)}/km)`}{' '}
                      • Relação {parity.toFixed(0)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="text-slate-500 block mb-1">Preço Gasolina (R$/L)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={compGasPrice}
                        onChange={(e) => setCompGasPrice(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Média Gasolina (km/L)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={compGasKmL}
                        onChange={(e) => setCompGasKmL(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Preço Etanol (R$/L)</label>
                      <input
                        type="number"
                        step="0.01"
                        value={compEthPrice}
                        onChange={(e) => setCompEthPrice(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Média Etanol (km/L)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={compEthKmL}
                        onChange={(e) => setCompEthKmL(e.target.value)}
                        className="w-full border rounded-lg px-3 py-2 font-semibold"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            <form
              onSubmit={handleAddFuelLog}
              className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="text-xs text-slate-500 block mb-1">Combustível</label>
                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as FuelLog['fuelType'])}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  <option>Gasolina Comum</option>
                  <option>Gasolina Aditivada</option>
                  <option>Etanol</option>
                  <option>Diesel</option>
                  <option>GNV</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Litros</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder="38.50"
                  value={fuelLiters}
                  onChange={(e) => setFuelLiters(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Preço/L (R$)</label>
                <input
                  required
                  type="number"
                  step="0.001"
                  placeholder="6.19"
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs text-slate-500 block mb-1">Hodômetro (km)</label>
                <input
                  required
                  type="number"
                  placeholder={String(currentVehicle.currentKm)}
                  value={fuelKm}
                  onChange={(e) => setFuelKm(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={fuelFullTank}
                  onChange={(e) => setFuelFullTank(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                Tanque cheio
              </label>
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2 text-sm"
              >
                Registrar
              </button>
            </form>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200 font-semibold text-sm text-slate-700">
                Histórico de Abastecimentos ({fuelMetrics.list.length})
              </div>
              {fuelMetrics.list.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Registre ao menos dois abastecimentos de tanque cheio para calcular automaticamente a média km/L e o custo por km.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {fuelMetrics.list.map((log) => (
                    <div key={log.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold bg-slate-100 text-slate-800 px-2 py-0.5 rounded">
                            {log.fuelType}
                          </span>
                          {log.kmPerLiter && (
                            <span className="text-xs font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">
                              {log.kmPerLiter.toFixed(2)} km/L • R$ {log.costPerKm?.toFixed(2)}/km
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {new Date(log.date + 'T12:00:00').toLocaleDateString('pt-BR')} •{' '}
                          {log.kmAtTime.toLocaleString('pt-BR')} km • {log.liters.toFixed(2)} L a R${' '}
                          {log.pricePerLiter.toFixed(2)}/L
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900 text-sm">
                          R$ {log.totalAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        <button
                          onClick={() => handleDeleteFuelLog(log.id)}
                          className="text-slate-400 hover:text-rose-600"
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

        {/* ABA 3: GASTOS */}
        {activeTab === 'expenses' && (
          <section className="space-y-6">
            <form
              onSubmit={handleAddExpense}
              className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3"
            >
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as any)}
                className="border rounded-lg px-3 py-2 text-sm"
              >
                <option>Revisão/Oficina</option>
                <option>Combustível</option>
                <option>IPVA/Licenciamento</option>
                <option>Estética/Cuidados</option>
                <option>Seguro/Outros</option>
              </select>
              <input
                required
                placeholder="Descrição (ex: Alinhamento / IPVA)"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                className="sm:col-span-2 border rounded-lg px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                step="0.01"
                placeholder="Valor (R$)"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                className="border rounded-lg px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg px-4 py-2 text-sm"
              >
                Lançar Gasto
              </button>
            </form>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <span className="font-semibold text-sm text-slate-700">
                  Histórico ({vehicleExpenses.length} registros)
                </span>
                <span className="text-sm font-bold text-slate-900">
                  Total: R$ {totalSpent.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              {vehicleExpenses.length === 0 ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  Nenhum gasto lançado para este veículo.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {vehicleExpenses.map((exp) => (
                    <div key={exp.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          {exp.category}
                        </span>
                        <p className="font-medium text-slate-900 text-sm mt-1">{exp.description}</p>
                        <span className="text-xs text-slate-400">
                          {new Date(exp.date + 'T12:00:00').toLocaleDateString('pt-BR')} •{' '}
                          {exp.kmAtTime.toLocaleString('pt-BR')} km
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-900 text-sm">
                          R$ {exp.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                        <button
                          onClick={() => handleDeleteExpense(exp.id)}
                          className="text-slate-400 hover:text-rose-600"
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

        {/* ABA 4: COPILOTO */}
        {activeTab === 'copilot' && (
          <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-slate-700">Perguntas Rápidas</h3>
              {[
                'Luz amarela da injeção acendeu no painel',
                'Chiado agudo ao pisar no freio',
                'Qual óleo usar e quando trocar no meu carro?',
                'Checklist preventivo antes de pegar estrada'
              ].map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => handleAskCopilot(q)}
                  className="w-full text-left text-xs bg-white hover:bg-emerald-50 border border-slate-200 p-3 rounded-xl transition text-slate-700 font-medium"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 flex flex-col h-[420px]">
              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {chatMessages.map((m, i) => (
                  <div
                    key={i}
                    className={`p-3 rounded-xl text-sm whitespace-pre-line max-w-[85%] ${
                      m.role === 'user'
                        ? 'bg-slate-900 text-white ml-auto'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
                {isThinking && (
                  <div className="text-xs text-slate-400 italic">Consultando servidor...</div>
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAskCopilot();
                }}
                className="p-3 border-t border-slate-200 flex gap-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Descreva um sintoma ou dúvida mecânica..."
                  className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="submit"
                  className="bg-emerald-600 text-white px-4 py-2 rounded-xl hover:bg-emerald-700"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </section>
        )}

        {/* ABA 5: DOSSIÊ */}
        {activeTab === 'report' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
            <div className="flex justify-between items-start border-b pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Dossiê de Manutenção & Saúde Veicular
                </h3>
                <p className="text-sm text-slate-500">
                  {currentVehicle.brandModel} • Placa {currentVehicle.plate} •{' '}
                  {currentVehicle.currentKm.toLocaleString('pt-BR')} km
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-400 block">Previsão Anual Preventiva</span>
                <span className="text-lg font-bold text-emerald-700 flex items-center gap-1 justify-end">
                  <TrendingUp className="w-4 h-4" />
                  R$ {stats.annualForecast.toLocaleString('pt-BR')}/ano
                </span>
              </div>
            </div>

            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b text-slate-500 text-xs">
                  <th className="py-2">Data</th>
                  <th className="py-2">KM</th>
                  <th className="py-2">Serviço / Despesa</th>
                  <th className="py-2 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {vehicleExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2">
                      {new Date(e.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                    </td>
                    <td className="py-2">{e.kmAtTime.toLocaleString('pt-BR')} km</td>
                    <td className="py-2">{e.description}</td>
                    <td className="py-2 text-right font-medium">
                      R$ {e.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>

      {/* Modal Busca por Placa (DETRAN via /api/placa) */}
      {showNewVehicle && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateVehicle}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="font-bold text-lg text-slate-900">Cadastrar Veículo pela Placa</h3>

            <div>
              <label className="text-xs font-medium text-slate-600">Placa do Veículo</label>
              <div className="flex gap-2 mt-1">
                <input
                  required
                  maxLength={8}
                  placeholder="ABC1D23"
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono uppercase tracking-wider"
                />
                <button
                  type="button"
                  onClick={handleSearchPlate}
                  disabled={isSearchingPlate}
                  className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 disabled:opacity-60"
                >
                  {isSearchingPlate ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Consultar
                </button>
              </div>
              {plateError && <p className="text-xs text-rose-600 mt-1">{plateError}</p>}
            </div>

            {plateLookupDone && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span className="text-slate-600">
                    {plateSourceBadge === 'detran_api'
                      ? 'Dados preenchidos via base veicular DETRAN.'
                      : 'Placa validada. Complete os dados abaixo.'}
                  </span>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">Marca / Modelo</label>
                  <input
                    required
                    placeholder="Ex: Renault Logan Expression 1.6"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600">Ano</label>
                    <input
                      value={newYear}
                      onChange={(e) => setNewYear(e.target.value)}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600">Perfil do Motor</label>
                    <select
                      value={newEngineType}
                      onChange={(e) => setNewEngineType(e.target.value as EngineProfile)}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="aspirado">Aspirado (1.0 / 1.6)</option>
                      <option value="turbo">Turbo (TSI / T200 / TGDI)</option>
                      <option value="flex_antigo">Correia Dentada / Pré-2016</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-slate-600">Quilometragem Atual (km)</label>
                  <input
                    required
                    type="number"
                    placeholder="Ex: 58000"
                    value={newKm}
                    onChange={(e) => setNewKm(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm font-semibold"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={resetVehicleModal}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!plateLookupDone}
                className="px-4 py-2 text-sm bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 disabled:opacity-40"
              >
                Gerar Plano do Manual
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Editar / Excluir Veículo */}
      {showEditVehicle && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleSaveEditVehicle}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Editar Veículo</h3>
              <button
                type="button"
                onClick={handleDeleteVehicle}
                className="text-xs font-semibold text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir Veículo
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">Placa</label>
                  <input
                    required
                    maxLength={8}
                    value={editPlate}
                    onChange={(e) => setEditPlate(e.target.value.toUpperCase())}
                    className="w-full border rounded-lg px-3 py-2 text-sm font-mono uppercase"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-medium text-slate-600">Marca / Modelo</label>
                  <input
                    required
                    value={editModel}
                    onChange={(e) => setEditModel(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">Ano</label>
                  <input
                    value={editYear}
                    onChange={(e) => setEditYear(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">Combustível</label>
                  <input
                    value={editFuel}
                    onChange={(e) => setEditFuel(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">Perfil do Motor</label>
                  <select
                    value={editEngineType}
                    onChange={(e) => setEditEngineType(e.target.value as EngineProfile)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="aspirado">Aspirado (1.0 / 1.6)</option>
                    <option value="turbo">Turbo (TSI / T200 / TGDI)</option>
                    <option value="flex_antigo">Correia Dentada / Pré-2016</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">Média Mensal (km)</label>
                  <input
                    type="number"
                    value={editMonthlyAvgKm}
                    onChange={(e) => setEditMonthlyAvgKm(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600">Hodômetro Atual (km)</label>
                <input
                  type="number"
                  value={editKm}
                  onChange={(e) => setEditKm(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm font-semibold"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditVehicle(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700"
              >
                Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
