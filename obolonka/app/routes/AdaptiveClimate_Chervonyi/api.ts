import { API_BASE_URL } from "../../../consts";

import type {
  ClimateStatus,
  TemperatureHistoryPoint,
  ControlHistoryPoint,
  MpcForecastPoint,
  SystemSettings,
} from "./types";

const CLIMATE_API_URL = `${API_BASE_URL}:6016`;

// Назви полів для зрозумілих повідомлень
const FIELD_NAMES: Record<string, string> = {
  after: "початок періоду історії",
  before: "кінець періоду історії",
  hours: "період історії",
  temperature_setpoint: "температурна уставка",
  system_enabled: "стан системи",
  heating_enabled: "дозвіл нагрівання",
  cooling_enabled: "дозвіл охолодження",
  control_mode: "режим керування",
};

interface ValidationIssue {
  type?: string;
  loc?: Array<string | number>;
  ctx?: Record<string, unknown>;
}

function formatValidationIssue(issue: ValidationIssue): string {
  const location = issue.loc ?? [];
  const fieldKey = String(location[location.length - 1] ?? "");
  const field = FIELD_NAMES[fieldKey] ?? fieldKey.replaceAll("_", " ");
  const prefix = location[0] === "query" ? "Параметр" : "Поле";

  switch (issue.type) {
    case "missing":
      return `${prefix} «${field}» не передано.`;

    case "greater_than_equal": {
      const min = issue.ctx?.ge;
      return typeof min === "number"
        ? `Значення «${field}» не може бути меншим за ${min}.`
        : `Значення «${field}» нижче допустимого.`;
    }

    case "less_than_equal": {
      const max = issue.ctx?.le;
      return typeof max === "number"
        ? `Значення «${field}» не може бути більшим за ${max}.`
        : `Значення «${field}» вище допустимого.`;
    }

    case "greater_than":
      return `Значення «${field}» має бути більшим за допустиму межу.`;

    case "less_than":
      return `Значення «${field}» має бути меншим за допустиму межу.`;

    case "float_parsing":
    case "int_parsing":
      return `Поле «${field}» повинно містити число.`;

    case "bool_parsing":
      return `Поле «${field}» повинно містити логічне значення.`;

    case "enum":
      return `Для поля «${field}» вказано непідтримуване значення.`;

    case "extra_forbidden":
      return `Передано невідомий параметр «${field}».`;

    default:
      return field
        ? `Перевірте правильність значення поля «${field}».`
        : "Перевірте правильність переданих параметрів.";
  }
}

// Перетворення HTTP-помилок на повідомлення для користувача
function formatApiError(status: number, payload: unknown): string {
  const detail =
    typeof payload === "object" && payload !== null
      ? (payload as { detail?: unknown }).detail
      : undefined;

  if (status === 422) {
    if (Array.isArray(detail)) {
      return detail
        .map((item) => formatValidationIssue(item as ValidationIssue))
        .join(" ");
    }

    return "Сервер не прийняв передані дані. Перевірте правильність заповнення полів і параметрів запиту.";
  }

  switch (status) {
    case 400:
      return "Сервер не зміг виконати запит. Перевірте передані значення.";

    case 401:
      return "Необхідна авторизація для доступу до сервера.";

    case 403:
      return "Сервер заборонив виконання цієї операції.";

    case 404:
      return "Не знайдено потрібний API-маршрут. Перевірте адресу та версію backend.";

    case 409:
      return "Запит конфліктує з поточним станом системи. Оновіть дані та повторіть дію.";

    case 429:
      return "Забагато запитів до сервера. Спробуйте повторити дію пізніше.";

    default:
      if (status >= 500) {
        return "Внутрішня помилка сервера. Перевірте роботу backend.";
      }

      return `Не вдалося виконати запит до сервера. Код помилки: ${status}.`;
  }
}

async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${CLIMATE_API_URL}${endpoint}`, options);
  } catch {
    throw new Error(
      "Не вдалося підключитися до сервера клімат-контролю. Перевірте, чи запущений backend."
    );
  }

  const responseText = await response.text();

  let payload: unknown = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = responseText;
    }
  }

  if (!response.ok) {
    throw new Error(formatApiError(response.status, payload));
  }

  if (payload === null) {
    throw new Error("Сервер повернув порожню відповідь.");
  }

  if (typeof payload === "string") {
    throw new Error("Сервер повернув відповідь у невідомому форматі.");
  }

  return payload as T;
}

// Формування періоду історії
function buildHistoryQuery(hours: number): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    throw new Error("Період історії повинен бути більшим за нуль.");
  }

  const before = new Date();
  const after = new Date(before.getTime() - hours * 60 * 60 * 1000);

  return new URLSearchParams({
    after: after.toISOString(),
    before: before.toISOString(),
  }).toString();
}

// Поточний стан системи
export async function getStatus(): Promise<ClimateStatus> {
  return apiRequest<ClimateStatus>("/api/status");
}

// Історія вимірювань датчиків
export async function getTemperatureHistory(
  hours: number
): Promise<TemperatureHistoryPoint[]> {
  const query = buildHistoryQuery(hours);

  return apiRequest<TemperatureHistoryPoint[]>(
    `/api/climate/sensor-records?${query}`
  );
}

// Історія керування
export async function getControlHistory(
  hours: number
): Promise<ControlHistoryPoint[]> {
  const query = buildHistoryQuery(hours);

  return apiRequest<ControlHistoryPoint[]>(
    `/api/climate/control-history?${query}`
  );
}

// Прогноз температури MPC
export async function getMpcForecast(): Promise<MpcForecastPoint[]> {
  return apiRequest<MpcForecastPoint[]>("/api/climate/mpc-forecast");
}

// Зміна налаштувань системи
export async function updateSettings(
  settings: SystemSettings
): Promise<ClimateStatus> {
  return apiRequest<ClimateStatus>("/api/climate/settings", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(settings),
  });
}
