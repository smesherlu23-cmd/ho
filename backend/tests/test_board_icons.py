"""Значок доски: символ на цветной плитке или картинка из файлов доски."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.boards import MAX_ICON_BYTES
from tests.conftest import act_as, sign_in
from tests.test_access import new_board, share
from tests.test_files import PDF, PNG, uploaded

SYMBOL = {"kind": "symbol", "symbol": "database", "color": "blue"}


def set_icon(client: TestClient, board: dict[str, Any], icon: object) -> dict[str, Any]:
    response = client.patch(f"/api/boards/{board['id']}", json={"icon": icon})
    assert response.status_code == 200, response.text
    updated: dict[str, Any] = response.json()
    return updated


def listed(client: TestClient, board: dict[str, Any]) -> dict[str, Any]:
    found: dict[str, Any] = next(
        b for b in client.get("/api/boards").json() if b["id"] == board["id"]
    )
    return found


def test_a_new_board_has_no_icon(client: TestClient) -> None:
    assert new_board(client)["icon"] is None


def test_a_symbol_becomes_the_icon_and_can_be_removed(client: TestClient) -> None:
    board = new_board(client)
    assert set_icon(client, board, SYMBOL)["icon"] == SYMBOL
    assert listed(client, board)["icon"] == SYMBOL
    # Название при этом не меняется, а убрать значок можно, передав null.
    assert set_icon(client, board, None) == {**listed(client, board), "icon": None}
    assert listed(client, board)["name"] == board["name"]


def test_a_picture_of_the_board_becomes_the_icon(client: TestClient) -> None:
    board = new_board(client)
    file_id = uploaded(client, board["id"], PNG, "логотип.png")
    photo = {"kind": "photo", "file_id": file_id}
    assert set_icon(client, board, photo)["icon"] == photo
    # Символ заменяет картинку, а не добавляется к ней.
    assert set_icon(client, board, SYMBOL)["icon"] == SYMBOL


def test_only_a_small_picture_of_this_board_can_be_the_icon(client: TestClient) -> None:
    board, other = new_board(client), new_board(client)
    foreign = uploaded(client, other["id"], PNG)
    document = uploaded(client, board["id"], PDF, "план.pdf")
    large = uploaded(client, board["id"], PNG + bytes(MAX_ICON_BYTES))
    path = f"/api/boards/{board['id']}"
    for file_id in (foreign, document, large):
        response = client.patch(path, json={"icon": {"kind": "photo", "file_id": file_id}})
        assert response.status_code == 422, response.text
    assert (
        "512 КБ"
        in client.patch(path, json={"icon": {"kind": "photo", "file_id": large}}).json()["detail"]
    )
    assert client.get(path).json()["icon"] is None


@pytest.mark.parametrize(
    "icon",
    [
        {"kind": "symbol", "symbol": "Database", "color": "blue"},
        {"kind": "symbol", "symbol": "database", "color": "<script>"},
        {"kind": "symbol", "symbol": "x" * 33, "color": "blue"},
        {"kind": "symbol", "symbol": "database"},
        {"kind": "photo", "file_id": "не-id"},
        {"kind": "emoji", "symbol": "🚀"},
    ],
)
def test_icon_is_validated(client: TestClient, icon: dict[str, str]) -> None:
    board = new_board(client)
    assert client.patch(f"/api/boards/{board['id']}", json={"icon": icon}).status_code == 422


def test_editors_change_the_icon_and_viewers_see_it(anon_client: TestClient) -> None:
    client = anon_client
    viewer, editor = sign_in(client), sign_in(client)
    sign_in(client)
    board = new_board(client)
    share(client, board, viewer, "viewer")
    share(client, board, editor, "editor")

    act_as(client, editor)
    set_icon(client, board, SYMBOL)
    act_as(client, viewer)
    assert listed(client, board)["icon"] == SYMBOL
    path = f"/api/boards/{board['id']}"
    assert client.patch(path, json={"icon": None}).status_code == 403


def test_copies_keep_the_icon(client: TestClient) -> None:
    board = new_board(client)
    file_id = uploaded(client, board["id"], PNG)
    photo = {"kind": "photo", "file_id": file_id}
    set_icon(client, board, photo)

    response = client.post(f"/api/boards/{board['id']}/template", json={"name": "Шаблон"})
    assert response.status_code == 201, response.text
    template = response.json()
    assert template["icon"] == photo
    response = client.post("/api/boards", json={"name": "Копия", "template_id": template["id"]})
    assert response.status_code == 201, response.text
    copy = response.json()
    # Файлы копия получает под теми же id: значок открывается и у неё.
    assert copy["icon"] == photo
    assert client.get(f"/api/boards/{copy['id']}/files/{file_id}").content == PNG
