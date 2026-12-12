import type { TabId } from './finance';

export type NotificationCategory =
  | 'presupuestos'
  | 'pasivos'
  | 'objetivos'
  | 'trading'
  | 'activos'
  | 'resumen'
  | 'recordatorio'
  | 'sistema';

export type NotificationSeverity = 'info' | 'warning' | 'critical' | 'success';

export type ReminderFrequency = 'Diario' | 'Semanal' | 'Una vez';

export interface CustomReminder {
  id: string;
  title: string;
  message: string;
  time: string; // HH:MM
  frequency: ReminderFrequency;
  dayOfWeek?: number; // 0 (Dom) - 6 (Sab) for Semanal
  date?: string; // YYYY-MM-DD for Una vez
  targetTab: TabId;
  enabled: boolean;
  lastTriggeredKey?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  budgetAlerts: {
    enabled: boolean;
    thresholdPct: number; // e.g. 75, 80, 90, 100
  };
  liabilityAlerts: {
    enabled: boolean;
    daysBefore: number; // e.g. 1, 3, 5, 7
  };
  goalAlerts: {
    enabled: boolean;
    daysBefore: number; // e.g. 7, 15, 30
  };
  tradingAlerts: {
    enabled: boolean;
    daysBefore: number; // e.g. 1, 3, 7
  };
  pendingIncomeAlerts: {
    enabled: boolean;
  };
  dailyDigest: {
    enabled: boolean;
    time: string; // HH:MM
  };
  quietHours: {
    enabled: boolean;
    start: string; // HH:MM
    end: string; // HH:MM
  };
  notifyOnChanges: boolean;
  vibrate: boolean;
  soundEnabled: boolean;
  customReminders: CustomReminder[];
}

export interface EvaluatedAlert {
  id: string;
  dedupeKey: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  body: string;
  targetTab: TabId;
  tag: string;
}

export interface NotificationHistoryItem {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  targetTab: TabId;
  timestamp: string; // ISO
  deliveredVia: 'os' | 'in-app';
  read: boolean;
}
