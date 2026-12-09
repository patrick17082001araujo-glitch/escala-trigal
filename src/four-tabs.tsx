import { useMemo, useState } from 'react';
import { createSeededDatabase } from './data/seed';
import { Face } from './bits';
import { sectorColor } from './schedule-screens';
import { coverageReport, coverageSentence, sundayPay } from './lib/coverage';
import { monthBounds, shiftMonth } from './lib/dates';
import { withGenerated } from './lib/generate';
import { sectorName } from './lib/shifts';
import { applyPlanToEmployee, applyTodayToEmployee, hoursLabel, minutesOf, patternLabel, planGapLines, proposePlan } from './lib/weekplan';
import { WEEKDAY_NAMES } from './types';
import type { DayPlan, Employee } from './types';
import { CostScreen } from './manage-screens';
import { HomeScreen, MonthScreen, WeekScreen } from './schedule-screens';
import { useStore } from './store';
import { SyncControls } from './sync-ui';
import { PersonButtons } from './person-actions';

export type TabId = 'hoje' | 'nova' | 'escala' | 'custos';

export function FourTabs({
  tab,
  onEdit,
  onHelp,
  onInstall,
  onImport,
  escala,
}: {
  tab: TabId;
  onEdit: (id: string, which: 'today' | 'plan') => void;
  onHelp: () => void;
  onInstall: () => void;
  onImport: (file: File) => void;
  escala: {
    date: string;
    onDate: (date: string) => void;
    monday: string;
    onMonday: (monday: string) => void;
    year: number;
    month: number;
    onMonth: (delta: number) => void;
    view: 'dia' | 'semana' | 'mes';
    onView: (view: 'dia' | 'semana' | 'mes') => void;
    onPrint: () => void;
    onSend: (kind: 'dia' | 'semana' | 'mes') => void;
    onSheet: () => void;
    onCsv: () => void;
    onAbsence: () => void;
    onChange: (id: string, date: string) => void;
  };
}) {
  if (tab === 'hoje') return <TodayTab onEdit={(id) => onEdit(id, 'today')} onHelp={onHelp} onInstall={onInstall} onImport={onImport} />;
  if (tab === 'nova') return <PlanTab onEdit={(id) => onEdit(id, 'plan')} />;
  if (tab === 'custos') return <CostScreen />;
  return <ScheduleTab {...escala} />;
}

function indexInGroup(employees: Employee[], employee: Employee): number {
  return employees
    .filter((item) => item.sectorId === employee.sectorId && item.period === employee.period)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id))
    .findIndex((item) => item.id === employee.id);
}

export function PersonDays({
  employeeId,
  which,
  onClose,
}: {
  employeeId: string;
  which: 'today' | 'plan';
  onClose: () => void;
}) {
  const { db, confirm, write } = useStore();
  const employee = db.employees.find((item) => item.id === employeeId);
  const [days, setDays] = useState<DayPlan[]>(() => {
    if (!employee) return [];
    if (which === 'today') return employee.today.map((day) => ({ ...day }));
    return (employee.usePlan ? employee.plan : proposePlan(employee, Math.max(0, indexInGroup(db.employees, employee)))).map((day) => ({ ...day }));
  });
  if (!employee) return <p>Não achei esta pessoa.</p>;
  const person = employee;
  const over = minutesOf(days) > db.settings.maxWeeklyHours * 60;

  function update(weekday: number, patch: Partial<DayPlan>) {
    setDays((current) => current.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)));
  }

  function copyAll() {
    const source = days.find((day) => day.works) ?? days[0];
    if (!source) return;
    setDays((current) => current.map((day) => ({ ...day, start: source.start, end: source.end, breakMin: source.breakMin })));
  }

  async function save() {
    const ok = await confirm('Salvar esta mudança?', 'Os dias e os horários desta pessoa mudam.');
    if (!ok) return;
    write((current) => {
      const employees = current.employees.map((item) => {
        if (item.id !== person.id) return item;
        return which === 'today' ? applyTodayToEmployee(item, days) : applyPlanToEmployee(item, days);
      });
      const next = { ...current, employees };
      if (which === 'plan') {
        const year = new Date().getFullYear();
        const month = new Date().getMonth() + 1;
        const end = monthBounds(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month).to;
        return withGenerated(next, monthBounds(year, month).from, end);
      }
      return next;
    });
    onClose();
  }

  return (
    <div data-screen="pessoa-dias">
      <h1>{employee.name || 'Nova pessoa'}</h1>
      <p className="hint">{which === 'today' ? 'Como trabalha hoje' : 'Nova escala 5x2'} · {sectorName(db, employee.sectorId)}</p>
      <PersonButtons id={employee.id} onDeleted={onClose} />
      <p className={over ? 'gap' : 'hint'}><strong>{hoursLabel(days)}</strong>{over ? ' · passou de 42 horas' : ''}</p>
      <button className="btn" type="button" onClick={copyAll}>Copiar para todos os dias</button>
      {days.map((day) => (
        <section className="card" key={day.weekday}>
          <h2>{WEEKDAY_NAMES[day.weekday]}{day.weekday === 6 ? ' (extra)' : ''}</h2>
          <p className="hint">Trabalha?</p>
          <div className="choice">
            <button className={`btn ${day.works ? 'on' : ''}`} type="button" onClick={() => update(day.weekday, { works: true })}>Sim</button>
            <button className={`btn ${day.works ? '' : 'on'}`} type="button" onClick={() => update(day.weekday, { works: false })}>Não</button>
          </div>
          {day.works ? (
            <>
              <label className="field">Entrada<input type="time" value={day.start} onChange={(event) => update(day.weekday, { start: event.target.value })} /></label>
              <label className="field">Saída<input type="time" value={day.end} onChange={(event) => update(day.weekday, { end: event.target.value })} /></label>
              <label className="field">Pausa em minutos<input inputMode="numeric" value={day.breakMin} onChange={(event) => update(day.weekday, { breakMin: Number(event.target.value) || 0 })} /></label>
            </>
          ) : <p>Folga</p>}
        </section>
      ))}
      <div className="stack">
        <button className="btn btn-primary" type="button" onClick={() => void save()}>Salvar</button>
        <button className="btn" type="button" onClick={onClose}>Voltar</button>
      </div>
    </div>
  );
}

function TodayTab({ onEdit, onHelp, onInstall, onImport }: { onEdit: (id: string) => void; onHelp: () => void; onInstall: () => void; onImport: (file: File) => void }) {
  const { db, photos, write } = useStore();
  const [sectorsOpen, setSectorsOpen] = useState(false);
  function loadExample() {
    write(() => createSeededDatabase());
  }
  function addPerson() {
    const sector = db.sectors[0];
    const shift = db.shifts.find((item) => item.sectorId === sector?.id);
    if (!sector || !shift) {
      setSectorsOpen(true);
      return;
    }
    const id = `pessoa-${crypto.randomUUID()}`;
    const fresh: Employee = {
      id,
      name: 'Nova pessoa',
      sectorId: sector.id,
      shiftId: shift.id,
      period: shift.kind,
      weeklyHours: 30,
      daysPerWeek: 6,
      active: true,
      example: false,
      dayOffMode: 'gira',
      fixedDayOff: null,
      followShop: true,
      workDays: [],
      customHours: false,
      hours: [],
      sundayMode: 'nao',
      today: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
        weekday,
        works: weekday < 6,
        start: shift.kind === 'manha' ? '06:00' : '13:30',
        end: shift.kind === 'manha' ? '12:00' : '19:30',
        breakMin: 0,
      })),
      plan: [],
      usePlan: false,
    };
    fresh.plan = fresh.today.map((day) => ({ ...day, works: day.weekday < 6 && day.weekday !== 2 }));
    write((current) => ({ ...current, employees: current.employees.concat(fresh) }));
    onEdit(id);
  }
  return (
    <div data-screen="aba-hoje">
      <h1>Como é hoje</h1>
      <p>Toque no nome. Marque cada dia: trabalha ou não, entrada, saída e pausa.</p>
      <button className="btn btn-primary" type="button" onClick={loadExample}>Usar exemplo da Trigal</button>
      {db.employees.map((employee) => {
        const over = minutesOf(employee.today) > db.settings.maxWeeklyHours * 60;
        const sample = employee.today.find((day) => day.works);
        return (
          <div className="person-card" key={employee.id}>
            <button className="person-btn" type="button" onClick={() => onEdit(employee.id)} aria-label={`Ver os dias de ${employee.name}`}>
              <Face employee={employee} photo={photos[employee.id]} color={sectorColor(db, employee.sectorId)} />
              <span>
                <strong>{employee.name}</strong>
                <span className="meta">{sectorName(db, employee.sectorId)} · {sample ? `${sample.start} às ${sample.end}` : 'Folga'} · pausa {sample?.breakMin ?? 0} min</span>
                <span className="meta">{patternLabel(employee.today)}</span>
                <span className={over ? 'gap' : 'meta'}>{hoursLabel(employee.today)}</span>
              </span>
            </button>
            <PersonButtons id={employee.id} />
          </div>
        );
      })}
      {!db.employees.length ? <p className="hint">Ninguém ainda. Use o exemplo ou acrescente uma pessoa.</p> : null}
      <div className="stack">
        <button className="btn btn-primary" type="button" onClick={addPerson}>Nova pessoa</button>
        <button className="btn" type="button" onClick={() => setSectorsOpen((value) => !value)}>Setores e horários</button>
        <button className="btn" type="button" onClick={onHelp}>Ajuda</button>
        <SyncControls />
        <button className="btn" type="button" onClick={onInstall}>Instalar na tela inicial</button>
        <label className="btn">Trazer cópia<input hidden type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onImport(file); }} /></label>
      </div>
      {sectorsOpen ? <SectorPanel /> : null}
    </div>
  );
}

function SectorPanel() {
  const { db, write } = useStore();
  const [name, setName] = useState('');
  return (
    <section className="card">
      <h2>Setores</h2>
      {db.sectors.map((sector) => (
        <p key={sector.id}><strong>{sector.name}</strong></p>
      ))}
      <label className="field">Novo setor<input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <button className="btn" type="button" onClick={() => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = `setor-${crypto.randomUUID()}`;
        write((current) => ({
          ...current,
          sectors: current.sectors.concat({ id, name: trimmed }),
          shifts: current.shifts.concat([
            { id: `${id}-manha`, sectorId: id, kind: 'manha', name: 'Manhã', times: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '06:00', end: '12:00', breakMin: 0, toConfirm: false })) },
            { id: `${id}-tarde`, sectorId: id, kind: 'tarde', name: 'Tarde', times: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: '13:30', end: '19:30', breakMin: 0, toConfirm: false })) },
          ]),
        }));
        setName('');
      }}>Acrescentar setor</button>
      <p className="hint">Domingo extra: {db.settings.sundayExtra ? `${db.settings.sundayStart} às ${db.settings.sundayEnd}` : 'fechado'}.</p>
    </section>
  );
}

function PlanTab({ onEdit }: { onEdit: (id: string) => void }) {
  const { db, confirm, write } = useStore();
  const shown = useMemo(() => db.employees.map((employee) => ({
    employee,
    next: employee.usePlan ? employee.plan : proposePlan(employee, Math.max(0, indexInGroup(db.employees, employee))),
  })), [db.employees]);
  const gaps = planGapLines({
    ...db,
    employees: shown.map((item) => ({ ...item.employee, plan: item.next })),
  });
  async function build() {
    const ok = await confirm('Salvar esta mudança?', 'A nova escala 5x2 substitui a semana montada. O que você mudou à mão numa pessoa continua se você já salvou.');
    if (!ok) return;
    write((current) => {
      const employees = current.employees.map((employee) => applyPlanToEmployee(
        employee,
        employee.usePlan ? employee.plan : proposePlan(employee, Math.max(0, indexInGroup(current.employees, employee))),
      ));
      const year = new Date().getFullYear();
      const month = new Date().getMonth() + 1;
      const end = monthBounds(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month).to;
      return withGenerated({ ...current, employees }, monthBounds(year, month).from, end);
    });
  }
  return (
    <div data-screen="aba-nova">
      <h1>Nova escala 5x2</h1>
      <p>Cada pessoa folga o domingo e mais 1 dia. Quem trabalha no domingo extra precisa de 2 folgas na semana.</p>
      <button className="btn btn-primary" type="button" onClick={() => void build()}>Montar a nova escala</button>
      {shown.map(({ employee, next }) => (
        <button className="person-btn" type="button" key={employee.id} onClick={() => onEdit(employee.id)}>
          <span>
            <strong>{employee.name}</strong>
            <span className="meta">Hoje: {patternLabel(employee.today)}</span>
            <span className="meta">Nova: {patternLabel(next)}</span>
            <span className={minutesOf(next) > db.settings.maxWeeklyHours * 60 ? 'gap' : 'meta'}>{hoursLabel(next)}</span>
          </span>
        </button>
      ))}
      <h2>Onde falta gente</h2>
      {gaps.length ? gaps.slice(0, 12).map((line) => <p key={line} className="gap">{line}</p>) : <p className="hint">Nenhum buraco com esta equipe.</p>}
      {coverageReport(db).filter((row) => row.gapDays > 0).map((row) => (
        <p key={`${row.sectorId}-${row.kind}`}><strong>{coverageSentence(row)}</strong></p>
      ))}
    </div>
  );
}

function ScheduleTab(props: {
  date: string;
  onDate: (date: string) => void;
  monday: string;
  onMonday: (monday: string) => void;
  year: number;
  month: number;
  onMonth: (delta: number) => void;
  view: 'dia' | 'semana' | 'mes';
  onView: (view: 'dia' | 'semana' | 'mes') => void;
  onPrint: () => void;
  onSend: (kind: 'dia' | 'semana' | 'mes') => void;
  onSheet: () => void;
  onCsv: () => void;
  onAbsence: () => void;
  onChange: (id: string, date: string) => void;
}) {
  const rows = sundayPay(useStore().db, props.year, props.month);
  return (
    <div data-screen="aba-escala">
      <h1>Escala</h1>
      <div className="choice">
        <button className={`btn ${props.view === 'dia' ? 'on' : ''}`} type="button" onClick={() => props.onView('dia')}>Hoje</button>
        <button className={`btn ${props.view === 'semana' ? 'on' : ''}`} type="button" onClick={() => props.onView('semana')}>Semana</button>
        <button className={`btn ${props.view === 'mes' ? 'on' : ''}`} type="button" onClick={() => props.onView('mes')}>Mês</button>
      </div>
      {props.view === 'dia' ? (
        <HomeScreen date={props.date} onDate={props.onDate} onPrint={props.onPrint} onSend={() => props.onSend('dia')} />
      ) : null}
      {props.view === 'semana' ? (
        <WeekScreen
          monday={props.monday}
          onMonday={props.onMonday}
          onChange={props.onChange}
          onAbsence={props.onAbsence}
          onPrint={props.onPrint}
          onSend={() => props.onSend('semana')}
        />
      ) : null}
      {props.view === 'mes' ? (
        <MonthScreen
          year={props.year}
          month={props.month}
          onMove={props.onMonth}
          onPrint={props.onPrint}
          onSend={() => props.onSend('mes')}
          onSheet={props.onSheet}
          onCsv={props.onCsv}
          onGenerate={() => undefined}
        />
      ) : null}
      {props.view === 'mes' && rows.length ? <p className="hint">Pagamento do domingo: confirmar com o contador.</p> : null}
    </div>
  );
}
