import { isAuthenticated } from './_auth';
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!isAuthenticated(req)) {
  return res.status(401).json({ error: 'Não autorizado. Faça login.' });
}
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  const { question, vehicle } = req.body || {};
  if (!question) {
    return res.status(400).json({ error: 'Pergunta obrigatória.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(200).json({
      reply: `Modo local ativo (configure GEMINI_API_KEY na Vercel para IA completa). Para o ${vehicle?.brandModel || 'seu veículo'} (${vehicle?.currentKm || 0} km): verifique luzes de advertência no painel, nível de óleo e líquido de arrefecimento a frio antes de viagens.`
    });
  }

  try {
    const prompt = `Você é um mecânico consultor brasileiro experiente, direto e didático.
Veículo do usuário: ${vehicle?.brandModel || 'Não especificado'} | Ano: ${vehicle?.year || '-'} | Combustível: ${vehicle?.fuel || 'Flex'} | Hodômetro: ${vehicle?.currentKm || 0} km.
Dúvida/sintoma do motorista: "${question}"

Responda em português do Brasil, de forma estruturada e curta:
1. Nível de urgência (Pode rodar / Atenção em breve / Pare o carro).
2. Causas mais prováveis para esse modelo/quilometragem.
3. O que verificar ou pedir na oficina.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }]
        })
      }
    );

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text ||
      'Não foi possível obter resposta do assistente agora.';

    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({ error: 'Falha ao consultar o Copiloto Mecânico.' });
  }
}
