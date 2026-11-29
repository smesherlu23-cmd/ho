import { PICTURE_TYPES, squarePicture } from '../files/prepare';

/**
 * Фото для значка доски: квадрат из середины картинки, уменьшенный до PHOTO_SIZE.
 * Браузер готовит его сам перед загрузкой: значок показывается маленьким, и большой файл
 * только замедлил бы списки досок. Сервер принимает значок не больше 512 КБ.
 */

/** Сторона значка в пикселях: с запасом для самого крупного показа на экране высокой плотности. */
export const PHOTO_SIZE = 128;

/** Картинки, которые можно выбрать: те же, что показываются на доске. */
export const PHOTO_TYPES = [...PICTURE_TYPES].join(',');

/** Фото не удалось подготовить. message — объяснение для пользователя. */
export class PhotoError extends Error {
  override name = 'PhotoError';
}

export async function iconPhoto(file: Blob): Promise<Blob> {
  let square: Blob | null;
  try {
    square = await squarePicture(file, PHOTO_SIZE);
  } catch {
    throw new PhotoError('Браузер не смог подготовить картинку.');
  }
  if (!square) throw new PhotoError('Не удалось открыть картинку. Подойдут PNG, JPEG, WebP и GIF.');
  return square;
}
