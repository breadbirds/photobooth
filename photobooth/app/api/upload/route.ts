import { NextResponse } from 'next/server';
import { requestStore } from '@/lib/photoStore';

const JPEG_PREFIX = 'data:image/jpeg;base64,';
const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);
const MAX_BYTES = 1024 * 1024;

type UploadRequest = {
    image?: unknown;
};

export async function POST(request: Request) {
    const body = (await request.json().catch(() => null)) as UploadRequest | null;

    if (typeof body?.image !== 'string' || !body.image.startsWith(JPEG_PREFIX)) {
        return new NextResponse(null, { status: 400 });
    }

    const base64 = body.image.slice(JPEG_PREFIX.length);
    const buffer = Buffer.from(base64, 'base64');

    // 이름만 사진이고 내용은 다른 파일을 막는다.
    if (buffer.length > MAX_BYTES || !buffer.subarray(0, 3).equals(JPEG_START)) {
        return new NextResponse(null, { status: 400 });
    }

    const photoId = crypto.randomUUID();

    try {
        const stored = await requestStore('photos', photoId, { method: 'PUT', body: buffer });

        if (!stored.ok) {
            throw new Error(`Photo store responded ${stored.status}`);
        }
    } catch (error) {
        console.error('Failed to store photo:', error);
        return new NextResponse(null, { status: 500 });
    }

    return NextResponse.json({ url: `/photo/${photoId}` });
}
