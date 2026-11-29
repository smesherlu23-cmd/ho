import { describe, expect, it } from 'vitest';
import { PhotoError, iconPhoto } from './photo';

describe('iconPhoto', () => {
  it('explains a file that is not a picture', async () => {
    const text = new Blob(['не картинка'], { type: 'text/plain' });
    await expect(iconPhoto(text)).rejects.toThrow(
      new PhotoError('Не удалось открыть картинку. Подойдут PNG, JPEG, WebP и GIF.'),
    );
  });
});
