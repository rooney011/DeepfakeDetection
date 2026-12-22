"""The small-face search, with a stand-in face finder that behaves like MediaPipe:
it sees a face only when the face is whole and fills enough of the image width."""
import numpy as np

from app.models import find_faces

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
