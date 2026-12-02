import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getStatus,
  getTemperatureHistory,
  getControlHistory,
  getMpcForecast,
  updateSettings,
} from "../api";

import type {
  ClimateStatus,
  TemperatureHistoryPoint,
  ControlHistoryPoint,
  MpcForecastPoint,
  SystemSettings,
  ControlMode,
} from "../types";


const STATUS_UPDATE_INTERVAL = 5000;
const HISTORY_UPDATE_INTERVAL = 10000;
const FORECAST_UPDATE_INTERVAL = 10000;

const DEFAULT_HISTORY_HOURS = 1;


function applySettingsToStatus(
  status: ClimateStatus,
  settings: SystemSettings
): ClimateStatus {
  const next = { ...status, ...settings };

  // Якщо система вимкнена — обидва пристрої зупинені
  if (!next.system_enabled) {
    next.heating_signal = 0;
    next.cooling_signal = 0;
    next.hvac_signal = 0;
    next.control_signal_percent = 0;
    next.active_device = null;

    return next;
  }

  // Заборонене нагрівання
  if (!next.heating_enabled) {
    next.heating_signal = 0;

    // Додатний HVAC-сигнал відповідає нагріванню
    if (next.hvac_signal > 0) {
      next.hvac_signal = 0;
    }
  }

  // Заборонене охолодження
  if (!next.cooling_enabled) {
    next.cooling_signal = 0;

    // Від'ємний HVAC-сигнал відповідає охолодженню
    if (next.hvac_signal < 0) {
      next.hvac_signal = 0;
    }
  }

  const heatingActive =
    next.heating_enabled && next.heating_signal > 0.001;

  const coolingActive =
    next.cooling_enabled && next.cooling_signal > 0.001;

  if (heatingActive) {
    next.control_signal_percent = Math.round(
      next.heating_signal * 100
    );
  } else if (coolingActive) {
    next.control_signal_percent = Math.round(
      next.cooling_signal * 100
    );
  } else {
    next.control_signal_percent = 0;
    next.active_device = null;
  }

  return next;
}


export function useClimateControl() {
  // Поточний стан системи
  const [status, setStatus] = useState<ClimateStatus | null>(null);

  // Поточна потужність нагрівача у відсотках
  const heatingPercent =
    status?.system_enabled && status?.heating_enabled
      ? Math.round(
          Math.min(1, Math.max(0, status.heating_signal ?? 0)) * 100
        )
      : 0;

  // Поточна потужність кондиціонера у відсотках
  const coolingPercent =
    status?.system_enabled && status?.cooling_enabled
      ? Math.round(
          Math.min(1, Math.max(0, status.cooling_signal ?? 0)) * 100
        )
      : 0;

  // Історія температури
  const [temperatureHistory, setTemperatureHistory] = useState<
    TemperatureHistoryPoint[]
  >([]);

  // Історія керування
  const [controlHistory, setControlHistory] = useState<
    ControlHistoryPoint[]
  >([]);

  // Прогноз температури MPC
  const [mpcForecast, setMpcForecast] = useState<
    MpcForecastPoint[]
  >([]);

  // Період історії
  const [historyHours, setHistoryHours] = useState(
    DEFAULT_HISTORY_HOURS
  );

  // Стан завантаження
  const [loading, setLoading] = useState(true);

  // Помилка API
  const [error, setError] = useState<string | null>(null);

  // Захист від застарілих відповідей API
  const statusRequestId = useRef(0);
  const settingsUpdateInProgress = useRef(false);


  // Оновлення поточного статусу
  const refreshStatus = useCallback(async () => {
    // Не оновлюємо статус під час зміни налаштувань
    if (settingsUpdateInProgress.current) {
      return;
    }

    const requestId = ++statusRequestId.current;

    try {
      const data = await getStatus();

      // Ігноруємо відповідь старого запиту
      if (
        requestId === statusRequestId.current &&
        !settingsUpdateInProgress.current
      ) {
        setStatus(applySettingsToStatus(data, data));
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося отримати поточний стан системи."
      );

      throw err;
    }
  }, []);


  // Оновлення історії
  const refreshHistory = useCallback(async () => {
    try {
      const [temperatureData, controlData] = await Promise.all([
        getTemperatureHistory(historyHours),
        getControlHistory(historyHours),
      ]);

      setTemperatureHistory(temperatureData);
      setControlHistory(controlData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося отримати історію вимірювань."
      );

      throw err;
    }
  }, [historyHours]);


  // Оновлення прогнозу MPC
  const refreshForecast = useCallback(async () => {
    try {
      const data = await getMpcForecast();
      setMpcForecast(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Не вдалося отримати прогноз MPC."
      );

      throw err;
    }
  }, []);


  // Повне початкове завантаження
  const loadData = useCallback(async () => {
    try {
      setError(null);

      await Promise.all([
        refreshStatus(),
        refreshHistory(),
        refreshForecast(),
      ]);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Не вдалося отримати дані від сервера";

      setError(message);
    } finally {
      setLoading(false);
    }
  }, [
    refreshStatus,
    refreshHistory,
    refreshForecast,
  ]);


  // Початкове завантаження
  // та періодичне оновлення статусу
  useEffect(() => {
    loadData();

    const interval = window.setInterval(() => {
      refreshStatus().catch((err) => {
        console.error("Status update error:", err);
      });
    }, STATUS_UPDATE_INTERVAL);

    return () => {
      window.clearInterval(interval);
    };
  }, [
    loadData,
    refreshStatus,
  ]);


  // Періодичне оновлення історії
  useEffect(() => {
    const interval = window.setInterval(() => {
      refreshHistory().catch((err) => {
        console.error("History update error:", err);
      });
    }, HISTORY_UPDATE_INTERVAL);

    return () => {
      window.clearInterval(interval);
    };
  }, [refreshHistory]);


  // Періодичне оновлення прогнозу
  useEffect(() => {
    const interval = window.setInterval(() => {
      refreshForecast().catch((err) => {
        console.error("Forecast update error:", err);
      });
    }, FORECAST_UPDATE_INTERVAL);

    return () => {
      window.clearInterval(interval);
    };
  }, [refreshForecast]);


  // Зміна періоду історії
  const changeHistoryHours = useCallback(
    async (hours: number) => {
      try {
        setError(null);

        setHistoryHours(hours);

        const [
          temperatureData,
          controlData,
        ] = await Promise.all([
          getTemperatureHistory(hours),
          getControlHistory(hours),
        ]);

        setTemperatureHistory(temperatureData);
        setControlHistory(controlData);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Не вдалося отримати історію";

        setError(message);
      }
    },
    []
  );


  // Зміна налаштувань системи
  const changeSettings = useCallback(
    async (settings: SystemSettings) => {
      settingsUpdateInProgress.current = true;
      statusRequestId.current += 1;

      setError(null);

      // Миттєво оновлюємо UI, не чекаючи відповіді сервера
      setStatus((current) =>
        current ? applySettingsToStatus(current, settings) : current
      );

      try {
        const data = await updateSettings(settings);

        // Не дозволяємо старим сигналам повернутися після PATCH
        setStatus((current) =>
          applySettingsToStatus(
            current ? { ...current, ...data } : data,
            settings
          )
        );

        return data;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Не вдалося змінити налаштування системи."
        );

        // Якщо запит не вдався — повертаємо фактичний стан сервера
        try {
          const actualStatus = await getStatus();
          setStatus(actualStatus);
        } catch {
          // Основна помилка вже відображається в UI
        }

        throw err;
      } finally {
        settingsUpdateInProgress.current = false;
      }
    },
    []
  );


  // Увімкнення / вимкнення системи
  const setSystemEnabled = useCallback(
    async (enabled: boolean) => {
      return changeSettings({
        system_enabled: enabled,
      });
    },
    [changeSettings]
  );


  // Зміна уставки температури
  const setTargetTemperature = useCallback(
    async (temperature: number) => {
      return changeSettings({
        temperature_setpoint: temperature,
      });
    },
    [changeSettings]
  );


  // Зміна режиму AUTO / MANUAL
  const setControlMode = useCallback(
    async (mode: ControlMode) => {
      return changeSettings({
        control_mode: mode,
      });
    },
    [changeSettings]
  );


  // Дозвіл / заборона нагрівання
  const setHeatingEnabled = useCallback(
    async (enabled: boolean) => {
      return changeSettings({
        heating_enabled: enabled,
      });
    },
    [changeSettings]
  );


  // Дозвіл / заборона охолодження
  const setCoolingEnabled = useCallback(
    async (enabled: boolean) => {
      return changeSettings({
        cooling_enabled: enabled,
      });
    },
    [changeSettings]
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    status,
    heatingPercent,
    coolingPercent,
    temperatureHistory,
    controlHistory,
    mpcForecast,
    historyHours,
    loading,
    error,
    clearError,

    refreshStatus,
    refreshHistory,
    refreshForecast,

    changeHistoryHours,
    changeSettings,

    setSystemEnabled,
    setTargetTemperature,
    setControlMode,
    setHeatingEnabled,
    setCoolingEnabled,
  };
}
