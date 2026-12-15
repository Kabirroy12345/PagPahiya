import io
import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings
from app.core.errors import AppError

ALLOWED_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
MAX_FILE_BYTES = 8 * 1024 * 1024  # 8 MB
MAX_FILES_PER_REPORT = 3
MAX_DIMENSION = 1600
THUMB_DIMENSION = 400


async def process_and_save_photo(upload: UploadFile) -> Tuple[str, str, bool, Optional[str]]:
    """Validate real image with Pillow, strip EXIF via re-encode, resize <=1600px, save + thumb + blur."""
    chunks = []
    total_bytes = 0
    chunk_size = 64 * 1024
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > MAX_FILE_BYTES:
            raise AppError(
                "FILE_TOO_LARGE",
                "Each photo must be 8 MB or smaller.",
                status_code=400,
            )
        chunks.append(chunk)
    raw_bytes = b"".join(chunks)
    if not raw_bytes:
        raise AppError("INVALID_IMAGE", "Uploaded file is empty.", status_code=400)

    is_jpeg = raw_bytes.startswith(b"\xff\xd8\xff")
    is_png = raw_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP"
    if not (is_jpeg or is_png or is_webp):
        raise AppError(
            "INVALID_IMAGE",
            "Only JPG, PNG, and WebP images are allowed.",
            status_code=400,
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img_check:
            img_check.verify()
        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in ALLOWED_FORMATS:
                raise AppError(
                    "INVALID_IMAGE",
                    "Only JPG, PNG, and WebP images are allowed.",
                    status_code=400,
                )
            ext = ALLOWED_FORMATS[fmt]
            # Apply EXIF orientation before stripping metadata
            clean_img = ImageOps.exif_transpose(img)
            if fmt == "JPEG" and clean_img.mode not in ("RGB", "L"):
                clean_img = clean_img.convert("RGB")
            elif fmt in ("PNG", "WEBP") and clean_img.mode not in ("RGB", "RGBA", "L"):
                clean_img = clean_img.convert("RGBA")

            # Re-create pixel data to guarantee all EXIF/metadata is stripped
            stripped = Image.new(clean_img.mode, clean_img.size)
            stripped.putdata(list(clean_img.getdata()))

            stripped.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)

            file_id = uuid.uuid4().hex
            rel_full = f"photos/{file_id}.{ext}"
            rel_thumb = f"thumbs/{file_id}_thumb.{ext}"

            full_dest = settings.upload_path / rel_full
            thumb_dest = settings.upload_path / rel_thumb
            full_dest.parent.mkdir(parents=True, exist_ok=True)
            thumb_dest.parent.mkdir(parents=True, exist_ok=True)

            save_kwargs = {"quality": 85} if fmt in ("JPEG", "WEBP") else {}
            stripped.save(full_dest, format=fmt, **save_kwargs)

            thumb = stripped.copy()
            thumb.thumbnail((THUMB_DIMENSION, THUMB_DIMENSION), Image.Resampling.LANCZOS)
            thumb.save(thumb_dest, format=fmt, **save_kwargs)

            from app.services.blurring import auto_blur_photo_file

            auto_blurred, blur_warning = auto_blur_photo_file(full_dest, thumb_dest)
            return rel_full, rel_thumb, auto_blurred, blur_warning
    except AppError:
        raise
    except (UnidentifiedImageError, ModuleNotFoundError, OSError, ValueError) as exc:
        raise AppError(
            "INVALID_IMAGE",
            "Uploaded file is not a valid JPG, PNG, or WebP image.",
            status_code=400,
        ) from exc


def delete_saved_photo(rel_full: str, rel_thumb: str) -> None:
    base = settings.upload_path.resolve()
    for rel in (rel_full, rel_thumb):
        target = (base / rel).resolve()
        if str(target).startswith(str(base)) and target.exists():
            target.unlink(missing_ok=True)


def resolve_upload_file(rel_path: str) -> Path:
    base = settings.upload_path.resolve()
    target = (base / rel_path).resolve()
    if not str(target).startswith(str(base)):
        raise AppError("FORBIDDEN", "Invalid file path.", status_code=403)
    if not target.exists():
        raise AppError("NOT_FOUND", "Photo file not found.", status_code=404)
    return target
