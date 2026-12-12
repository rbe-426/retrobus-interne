export const planningDays = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function shiftDate(value, days) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function mondayOf(value) {
  const day = new Date(`${value}T12:00:00`).getDay();
  return shiftDate(value, -((day + 6) % 7));
}

export function onPlanningDate(item, date) {
  if (item.excludedDates?.includes(date)) return false;
  const day = planningDays[(new Date(`${date}T12:00:00`).getDay() + 6) % 7];
  if (!item.date) return item.jour === day && (!item.until || date <= item.until);
  if (!item.recurring) return item.date === date;
  const sourceDay = new Date(`${item.date}T12:00:00`).getDay();
  return date >= item.date && (!item.until || date <= item.until) && new Date(`${date}T12:00:00`).getDay() === sourceDay;
}

export function planningTimes(item) {
  const match = String(item.horaire || '').match(/^(\d{1,2})[:h](\d{2})\s*[-–]\s*(\d{1,2})[:h](\d{2})$/);
  return { start: item.start || (match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''), end: item.end || (match ? `${match[3].padStart(2, '0')}:${match[4]}` : '') };
}

export function planningLabelKind(label) {
  if (['work', 'break', 'rest'].includes(label?.kind)) return label.kind;
  const name = String(label?.nom || '').trim().toUpperCase();
  return name === 'PAUSE' ? 'break' : name === 'REPOS' ? 'rest' : 'work';
}

export function planningKind(item, labels = []) {
  if (['work', 'break', 'rest'].includes(item.kind)) return item.kind;
  return planningLabelKind(labels.find(label => label.id === item.labelId) || { nom: item.tache });
}

export function planningMinutes(item, labels = []) {
  if (planningKind(item, labels) !== 'work') return 0;
  const { start, end } = planningTimes(item);
  if (!timePattern.test(start) || !timePattern.test(end)) return 0;
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  return Math.max(0, minutes(end) - minutes(start));
}

export function planningInput(form) {
  const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && localDate(new Date(`${value}T12:00:00`)) === value;
  if (!form.personnel?.trim() || !isDate(form.date)) throw new Error('Choisissez une personne et une date valide.');
  if (!form.tache?.trim() && !form.labelId) throw new Error('Choisissez un libellé ou renseignez une tâche.');
  if (form.kind && !['work', 'break', 'rest'].includes(form.kind)) throw new Error('Nature du créneau invalide.');
  if (![form.start, form.end].every(value => timePattern.test(value)) || form.end <= form.start) throw new Error('L’heure de fin doit être après le début, le même jour.');
  if (form.recurring && form.until && (!isDate(form.until) || form.until < form.date)) throw new Error('La fin de récurrence doit être après la première date.');
  const { id: _id, legacyRecurring, ...data } = form;
  const result = { ...data, personnel: form.personnel.trim(), jour: planningDays[(new Date(`${form.date}T12:00:00`).getDay() + 6) % 7], horaire: `${form.start}-${form.end}`, until: form.recurring ? form.until || '' : '' };
  if (legacyRecurring && form.recurring) delete result.date;
  return result;
}

export function planningTextColor(color) {
  if (!/^#[a-f\d]{6}$/i.test(color)) return '#ffffff';
  const channels = [1, 3, 5].map(index => {
    const c = parseInt(color.slice(index, index + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? '#000000' : '#ffffff';
}

export function planningCopies(blocks, personnel, dates) {
  if (!blocks.length || !dates.length) throw new Error('Choisissez une cellule non vide et au moins une date.');
  return [...new Set(dates)].sort().flatMap(date => blocks.map(item => planningInput({
    personnel, date, ...planningTimes(item), labelId: item.labelId || '',
    tache: item.tache || '', zone: item.zone || '', kind: item.kind || '', recurring: false, until: ''
  })));
}
