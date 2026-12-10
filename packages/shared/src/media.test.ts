import { describe, expect, it } from 'vitest';
import { parseVideoLink } from './media';

describe('parseVideoLink', () => {
  it('youtu.be', () => {
    expect(parseVideoLink('https://youtu.be/abc123XYZ_-')).toEqual({
      provider: 'youtube',
      embedUrl: 'https://www.youtube-nocookie.com/embed/abc123XYZ_-',
    });
  });
  it('youtube.com watch?v= y shorts/embed', () => {
    const exp = { provider: 'youtube', embedUrl: 'https://www.youtube-nocookie.com/embed/abc123XYZ_-' };
    expect(parseVideoLink('https://www.youtube.com/watch?v=abc123XYZ_-&t=3')).toEqual(exp);
    expect(parseVideoLink('https://youtube.com/watch?v=abc123XYZ_-')).toEqual(exp);
    expect(parseVideoLink('https://m.youtube.com/watch?v=abc123XYZ_-')).toEqual(exp);
    expect(parseVideoLink('https://www.youtube.com/shorts/abc123XYZ_-')).toEqual(exp);
    expect(parseVideoLink('https://www.youtube.com/embed/abc123XYZ_-')).toEqual(exp);
  });
  it('drive', () => {
    expect(parseVideoLink('https://drive.google.com/file/d/1AbC_dEf-123/view?usp=sharing')).toEqual({
      provider: 'drive',
      embedUrl: 'https://drive.google.com/file/d/1AbC_dEf-123/preview',
    });
  });
  it('rechaza esquemas y dominios no soportados', () => {
    for (const u of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://youtube.com/watch?v=abc123XYZ_-',
      'http://youtu.be/abc123XYZ_-',
      'https://evil.com/youtube.com',
      'https://youtube.com.evil.com/watch?v=abc123XYZ_-',
      'https://youtube.com@evil.com/watch?v=abc123XYZ_-',
      'https://evil.com/?u=https://youtu.be/abc123XYZ_-',
      'https://drive.google.com/drive/folders/abc',
      'https://www.youtube.com/watch?v="><script>',
      'https://youtu.be/',
      'no es una url',
      '',
    ]) {
      expect(parseVideoLink(u), u).toBeNull();
    }
  });
});

import { videoThumbnail } from './media';
describe('videoThumbnail', () => {
  it('YouTube da su miniatura; Drive y basura, null', () => {
    expect(videoThumbnail('https://youtu.be/abc123XYZ_-')).toBe('https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg');
    expect(videoThumbnail('https://drive.google.com/file/d/1AbC_dEf-123/view')).toBeNull();
    expect(videoThumbnail('nada')).toBeNull();
  });
});
