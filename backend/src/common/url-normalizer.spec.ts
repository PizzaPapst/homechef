import axios from 'axios';
import {
  isShortlinkUrl,
  normalizeSourceUrl,
  resolveShortlinkUrl,
} from './url-normalizer';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('url-normalizer (Ticket 16 & S12)', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('lowercases protocol and host, strips www., hash and trailing slash', () => {
    expect(
      normalizeSourceUrl('HTTPS://WWW.Chefkoch.de/rezepte/123456/Lasagne.html/#kommentare'),
    ).toBe('https://chefkoch.de/rezepte/123456/Lasagne.html');

    expect(
      normalizeSourceUrl('https://chefkoch.de/rezepte/123456/Lasagne.html'),
    ).toBe('https://chefkoch.de/rezepte/123456/Lasagne.html');

    expect(normalizeSourceUrl('https://www.example.com/')).toBe('https://example.com');
    expect(normalizeSourceUrl('https://example.com')).toBe('https://example.com');
  });

  it('canonicalizes YouTube URLs across youtu.be, shorts, embed, live, and watch with tracking/timestamp params', () => {
    expect(normalizeSourceUrl('https://youtu.be/UaHkj07IsKY?si=testduplicate')).toBe(
      'https://youtube.com/watch?v=UaHkj07IsKY',
    );
    expect(normalizeSourceUrl('https://www.youtube.com/shorts/UaHkj07IsKY?feature=share')).toBe(
      'https://youtube.com/watch?v=UaHkj07IsKY',
    );
    expect(normalizeSourceUrl('https://m.youtube.com/embed/UaHkj07IsKY')).toBe(
      'https://youtube.com/watch?v=UaHkj07IsKY',
    );
    expect(normalizeSourceUrl('https://www.youtube.com/live/UaHkj07IsKY?t=120')).toBe(
      'https://youtube.com/watch?v=UaHkj07IsKY',
    );
    expect(
      normalizeSourceUrl(
        'https://www.youtube.com/watch?v=GkvIRuO9sRg&t=586s&list=PL123&index=2&ab_channel=BBQ&si=xyz',
      ),
    ).toBe('https://youtube.com/watch?v=GkvIRuO9sRg');
  });

  it('canonicalizes Instagram /reels/ -> /reel/ and strips all query params including hvrq/fqnt/jplx', () => {
    expect(
      normalizeSourceUrl('https://www.instagram.com/reels/DYAdRC1R4pS/?igsh=abc'),
    ).toBe('https://instagram.com/reel/DYAdRC1R4pS');
    expect(
      normalizeSourceUrl('https://www.instagram.com/reel/DYAdRC1R4pS/?hvrq=NXAzbDRkZGluOXYz'),
    ).toBe('https://instagram.com/reel/DYAdRC1R4pS');
    expect(
      normalizeSourceUrl('https://www.instagram.com/reel/DZ4nnWhtD4R/?fqnt=123&jplx=456'),
    ).toBe('https://instagram.com/reel/DZ4nnWhtD4R');
  });

  it('canonicalizes TikTok /photo/<id> to /video/<id> and strips tracking params', () => {
    expect(
      normalizeSourceUrl(
        'https://www.tiktok.com/@recipeheaven/photo/7500000000000000001?_t=abc&checksum=xyz',
      ),
    ).toBe('https://tiktok.com/@recipeheaven/video/7500000000000000001');

    expect(
      normalizeSourceUrl(
        'https://www.tiktok.com/@chef/video/987654?is_from_webapp=1&sender_device=pc&_r=1&share_id=abc',
      ),
    ).toBe('https://tiktok.com/@chef/video/987654');
  });

  it('strips tracking/share params while preserving and sorting functional query params', () => {
    expect(
      normalizeSourceUrl('https://example.com/recipe?b=2&utm_medium=social&a=1'),
    ).toBe('https://example.com/recipe?a=1&b=2');
  });

  it('identifies shortlink URLs accurately', () => {
    expect(isShortlinkUrl('https://vm.tiktok.com/ZGdVByoxH/')).toBe(true);
    expect(isShortlinkUrl('https://vt.tiktok.com/ZGdVByoxH/')).toBe(true);
    expect(isShortlinkUrl('https://www.tiktok.com/t/ZTR123/')).toBe(true);
    expect(isShortlinkUrl('https://instagr.am/p/ABC/')).toBe(true);
    expect(isShortlinkUrl('https://bit.ly/3xyz')).toBe(true);
    expect(isShortlinkUrl('https://www.tiktok.com/@chef/video/123')).toBe(false);
    expect(isShortlinkUrl('https://www.youtube.com/watch?v=123')).toBe(false);
  });

  it('resolves shortlinks and unwraps login/redirect_url walls while rejecting bare login walls', async () => {
    mockedAxios.head.mockResolvedValueOnce({
      request: {
        res: {
          responseUrl: 'https://www.tiktok.com/@recipeheaven/photo/7500000000000000001',
        },
      },
    } as any);

    await expect(
      resolveShortlinkUrl('https://vm.tiktok.com/ZGdVByoxH/'),
    ).resolves.toBe('https://www.tiktok.com/@recipeheaven/photo/7500000000000000001');

    // Unwraps redirect_url from login wall
    mockedAxios.head.mockResolvedValueOnce({
      request: {
        res: {
          responseUrl:
            'https://www.tiktok.com/login?redirect_url=https%3A%2F%2Fwww.tiktok.com%2F%40chef%2Fvideo%2F12345',
        },
      },
    } as any);

    await expect(
      resolveShortlinkUrl('https://vm.tiktok.com/ZGdVY4qcA/'),
    ).resolves.toBe('https://www.tiktok.com/@chef/video/12345');

    // Rejects bare login/homepage redirect and falls back to rawUrl
    mockedAxios.head.mockResolvedValueOnce({
      request: {
        res: {
          responseUrl: 'https://www.instagram.com/accounts/login/',
        },
      },
    } as any);
    mockedAxios.get.mockResolvedValueOnce({
      request: {
        res: {
          responseUrl: 'https://www.instagram.com/',
        },
      },
    } as any);

    await expect(
      resolveShortlinkUrl('https://instagr.am/p/ABC/'),
    ).resolves.toBe('https://instagr.am/p/ABC/');
  });

  it('handles demo:// and blank/invalid inputs gracefully', () => {
    expect(normalizeSourceUrl('demo://us-pancakes')).toBe('demo://us-pancakes');
    expect(normalizeSourceUrl('DEMO://us-pancakes/#step1')).toBe('demo://us-pancakes');
    expect(normalizeSourceUrl('')).toBe('');
    expect(normalizeSourceUrl('   ')).toBe('');
  });
});
