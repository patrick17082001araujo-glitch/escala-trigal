import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Period } from './types';
import { useStore } from './store';
import { captureRemoved, removePerson, restorePerson, updatePersonDetails, weeklyHoursOf } from './lib/people';
import type { RemovedPerson } from './lib/people';

const UNDO_MS = 10000;

interface UndoState {
  removed: RemovedPerson;
  photo: string | null;
}

interface PeopleUi {
  /** Abre a tela "Mudar nome" desta pessoa. */
  openEdit: (id: string) => void;
  /** Pergunta e exclui a pessoa, com opção de desfazer. */
  deletePerson: (id: string, onDeleted?: () => void) => Promise<void>;
  editingId: string | null;
  closeEdit: () => void;
}

const PeopleUiContext = createContext<PeopleUi | null>(null);

export function usePeopleUi(): PeopleUi {
  const value = useContext(PeopleUiContext);
  if (!value) throw new Error('PeopleUiProvider faltando');
  return value;
}

export function PeopleUiProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const undoTimer = useRef<number | undefined>(undefined);

  const deletePerson = useCallback(async (id: string, onDeleted?: () => void) => {
    const person = store.db.employees.find((employee) => employee.id === id);
    if (!person) return;
    const name = person.name || 'esta pessoa';
    const ok = await store.confirm(`Excluir ${name} da escala?`, 'Isso apaga os horários dela em todos os celulares.');
    if (!ok) return;
    const removed = captureRemoved(store.db, id);
    if (!removed) return;
    store.write((current) => removePerson(current, id));
    window.clearTimeout(undoTimer.current);
    setUndo({ removed, photo: store.photos[id] ?? null });
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
    onDeleted?.();
  }, [store]);

  function undoDelete() {
    if (!undo) return;
    const { removed, photo } = undo;
    store.write((current) => restorePerson(current, removed));
    if (photo) void store.setPhoto(removed.employee.id, photo);
    window.clearTimeout(undoTimer.current);
    setUndo(null);
  }

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);

  const value: PeopleUi = {
    openEdit: (id) => setEditingId(id),
    deletePerson,
    editingId,
    closeEdit: () => setEditingId(null),
  };

  return (
    <PeopleUiContext.Provider value={value}>
      {children}
      {undo ? (
        <div className="undo-bar" role="status">
          <span><strong>{undo.removed.employee.name || 'Pessoa'}</strong> saiu da escala.</span>
          <button className="btn btn-primary" type="button" onClick={undoDelete}>Desfazer</button>
        </div>
      ) : null}
    </PeopleUiContext.Provider>
  );
}

/** Os dois botões grandes de cada pessoa. */
export function PersonButtons({ id, onDeleted }: { id: string; onDeleted?: () => void }) {
  const ui = usePeopleUi();
  const { db, readOnly } = useStore();
  const person = db.employees.find((employee) => employee.id === id);
  if (readOnly) return null;
  const name = person?.name || 'esta pessoa';
  return (
    <div className="person-actions">
      <button className="btn btn-edit" type="button" aria-label={`Mudar nome de ${name}`} onClick={() => ui.openEdit(id)}>Mudar nome</button>
      <button className="btn btn-danger" type="button" aria-label={`Excluir ${name}`} onClick={() => void ui.deletePerson(id, onDeleted)}>Excluir pessoa</button>
    </div>
  );
}

/** Tela simples para mudar o nome, o setor e ver a carga horária. */
export function PersonEditScreen() {
  const ui = usePeopleUi();
  const { db, commit } = useStore();
  const person = db.employees.find((employee) => employee.id === ui.editingId);
  const [name, setName] = useState(person?.name ?? '');
  const [sectorId, setSectorId] = useState(person?.sectorId ?? db.sectors[0]?.id ?? '');
  const [period, setPeriod] = useState<Period>(person?.period ?? 'manha');
  const [error, setError] = useState('');
  if (!person) return <p>Não achei esta pessoa.</p>;
  const current = person;

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Escreva o nome.');
      return;
    }
    setError('');
    const ok = await commit((db2) => updatePersonDetails(db2, current.id, { name: trimmed, sectorId, period }), 'O nome e o setor desta pessoa mudam em todas as telas e em todos os celulares.');
    if (!ok) return;
    ui.closeEdit();
  }

  return (
    <div data-screen="mudar-nome">
      <h1>Mudar nome</h1>
      <label className="field field-big">Nome
        <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" autoCapitalize="words" />
      </label>
      {error ? <p className="alert" role="alert">{error}</p> : null}

      <div className="stack edit-buttons">
        <button className="btn btn-primary" type="button" onClick={() => void save()}>Salvar</button>
        <button className="btn" type="button" onClick={ui.closeEdit}>Voltar</button>
      </div>

      <p className="hint" id="setor-label">Setor / função</p>
      <div className="choice choice-wrap" role="group" aria-labelledby="setor-label">
        {db.sectors.map((sector) => (
          <button key={sector.id} className={`btn ${sectorId === sector.id ? 'on' : ''}`} type="button" aria-pressed={sectorId === sector.id} onClick={() => setSectorId(sector.id)}>{sector.name}</button>
        ))}
      </div>

      <p className="hint" id="periodo-label">Período</p>
      <div className="choice" role="group" aria-labelledby="periodo-label">
        <button className={`btn ${period === 'manha' ? 'on' : ''}`} type="button" aria-pressed={period === 'manha'} onClick={() => setPeriod('manha')}>De manhã</button>
        <button className={`btn ${period === 'tarde' ? 'on' : ''}`} type="button" aria-pressed={period === 'tarde'} onClick={() => setPeriod('tarde')}>De tarde</button>
      </div>

      <p className="note">Carga horária: <strong>{String(weeklyHoursOf(current)).replace('.', ',')} horas na semana</strong>. Para mudar, volte e marque os dias e horários da pessoa.</p>
    </div>
  );
}
