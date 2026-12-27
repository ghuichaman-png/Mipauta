import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { loadSnapshot, saveCompletion, type CompletionRow, type SaveInput, type Snapshot } from './queries';

export type PatientState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'inactive' }
  | { status: 'noPlan'; reason: 'ended' | 'notStarted' | 'none'; startDate?: string }
  | { status: 'ready'; snapshot: Snapshot };

type Ctx = {
  state: PatientState;
  refreshing: boolean;
  reload: () => Promise<void>;
  save: (input: Omit<SaveInput, 'sessionDate'>) => Promise<void>;
};

const PatientContext = createContext<Ctx | null>(null);

export function PatientDataProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [state, setState] = useState<PatientState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  const reload = useCallback(async () => {
    setRefreshing(true);
    try {
      const r = await loadSnapshot();
      if (r.kind === 'ok') setState({ status: 'ready', snapshot: r.snapshot });
      else if (r.kind === 'inactive') setState({ status: 'inactive' });
      else setState({ status: 'noPlan', reason: r.reason, startDate: r.startDate });
    } catch {
      // Si ya hay datos, se conservan; solo se informa error cuando no hay nada que mostrar.
      if (stateRef.current.status !== 'ready') setState({ status: 'error' });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ status: 'loading' });
      return;
    }
    void reload();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void reload();
    });
    return () => sub.remove();
  }, [enabled, reload]);

  const save = useCallback(async (input: Omit<SaveInput, 'sessionDate'>) => {
    const cur = stateRef.current;
    if (cur.status !== 'ready') throw new Error('sin datos');
    const row = await saveCompletion({ ...input, sessionDate: cur.snapshot.today });
    setState((s) => {
      if (s.status !== 'ready') return s;
      const same = (c: CompletionRow) => c.plan_item_id === row.plan_item_id && c.session_date === row.session_date;
      const prev = s.snapshot.completions.find(same);
      const others = s.snapshot.completions.filter((c: CompletionRow) => !same(c));
      // Conserva las series de cámara ya guardadas cuando este guardado no las trae.
      const merged = { ...row, camera_metrics: row.camera_metrics ?? prev?.camera_metrics ?? null };
      return { status: 'ready', snapshot: { ...s.snapshot, completions: [...others, merged] } };
    });
  }, []);

  const value = useMemo(() => ({ state, refreshing, reload, save }), [state, refreshing, reload, save]);
  return <PatientContext.Provider value={value}>{children}</PatientContext.Provider>;
}

export function usePatient(): Ctx {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('PatientDataProvider ausente');
  return ctx;
}
