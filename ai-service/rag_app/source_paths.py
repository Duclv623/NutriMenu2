"""Resolve stable document filenames to the organized approved-source tree."""

from pathlib import Path

from rag_app.config import ROOT


SOURCE_DIRECTORIES = {".pdf": "pdf", ".docx": "docx", ".json": "curated"}


def approved_source_path(filename: str) -> Path:
    """Keep manifest filenames independent of the physical storage folders."""
    if not filename or Path(filename).name != filename or "/" in filename or "\\" in filename:
        raise ValueError("filename phải là tên file nguồn, không phải đường dẫn")
    directory = SOURCE_DIRECTORIES.get(Path(filename).suffix.lower())
    if directory is None:
        raise ValueError(f"Định dạng file nguồn không được hỗ trợ: {filename}")

    root = (ROOT / "data").resolve()
    base = (root / "sources" / directory).resolve()
    path = (base / filename).resolve()
    if not base.is_relative_to(root) or not path.is_relative_to(base):
        raise ValueError("Nguồn nằm ngoài thư mục tài liệu đã duyệt")
    return path
