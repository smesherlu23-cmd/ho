"""Комната синхронизации на уровне Python: запись пачками, сжатие истории, сбои базы."""

import asyncio
import uuid
from collections.abc import AsyncIterator
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any, NamedTuple

import pytest
from pycrdt import (
    Awareness,
    Doc,
    Map,
    create_awareness_message,
    create_sync_message,
    create_update_message,
)
from sqlalchemy import delete, func, select
from sqlalchemy.orm import selectinload, undefer

from app.core.config import get_settings
from app.core.db import Database, Sessions
from app.core.metrics import Metrics
from app.models import Board, BoardUpdate, BoardVersion, User
from app.sync.limits import AWARENESS_BURST, AWARENESS_MAX_BYTES, AWARENESS_PER_SECOND, RateLimit
from app.sync.outbox import Outbox
from app.sync.room import VERSIONS_CHANGED, Connection, Room, RoomManager, SavePolicy
from app.versions import save_version
from tests.test_outbox import Overflows, Stuck, settle

# Комната записывает версии через save_version, импортированную в свой модуль.
ROOM_SAVE_VERSION = "app.sync.room.save_version"

COMPACT_AFTER = 50
# Запись почти без задержки: тесты ждут её доли секунды. Версии — не чаще раза в десять
# минут: тесты, которым нужны версии по таймеру, задают свой интервал.
POLICY = SavePolicy(
    delay=0.01,
    compact_after=COMPACT_AFTER,
    version_interval=timedelta(minutes=10),
    version_retention=timedelta(days=30),
)


@pytest.fixture
async def sessions() -> AsyncIterator[Sessions]:
    # У каждого асинхронного теста свой цикл событий, а пул соединений привязан к циклу.
    database = Database(get_settings())
    yield database.sessions
    await database.dispose()


@pytest.fixture
async def someone(sessions: Sessions) -> uuid.UUID:
    """Пользователь, который подключается к доске: версии помнят, кто её менял."""
    async with sessions() as session:
        user = User(login=f"room-{uuid.uuid4().hex[:8]}", name="Участник", password_hash="-")
        session.add(user)
        await session.commit()
        return user.id


class Recorder:
    def __init__(self) -> None:
        self.messages: list[bytes] = []

    async def send(self, message: bytes) -> None:
        self.messages.append(message)


class Editor:
    """Клиентский документ, который выдаёт свои изменения как сообщения протокола."""

    def __init__(self) -> None:
        self.doc: Doc[Any] = Doc()
        self.elements = self.doc.get("elements", type=Map)

    def set(self, key: str, value: Any) -> bytes:
        updates: list[bytes] = []
        sub = self.doc.observe(lambda event: updates.append(event.update))
        self.elements[key] = value
        self.doc.unobserve(sub)
        (update,) = updates
        return update


async def new_board(sessions: Sessions) -> uuid.UUID:
    async with sessions() as session:
        board = Board(name="Тест")
        session.add(board)
        await session.commit()
        return board.id


async def stored_updates(sessions: Sessions, board_id: uuid.UUID) -> int:
    async with sessions() as session:
        count = await session.scalar(select(func.count()).where(BoardUpdate.board_id == board_id))
        return count or 0


async def wait_for_single_update(sessions: Sessions, board_id: uuid.UUID) -> None:
    """Ждём завершения фоновой записи или сжатия, в том числе на медленном CI."""
    async with asyncio.timeout(5):
        while True:
            if await stored_updates(sessions, board_id) == 1:
                return
            await asyncio.sleep(0.02)


async def store_history(sessions: Sessions, board_id: uuid.UUID, editor: Editor, size: int) -> None:
    async with sessions() as session:
        session.add_all(
            BoardUpdate(board_id=board_id, data=editor.set(f"shape-{i}", i)) for i in range(size)
        )
        await session.commit()


class Saved(NamedTuple):
    """Версия доски глазами теста."""

    name: str | None
    saved_by: uuid.UUID | None
    editors: set[uuid.UUID]
    elements: dict[str, Any]


async def saved_versions(sessions: Sessions, board_id: uuid.UUID) -> list[Saved]:
    async with sessions() as session:
        versions = await session.scalars(
            select(BoardVersion)
            .options(undefer(BoardVersion.state), selectinload(BoardVersion.editors))
            .where(BoardVersion.board_id == board_id)
            .order_by(BoardVersion.created_at)
        )
        saved = []
        for version in versions:
            doc: Doc[Any] = Doc()
            doc.apply_update(version.state)
            elements: dict[str, Any] = doc.get("elements", type=Map).to_py()
            editors = {user.id for user in version.editors}
            saved.append(Saved(version.name, version.saved_by_id, editors, elements))
        return saved


async def restored(sessions: Sessions, board_id: uuid.UUID) -> dict[str, Any]:
    room = Room(board_id, sessions, POLICY)
    await room.load()
    elements: dict[str, Any] = room.doc.get("elements", type=Map).to_py()
    return elements


async def test_changes_are_saved_in_one_batch(sessions: Sessions, someone: uuid.UUID) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        for i in range(20):
            await room.receive(conn, create_update_message(editor.set(f"shape-{i}", i)))
        await wait_for_single_update(sessions, board_id)
    assert len(await restored(sessions, board_id)) == 20


async def test_history_is_compacted_when_the_room_closes(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await store_history(sessions, board_id, Editor(), COMPACT_AFTER + 10)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)):
        pass
    assert await stored_updates(sessions, board_id) == 1
    assert len(await restored(sessions, board_id)) == COMPACT_AFTER + 10


async def test_history_is_compacted_while_the_board_stays_open(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    await store_history(sessions, board_id, editor, COMPACT_AFTER)
    async with sessions() as session:
        stored_last = await session.scalar(
            select(func.max(BoardUpdate.created_at)).where(BoardUpdate.board_id == board_id)
        )
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("one-more", 1)))
        # Сжатие прошло, хотя участник всё ещё на доске.
        await wait_for_single_update(sessions, board_id)
        async with sessions() as session:
            snapshot_time = await session.scalar(
                select(BoardUpdate.created_at).where(BoardUpdate.board_id == board_id)
            )
        # Снимок помечен временем последнего изменения, а не временем сжатия.
        assert stored_last is not None
        assert snapshot_time is not None
        assert snapshot_time >= stored_last
        assert snapshot_time <= datetime.now(UTC)
    assert len(await restored(sessions, board_id)) == COMPACT_AFTER + 1


async def test_failed_load_keeps_the_history(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await store_history(sessions, board_id, Editor(), COMPACT_AFTER + 10)

    async def broken_load(self: Room) -> None:
        raise ConnectionError("database is down")

    monkeypatch.setattr(Room, "load", broken_load)
    rooms = RoomManager(sessions, POLICY)
    with pytest.raises(ConnectionError):
        async with rooms.connect(board_id, Connection(Recorder().send, someone)):
            pass
    assert rooms.open_rooms() == 0

    monkeypatch.undo()
    assert await stored_updates(sessions, board_id) == COMPACT_AFTER + 10
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        assert len(room.doc.get("elements", type=Map).to_py()) == COMPACT_AFTER + 10


async def test_failed_save_is_retried(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    original = Room._persist
    failures = 0

    async def flaky_persist(self: Room, data: bytes) -> None:
        nonlocal failures
        if failures == 0:
            failures += 1
            raise ConnectionError("database is down")
        await original(self, data)

    monkeypatch.setattr(Room, "_persist", flaky_persist)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("shape", 1)))
        await wait_for_single_update(sessions, board_id)
        assert failures == 1


async def test_a_new_participant_receives_the_document_state(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    first, second = Recorder(), Recorder()
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(first.send, someone)):
        async with rooms.connect(board_id, Connection(second.send, someone)) as room:
            assert len(room.connections) == 2
            assert second.messages, "the server sends sync step 1 first"
        assert rooms.open_rooms() == 1
    assert rooms.open_rooms() == 0


async def test_read_only_connection_cannot_change_the_document(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor, viewer_inbox, other_inbox = Editor(), Recorder(), Recorder()
    rooms = RoomManager(sessions, POLICY)
    viewer = Connection(viewer_inbox.send, someone, can_edit=False)
    async with (
        rooms.connect(board_id, Connection(other_inbox.send, someone)),
        rooms.connect(board_id, viewer) as room,
    ):
        other_inbox.messages.clear()
        await room.receive(viewer, create_update_message(editor.set("shape", 1)))
        assert room.doc.get("elements", type=Map).to_py() == {}
        assert other_inbox.messages == []
        # На запрос недостающего (шаг 1) зритель ответ получает.
        viewer_inbox.messages.clear()
        await room.receive(viewer, create_sync_message(editor.doc))
        assert viewer_inbox.messages
    assert await stored_updates(sessions, board_id) == 0
    # Отброшенное изменение — не изменение: версии нет.
    assert await saved_versions(sessions, board_id) == []


async def test_discarded_room_does_not_write_to_a_deleted_board(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("shape", 1)))
        async with sessions() as session:
            await session.execute(delete(Board).where(Board.id == board_id))
            await session.commit()
        # Без discard закрытие комнаты попыталось бы записать изменение и упало бы
        # на внешнем ключе удалённой доски.
        rooms.discard(board_id)
    assert rooms.open_rooms() == 0


async def test_flush_writes_accepted_changes_at_once(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    # Без flush комната записала бы изменения только через минуту.
    rooms = RoomManager(sessions, replace(POLICY, delay=60))
    await rooms.flush(board_id)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(Editor().set("shape", 1)))
        assert await stored_updates(sessions, board_id) == 0
        await rooms.flush(board_id)
        assert await stored_updates(sessions, board_id) == 1
        assert await restored(sessions, board_id) == {"shape": 1}


async def test_flush_waits_for_a_closing_room(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    rooms = RoomManager(sessions, replace(POLICY, delay=60))
    connection = rooms.connect(board_id, Connection(Recorder().send, someone))
    room = await connection.__aenter__()
    await room.receive(next(iter(room.connections)), create_update_message(Editor().set("a", 1)))
    closing = asyncio.Event()
    close = room.close

    async def close_later() -> None:
        closing.set()
        await close()

    monkeypatch.setattr(room, "close", close_later)
    leaving = asyncio.create_task(connection.__aexit__(None, None, None))
    await closing.wait()
    # Комната уже закрывается и сама дописывает изменения: flush дожидается этого.
    await rooms.flush(board_id)
    assert await restored(sessions, board_id) == {"a": 1}
    await leaving


# Интервал версий в тестах ниже — доли секунды.
OFTEN = replace(POLICY, version_interval=timedelta(seconds=0.05))
EMPTY_STATE = Doc().get_update()


async def wait_for_version(sessions: Sessions, board_id: uuid.UUID) -> list[Saved]:
    async with asyncio.timeout(5):
        while True:
            versions = await saved_versions(sessions, board_id)
            if versions:
                return versions
            await asyncio.sleep(0.02)


async def test_versions_are_saved_while_the_board_changes_and_when_everyone_leaves(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    rooms = RoomManager(sessions, OFTEN)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("a", 1)))
        assert await wait_for_version(sessions, board_id) == [
            Saved(None, None, {someone}, {"a": 1})
        ]
        # Пока доску не меняют, новых версий нет.
        await asyncio.sleep(0.2)
        assert len(await saved_versions(sessions, board_id)) == 1
        await room.receive(conn, create_update_message(editor.set("b", 2)))
    # Все ушли раньше срока: версия сохраняется при закрытии комнаты.
    versions = await saved_versions(sessions, board_id)
    assert [version.elements for version in versions] == [{"a": 1}, {"a": 1, "b": 2}]


async def test_a_session_without_changes_saves_no_version(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await store_history(sessions, board_id, Editor(), 2)
    rooms = RoomManager(sessions, OFTEN)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)):
        await asyncio.sleep(0.1)
    assert await saved_versions(sessions, board_id) == []


async def add_version(sessions: Sessions, board_id: uuid.UUID, *, age: timedelta) -> None:
    """Названная версия пустой доски, сохранённая age назад."""
    async with sessions() as session:
        created_at = datetime.now(UTC) - age
        session.add(
            BoardVersion(board_id=board_id, name="Раньше", state=EMPTY_STATE, created_at=created_at)
        )
        await session.commit()


async def test_the_board_before_its_first_change_is_kept_when_no_version_has_it(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    await store_history(sessions, board_id, editor, 2)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("extra", 1)))
    before = {"shape-0": 0, "shape-1": 1}
    # Версия перед правкой только что сохранена, поэтому уход с доски новую не сохраняет.
    assert await saved_versions(sessions, board_id) == [Saved(None, None, set(), before)]
    # Но кто правил доску, запомнено: это видно в следующей версии, и только в ней.
    await rooms.save_version(board_id, "Итог", someone)
    await rooms.save_version(board_id, "Ещё раз", someone)
    assert (await saved_versions(sessions, board_id))[1:] == [
        Saved("Итог", someone, {someone}, {**before, "extra": 1}),
        Saved("Ещё раз", someone, set(), {**before, "extra": 1}),
    ]


async def test_a_recent_version_postpones_the_automatic_ones(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await add_version(sessions, board_id, age=POLICY.version_interval / 2)
    # На доске есть правки новее версии, но и перед первой правкой, и при уходе с доски
    # версия не сохраняется: прошлая моложе интервала. Правки войдут в следующую.
    editor = Editor()
    await store_history(sessions, board_id, editor, 2)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("extra", 1)))
    assert [version.name for version in await saved_versions(sessions, board_id)] == ["Раньше"]


async def test_leaving_saves_a_version_when_the_last_one_is_old_enough(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await add_version(sessions, board_id, age=POLICY.version_interval + timedelta(minutes=1))
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(Editor().set("a", 1)))
    assert await saved_versions(sessions, board_id) == [
        Saved("Раньше", None, set(), {}),
        Saved(None, None, {someone}, {"a": 1}),
    ]


async def test_closing_survives_a_failure_to_remember_the_editors(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await add_version(sessions, board_id, age=timedelta(0))
    monkeypatch.setattr("app.sync.room.remember_editors", broken_save)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(Editor().set("a", 1)))
    # Правка записана, теряется только то, кто её сделал.
    assert await restored(sessions, board_id) == {"a": 1}
    await rooms.save_version(board_id, "Итог", someone)
    assert (await saved_versions(sessions, board_id))[-1].editors == set()


async def test_a_named_version_takes_the_changes_made_so_far(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    editor, inbox = Editor(), Recorder()
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(inbox.send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("a", 1)))
        inbox.messages.clear()
        await rooms.save_version(board_id, "Перед ревью", someone)
        # Участники узнают, что список версий изменился.
        assert inbox.messages == [VERSIONS_CHANGED]
    # После названной версии доску не меняли: при закрытии новая версия не нужна.
    assert await saved_versions(sessions, board_id) == [
        Saved("Перед ревью", someone, {someone}, {"a": 1})
    ]


async def test_a_named_version_of_a_closed_board_is_read_from_the_database(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    await store_history(sessions, board_id, Editor(), 2)
    await RoomManager(sessions, POLICY).save_version(board_id, "Итог", someone)
    assert await saved_versions(sessions, board_id) == [
        Saved("Итог", someone, set(), {"shape-0": 0, "shape-1": 1})
    ]


async def test_a_named_version_waits_for_a_closing_room(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    rooms = RoomManager(sessions, replace(POLICY, delay=60))
    connection = rooms.connect(board_id, Connection(Recorder().send, someone))
    room = await connection.__aenter__()
    await room.receive(next(iter(room.connections)), create_update_message(Editor().set("a", 1)))
    closing = asyncio.Event()
    close = room.close

    async def close_later() -> None:
        closing.set()
        await close()

    monkeypatch.setattr(room, "close", close_later)
    leaving = asyncio.create_task(connection.__aexit__(None, None, None))
    await closing.wait()
    # Комната дописывает изменение и сохраняет его версией, а названная версия идёт следом.
    await rooms.save_version(board_id, "Итог", someone)
    versions = await saved_versions(sessions, board_id)
    assert [(version.name, version.elements) for version in versions] == [
        (None, {"a": 1}),
        ("Итог", {"a": 1}),
    ]
    await leaving


async def test_old_automatic_versions_are_deleted_and_named_ones_are_kept(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id, other_id = await new_board(sessions), await new_board(sessions)
    old = datetime.now(UTC) - POLICY.version_retention - timedelta(days=1)
    recent = datetime.now(UTC) - POLICY.version_retention + timedelta(days=1)
    async with sessions() as session:
        session.add_all(
            [
                BoardVersion(board_id=board_id, name="Релиз", state=EMPTY_STATE, created_at=old),
                BoardVersion(board_id=board_id, state=EMPTY_STATE, created_at=old),
                BoardVersion(board_id=board_id, state=EMPTY_STATE, created_at=recent),
                # Версии других досок удаляются, когда новые версии появляются у них самих.
                BoardVersion(board_id=other_id, state=EMPTY_STATE, created_at=old),
            ]
        )
        await session.commit()
    await RoomManager(sessions, POLICY).save_version(board_id, "Сейчас", someone)
    assert [version.name for version in await saved_versions(sessions, board_id)] == [
        "Релиз",
        None,
        "Сейчас",
    ]
    assert len(await saved_versions(sessions, other_id)) == 1


async def test_a_version_that_failed_to_save_is_saved_later(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    failures = 0

    async def flaky_save(*args: Any, **kwargs: Any) -> uuid.UUID:
        nonlocal failures
        if failures == 0:
            failures += 1
            raise ConnectionError("database is down")
        return await save_version(*args, **kwargs)

    monkeypatch.setattr(ROOM_SAVE_VERSION, flaky_save)
    rooms = RoomManager(sessions, OFTEN)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(Editor().set("a", 1)))
        assert await wait_for_version(sessions, board_id) == [
            Saved(None, None, {someone}, {"a": 1})
        ]
        assert failures == 1


async def test_changes_of_a_named_version_that_failed_go_into_the_next_one(
    sessions: Sessions, monkeypatch: pytest.MonkeyPatch, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    rooms = RoomManager(sessions, POLICY)
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(Editor().set("a", 1)))
        with monkeypatch.context() as patch:
            patch.setattr(ROOM_SAVE_VERSION, broken_save)
            with pytest.raises(ConnectionError):
                await rooms.save_version(board_id, "Не вышло", someone)
    assert await saved_versions(sessions, board_id) == [Saved(None, None, {someone}, {"a": 1})]


async def broken_save(*_args: Any, **_kwargs: Any) -> uuid.UUID:
    raise ConnectionError("database is down")


async def test_a_stuck_participant_does_not_delay_the_others(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    rooms = RoomManager(sessions, POLICY)
    stuck_outbox = Outbox(Stuck().send, limit=1024 * 1024, on_overflow=Overflows())
    other, author = Recorder(), Recorder()
    other_outbox = Outbox(other.send, limit=1024 * 1024, on_overflow=Overflows())
    author_conn = Connection(author.send, someone)
    async with (
        stuck_outbox.running(),
        other_outbox.running(),
        rooms.connect(board_id, Connection(stuck_outbox.send, someone)),
        rooms.connect(board_id, Connection(other_outbox.send, someone)),
        rooms.connect(board_id, author_conn) as room,
    ):
        await settle()
        other.messages.clear()
        change = create_update_message(Editor().set("shape", 1))
        async with asyncio.timeout(1):
            await room.receive(author_conn, change)
            await settle()
        assert change in other.messages


def presence(awareness: Awareness, state: dict[str, Any]) -> bytes:
    awareness.set_local_state(state)
    return create_awareness_message(awareness.encode_awareness_update([awareness.client_id]))


async def test_oversized_or_too_frequent_presence_is_dropped(
    sessions: Sessions, someone: uuid.UUID
) -> None:
    board_id = await new_board(sessions)
    rooms = RoomManager(sessions, POLICY)
    other, author = Recorder(), Recorder()
    author_conn = Connection(author.send, someone)
    # Время стоит на месте, чтобы медленная машина не успела пополнить ведро.
    author_conn.awareness_limit = RateLimit(
        AWARENESS_PER_SECOND, AWARENESS_BURST, clock=lambda: 0.0
    )
    awareness = Awareness(Doc())
    async with (
        rooms.connect(board_id, Connection(other.send, someone)),
        rooms.connect(board_id, author_conn) as room,
    ):
        other.messages.clear()
        huge = presence(awareness, {"name": "x" * AWARENESS_MAX_BYTES})
        await room.receive(author_conn, huge)
        assert other.messages == []
        assert awareness.client_id not in room.awareness.states

        # Пачка подряд проходит целиком, всё сверх неё отбрасывается.
        burst = int(AWARENESS_BURST)
        for x in range(burst + 10):
            await room.receive(author_conn, presence(awareness, {"cursor": {"x": x, "y": 0}}))
        assert len(other.messages) == burst
        assert room.awareness.states[awareness.client_id]["cursor"]["x"] == burst - 1


async def test_saves_and_compactions_are_counted(sessions: Sessions, someone: uuid.UUID) -> None:
    board_id = await new_board(sessions)
    editor = Editor()
    await store_history(sessions, board_id, editor, COMPACT_AFTER)
    metrics = Metrics()
    rooms = RoomManager(sessions, POLICY, metrics=metrics)
    metrics.watch(rooms=rooms.open_rooms, connections=rooms.open_connections)
    sample = metrics.registry.get_sample_value
    async with rooms.connect(board_id, Connection(Recorder().send, someone)) as room:
        assert sample("whatever_rooms_open") == 1
        assert sample("whatever_connections") == 1
        conn = next(iter(room.connections))
        await room.receive(conn, create_update_message(editor.set("shape", 1)))
        await wait_for_single_update(sessions, board_id)
    assert sample("whatever_board_saves_total", {"result": "ok"}) == 1
    assert sample("whatever_board_compactions_total") == 1
    assert sample("whatever_rooms_open") == 0
