export interface VehicleConsumptionPreset {
  gasCityKmL: number;
  ethCityKmL: number;
  gasHwyKmL: number;
  ethHwyKmL: number;
  sourceLabel: string;
}

export function inferConsumptionByModel(
  modelName: string,
  engineType: 'aspirado' | 'turbo' | 'flex_antigo' = 'aspirado'
): VehicleConsumptionPreset {
  const lower = modelName.toLowerCase();

  // Citroën Basalt 1.0 Firefly MT (Dados oficiais INMETRO)
  if (lower.includes('basalt') && !lower.includes('turbo') && !lower.includes('t200')) {
    return {
      gasCityKmL: 13.5,
      ethCityKmL: 9.4,
      gasHwyKmL: 14.9,
      ethHwyKmL: 10.5,
      sourceLabel: 'Tabela INMETRO (Basalt 1.0 MT)'
    };
  }

  // Citroën Basalt Turbo 200 CVT
  if (lower.includes('basalt') && (lower.includes('turbo') || lower.includes('t200'))) {
    return {
      gasCityKmL: 11.9,
      ethCityKmL: 8.3,
      gasHwyKmL: 13.7,
      ethHwyKmL: 9.6,
      sourceLabel: 'Tabela INMETRO (Basalt T200)'
    };
  }

  // Renault Logan 1.6 Flex
  if (lower.includes('logan') && lower.includes('1.6')) {
    return {
      gasCityKmL: 11.2,
      ethCityKmL: 7.6,
      gasHwyKmL: 13.4,
      ethHwyKmL: 9.2,
      sourceLabel: 'Base INMETRO (Logan 1.6)'
    };
  }

  // Renault Logan 1.0 Flex
  if (lower.includes('logan')) {
    return {
      gasCityKmL: 12.8,
      ethCityKmL: 8.9,
      gasHwyKmL: 14.5,
      ethHwyKmL: 10.1,
      sourceLabel: 'Base INMETRO (Logan 1.0)'
    };
  }

  // Perfis padrão por tipo de motor
  if (engineType === 'turbo') {
    return {
      gasCityKmL: 11.8,
      ethCityKmL: 8.2,
      gasHwyKmL: 14.2,
      ethHwyKmL: 9.9,
      sourceLabel: 'Referência Motor Turbo Flex'
    };
  }

  if (engineType === 'flex_antigo') {
    return {
      gasCityKmL: 10.8,
      ethCityKmL: 7.4,
      gasHwyKmL: 13.2,
      ethHwyKmL: 9.1,
      sourceLabel: 'Referência Flex Pré-2016'
    };
  }

  return {
    gasCityKmL: 13.0,
    ethCityKmL: 9.1,
    gasHwyKmL: 14.8,
    ethHwyKmL: 10.4,
    sourceLabel: 'Referência Aspirado 1.0/1.6'
  };
}
