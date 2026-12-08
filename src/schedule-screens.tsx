import type { Database, Period } from './types';
import { Face } from './bits';
import { addDays, fullDate, isSunday, longDate, mondayOf, monthName, todayISO, weekRangeLabel, weekdayMon0 } from './lib/dates';
import { extraPeople, folgaNames, peopleOn, slotPhrase } from './lib/describe';
import { periodTitle } from './lib/phrases';
import { alertsOn, coverageAlerts } from './lib/rules';
import { sectorName } from './lib/shifts';
import { sundayPay } from './lib/coverage';
import { useStore } from './store';

function sectorAlert(db: Database, sectorNameText: string, period: Period, date: string) {
  const needle = period === 'manha' ? 'de manhã' : 'de tarde';
  return coverageAlerts(db, date).find((alert) => alert.text.includes(sectorNameText) && alert.text.includes(needle));
}

export function PeriodList({
  date,
  period,
  onChange,
}: {
  date: string;
  period: Period;
  onChange?: (employeeId: string) => void;
}) {
  const { db, photos } = useStore();
  const people = peopleOn(db, date, period);
  const sectors = db.sectors.filter((sector) => people.some((item) => item.employee.sectorId === sector.id) || sectorAlert(db, sector.name, period, date));
  return (
    <section className={`period ${period}`}>
      <h2>{periodTitle(period)}</h2>
      {sectors.map((sector) => {
        const group = people.filter((item) => item.employee.sectorId === sector.id);
        const missing = sectorAlert(db, sector.name, period, date);
        return (
          <div key={sector.id}>
            <div className="role-label">{sector.name}</div>
            {group.map(({ employee, slot }) => {
              const body = (
                <>
                  <Face employee={employee} photo={photos[employee.id]} color={sectorColor(db, employee.sectorId)} />
                  <span>
                    <strong>{employee.name}{employee.example ? <span className="badge">Exemplo</span> : null}</strong>
                    <span className="meta">{sectorName(db, employee.sectorId)} · {slotPhrase(slot.start, slot.end, slot.toConfirm)}</span>
                  </span>
                </>
              );
              if (!onChange) return <div className="who" key={employee.id}>{body}</div>;
              return (
                <button className="who" key={employee.id} type="button" onClick={() => onChange(employee.id)}>
                  {body}
                  <span className="mudar">Mudar</span>
                </button>
              );
            })}
            {missing ? <p className="gap">{missing.text}</p> : null}
          </div>
        );
      })}
      {!sectors.length ? <p className="hint">Ninguém neste horário.</p> : null}
    </section>
  );
}

export function DayAlerts({ date }: { date: string }) {
  const { db } = useStore();
  const alerts = alertsOn(db, date);
  if (isSunday(date) && !db.settings.sundayExtra) return null;
  if (!alerts.length) return <div className="okbox"><strong>Tudo certo neste dia.</strong><p>A equipe do dia está completa e dentro dos limites.</p></div>;
  return (
    <div className="alert">
      <strong>Atenção</strong>
      {alerts.map((alert) => <p key={alert.id}>{alert.text}</p>)}
    </div>
  );
}

export function HomeScreen({
  date,
  onDate,
  onPrint,
  onSend,
}: {
  date: string;
  onDate: (date: string) => void;
  onPrint: () => void;
  onSend: () => void;
}) {
  const { db } = useStore();
  const today = todayISO();
  const example = db.employees.some((employee) => employee.example && employee.active);
  return (
    <div className="home-ready" data-screen="hoje">
      <div className="hero">
        <h1>{isSunday(date) ? 'Domingo' : fullDate(date).split(',')[0]}</h1>
        <p className="daynum">{longDate(date)}{date === today ? ' · hoje' : ''}</p>
      </div>
      <div className="row">
        <button className="btn" type="button" onClick={() => onDate(addDays(date, -1))}>Ontem</button>
        <button className="btn" type="button" onClick={() => onDate(addDays(date, 1))}>Amanhã</button>
      </div>
      {date !== today ? <div className="stack"><button className="btn" type="button" onClick={() => onDate(today)}>Voltar para hoje</button></div> : null}
      {example ? <div className="note">Nomes de exemplo. Toque em Funcionários, toque no nome, escreva o nome novo e salve.</div> : null}
      {isSunday(date) && !db.settings.sundayExtra ? (
        <div className="sun">
          <h2>A padaria está fechada.</h2>
          <p>É domingo, dia de descanso.</p>
          <button className="btn btn-primary" type="button" onClick={() => onDate(addDays(date, 1))}>Ver segunda-feira</button>
        </div>
      ) : isSunday(date) ? (
        <>
          <DayAlerts date={date} />
          <ExtraDay date={date} />
        </>
      ) : (
        <>
          <DayAlerts date={date} />
          <PeriodList date={date} period="manha" />
          <PeriodList date={date} period="tarde" />
          <Folga date={date} />
        </>
      )}
      <div className="stack">
        <button className="btn btn-whatsapp" type="button" onClick={onSend}>Enviar no WhatsApp</button>
        <button className="btn" type="button" onClick={onPrint}>Imprimir</button>
      </div>
    </div>
  );
}

function Folga({ date }: { date: string }) {
  const { db } = useStore();
  const names = folgaNames(db, date);
  if (!names.length) return null;
  return (
    <section className="card">
      <h2>Folga hoje</h2>
      {names.map((name) => <p key={name}><strong>{name}</strong></p>)}
    </section>
  );
}

export function WeekScreen({
  monday,
  onMonday,
  onChange,
  onAbsence,
  onPrint,
  onSend,
  readOnly = false,
}: {
  monday: string;
  onMonday: (monday: string) => void;
  onChange: (employeeId: string, date: string) => void;
  onAbsence: () => void;
  onPrint: () => void;
  onSend: () => void;
  readOnly?: boolean;
}) {
  const { db } = useStore();
  const days = [0, 1, 2, 3, 4, 5].map((offset) => addDays(monday, offset)).filter((date) => db.settings.openWeekdays.includes(weekdayMon0(date)));
  const sunday = addDays(monday, 6);
  return (
    <div>
      <p className="hint">Semana de {weekRangeLabel(monday)}</p>
      <div className="row">
        <button className="btn" type="button" onClick={() => onMonday(addDays(monday, -7))}>Semana anterior</button>
        <button className="btn" type="button" onClick={() => onMonday(addDays(monday, 7))}>Próxima semana</button>
      </div>
      <div className="stack">
        {readOnly ? null : <button className="btn btn-primary" type="button" onClick={onAbsence}>Alguém faltou</button>}
        <button className="btn btn-whatsapp" type="button" onClick={onSend}>Enviar no WhatsApp</button>
        <button className="btn" type="button" onClick={onPrint}>Imprimir</button>
      </div>
      {days.map((date) => (
        <section key={date}>
          <h2>{fullDate(date)}</h2>
          <DayAlerts date={date} />
          <PeriodList date={date} period="manha" onChange={readOnly ? undefined : (id) => onChange(id, date)} />
          <PeriodList date={date} period="tarde" onChange={readOnly ? undefined : (id) => onChange(id, date)} />
        </section>
      ))}
      {db.settings.sundayExtra ? (
        <section>
          <h2>Domingo (extra)</h2>
          <p className="hint">{longDate(sunday)} · pago à parte</p>
          <DayAlerts date={sunday} />
          <ExtraDay date={sunday} />
        </section>
      ) : <p className="hint">O domingo, {longDate(sunday)}, a padaria está fechada.</p>}
    </div>
  );
}

export function MonthScreen({
  year,
  month,
  onMove,
  onPrint,
  onSend,
  onSheet,
  onCsv,
  onGenerate,
}: {
  year: number;
  month: number;
  onMove: (delta: number) => void;
  onPrint: () => void;
  onSend: () => void;
  onSheet: () => void;
  onCsv: () => void;
  onGenerate: () => void;
}) {
  const { db, readOnly } = useStore();
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  let monday = mondayOf(first);
  const last = new Date(year, month, 0);
  const end = `${year}-${String(month).padStart(2, '0')}-${String(last.getDate()).padStart(2, '0')}`;
  const weeks: string[] = [];
  while (monday <= end) {
    weeks.push(monday);
    monday = addDays(monday, 7);
  }
  const has = db.slots.some((slot) => slot.date >= first && slot.date <= end);
  return (
    <div>
      <p className="hint">{monthName(month)} de {year}</p>
      <div className="row">
        <button className="btn" type="button" onClick={() => onMove(-1)}>Mês anterior</button>
        <button className="btn" type="button" onClick={() => onMove(1)}>Próximo mês</button>
      </div>
      <div className="stack">
        <button className="btn btn-whatsapp" type="button" onClick={onSend}>Enviar no WhatsApp</button>
        <button className="btn" type="button" onClick={onPrint}>Imprimir</button>
        <button className="btn" type="button" onClick={onSheet}>Baixar planilha</button>
        <button className="btn" type="button" onClick={onCsv}>Baixar CSV</button>
        {!readOnly && !has ? <button className="btn btn-primary" type="button" onClick={onGenerate}>Montar este mês</button> : null}
      </div>
      {weeks.map((week) => (
        <div key={week}>
          <h2>Semana de {weekRangeLabel(week)}</h2>
          {[0, 1, 2, 3, 4, 5].map((offset) => addDays(week, offset)).filter((date) => date >= first && date <= end && db.settings.openWeekdays.includes(weekdayMon0(date))).map((date) => (
            <section key={date}>
              <h3>{fullDate(date)}</h3>
              <PeriodList date={date} period="manha" />
              <PeriodList date={date} period="tarde" />
            </section>
          ))}
          {db.settings.sundayExtra && addDays(week, 6) >= first && addDays(week, 6) <= end ? <ExtraDay date={addDays(week, 6)} /> : null}
        </div>
      ))}
      {db.settings.sundayExtra ? <SundayPay year={year} month={month} /> : null}
    </div>
  );
}

const COLORS = ['#6b3a1f', '#7a3058', '#6e3a0c', '#1b4f38', '#1e3a5f', '#4e3568', '#7a3e12', '#1f4e6b'];

export function sectorColor(db: Database, sectorId: string): string {
  const index = Math.max(0, db.sectors.findIndex((sector) => sector.id === sectorId));
  return COLORS[index % COLORS.length];
}

function ExtraDay({ date }: { date: string }) {
  const { db, photos } = useStore();
  const people = extraPeople(db, date);
  return (
    <section className="period extra">
      <h2>Domingo (extra)</h2>
      {people.map(({ employee, slot }) => (
        <div className="who" key={employee.id}>
          <Face employee={employee} photo={photos[employee.id]} color={sectorColor(db, employee.sectorId)} />
          <span>
            <strong>{employee.name}</strong>
            <span className="meta">{sectorName(db, employee.sectorId)} · {slotPhrase(slot.start, slot.end)}</span>
          </span>
        </div>
      ))}
      {!people.length ? <p className="hint">Ninguém neste domingo extra.</p> : null}
    </section>
  );
}

function SundayPay({ year, month }: { year: number; month: number }) {
  const { db } = useStore();
  const rows = sundayPay(db, year, month);
  return (
    <section className="card">
      <h2>Domingos extras do mês</h2>
      <p>Pagamento do domingo: confirmar com o contador.</p>
      {rows.length ? rows.map((row) => (
        <p key={row.name}><strong>{row.name}</strong> · {row.sundays} {row.sundays === 1 ? 'domingo' : 'domingos'} · {row.hours} horas</p>
      )) : <p className="hint">Ninguém trabalhou no domingo extra neste mês.</p>}
    </section>
  );
}
