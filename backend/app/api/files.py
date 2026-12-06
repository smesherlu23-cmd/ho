"""Картинки и вложения: загрузка на доску и скачивание."""

import logging
import uuid
from typing import Annotated
from urllib.parse import unquote

from fastapi import APIRouter, Header, HTTPException, Request, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.requests import ClientDisconnect

from app.auth.dependencies import AppSettings, EditableBoard, FileStorage, ViewableBoard
from app.core.db import DbSession
from app.files import IMAGE_TYPES, FileTooLargeError
from app.models import BoardFile

log = logging.getLogger(__name__)

router = APIRouter(prefix="/boards/{board_id}/files", tags=["files"])

NAME_LIMIT = 255
DEFAULT_NAME = "файл"

DOWNLOAD_HEADERS = {
    # При каждом открытии файла проверяем текущие права на доску.
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    # Если файл всё же откроют как страницу, скрипты в нём не выполнятся.
    "Content-Security-Policy": "default-src 'none'; sandbox",
}


class FileOut(BaseModel):
    id: uuid.UUID
    name: str
    content_type: str
    size: int


def file_name(header: str) -> str:
    """Имя файла из заголовка X-File-Name. Клиент кодирует его как часть URL: в заголовках
    допустима только латиница. От пути остаётся последняя часть, управляющие символы
    убираются."""
    name = unquote(header).replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(char for char in name if char.isprintable()).strip()
    return name[:NAME_LIMIT] or DEFAULT_NAME


def too_large(limit: int) -> HTTPException:
    return HTTPException(
        status.HTTP_413_CONTENT_TOO_LARGE, f"Файл больше {limit // (1024 * 1024)} МБ"
    )


def no_room(quota: int) -> HTTPException:
    return HTTPException(
        status.HTTP_413_CONTENT_TOO_LARGE,
        f"На доске нет места: файлы доски не могут занимать больше {quota // (1024 * 1024)} МБ",
    )


async def board_files_size(db: AsyncSession, board_id: uuid.UUID) -> int:
    query = select(func.coalesce(func.sum(BoardFile.size), 0)).where(BoardFile.board_id == board_id)
    size: int = await db.scalar(query) or 0
    return size


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_file(
    target: EditableBoard,
    request: Request,
    db: DbSession,
    files: FileStorage,
    settings: AppSettings,
    name: Annotated[str, Header(alias="X-File-Name")] = "",
) -> FileOut:
    """Принимает файл телом запроса, без multipart: так он сразу пишется на диск по частям.

    Место на доске проверяется до приёма (по заявленному размеру) и после, по настоящему.
    Две одновременные загрузки могут вместе немного превысить предел, но не больше чем
    на размер файла: предел защищает диск, а не считает байты до единого."""
    board_id = target.board.id
    quota = settings.max_board_files_bytes
    used = await board_files_size(db, board_id)
    declared = request.headers.get("content-length", "")
    size = int(declared) if declared.isdigit() else 0
    if size > files.max_size:
        raise too_large(files.max_size)
    if used + size > quota:
        raise no_room(quota)
    file_id = uuid.uuid4()
    try:
        saved = await files.save(board_id, file_id, request.stream())
    except FileTooLargeError:
        raise too_large(files.max_size) from None
    except ClientDisconnect:
        # Отвечать уже некому; ответ нужен, чтобы обрыв не попал в журнал как сбой сервера.
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Загрузка прервана") from None
    if used + saved.size > quota:
        await files.delete(board_id, file_id)
        raise no_room(quota)
    record = BoardFile(
        board_id=board_id,
        id=file_id,
        name=file_name(name),
        content_type=saved.content_type,
        size=saved.size,
        uploaded_by_id=target.user.id,
    )
    db.add(record)
    try:
        await db.commit()
    except IntegrityError:
        # Доску удалили, пока файл загружался.
        await files.delete(board_id, file_id)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Доска не найдена") from None
    return FileOut(
        id=record.id, name=record.name, content_type=record.content_type, size=record.size
    )


@router.get("/{file_id}")
async def download_file(
    target: ViewableBoard, file_id: uuid.UUID, db: DbSession, files: FileStorage
) -> FileResponse:
    """Картинки открываются в браузере, остальные файлы скачиваются под своим именем."""
    board_id = target.board.id
    record = await db.get(BoardFile, (board_id, file_id))
    if record is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Файл не найден")
    stat = await files.stat(board_id, file_id)
    if stat is None:
        log.warning("Файл %s доски %s есть в базе, но не найден на диске", file_id, board_id)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Файл не найден")
    inline = record.content_type in IMAGE_TYPES
    return FileResponse(
        files.path(board_id, file_id),
        stat_result=stat,
        media_type=record.content_type,
        filename=record.name,
        content_disposition_type="inline" if inline else "attachment",
        headers=DOWNLOAD_HEADERS,
    )
