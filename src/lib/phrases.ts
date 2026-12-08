import type { Period } from '../types';

export function periodWord(period: Period): string {
  return period === 'manha' ? 'manhã' : 'tarde';
}

export function periodTitle(period: Period): string {
  return period === 'manha' ? 'Manhã' : 'Tarde';
}

export function periodChoiceLabel(period: Period): string {
  return period === 'manha' ? 'De manhã' : 'De tarde';
}

export function lackPhrase(who: string, when: string, missing: number): string {
  if (missing === 1) return `Falta 1 pessoa de ${who} ${when}`;
  return `Faltam ${missing} pessoas de ${who} ${when}`;
}

export function money(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function sundayModeLabel(mode: 'nao' | 'vez' | 'sempre'): string {
  if (mode === 'sempre') return 'Sempre que puder';
  if (mode === 'vez') return 'Entra na vez';
  return 'Não';
}
