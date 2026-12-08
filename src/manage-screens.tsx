import { useRef, useState } from 'react';
import guia from '../GUIA.md?raw';
import { Guide } from './bits';
import { sectorColor } from './schedule-screens';
import { Face } from './bits';
import { fileToPhoto } from './lib/files';
import { withGenerated } from './lib/generate';
import { monthBounds, shiftMonth, todayISO, weekdayName } from './lib/dates';
import { markAbsence } from './lib/edits';
import { coverageReport, coverageSentence, scenarioCost, sundayPay } from './lib/coverage';
import { money, periodChoiceLabel } from './lib/phrases';
import { isBackup } from './lib/storage';
import { WEEKDAY_NAMES } from './types';
import type { Employee, Scenario } from './types';
import type { Screen } from './screen';
import { useStore } from './store';
import { SyncControls } from './sync-ui';

export function PeopleScreen({ onOpen }: { onOpen: (id: string) => void }) {
  const { db, photos } = useStore();
  return (
    <div>
      <p className="hint">Toque no nome para mudar.</p>
      {db.sectors.map((sector) => {
        const people = db.employees.filter((employee) => employee.sectorId === sector.id);
        if (!people.length) return null;
        return (
          <section key={sector.id}>
            <h2>{sector.name}</h2>
            {people.map((employee) => (
              <button className="person-btn" type="button" key={employee.id} onClick={() => onOpen(employee.id)}>
                <Face employee={employee} photo={photos[employee.id]} color={sectorColor(db, sector.id)} />
                <span>
                  <strong>{employee.name}{employee.example ? <span className="badge">Exemplo</span> : null}</strong>
                  <span className="meta">{periodChoiceLabel(employee.period)} · {employee.weeklyHours} horas na semana</span>
                </span>
              </button>
            ))}
          </section>
        );
      })}
      <div className="stack">
        <button className="btn btn-primary" type="button" onClick={() => onOpen('nova')}>Nova pessoa</button>
      </div>
    </div>
  );
}

export function PersonScreen({ id, onDone }: { id: string; onDone: () => void }) {
  const { db, photos, commit, confirm, write, setPhoto } = useStore();
  const existing = db.employees.find((employee) => employee.id === id);
  const firstSector = db.sectors[0];
  const firstShift = db.shifts.find((shift) => shift.sectorId === firstSector?.id);
  const [draft, setDraft] = useState<Employee>(() => existing ?? {
    id: `pessoa-${crypto.randomUUID()}`,
    name: '',
    sectorId: firstSector?.id ?? '',
    shiftId: firstShift?.id ?? '',
    period: firstShift?.kind ?? 'manha',
    weeklyHours: 30,
    daysPerWeek: 5,
    active: true,
    example: false,
    dayOffMode: 'gira',
    fixedDayOff: null,
    followShop: true,
    workDays: [],
    customHours: false,
    hours: firstShift?.times.map((time) => ({ ...time })) ?? [],
    sundayMode: 'nao',
    today: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6, start: '06:00', end: '12:00', breakMin: 0 })),
    plan: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6 && weekday !== 2, start: '06:00', end: '12:00', breakMin: 0 })),
    usePlan: false,
  });
  const [photo, setLocalPhoto] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = photo === undefined ? photos[draft.id] : photo ?? undefined;
  const times = draft.customHours ? draft.hours : db.shifts.find((shift) => shift.id === draft.shiftId)?.times ?? draft.hours;

  async function save() {
    const name = draft.name.trim();
    if (!name) {
      setError('Escreva o nome.');
      return;
    }
    const next = { ...draft, name, example: Boolean(existing?.example && name === existing.name) };
    const ok = await commit((current) => ({
      ...current,
      employees: current.employees.some((employee) => employee.id === next.id)
        ? current.employees.map((employee) => (employee.id === next.id ? next : employee))
        : current.employees.concat(next),
    }), 'O nome, o horário e a folga desta pessoa mudam.');
    if (!ok) return;
    if (photo === null) await setPhoto(next.id, null);
    if (typeof photo === 'string') await setPhoto(next.id, photo);
    onDone();
  }

  async function remove() {
    if (!existing) return onDone();
    const ok = await confirm('Tirar esta pessoa da lista?', 'O nome sai da escala.');
    if (!ok) return;
    write((current) => ({
      ...current,
      employees: current.employees.filter((employee) => employee.id !== existing.id),
      slots: current.slots.filter((slot) => slot.employeeId !== existing.id),
    }));
    await setPhoto(existing.id, null);
    onDone();
  }

  return (
    <div>
      <ol className="steps">
        <li>Escreva o nome novo.</li>
        <li>Ajuste o horário, as horas e a folga.</li>
        <li>Toque em Salvar.</li>
        <li>Toque em Sim.</li>
      </ol>
      <label className="field">Nome<input value={draft.name} onChange={(event) => { setDraft({ ...draft, name: event.target.value }); setError(''); }} /></label>
      {error ? <p className="gap">{error}</p> : null}
      <button className="btn" type="button" onClick={() => fileRef.current?.click()}>{shown ? 'Trocar foto' : 'Colocar foto'}</button>
      <input ref={fileRef} hidden type="file" accept="image/*" onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) setLocalPhoto(await fileToPhoto(file));
      }} />
      <p className="hint">Setor</p>
      <div className="choice">
        {db.sectors.map((sector) => (
          <button key={sector.id} className={`btn ${draft.sectorId === sector.id ? 'on' : ''}`} type="button" onClick={() => {
            const shift = db.shifts.find((item) => item.sectorId === sector.id && item.kind === draft.period) ?? db.shifts.find((item) => item.sectorId === sector.id);
            setDraft({ ...draft, sectorId: sector.id, shiftId: shift?.id ?? draft.shiftId, period: shift?.kind ?? draft.period });
          }}>{sector.name}</button>
        ))}
      </div>
      <p className="hint">Horário</p>
      <div className="choice">
        {db.shifts.filter((shift) => shift.sectorId === draft.sectorId).map((shift) => (
          <button key={shift.id} className={`btn ${draft.shiftId === shift.id ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, shiftId: shift.id, period: shift.kind, customHours: false, hours: shift.times.map((time) => ({ ...time })) })}>{shift.name}</button>
        ))}
      </div>
      <h2>Entrada, saída e pausa</h2>
      <p className="hint">O sábado é separado dos outros dias.</p>
      {WEEKDAY_NAMES.slice(0, 6).map((name, weekday) => {
        const time = times.find((item) => item.weekday === weekday);
        if (!time) return null;
        return (
          <div className="card" key={name}>
            <strong>{name}</strong>
            <label className="field">Entrada<input type="time" value={time.start} onChange={(event) => setDay(setDraft, weekday, { start: event.target.value }, times)} /></label>
            <label className="field">Saída<input type="time" value={time.end} onChange={(event) => setDay(setDraft, weekday, { end: event.target.value }, times)} /></label>
            <label className="field">Pausa em minutos<input inputMode="numeric" value={time.breakMin} onChange={(event) => setDay(setDraft, weekday, { breakMin: Number(event.target.value) || 0 }, times)} /></label>
          </div>
        );
      })}
      <label className="field">Horas na semana<input inputMode="numeric" value={draft.weeklyHours} onChange={(event) => setDraft({ ...draft, weeklyHours: Number(event.target.value) || 0 })} /></label>
      <div className="stepper">
        <span>Dias na semana</span>
        <button className="btn" type="button" onClick={() => setDraft({ ...draft, daysPerWeek: Math.max(1, draft.daysPerWeek - 1) })}>Menos</button>
        <strong>{draft.daysPerWeek}</strong>
        <button className="btn" type="button" onClick={() => setDraft({ ...draft, daysPerWeek: Math.min(6, draft.daysPerWeek + 1) })}>Mais</button>
      </div>
      <p className="hint">Folga</p>
      <div className="choice">
        <button className={`btn ${draft.dayOffMode === 'gira' ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, dayOffMode: 'gira' })}>Muda toda semana</button>
        <button className={`btn ${draft.dayOffMode === 'fixa' ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, dayOffMode: 'fixa', fixedDayOff: draft.fixedDayOff ?? 0 })}>Folga fixa</button>
      </div>
      {draft.dayOffMode === 'fixa' ? (
        <div className="choice">
          {WEEKDAY_NAMES.slice(0, 6).map((name, weekday) => (
            <button key={name} className={`btn ${draft.fixedDayOff === weekday ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, fixedDayOff: weekday })}>{name}</button>
          ))}
        </div>
      ) : null}
      <p className="hint">Domingo (extra)</p>
      <div className="choice">
        <button className={`btn ${draft.sundayMode === 'nao' ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, sundayMode: 'nao' })}>Não</button>
        <button className={`btn ${draft.sundayMode === 'vez' ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, sundayMode: 'vez' })}>Entra na vez</button>
        <button className={`btn ${draft.sundayMode === 'sempre' ? 'on' : ''}`} type="button" onClick={() => setDraft({ ...draft, sundayMode: 'sempre' })}>Sempre que puder</button>
      </div>
      <div className="savebar"><button className="btn btn-primary" type="button" onClick={() => void save()}>Salvar</button></div>
      {existing ? <button className="btn" type="button" onClick={() => void remove()}>Tirar da lista</button> : null}
    </div>
  );
}

function setDay(setDraft: (value: Employee | ((current: Employee) => Employee)) => void, weekday: number, patch: Partial<Employee['hours'][number]>, times: Employee['hours']) {
  setDraft((current) => {
    const base = current.customHours && current.hours.length ? current.hours : times.map((time) => ({ ...time }));
    return {
      ...current,
      customHours: true,
      hours: base.map((time) => (time.weekday === weekday ? { ...time, ...patch } : time)),
    };
  });
}

export function CoverScreen({ initial, onDone }: { initial: Extract<Screen, { name: 'falta' }>; onDone: () => void }) {
  const { db, commit } = useStore();
  const [step, setStep] = useState(initial.step);
  const [date, setDate] = useState(initial.date ?? todayISO());
  const [absentId, setAbsentId] = useState(initial.absentId ?? '');
  const [coverId, setCoverId] = useState<string | null>(null);
  const absent = db.employees.find((employee) => employee.id === absentId);
  const choices = db.employees.filter((employee) => employee.active && employee.id !== absentId);
  async function save() {
    if (!absent || coverId === null) return;
    const result = markAbsence(db, date, absent.id, coverId || null);
    const ok = await commit(() => result.db, result.warnings.join(' ') || 'A escala deste dia vai mudar.');
    if (ok) onDone();
  }
  return (
    <div>
      <p className="hint">Passo {step} de 3</p>
      {step === 1 ? (
        <div className="stack">
          <h2>1. Escolha o dia</h2>
          {db.settings.openWeekdays.map((weekday) => {
            const base = todayISO();
            const delta = weekday - ((new Date(`${base}T12:00:00`).getDay() + 6) % 7);
            const day = new Date(`${base}T12:00:00`);
            day.setDate(day.getDate() + delta);
            const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
            return <button className="btn" type="button" key={weekday} onClick={() => { setDate(iso); setStep(2); }}>{WEEKDAY_NAMES[weekday]}</button>;
          })}
        </div>
      ) : null}
      {step === 2 ? (
        <div className="stack">
          <h2>2. Escolha quem falta</h2>
          {db.slots.filter((slot) => slot.date === date && (slot.kind === 'work' || slot.kind === 'extra')).map((slot) => {
            const employee = db.employees.find((item) => item.id === slot.employeeId);
            if (!employee) return null;
            return <button className="btn" type="button" key={employee.id} onClick={() => { setAbsentId(employee.id); setStep(3); }}>{employee.name} · {slot.kind === 'extra' ? 'Domingo (extra)' : weekdayName(date)}</button>;
          })}
          <button className="btn" type="button" onClick={() => setStep(1)}>Passo anterior</button>
        </div>
      ) : null}
      {step === 3 && absent ? (
        <div className="stack">
          <h2>3. Escolha quem vai cobrir</h2>
          <p><strong>{absent.name}</strong></p>
          {choices.map((employee) => (
            <button key={employee.id} className={`btn ${coverId === employee.id ? 'on' : ''}`} type="button" onClick={() => setCoverId(employee.id)}>{employee.name}</button>
          ))}
          <button className={`btn ${coverId === '' ? 'on' : ''}`} type="button" onClick={() => setCoverId('')}>Ninguém vai cobrir</button>
          <button className="btn btn-primary" type="button" onClick={() => void save()}>Salvar</button>
        </div>
      ) : null}
    </div>
  );
}

export function GenerateScreen() {
  const { commit } = useStore();
  const [scope, setScope] = useState<'semana' | 'mes' | 'proximo'>('mes');
  async function run() {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    let from = monthBounds(year, month).from;
    let to = monthBounds(year, month).to;
    if (scope === 'semana') {
      const iso = todayISO();
      const mondayOffset = (new Date(`${iso}T12:00:00`).getDay() + 6) % 7;
      const monday = new Date(`${iso}T12:00:00`);
      monday.setDate(monday.getDate() - mondayOffset);
      from = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      const end = new Date(monday);
      end.setDate(end.getDate() + 6);
      to = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    }
    if (scope === 'proximo') {
      const next = shiftMonth(year, month, 1);
      from = monthBounds(next.year, next.month).from;
      to = monthBounds(next.year, next.month).to;
    }
    await commit((current) => withGenerated(current, from, to), 'A escala será montada de novo. O que você mudou à mão continua.');
  }
  return (
    <div>
      <ol className="steps">
        <li>Escolha a semana ou o mês.</li>
        <li>Toque em Montar.</li>
        <li>Toque em Sim.</li>
      </ol>
      <div className="stack">
        <button className={`btn ${scope === 'semana' ? 'on' : ''}`} type="button" onClick={() => setScope('semana')}>Esta semana</button>
        <button className={`btn ${scope === 'mes' ? 'on' : ''}`} type="button" onClick={() => setScope('mes')}>Este mês</button>
        <button className={`btn ${scope === 'proximo' ? 'on' : ''}`} type="button" onClick={() => setScope('proximo')}>O mês que vem</button>
        <button className="btn btn-primary" type="button" onClick={() => void run()}>Montar</button>
      </div>
    </div>
  );
}

export function CoverageScreen() {
  const { db } = useStore();
  const rows = coverageReport(db);
  return (
    <div>
      <p>Com a folga da semana, veja se a equipe fecha. Dá para mudar a quantidade em Montar minha equipe.</p>
      {rows.map((row) => <p key={`${row.sectorId}-${row.kind}`}><strong>{coverageSentence(row)}</strong></p>)}
    </div>
  );
}

export function CostScreen() {
  const { db, commit } = useStore();
  const [draft, setDraft] = useState<Scenario[]>(db.scenarios);
  const [multiplier, setMultiplier] = useState(db.settings.costMultiplier);
  const year = new Date().getFullYear();
  const month = new Date().getMonth() + 1;
  const sundays = sundayPay(db, year, month);
  return (
    <div>
      <p>A conta de cada pessoa é o salário vezes {String(multiplier).replace('.', ',')}. Isso inclui o 13º salário, as férias com o adicional de 1/3 e o FGTS de 8%. A contribuição do empregador já está dentro do DAS do Simples Nacional.</p>
      <p><strong>Estes valores são uma estimativa. Confirme com o contador.</strong></p>
      <label className="field">Multiplicador<input inputMode="decimal" value={String(multiplier).replace('.', ',')} onChange={(event) => setMultiplier(Number(event.target.value.replace(',', '.')) || 0)} /></label>
      {draft.map((scenario) => (
        <section className="card" key={scenario.id}>
          <label className="field">Nome do cálculo<input value={scenario.name} onChange={(event) => setDraft((current) => current.map((item) => item.id === scenario.id ? { ...item, name: event.target.value } : item))} /></label>
          {scenario.lines.map((line) => (
            <label className="field" key={line.id}>
              {line.label}
              <input inputMode="decimal" value={String(line.salary).replace('.', ',')} onChange={(event) => {
                const salary = Number(event.target.value.replace(/\./g, '').replace(',', '.')) || 0;
                setDraft((current) => current.map((item) => item.id === scenario.id ? { ...item, lines: item.lines.map((entry) => entry.id === line.id ? { ...entry, salary } : entry) } : item));
              }} />
            </label>
          ))}
          <p><strong>{money(scenarioCost(scenario.lines, multiplier))} por mês</strong></p>
        </section>
      ))}
      <h2>Domingo (extra)</h2>
      <p>Pagamento do domingo: confirmar com o contador.</p>
      {sundays.map((row) => <p key={row.name}><strong>{row.name}</strong> · {row.sundays} {row.sundays === 1 ? 'domingo' : 'domingos'} · {row.hours} horas</p>)}
      <div className="savebar">
        <button className="btn btn-primary" type="button" onClick={() => commit((current) => ({ ...current, scenarios: draft, settings: { ...current.settings, costMultiplier: multiplier } }))}>Salvar</button>
      </div>
    </div>
  );
}

export function HoursScreen({ onOpen }: { onOpen: (shiftId: string) => void }) {
  const { db } = useStore();
  return (
    <div>
      <p>Manhã e tarde, de segunda a sábado. O sábado de cada setor fica separado. Domingo é extra, das {db.settings.sundayStart} às {db.settings.sundayEnd}.</p>
      {db.shifts.map((shift) => {
        const week = shift.times.find((time) => time.weekday === 0);
        const saturday = shift.times.find((time) => time.weekday === 5);
        const sector = db.sectors.find((item) => item.id === shift.sectorId)?.name;
        return (
          <section className="card" key={shift.id}>
            <h2>{sector} · {shift.name}</h2>
            <p>Segunda a sexta: {week?.start} às {week?.end}</p>
            <p>Sábado: {saturday?.start} às {saturday?.end}</p>
            <button className="btn" type="button" onClick={() => onOpen(shift.id)}>Mudar estes horários</button>
          </section>
        );
      })}
    </div>
  );
}

export function HourEditor({ shiftId }: { shiftId: string }) {
  const { db, commit } = useStore();
  const original = db.shifts.find((shift) => shift.id === shiftId);
  const [times, setTimes] = useState(original?.times.map((time) => ({ ...time })) ?? []);
  if (!original) return <p>Não achei este horário.</p>;
  return (
    <div>
      <h2>{db.sectors.find((sector) => sector.id === original.sectorId)?.name} · {original.name}</h2>
      {times.filter((time) => time.weekday < 6).map((time) => (
        <section className="card" key={time.weekday}>
          <strong>{WEEKDAY_NAMES[time.weekday]}</strong>
          <label className="field">Entrada<input type="time" value={time.start} onChange={(event) => setTimes((current) => current.map((item) => item.weekday === time.weekday ? { ...item, start: event.target.value } : item))} /></label>
          <label className="field">Saída<input type="time" value={time.end} onChange={(event) => setTimes((current) => current.map((item) => item.weekday === time.weekday ? { ...item, end: event.target.value } : item))} /></label>
          <label className="field">Pausa em minutos<input inputMode="numeric" value={time.breakMin} onChange={(event) => setTimes((current) => current.map((item) => item.weekday === time.weekday ? { ...item, breakMin: Number(event.target.value) || 0 } : item))} /></label>
        </section>
      ))}
      <div className="savebar">
        <button className="btn btn-primary" type="button" onClick={() => commit((current) => ({
          ...current,
          shifts: current.shifts.map((shift) => shift.id === shiftId ? { ...shift, times } : shift),
        }), 'Os horários deste setor mudam.')}>Salvar</button>
      </div>
    </div>
  );
}

export function LimitsScreen() {
  const { db, commit } = useStore();
  const [draft, setDraft] = useState(db.settings);
  const fields: { key: 'maxWeeklyHours' | 'legacyWeeklyHours' | 'minRestHours' | 'maxConsecutiveDays'; label: string }[] = [
    { key: 'maxWeeklyHours', label: 'Aviso quando passar de quantas horas na semana' },
    { key: 'legacyWeeklyHours', label: 'Aviso do limite antigo' },
    { key: 'minRestHours', label: 'Descanso mínimo entre um dia e outro' },
    { key: 'maxConsecutiveDays', label: 'Máximo de dias seguidos' },
  ];
  return (
    <div>
      <p>Desde 16/12/2026, cada pessoa tem 2 dias de descanso na semana. Se trabalhar no domingo extra, precisa de 2 folgas de segunda a sábado. O limite é 42 horas e passa a 40 em 16/12/2027. O descanso entre um dia e outro é de 11 horas.</p>
      {fields.map((field) => (
        <label className="field" key={field.key}>
          {field.label}
          <input inputMode="numeric" value={draft[field.key]} onChange={(event) => setDraft({ ...draft, [field.key]: Number(event.target.value) || 0 })} />
        </label>
      ))}
      <div className="savebar"><button className="btn btn-primary" type="button" onClick={() => commit((current) => ({ ...current, settings: { ...current.settings, ...draft } }))}>Salvar</button></div>
    </div>
  );
}

export function HelpScreen({ onPrint }: { onPrint: () => void }) {
  return (
    <div>
      <Guide markdown={guia} />
      <SyncControls />
      <div className="stack no-print">
        <button className="btn" type="button" onClick={onPrint}>Imprimir este guia</button>
      </div>
    </div>
  );
}

export function MoreScreen({ onGo, onInstall, onImport, onSetup }: { onGo: (screen: Screen) => void; onInstall: () => void; onImport: (file: File) => void; onSetup: () => void }) {
  const { db, photos } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div className="stack">
      <button className="btn btn-primary" type="button" onClick={onSetup}>Montar minha equipe</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'montar' })}>Montar a escala</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'mes', year: new Date().getFullYear(), month: new Date().getMonth() + 1 })}>Ver o mês</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'cobertura' })}>Quantas pessoas faltam</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'custos' })}>Custos do mês</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'horarios' })}>Horários de trabalho</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'limites' })}>Limites de horas e descanso</button>
      <button className="btn" type="button" onClick={() => onGo({ name: 'ajuda' })}>Ajuda</button>
      <button className="btn" type="button" onClick={() => {
        const blob = new Blob([JSON.stringify({ ...db, photos })], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'escala-trigal-copia.json';
        link.click();
        URL.revokeObjectURL(url);
      }}>Guardar cópia</button>
      <button className="btn" type="button" onClick={() => fileRef.current?.click()}>Trazer cópia</button>
      <button className="btn" type="button" onClick={onInstall}>Instalar na tela inicial</button>
      <input ref={fileRef} hidden type="file" accept="application/json,.json" onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) onImport(file);
      }} />
    </div>
  );
}

export async function readBackup(file: File) {
  const data = JSON.parse(await file.text()) as unknown;
  if (!isBackup(data)) throw new Error('arquivo');
  return data;
}
