import type { Database } from './types';
import { eachDate, fullDate, isSunday, longDate, monthBounds, monthName, parseISODate, shortDayLabel, weekRangeLabel, weekdayMon0, weekdayShort } from './lib/dates';
import { extraPeople, folgaNames, peopleOn, slotPhrase } from './lib/describe';
import { sectorName } from './lib/shifts';
import type { PrintJob } from './screen';

function peopleSorted(db: Database) {
  return db.employees
    .filter((employee) => employee.active)
    .sort((a, b) => a.sectorId.localeCompare(b.sectorId) || a.name.localeCompare(b.name, 'pt-BR'));
}

function openDays(db: Database, year: number, month: number) {
  const bounds = monthBounds(year, month);
  return eachDate(bounds.from, bounds.to).filter((date) => db.settings.openWeekdays.includes(weekdayMon0(date)));
}

export function PrintViews({ db, job }: { db: Database; job: PrintJob | null }) {
  if (!job) return null;
  if (job.kind === 'dia') return <DayPrint db={db} date={job.date} />;
  if (job.kind === 'semana') return <WeekPrint db={db} monday={job.monday} />;
  return <MonthPrint db={db} year={job.year} month={job.month} />;
}

function DayPrint({ db, date }: { db: Database; date: string }) {
  return (
    <section className="print-day">
      <h1>Trigal Padaria</h1>
      <p>{fullDate(date)} · Sapiranga/RS</p>
      {isSunday(date) ? (
        db.settings.sundayExtra ? (
          <>
            <h2>Domingo (extra)</h2>
            <ul>{extraPeople(db, date).map(({ employee, slot }) => <li key={employee.id}>{employee.name} — {slotPhrase(slot.start, slot.end)}</li>)}</ul>
          </>
        ) : <p>A padaria está fechada.</p>
      ) : (
        <>
          {(['manha', 'tarde'] as const).map((period) => (
            <div key={period}>
              <h2>{period === 'manha' ? 'Manhã' : 'Tarde'}</h2>
              <ul>
                {peopleOn(db, date, period).map(({ employee, slot }) => (
                  <li key={employee.id}>{employee.name} — {sectorName(db, employee.sectorId)} — {slotPhrase(slot.start, slot.end, slot.toConfirm)}</li>
                ))}
              </ul>
            </div>
          ))}
          <h2>Folga</h2>
          <p>{folgaNames(db, date).join(', ') || 'Ninguém de folga neste dia.'}</p>
        </>
      )}
    </section>
  );
}

function WeekPrint({ db, monday }: { db: Database; monday: string }) {
  const days = [0, 1, 2, 3, 4, 5].map((offset) => {
    const date = new Date(`${monday}T12:00:00`);
    date.setDate(date.getDate() + offset);
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return iso;
  }).filter((date) => db.settings.openWeekdays.includes(weekdayMon0(date)));
  return (
    <section className="print-week">
      <h1>Semana de {weekRangeLabel(monday)}</h1>
      <p>Trigal Padaria · Sapiranga/RS</p>
      <table>
        <thead>
          <tr>
            <th>Horário</th>
            {days.map((date) => <th key={date}>{shortDayLabel(date)}</th>)}
          </tr>
        </thead>
        <tbody>
          {(['manha', 'tarde'] as const).map((period) => (
            <tr key={period}>
              <th>{period === 'manha' ? 'Manhã' : 'Tarde'}</th>
              {days.map((date) => (
                <td key={date}>
                  {peopleOn(db, date, period).map(({ employee }) => (
                    <span className="who-name" key={employee.id}>{employee.name}</span>
                  ))}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th>Folga</th>
            {days.map((date) => <td key={date}>{folgaNames(db, date).map((name) => <span className="who-name" key={name}>{name}</span>)}</td>)}
          </tr>
        </tbody>
      </table>
    </section>
  );
}

function MonthPrint({ db, year, month }: { db: Database; year: number; month: number }) {
  const days = openDays(db, year, month);
  const people = peopleSorted(db);
  return (
    <section className="print-month">
      <h1>Trigal Padaria — {monthName(month)} de {year}</h1>
      <p>Sapiranga/RS. M = manhã. T = tarde. F = folga. A padaria fecha no domingo.</p>
      <table>
        <thead>
          <tr>
            <th className="name">Nome</th>
            {days.map((date) => <th key={date}>{weekdayShort(date)}</th>)}
          </tr>
          <tr>
            <th className="name"></th>
            {days.map((date) => <th key={date}>{parseISODate(date).getDate()}</th>)}
          </tr>
        </thead>
        <tbody>
          {people.map((employee) => (
            <tr key={employee.id}>
              <th className="name">{employee.name}</th>
              {days.map((date) => {
                const slot = db.slots.find((item) => item.employeeId === employee.id && item.date === date);
                const mark = !slot ? '·' : slot.kind === 'folga' ? 'F' : slot.period === 'tarde' ? 'T' : 'M';
                return <td className="mark" key={date}>{mark}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Dias de folga</h2>
      <ul className="folgas">
        {people.map((employee) => {
          const offs = days.filter((date) => db.slots.some((slot) => slot.employeeId === employee.id && slot.date === date && slot.kind === 'folga'));
          return <li key={employee.id}><strong>{employee.name}:</strong> {offs.map((date) => longDate(date)).join(', ') || 'sem folga lançada'}</li>;
        })}
      </ul>
    </section>
  );
}
