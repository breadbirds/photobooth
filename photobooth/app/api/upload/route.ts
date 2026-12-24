import { NextResponse } from 'next/server';
import { requestPhotoStore } from '@/lib/photoStore';

const JPEG_PREFIX = 'data:image/jpeg;base64,';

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

    if (buffer.length === 0) {
        return new NextResponse(null, { status: 400 });
    }

    const photoId = crypto.randomUUID();

    try {
        const stored = await requestPhotoStore(photoId, { method: 'PUT', body: buffer });

        if (!stored.ok) {
            throw new Error(`Photo store responded ${stored.status}`);
        }
    } catch (error) {
        console.error('Failed to store photo:', error);
        return new NextResponse(null, { status: 500 });
    }

    const origin = new URL(request.url).origin;
    return NextResponse.json({ url: `${origin}/api/download/${photoId}` });
}
