import { NextResponse } from 'next/server';

const MAX_CHARS = 20000;
const MAX_EVENTS = 50;
const EVENTS = new Set([
    'camera_error',
    'cancel',
    'confetti',
    'countdown',
    'dock_page',
    'fps',
    'hand_move',
    'heart',
    'no_timelapse',
    'open',
    'phone_failed',
    'phone_no_video',
    'phone_open',
    'qr',
    'qr_close',
    'ready',
    'save_photo',
    'save_video',
    'shoot',
    'sticker',
    'sticker_clear',
    'sticker_drag',
    'sticker_remove',
    'upload_failed',
]);

// 누구나 부를 수 있는 주소라서 정해진 모양의 짧은 값만 받는다.
function isEvent(value: unknown) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }

    const entries = Object.entries(value);

    return (
        entries.length <= 12 &&
        'event' in value &&
        typeof value.event === 'string' &&
        EVENTS.has(value.event) &&
        entries.every(
            ([key, item]) =>
                /^[a-zA-Z]{1,20}$/.test(key) &&
                (typeof item === 'number' || typeof item === 'boolean' || (typeof item === 'string' && /^[\w-]{0,40}$/.test(item))),
        )
    );
}

export async function POST(request: Request) {
    const text = await request.text();
    let events: unknown = null;

    try {
        events = text.length <= MAX_CHARS ? JSON.parse(text) : null;
    } catch {
        // 아래에서 400으로 답한다.
    }

    if (!Array.isArray(events) || events.length === 0 || events.length > MAX_EVENTS || !events.every(isEvent)) {
        return new NextResponse(null, { status: 400 });
    }

    try {
        const stored = await fetch(`${process.env.PHOTO_STORE_URL}/events`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${process.env.PHOTO_STORE_TOKEN}` },
            body: JSON.stringify(events),
            signal: AbortSignal.timeout(5000),
        });

        return new NextResponse(null, { status: stored.ok ? 204 : 502 });
    } catch (error) {
        console.error('Failed to store log:', error);
        return new NextResponse(null, { status: 502 });
    }
}
