export type Screen =
  | { name: 'hoje'; date: string }
  | { name: 'semana'; monday: string }
  | { name: 'mes'; year: number; month: number }
  | { name: 'pessoas' }
  | { name: 'pessoa'; id: string }
  | { name: 'falta'; step: 1 | 2 | 3; date?: string; absentId?: string }
  | { name: 'mais' }
  | { name: 'montar' }
  | { name: 'cobertura' }
  | { name: 'custos' }
  | { name: 'horarios' }
  | { name: 'horario'; shiftId: string }
  | { name: 'limites' }
  | { name: 'ajuda' };

export interface PrintJob {
  kind: 'dia' | 'semana' | 'mes';
  date: string;
  monday: string;
  year: number;
  month: number;
}
