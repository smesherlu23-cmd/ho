import { useEffect, useState } from 'react';
import { api, type BoardInfo, canManage } from '../api';
import { useAuth } from '../auth/context';
import { type BoardsView, boardsPath } from '../router';
import controls from '../ui/controls.module.css';
import { Link } from '../ui/Link';
import { AppHeader } from './AppHeader';
import { useDocumentTitle } from '../ui/useDocumentTitle';
import list from './boards/boards.module.css';
import { ACCESS_TEXT, BoardRow, DeleteBoardDialog } from './boards/BoardRow';
import { MyBoards } from './boards/MyBoards';
import { FromTemplateDialog } from './boards/NewBoardDialog';
import styles from './pages.module.css';

const UNREACHABLE = 'Сервер недоступен. Попробуйте обновить страницу.';

/** Список досок: свои по папкам, доступные от коллег, шаблоны компании и, администратору, все. */
export function BoardsPage({ view }: { view: BoardsView }) {
  useDocumentTitle('Доски');
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const [query, setQuery] = useState('');
  const search = searchText(query);
  const clearSearch = () => setQuery('');
  return (
    <div className={styles.app}>
      <AppHeader />
      <main className={styles.page}>
        <nav className={list.tabs} aria-label="Разделы досок">
          <Tab
            to={boardsPath({ view: 'mine', folderId: null })}
            current={view.view === 'mine'}
            onNavigate={clearSearch}
          >
            Мои доски
          </Tab>
          <Tab
            to={boardsPath({ view: 'shared' })}
            current={view.view === 'shared'}
            onNavigate={clearSearch}
          >
            Доступные мне
          </Tab>
          <Tab
            to={boardsPath({ view: 'templates' })}
            current={view.view === 'templates'}
            onNavigate={clearSearch}
          >
            Шаблоны
          </Tab>
          {admin && (
            <Tab
              to={boardsPath({ view: 'all' })}
              current={view.view === 'all'}
              onNavigate={clearSearch}
            >
              Все доски
            </Tab>
          )}
        </nav>
        <div className={list.search} role="search">
          <input
            className={controls.input}
            type="search"
            aria-label="Поиск по доскам"
            placeholder="Поиск по названию"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') clearSearch();
            }}
          />
          {query && (
            <button type="button" className={controls.ghost} onClick={clearSearch}>
              Очистить поиск
            </button>
          )}
        </div>
        {search ? (
          <SearchResults key={user.role} admin={admin} query={search} />
        ) : (
          <>
            {view.view === 'mine' && <MyBoards folderId={view.folderId} />}
            {view.view === 'shared' && <SharedBoards />}
            {view.view === 'templates' && <CompanyTemplates />}
            {view.view === 'all' &&
              (admin ? (
                <AllBoards />
              ) : (
                <p className={controls.muted}>Раздел доступен только администраторам.</p>
              ))}
          </>
        )}
      </main>
    </div>
  );
}

function Tab({
  to,
  current,
  children,
  onNavigate,
}: {
  to: string;
  current: boolean;
  children: string;
  onNavigate: () => void;
}) {
  return (
    <Link
      to={to}
      className={list.tab}
      aria-current={current ? 'page' : undefined}
      onNavigate={onNavigate}
    >
      {children}
    </Link>
  );
}

/** Загружает список досок при открытии раздела. load — постоянная функция из api. */
function useBoards(load: () => Promise<BoardInfo[]>) {
  const [boards, setBoards] = useState<BoardInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    load().then(
      (loaded) => {
        if (!cancelled) setBoards(loaded);
      },
      () => {
        if (!cancelled) setError(UNREACHABLE);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [load]);
  return { boards, setBoards, error };
}

const searchText = (text: string) =>
  text.trim().normalize('NFC').toLowerCase().replaceAll('ё', 'е');

async function loadWithTemplates(load: () => Promise<BoardInfo[]>): Promise<BoardInfo[]> {
  const [boards, templates] = await Promise.all([load(), api.listTemplates()]);
  return [...boards, ...templates];
}

const loadSearchBoards = () => loadWithTemplates(api.listBoards);
const loadAdminSearchBoards = () => loadWithTemplates(api.listAllBoards);

function SearchResults({ admin, query }: { admin: boolean; query: string }) {
  const { boards, error } = useBoards(admin ? loadAdminSearchBoards : loadSearchBoards);
  const matches = boards?.filter((board) => searchText(board.name).includes(query));
  return (
    <>
      <div className={styles.listHeader}>
        <h1>Результаты поиска</h1>
      </div>
      {error ? (
        <p className={controls.error} role="alert">
          {error}
        </p>
      ) : !matches ? (
        <p className={controls.muted} role="status">
          Загрузка досок…
        </p>
      ) : matches.length === 0 ? (
        <p className={controls.muted} role="status">
          Доски с таким названием не найдены.
        </p>
      ) : (
        <ul className={styles.boards}>
          {matches.map((board) => (
            <BoardRow
              key={board.id}
              board={board}
              details={[
                board.is_template ? 'шаблон' : ACCESS_TEXT[board.access],
                `владелец ${board.owner?.name ?? 'не указан'}`,
              ]}
            />
          ))}
        </ul>
      )}
    </>
  );
}

/** Чужие доски, к которым пользователю дали доступ. */
function SharedBoards() {
  const { user } = useAuth();
  const { boards, error } = useBoards(api.listBoards);
  const shared = boards?.filter((board) => board.owner?.id !== user.id);
  return (
    <>
      <div className={styles.listHeader}>
        <h1>Доступные мне</h1>
      </div>
      {error && (
        <p className={controls.error} role="alert">
          {error}
        </p>
      )}
      {shared?.length === 0 && (
        <p className={controls.muted}>
          С вами пока не поделились досками. Попросите коллегу добавить вас или прислать ссылку.
        </p>
      )}
      {shared && shared.length > 0 && (
        <ul className={styles.boards}>
          {shared.map((board) => (
            <BoardRow
              key={board.id}
              board={board}
              details={[`владелец ${board.owner?.name ?? 'не указан'}`, ACCESS_TEXT[board.access]]}
            />
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Шаблоны компании. Их видят все: по шаблону создают свою доску, а владелец шаблона
 * и администратор могут его удалить.
 */
function CompanyTemplates() {
  const { boards: templates, setBoards, error } = useBoards(api.listTemplates);
  const [chosen, setChosen] = useState<BoardInfo | null>(null);
  const [deleting, setDeleting] = useState<BoardInfo | null>(null);
  return (
    <>
      <div className={styles.listHeader}>
        <h1>Шаблоны компании</h1>
      </div>
      <p className={controls.muted}>
        Шаблоны видят все сотрудники и создают по ним свои доски. Чтобы добавить шаблон, откройте
        свою доску и сохраните её шаблоном в окне «Поделиться».
      </p>
      {error && (
        <p className={controls.error} role="alert">
          {error}
        </p>
      )}
      {templates?.length === 0 && <p className={controls.muted}>Шаблонов пока нет.</p>}
      {templates && templates.length > 0 && (
        <ul className={styles.boards}>
          {templates.map((template) => (
            <BoardRow
              key={template.id}
              board={template}
              details={[`автор ${template.owner?.name ?? 'не указан'}`]}
            >
              <button
                type="button"
                className={controls.secondary}
                aria-label={`Создать доску по шаблону ${template.name}`}
                onClick={() => setChosen(template)}
              >
                Создать доску
              </button>
              {canManage(template.access) && (
                <button
                  type="button"
                  className={controls.ghost}
                  aria-label={`Удалить шаблон ${template.name}`}
                  onClick={() => setDeleting(template)}
                >
                  Удалить
                </button>
              )}
            </BoardRow>
          ))}
        </ul>
      )}
      {chosen && <FromTemplateDialog template={chosen} onClose={() => setChosen(null)} />}
      {deleting && (
        <DeleteBoardDialog
          board={deleting}
          onDeleted={(deleted) => {
            setBoards((all) => all?.filter((b) => b.id !== deleted.id) ?? null);
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}

/** Все доски сервера: администратор находит и удаляет любую. */
function AllBoards() {
  const { boards, setBoards, error } = useBoards(api.listAllBoards);
  const [deleting, setDeleting] = useState<BoardInfo | null>(null);
  return (
    <>
      <div className={styles.listHeader}>
        <h1>Все доски</h1>
      </div>
      {error && (
        <p className={controls.error} role="alert">
          {error}
        </p>
      )}
      {boards?.length === 0 && <p className={controls.muted}>На сервере пока нет досок.</p>}
      {boards && boards.length > 0 && (
        <ul className={styles.boards}>
          {boards.map((board) => (
            <BoardRow
              key={board.id}
              board={board}
              details={[`владелец ${board.owner?.name ?? 'не указан'}`]}
            >
              <button
                type="button"
                className={controls.ghost}
                aria-label={`Удалить доску ${board.name}`}
                onClick={() => setDeleting(board)}
              >
                Удалить
              </button>
            </BoardRow>
          ))}
        </ul>
      )}
      {deleting && (
        <DeleteBoardDialog
          board={deleting}
          onDeleted={(deleted) => {
            setBoards((all) => all?.filter((b) => b.id !== deleted.id) ?? null);
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
