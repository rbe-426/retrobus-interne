const numeric = value => {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function getVehicleFuelLevel(vehicle) {
  const level = numeric(vehicle?.fuel);
  return level !== null && level >= 0 && level <= 100 ? level : null;
}

// Distance totale, retour au dépôt compris. La réserve n'est pas consommable.
export function planFuel({ tankCapacity, consumption, distanceKm, startingFuelPercent } = {}) {
  const tank = numeric(tankCapacity);
  const rate = numeric(consumption);
  const distance = numeric(distanceKm);
  const percent = numeric(startingFuelPercent);
  if (tank === null || tank <= 0 || rate === null || rate <= 0 ||
      distance === null || distance < 0 || percent === null || percent < 0 || percent > 100) {
    return null;
  }
  const availableLiters = tank * percent / 100;
  const consumedLiters = distance * rate / 100;
  const reserveLiters = tank / 4;
  const remainingLiters = availableLiters - consumedLiters;
  const litersToAdd = Math.max(0, consumedLiters + reserveLiters - availableLiters);
  const beforeDepartureLiters = Math.min(litersToAdd, tank - availableLiters);
  const enRouteLiters = Math.max(0, litersToAdd - beforeDepartureLiters);
  return {
    availableLiters, consumedLiters, reserveLiters, remainingLiters,
    remainingPercent: remainingLiters / tank * 100,
    litersToAdd, beforeDepartureLiters, enRouteLiters,
    sufficient: remainingLiters >= reserveLiters,
    safeRangeKm: Math.max(0, availableLiters - reserveLiters) / rate * 100
  };
}
