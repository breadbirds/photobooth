import { NextResponse } from 'next/server';
import { requestStore } from '@/lib/photoStore';

type RouteContext = {
    params: Promise<{
        id: string;
    }>;
};

const MAX_BYTES = 4 * 1024 * 1024;

export async function PUT(request: Request, context: RouteContext) {
    const { id } = await context.params;
    const video = await request.arrayBuffer();

    if (video.byteLength === 0 || video.byteLength > MAX_BYTES) {
        return new NextResponse(null, { status: 400 });
    }

    try {
        const stored = await requestStore('videos', id, { method: 'PUT', body: video });

        return new NextResponse(null, { status: stored.ok ? 204 : 502 });
    } catch (error) {
        console.error('Failed to store video:', error);
        return new NextResponse(null, { status: 500 });
    }
}

export async function GET(_request: Request, context: RouteContext) {
    const { id } = await context.params;

    try {
        const video = await requestStore('videos', id);

        if (!video.ok) {
            return new NextResponse(null, { status: video.status === 404 ? 404 : 502 });
        }

        return new NextResponse(await video.blob(), {
            headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('Failed to retrieve video:', error);
        return new NextResponse(null, { status: 500 });
    }
}
