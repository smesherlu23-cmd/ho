"""Журнал приложения и uvicorn: один формат, один поток (stderr), уровень из настроек.

Конфигурация передаётся uvicorn при запуске (app.cli serve), поэтому сообщения самого сервера,
доступа к API и приложения выглядят одинаково с первой строки.
"""

import json
import logging
import re
from datetime import UTC, datetime
from typing import Any

from app.core.config import LogFormat, LogLevel
from app.core.metrics import request_id

# Шумные библиотеки, которым достаточно предупреждений даже при DEBUG приложения.
_QUIET_LOGGERS = ("sqlalchemy.engine", "asyncio")


class JsonFormatter(logging.Formatter):
    """Одна запись — одна строка JSON с временем в UTC."""

    def format(self, record: logging.LogRecord) -> str:
        entry: dict[str, Any] = {
            "time": datetime.fromtimestamp(record.created, UTC).isoformat(timespec="milliseconds"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        rid = request_id.get()
        if rid is not None:
            entry["request_id"] = rid
        if record.exc_info:
            entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(entry, ensure_ascii=False)


class AddRequestId(logging.Filter):
    """Добавляет к записи id запроса, во время которого она сделана (или «-»)."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id.get() or "-"
        return True


class SafeAccessLog(logging.Filter):
    """Скрывает параметры URL и токены доступа, пропускает успешные проверки здоровья.

    Healthcheck Docker обращается к /api/health каждые 10 секунд, и без фильтра эти строки
    заслонили бы настоящие запросы. Неудачные проверки остаются в журнале.
    """

    @staticmethod
    def clean_path(path: str) -> str:
        return re.sub(r"(/links/|^/s/)[^/]+", r"\1[redacted]", path.partition("?")[0])

    def filter(self, record: logging.LogRecord) -> bool:
        # Соединения WebSocket uvicorn записывает в отдельный журнал.
        if record.name == "uvicorn.error":
            match record.args:
                case (address, str(path), *rest) if "WebSocket %s" in str(record.msg):
                    record.args = (address, self.clean_path(path), *rest)
            return True
        # uvicorn пишет в журнал доступа: адрес, метод, путь, версию HTTP и код ответа.
        match record.args:
            case (_, _, "/api/health", _, 200):
                return False
            case (address, method, str(path), version, status):
                record.args = (address, method, self.clean_path(path), version, status)
        return True


def logging_config(level: LogLevel, fmt: LogFormat) -> dict[str, Any]:
    """Конфигурация для logging.config.dictConfig и параметра log_config у uvicorn."""
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            LogFormat.TEXT.value: {
                "format": "%(asctime)s %(levelname)-7s %(name)s [%(request_id)s]: %(message)s"
            },
            LogFormat.JSON.value: {"()": JsonFormatter},
        },
        "filters": {
            "add_request_id": {"()": AddRequestId},
            "safe_access_log": {"()": SafeAccessLog},
        },
        "handlers": {
            "stderr": {
                "class": "logging.StreamHandler",
                "formatter": fmt.value,
                "stream": "ext://sys.stderr",
                "filters": ["add_request_id"],
            },
        },
        "root": {"handlers": ["stderr"], "level": level.value},
        "loggers": {
            # Логгеры uvicorn по умолчанию пишут сами; здесь они передают записи корневому.
            **{
                name: {
                    "handlers": [],
                    "level": level.value,
                    "propagate": True,
                    "filters": ["safe_access_log"] if name == "uvicorn.error" else [],
                }
                for name in ("uvicorn", "uvicorn.error")
            },
            "uvicorn.access": {
                "handlers": [],
                "level": level.value,
                "propagate": True,
                "filters": ["safe_access_log"],
            },
            **{name: {"level": LogLevel.WARNING.value} for name in _QUIET_LOGGERS},
        },
    }
