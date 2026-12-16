import type { VercelRequest, VercelResponse } from '@vercel/node';
import { neon } from '@neondatabase/serverless';
import { isAuthenticated } from './_auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!isAuthenticated(req)) {
    return res.status(401).json({ error: 'Não autorizado. Faça login.' });
  }

  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) {
    return res.status(503).json({
      error: 'DATABASE_URL não configurada. Conecte o banco na aba Storage da Vercel.'
    });
  }

  const sql = neon(dbUrl);

  try {
    if (req.method === 'GET') {
      const vehiclesRows = await sql`SELECT * FROM vehicles ORDER BY created_at ASC`;
      const itemsRows = await sql`SELECT * FROM maintenance_items`;
      const expensesRows = await sql`SELECT * FROM expenses ORDER BY date DESC`;
      const fuelRows = await sql`SELECT * FROM fuel_logs ORDER BY km_at_time DESC, date DESC`;

      const vehicles = vehiclesRows.map((v: any) => ({
        id: v.id,
        plate: v.plate,
        brandModel: v.brand_model,
        year: v.year,
        fuel: v.fuel,
        color: v.color || '',
        cityState: v.city_state || '',
        engineType: v.engine_type,
        currentKm: Number(v.current_km),
        monthlyAvgKm: Number(v.monthly_avg_km),
        gasCityKmL: Number(v.gas_city_kml || 13.5),
        ethCityKmL: Number(v.eth_city_kml || 9.4),
        gasHwyKmL: Number(v.gas_hwy_kml || 14.9),
        ethHwyKmL: Number(v.eth_hwy_kml || 10.5),
        maintenancePlan: itemsRows
          .filter((i: any) => i.vehicle_id === v.id)
          .map((i: any) => ({
            id: i.id,
            name: i.name,
            category: i.category,
            intervalKm: Number(i.interval_km),
            intervalMonths: Number(i.interval_months),
            lastDoneKm: Number(i.last_done_km),
            lastDoneDate: i.last_done_date,
            estimatedCost: Number(i.estimated_cost),
            notes: i.notes || ''
          }))
      }));

      const expenses = expensesRows.map((e: any) => ({
        id: e.id,
        vehicleId: e.vehicle_id,
        date: e.date,
        category: e.category,
        description: e.description,
        amount: Number(e.amount),
        kmAtTime: Number(e.km_at_time)
      }));

      const fuelLogs = fuelRows.map((f: any) => ({
        id: f.id,
        vehicleId: f.vehicle_id,
        date: f.date,
        fuelType: f.fuel_type,
        liters: Number(f.liters),
        pricePerLiter: Number(f.price_per_liter),
        totalAmount: Number(f.total_amount),
        kmAtTime: Number(f.km_at_time),
        fullTank: Boolean(f.full_tank)
      }));

      return res.status(200).json({ vehicles, expenses, fuelLogs });
    }

    if (req.method === 'POST') {
      const { action, payload } = req.body || {};

      if (action === 'CREATE_VEHICLE') {
        const v = payload.vehicle;
        await sql`
          INSERT INTO vehicles (
            id, plate, brand_model, year, fuel, color, city_state, engine_type,
            current_km, monthly_avg_km, gas_city_kml, eth_city_kml, gas_hwy_kml, eth_hwy_kml
          )
          VALUES (
            ${v.id}, ${v.plate}, ${v.brandModel}, ${v.year}, ${v.fuel},
            ${v.color || ''}, ${v.cityState || ''}, ${v.engineType},
            ${v.currentKm}, ${v.monthlyAvgKm},
            ${v.gasCityKmL}, ${v.ethCityKmL}, ${v.gasHwyKmL}, ${v.ethHwyKmL}
          )
        `;
        for (const item of v.maintenancePlan) {
          await sql`
            INSERT INTO maintenance_items (id, vehicle_id, name, category, interval_km, interval_months, last_done_km, last_done_date, estimated_cost, notes)
            VALUES (${item.id}, ${v.id}, ${item.name}, ${item.category}, ${item.intervalKm}, ${item.intervalMonths}, ${item.lastDoneKm}, ${item.lastDoneDate}, ${item.estimatedCost}, ${item.notes || ''})
          `;
        }
        return res.status(200).json({ ok: true });
      }

      if (action === 'UPDATE_VEHICLE') {
        const v = payload.vehicle;
        await sql`
          UPDATE vehicles
          SET plate = ${v.plate},
              brand_model = ${v.brandModel},
              year = ${v.year},
              fuel = ${v.fuel},
              engine_type = ${v.engineType},
              current_km = ${v.currentKm},
              monthly_avg_km = ${v.monthlyAvgKm},
              gas_city_kml = ${v.gasCityKmL},
              eth_city_kml = ${v.ethCityKmL},
              gas_hwy_kml = ${v.gasHwyKmL},
              eth_hwy_kml = ${v.ethHwyKmL}
          WHERE id = ${v.id}
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'DELETE_VEHICLE') {
        await sql`DELETE FROM vehicles WHERE id = ${payload.vehicleId}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'UPDATE_KM') {
        await sql`UPDATE vehicles SET current_km = ${payload.currentKm} WHERE id = ${payload.vehicleId}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'ADD_ITEM') {
        const { vehicleId, item } = payload;
        await sql`
          INSERT INTO maintenance_items (id, vehicle_id, name, category, interval_km, interval_months, last_done_km, last_done_date, estimated_cost, notes)
          VALUES (${item.id}, ${vehicleId}, ${item.name}, ${item.category}, ${item.intervalKm}, ${item.intervalMonths}, ${item.lastDoneKm}, ${item.lastDoneDate}, ${item.estimatedCost}, ${item.notes || ''})
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'MARK_DONE') {
        const { itemId, lastDoneKm, lastDoneDate, expense } = payload;
        await sql`
          UPDATE maintenance_items
          SET last_done_km = ${lastDoneKm}, last_done_date = ${lastDoneDate}
          WHERE id = ${itemId}
        `;
        if (expense) {
          await sql`
            INSERT INTO expenses (id, vehicle_id, date, category, description, amount, km_at_time)
            VALUES (${expense.id}, ${expense.vehicleId}, ${expense.date}, ${expense.category}, ${expense.description}, ${expense.amount}, ${expense.kmAtTime})
          `;
        }
        return res.status(200).json({ ok: true });
      }

      if (action === 'ADD_EXPENSE') {
        const e = payload.expense;
        await sql`
          INSERT INTO expenses (id, vehicle_id, date, category, description, amount, km_at_time)
          VALUES (${e.id}, ${e.vehicleId}, ${e.date}, ${e.category}, ${e.description}, ${e.amount}, ${e.kmAtTime})
        `;
        return res.status(200).json({ ok: true });
      }

      if (action === 'DELETE_EXPENSE') {
        await sql`DELETE FROM expenses WHERE id = ${payload.expenseId}`;
        return res.status(200).json({ ok: true });
      }

      if (action === 'ADD_FUEL') {
        const f = payload.fuelLog;
        await sql`
          INSERT INTO fuel_logs (id, vehicle_id, date, fuel_type, liters, price_per_liter, total_amount, km_at_time, full_tank)
          VALUES (${f.id}, ${f.vehicleId}, ${f.date}, ${f.fuelType}, ${f.liters}, ${f.pricePerLiter}, ${f.totalAmount}, ${f.kmAtTime}, ${f.fullTank})
        `;
        if (payload.updateVehicleKm) {
          await sql`UPDATE vehicles SET current_km = ${f.kmAtTime} WHERE id = ${f.vehicleId}`;
        }
        return res.status(200).json({ ok: true });
      }

      if (action === 'DELETE_FUEL') {
        await sql`DELETE FROM fuel_logs WHERE id = ${payload.fuelLogId}`;
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: 'Ação inválida.' });
    }

    return res.status(405).json({ error: 'Método não permitido.' });
  } catch (err: any) {
    console.error('Erro DB Vercel:', err);
    return res.status(500).json({ error: err?.message || 'Erro interno no banco de dados.' });
  }
}
