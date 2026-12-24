import { NextResponse } from 'next/server';
import { requestPhotoStore } from '@/lib/photoStore';

type RouteContext = {
    params: Promise<{
        id: string;
    }>;
};

export async function GET(_request: Request, context: RouteContext) {
    const { id } = await context.params;

    try {
        const photo = await requestPhotoStore(id);

        if (photo.status === 404) {
            return new NextResponse(null, { status: 404 });
        }

        if (!photo.ok) {
            throw new Error(`Photo store responded ${photo.status}`);
        }

        return new NextResponse(await photo.blob(), {
            headers: {
                'Content-Type': 'image/jpeg',
                'Content-Disposition': `attachment; filename="photobooth-${id}.jpg"`,
                'Cache-Control': 'no-store',
            },
        });
    } catch (error) {
        console.error('Failed to retrieve photo:', error);
        return new NextResponse(null, { status: 500 });
    }
}
