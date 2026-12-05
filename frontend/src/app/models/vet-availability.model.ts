export interface VetAvailability {
  id?: number;
  vetId: number;
  dayOfWeek: DayOfWeek;
  startTime: string; // "08:00:00"
  endTime: string;   // "17:00:00"
  slotDurationMinutes: number;
  enabled: boolean;
}

export interface VetAvailabilityRequest {
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  enabled?: boolean;
}

export enum DayOfWeek {
  MONDAY = 'MONDAY',
  TUESDAY = 'TUESDAY',
  WEDNESDAY = 'WEDNESDAY',
  THURSDAY = 'THURSDAY',
  FRIDAY = 'FRIDAY',
  SATURDAY = 'SATURDAY',
  SUNDAY = 'SUNDAY'
}

export interface VetException {
  id: number;
  vetId: number;
  date: string; // "2024-12-25"
  type: ExceptionType;
  customStartTime?: string;
  customEndTime?: string;
  reason?: string;
}

export interface VetExceptionRequest {
  date: string;
  type: ExceptionType;
  customStartTime?: string;
  customEndTime?: string;
  reason?: string;
}

export enum ExceptionType {
  CLOSED = 'CLOSED',
  CUSTOM_HOURS = 'CUSTOM_HOURS'
}
