"""Доски: список, создание (в том числе из шаблона), переименование, значок, перенос в папку,
содержимое целиком и удаление."""

import logging
import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal, Self

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import Base64Bytes, BaseModel, Field, StringConstraints, model_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.access import Access, visible_boards
from app.api.folders import own_folder
from app.api.schemas import Person
from app.auth.dependencies import (
    CurrentUser,
    EditableBoard,
    FileStorage,
    ManagedBoard,
    OpenRooms,
    OpenSockets,
    ViewableBoard,
    admin_user,
)
from app.board_content import (
    MAX_CONTENT_BYTES,
    InvalidContentError,
    check_content,
    read_state,
    save_board,
    save_copy,
)
from app.core.db import DbSession
from app.files import IMAGE_TYPES
from app.models import Board, BoardFile, User

log = logging.getLogger(__name__)

router = APIRouter(prefix="/boards", tags=["boards"])


BoardName = Annotated[str, Field(min_length=1, max_length=200)]

# Имя символа или цвета значка: «database», «blue».
IconName = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9-]{0,31}$")]

# Значок показывается маленьким: большая картинка только замедлила бы списки досок,
# где она грузится у каждого, кто их открыл. Браузер сам уменьшает фото перед загрузкой.
MAX_ICON_BYTES = 512 * 1024


class SymbolIcon(BaseModel):
    """Символ из набора приложения на плитке цвета color. Набор символов и цвета знает
    браузер, и незнакомый символ он показывает как доску без значка: так новые символы
    не требуют изменений сервера, а сервер проверяет только вид имён."""

    kind: Literal["symbol"]
    symbol: IconName
    color: IconName


class PhotoIcon(BaseModel):
    """Картинка из файлов доски. Её загружают как обычный файл, а затем делают значком."""

    kind: Literal["photo"]
    file_id: uuid.UUID


BoardIcon = Annotated[SymbolIcon | PhotoIcon, Field(discriminator="kind")]


def icon_of(board: Board) -> SymbolIcon | PhotoIcon | None:
    if board.icon_file_id is not None:
        return PhotoIcon(kind="photo", file_id=board.icon_file_id)
    if board.icon_symbol is not None and board.icon_color is not None:
        return SymbolIcon(kind="symbol", symbol=board.icon_symbol, color=board.icon_color)
    return None


class BoardOut(BaseModel):
    id: uuid.UUID
    name: str
    owner: Person | None
    # Папка в списке владельца. Остальным она не видна и не важна.
    folder_id: uuid.UUID | None
    access: Access
    is_template: bool
    # Без значка доска показывается первой буквой названия.
    icon: BoardIcon | None
    created_at: datetime
    updated_at: datetime


def board_out(board: Board, user: User, access: Access) -> BoardOut:
    """Доска глазами пользователя user. Владелец доски должен быть загружен."""
    return BoardOut(
        id=board.id,
        name=board.name,
        owner=Person.model_validate(board.owner) if board.owner else None,
        folder_id=board.folder_id if board.owner_id == user.id else None,
        access=access,
        is_template=board.is_template,
        icon=icon_of(board),
        created_at=board.created_at,
        updated_at=board.updated_at,
    )


class BoardCreate(BaseModel):
    """Новая доска: пустая, с содержимым из браузера (так создаются доски по встроенным
    шаблонам: их собирает клиент) или копия шаблона компании."""

    name: BoardName = "Новая доска"
    folder_id: uuid.UUID | None = None
    # Состояние документа Yjs в base64.
    content: Annotated[Base64Bytes, Field(max_length=MAX_CONTENT_BYTES)] | None = None
    template_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def _one_source(self) -> Self:
        if self.content is not None and self.template_id is not None:
            raise ValueError("Доска создаётся либо из содержимого, либо из шаблона")
        return self


class BoardUpdate(BaseModel):
    """Изменяются только переданные поля. folder_id: null переносит доску из папки в корень,
    icon: null убирает значок."""

    name: BoardName | None = None
    folder_id: uuid.UUID | None = None
    icon: BoardIcon | None = None

    @model_validator(mode="after")
    def _has_changes(self) -> Self:
        if self.name is None and not {"folder_id", "icon"} & self.model_fields_set:
            raise ValueError("Нужно указать новое название, папку или значок")
        return self


@router.get("")
async def list_boards(
    user: CurrentUser,
    db: DbSession,
    include_all: Annotated[bool, Query(alias="all")] = False,
) -> list[BoardOut]:
    """Свои доски и доски, к которым дали доступ. С ?all=true администратор видит все."""
    if not include_all:
        return [board_out(board, user, access) for board, access in await visible_boards(db, user)]
    admin = await admin_user(user)
    boards = await db.scalars(
        select(Board)
        .options(joinedload(Board.owner))
        .where(Board.is_template.is_(False))
        .order_by(Board.updated_at.desc())
    )
    return [board_out(board, admin, Access.MANAGE) for board in boards]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_board(
    body: BoardCreate,
    user: CurrentUser,
    db: DbSession,
    rooms: OpenRooms,
    files: FileStorage,
) -> BoardOut:
    if body.folder_id is not None:
        await own_folder(db, user, body.folder_id)
    now = datetime.now(UTC)
    board = Board(
        name=body.name, owner=user, folder_id=body.folder_id, created_at=now, updated_at=now
    )
    if body.template_id is not None:
        template = await db.get(Board, body.template_id)
        if template is None or not template.is_template:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Шаблон не найден")
        # Шаблон могут править прямо сейчас: копия берёт и то, что ещё не записано.
        await rooms.flush(template.id)
        board.copy_icon_from(template)
        await save_copy(db, files, board, template.id)
    else:
        if body.content is not None:
            try:
                await check_content(body.content)
            except InvalidContentError as error:
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_CONTENT, "Содержимое доски повреждено"
                ) from error
        await save_board(db, board, body.content)
    return board_out(board, user, Access.MANAGE)


@router.get("/{board_id}")
async def get_board(target: ViewableBoard) -> BoardOut:
    return board_out(target.board, target.user, target.access)


@router.get("/{board_id}/content")
async def get_content(target: ViewableBoard, db: DbSession) -> Response:
    """Содержимое доски одним обновлением Yjs: по нему браузер рисует превью шаблона."""
    state = await read_state(db, target.board.id)
    return Response(
        state, media_type="application/octet-stream", headers={"Cache-Control": "no-store"}
    )


@router.patch("/{board_id}")
async def update_board(target: EditableBoard, body: BoardUpdate, db: DbSession) -> BoardOut:
    board, user = target.board, target.user
    if "folder_id" in body.model_fields_set:
        if board.is_template:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Шаблоны не раскладываются по папкам")
        # Папки личные, поэтому раскладывать доску по ним может только владелец.
        if board.owner_id != user.id:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "Переносить доску в папку может только её владелец"
            )
        if body.folder_id is not None:
            await own_folder(db, user, body.folder_id)
        board.folder_id = body.folder_id
    if body.name is not None:
        board.name = body.name
        board.updated_at = datetime.now(UTC)
    if "icon" in body.model_fields_set:
        await _set_icon(db, board, body.icon)
        board.updated_at = datetime.now(UTC)
    await db.commit()
    return board_out(board, user, target.access)


async def _set_icon(db: AsyncSession, board: Board, icon: SymbolIcon | PhotoIcon | None) -> None:
    board.icon_symbol = board.icon_color = board.icon_file_id = None
    if isinstance(icon, SymbolIcon):
        board.icon_symbol, board.icon_color = icon.symbol, icon.color
    elif isinstance(icon, PhotoIcon):
        file = await db.get(BoardFile, (board.id, icon.file_id))
        if file is None or file.content_type not in IMAGE_TYPES:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Значком может быть только картинка, загруженная на эту доску",
            )
        if file.size > MAX_ICON_BYTES:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                f"Картинка для значка должна быть не больше {MAX_ICON_BYTES // 1024} КБ",
            )
        board.icon_file_id = icon.file_id


@router.delete("/{board_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_board(
    target: ManagedBoard,
    db: DbSession,
    rooms: OpenRooms,
    sockets: OpenSockets,
    files: FileStorage,
) -> None:
    board_id = target.board.id
    await db.delete(target.board)
    await db.commit()
    # Открытая комната больше ничего не запишет, а участники увидят, что доски нет.
    rooms.discard(board_id)
    await sockets.close_board(board_id)
    try:
        await files.delete_board(board_id)
    except OSError:
        # Доска уже удалена; оставшиеся файлы только занимают место, их можно удалить вручную.
        log.exception("Не удалось удалить файлы доски %s", board_id)
