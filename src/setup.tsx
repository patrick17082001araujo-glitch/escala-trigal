import { useState } from 'react';
import type { ChangeEvent } from 'react';
import { exampleDatabase } from './data/seed';
import { fileToPhoto } from './lib/files';
import { withGenerated } from './lib/generate';
import { monthBounds, shiftMonth } from './lib/dates';
import { WEEKDAY_NAMES, SUGGESTED_SECTORS } from './types';
import type { DayHours, Employee, Period, Shift } from './types';
import { useStore } from './store';

const STEPS = ['Setores', 'Horários', 'Pessoas por horário', 'Equipe', 'Revisão'];

export function SetupWizard({ onDone, canLeave }: { onDone: () => void; canLeave: boolean }) {
  const { db, photos, write, setPhoto } = useStore();
  const [step, setStep] = useState(1);
  const [sectorPage, setSectorPage] = useState(-1);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  function loadExample() {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    const start = monthBounds(year, month).from;
    const end = monthBounds(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month).to;
    const seeded = withGenerated(exampleDatabase(), start, end);
    seeded.settings.setupDone = false;
    write(() => seeded);
    setStep(1);
    setSectorPage(-1);
  }

  function finish() {
    const today = new Date();
    const year = today.getFullYear();
    const month = today.getMonth() + 1;
    const start = monthBounds(year, month).from;
    const end = monthBounds(shiftMonth(year, month, 1).year, shiftMonth(year, month, 1).month).to;
    write((current) => {
      const next = withGenerated(current, start, end);
      next.settings = { ...next.settings, setupDone: true };
      return next;
    });
    onDone();
  }

  function addSector(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const id = `setor-${crypto.randomUUID()}`;
    write((current) => ({
      ...current,
      sectors: current.sectors.concat({ id, name: trimmed }),
      shifts: current.shifts.concat(defaultShifts(id)),
      needs: current.needs.concat(defaultNeeds(id)),
    }));
    setDraftName('');
  }

  function renameSector(id: string, name: string) {
    write((current) => ({
      ...current,
      sectors: current.sectors.map((sector) => (sector.id === id ? { ...sector, name } : sector)),
    }));
  }

  function removeSector(id: string) {
    write((current) => ({
      ...current,
      sectors: current.sectors.filter((sector) => sector.id !== id),
      shifts: current.shifts.filter((shift) => shift.sectorId !== id),
      needs: current.needs.filter((need) => need.sectorId !== id),
      employees: current.employees.filter((employee) => employee.sectorId !== id),
    }));
  }

  const sector = sectorPage >= 0 ? db.sectors[sectorPage] : undefined;

  return (
    <div className="setup" data-screen="setup" data-step={step}>
      <p className="progress">Passo {step} de 5 · {STEPS[step - 1]}</p>
      <div className="dots" aria-hidden="true">
        {STEPS.map((label, index) => <span key={label} className={index + 1 === step ? 'on' : ''} />)}
      </div>

      {step === 1 ? (
        <section>
          <h1>1. Setores da padaria</h1>
          <p>Quais áreas existem? Pode acrescentar, mudar o nome ou tirar.</p>
          <button className="btn btn-primary" type="button" onClick={loadExample}>Usar exemplo da Trigal</button>
          <div className="choice">
            {SUGGESTED_SECTORS.filter((name) => !db.sectors.some((sectorItem) => sectorItem.name === name)).map((name) => (
              <button key={name} className="btn" type="button" onClick={() => addSector(name)}>{name}</button>
            ))}
          </div>
          {db.sectors.map((item) => (
            <label className="field" key={item.id}>
              Nome do setor
              <input value={item.name} onChange={(event) => renameSector(item.id, event.target.value)} />
              <button className="btn" type="button" onClick={() => removeSector(item.id)}>Tirar {item.name}</button>
            </label>
          ))}
          <label className="field">
            Outro setor
            <input value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="Escreva o nome" />
          </label>
          <button className="btn" type="button" onClick={() => addSector(draftName)}>Acrescentar setor</button>
          <div className="stack">
            <button className="btn btn-primary" type="button" onClick={() => { setSectorPage(-1); setStep(2); }}>Continuar</button>
          </div>
        </section>
      ) : null}

      {step === 2 && sectorPage < 0 ? (
        <section>
          <h1>2. Dias e domingo extra</h1>
          <p>A padaria abre de segunda a sábado. O sábado pode ter outro horário, mais adiante.</p>
          <div className="choice">
            {WEEKDAY_NAMES.slice(0, 6).map((name, weekday) => {
              const open = db.settings.openWeekdays.includes(weekday);
              return (
                <button
                  key={name}
                  className={`btn ${open ? 'on' : ''}`}
                  type="button"
                  onClick={() => write((current) => ({
                    ...current,
                    settings: {
                      ...current.settings,
                      openWeekdays: open
                        ? current.settings.openWeekdays.filter((day) => day !== weekday)
                        : current.settings.openWeekdays.concat(weekday).sort(),
                    },
                  }))}
                >
                  {name} {open ? 'aberto' : 'fechado'}
                </button>
              );
            })}
          </div>
          <h2>Domingo (extra)</h2>
          <p>O domingo não entra na semana normal. É um horário extra, pago à parte.</p>
          <button
            className={`btn ${db.settings.sundayExtra ? 'on' : ''}`}
            type="button"
            onClick={() => write((current) => ({ ...current, settings: { ...current.settings, sundayExtra: !current.settings.sundayExtra } }))}
          >
            {db.settings.sundayExtra ? 'Domingo aberto como extra' : 'Domingo fechado'}
          </button>
          {db.settings.sundayExtra ? (
            <>
              <label className="field">Entrada<input type="time" value={db.settings.sundayStart} onChange={(event) => write((current) => ({ ...current, settings: { ...current.settings, sundayStart: event.target.value } }))} /></label>
              <label className="field">Saída<input type="time" value={db.settings.sundayEnd} onChange={(event) => write((current) => ({ ...current, settings: { ...current.settings, sundayEnd: event.target.value } }))} /></label>
              <label className="field">Pausa em minutos<input inputMode="numeric" value={db.settings.sundayBreak} onChange={(event) => write((current) => ({ ...current, settings: { ...current.settings, sundayBreak: Number(event.target.value) || 0 } }))} /></label>
            </>
          ) : null}
          <div className="stack">
            <button className="btn" type="button" onClick={() => setStep(1)}>Voltar</button>
            <button className="btn btn-primary" type="button" onClick={() => setSectorPage(db.sectors.length ? 0 : -2)}>Continuar</button>
          </div>
        </section>
      ) : null}

      {step === 2 && sector ? (
        <SectorHours
          sectorName={sector.name}
          shifts={db.shifts.filter((shift) => shift.sectorId === sector.id)}
          onChange={(shiftId, weekday, patch) => write((current) => ({
            ...current,
            shifts: current.shifts.map((shift) => shift.id === shiftId ? { ...shift, times: shift.times.map((time) => time.weekday === weekday ? { ...time, ...patch } : time) } : shift),
          }))}
          onBack={() => setSectorPage(sectorPage - 1)}
          onNext={() => {
            if (sectorPage + 1 < db.sectors.length) setSectorPage(sectorPage + 1);
            else setStep(3);
          }}
        />
      ) : null}

      {step === 2 && sectorPage === -2 ? (
        <section>
          <p>Nenhum setor ainda. Volte e acrescente um setor.</p>
          <button className="btn" type="button" onClick={() => setSectorPage(-1)}>Voltar</button>
        </section>
      ) : null}

      {step === 3 ? (
        <section>
          <h1>3. Quantas pessoas</h1>
          <p>Quantas pessoas cada setor precisa em cada horário, de segunda a sábado. O domingo extra fica no fim.</p>
          {db.sectors.map((item) => (
            <div className="card" key={item.id}>
              <h2>{item.name}</h2>
              {(['manha', 'tarde'] as const).map((kind) => (
                <NeedStepper key={kind} label={kind === 'manha' ? 'Manhã' : 'Tarde'} value={needOf(db.needs, item.id, kind, 0)} onChange={(count) => setNeed(write, item.id, kind, count)} />
              ))}
              {db.settings.sundayExtra ? (
                <NeedStepper label="Domingo (extra)" value={needOf(db.needs, item.id, 'extra', 6)} onChange={(count) => setNeed(write, item.id, 'extra', count)} />
              ) : null}
            </div>
          ))}
          <div className="stack">
            <button className="btn" type="button" onClick={() => { setSectorPage(db.sectors.length - 1); setStep(2); }}>Voltar</button>
            <button className="btn btn-primary" type="button" onClick={() => setStep(4)}>Continuar</button>
          </div>
        </section>
      ) : null}

      {step === 4 && !editing ? (
        <section>
          <h1>4. A equipe</h1>
          <p>Acrescente uma pessoa de cada vez.</p>
          {db.employees.map((employee) => (
            <button className="person-btn" type="button" key={employee.id} onClick={() => setEditing(employee.id)}>
              <span><strong>{employee.name || 'Sem nome'}</strong><span className="meta">{db.sectors.find((item) => item.id === employee.sectorId)?.name} · {employee.period === 'tarde' ? 'Tarde' : 'Manhã'}</span></span>
            </button>
          ))}
          <div className="stack">
            <button className="btn btn-primary" type="button" onClick={() => {
              const sectorId = db.sectors[0]?.id ?? '';
              const shift = db.shifts.find((item) => item.sectorId === sectorId);
              const person = emptyPerson(sectorId, shift?.id ?? '', shift?.kind ?? 'manha');
              write((current) => ({ ...current, employees: current.employees.concat(person) }));
              setEditing(person.id);
            }}>Nova pessoa</button>
            <button className="btn" type="button" onClick={() => setStep(3)}>Voltar</button>
            <button className="btn btn-primary" type="button" onClick={() => setStep(5)}>Continuar</button>
          </div>
        </section>
      ) : null}

      {step === 4 && editing ? (
        <PersonQuestions
          employee={db.employees.find((item) => item.id === editing)}
          photo={photos[editing]}
          onPhoto={async (file) => setPhoto(editing, await fileToPhoto(file))}
          onChange={(patch) => write((current) => ({
            ...current,
            employees: current.employees.map((employee) => employee.id === editing ? { ...employee, ...patch } : employee),
          }))}
          onHours={(weekday, patch) => write((current) => ({
            ...current,
            employees: current.employees.map((employee) => {
              if (employee.id !== editing) return employee;
              const base = employee.hours.length ? employee.hours : copyShiftHours(current.shifts.find((shift) => shift.id === employee.shiftId));
              return { ...employee, customHours: true, hours: base.map((time) => time.weekday === weekday ? { ...time, ...patch } : time) };
            }),
          }))}
          onRemove={() => {
            write((current) => ({ ...current, employees: current.employees.filter((employee) => employee.id !== editing) }));
            setEditing(null);
          }}
          onBack={() => setEditing(null)}
        />
      ) : null}

      {step === 5 ? (
        <section>
          <h1>5. Está certo?</h1>
          <p>Olhe a equipe. Se estiver certo, a escala da semana e do mês é montada.</p>
          {db.sectors.map((item) => (
            <div className="card" key={item.id}>
              <h2>{item.name}</h2>
              {(['manha', 'tarde'] as const).map((kind) => {
                const names = db.employees.filter((employee) => employee.sectorId === item.id && employee.period === kind).map((employee) => employee.name);
                return <p key={kind}><strong>{kind === 'manha' ? 'Manhã' : 'Tarde'}:</strong> {names.join(', ') || 'ninguém'}</p>;
              })}
              {db.settings.sundayExtra ? (
                <p><strong>Domingo (extra):</strong> {db.employees.filter((employee) => employee.sectorId === item.id && employee.sundayMode !== 'nao').map((employee) => employee.name).join(', ') || 'ninguém na vez'}</p>
              ) : null}
            </div>
          ))}
          <p className="hint">Pagamento do domingo: confirmar com o contador.</p>
          <div className="dialog-actions">
            <button className="btn" type="button" onClick={() => setStep(1)}>Quero mudar</button>
            <button className="btn btn-green" type="button" onClick={finish}>Sim</button>
          </div>
          {canLeave ? <button className="btn" type="button" onClick={onDone}>Voltar para a escala</button> : null}
        </section>
      ) : null}
    </div>
  );
}

function SectorHours({
  sectorName,
  shifts,
  onChange,
  onBack,
  onNext,
}: {
  sectorName: string;
  shifts: Shift[];
  onChange: (shiftId: string, weekday: number, patch: Partial<DayHours>) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <section>
      <h1>2. Horários de {sectorName}</h1>
      <p>Segunda a sexta usam o mesmo horário. O sábado fica separado.</p>
      {shifts.map((shift) => {
        const week = shift.times.find((time) => time.weekday === 0);
        const saturday = shift.times.find((time) => time.weekday === 5);
        return (
          <div className="card" key={shift.id}>
            <h2>{shift.name}</h2>
            <p className="hint">Segunda a sexta</p>
            <TimeRow time={week} onChange={(patch) => {
              for (const weekday of [0, 1, 2, 3, 4]) onChange(shift.id, weekday, patch);
            }} />
            <p className="hint">Sábado</p>
            <TimeRow time={saturday} onChange={(patch) => onChange(shift.id, 5, patch)} />
          </div>
        );
      })}
      <div className="stack">
        <button className="btn" type="button" onClick={onBack}>Voltar</button>
        <button className="btn btn-primary" type="button" onClick={onNext}>Continuar</button>
      </div>
    </section>
  );
}

function TimeRow({ time, onChange }: { time?: DayHours; onChange: (patch: Partial<DayHours>) => void }) {
  if (!time) return null;
  return (
    <>
      <label className="field">Entrada<input type="time" value={time.start} onChange={(event) => onChange({ start: event.target.value })} /></label>
      <label className="field">Saída<input type="time" value={time.end} onChange={(event) => onChange({ end: event.target.value })} /></label>
      <label className="field">Pausa em minutos<input inputMode="numeric" value={time.breakMin} onChange={(event) => onChange({ breakMin: Number(event.target.value) || 0 })} /></label>
    </>
  );
}

function NeedStepper({ label, value, onChange }: { label: string; value: number; onChange: (count: number) => void }) {
  return (
    <div className="stepper">
      <span>{label}</span>
      <button className="btn" type="button" onClick={() => onChange(Math.max(0, value - 1))}>Menos</button>
      <strong>{value}</strong>
      <button className="btn" type="button" onClick={() => onChange(value + 1)}>Mais</button>
    </div>
  );
}

function PersonQuestions({
  employee,
  photo,
  onPhoto,
  onChange,
  onHours,
  onRemove,
  onBack,
}: {
  employee?: Employee;
  photo?: string;
  onPhoto: (file: File) => void;
  onChange: (patch: Partial<Employee>) => void;
  onHours: (weekday: number, patch: Partial<DayHours>) => void;
  onRemove: () => void;
  onBack: () => void;
}) {
  const { db } = useStore();
  if (!employee) return null;
  const week = (employee.customHours ? employee.hours : db.shifts.find((shift) => shift.id === employee.shiftId)?.times ?? []).find((time) => time.weekday === 0);
  const saturday = (employee.customHours ? employee.hours : db.shifts.find((shift) => shift.id === employee.shiftId)?.times ?? []).find((time) => time.weekday === 5);
  return (
    <section>
      <h1>4. Esta pessoa</h1>
      <ol className="steps">
        <li>Escreva o nome.</li>
        <li>Escolha o setor e o horário.</li>
        <li>Confira entrada, saída e pausa.</li>
        <li>Toque em Pronto. No fim, a pergunta é: Está certo?</li>
      </ol>
      <label className="field">Nome<input value={employee.name} onChange={(event) => onChange({ name: event.target.value })} /></label>
      <PhotoButton photo={photo} onPhoto={onPhoto} />
      <p className="hint">Setor</p>
      <div className="choice">
        {db.sectors.map((sector) => (
          <button key={sector.id} className={`btn ${employee.sectorId === sector.id ? 'on' : ''}`} type="button" onClick={() => {
            const shift = db.shifts.find((item) => item.sectorId === sector.id) ?? db.shifts.find((item) => item.sectorId === sector.id && item.kind === 'tarde');
            onChange({ sectorId: sector.id, shiftId: shift?.id ?? employee.shiftId, period: shift?.kind ?? employee.period });
          }}>{sector.name}</button>
        ))}
      </div>
      <p className="hint">Horário</p>
      <div className="choice">
        {db.shifts.filter((shift) => shift.sectorId === employee.sectorId).map((shift) => (
          <button key={shift.id} className={`btn ${employee.shiftId === shift.id ? 'on' : ''}`} type="button" onClick={() => onChange({ shiftId: shift.id, period: shift.kind })}>{shift.name}</button>
        ))}
      </div>
      <p className="hint">Segunda a sexta</p>
      <TimeRow time={week} onChange={(patch) => { for (const day of [0, 1, 2, 3, 4]) onHours(day, patch); }} />
      <p className="hint">Sábado</p>
      <TimeRow time={saturday} onChange={(patch) => onHours(5, patch)} />
      <label className="field">Horas na semana<input inputMode="numeric" value={employee.weeklyHours} onChange={(event) => onChange({ weeklyHours: Number(event.target.value) || 0 })} /></label>
      <NeedStepper label="Dias na semana" value={employee.daysPerWeek} onChange={(count) => onChange({ daysPerWeek: Math.min(6, Math.max(1, count)) })} />
      <p className="hint">Folga</p>
      <div className="choice">
        <button className={`btn ${employee.dayOffMode === 'gira' ? 'on' : ''}`} type="button" onClick={() => onChange({ dayOffMode: 'gira', fixedDayOff: null })}>Muda toda semana</button>
        <button className={`btn ${employee.dayOffMode === 'fixa' ? 'on' : ''}`} type="button" onClick={() => onChange({ dayOffMode: 'fixa', fixedDayOff: employee.fixedDayOff ?? 0 })}>Folga fixa</button>
      </div>
      {employee.dayOffMode === 'fixa' ? (
        <div className="choice">
          {WEEKDAY_NAMES.slice(0, 6).map((name, weekday) => (
            <button key={name} className={`btn ${employee.fixedDayOff === weekday ? 'on' : ''}`} type="button" onClick={() => onChange({ fixedDayOff: weekday })}>{name}</button>
          ))}
        </div>
      ) : null}
      <p className="hint">Domingo (extra)</p>
      <div className="choice">
        <button className={`btn ${employee.sundayMode === 'nao' ? 'on' : ''}`} type="button" onClick={() => onChange({ sundayMode: 'nao' })}>Não</button>
        <button className={`btn ${employee.sundayMode === 'vez' ? 'on' : ''}`} type="button" onClick={() => onChange({ sundayMode: 'vez' })}>Entra na vez</button>
        <button className={`btn ${employee.sundayMode === 'sempre' ? 'on' : ''}`} type="button" onClick={() => onChange({ sundayMode: 'sempre' })}>Sempre que puder</button>
      </div>
      <div className="stack">
        <button className="btn" type="button" onClick={onRemove}>Tirar esta pessoa</button>
        <button className="btn btn-primary" type="button" onClick={onBack}>Pronto</button>
      </div>
    </section>
  );
}

function PhotoButton({ photo, onPhoto }: { photo?: string; onPhoto: (file: File) => void }) {
  return (
    <>
      {photo ? <img className="face" src={photo} alt="" /> : null}
      <label className="btn">
        {photo ? 'Trocar foto' : 'Colocar foto'}
        <input hidden type="file" accept="image/*" onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          if (file) onPhoto(file);
        }} />
      </label>
    </>
  );
}

function emptyPerson(sectorId: string, shiftId: string, period: Period): Employee {
  return {
    id: `pessoa-${crypto.randomUUID()}`,
    name: '',
    sectorId,
    shiftId,
    period,
    weeklyHours: 30,
    daysPerWeek: 5,
    active: true,
    example: false,
    dayOffMode: 'gira',
    fixedDayOff: null,
    followShop: true,
    workDays: [],
    customHours: false,
    hours: [],
    sundayMode: 'nao',
    today: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6, start: '06:00', end: '12:00', breakMin: 0 })),
    plan: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, works: weekday < 6 && weekday !== 2, start: '06:00', end: '12:00', breakMin: 0 })),
    usePlan: false,
  };
}

function defaultShifts(sectorId: string): Shift[] {
  const times = (morning: boolean): DayHours[] => [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    start: morning ? '06:00' : '13:30',
    end: morning ? '12:00' : '19:30',
    breakMin: 0,
    toConfirm: false,
  }));
  return [
    { id: `${sectorId}-manha`, sectorId, kind: 'manha', name: 'Manhã', times: times(true) },
    { id: `${sectorId}-tarde`, sectorId, kind: 'tarde', name: 'Tarde', times: times(false) },
  ];
}

function defaultNeeds(sectorId: string) {
  const list = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    list.push({ sectorId, kind: 'manha' as const, weekday, count: weekday < 6 ? 1 : 0 });
    list.push({ sectorId, kind: 'tarde' as const, weekday, count: weekday < 6 ? 1 : 0 });
    list.push({ sectorId, kind: 'extra' as const, weekday, count: weekday === 6 ? 0 : 0 });
  }
  return list;
}

function needOf(needs: { sectorId: string; kind: string; weekday: number; count: number }[], sectorId: string, kind: string, weekday: number) {
  return needs.find((need) => need.sectorId === sectorId && need.kind === kind && need.weekday === weekday)?.count ?? 0;
}

function setNeed(write: ReturnType<typeof useStore>['write'], sectorId: string, kind: 'manha' | 'tarde' | 'extra', count: number) {
  write((current) => ({
    ...current,
    needs: current.needs.some((need) => need.sectorId === sectorId && need.kind === kind && need.weekday === (kind === 'extra' ? 6 : 0))
      ? current.needs.map((need) => {
        if (need.sectorId !== sectorId || need.kind !== kind) return need;
        if (kind === 'extra') return need.weekday === 6 ? { ...need, count } : need;
        if (need.weekday < 6) return { ...need, count };
        return need;
      })
      : current.needs.concat(kind === 'extra'
        ? [{ sectorId, kind, weekday: 6, count }]
        : [0, 1, 2, 3, 4, 5].map((weekday) => ({ sectorId, kind, weekday, count }))),
  }));
}

function copyShiftHours(shift?: Shift): DayHours[] {
  return shift?.times.map((time) => ({ ...time })) ?? [];
}
