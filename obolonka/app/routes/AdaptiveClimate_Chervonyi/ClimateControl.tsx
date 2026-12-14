import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  Activity,
  CheckCircle2,
  Clock3,
  CloudSun,
  Cpu,
  Droplets,
  Flame,
  Power,
  PowerOff,
  RefreshCw,
  Snowflake,
  Target,
  Thermometer,
  Wifi,
  WifiOff,
  Wind,
  Zap,
} from "lucide-react";

import { useClimateControl } from "./hooks/useClimateControl";

import type {
  ClimateStatus,
  ControlHistoryPoint,
} from "./types";


// Кольори інтерфейсу
const COLORS = {
  background: "#091711",
  panel: "#10231B",
  panelLight: "#142C21",
  border: "#294334",
  accent: "#B4F34A",
  cyan: "#42C9D9",
  heating: "#F59E4A",
  cooling: "#64B5F6",
  text: "#EDF5EA",
  secondary: "#A0B5A5",
  muted: "#708879",
  danger: "#F07878",
};

const HISTORY_OPTIONS = [1, 6, 24];


// Можливі поля для сумісності зі старим backend
type ExtendedClimateStatus = Omit<
  ClimateStatus,
  "temperature_setpoint"
> & {
  temperature_setpoint?: number | null;
  target_temperature?: number | null;
};

interface ExtendedControlHistoryPoint
  extends ControlHistoryPoint {
  heating_signal?: number;
  cooling_signal?: number;
  hvac_signal?: number;
  temperature_setpoint?: number;
}


// Тип активного пристрою
type ActiveDevice = "heating" | "cooling" | "none";


// Отримання температурної уставки
function getTargetTemperature(
  status: ClimateStatus | null
): number | null {
  if (!status) {
    return null;
  }

  const extended = status as ExtendedClimateStatus;

  const value =
    extended.temperature_setpoint ??
    extended.target_temperature;

  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}


// Мінімальний сигнал, який вважаємо активним
const SIGNAL_THRESHOLD = 0.001;

// Визначення активного пристрою
function getActiveDevice(
  status: ClimateStatus | null
): ActiveDevice {
  if (!status || !status.system_enabled) {
    return "none";
  }

  if (
    status.heating_enabled &&
    status.heating_signal > 0.001
  ) {
    return "heating";
  }

  if (
    status.cooling_enabled &&
    status.cooling_signal > 0.001
  ) {
    return "cooling";
  }

  return "none";
}


// Форматування часу
function formatTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleTimeString("uk-UA", {
    hour: "2-digit",
    minute: "2-digit",
  });
}


// Стилі карток
const panelStyle = {
  background: COLORS.panel,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 16,
  padding: 22,
  minWidth: 0,
} as const;


// --------------------------------------------------
// Допоміжні компоненти
// --------------------------------------------------


// Заголовок секції
function SectionTitle({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        flexWrap: "wrap",
        marginBottom: 20,
      }}
    >
      <div>
        <h2
          style={{
            margin: 0,
            color: COLORS.text,
            fontSize: 17,
            fontWeight: 700,
          }}
        >
          {title}
        </h2>

        {description && (
          <p
            style={{
              margin: "6px 0 0",
              color: COLORS.secondary,
              fontSize: 13,
            }}
          >
            {description}
          </p>
        )}
      </div>

      {action}
    </div>
  );
}


// Картка показника
function MetricCard({
  icon,
  title,
  value,
  unit,
  accent,
  description,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  unit?: string;
  accent: string;
  description?: string;
}) {
  return (
    <div style={{ ...panelStyle, padding: 20 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 22,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: `${accent}18`,
            color: accent,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {icon}
        </div>

        <span
          style={{
            color: COLORS.secondary,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          {title}
        </span>
      </div>

      <div
        style={{
          color: COLORS.text,
          fontSize: 30,
          fontWeight: 750,
          letterSpacing: "-1px",
          lineHeight: 1.1,
        }}
      >
        {value}

        {unit && (
          <span
            style={{
              marginLeft: 5,
              color: COLORS.secondary,
              fontSize: 16,
              fontWeight: 500,
            }}
          >
            {unit}
          </span>
        )}
      </div>

      {description && (
        <div
          style={{
            marginTop: 12,
            color: COLORS.muted,
            fontSize: 12,
          }}
        >
          {description}
        </div>
      )}
    </div>
  );
}


// Індикатор підключення
function ConnectionBadge({
  title,
  connected,
  detail,
}: {
  title: string;
  connected: boolean;
  detail?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 9,
        padding: "9px 12px",
        background: COLORS.panel,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 10,
      }}
    >
      {connected ? (
        <Wifi size={17} color={COLORS.accent} />
      ) : (
        <WifiOff size={17} color={COLORS.danger} />
      )}

      <div>
        <div
          style={{
            color: COLORS.text,
            fontSize: 12,
            fontWeight: 700,
          }}
        >
          {title}
        </div>

        {detail && (
          <div
            style={{
              marginTop: 2,
              color: connected ? COLORS.accent : COLORS.danger,
              fontSize: 10,
            }}
          >
            {detail}
          </div>
        )}
      </div>
    </div>
  );
}


// Перемикач дозволу пристрою
function SettingToggle({
  title,
  enabled,
  accent,
  onClick,
  disabled,
}: {
  title: string;
  enabled: boolean;
  accent: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "12px 14px",
        background: COLORS.panelLight,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 10,
      }}
    >
      <span
        style={{
          color: COLORS.text,
          fontSize: 13,
          fontWeight: 600,
        }}
      >
        {title}
      </span>

      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        onClick={onClick}
        disabled={disabled}
        style={{
          width: 48,
          height: 27,
          padding: 3,
          border: "none",
          borderRadius: 30,
          background: enabled ? accent : "#405448",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          display: "flex",
          alignItems: "center",
          justifyContent: enabled ? "flex-end" : "flex-start",
          transition: "background 0.2s",
        }}
      >
        <span
          style={{
            width: 21,
            height: 21,
            borderRadius: "50%",
            background: "#FFFFFF",
          }}
        />
      </button>
    </div>
  );
}


// Індикатор потужності
function SignalBar({
  title,
  value,
  accent,
}: {
  title: string;
  value: number;
  accent: string;
}) {
  const safeValue = Math.max(0, Math.min(100, value));

  return (
    <div style={{ marginTop: 18 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 8,
        }}
      >
        <span style={{ color: COLORS.secondary, fontSize: 13 }}>
          {title}
        </span>

        <span
          style={{
            color: COLORS.text,
            fontSize: 13,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {safeValue.toFixed(1)}%
        </span>
      </div>

      <div
        style={{
          width: "100%",
          height: 8,
          background: "#263B2F",
          borderRadius: 10,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${safeValue}%`,
            height: "100%",
            background: accent,
            borderRadius: 10,
            transition: "width 0.3s",
          }}
        />
      </div>
    </div>
  );
}


// Рядок інформації
function InfoRow({
  title,
  value,
  valueColor,
}: {
  title: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        padding: "11px 0",
        borderBottom: `1px solid ${COLORS.border}`,
      }}
    >
      <span style={{ color: COLORS.secondary, fontSize: 13 }}>
        {title}
      </span>

      <span
        style={{
          color: valueColor ?? COLORS.text,
          fontSize: 13,
          fontWeight: 600,
          textAlign: "right",
        }}
      >
        {value}
      </span>
    </div>
  );
}


// Повідомлення для порожнього графіка
function EmptyChartMessage({ text }: { text: string }) {
  return (
    <div
      style={{
        height: "100%",
        minHeight: 240,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 10,
        color: COLORS.muted,
        border: `1px dashed ${COLORS.border}`,
        borderRadius: 12,
        background: "#0B1B13",
        fontSize: 13,
      }}
    >
      <Activity size={24} />
      {text}
    </div>
  );
}


// Стилі графіків
const chartAxisStyle = {
  fontSize: 11,
  fill: COLORS.muted,
};

const chartTooltipStyle = {
  background: "#14271D",
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  color: COLORS.text,
};


// --------------------------------------------------
// Основний компонент
// --------------------------------------------------

export default function ClimateControl() {
  const {
    status,
    temperatureHistory,
    controlHistory,
    mpcForecast,
    historyHours,
    loading,
    error,
    heatingPercent,
    coolingPercent,
    clearError,
    refreshStatus,
    refreshHistory,
    refreshForecast,
    changeHistoryHours,
    setSystemEnabled,
    setTargetTemperature,
    setHeatingEnabled,
    setCoolingEnabled,
  } = useClimateControl();


  const [targetTemperatureInput, setTargetTemperatureInput] =
    useState("");

  const [settingsLoading, setSettingsLoading] = useState(false);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);


  // Отримання уставки з підтримкою двох назв поля
  const targetTemperature = getTargetTemperature(status);


  // Вологість приміщення
  const humidity = status?.humidity ?? null;

  // Концентрація CO₂
  const co2 = status?.co2 ?? status?.co2_concentration ?? null;


  // Синхронізація поля уставки з backend
  useEffect(() => {
    if (targetTemperature !== null) {
      setTargetTemperatureInput(
        targetTemperature.toFixed(1)
      );
    }
  }, [targetTemperature]);


  // Дані графіка температури
  const temperatureChartData = useMemo(
    () =>
      temperatureHistory.map((point) => ({
        time: formatTime(point.time),
        temperature: point.temperature,
      })),
    [temperatureHistory]
  );


  // Дані графіка керування
  const controlChartData = useMemo(
    () =>
      controlHistory.map((point) => {
        const extended =
          point as ExtendedControlHistoryPoint;

        const heatingSignal =
          extended.heating_signal ??
          point.heater_power ??
          Math.max(0, extended.hvac_signal ?? 0);

        const coolingSignal =
          extended.cooling_signal ??
          Math.max(0, -(extended.hvac_signal ?? 0));

        return {
          time: formatTime(point.time),

          heating_power: Math.max(
            0,
            Math.min(100, heatingSignal * 100)
          ),

          cooling_power: Math.max(
            0,
            Math.min(100, coolingSignal * 100)
          ),

          temperature: point.temperature,

          target_temperature:
            extended.temperature_setpoint ??
            point.target_temperature ??
            targetTemperature,
        };
      }),
    [controlHistory, targetTemperature]
  );


  // Дані прогнозу MPC
  const forecastChartData = useMemo(
    () =>
      mpcForecast.map((point) => ({
        time: `+${point.step} хв`,
        temperature: point.temperature,
      })),
    [mpcForecast]
  );


  // Діапазон осі температури з урахуванням уставки
  const forecastYAxisDomain = useMemo<[number, number]>(() => {
    const values = forecastChartData.map(
      (point) => point.temperature
    );

    if (targetTemperature !== null) {
      values.push(targetTemperature);
    }

    const minValue = Math.min(0, ...values);
    const maxValue = Math.max(16, ...values);

    return [
      Math.floor(minValue),
      Math.ceil(maxValue + 2),
    ];
  }, [forecastChartData, targetTemperature]);


  // Стан системи
  const systemEnabled = status?.system_enabled ?? false;

  // Активний пристрій
  const activeDevice = getActiveDevice(status);

  const currentMode =
    activeDevice === "heating"
      ? "HEAT"
      : activeDevice === "cooling"
        ? "COOL"
        : "OFF";

  const modeColor =
    activeDevice === "heating"
      ? COLORS.heating
      : activeDevice === "cooling"
        ? COLORS.cooling
        : COLORS.muted;

  const deviceName =
    activeDevice === "heating"
      ? "Тепловий насос"
      : activeDevice === "cooling"
        ? "Кондиціонер"
        : "Жоден пристрій не працює";

  const currentSignal =
    activeDevice === "none"
      ? 0
      : Math.abs(
          status?.control_signal_percent ??
            Math.max(
              status?.heating_signal ?? 0,
              status?.cooling_signal ?? 0
            ) * 100
        );


  // Зміна налаштувань
  const executeSetting = async (
    action: () => Promise<unknown>
  ) => {
    try {
      setSettingsLoading(true);
      setLocalError(null);

      await action();
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Не вдалося змінити налаштування";

      setLocalError(message);
    } finally {
      setSettingsLoading(false);
    }
  };


  // Застосування температурної уставки
  const handleTargetTemperatureChange = async () => {
    const value = Number.parseFloat(targetTemperatureInput);

    if (!Number.isFinite(value)) {
      setLocalError("Введи коректне значення температури");
      return;
    }

    await executeSetting(
      () => setTargetTemperature(value)
    );
  };


  // Зупинка / запуск системи
  const handleSystemToggle = async () => {
    if (!status) {
      return;
    }

    await executeSetting(
      () => setSystemEnabled(!status.system_enabled)
    );
  };


  // Дозвіл / заборона нагрівача
  const handleHeatingToggle = async () => {
    if (!status) {
      return;
    }

    await executeSetting(
      () => setHeatingEnabled(!status.heating_enabled)
    );
  };


  // Дозвіл / заборона кондиціонера
  const handleCoolingToggle = async () => {
    if (!status) {
      return;
    }

    await executeSetting(
      () => setCoolingEnabled(!status.cooling_enabled)
    );
  };


  // Оновлення даних
  const handleRefresh = async () => {
    try {
      setRefreshLoading(true);
      setLocalError(null);
      clearError();

      await Promise.all([
        refreshStatus(),
        refreshHistory(),
        refreshForecast(),
      ]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Не вдалося оновити дані";

      setLocalError(message);
    } finally {
      setRefreshLoading(false);
    }
  };


  // Стан ESP32
  const deviceStatus = status?.mqtt_device_status ?? "waiting";

  const deviceStatusLabel =
    deviceStatus === "online"
      ? "ESP32 онлайн"
      : deviceStatus === "offline"
        ? "ESP32 офлайн"
        : "Очікування ESP32";

  const deviceStatusColor =
    deviceStatus === "online"
      ? COLORS.accent
      : deviceStatus === "offline"
        ? COLORS.danger
        : COLORS.muted;

  const displayedError = localError ?? error;


  // Початкове завантаження
  if (loading && !status) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: COLORS.background,
          color: COLORS.secondary,
          fontSize: 15,
        }}
      >
        Завантаження даних кліматичної системи...
      </main>
    );
  }


  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "30px 22px 44px",
        color: COLORS.text,
        background: `
          radial-gradient(
            circle at 10% 0%,
            rgba(70, 125, 75, 0.12),
            transparent 34%
          ),
          ${COLORS.background}
        `,
        fontFamily: "inherit",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 1500,
          margin: "0 auto",
        }}
      >

        {/* HEADER */}

        <header
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 20,
            flexWrap: "wrap",
            marginBottom: 38,
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                marginBottom: 12,
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: `${COLORS.accent}18`,
                  borderRadius: 10,
                  color: COLORS.accent,
                }}
              >
                <Zap size={21} />
              </div>

              <a
                href="http://77.47.192.6:5173/"
                style={{
                  color: COLORS.accent,
                  fontSize: 12,
                  fontWeight: 800,
                  letterSpacing: "1.8px",
                  textDecoration: "none",
                  cursor: "pointer",
                }}
              >
                SMART ENERGY LAB
              </a>
            </div>

            <h1
              style={{
                margin: 0,
                color: COLORS.text,
                fontSize: 30,
                fontWeight: 750,
                letterSpacing: "-0.8px",
              }}
            >
              Адаптивний клімат-контроль
            </h1>

            <p
              style={{
                margin: "9px 0 0",
                color: COLORS.secondary,
                fontSize: 14,
              }}
            >
              Моніторинг та інтелектуальне керування мікрокліматом
            </p>
          </div>


          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <ConnectionBadge
              title="MQTT"
              connected={status?.mqtt_connected ?? false}
              detail={
                status?.mqtt_connected
                  ? "Підключено"
                  : "Недоступний"
              }
            />

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "9px 12px",
                background: COLORS.panel,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 10,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: deviceStatusColor,
                }}
              />

              <div>
                <div
                  style={{
                    color: COLORS.text,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  ESP32
                </div>

                <div
                  style={{
                    marginTop: 2,
                    color: deviceStatusColor,
                    fontSize: 10,
                  }}
                >
                  {deviceStatusLabel}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshLoading}
              title="Оновити дані"
              style={{
                width: 42,
                height: 42,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: COLORS.panel,
                color: COLORS.accent,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 10,
                cursor: "pointer",
                opacity: refreshLoading ? 0.5 : 1,
              }}
            >
              <RefreshCw size={18} />
            </button>
          </div>
        </header>


        {/* ERROR */}

        {displayedError && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 22,
              padding: "13px 16px",
              background: "#321C1C",
              border: "1px solid #743838",
              borderRadius: 11,
              color: "#FFB0B0",
              fontSize: 13,
            }}
          >
            <WifiOff size={18} />
            {displayedError}
          </div>
        )}


        {/* METRICS */}

        <section style={{ marginBottom: 30 }}>
          <SectionTitle
            title="Поточні показники"
            description="Актуальні параметри мікроклімату"
          />

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(210px, 1fr))",
              gap: 15,
            }}
          >
            <MetricCard
              icon={<Thermometer size={21} />}
              title="Температура приміщення"
              value={
                status?.temperature != null
                  ? status.temperature.toFixed(1)
                  : "—"
              }
              unit="°C"
              accent={COLORS.accent}
              description="Поточне вимірювання"
            />

            <MetricCard
              icon={<CloudSun size={21} />}
              title="Зовнішня температура"
              value={
                status?.outdoor_temperature != null
                  ? status.outdoor_temperature.toFixed(1)
                  : "—"
              }
              unit="°C"
              accent={COLORS.cyan}
              description="Дані погодного сервісу"
            />

            <MetricCard
              icon={<Target size={21} />}
              title="Температурна уставка"
              value={
                targetTemperature !== null
                  ? targetTemperature.toFixed(1)
                  : "—"
              }
              unit="°C"
              accent="#B69BFF"
              description="Цільова температура"
            />

            <MetricCard
              icon={<Activity size={21} />}
              title="Сигнал керування"
              value={currentSignal.toFixed(1)}
              unit="%"
              accent={modeColor}
              description={`Поточний режим: ${currentMode}`}
            />

            <MetricCard
              icon={<Droplets size={21} />}
              title="Вологість"
              value={
                typeof humidity === "number" && Number.isFinite(humidity)
                  ? humidity.toFixed(1)
                  : "—"
              }
              unit="%"
              accent={COLORS.cyan}
              description="Відносна вологість повітря"
            />

            <MetricCard
              icon={<Wind size={21} />}
              title="Концентрація CO₂"
              value={
                typeof co2 === "number" && Number.isFinite(co2)
                  ? Math.round(co2).toString()
                  : "—"
              }
              unit="ppm"
              accent="#B69BFF"
              description="Вуглекислий газ у приміщенні"
            />
          </div>
        </section>


        {/* CONTROL AND HVAC STATUS */}

        <section
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 18,
            marginBottom: 30,
          }}
        >

          {/* CONTROL PANEL */}

          <div style={panelStyle}>
            <SectionTitle
              title="Керування системою"
              description="Налаштування клімат-контролю"
            />

            {/* System state */}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 15,
                padding: 15,
                marginBottom: 22,
                background: COLORS.panelLight,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 11,
                }}
              >
                <div
                  style={{
                    width: 38,
                    height: 38,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    borderRadius: 10,
                    background: systemEnabled
                      ? `${COLORS.accent}18`
                      : "#553131",
                    color: systemEnabled
                      ? COLORS.accent
                      : COLORS.danger,
                  }}
                >
                  <Power size={19} />
                </div>

                <div>
                  <div
                    style={{
                      color: COLORS.text,
                      fontSize: 14,
                      fontWeight: 700,
                    }}
                  >
                    Робота системи
                  </div>

                  <div
                    style={{
                      marginTop: 3,
                      color: systemEnabled
                        ? COLORS.accent
                        : COLORS.danger,
                      fontSize: 12,
                    }}
                  >
                    {systemEnabled ? "Увімкнена" : "Зупинена"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSystemToggle}
                disabled={settingsLoading || !status}
                style={{
                  padding: "10px 15px",
                  background: systemEnabled
                    ? "#472A2A"
                    : "#263F24",
                  border: `1px solid ${
                    systemEnabled ? "#804242" : "#527D38"
                  }`,
                  borderRadius: 9,
                  color: systemEnabled
                    ? "#FFAAAA"
                    : COLORS.accent,
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: settingsLoading
                    ? "not-allowed"
                    : "pointer",
                  opacity: settingsLoading ? 0.5 : 1,
                }}
              >
                {systemEnabled ? "Зупинити систему" : "Запустити систему"}
              </button>
            </div>


            {/* Temperature setpoint */}

            <div style={{ marginBottom: 22 }}>
              <div
                style={{
                  marginBottom: 10,
                  color: COLORS.secondary,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                ТЕМПЕРАТУРНА УСТАВКА
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <input
                  type="number"
                  step="0.1"
                  value={targetTemperatureInput}
                  onChange={(event) =>
                    setTargetTemperatureInput(event.target.value)
                  }
                  disabled={settingsLoading || !status}
                  placeholder="22.0"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: "13px 14px",
                    background: "#0A1A12",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 10,
                    color: COLORS.text,
                    fontSize: 20,
                    fontWeight: 700,
                    outline: "none",
                  }}
                />

                <span
                  style={{
                    color: COLORS.secondary,
                    fontSize: 17,
                  }}
                >
                  °C
                </span>

                <button
                  type="button"
                  onClick={handleTargetTemperatureChange}
                  disabled={
                    settingsLoading ||
                    !status ||
                    targetTemperatureInput.trim() === ""
                  }
                  style={{
                    padding: "13px 17px",
                    background: COLORS.accent,
                    border: "none",
                    borderRadius: 10,
                    color: "#14200D",
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: "pointer",
                    opacity: settingsLoading ? 0.5 : 1,
                  }}
                >
                  Застосувати
                </button>
              </div>
            </div>


            {/* Heating / cooling permissions */}

            <div
              style={{
                marginBottom: 10,
                color: COLORS.secondary,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              ДОЗВОЛИ ВИКОНАВЧИХ ПРИСТРОЇВ
            </div>

            <div style={{ display: "grid", gap: 9 }}>
              <SettingToggle
                title="Дозвіл нагрівача"
                enabled={status?.heating_enabled ?? false}
                accent={COLORS.heating}
                onClick={handleHeatingToggle}
                disabled={settingsLoading || !status}
              />

              <SettingToggle
                title="Дозвіл кондиціонера"
                enabled={status?.cooling_enabled ?? false}
                accent={COLORS.cooling}
                onClick={handleCoolingToggle}
                disabled={settingsLoading || !status}
              />
            </div>
          </div>


          {/* HVAC STATUS */}

          <div style={panelStyle}>
            <SectionTitle
              title="Стан виконавчих пристроїв"
              description="Поточна робота нагрівача та кондиціонера"
            />

            {/* Active device */}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: 16,
                marginBottom: 19,
                background: COLORS.panelLight,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 12,
              }}
            >
              <div
                style={{
                  width: 48,
                  height: 48,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: `${modeColor}18`,
                  color: modeColor,
                  borderRadius: 13,
                  flexShrink: 0,
                }}
              >
                {activeDevice === "heating" ? (
                  <Flame size={25} />
                ) : activeDevice === "cooling" ? (
                  <Snowflake size={25} />
                ) : (
                  <PowerOff size={24} />
                )}
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    color: COLORS.secondary,
                    fontSize: 12,
                  }}
                >
                  Поточний стан
                </div>

                <div
                  style={{
                    marginTop: 4,
                    color: modeColor,
                    fontSize: 16,
                    fontWeight: 800,
                  }}
                >
                  {deviceName}
                </div>
              </div>

              <div
                style={{
                  padding: "7px 11px",
                  color: modeColor,
                  background: `${modeColor}18`,
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                }}
              >
                {activeDevice === "none"
                  ? "Не працює"
                  : "Працює"}
              </div>
            </div>


            {/* Device signals */}

            <SignalBar
              title="Нагрівач"
              value={heatingPercent}
              accent={COLORS.heating}
            />

            <SignalBar
              title="Кондиціонер"
              value={coolingPercent}
              accent={COLORS.cooling}
            />


            {/* Device permissions */}

            <div
              style={{
                marginTop: 23,
                paddingTop: 12,
                borderTop: `1px solid ${COLORS.border}`,
              }}
            >
              <InfoRow
                title="Дозвіл нагрівача"
                value={
                  status?.heating_enabled
                    ? "Дозволено"
                    : "Заборонено"
                }
                valueColor={
                  status?.heating_enabled
                    ? COLORS.heating
                    : COLORS.muted
                }
              />

              <InfoRow
                title="Дозвіл кондиціонера"
                value={
                  status?.cooling_enabled
                    ? "Дозволено"
                    : "Заборонено"
                }
                valueColor={
                  status?.cooling_enabled
                    ? COLORS.cooling
                    : COLORS.muted
                }
              />

              <InfoRow
                title="Остання команда"
                value={
                  status?.last_command_sent
                    ? "Передана"
                    : "Не передана"
                }
                valueColor={
                  status?.last_command_sent
                    ? COLORS.accent
                    : COLORS.muted
                }
              />
            </div>
          </div>
        </section>


        {/* TEMPERATURE AND MPC CHARTS */}

        <section
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(320px, 1fr))",
            gap: 18,
            marginBottom: 30,
          }}
        >

          {/* TEMPERATURE HISTORY */}

          <div style={panelStyle}>
            <SectionTitle
              title="Історія температури"
              description="Фактична температура та уставка"
              action={
                <div
                  style={{
                    display: "flex",
                    gap: 4,
                    padding: 4,
                    background: "#0A1A12",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 9,
                  }}
                >
                  {HISTORY_OPTIONS.map((hours) => (
                    <button
                      key={hours}
                      type="button"
                      onClick={() => changeHistoryHours(hours)}
                      style={{
                        padding: "7px 10px",
                        border: "none",
                        borderRadius: 6,
                        background:
                          historyHours === hours
                            ? COLORS.accent
                            : "transparent",
                        color:
                          historyHours === hours
                            ? "#14200D"
                            : COLORS.secondary,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {hours} год
                    </button>
                  ))}
                </div>
              }
            />

            <div style={{ width: "100%", height: 280 }}>
              {temperatureChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={temperatureChartData}
                    margin={{
                      top: 10,
                      right: 15,
                      left: -15,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid
                      stroke={COLORS.border}
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="time"
                      tick={{ ...chartAxisStyle }}
                      tickLine={false}
                      axisLine={{ stroke: COLORS.border }}
                      minTickGap={28}
                    />

                    <YAxis
                      domain={forecastYAxisDomain}
                      tick={{ ...chartAxisStyle }}
                      tickLine={false}
                      axisLine={false}
                      unit="°C"
                      width={48}
                    />

                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      labelStyle={{ color: COLORS.secondary }}
                    />

                    {targetTemperature !== null && (
                      <ReferenceLine
                        y={targetTemperature}
                        stroke="#B69BFF"
                        strokeDasharray="5 5"
                        label={{
                          value: "Уставка",
                          fill: "#B69BFF",
                          fontSize: 10,
                          position: "insideTopRight",
                        }}
                      />
                    )}

                    <Line
                      type="monotone"
                      dataKey="temperature"
                      name="Температура"
                      stroke={COLORS.accent}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: COLORS.accent,
                        stroke: COLORS.background,
                        strokeWidth: 2,
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartMessage
                  text="Історія температури відсутня"
                />
              )}
            </div>
          </div>


          {/* MPC FORECAST */}

          <div style={panelStyle}>
            <SectionTitle
              title="Прогноз температури MPC"
              description="Прогнозована поведінка температури"
            />

            <div style={{ width: "100%", height: 280 }}>
              {forecastChartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={forecastChartData}
                    margin={{
                      top: 10,
                      right: 15,
                      left: -15,
                      bottom: 5,
                    }}
                  >
                    <CartesianGrid
                      stroke={COLORS.border}
                      strokeDasharray="3 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="time"
                      tick={{ ...chartAxisStyle }}
                      tickLine={false}
                      axisLine={{ stroke: COLORS.border }}
                    />

                    <YAxis
                      tick={{ ...chartAxisStyle }}
                      tickLine={false}
                      axisLine={false}
                      unit="°C"
                      width={48}
                    />

                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      labelStyle={{ color: COLORS.secondary }}
                    />

                    {targetTemperature !== null && (
                      <ReferenceLine
                        y={targetTemperature}
                        stroke="#B69BFF"
                        strokeDasharray="5 5"
                        label={{
                          value: "Уставка",
                          fill: "#B69BFF",
                          fontSize: 10,
                          position: "insideTopRight",
                        }}
                      />
                    )}

                    <Line
                      type="monotone"
                      dataKey="temperature"
                      name="Прогноз MPC"
                      stroke={COLORS.cyan}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{
                        r: 5,
                        fill: COLORS.cyan,
                        stroke: COLORS.background,
                        strokeWidth: 2,
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartMessage
                  text="Прогноз MPC недоступний"
                />
              )}
            </div>
          </div>
        </section>


        {/* CONTROL HISTORY */}

        <section
          style={{
            ...panelStyle,
            marginBottom: 24,
          }}
        >
          <SectionTitle
            title="Історія керування HVAC"
            description="Сигнали нагрівача, кондиціонера та температура приміщення"
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 18,
              flexWrap: "wrap",
              marginBottom: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                color: COLORS.heating,
                fontSize: 12,
              }}
            >
              <span
                style={{
                  width: 17,
                  height: 3,
                  background: COLORS.heating,
                  borderRadius: 5,
                }}
              />
              Нагрівач
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                color: COLORS.cooling,
                fontSize: 12,
              }}
            >
              <span
                style={{
                  width: 17,
                  height: 3,
                  background: COLORS.cooling,
                  borderRadius: 5,
                }}
              />
              Кондиціонер
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                color: COLORS.accent,
                fontSize: 12,
              }}
            >
              <span
                style={{
                  width: 17,
                  height: 3,
                  background: COLORS.accent,
                  borderRadius: 5,
                }}
              />
              Температура
            </div>
          </div>


          <div style={{ width: "100%", height: 330 }}>
            {controlChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={controlChartData}
                  margin={{
                    top: 10,
                    right: 15,
                    left: -10,
                    bottom: 5,
                  }}
                >
                  <defs>
                    <linearGradient
                      id="heatingGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={COLORS.heating}
                        stopOpacity={0.30}
                      />

                      <stop
                        offset="100%"
                        stopColor={COLORS.heating}
                        stopOpacity={0.02}
                      />
                    </linearGradient>

                    <linearGradient
                      id="coolingGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor={COLORS.cooling}
                        stopOpacity={0.30}
                      />

                      <stop
                        offset="100%"
                        stopColor={COLORS.cooling}
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke={COLORS.border}
                    strokeDasharray="3 5"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="time"
                    tick={{ ...chartAxisStyle }}
                    tickLine={false}
                    axisLine={{ stroke: COLORS.border }}
                    minTickGap={28}
                  />

                  <YAxis
                    yAxisId="power"
                    domain={[0, 100]}
                    tick={{ ...chartAxisStyle }}
                    tickLine={false}
                    axisLine={false}
                    unit="%"
                    width={48}
                  />

                  <YAxis
                    yAxisId="temperature"
                    orientation="right"
                    tick={{ ...chartAxisStyle }}
                    tickLine={false}
                    axisLine={false}
                    unit="°C"
                    width={48}
                  />

                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    labelStyle={{ color: COLORS.secondary }}
                  />

                  <Area
                    yAxisId="power"
                    type="monotone"
                    dataKey="heating_power"
                    name="Нагрівач"
                    stroke={COLORS.heating}
                    strokeWidth={2}
                    fill="url(#heatingGradient)"
                  />

                  <Area
                    yAxisId="power"
                    type="monotone"
                    dataKey="cooling_power"
                    name="Кондиціонер"
                    stroke={COLORS.cooling}
                    strokeWidth={2}
                    fill="url(#coolingGradient)"
                  />

                  <Line
                    yAxisId="temperature"
                    type="monotone"
                    dataKey="temperature"
                    name="Температура"
                    stroke={COLORS.accent}
                    strokeWidth={2.2}
                    dot={false}
                  />

                  <Line
                    yAxisId="temperature"
                    type="monotone"
                    dataKey="target_temperature"
                    name="Уставка"
                    stroke="#B69BFF"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChartMessage
                text="Історія керування відсутня"
              />
            )}
          </div>
        </section>


        {/* FOOTER */}

        <footer
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            flexWrap: "wrap",
            padding: "15px 4px",
            color: COLORS.muted,
            fontSize: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Clock3 size={15} />
            Останнє оновлення:

            <span style={{ color: COLORS.secondary }}>
              {status?.last_update
                ? formatTime(status.last_update)
                : "—"}
            </span>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 7,
            }}
          >
            <CheckCircle2
              size={15}
              color={
                status?.mqtt_connected
                  ? COLORS.accent
                  : COLORS.muted
              }
            />

            Adaptive Climate Control
          </div>
        </footer>
      </div>
    </main>
  );
}
