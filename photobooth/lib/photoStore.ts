// 사진과 영상은 오라클 서버(server/)에 70초 동안만 보관한다.
const STORE_TIMEOUT_MS = 10000;

export function requestStore(kind: 'photos' | 'videos', id: string, init?: { method: 'PUT'; body: BodyInit }) {
    return fetch(`${process.env.PHOTO_STORE_URL}/${kind}/${encodeURIComponent(id)}`, {
        ...init,
        headers: { Authorization: `Bearer ${process.env.PHOTO_STORE_TOKEN}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
    });
}
