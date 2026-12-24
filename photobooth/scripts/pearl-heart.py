# 손하트를 하면 터지는 진주빛 풍선 하트(public/pearl-heart.png)를 만든다.
# 실행: python3 scripts/pearl-heart.py (numpy, scipy, pillow 필요)
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

N, OUT = 512, 256
yy, xx = np.mgrid[0:N, 0:N]
x = (xx - N / 2) / (N / 2) * 1.32
y = -(yy - N / 2) / (N / 2) * 1.32 + 0.12

# 통통한 하트 모양
shape = (x**2 + (1.05 * y) ** 2 - 1) ** 3 - 1.15 * x**2 * (1.05 * y) ** 3
mask = gaussian_filter((shape < 0).astype(float), 7) > 0.5

# 모양 안쪽을 풍선처럼 부풀린다 (포아송 방정식)
index = -np.ones((N, N), int)
index[mask] = np.arange(mask.sum())
rows, cols, vals = [np.arange(mask.sum())], [np.arange(mask.sum())], [np.full(mask.sum(), 4.0)]
for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
    near = np.roll(index, (-dy, -dx), (0, 1))[mask]
    inside = near >= 0
    rows.append(np.flatnonzero(inside)), cols.append(near[inside]), vals.append(np.full(inside.sum(), -1.0))
matrix = coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))).tocsr()
height = np.zeros((N, N))
height[mask] = np.sqrt(np.maximum(spsolve(matrix, np.ones(mask.sum())), 0))
height = gaussian_filter(height * 1.55, 2.5)

gy, gx = np.gradient(height)
normal = np.dstack([-gx, gy, np.ones_like(height)])
normal /= np.linalg.norm(normal, axis=2, keepdims=True)
nx, ny, nz = normal[..., 0], normal[..., 1], normal[..., 2]

def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t

def color(value):
    return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)]) / 255

def glow(lx, ly, lz, power):
    light = np.array([lx, ly, lz]) / np.linalg.norm([lx, ly, lz])
    return np.clip(normal @ light, 0, 1) ** power

# 라벤더 바탕에 왼쪽은 하늘빛, 오른쪽은 살굿빛, 아래는 분홍빛이 돈다
image = np.ones((N, N, 3)) * color("e9dcf4")
image = mix(image, color("cfe3fb"), np.clip(-nx * 0.9 + ny * 0.3, 0, 1))
image = mix(image, color("ffdcc9"), np.clip(nx * 1.0 + ny * 0.1 - 0.15, 0, 1) * 1.1)
image = mix(image, color("e3a9cf"), np.clip(-ny * 1.1 - 0.2, 0, 1) * 0.95)
image = mix(image, color("b79be0"), (1 - nz) ** 2.2 * 0.75)
image = mix(image, color("fffdf6"), np.exp(-(((nx - 0.72) / 0.13) ** 2)) * np.clip(ny + 0.55, 0, 1) * 0.7)
image = mix(image, np.ones(3), glow(-0.35, 0.6, 0.9, 9) * 0.55)
image = mix(image, np.ones(3), np.clip(glow(-0.42, 0.62, 0.75, 130) * 1.6, 0, 1))
image = mix(image, np.ones(3), np.clip(glow(0.45, 0.5, 0.75, 220) * 1.1, 0, 1))

# 스티커처럼 얇은 흰 테두리를 두른다
soft = gaussian_filter(mask.astype(float), 1.2)
border = np.clip((gaussian_filter(mask.astype(float), 6) - 0.06) * 12, 0, 1)
rgb = mix(np.ones((N, N, 3)), image, soft)
rgba = np.dstack([rgb, border])
Image.fromarray((np.clip(rgba, 0, 1) * 255).astype("uint8"), "RGBA").resize((OUT, OUT), Image.LANCZOS).save("public/pearl-heart.png", optimize=True)
