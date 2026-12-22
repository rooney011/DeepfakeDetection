"""The small-face search, with a stand-in face finder that behaves like MediaPipe:
it sees a face only when the face is whole and fills enough of the image width."""
import numpy as np
import pytest

from app import thresholds as t
from app.models import LANDMARKER, FaceModel, find_faces, is_long, tiles

SHAPE = np.array([[0.3, 0.4], [0.7, 0.4], [0.5, 0.6], [0.35, 0.8], [0.65, 0.8]], dtype=np.float32)


def planted(size, x, y, face, min_share=0.2):
    image = np.zeros((size, size, 3), np.uint8)
    image[y : y + face, x : x + face] = 255
    calls = []

    def detect(rgb):
        calls.append(rgb.shape)
        ys, xs = np.nonzero(rgb[..., 0])
        whole = len(xs) and xs.max() - xs.min() + 1 == face and ys.max() - ys.min() + 1 == face
        if not whole or face / rgb.shape[1] < min_share:
            return []
        return [SHAPE * face + np.array([xs.min(), ys.min()], dtype=np.float32)]

    return image, detect, calls


def test_big_face_is_found_without_tiles():
    image, detect, calls = planted(1000, 300, 300, 400)
    faces = find_faces(image, detect)
    assert len(faces) == 1 and len(calls) == 1


def test_small_face_is_found_in_tiles_and_placed_in_the_full_photo():
    image, detect, _ = planted(2000, 1100, 700, 200)  # 10% of the width: too small for the whole photo
    faces = find_faces(image, detect)
    assert len(faces) == 1, "seen in several overlapping tiles, kept once"
    nose = faces[0][2]
    assert np.allclose(nose, [1100 + 0.5 * 200, 700 + 0.6 * 200])


def test_no_face_anywhere_searches_every_tile_once():
    image, detect, calls = planted(800, 0, 0, 0)
    assert find_faces(image, detect) == []
    assert len(calls) == 1 + 4 + 16


# --- Long photos (screenshots, panoramas): square tiles, the same rule as tiles() in engine/src/face/search.ts ------

def old_grid(w, h, n):
    """The grid every photo got before long photos had their own rule. Photos up to 2:1 must keep it exactly."""
    tw, th = 2 * w // (n + 1), 2 * h // (n + 1)
    return [(i * w // (n + 1), j * h // (n + 1), tw, th) for i in range(n) for j in range(n)]


@pytest.mark.parametrize("w, h", [(4000, 3000), (3000, 4000), (1920, 1080), (1080, 1920), (2000, 1000), (1000, 2000), (800, 800)])
def test_photos_up_to_2_to_1_keep_the_grid(w, h):
    assert not is_long(w, h)
    for n in (2, 4):
        assert tiles(w, h, n) == old_grid(w, h, n)


def test_a_long_screenshot_gets_squares_the_size_of_its_width():
    assert is_long(1080, 2161) and is_long(2000, 999) and is_long(6000, 1500)  # just past 2:1, and beyond
    level1 = tiles(1080, 9600, 1)
    assert len(level1) == 17
    assert all(x == 0 and side_w == side_h == 1080 for x, _, side_w, side_h in level1)
    starts = [y for _, y, _, _ in level1]
    assert starts[0] == 0 and starts[-1] == 9600 - 1080 and starts == sorted(starts)
    for top in range(0, 9600 - 540 + 1, 7):  # any 540-pixel-tall box lies inside one square
        assert any(y <= top and top + 540 <= y + 1080 for y in starts), top
    assert tiles(6000, 1500, 2) == [(x, y, 1000, 1000) for x in [*range(0, 5000, 500), 5000] for y in (0, 500)]


def test_a_level_with_squares_under_the_minimum_has_none():
    assert tiles(40, 400, 2) == []  # squares of 26 pixels
    assert tiles(40, 400, 1) == [(0, y, 40, 40) for y in [*range(0, 360, 20), 360]]


def letterbox_detect(face_at, face, calls, min_share=0.2):
    """Sees the planted face only when it is whole and fills min_share of the region's longest side, as MediaPipe
    does after padding the region to a square."""
    fx, fy = face_at

    def detect(rgb):
        calls.append(rgb.shape)
        ys, xs = np.nonzero(rgb[..., 0])
        whole = len(xs) and xs.max() - xs.min() + 1 == face and ys.max() - ys.min() + 1 == face
        if not whole or face / max(rgb.shape[:2]) < min_share:
            return []
        return [SHAPE * face + np.array([xs.min(), ys.min()], dtype=np.float32)]

    return detect


@pytest.mark.parametrize("h, w, x, y, face", [(9600, 1080, 400, 5000, 300), (1500, 6000, 4100, 900, 400)], ids=["1080x9600", "6000x1500"])
def test_a_face_in_a_long_photo_is_found(h, w, x, y, face):
    image = np.zeros((h, w, 3), np.uint8)
    image[y : y + face, x : x + face] = 255
    calls = []
    detect = letterbox_detect((x, y), face, calls)
    assert find_faces(image, detect, long_levels=()) == [], "the whole photo alone misses it"
    for n in (2, 4):  # and so did the old grid, which kept the photo's own shape
        assert not any(detect(np.ascontiguousarray(image[ty : ty + th, tx : tx + tw])) for tx, ty, tw, th in old_grid(w, h, n))
    calls.clear()
    faces = find_faces(image, detect)
    assert len(faces) == 1
    assert np.allclose(faces[0][2], [x + 0.5 * face, y + 0.6 * face])
    assert all(s[0] == s[1] for s in calls[1:]), "only squares after the whole photo"


def test_no_face_in_a_long_photo_searches_each_square_once():
    calls = []
    image = np.zeros((9600, 1080, 3), np.uint8)
    assert find_faces(image, letterbox_detect((0, 0), 0, calls)) == []
    assert len(calls) == 1 + 17 + len(tiles(1080, 9600, 2)) + len(tiles(1080, 9600, 4))


def strict_detect(calls):
    """Fails like MediaPipe does on a tiny image."""

    def detect(rgb):
        calls.append(rgb.shape)
        if min(rgb.shape[:2]) < t.MIN_FACE_TILE:
            raise RuntimeError("ROI width and height must be > 0")
        return []

    return detect


@pytest.mark.parametrize("shape", [(2, 2, 3), (2, 1000, 3), (1000, 2, 3), (31, 4000, 3), (40, 40, 3), (100, 100, 3)])
def test_tiny_images_and_tiles_never_reach_the_face_finder(shape):
    calls = []
    assert find_faces(np.zeros(shape, np.uint8), strict_detect(calls)) == []
    assert all(min(s[:2]) >= t.MIN_FACE_TILE for s in calls)


@pytest.mark.skipif(not LANDMARKER.exists(), reason="vendor/face_landmarker.task not downloaded (bash server/setup.sh)")
def test_real_face_finder_survives_a_tiny_photo_and_recovers_from_a_failure():
    model = FaceModel.__new__(FaceModel)  # only the face finder, without the 1.2 GB face-swap weights
    model.start_landmarker()
    normal = np.random.RandomState(0).randint(0, 255, (480, 640, 3), dtype=np.uint8)
    assert model.landmarks(normal) == []
    assert model.landmarks(np.full((2, 2, 3), 128, np.uint8)) == []
    assert model.landmarks(normal) == []  # before the fix: "Graph has errors" here and for every later photo

    # If MediaPipe fails anyway, the finder is replaced so the next photo works. An empty image breaks it.
    with pytest.raises(RuntimeError):
        empty = np.ascontiguousarray(np.zeros((2, 0, 3), np.uint8))
        model.landmarker.detect(model.mp.Image(image_format=model.mp.ImageFormat.SRGB, data=empty))
    broken = model.landmarker
    with pytest.raises(RuntimeError):
        model.landmarks(normal)
    assert model.landmarker is not broken
    assert model.landmarks(normal) == []
    model.landmarker.close()
