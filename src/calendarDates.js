const dayFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short' });
const rangeFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: 'numeric', month: 'short' });

function civilDate(value) {
  return new Date(value + 'T00:00:00Z');
}

export function shiftDay(iso, days) {
  const date = civilDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function monday(iso) {
  return shiftDay(iso, -((civilDate(iso).getUTCDay() + 6) % 7));
}

export function dayLabel(iso) {
  const parts = dayFormat.formatToParts(civilDate(iso));
  const get = type => parts.find(part => part.type === type)?.value;
  const weekday = get('weekday').split('-')[0];
  return { weekday: weekday[0].toUpperCase() + weekday.slice(1), day: get('day'), month: get('month') };
}

export function weekLabel(iso) {
  return rangeFormat.format(civilDate(iso)) + ' a ' + rangeFormat.format(civilDate(shiftDay(iso, 6)));
}

export function localDateTime(value, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    second: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const get = type => parts.find(part => part.type === type)?.value;
  return { date: get('year').padStart(4, '0') + '-' + get('month') + '-' + get('day'),
    time: get('hour') + ':' + get('minute'), second: get('second') };
}

export function instantAt(date, time, zone, preferred) {
  const wallTime = date + 'T' + time;
  if (preferred) {
    const previous = localDateTime(preferred, zone);
    if (previous.date + 'T' + previous.time === wallTime) return new Date(preferred).toISOString();
  }

  const nominal = Date.parse(wallTime + ':00Z');
  if (!Number.isFinite(nominal)) return null;
  // As amostras ao redor do horário capturam os dois deslocamentos nas mudanças de horário civil.
  const candidates = [-86400000, 0, 86400000].map(delta => {
    const sample = nominal + delta;
    const local = localDateTime(sample, zone);
    const offset = Date.parse(local.date + 'T' + local.time + ':' + local.second + 'Z') - sample;
    return nominal - offset;
  });
  const first = candidates.sort((left, right) => left - right).find(value => {
    const local = localDateTime(value, zone);
    return local.date + 'T' + local.time === wallTime;
  });
  return first === undefined ? null : new Date(first).toISOString();
}

export function eventDays(event, zone) {
  if (event.allDay) return { first: event.startsOn, last: shiftDay(event.endsOnExclusive, -1) };
  return { first: localDateTime(event.startsAt, zone).date,
    last: localDateTime(Date.parse(event.endsAt) - 1, zone).date };
}
