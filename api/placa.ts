import { isAuthenticated } from './_auth';
import type { VercelRequest, VercelResponse } from '@vercel/node';

interface PlateLookupResponse {
  plate: string;
  brandModel: string;
  year: string;
  fuel: string;
  color: string;
  cityState: string;
  engineType: 'aspirado' | 'turbo' | 'flex_antigo';
  source: 'detran_api' | 'fallback_manual';
}

function normalizePlate(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

function isValidBrazilianPlate(plate: string): boolean {
  // Padrão antigo (ABC1234) ou Mercosul (ABC1D23)
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate);
}

function inferEngineProfile(modelText: string, yearStr: string): 'aspirado' | 'turbo' | 'flex_antigo' {
  const lower = modelText.toLowerCase();
  if (lower.includes('turbo') || lower.includes('tsi') || lower.includes('t200') || lower.includes('tgdi')) {
    return 'turbo';
  }
  const numericYear = parseInt(yearStr.slice(0, 4), 10);
  if (!isNaN(numericYear) && numericYear <= 2016) {
    return 'flex_antigo';
  }
  return 'aspirado';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!isAuthenticated(req)) {
  return res.status(401).json({ error: 'Não autorizado. Faça login.' });
}
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const rawPlate = (req.method === 'GET' ? req.query.plate : req.body?.plate) as string;
  if (!rawPlate) {
    return res.status(400).json({ error: 'Informe a placa do veículo.' });
  }

  const plate = normalizePlate(rawPlate);
  if (!isValidBrazilianPlate(plate)) {
    return res.status(400).json({ error: 'Formato de placa inválido. Use ABC1234 ou ABC1D23.' });
  }

  const apiToken = process.env.PLACA_API_TOKEN;
  const apiUrl = process.env.PLACA_API_URL || `https://wdapi2.com.br/consulta/${plate}/${apiToken}`;

  if (apiToken) {
    try {
      const response = await fetch(apiUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiToken}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        const brand = data.MARCA || data.marca || '';
        const model = data.MODELO || data.modelo || '';
        const brandModel = `${brand} ${model}`.trim() || 'Veículo Identificado';
        const year = data.anoModelo || data.ano || '2024';
        const fuel = data.combustivel || 'Flex';
        const color = data.cor || 'Não informada';
        const cityState = [data.municipio, data.uf].filter(Boolean).join('/');

        const payload: PlateLookupResponse = {
          plate,
          brandModel,
          year: String(year),
          fuel,
          color,
          cityState,
          engineType: inferEngineProfile(brandModel, String(year)),
          source: 'detran_api'
        };

        return res.status(200).json(payload);
      }
    } catch (err) {
      console.error('Erro ao consultar provedor DETRAN:', err);
    }
  }

  // Fallback estruturado quando PLACA_API_TOKEN ainda não foi configurado na Vercel
  const fallback: PlateLookupResponse = {
    plate,
    brandModel: '',
    year: String(new Date().getFullYear()),
    fuel: 'Flex (Álcool/Gasolina)',
    color: '',
    cityState: '',
    engineType: 'aspirado',
    source: 'fallback_manual'
  };

  return res.status(200).json(fallback);
}
