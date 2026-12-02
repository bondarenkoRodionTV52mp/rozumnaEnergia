export type ControlMode = "AUTO" | "MANUAL";

export type MqttDeviceStatus =
  | "online"
  | "offline"
  | "waiting";

export interface ClimateStatus {
  temperature: number | null;
  outdoor_temperature: number | null;

  humidity?: number | null;
  co2?: number | null;
  co2_concentration?: number | null;

  temperature_setpoint: number;

  system_enabled: boolean;
  control_mode: ControlMode;

  heating_enabled: boolean;
  cooling_enabled: boolean;

  hvac_signal: number;
  heating_signal: number;
  cooling_signal: number;

  active_device: string | null;
  control_signal_percent: number;

  mqtt_connected: boolean;
  mqtt_device_status: MqttDeviceStatus;

  last_command_sent: boolean;
  last_update: string | null;
}

// Налаштування системи
export interface SystemSettings {
  temperature_setpoint?: number;
  system_enabled?: boolean;
  control_mode?: ControlMode;
  heating_enabled?: boolean;
  cooling_enabled?: boolean;
}

// Історія температури
export interface TemperatureHistoryPoint {
  time: string;
  temperature: number;
}

// Історія керування
// Структуру уточнимо після перевірки відповіді API.
export interface ControlHistoryPoint {
  time: string;
  heater_power: number;
  temperature: number;
  target_temperature: number;
}

// Прогноз температури MPC
export interface MpcForecastPoint {
  step: number;
  temperature: number;
}
