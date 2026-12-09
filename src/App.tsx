import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Loaf } from './bits';
import { addDays, monthBounds, mondayOf, parseISODate, shiftMonth, todayISO } from './lib/dates';
import { dayLines, dayTitle, rangeText } from './lib/describe';
import { dayCard, downloadBlob, downloadBytes } from './lib/files';
import { schedulePdf } from './lib/pdf';
import { payloadFrom, shareUrl } from './lib/share';
import { monthCsv, monthXlsx } from './lib/xlsx';
import {
  CoverScreen,
  HelpScreen,
  HourEditor,
  HoursScreen,
  LimitsScreen,
  readBackup,
} from './manage-screens';
import { PrintViews } from './print-views';
import type { PrintJob, Screen } from './screen';
import { FourTabs, PersonDays, type TabId } from './four-tabs';
import { useStore } from './store';
import { SyncStatusLine } from './sync-ui';
import { PeopleUiProvider, PersonEditScreen, usePeopleUi } from './person-actions';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

function anchorOf(screen: Screen) {
  const today = todayISO();
  if (screen.name === 'hoje') {
    const date = parseISODate(screen.date);
    return { date: screen.date, monday: mondayOf(screen.date), year: date.getFullYear(), month: date.getMonth() + 1 };
  }
  if (screen.name === 'semana') {
    const date = parseISODate(screen.monday);
    return { date: screen.monday, monday: screen.monday, year: date.getFullYear(), month: date.getMonth() + 1 };
  }
  if (screen.name === 'mes') return { date: `${screen.year}-${String(screen.month).padStart(2, '0')}-01`, monday: mondayOf(`${screen.year}-${String(screen.month).padStart(2, '0')}-01`), year: screen.year, month: screen.month };
  const date = parseISODate(today);
  return { date: today, monday: mondayOf(today), year: date.getFullYear(), month: date.getMonth() + 1 };
}

function jobFrom(kind: PrintJob['kind'], anchor: ReturnType<typeof anchorOf>): PrintJob {
  return { kind, ...anchor };
}

function isRoot(screen: Screen, readOnly: boolean): boolean {
  if (readOnly) return screen.name === 'hoje' || screen.name === 'semana' || screen.name === 'mes';
  return screen.name === 'hoje' || screen.name === 'semana' || screen.name === 'pessoas' || screen.name === 'mais';
}

function screenTitle(screen: Screen): string {
  switch (screen.name) {
    case 'semana': return 'Semana';
    case 'mes': return 'Mês';
    case 'pessoas': return 'Funcionários';
    case 'pessoa': return screen.id === 'nova' ? 'Nova pessoa' : 'Mudar o nome';
    case 'falta': return 'Alguém faltou';
    case 'mais': return 'Mais opções';
    case 'montar': return 'Montar a escala';
    case 'cobertura': return 'Quantas pessoas faltam';
    case 'custos': return 'Custos do mês';
    case 'horarios': return 'Horários de trabalho';
    case 'horario': return 'Mudar horário';
    case 'limites': return 'Limites';
    case 'ajuda': return 'Ajuda';
    default: return '';
  }
}

export function Shell() {
  return (
    <PeopleUiProvider>
      <ShellInner />
    </PeopleUiProvider>
  );
}

function ShellInner() {
  const store = useStore();
  const peopleUi = usePeopleUi();
  const [stack, setStack] = useState<Screen[]>([{ name: 'hoje', date: todayISO() }]);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [chooser, setChooser] = useState(false);
  const [notice, setNotice] = useState('');
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null);
  const [tab, setTab] = useState<TabId>('hoje');
  const [editor, setEditor] = useState<{ id: string; which: 'today' | 'plan' } | null>(null);
  const [escalaView, setEscalaView] = useState<'dia' | 'semana' | 'mes'>('dia');
  const [escalaDate, setEscalaDate] = useState(todayISO());
  const [escalaMonday, setEscalaMonday] = useState(mondayOf(todayISO()));
  const [escalaMonth, setEscalaMonth] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() + 1 });
  const screen = stack[stack.length - 1];
  const anchor = anchorOf(screen);
  const root = isRoot(screen, store.readOnly);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function push(next: Screen) { setStack((current) => current.concat(next)); }
  function back() { setStack((current) => (current.length > 1 ? current.slice(0, -1) : current)); }
  function go(next: Screen) { setStack([next]); }

  async function send(kind: PrintJob['kind']) {
    const job = jobFrom(kind, anchor);
    const bounds = monthBounds(job.year, job.month);
    const from = kind === 'dia' ? job.date : kind === 'semana' ? job.monday : bounds.from;
    const to = kind === 'dia' ? job.date : kind === 'semana' ? addDays(job.monday, 5) : bounds.to;
    const title = kind === 'dia' ? dayTitle(job.date) : kind === 'semana' ? `Semana de ${job.monday}` : `Escala de ${job.month}/${job.year}`;
    const text = rangeText(store.db, from, to);
    const url = shareUrl(payloadFrom(store.db, from, to));
    let file: File | undefined;
    try {
      if (kind === 'dia') {
        const blob = await dayCard(dayLines(store.db, job.date), title);
        file = new File([blob], `escala-${job.date}.png`, { type: 'image/png' });
      } else {
        const bytes = schedulePdf(store.db, from, to, title);
        file = new File([new Uint8Array(bytes)], `escala-${from}.pdf`, { type: 'application/pdf' });
      }
      const data: ShareData = { title, text: `${title}\n\n${url}`, files: file ? [file] : undefined };
      if (navigator.share) {
        const allowed = !navigator.canShare || navigator.canShare(file ? { files: [file] } : data);
        if (allowed) {
          await navigator.share(file ? { files: [file], title, text: title } : data);
          return;
        }
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
    const message = text.length > 1400 ? `${title}\n\nAbra o link para ver a escala:\n${url}` : `${text}\n\nVer no celular:\n${url}`;
    const opened = window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
    if (!opened) {
      try {
        await navigator.clipboard.writeText(message);
        setNotice('Não abriu o WhatsApp. O texto foi copiado. Cole na conversa.');
      } catch {
        setNotice(message);
      }
    }
  }

  function print(kind: PrintJob['kind']) {
    document.body.dataset.print = 'escala';
    flushSync(() => setPrintJob(jobFrom(kind, anchor)));
    window.print();
  }

  async function install() {
    if (installEvent) {
      await installEvent.prompt();
      return;
    }
    setNotice('No Chrome, toque nos três pontinhos e depois em Adicionar à tela inicial.');
    push({ name: 'ajuda' });
  }

  async function onImport(file: File) {
    try {
      const data = await readBackup(file);
      const ok = await store.confirm('Salvar esta mudança?', 'Isto troca a escala deste celular pela cópia.');
      if (!ok) return;
      const photos = data.photos ?? {};
      const { photos: _photos, ...db } = data;
      void _photos;
      await store.replaceAll(db, photos);
      setNotice('Cópia trazida.');
    } catch {
      setNotice('Não consegui ler este arquivo.');
    }
  }

  return (
    <>
      <div className="shell">
        <header className="top">
          {screen.name === 'hoje' && root ? (
            <div className="brand">
              <Loaf />
              <div>
                <strong>Trigal</strong>
                <span>Padaria · Sapiranga</span>
              </div>
            </div>
          ) : (
            <div className="top-row">
              {!root ? <button className="btn btn-small no-print" type="button" onClick={back}>Voltar</button> : null}
              <h1>{screenTitle(screen)}</h1>
            </div>
          )}
        </header>
        {!store.readOnly ? <SyncStatusLine /> : null}
        {store.readOnly ? <div className="note">Você está só olhando esta escala. Nada fica salvo neste celular. <button className="btn" type="button" onClick={() => { location.hash = ''; }}>Fechar esta escala</button></div> : null}
        {notice ? <div className="note">{notice} <button className="btn" type="button" onClick={() => setNotice('')}>Fechar aviso</button></div> : null}
        <main>
          {peopleUi.editingId && !store.readOnly ? <PersonEditScreen /> : editor && !store.readOnly ? <PersonDays employeeId={editor.id} which={editor.which} onClose={() => setEditor(null)} /> : screen.name === 'falta' ? <CoverScreen initial={screen} onDone={back} /> : screen.name === 'ajuda' ? <HelpScreen onPrint={() => { document.body.dataset.print = 'guia'; window.print(); }} /> : screen.name === 'limites' ? <LimitsScreen /> : screen.name === 'horarios' ? <HoursScreen onOpen={(shiftId) => push({ name: 'horario', shiftId })} /> : screen.name === 'horario' ? <HourEditor shiftId={screen.shiftId} /> : (
            <FourTabs
              tab={tab}
              onEdit={(id, which) => setEditor({ id, which })}
              onHelp={() => push({ name: 'ajuda' })}
              onInstall={() => void install()}
              onImport={(file) => void onImport(file)}
              escala={{
                date: escalaDate,
                onDate: setEscalaDate,
                monday: escalaMonday,
                onMonday: setEscalaMonday,
                year: escalaMonth.year,
                month: escalaMonth.month,
                onMonth: (delta) => setEscalaMonth((current) => shiftMonth(current.year, current.month, delta)),
                view: escalaView,
                onView: setEscalaView,
                onPrint: () => setChooser(true),
                onSend: (kind) => void send(kind),
                onSheet: () => downloadBytes(`escala-trigal-${escalaMonth.year}-${String(escalaMonth.month).padStart(2, '0')}.xlsx`, monthXlsx(store.db, escalaMonth.year, escalaMonth.month), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
                onCsv: () => downloadBlob(`escala-trigal-${escalaMonth.year}-${String(escalaMonth.month).padStart(2, '0')}.csv`, new Blob([monthCsv(store.db, escalaMonth.year, escalaMonth.month)], { type: 'text/csv;charset=utf-8' })),
                onAbsence: () => push({ name: 'falta', step: 1 }),
                onChange: (id, date) => push({ name: 'falta', step: 3, date, absentId: id }),
              }}
            />
          )}
        </main>
        <nav className="tabs" aria-label="Abas">
          <button type="button" aria-current={tab === 'hoje' ? 'page' : undefined} onClick={() => { peopleUi.closeEdit(); setEditor(null); setTab('hoje'); go({ name: 'hoje', date: todayISO() }); }}>Como é hoje</button>
          <button type="button" aria-current={tab === 'nova' ? 'page' : undefined} onClick={() => { peopleUi.closeEdit(); setEditor(null); setTab('nova'); go({ name: 'hoje', date: todayISO() }); }}>Nova escala 5x2</button>
          <button type="button" aria-current={tab === 'escala' ? 'page' : undefined} onClick={() => { peopleUi.closeEdit(); setEditor(null); setTab('escala'); go({ name: 'hoje', date: todayISO() }); }}>Escala da semana / mês</button>
          <button type="button" aria-current={tab === 'custos' ? 'page' : undefined} onClick={() => { peopleUi.closeEdit(); setEditor(null); setTab('custos'); go({ name: 'hoje', date: todayISO() }); }}>Custos</button>
        </nav>
        {store.ask ? (
          <div className="dialog-back">
            <div className="dialog" role="dialog" aria-labelledby="confirm-title">
              <h2 id="confirm-title">{store.ask.question}</h2>
              {store.ask.detail ? <p>{store.ask.detail}</p> : null}
              <div className="dialog-actions">
                <button className="btn" type="button" onClick={() => store.answer(false)}>Não</button>
                <button className="btn btn-green" type="button" onClick={() => store.answer(true)}>Sim</button>
              </div>
            </div>
          </div>
        ) : null}
        {chooser ? (
          <div className="dialog-back">
            <div className="dialog" role="dialog" aria-labelledby="print-title">
              <h2 id="print-title">O que você quer imprimir?</h2>
              <div className="stack">
                <button className="btn" type="button" onClick={() => { setChooser(false); print('dia'); }}>Imprimir este dia</button>
                <button className="btn" type="button" onClick={() => { setChooser(false); print('semana'); }}>Imprimir esta semana</button>
                <button className="btn" type="button" onClick={() => { setChooser(false); print('mes'); }}>Imprimir o mês inteiro</button>
                <button className="btn" type="button" onClick={() => setChooser(false)}>Voltar</button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <div id="print-root">
        <PrintViews db={store.db} job={printJob ?? { kind: 'dia', ...anchor }} />
      </div>
    </>
  );
}
