"""The small-face search, with a stand-in face finder that behaves like MediaPipe:
it sees a face only when the face is whole and fills enough of the image width."""
import numpy as np
import pytest

from app import thresholds as t
from app.models import LANDMARKER, FaceModel, find_faces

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
